// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - Main entry point
//!
//! This service advertises 41 subagent registry entries; execution is not integrated:
//! - Code generation, testing, security, predictions
//! - Agent registry and mesh networking
//! - Task routing and orchestration

use actix_cors::Cors;
use actix_web::{middleware, web, App, HttpRequest, HttpResponse, HttpServer};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::env;
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use uuid::Uuid;

use rust_autonomous_sidecar::agents::{TaskStatus as UXTaskStatus, UXMasterOrchestrator};
use rust_autonomous_sidecar::carbon::CarbonEngine;
use rust_autonomous_sidecar::subagents::{swarm_trainer::SwarmTrainer, SubagentOrchestrator, Task};
use rust_shared_modules::common::{GenerationalHandle, GenerationalSlab, SpecMachine};

// Constants
const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8084;
// ─── Health Check Handler ─────────────────────────────────────────────

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    service: String,
    version: String,
    timestamp: String,
    subagents_count: usize,
    dataset_examples: usize,
}

// ─── Performance Metrics Handler (Fase 3) ─────────────────────────────

use std::sync::atomic::{AtomicI64, AtomicU64, Ordering};

static TOTAL_REQUESTS: AtomicU64 = AtomicU64::new(0);
static TOTAL_EXECUTION_TIME_MS: AtomicU64 = AtomicU64::new(0);
static CACHE_HITS: AtomicU64 = AtomicU64::new(0);
static CACHE_MISSES: AtomicU64 = AtomicU64::new(0);
static START_TIME: OnceLock<i64> = OnceLock::new();
static SWARM_TRAINER: OnceLock<Arc<SwarmTrainer>> = OnceLock::new();
/// Motor de aprendizaje autónomo — expuesto por /api/v1/autonomous/learning/metrics
/// y /suggest. La instancia vive en `learning::global_engine()` (lib) para que
/// el feedback post-ejecución de subagents también la alimente.
use rust_autonomous_sidecar::learning::global_engine as learning_engine_global;

#[derive(Serialize)]
struct PerformanceMetrics {
    total_requests: u64,
    total_execution_time_ms: u64,
    avg_execution_time_ms: f64,
    cache_hits: u64,
    cache_misses: u64,
    cache_hit_rate: f64,
    uptime_seconds: u64,
    worker_threads: usize,
    blocking_threads: usize,
    inference_router: serde_json::Value,
}

async fn get_metrics(req: HttpRequest) -> HttpResponse {
    let total_requests = TOTAL_REQUESTS.load(Ordering::Relaxed);
    let total_execution_time_ms = TOTAL_EXECUTION_TIME_MS.load(Ordering::Relaxed);
    let cache_hits = CACHE_HITS.load(Ordering::Relaxed);
    let cache_misses = CACHE_MISSES.load(Ordering::Relaxed);

    let avg_execution_time_ms = if total_requests > 0 {
        total_execution_time_ms as f64 / total_requests as f64
    } else {
        0.0
    };

    let total_cache_ops = cache_hits + cache_misses;
    let cache_hit_rate = if total_cache_ops > 0 {
        cache_hits as f64 / total_cache_ops as f64
    } else {
        0.0
    };

    // Calcular uptime aproximado desde el inicio del proceso
    let start_time = *START_TIME.get_or_init(|| chrono::Utc::now().timestamp());
    let uptime_seconds = chrono::Utc::now().timestamp() - start_time;

    let worker_threads = std::env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(num_cpus::get);

    let blocking_threads = std::env::var("TOKIO_BLOCKING_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| worker_threads * 4);

    // Content-negotiation: Prometheus scrapea con Accept: application/openmetrics-text
    // (o text/plain) → formato Prometheus; el resto sigue recibiendo JSON.
    let accept = req
        .headers()
        .get(actix_web::http::header::ACCEPT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();
    if accept.contains("openmetrics") || accept.contains("text/plain") {
        let mut metric_rows: Vec<(&'static str, &'static str, f64)> = vec![
            (
                "byebut_sidecar_uptime_seconds",
                "Uptime del sidecar en segundos",
                uptime_seconds as f64,
            ),
            (
                "byebut_sidecar_requests_total",
                "Requests HTTP totales",
                total_requests as f64,
            ),
            (
                "byebut_sidecar_execution_time_ms_total",
                "Tiempo total de ejecución en ms",
                total_execution_time_ms as f64,
            ),
            (
                "byebut_sidecar_cache_hits_total",
                "Cache hits totales",
                cache_hits as f64,
            ),
            (
                "byebut_sidecar_cache_misses_total",
                "Cache misses totales",
                cache_misses as f64,
            ),
            (
                "byebut_sidecar_cache_hit_rate",
                "Ratio de cache hits",
                cache_hit_rate,
            ),
            (
                "byebut_sidecar_worker_threads",
                "Tokio worker threads",
                worker_threads as f64,
            ),
            (
                "byebut_sidecar_blocking_threads",
                "Tokio blocking threads",
                blocking_threads as f64,
            ),
            (
                "byebut_smoke_probes_failed",
                "Sondas delegates_http fallidas en el último smoke (-1 = nunca corrió)",
                SMOKE_LAST_FAILED.load(Ordering::Relaxed) as f64,
            ),
            (
                "byebut_smoke_probes_passed",
                "Sondas delegates_http OK en el último smoke",
                SMOKE_LAST_PASSED.load(Ordering::Relaxed) as f64,
            ),
            (
                "byebut_smoke_last_run_timestamp_seconds",
                "Unix ts de la última corrida de smoke",
                SMOKE_LAST_RUN_TS.load(Ordering::Relaxed) as f64,
            ),
        ];
        metric_rows.extend(
            rust_autonomous_sidecar::subagents::inference_router::prometheus_metrics(),
        );
        let body = rust_shared_modules::prometheus::render(&metric_rows);
        return HttpResponse::Ok()
            .content_type("text/plain; version=0.0.4; charset=utf-8")
            .body(body);
    }

    HttpResponse::Ok().json(PerformanceMetrics {
        total_requests,
        total_execution_time_ms,
        avg_execution_time_ms,
        cache_hits,
        cache_misses,
        cache_hit_rate,
        uptime_seconds: uptime_seconds as u64,
        worker_threads,
        blocking_threads,
        inference_router: rust_autonomous_sidecar::subagents::inference_router::metrics_snapshot(),
    })
}

async fn get_carbon_metrics() -> HttpResponse {
    let carbon_engine = rust_autonomous_sidecar::subagents::GLOBAL_CARBON_ENGINE
        .get_or_init(|| Arc::new(CarbonEngine::new()));
    let metrics = carbon_engine.get_all_metrics();
    let (total_energy, total_co2) = carbon_engine.get_total_footprint();

    HttpResponse::Ok().json(serde_json::json!({
        "agent_metrics": metrics,
        "total_energy_joules": total_energy,
        "total_co2_grams": total_co2,
        "carbon_negative_offset_kg": total_co2 / 1000.0,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

fn cached_registered_agents() -> &'static Vec<String> {
    static CACHE: OnceLock<Vec<String>> = OnceLock::new();
    CACHE.get_or_init(|| SubagentOrchestrator::new().list_agents())
}

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-autonomous-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        subagents_count: cached_registered_agents().len(),
        dataset_examples: rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
    })
}

fn harness_ticket_store() -> &'static std::sync::Mutex<std::collections::HashMap<String, rust_autonomous_sidecar::ticket_fsm::Ticket>> {
    static STORE: std::sync::OnceLock<std::sync::Mutex<std::collections::HashMap<String, rust_autonomous_sidecar::ticket_fsm::Ticket>>> = std::sync::OnceLock::new();
    STORE.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

async fn harness_list_tickets() -> HttpResponse {
    let store = harness_ticket_store().lock().unwrap_or_else(|e| e.into_inner());
    let mut tickets: Vec<_> = store.values().cloned().collect();
    tickets.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    HttpResponse::Ok().json(serde_json::json!({ "tickets": tickets }))
}

async fn harness_create_ticket(body: web::Json<serde_json::Value>) -> HttpResponse {
    use rust_autonomous_sidecar::ticket_fsm::{DoneWhen, Ticket};
    let id = body
        .get("id")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| format!("t-{}", uuid::Uuid::new_v4().simple()));
    let source = body.get("source").and_then(|v| v.as_str()).unwrap_or("api:tickets");
    let domain = body.get("domain").and_then(|v| v.as_str()).unwrap_or("code");
    let is_mutating = body.get("is_mutating").and_then(|v| v.as_bool()).unwrap_or(false);
    let write_paths: Vec<String> = body
        .get("write_paths")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_str().map(String::from)).collect())
        .unwrap_or_default();
    let required_grade = body
        .get("required_grade")
        .and_then(|v| v.as_str())
        .and_then(|s| s.chars().next())
        .unwrap_or('B');
    let max_attempts = body
        .get("max_attempts")
        .and_then(|v| v.as_u64())
        .map(|n| n.min(10) as u8)
        .unwrap_or(2);
    let done_when: Vec<DoneWhen> = body
        .get("done_when")
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default();

    let ticket = Ticket::new(id.clone(), source, domain, is_mutating, write_paths, required_grade, max_attempts, done_when);
    let mut store = harness_ticket_store().lock().unwrap_or_else(|e| e.into_inner());
    store.insert(id, ticket.clone());
    HttpResponse::Created().json(ticket)
}

async fn harness_get_ticket(path: web::Path<String>) -> HttpResponse {
    let id = path.into_inner();
    let store = harness_ticket_store().lock().unwrap_or_else(|e| e.into_inner());
    match store.get(&id) {
        Some(t) => HttpResponse::Ok().json(t),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "ticket_not_found", "id": id })),
    }
}

async fn harness_approve_ticket(
    path: web::Path<String>,
    body: web::Json<serde_json::Value>,
) -> HttpResponse {
    use rust_autonomous_sidecar::ticket_fsm::TicketState;
    if !body.get("confirm").and_then(|v| v.as_bool()).unwrap_or(false) {
        return HttpResponse::BadRequest().json(serde_json::json!({ "error": "confirm_required" }));
    }
    let id = path.into_inner();
    let mut store = harness_ticket_store().lock().unwrap_or_else(|e| e.into_inner());
    let Some(ticket) = store.get_mut(&id) else {
        return HttpResponse::NotFound().json(serde_json::json!({ "error": "ticket_not_found", "id": id }));
    };
    match ticket.transition(TicketState::Gated, "human approved escalated ticket") {
        Ok(_) => HttpResponse::Ok().json(ticket.clone()),
        Err(e) => HttpResponse::Conflict().json(serde_json::json!({ "error": e.to_string(), "state": ticket.state })),
    }
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "alive",
        "service": "rust-autonomous-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── UX Orchestration Handlers ─────────────────────────────────────────

// UX Orchestrator singleton
fn ux_orchestrator() -> &'static Arc<UXMasterOrchestrator> {
    static ORCHESTRATOR: OnceLock<Arc<UXMasterOrchestrator>> = OnceLock::new();
    ORCHESTRATOR.get_or_init(|| Arc::new(UXMasterOrchestrator::new()))
}

#[derive(Deserialize)]
struct PhaseRequest {
    phase: u8,
}

#[derive(Deserialize)]
struct TaskUpdateRequest {
    task_id: String,
    status: String,
    blocker_reason: Option<String>,
}

async fn get_ux_status() -> HttpResponse {
    let orchestrator = ux_orchestrator();
    let progress = orchestrator.track_progress();
    HttpResponse::Ok().json(progress)
}

async fn schedule_phase(req: web::Json<PhaseRequest>) -> HttpResponse {
    let orchestrator = ux_orchestrator();
    orchestrator.schedule_phase(req.phase);

    HttpResponse::Ok().json(serde_json::json!({
        "scheduled": true,
        "phase": req.phase,
        "message": format!("Phase {} scheduled successfully", req.phase),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_blockers() -> HttpResponse {
    let orchestrator = ux_orchestrator();
    let blockers = orchestrator.detect_blockers();

    HttpResponse::Ok().json(serde_json::json!({
        "count": blockers.len(),
        "blockers": blockers,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_runnable_tasks() -> HttpResponse {
    let orchestrator = ux_orchestrator();
    let runnable = orchestrator.get_runnable_tasks();

    HttpResponse::Ok().json(serde_json::json!({
        "count": runnable.len(),
        "task_ids": runnable,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_all_ux_tasks() -> HttpResponse {
    let orchestrator = ux_orchestrator();
    let tasks = orchestrator.get_all_tasks();

    HttpResponse::Ok().json(serde_json::json!({
        "count": tasks.len(),
        "tasks": tasks,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_execution_dag() -> HttpResponse {
    let orchestrator = ux_orchestrator();
    let dag = orchestrator.get_execution_dag();

    HttpResponse::Ok().json(serde_json::json!({
        "layers": dag.len(),
        "dag": dag,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn update_task_status(req: web::Json<TaskUpdateRequest>) -> HttpResponse {
    let orchestrator = ux_orchestrator();

    let status = match req.status.as_str() {
        "pending" => UXTaskStatus::Pending,
        "in_progress" => UXTaskStatus::InProgress,
        "blocked" => UXTaskStatus::Blocked,
        "completed" => UXTaskStatus::Completed,
        "failed" => UXTaskStatus::Failed,
        _ => return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Invalid status. Must be: pending, in_progress, blocked, completed, or failed",
        })),
    };

    orchestrator.update_task_status(&req.task_id, status, req.blocker_reason.clone());

    HttpResponse::Ok().json(serde_json::json!({
        "updated": true,
        "task_id": req.task_id,
        "status": req.status,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── Agent Registry Endpoints (MVP) ─────────────────────────────────────

#[derive(Serialize)]
struct AgentsListResponse {
    agents: Vec<String>,
    count: usize,
}

async fn list_agents() -> HttpResponse {
    let agents = cached_registered_agents().clone();
    HttpResponse::Ok().json(AgentsListResponse {
        count: agents.len(),
        agents,
    })
}

// ─── Architecture Patterns API (system_architecture module, wired 2026-11-18) ───

/// GET /api/v1/architecture/patterns — todos los patrones del registry.
async fn architecture_patterns() -> HttpResponse {
    let registry =
        rust_autonomous_sidecar::system_architecture::ArchitecturePatternsRegistry::new();
    let patterns: Vec<_> = registry.all_patterns().into_iter().cloned().collect();
    HttpResponse::Ok().json(serde_json::json!({
        "count": patterns.len(),
        "patterns": patterns,
    }))
}

/// GET /api/v1/architecture/patterns/{id} — un patrón por id.
async fn architecture_pattern(path: web::Path<String>) -> HttpResponse {
    let registry =
        rust_autonomous_sidecar::system_architecture::ArchitecturePatternsRegistry::new();
    match registry.get_pattern(&path.into_inner()) {
        Some(p) => HttpResponse::Ok().json(serde_json::json!({ "pattern": p })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "PATTERN_NOT_FOUND"
        })),
    }
}

#[derive(Serialize)]
struct CapabilitiesResponse {
    capabilities: serde_json::Value,
}

async fn get_capabilities() -> HttpResponse {
    let agents = cached_registered_agents().clone();
    HttpResponse::Ok().json(CapabilitiesResponse {
        capabilities: serde_json::json!({
            "autonomous": agents,
        }),
    })
}

// ─── Skill Sync Endpoints ────────────────────────────────────────────────

/// GET /api/v1/skills/sync-status
/// Devuelve estado actual del Swarm para sincronización de skills
async fn skill_sync_status() -> HttpResponse {
    let agents = cached_registered_agents().clone();

    // agents es Vec<String> (nombres de agentes)
    let agent_names: Vec<String> = agents.clone();

    // Capacidades básicas (los agentes son strings, no structs)
    let capabilities: serde_json::Map<String, serde_json::Value> = agents
        .iter()
        .map(|a| {
            (
                a.clone(),
                serde_json::json!({
                    "status": "active",
                }),
            )
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "agents": agent_names,
        "capabilities": capabilities,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// POST /api/v1/skills/suggest-update
/// Recibe metadata de skill y sugiere actualizaciones
#[derive(Debug, Deserialize)]
struct SkillSuggestUpdateRequest {
    skill_name: String,
    current_version: String,
    agent_list: Vec<String>,
    endpoint_list: Vec<String>,
}

#[derive(Debug, Serialize)]
struct SkillSuggestUpdateResponse {
    changes_required: Vec<serde_json::Value>,
    new_version: String,
}

async fn skill_suggest_update(
    body: web::Json<SkillSuggestUpdateRequest>,
) -> HttpResponse {
    let agents = cached_registered_agents().clone();
    let swarm_agents: Vec<String> = agents.clone();

    let mut changes_required = Vec::new();

    // Comparar agentes
    let skill_agents = &body.agent_list;
    let added_agents: Vec<String> = swarm_agents
        .iter()
        .filter(|a| !skill_agents.contains(a))
        .cloned()
        .collect();
    let removed_agents: Vec<String> = skill_agents
        .iter()
        .filter(|a| !swarm_agents.contains(a))
        .cloned()
        .collect();

    if !added_agents.is_empty() {
        changes_required.push(serde_json::json!({
            "type": "agent_added",
            "agents": added_agents,
            "suggested_action": "add to routing table"
        }));
    }

    if !removed_agents.is_empty() {
        changes_required.push(serde_json::json!({
            "type": "agent_removed",
            "agents": removed_agents,
            "suggested_action": "remove from routing table"
        }));
    }

    // Incrementar versión patch
    let parts: Vec<&str> = body.current_version.split('.').collect();
    let major = parts.get(0).unwrap_or(&"1");
    let minor = parts.get(1).unwrap_or(&"0");
    let patch = parts.get(2).unwrap_or(&"0").parse::<u32>().unwrap_or(0);
    let new_version = format!("{}.{}.{}", major, minor, patch + 1);

    HttpResponse::Ok().json(SkillSuggestUpdateResponse {
        changes_required,
        new_version,
    })
}

// ─── Agent Execution Endpoint (MVP) ─────────────────────────────────────

#[derive(Debug, Deserialize, Serialize, Clone, Default)]
struct AgentExecutionRequest {
    #[serde(default)]
    task_id: Option<String>,
    #[serde(default)]
    agent_name: Option<String>,
    #[serde(default)]
    task_type: Option<String>,
    #[serde(default)]
    task: Option<String>,
    #[serde(default)]
    parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    context: Option<serde_json::Map<String, serde_json::Value>>,
    /// Capacidad explícita requerida por agentes restringidos
    /// (p.ej. "local_code_generation" para CodeGenerationAgent).
    #[serde(default)]
    required_capability: Option<String>,
    /// Repo/workspace objetivo del task (namespacing multi-repo: el
    /// aprendizaje queda tagged en battery/events/RAG). Alternativa a
    /// `parameters.repo`/`context.repo` — se mergea ahí internamente.
    #[serde(default)]
    repo: Option<String>,
    /// `true` → 202 + poll en `/tasks/{id}` (mismo contrato que
    /// /pipeline y /goal). Sin este campo el flag se ignoraba en
    /// silencio y el request corría síncrono colgando al cliente.
    #[serde(default)]
    background: bool,
    /// Prioridad explícita de cola async (0-9, mayor = antes). Si falta,
    /// se deriva del grado que el task_type exige en silicon
    /// (A→7, B→5, C→3) — las tasks críticas adelantan a las triviales.
    #[serde(default)]
    priority: Option<u8>,
}

#[derive(Debug, Serialize, Clone, Deserialize)]
struct AgentExecutionResponse {
    success: bool,
    task_id: String,
    agent_name: String,
    result: serde_json::Value,
    /// Latencia medida DENTRO del agente (agent.execute).
    execution_time_ms: u64,
    /// Wall clock total del request: orchestrator + routing + hooks + agente.
    /// La diferencia vs execution_time_ms es overhead de plataforma.
    wall_time_ms: u64,
    /// overhead = wall_time_ms - execution_time_ms (routing/predicción/hooks).
    overhead_ms: u64,
    error: Option<String>,
    error_code: Option<String>,
}

// ─── Repair approvals (cola de aprobación humana) ──────────────────────

#[derive(Deserialize)]
struct RepairDecisionRequest {
    /// "approve" | "deny"
    decision: String,
    #[serde(default)]
    decided_by: Option<String>,
}

async fn list_repair_approvals(
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let status = query.get("status").map(|s| s.as_str());
    HttpResponse::Ok().json(rust_autonomous_sidecar::repair_policy::list(status))
}

async fn decide_repair_approval(
    path: web::Path<String>,
    payload: web::Json<RepairDecisionRequest>,
) -> HttpResponse {
    let approval_id = path.into_inner();
    let approve = payload.decision.trim().eq_ignore_ascii_case("approve");
    let deny = payload.decision.trim().eq_ignore_ascii_case("deny");
    if !approve && !deny {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "decision must be 'approve' or 'deny'"
        }));
    }
    let decided_by = payload
        .decided_by
        .clone()
        .unwrap_or_else(|| "http".to_string());
    let Some(entry) =
        rust_autonomous_sidecar::repair_policy::decide(&approval_id, approve, &decided_by)
    else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "error": "approval not found or not pending",
            "approval_id": approval_id,
        }));
    };

    // Deny → solo registrar. Approve → re-ejecutar la task con approval_id
    // para que el gate la consuma y la acción corra una sola vez.
    if !approve {
        return HttpResponse::Ok().json(serde_json::json!({
            "approval": entry,
            "executed": false,
        }));
    }

    let mut params = match entry.params.clone() {
        serde_json::Value::Object(m) => m,
        _ => serde_json::Map::new(),
    };
    params.insert(
        "approval_id".to_string(),
        serde_json::Value::String(approval_id.clone()),
    );
    let request = AgentExecutionRequest {
        // task_id NUEVO a propósito: el orchestrator cachea SubagentResult
        // por task_id+agent en Redis (TTL 5min) — reusar el id original
        // devolvería el resultado cacheado (p.ej. pending_approval) sin
        // ejecutar el agente ni consumir la aprobación.
        task_id: None,
        agent_name: Some(entry.agent.clone()),
        task_type: Some(if entry.agent == "ServiceGuardianAgent" {
            "service_guardian".to_string()
        } else {
            entry.action.clone()
        }),
        task: None,
        parameters: Some(params),
        context: None,
        // CodeGenerationAgent exige esta capability a nivel agente — sin
        // propagarla la re-ejecución post-aprobación fallaría aunque la
        // aprobación se haya consumido correctamente.
        required_capability: (entry.agent == "CodeGenerationAgent")
            .then(|| "local_code_generation".to_string()),
        repo: None,
        background: false,
        priority: None,
    };
    let execution = execute_agent_request(request).await;
    let exec_result = serde_json::json!({
        "success": execution.success,
        "error": execution.error,
        "result": execution.result,
    });
    rust_autonomous_sidecar::repair_policy::record_execution(&approval_id, exec_result.clone());

    HttpResponse::Ok().json(serde_json::json!({
        "approval": entry,
        "executed": true,
        "execution": exec_result,
    }))
}

// ─── Containment (halt global del enjambre) ───────────────────────────
//
// Kill switch de RUNTIME para execute_for_agent: halt persistente,
// budgets de volumen, cap de profundidad y fail-streak auto-trip.
// Módulo: src/containment.rs. Estado: .agents/data/swarm_containment.json.

#[derive(Deserialize)]
struct ContainmentTripRequest {
    reason: Option<String>,
    by: Option<String>,
}

#[derive(Deserialize)]
struct ContainmentResetRequest {
    confirm: Option<bool>,
    by: Option<String>,
}

async fn containment_status() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::containment::status())
}

async fn containment_trip(payload: web::Json<ContainmentTripRequest>) -> HttpResponse {
    let by = payload.by.clone().unwrap_or_else(|| "http".to_string());
    let reason = payload
        .reason
        .clone()
        .unwrap_or_else(|| "manual_trip".to_string());
    HttpResponse::Ok().json(rust_autonomous_sidecar::containment::trip(&by, &reason))
}

async fn containment_reset(payload: web::Json<ContainmentResetRequest>) -> HttpResponse {
    let by = payload.by.clone().unwrap_or_else(|| "human".to_string());
    if by != "human" && by != "sentry" {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "only `human` or `sentry` can reset containment"
        }));
    }
    match rust_autonomous_sidecar::containment::reset(&by, payload.confirm.unwrap_or(false)) {
        Ok(v) => HttpResponse::Ok().json(v),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    }
}

async fn nervio_gate_stats() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::subagents::nervio_hook::gate_stats())
}

async fn containment_audit(
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let limit = query
        .get("limit")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(50);
    HttpResponse::Ok().json(serde_json::json!({
        "entries": rust_autonomous_sidecar::containment::audit_tail(limit.min(500)),
    }))
}

/// Silicon status — bins, wattage/$BYE, estado térmico, senescencia
/// y métricas NoC del enjambre (2026-12-16, docs/MICROCHIP_ARCHITECTURE.md).
#[derive(serde::Deserialize)]
struct SiliconReviveRequest {
    agent: Option<String>,
    reason: Option<String>,
}

async fn silicon_revive(payload: web::Json<SiliconReviveRequest>) -> HttpResponse {
    let reason = payload.reason.as_deref().unwrap_or("api_revive");
    HttpResponse::Ok().json(rust_autonomous_sidecar::silicon::revive(
        payload.agent.as_deref(),
        reason,
    ))
}

async fn silicon_status() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::silicon::status())
}

/// El Retumbar — propagación del containment halt por TODOS los Caminos.
///
/// Registrado como state-hook de `containment` al boot: cada trip
/// (manual vía POST /containment/trip o auto: rate_anomaly /
/// failure_streak / global_overload) aborta las tasks async vivas y
/// emite el evento al event bus + al sistema nervioso (:8080).
///
/// Corre dentro del lock del state de containment → TODO debe ser
/// no-bloqueante: abort() es O(1), los publishes son fire-and-forget.
fn containment_rumble(reason: &str) {
    // 1) Abortar titanes en movimiento: JoinHandles de tasks async vivas.
    let mut aborted_handles = 0usize;
    if let Ok(mut handles) = task_handles().write() {
        for (_, handle) in handles.drain() {
            handle.abort();
            aborted_handles += 1;
        }
    }

    // 2) Marcar el store persistido: toda task Running → cancelled.
    let interrupted = async_tasks()
        .write()
        .map(|mut store| {
            let n = store.interrupt_all_running(reason);
            persist_async_tasks(&store);
            n
        })
        .unwrap_or(0);

    // 3) Broadcast a los Caminos: hub local + stream Redis (fire-and-forget).
    rust_autonomous_sidecar::event_hub::publish_custom(
        rust_shared_modules::events::AgentEvent {
            event: "containment.halt".to_string(),
            source: "rust-autonomous-sidecar".to_string(),
            task_id: None,
            agent_name: Some("containment".to_string()),
            task_type: Some("safety".to_string()),
            success: Some(false),
            execution_time_ms: None,
            wall_time_ms: None,
            repo: None,
            payload: serde_json::json!({
                "reason": reason,
                "aborted_handles": aborted_handles,
                "interrupted_tasks": interrupted,
            }),
            timestamp: chrono::Utc::now().to_rfc3339(),
        },
    );

    // 4) Camino nervio: evento custom al sistema nervioso central
    //    (:8080 → médula). Reusa nervio_hook::post_event — maneja
    //    X-Sidecar-Key (sin él da 401), timeout y URL por env.
    if tokio::runtime::Handle::try_current().is_ok() {
        let payload = serde_json::json!({
            "from": "hook:containment",
            "kind": "custom:containment:halt",
            "task": "containment",
            "note": format!("containment halt: {}", reason),
            "paths": [],
        });
        tokio::spawn(async move {
            let _ = rust_autonomous_sidecar::subagents::nervio_hook::post_event(payload).await;
        });
    }

    tracing::error!(
        reason = %reason,
        aborted_handles = aborted_handles,
        interrupted_tasks = interrupted,
        "[Containment] EL RETUMBAR: halt propagado por todos los caminos"
    );
}

/// Resume broadcast post-reset — solo evento. Las tasks interrumpidas
/// quedan cancelled (se re-ejecutan a pedido; el Retumbar no revive).
fn containment_resume(by: &str) {
    rust_autonomous_sidecar::event_hub::publish_custom(
        rust_shared_modules::events::AgentEvent {
            event: "containment.reset".to_string(),
            source: "rust-autonomous-sidecar".to_string(),
            task_id: None,
            agent_name: Some("containment".to_string()),
            task_type: Some("safety".to_string()),
            success: Some(true),
            execution_time_ms: None,
            wall_time_ms: None,
            repo: None,
            payload: serde_json::json!({"reset_by": by}),
            timestamp: chrono::Utc::now().to_rfc3339(),
        },
    );
    tracing::warn!("[Containment] halt reseteado por {} — enjambre reanudado", by);
}

/// Registra el state-hook de containment una sola vez al boot.
fn register_containment_hook() {
    rust_autonomous_sidecar::containment::set_state_hook(Some(Box::new(
        |op, detail| match op {
            "trip" => containment_rumble(detail),
            "reset" => containment_resume(detail),
            _ => {}
        },
    )));
}

// ─── Duo Engine (proposer ↔ verifier) ────────────────────────────────
//
// POST /api/v1/subagents/duo — mismo contrato que /execute más el spec
// del dúo. El orchestrator detecta parameters.duo (o task_type duo_*)
// y corre el loop propose→verify→judge→revise con trazas en
// .agents/data/duo/. GET /duo/pairs lista los pares declarados;
// GET /duo/trace/{task_id} devuelve la traza completa de un debate.

#[derive(Debug, Deserialize, Serialize, Default)]
struct DuoRequest {
    #[serde(default)]
    task_id: Option<String>,
    #[serde(default)]
    agent_name: Option<String>,
    #[serde(default)]
    task_type: Option<String>,
    /// Alias de task_type (mismo criterio que AgentExecutionRequest).
    #[serde(default)]
    task: Option<String>,
    /// Descripción libre del objetivo — se propaga como parameters.goal
    /// (los agentes que la leen: PlanningAgent, PanelRag, etc.).
    #[serde(default)]
    goal: Option<String>,
    #[serde(default)]
    parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    context: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    required_capability: Option<String>,
    #[serde(default)]
    repo: Option<String>,
    #[serde(default)]
    background: bool,
    /// Spec del dúo: objeto {pair?, proposer?, verifiers?, max_rounds?,
    /// allow_mutation?, verifier_mode?}, string (nombre de par) o true.
    /// Se mergea en parameters.duo — el intercept de execute() lo toma.
    #[serde(default)]
    duo: Option<serde_json::Value>,
}

async fn execute_duo_endpoint(req: HttpRequest, payload: web::Json<DuoRequest>) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let req = payload.into_inner();
    let mut parameters: serde_json::Map<String, serde_json::Value> =
        req.parameters.unwrap_or_default();
    if let Some(d) = req.duo {
        parameters.insert("duo".to_string(), d);
    }
    if let Some(goal) = req.goal {
        parameters
            .entry("goal".to_string())
            .or_insert_with(|| serde_json::Value::String(goal));
    }
    let exec = AgentExecutionRequest {
        task_id: req.task_id,
        agent_name: req.agent_name,
        task_type: Some(
            req.task_type
                .or(req.task)
                .unwrap_or_else(|| "duo".to_string()),
        ),
        task: None,
        parameters: Some(parameters),
        context: req.context,
        required_capability: req.required_capability,
        repo: req.repo,
        background: req.background,
        priority: None,
    };
    // Gate VC ya aplicado al entrar al handler (scope subagents:execute).
    execute_agent_dispatch(web::Json(exec)).await
}

/// POST /api/v1/subagents/patch-edits — oráculo generando edits
/// {search, replace} para un archivo. TECH_LEAD (y cualquier caller
/// externo) usa esta capacidad en vez de un LLM propose propio:
/// mismo prompt probado de goal_pipeline, anchor-check exactly-once,
/// retry con feedback, modelo rápido (BYEBUT_ORACLE_MODEL, default
/// gemini-flash-lite). Fail-open: sin edits válidos → edits:null.
#[derive(Debug, Deserialize, serde::Serialize)]
struct OraclePatchEditsRequest {
    /// Path del archivo (informativo para el prompt).
    file_path: String,
    /// Qué cambio implementar (diagnóstico + mejora).
    instruction: String,
    /// Briefing opcional del oráculo.
    #[serde(default)]
    briefing: Option<String>,
    /// Contenido/excerpt real del archivo — los anchors `search` deben
    /// copiarse TEXTUAL de acá.
    #[serde(default)]
    excerpt: Option<String>,
}

async fn oracle_patch_edits_endpoint(
    req: HttpRequest,
    payload: web::Json<OraclePatchEditsRequest>,
) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let body = payload.into_inner();
    let manifest = rust_autonomous_sidecar::subagents::import_manifest::manifest_for_file(
        &body.file_path,
        None,
    );
    match rust_autonomous_sidecar::subagents::goal_pipeline::oracle_patch_edits(
        &body.file_path,
        &body.instruction,
        body.briefing.as_deref(),
        body.excerpt.as_deref(),
        manifest.as_deref(),
    )
    .await
    {
        Some(edits) => HttpResponse::Ok().json(serde_json::json!({ "edits": edits })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "edits": serde_json::Value::Null,
            "error": "oracle no produjo edits válidos"
        })),
    }
}

/// GET /api/v1/subagents/duo/pairs — pares proposer↔verifier declarados
/// en agent_contracts::DUO_PAIRS con scopes y config de entorno.
async fn duo_pairs() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::agent_contracts::duo_pairs_report())
}

/// GET /api/v1/subagents/duo/stats — agregados de convergencia desde
/// .agents/data/duo_traces.jsonl: totales, tasa de approve, rondas
/// promedio, breakdown por par/veredicto/origen (auto vs opt-in).
/// Pensado para evaluar el costo/beneficio de BYEBUT_DUO_AUTO.
async fn duo_stats() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::subagents::duo::duo_stats())
}

/// GET /api/v1/subagents/duo/trace/{task_id} — traza completa del debate
/// (.agents/data/duo/{task_id}.json). 404 si el dúo no corrió/no persistió.
async fn duo_trace(path: web::Path<String>) -> HttpResponse {
    let task_id = path.into_inner();
    // Los task_id del sistema son UUIDs/slugs seguros; validamos igual —
    // defensa en profundidad antes de tocar el filesystem.
    if task_id.is_empty()
        || task_id.len() > 128
        || !task_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "invalid task_id"
        }));
    }
    let trace_path = rust_autonomous_sidecar::subagents::duo::trace_path_for(&task_id);
    match std::fs::read_to_string(&trace_path) {
        Ok(content) => match serde_json::from_str::<serde_json::Value>(&content) {
            Ok(v) => HttpResponse::Ok().json(v),
            Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("trace corrupt: {e}"),
                "path": trace_path.display().to_string(),
            })),
        },
        Err(_) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "duo trace not found",
            "task_id": task_id,
            "hint": "El trace se escribe al completar el dúo en .agents/data/duo/{task_id}.json",
        })),
    }
}

// ─── Evolution Ledger — gobernanza de auto-mejora ──────────────────────
//
// PROPONER → DEBATIR (duo real) → GOBERNAR (decisión humana) → APRENDER.
// El ledger NUNCA aplica cambios solo: `applied` es una marca registrada
// tras aprobación humana; la mutación real pasa por PatchAgent/manual.
// Kill-switch: BYEBUT_EVOLUTION=off → 503 en todos los endpoints.

fn evolution_disabled_response() -> Option<HttpResponse> {
    if rust_autonomous_sidecar::subagents::evolution::evolution_disabled() {
        Some(HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "EVOLUTION_DISABLED",
            "hint": "BYEBUT_EVOLUTION=off — el ledger de evolución está apagado",
        })))
    } else {
        None
    }
}

/// Mapea errores EVOLUTION_* a status HTTP honestos.
fn evolution_error(e: String) -> HttpResponse {
    if e.starts_with("EVOLUTION_SPEC") {
        HttpResponse::BadRequest().json(serde_json::json!({ "error": e }))
    } else if e.starts_with("EVOLUTION_NOT_FOUND") {
        HttpResponse::NotFound().json(serde_json::json!({ "error": e }))
    } else if e.starts_with("EVOLUTION_STATE") {
        HttpResponse::Conflict().json(serde_json::json!({ "error": e }))
    } else {
        HttpResponse::InternalServerError().json(serde_json::json!({ "error": e }))
    }
}

/// POST /api/v1/subagents/evolution/proposals — crear propuesta de evolución.
async fn evolution_propose(
    payload: web::Json<rust_autonomous_sidecar::subagents::evolution::CreateProposalRequest>,
) -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    match rust_autonomous_sidecar::subagents::evolution::create_proposal(payload.into_inner()) {
        Ok(p) => HttpResponse::Ok().json(p),
        Err(e) => evolution_error(e),
    }
}

/// GET /api/v1/subagents/evolution/proposals?status=awaiting_approval
async fn evolution_list(query: web::Query<HashMap<String, String>>) -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    let status = query.get("status").map(|s| s.as_str());
    match rust_autonomous_sidecar::subagents::evolution::list_proposals(status) {
        Ok(list) => HttpResponse::Ok().json(serde_json::json!({
            "total": list.len(),
            "proposals": list,
        })),
        Err(e) => evolution_error(e),
    }
}

/// GET /api/v1/subagents/evolution/proposals/{id}
async fn evolution_get(path: web::Path<String>) -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    match rust_autonomous_sidecar::subagents::evolution::get_proposal(&path.into_inner()) {
        Ok(p) => HttpResponse::Ok().json(p),
        Err(e) => evolution_error(e),
    }
}

/// POST /api/v1/subagents/evolution/proposals/{id}/debate — corre el dúo
/// proposer↔verifier real sobre la propuesta. El veredicto queda en
/// `debate` y la propuesta pasa a `awaiting_approval` — la decisión
/// sigue siendo humana.
async fn evolution_debate(path: web::Path<String>) -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    let id = path.into_inner();
    let proposal = match rust_autonomous_sidecar::subagents::evolution::begin_debate(&id) {
        Ok(p) => p,
        Err(e) => return evolution_error(e),
    };

    let mut duo_spec = serde_json::json!({
        "pair": proposal.duo_pair.clone().unwrap_or_else(|| "plan-verify".to_string()),
    });
    if let Some(p) = proposal.duo_proposer.clone() {
        duo_spec["proposer"] = serde_json::json!(p);
    }
    if !proposal.duo_verifiers.is_empty() {
        duo_spec["verifiers"] = serde_json::json!(proposal.duo_verifiers);
    }

    let mut parameters = std::collections::HashMap::new();
    parameters.insert("duo".to_string(), duo_spec);
    parameters.insert(
        "goal".to_string(),
        serde_json::json!(format!(
            "Debate de propuesta de evolución '{}' ({}): {} — {}",
            proposal.title,
            proposal.kind,
            proposal.rationale,
            serde_json::to_string(&proposal.target).unwrap_or_default()
        )),
    );
    parameters.insert(
        "evolution_proposal".to_string(),
        serde_json::json!(&proposal),
    );

    let task = Task {
        task_id: format!("evo-{}", proposal.id),
        task_type: "duo".to_string(),
        parameters,
        context: None,
        required_capability: None,
        agent_name: None,
    };

    let orchestrator = build_orchestrator().await;
    let result = orchestrator.execute(&task).await;

    // Si el dúo falló por spec/config, devolver la propuesta a `proposed`
    // con el error — no dejarla colgada en `debating`.
    if !result.success {
        let _ = rust_autonomous_sidecar::subagents::evolution::abort_debate(
            &id,
            result.error.as_deref().unwrap_or("duo execution failed"),
        );
        return HttpResponse::Ok().json(serde_json::json!({
            "success": false,
            "proposal_id": id,
            "error": result.error,
            "hint": "La propuesta volvió a estado 'proposed' — corregir y reintentar /debate",
        }));
    }

    match rust_autonomous_sidecar::subagents::evolution::record_debate(
        &id,
        &result.task_id,
        result.result.clone(),
        result.execution_time_ms,
    ) {
        Ok(p) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "proposal": p,
            "verdict": result.result.get("final_verdict"),
        })),
        Err(e) => evolution_error(e),
    }
}

/// POST /api/v1/subagents/evolution/proposals/{id}/decision — decisión
/// humana: approve | reject | applied | rollback.
async fn evolution_decision(
    path: web::Path<String>,
    payload: web::Json<rust_autonomous_sidecar::subagents::evolution::DecisionRequest>,
) -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    let id = path.into_inner();
    match rust_autonomous_sidecar::subagents::evolution::record_decision(&id, payload.into_inner())
    {
        Ok(p) => HttpResponse::Ok().json(p),
        Err(e) => evolution_error(e),
    }
}

/// GET /api/v1/subagents/evolution/status — conteos + costo + config.
async fn evolution_status() -> HttpResponse {
    if let Some(r) = evolution_disabled_response() {
        return r;
    }
    HttpResponse::Ok().json(rust_autonomous_sidecar::subagents::evolution::status_report())
}

/// GET /api/v1/subagents/guardian/briefing — último briefing generado
/// por GuardianBriefingAgent (archivo .agents/guardian/briefing-latest.json).
/// 404 si nunca corrió — el frontend puede disparar /subagents/execute.
async fn get_guardian_briefing() -> HttpResponse {
    let workspace = std::env::var("BYEBUT_WORKSPACE_ROOT")
        .map(std::path::PathBuf::from)
        .ok()
        .or_else(|| {
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .map(|p| p.to_path_buf())
        })
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    let path = workspace.join(".agents/guardian/briefing-latest.json");
    match std::fs::read_to_string(&path) {
        Ok(body) => match serde_json::from_str::<serde_json::Value>(&body) {
            Ok(json) => HttpResponse::Ok().json(json),
            Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("briefing file is not valid JSON: {}", e)
            })),
        },
        Err(_) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "no briefing yet — POST /api/v1/subagents/execute {agent_name:'GuardianBriefingAgent'} to generate one"
        })),
    }
}

async fn execute_agent(
    req: HttpRequest,
    payload: web::Json<AgentExecutionRequest>,
) -> HttpResponse {
    // AgentCredential gate (dogfooding identidad soberana): scope
    // "subagents:execute". Modo audit por default — ver agent_vc.rs.
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    execute_agent_dispatch(payload).await
}

/// Dispatch interno de /execute — sin gate VC (lo aplican los handlers
/// HTTP que lo envuelven: execute_agent, duo, engine, tasks).
async fn execute_agent_dispatch(payload: web::Json<AgentExecutionRequest>) -> HttpResponse {
    let req = payload.into_inner();
    if req.background {
        let (task_id, agent_name) = submit_async_task(req);
        return accepted_response(&task_id, agent_name.as_deref().unwrap_or("Agent"));
    }
    let response = execute_agent_request(req).await;

    let agent_not_registered = response.error.as_deref().is_some_and(|error| {
        error.contains("is not registered in orchestrator")
            || error.contains("No agent matches task_type")
    });

    let status = if response.success {
        actix_web::http::StatusCode::OK
    } else if response
        .error
        .as_deref()
        .is_some_and(|e| e.starts_with("pending_approval:"))
    {
        // Gate de capacidad: la task quedó en la cola de aprobación humana.
        actix_web::http::StatusCode::ACCEPTED
    } else if response
        .error
        .as_deref()
        .is_some_and(|e| e.starts_with("DUO_SPEC") || e.starts_with("DUO_DISABLED"))
    {
        // Spec de dúo inválido o kill-switch — error del caller, no del server.
        actix_web::http::StatusCode::BAD_REQUEST
    } else if agent_not_registered {
        actix_web::http::StatusCode::NOT_FOUND
    } else {
        actix_web::http::StatusCode::INTERNAL_SERVER_ERROR
    };

    HttpResponse::build(status).json(response)
}

/// Construye el orchestrator con la config canónica del servicio:
/// PredictionBridge siempre activo (loop predict→execute→learn contra
/// :8087) y caché Redis cuando REDIS_URL está definido. Compartido por
/// execute, pipeline y goal para que todos los endpoints corran con la
/// misma instrumentación (predictor, feedback, carbon).
async fn build_orchestrator() -> SubagentOrchestrator {
    let prediction_bridge =
        std::sync::Arc::new(rust_autonomous_sidecar::learning::PredictionBridge::new());
    if env::var("REDIS_URL").is_ok() {
        match SubagentOrchestrator::with_cache_and_bridge(Some(prediction_bridge.clone())).await {
            Ok(orch) => {
                tracing::info!("Redis cache + PredictionBridge enabled for autonomous sidecar");
                orch
            }
            Err(e) => {
                tracing::warn!(
                    "Failed to initialize Redis cache, proceeding with bridge only: {}",
                    e
                );
                SubagentOrchestrator::with_prediction_bridge(Some(prediction_bridge))
            }
        }
    } else {
        SubagentOrchestrator::with_prediction_bridge(Some(prediction_bridge))
    }
}

/// Núcleo de ejecución compartido por el endpoint síncrono y el async.
/// Devuelve la respuesta serializable; el caller decide el status HTTP.
async fn execute_agent_request(payload: AgentExecutionRequest) -> AgentExecutionResponse {
    let task_type = payload
        .task_type
        .clone()
        .or_else(|| payload.task.clone())
        .unwrap_or_else(|| "workflow".to_string());

    let task_id = payload
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let mut parameters: std::collections::HashMap<String, serde_json::Value> = payload
        .parameters
        .clone()
        .unwrap_or_default()
        .into_iter()
        .collect();
    // `repo` top-level del request → parameters.repo para que task_repo
    // lo resuelva igual que cualquier otra key (parameters gana sobre
    // context; si ya venía en parameters no se pisa).
    if let Some(repo) = payload.repo.as_deref() {
        parameters
            .entry("repo".to_string())
            .or_insert_with(|| serde_json::Value::String(repo.to_string()));
    }
    let task = Task {
        task_id: task_id.clone(),
        task_type: task_type.clone(),
        parameters,
        context: payload
            .context
            .as_ref()
            .map(|ctx| ctx.clone().into_iter().collect()),
        required_capability: payload.required_capability.clone(),
        agent_name: payload.agent_name.clone(),
    };

    let orchestrator = build_orchestrator().await;

    // execute() cubre ambos casos: parameters.chain → execute_chain,
    // y agent_name explícito (payload o task.agent_name) → execute_for_agent.
    let wall_start = std::time::Instant::now();
    let result = orchestrator.execute(&task).await;
    let wall_ms = wall_start.elapsed().as_millis() as u64;
    let agent_not_registered = result.error.as_deref().is_some_and(|error| {
        error.contains("is not registered in orchestrator")
            || error.contains("No agent matches task_type")
    });
    let pending_approval = result
        .error
        .as_deref()
        .is_some_and(|e| e.starts_with("pending_approval:"));
    let containment_verdict = result.error.as_deref().and_then(|e| {
        if e.starts_with("CONTAINMENT HALT") {
            Some("CONTAINMENT_HALT")
        } else if e.starts_with("CONTAINMENT THROTTLED") {
            Some("CONTAINMENT_THROTTLED")
        } else if e.starts_with("CONTAINMENT REJECTED") {
            Some("CONTAINMENT_REJECTED")
        } else {
            None
        }
    });

    // Fase 3: Performance - Actualizar métricas
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(result.execution_time_ms, Ordering::Relaxed);

    let response = AgentExecutionResponse {
        success: result.success,
        task_id: result.task_id,
        agent_name: result.agent_name,
        result: result.result,
        execution_time_ms: result.execution_time_ms,
        wall_time_ms: wall_ms,
        overhead_ms: wall_ms.saturating_sub(result.execution_time_ms),
        error: result.error.clone(),
        error_code: if result.success {
            None
        } else if pending_approval {
            Some("PENDING_APPROVAL".to_string())
        } else if agent_not_registered {
            Some("AGENT_NOT_REGISTERED".to_string())
        } else if let Some(code) = containment_verdict {
            Some(code.to_string())
        } else {
            Some("EXECUTION_FAILED".to_string())
        },
    };

    // Event backbone: publicar agent.completed al stream Redis (si REDIS_URL).
    // Cubre sync + async + engine (todos pasan por execute_agent_request).
    // `repo` = repo declarado por el task (o default del deployment) —
    // namespacing multi-repo del event bus.
    publish_agent_event(
        &response.task_id,
        &response.agent_name,
        &task_type,
        response.success,
        response.error.as_deref(),
        response.execution_time_ms,
        Some(response.wall_time_ms),
        Some(rust_autonomous_sidecar::repo_scope::resolved_repo(&task)),
        agent_prediction_payload(&response.result),
    );
    response
}

/// Extrae el contexto predictivo del resultado enriquecido
/// (`agent_performance_prediction`, `timing_prediction`,
/// `agent_selection_mode`, `agent_instinct`) y lo empaqueta como
/// `payload.prediction` del evento `agent.completed`. El event hub lo
/// usa para calibración predicho-vs-real en /capacity — sin esto el
/// score del predictor quedaba solo en la respuesta HTTP y se perdía.
fn agent_prediction_payload(result: &serde_json::Value) -> Option<serde_json::Value> {
    let perf = result.get("agent_performance_prediction");
    let timing = result.get("timing_prediction");
    let mode = result.get("agent_selection_mode").and_then(|v| v.as_str());
    let instinct = result.get("agent_instinct");
    if perf.is_none() && timing.is_none() && mode.is_none() && instinct.is_none() {
        return None;
    }
    Some(serde_json::json!({
        "prediction": {
            "score": perf.and_then(|p| p.get("score")).and_then(|v| v.as_f64()),
            "confidence": perf.and_then(|p| p.get("confidence")).and_then(|v| v.as_f64()),
            "samples": perf.and_then(|p| p.get("samples")).and_then(|v| v.as_u64()),
            "source": perf.and_then(|p| p.get("source")).and_then(|v| v.as_str()),
            "selection_mode": mode,
            "instinct": instinct.map(|i| serde_json::json!({
                "winner": i.get("winner"),
                "chosen": i.get("chosen"),
                "overridden": i.get("overridden"),
            })),
            "timing_predicted_ms": timing.and_then(|t| t.get("predicted_ms")).and_then(|v| v.as_f64()),
            "timing_confidence": timing.and_then(|t| t.get("confidence")).and_then(|v| v.as_f64()),
        }
    }))
}

/// XADD fire-and-forget a `byebut:agent_events` + dispatch al EventHub
/// local (stats en `event_hub`). No bloquea ni propaga errores:
/// Redis es un sink de observabilidad, nunca una dependencia del path crítico.
fn publish_agent_event(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    success: bool,
    error: Option<&str>,
    execution_time_ms: u64,
    wall_time_ms: Option<u64>,
    repo: Option<String>,
    payload: Option<serde_json::Value>,
) {
    // publish_agent_outcome reclasifica pending_approval (capability
    // gate) como agent.pending_approval con success=None — no descuenta
    // el success_rate del agente (no ejecutó ni falló).
    rust_autonomous_sidecar::event_hub::publish_agent_outcome(
        task_id,
        agent_name,
        task_type,
        success,
        error,
        execution_time_ms,
        wall_time_ms,
        repo,
        payload,
    );
}

// ─── Canonical Dataset Refresh (training loop wiring) ─────────────────
//
// Los agentes RAG (predictions.rs) sirven few-shot desde un CanonicalDataset
// en memoria. Estos endpoints + la tarea periódica `spawn_dataset_refresher`
// cierran el loop: dataset canónico en disco → memoria → inferencia, sin
// reiniciar el proceso.

async fn reload_dataset() -> HttpResponse {
    match rust_autonomous_sidecar::subagents::predictions::reload_canonical_dataset() {
        Ok(examples) => {
            tracing::info!("Canonical dataset reloaded manually: {} examples", examples);
            HttpResponse::Ok().json(serde_json::json!({
                "reloaded": true,
                "examples": examples,
                "timestamp": chrono::Utc::now().to_rfc3339(),
            }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "reloaded": false,
            "error": e,
        })),
    }
}

/// GET /events — stats del event bus: totales, top agentes por failure_rate
/// y últimos eventos. Lo consume ObservabilityAgent y cualquier dashboard.
async fn event_bus_stats() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::event_hub::stats_snapshot())
}

/// Contrato declarativo de un agente (agent_contracts.rs): propósito,
/// keywords de routing, inputs/outputs, límites operativos, write_scope,
/// fallback y referencias. `null` si el agente no tiene contrato.
fn contract_fields_for(agent_name: &str) -> serde_json::Value {
    rust_autonomous_sidecar::agent_contracts::contract_for(agent_name)
        .map(|c| serde_json::json!({
            "purpose": c.purpose,
            "task_types": c.task_types,
            "inputs": c.inputs,
            "outputs": c.outputs,
            "limits": c.limits,
            "write_scope": c.write_scope,
            "wall_budget_ms": rust_autonomous_sidecar::agent_contracts::wall_budget_ms(agent_name),
            "fallback": c.fallback,
            "references": c.references,
        }))
        .unwrap_or(serde_json::Value::Null)
}

/// Query params de /capacity: `?repo=<tag>` scopea las métricas a un
/// workspace (namespacing multi-repo); sin repo = vista global.
#[derive(serde::Deserialize)]
struct CapacityQuery {
    repo: Option<String>,
}

/// GET /capacity — capacidad real por agente medida del event bus.
/// `capacity_pct` = éxito% sobre ejecuciones con resultado conocido;
/// `null` para agentes registrados que nunca corrieron.
/// Cada fila incluye `contract` (propósito/límites/inputs del agente) —
/// el dashboard puede mostrar qué hace cada agente sin otra llamada.
/// Con `?repo=` las filas solo cuentan eventos de ese repo y cada una
/// trae `prediction` (calibración predicho-vs-real) scoped.
async fn agent_capacity(query: web::Query<CapacityQuery>) -> HttpResponse {
    let repo = query
        .repo
        .as_deref()
        .map(str::trim)
        .filter(|r| !r.is_empty());
    let mut snapshot = match repo {
        Some(r) => rust_autonomous_sidecar::event_hub::capacity_snapshot_for_repo(r),
        None => rust_autonomous_sidecar::event_hub::capacity_snapshot(),
    };
    let registered = cached_registered_agents();
    let registered_total = registered.len();
    let seen: std::collections::HashSet<String> = snapshot["agents"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|v| v["agent"].as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let mut no_data: Vec<serde_json::Value> = registered
        .iter()
        .filter(|name| !seen.contains(name.as_str()))
        .map(|name| {
            serde_json::json!({
                "agent": name,
                "executions": 0,
                "successes": 0,
                "failures": 0,
                "success_rate": null,
                "capacity_pct": null,
                "avg_ms": null,
                "last_event_at": null,
                "status": "registered_no_data",
                "contract": contract_fields_for(name),
            })
        })
        .collect();
    if let Some(arr) = snapshot["agents"].as_array_mut() {
        for row in arr.iter_mut() {
            if let Some(name) = row["agent"].as_str() {
                row["contract"] = contract_fields_for(name);
            }
        }
        arr.append(&mut no_data);
    }
    if let Some(obj) = snapshot.as_object_mut() {
        obj.insert(
            "agents_registered".to_string(),
            serde_json::json!(registered_total),
        );
    }
    HttpResponse::Ok().json(snapshot)
}

/// GET /contracts — contrato declarativo de cada agente registrado
/// (agent_contracts.rs), enriquecido con las métricas vivas del event bus
/// (mismo join que /capacity pero keyed por contrato). Sirve para que
/// tooling/agentes externos sepan qué esperar de cada agente sin leer
/// el código Rust. Publica schemas machine-readable para agentes con
/// contratos de parámetros y entorno completos.
#[derive(Default)]
struct AgentAuditStats {
    executions: u64,
    successes: u64,
    failures: u64,
    caller_errors: u64,
    agent_errors: u64,
    infra_errors: u64,
    unclassified_errors: u64,
}

fn aggregate_agent_audit(contents: &str) -> HashMap<String, AgentAuditStats> {
    let mut by_agent = HashMap::<String, AgentAuditStats>::new();
    for (index, line) in contents.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        let row: serde_json::Value = match serde_json::from_str(line) {
            Ok(row) => row,
            Err(error) => {
                tracing::warn!(line = index + 1, %error, "invalid agent audit JSONL row");
                continue;
            }
        };
        if row["kind"] != "agent_execute" {
            continue;
        }
        let (Some(agent), Some(success)) = (row["agent"].as_str(), row["success"].as_bool()) else {
            tracing::warn!(line = index + 1, "agent audit row missing agent or success");
            continue;
        };
        let stats = by_agent.entry(agent.to_string()).or_default();
        stats.executions += 1;
        if success {
            stats.successes += 1;
            continue;
        }

        stats.failures += 1;
        let failure_kind = row["failure_kind"]
            .as_str()
            .map(str::to_string)
            .unwrap_or_else(|| {
                rust_autonomous_sidecar::subagents::classify_failure_kind(row["error"].as_str())
                    .to_string()
            });
        match failure_kind.as_str() {
            "caller_error" => stats.caller_errors += 1,
            "agent_error" => stats.agent_errors += 1,
            "infra_error" => stats.infra_errors += 1,
            _ => stats.unclassified_errors += 1,
        }
    }
    by_agent
}

fn caller_failure_share(stats: &AgentAuditStats) -> Option<f64> {
    (stats.failures > 0).then(|| stats.caller_errors as f64 / stats.failures as f64)
}

fn agent_audit_stats() -> Result<HashMap<String, AgentAuditStats>, std::io::Error> {
    let contents =
        std::fs::read_to_string(rust_autonomous_sidecar::subagents::middleware::audit_path())?;
    Ok(aggregate_agent_audit(&contents))
}

fn audit_stats_json(stats: Option<&AgentAuditStats>) -> serde_json::Value {
    let Some(stats) = stats else {
        return serde_json::json!({
            "audit_available": false,
            "audit_executions": 0,
            "caller_error_rate": null,
            "agent_error_rate": null,
            "caller_health": null,
            "failure_breakdown": {
                "total_failures": 0,
                "caller_errors": 0,
                "agent_errors": 0,
                "infra_errors": 0,
                "unclassified_errors": 0,
                "caller_failure_share": null,
                "agent_failure_share": null,
            },
        });
    };

    let eligible_executions = stats.executions.saturating_sub(stats.caller_errors);
    let caller_error_rate = caller_failure_share(stats);
    let agent_error_rate = if eligible_executions > 0 {
        Some(stats.agent_errors as f64 / eligible_executions as f64)
    } else {
        None
    };
    let caller_failure_share = caller_failure_share(stats);
    let agent_failure_share = if stats.failures > 0 {
        Some(stats.agent_errors as f64 / stats.failures as f64)
    } else {
        None
    };

    serde_json::json!({
        "audit_available": true,
        "audit_executions": stats.executions,
        "caller_error_rate": caller_error_rate,
        "agent_error_rate": agent_error_rate,
        "caller_health": 1.0 - (stats.caller_errors as f64 / stats.executions as f64),
        "adjusted_success_rate": if eligible_executions > 0 {
            Some(stats.successes as f64 / eligible_executions as f64)
        } else {
            None
        },
        "failure_breakdown": {
            "total_failures": stats.failures,
            "caller_errors": stats.caller_errors,
            "agent_errors": stats.agent_errors,
            "infra_errors": stats.infra_errors,
            "unclassified_errors": stats.unclassified_errors,
            "caller_failure_share": caller_failure_share,
            "agent_failure_share": agent_failure_share,
        },
    })
}

async fn agent_contracts() -> HttpResponse {
    let audit_by_agent = match agent_audit_stats() {
        Ok(stats) => stats,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => HashMap::new(),
        Err(error) => {
            tracing::warn!(%error, "could not read agent audit for contracts metrics");
            HashMap::new()
        }
    };
    let capacity = rust_autonomous_sidecar::event_hub::capacity_snapshot();
    let stats_by_agent: std::collections::HashMap<String, serde_json::Value> = capacity["agents"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| {
                    v["agent"]
                        .as_str()
                        .map(|name| (name.to_string(), v.clone()))
                })
                .collect()
        })
        .unwrap_or_default();

    let registered: std::collections::HashSet<&str> = cached_registered_agents()
        .iter()
        .map(String::as_str)
        .collect();

    let mut contracts: Vec<serde_json::Value> = rust_autonomous_sidecar::agent_contracts::all()
        .iter()
        .filter(|c| registered.contains(c.agent))
        .map(|c| {
            let mut obj = serde_json::json!(c);
            if let Some(schema) = rust_autonomous_sidecar::agent_contracts::request_schema(c.agent)
            {
                obj["parameter_fields"] = serde_json::json!(schema.parameter_fields);
                obj["env_vars"] = serde_json::json!(schema.env_vars);
            }
            // Alloy 3e: deps reales agente→agente (duo verifier→proposer
            // + consumidores de reports/*.json). Aditivo — no rompe el
            // shape del contrato.
            let deps = rust_autonomous_sidecar::agent_contracts::agent_dependencies(c.agent);
            if !deps.is_empty() {
                obj["depends_on"] = serde_json::json!(deps);
            }
            // Panteón (docs/FRACTAL_PANTEON.md): figura + dominio del
            // agente. Aditivo — el ID técnico no cambia.
            if let Some(p) = rust_autonomous_sidecar::pantheon::pantheon_for(c.agent) {
                obj["pantheon"] = serde_json::json!({
                    "figure": p.figure,
                    "domain": p.domain,
                });
            }
            if let Some(stats) = stats_by_agent.get(c.agent) {
                let audit = audit_stats_json(audit_by_agent.get(c.agent));
                let success_rate = if audit["audit_available"].as_bool() == Some(true) {
                    audit["adjusted_success_rate"].clone()
                } else {
                    stats["success_rate"].clone()
                };
                obj["stats"] = serde_json::json!({
                    "executions": stats["executions"],
                    "success_rate": success_rate,
                    "capacity_pct": stats["capacity_pct"],
                    "p95_ms": stats["p95_ms"],
                    "last_event_at": stats["last_event_at"],
                    "audit_available": audit["audit_available"],
                    "audit_executions": audit["audit_executions"],
                    "caller_error_rate": audit["caller_error_rate"],
                    "agent_error_rate": audit["agent_error_rate"],
                    "caller_health": audit["caller_health"],
                    "failure_breakdown": audit["failure_breakdown"],
                });
            } else {
                let audit = audit_stats_json(audit_by_agent.get(c.agent));
                obj["stats"] = serde_json::json!({
                    "executions": audit["audit_executions"],
                    "success_rate": audit["adjusted_success_rate"],
                    "capacity_pct": null,
                    "p95_ms": null,
                    "last_event_at": null,
                    "audit_available": audit["audit_available"],
                    "audit_executions": audit["audit_executions"],
                    "caller_error_rate": audit["caller_error_rate"],
                    "agent_error_rate": audit["agent_error_rate"],
                    "caller_health": audit["caller_health"],
                    "failure_breakdown": audit["failure_breakdown"],
                });
            }
            obj
        })
        .collect();
    contracts.sort_by(|a, b| a["agent"].as_str().cmp(&b["agent"].as_str()));

    HttpResponse::Ok().json(serde_json::json!({
        "count": contracts.len(),
        "contracts": contracts,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// GET /api/v1/subagents/pantheon — índice liviano del panteón
/// (docs/FRACTAL_PANTEON.md): agent + figure + domain + task_types.
/// Es el "mapa" que un router carga para enrutar sin bajar a los cuerpos.
async fn pantheon_index() -> HttpResponse {
    let entries = rust_autonomous_sidecar::pantheon::index_json();
    HttpResponse::Ok().json(serde_json::json!({
        "count": entries.len(),
        "pantheon": entries,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Último reporte del smoke runner (scheduler o POST manual). Lo lee
/// `GET /api/v1/subagents/smoke/last` — el dashboard/operator ve el
/// estado de wiring sin disparar una corrida nueva.
static LAST_SMOKE_REPORT: std::sync::OnceLock<std::sync::RwLock<Option<serde_json::Value>>> =
    std::sync::OnceLock::new();

fn last_smoke_store() -> &'static std::sync::RwLock<Option<serde_json::Value>> {
    LAST_SMOKE_REPORT.get_or_init(|| std::sync::RwLock::new(None))
}

/// Gauges Prometheus del último smoke: `byebut_smoke_probes_failed`
/// (-1 = nunca corrió), `byebut_smoke_probes_passed` y
/// `byebut_smoke_last_run_timestamp_seconds`. Los actualiza
/// `publish_smoke_report`; la alerta vive en monitoring/sidecar-alerts.yml.
static SMOKE_LAST_FAILED: AtomicI64 = AtomicI64::new(-1);
static SMOKE_LAST_PASSED: AtomicI64 = AtomicI64::new(0);
static SMOKE_LAST_RUN_TS: AtomicI64 = AtomicI64::new(0);

/// Corre las SMOKE_PROBES ejecutables y agrega probes de registro para
/// agentes cuyo scope no permite una ejecución automática segura.
/// ({total, passed, failed, results[], wall_ms}).
/// Puertos gobernados que cada agente `delegates_http` necesita vivo
/// para su sonda. Agentes sin mapeo (ObservabilityAgent → Alertmanager
/// :9093, WiringAuditAgent → Express :3102) no se skipean: esos
/// servicios no son dormibles por diseño.
fn delegate_probe_ports(agent: &str) -> &'static [u16] {
    match agent {
        "CasinoGameAgent" | "AssetGeneratorAgent" | "PluginBuilderAgent" => &[8090],
        "ContextBrokerAgent" | "DocumentationAgent" | "PredictionsAgent" | "WebSearchAgent" => {
            &[8087]
        }
        "FusionDelegateAgent" => &[8092],
        _ => &[],
    }
}

fn build_registry_probe_results(
    task_probe_agents: &std::collections::HashSet<&str>,
    registered_agents: &[String],
) -> Vec<serde_json::Value> {
    use rust_autonomous_sidecar::agent_contracts;

    let registered: std::collections::HashSet<&str> =
        registered_agents.iter().map(String::as_str).collect();
    let contracted: std::collections::HashSet<&str> = agent_contracts::all()
        .iter()
        .map(|contract| contract.agent)
        .collect();
    let mut results = Vec::new();

    for contract in agent_contracts::all() {
        if task_probe_agents.contains(contract.agent) {
            continue;
        }
        let is_registered = registered.contains(contract.agent);
        let task_type = contract.task_types.first().copied();
        let error = if !is_registered {
            Some("agent contract is not registered in SubagentOrchestrator")
        } else if task_type.is_none() {
            Some("agent contract has no task_type for registry probe")
        } else {
            None
        };
        results.push(serde_json::json!({
            "agent": contract.agent,
            "task_type": task_type,
            "probe_kind": "registry",
            "ok": error.is_none(),
            "wall_ms": 0,
            "error": error,
            "result_preview": null,
        }));
    }

    for agent in registered_agents
        .iter()
        .filter(|agent| !contracted.contains(agent.as_str()))
    {
        results.push(serde_json::json!({
            "agent": agent,
            "task_type": null,
            "probe_kind": "registry",
            "ok": false,
            "wall_ms": 0,
            "error": "registered agent has no contract",
            "result_preview": null,
        }));
    }

    results
}

/// Wrapper: todo el smoke corre con demanda suprimida — las sondas
/// verifican que los servicios activos respondan, pero no cuentan como
/// uso ni despiertan dormidos (un probe no es demanda; si no, el smoke
/// de 15min + post-wake mantendría despierta la flota entera).
async fn run_smoke_report() -> serde_json::Value {
    let _guard = rust_autonomous_sidecar::power::suppress_demand();
    run_smoke_report_inner().await
}

/// POST /smoke y el scheduler periódico.
async fn run_smoke_report_inner() -> serde_json::Value {
    use rust_autonomous_sidecar::agent_contracts::SMOKE_PROBES;
    // Timeout por sonda configurable: bajo saturación del sidecar (missions
    // paralelas, LLM en CPU) 50s no alcanza y una barrida entera falla por
    // timeout → cuarentena masiva espuria (incidente 2026-12-19: 17 agentes
    // en cuarentena por un solo sweep cargado). Default 90s.
    let smoke_timeout_secs = env::var("BYEBUT_SMOKE_TIMEOUT_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .filter(|v| *v > 0)
        .unwrap_or(90);
    let smoke_timeout = std::time::Duration::from_secs(smoke_timeout_secs);
    let started = std::time::Instant::now();

    // Sondas skip-asleep: si el Power Governor tiene dormido el sidecar
    // que la sonda necesita, la sonda reporta `skipped_asleep` (ok=true —
    // asleep es un estado válido, no una falla) en vez de despertarlo.
    // Un probe no es demanda real: si lo dejáramos, el smoke de 15min
    // mantendría despiertos a todos los delegates para siempre.
    let asleep_ports: std::collections::HashSet<u16> = {
        let status = rust_autonomous_sidecar::power::status_json(false).await;
        status
            .get("services")
            .and_then(|s| s.as_array())
            .map(|arr| {
                arr.iter()
                    .filter(|s| s.get("state").and_then(|v| v.as_str()) == Some("asleep"))
                    .filter_map(|s| s.get("port").and_then(|p| p.as_u64()).map(|p| p as u16))
                    .collect()
            })
            .unwrap_or_default()
    };

    let mut results = Vec::new();
    let mut set = tokio::task::JoinSet::new();
    let task_probe_agents: std::collections::HashSet<&str> =
        SMOKE_PROBES.iter().map(|probe| probe.agent).collect();
    for probe in SMOKE_PROBES {
        let needs = delegate_probe_ports(probe.agent);
        if !needs.is_empty() && needs.iter().any(|p| asleep_ports.contains(p)) {
            results.push(serde_json::json!({
                "agent": probe.agent,
                "task_type": probe.task_type,
                "probe_kind": "execution",
                "ok": true,
                "skipped_asleep": true,
                "wall_ms": 0,
                "error": null,
                "result_preview": null,
            }));
            continue;
        }
        let agent = probe.agent.to_string();
        let task_type = probe.task_type.to_string();
        let params_json = probe.parameters.to_string();
        set.spawn(async move {
            let started = std::time::Instant::now();
            let parsed = serde_json::from_str::<serde_json::Value>(&params_json)
                .ok()
                .and_then(|v| v.as_object().cloned());
            let outcome: Result<AgentExecutionResponse, String> = match parsed {
                Some(map) => {
                    let request = AgentExecutionRequest {
                        task_id: Some(format!(
                            "smoke-{}-{}",
                            agent,
                            chrono::Utc::now().timestamp_millis()
                        )),
                        agent_name: Some(agent.clone()),
                        task_type: Some(task_type.clone()),
                        task: None,
                        parameters: Some(map),
                        context: None,
                        required_capability: None,
                        repo: None,
                        background: false,
                        priority: None,
                    };
                    match tokio::time::timeout(smoke_timeout, execute_agent_request(request)).await
                    {
                        Ok(resp) if resp.success => Ok(resp),
                        Ok(resp) => {
                            Err(resp.error.unwrap_or_else(|| "execution failed".to_string()))
                        }
                        Err(_) => Err(format!("timeout after {}s", smoke_timeout.as_secs())),
                    }
                }
                None => Err("probe parameters JSON inválido".to_string()),
            };
            serde_json::json!({
                "agent": agent,
                "task_type": task_type,
                "probe_kind": "execution",
                "ok": outcome.is_ok(),
                "wall_ms": started.elapsed().as_millis() as u64,
                "error": outcome.as_ref().err().cloned(),
                "result_preview": outcome
                    .ok()
                    .map(|r| r.result.to_string().chars().take(400).collect::<String>()),
            })
        });
    }

    while let Some(joined) = set.join_next().await {
        match joined {
            Ok(v) => results.push(v),
            Err(e) => results.push(serde_json::json!({
                "agent": "unknown",
                "ok": false,
                "error": format!("probe task join error: {e}"),
            })),
        }
    }

    results.extend(build_registry_probe_results(
        &task_probe_agents,
        cached_registered_agents(),
    ));

    results.sort_by(|a, b| a["agent"].as_str().cmp(&b["agent"].as_str()));
    let passed = results
        .iter()
        .filter(|r| r["ok"].as_bool() == Some(true))
        .count();
    let execution_probes = results
        .iter()
        .filter(|r| r["probe_kind"].as_str() == Some("execution"))
        .count();
    let registry_probes = results
        .iter()
        .filter(|r| r["probe_kind"].as_str() == Some("registry"))
        .count();

    let skipped_asleep = results
        .iter()
        .filter(|r| r["skipped_asleep"].as_bool() == Some(true))
        .count();

    serde_json::json!({
        "total": results.len(),
        "passed": passed,
        "failed": results.len() - passed,
        "execution_probes": execution_probes,
        "registry_probes": registry_probes,
        "skipped_asleep": skipped_asleep,
        "wall_ms": started.elapsed().as_millis() as u64,
        "results": results,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// POST /api/v1/subagents/smoke — corre las sondas declaradas en
/// `agent_contracts::SMOKE_PROBES` (tareas seguras acotadas) en paralelo,
/// cada una con timeout; los demás contratos reciben un chequeo de registro.
/// Además de responder el reporte,
/// lo guarda como último estado y lo publica al event bus
/// (`smoke.completed`) — el scheduler periódico usa el mismo camino.
async fn smoke_agents() -> HttpResponse {
    let report = run_smoke_report().await;
    publish_smoke_report(&report);
    HttpResponse::Ok().json(report)
}

/// GET /api/v1/subagents/smoke/last — último reporte de smoke (corrida
/// manual o scheduler). 404 si nunca corrió.
async fn smoke_last() -> HttpResponse {
    let guard = last_smoke_store().read().unwrap_or_else(|e| e.into_inner());
    match guard.as_ref() {
        Some(report) => HttpResponse::Ok().json(report.clone()),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "no smoke report yet — POST /api/v1/subagents/smoke o esperar al scheduler"
        })),
    }
}

/// Persiste el último reporte y publica `smoke.completed` al event bus.
/// El evento lleva `success = (failed == 0)` y en `payload.failed_agents`
/// la lista de agentes delegates_http con wiring roto — ObservabilityAgent
/// y el dashboard lo ven sin polling extra.
fn publish_smoke_report(report: &serde_json::Value) {
    if let Ok(mut guard) = last_smoke_store().write() {
        *guard = Some(report.clone());
    }
    SMOKE_LAST_FAILED.store(report["failed"].as_i64().unwrap_or(-1), Ordering::Relaxed);
    SMOKE_LAST_PASSED.store(report["passed"].as_i64().unwrap_or(0), Ordering::Relaxed);
    SMOKE_LAST_RUN_TS.store(chrono::Utc::now().timestamp(), Ordering::Relaxed);
    // Cuarentena pre-flight: los agentes que fallaron el smoke quedan
    // bloqueados en containment::check hasta volver a pasar (se limpia
    // solo en la próxima corrida verde; skipped_asleep no indulta).
    if let Some(results) = report["results"].as_array() {
        rust_autonomous_sidecar::containment::apply_smoke_results(results);
    }
    let failed_agents: Vec<String> = report["results"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter(|r| r["ok"].as_bool() != Some(true))
                .filter_map(|r| r["agent"].as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let all_ok = report["failed"].as_u64().unwrap_or(1) == 0;

    let mut event =
        rust_shared_modules::events::AgentEvent::new("smoke.completed", "rust-autonomous-sidecar");
    event.success = Some(all_ok);
    event.task_type = Some("smoke_probes".to_string());
    event.execution_time_ms = report["wall_ms"].as_u64();
    event.payload = serde_json::json!({
        "passed": report["passed"],
        "failed": report["failed"],
        "total": report["total"],
        "failed_agents": failed_agents,
        "report": report,
    });
    rust_autonomous_sidecar::event_hub::publish_custom(event);
    if all_ok {
        tracing::info!(
            "smoke: {}/{} agentes delegates_http OK",
            report["passed"],
            report["total"]
        );
    } else {
        tracing::warn!(
            "smoke: {} agentes delegates_http FALLARON: {:?}",
            report["failed"],
            failed_agents
        );
        if env::var("BYEBUT_SMOKE_AUTODISPATCH").ok().as_deref() == Some("on") {
            tokio::spawn(async move {
                let mut params = serde_json::Map::new();
                params.insert("mode".to_string(), serde_json::json!("events"));
                let _ = execute_agent_request(AgentExecutionRequest {
                    task_id: None,
                    agent_name: Some("ObservabilityAgent".to_string()),
                    task_type: Some("observability".to_string()),
                    task: None,
                    parameters: Some(params),
                    context: None,
                    required_capability: None,
                    repo: None,
                    background: false,
                    priority: None,
                })
                .await;
            });
        }
    }
}

/// GET /api/v1/subagents/overview — snapshot agregado de todo el enjambre
/// (agentes registrados, contratos, duo pairs, smoke, event bus y capacidades).
async fn subagents_overview() -> HttpResponse {
    let registered = cached_registered_agents();
    let cap = rust_autonomous_sidecar::event_hub::capacity_snapshot();
    let bus = rust_autonomous_sidecar::event_hub::stats_snapshot();
    let smoke = last_smoke_store().read().ok().and_then(|g| g.clone());
    let total_execs: u64 = cap["agents"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v["executions"].as_u64()).sum())
        .unwrap_or(0);
    let active_agents: usize = cap["agents"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter(|v| v["executions"].as_u64().unwrap_or(0) > 0)
                .count()
        })
        .unwrap_or(0);
    HttpResponse::Ok().json(serde_json::json!({
        "service": "rust-autonomous-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": chrono::Utc::now().to_rfc3339(),
        "agents_registered": registered.len(),
        "contracts_count": rust_autonomous_sidecar::agent_contracts::all().len(),
        "duo_pairs_count": rust_autonomous_sidecar::agent_contracts::DUO_PAIRS.len(),
        "smoke_probes_count": rust_autonomous_sidecar::agent_contracts::SMOKE_PROBES.len(),
        "dataset_examples": rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
        "executions_observed": total_execs,
        "agents_with_telemetry": active_agents,
        "smoke_last": smoke,
        "containment": rust_autonomous_sidecar::containment::status(),
        "event_bus": bus,
        "compose_presets": ["health_audit", "docs_cycle", "repo_audit", "full_quality"],
    }))
}

#[derive(Debug, Deserialize, Serialize)]
struct ComposeStep {
    #[serde(default)]
    agent_name: Option<String>,
    #[serde(default)]
    task_type: Option<String>,
    #[serde(default)]
    parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    context: Option<serde_json::Map<String, serde_json::Value>>,
}

#[derive(Debug, Deserialize, Serialize)]
struct ComposeRequest {
    #[serde(default)]
    preset: Option<String>,
    /// Compuesto declarativo del registro `composites.rs` (Fase 3,
    /// docs/FRACTAL_PANTEON.md): se resuelve a steps hoja con depth cap
    /// y budget_share por nivel. Tiene prioridad sobre `preset`.
    #[serde(default)]
    composite: Option<String>,
    #[serde(default)]
    steps: Vec<ComposeStep>,
    #[serde(default)]
    repo: Option<String>,
}

/// GET /api/v1/subagents/composites — registro de compuestos
/// declarativos (nombre, figura, dominio, miembros, leaf_steps).
async fn composites_index() -> HttpResponse {
    let entries = rust_autonomous_sidecar::composites::index_json();
    HttpResponse::Ok().json(serde_json::json!({
        "count": entries.len(),
        "max_depth": rust_autonomous_sidecar::composites::MAX_DEPTH,
        "composites": entries,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// POST /api/v1/subagents/compose — ejecuta un pipeline compuesto multi-agente
/// (presets verificados o `steps[]` explícitos) reutilizando `execute_chain`
/// bajo el mismo gate `x-agent-vc` scope `subagents:execute`.
async fn compose_agents(req: HttpRequest, payload: web::Json<ComposeRequest>) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let body = payload.into_inner();
    let mut steps = body.steps;
    // Compuesto declarativo (Fase 3): `composite` resuelve el árbol a
    // pasos hoja — tiene prioridad sobre preset/steps implícitos.
    if steps.is_empty() {
        if let Some(name) = body.composite.as_deref() {
            match rust_autonomous_sidecar::composites::resolve_steps(name) {
                Ok(resolved) => {
                    steps = resolved
                        .into_iter()
                        .map(|s| {
                            let mut params = serde_json::Map::new();
                            params.insert(
                                "composite_depth".to_string(),
                                serde_json::json!(s.composite_depth),
                            );
                            params.insert(
                                "composite_path".to_string(),
                                serde_json::json!(s.composite_path),
                            );
                            params.insert(
                                "budget_share".to_string(),
                                serde_json::json!(s.budget_share),
                            );
                            ComposeStep {
                                agent_name: Some(s.agent_name),
                                task_type: Some(s.task_type),
                                parameters: Some(params),
                                context: None,
                            }
                        })
                        .collect();
                }
                Err(e) => {
                    return HttpResponse::BadRequest().json(serde_json::json!({
                        "success": false,
                        "error": format!("composite resolve failed: {e}"),
                    }));
                }
            }
        }
    }
    if steps.is_empty() {
        let preset = body.preset.as_deref().unwrap_or("health_audit");
        steps = match preset {
            "docs_cycle" => vec![
                ComposeStep {
                    agent_name: Some("DocFreshnessAgent".to_string()),
                    task_type: Some("doc_freshness".to_string()),
                    parameters: Some(serde_json::json!({"mode":"docs","max_docs":10}).as_object().cloned().unwrap_or_default()),
                    context: None,
                },
                ComposeStep {
                    agent_name: Some("DocsVerifierAgent".to_string()),
                    task_type: Some("doc_verify".to_string()),
                    parameters: Some(serde_json::json!({"claims":["ByeBut es un monorepo"],"mode":"fast","max_claims":1}).as_object().cloned().unwrap_or_default()),
                    context: None,
                },
            ],
            "repo_audit" => vec![
                ComposeStep {
                    agent_name: Some("AssetDiscoveryAgent".to_string()),
                    task_type: Some("asset_discovery".to_string()),
                    parameters: None,
                    context: None,
                },
                ComposeStep {
                    agent_name: Some("GapAnalyzerAgent".to_string()),
                    task_type: Some("gap_analysis".to_string()),
                    parameters: None,
                    context: None,
                },
                ComposeStep {
                    agent_name: Some("RevenueValidatorAgent".to_string()),
                    task_type: Some("revenue_validation".to_string()),
                    parameters: None,
                    context: None,
                },
            ],
            "full_quality" => vec![
                ComposeStep {
                    agent_name: Some("WiringAuditAgent".to_string()),
                    task_type: Some("wiring_audit".to_string()),
                    parameters: Some(serde_json::json!({"section":"summary"}).as_object().cloned().unwrap_or_default()),
                    context: None,
                },
                ComposeStep {
                    agent_name: Some("ImprovementDiscoveryAgent".to_string()),
                    task_type: Some("improvement".to_string()),
                    parameters: Some(serde_json::json!({"mode":"scan","max_files":200,"max_proposals":5,"include_reports":false}).as_object().cloned().unwrap_or_default()),
                    context: None,
                },
            ],
            _ => vec![
                ComposeStep {
                    agent_name: Some("ObservabilityAgent".to_string()),
                    task_type: Some("observability".to_string()),
                    parameters: Some(serde_json::json!({"mode":"events"}).as_object().cloned().unwrap_or_default()),
                    context: None,
                },
                ComposeStep {
                    agent_name: Some("GuardianBriefingAgent".to_string()),
                    task_type: Some("guardian_briefing".to_string()),
                    parameters: None,
                    context: None,
                },
            ],
        };
    }

    let first = &steps[0];
    let mut base_params = first.parameters.clone().unwrap_or_default();
    if steps.len() > 1 {
        let chain: Vec<serde_json::Value> = steps[1..]
            .iter()
            .map(|s| {
                serde_json::json!({
                    "agent_name": s.agent_name,
                    "task_type": s.task_type,
                    "parameters": s.parameters.clone().unwrap_or_default(),
                    "context": s.context,
                })
            })
            .collect();
        base_params.insert("chain".to_string(), serde_json::json!(chain));
    }

    execute_agent_dispatch(web::Json(AgentExecutionRequest {
        task_id: None,
        agent_name: first.agent_name.clone(),
        task_type: first.task_type.clone(),
        task: None,
        parameters: Some(base_params),
        context: first.context.clone(),
        required_capability: None,
        repo: body.repo,
        background: false,
        priority: None,
    }))
    .await
}

/// Evento `power.wake` → smoke debounced: cuando el governor despierta
/// un sidecar, la demanda real ya está llegando; correr las sondas
/// ~15s después verifica que el path delegate funciona de punta a
/// punta (no solo /health). Debounce: wakes en ráfaga colapsan en una
/// corrida y mínimo 120s entre corridas. `BYEBUT_POWER_WAKE_SMOKE=0`
/// lo desactiva.
fn spawn_power_wake_probe_trigger() {
    if env::var("BYEBUT_POWER_WAKE_SMOKE")
        .map(|v| v == "0")
        .unwrap_or(false)
    {
        tracing::info!("power.wake → smoke trigger: desactivado (BYEBUT_POWER_WAKE_SMOKE=0)");
        return;
    }
    let hub = rust_autonomous_sidecar::event_hub::init().hub.clone();
    let (tx, mut rx) = tokio::sync::mpsc::channel::<()>(8);
    hub.subscribe(
        "power.wake",
        std::sync::Arc::new(move |_ev: &rust_shared_modules::events::AgentEvent| {
            let _ = tx.try_send(());
        }),
    );
    tokio::spawn(async move {
        let mut last_run: Option<std::time::Instant> = None;
        while rx.recv().await.is_some() {
            while rx.try_recv().is_ok() {} // drain: ráfaga → una sola corrida
            tokio::time::sleep(std::time::Duration::from_secs(15)).await;
            if last_run
                .map(|t| t.elapsed() < std::time::Duration::from_secs(120))
                .unwrap_or(false)
            {
                continue;
            }
            last_run = Some(std::time::Instant::now());
            let report = run_smoke_report().await;
            publish_smoke_report(&report);
            tracing::info!(
                "smoke post-wake: {}/{} OK, {} skipped_asleep",
                report["passed"].as_u64().unwrap_or(0),
                report["total"].as_u64().unwrap_or(0),
                report["skipped_asleep"].as_u64().unwrap_or(0),
            );
        }
    });
    tracing::info!("power.wake → smoke trigger: ON (delay 15s, debounce 120s)");
}

/// Scheduler del smoke runner: corre `run_smoke_report` cada
/// `BYEBUT_SMOKE_INTERVAL_SECS` (default 900 = 15min, 0 = off). La
/// primera corrida espera 60s de warmup para no reportar falsos
/// negativos mientras los sidecars bootean. Cada corrida publica
/// `smoke.completed` al event bus — el loop de observabilidad detecta
/// wiring roto sin que nadie dispare el endpoint a mano.
/// JitteredInterval (alloy D1.4): jitter = period * BYEBUT_SCHEDULER_JITTER_PCT
/// (default 10%, cap 50%). `name` siembra el LCG — cada scheduler tiene
/// secuencia distinta y determinista. `immediate_first` preserva la
/// semántica de `tokio::time::interval` para schedulers que esperan
/// baseline inmediato post-boot.
fn jittered_interval(
    name: &str,
    secs: u64,
    immediate_first: bool,
) -> rust_autonomous_sidecar::jitter::JitteredInterval {
    use rust_autonomous_sidecar::jitter::{JitteredInterval, MisfirePolicy};
    let pct = env::var("BYEBUT_SCHEDULER_JITTER_PCT")
        .ok()
        .and_then(|v| v.trim().parse::<u32>().ok())
        .unwrap_or(10)
        .min(50);
    let period = std::time::Duration::from_secs(secs);
    let jitter = period.mul_f64(pct as f64 / 100.0);
    let seed = JitteredInterval::seed_for(name);
    let base = if immediate_first {
        JitteredInterval::immediate_first(period, jitter, seed)
    } else {
        JitteredInterval::new(period, jitter, seed)
    };
    // BYEBUT_SCHEDULER_MISFIRE=skip|catchup|burst:N — qué hacer con ticks
    // perdidos si el proceso estuvo suspendido (default skip).
    match env::var("BYEBUT_SCHEDULER_MISFIRE")
        .ok()
        .as_deref()
        .map(str::trim)
    {
        Some("catchup") => base.with_policy(MisfirePolicy::CatchUp),
        Some(s) if s.starts_with("burst") => {
            let n = s[5..]
                .trim_start_matches([':', '='])
                .parse::<u32>()
                .unwrap_or(3)
                .max(1);
            base.with_policy(MisfirePolicy::Burst(n))
        }
        _ => base,
    }
}

fn spawn_smoke_scheduler() {
    let secs = env::var("BYEBUT_SMOKE_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(900);
    if secs == 0 {
        tracing::info!("smoke scheduler: desactivado (BYEBUT_SMOKE_INTERVAL_SECS=0)");
        return;
    }
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(60)).await;
        let mut ticker = jittered_interval("smoke", secs, false);
        loop {
            for _ in 0..ticker.tick().await {
                let report = run_smoke_report().await;
                publish_smoke_report(&report);
            }
        }
    });
    tracing::info!("smoke scheduler: cada {}s", secs);
}

// ─── Mission scheduler (autonomía operativa — capa G) ────────────────────
//
// `BYEBUT_MISSION_SCHEDULE="nombre:intervalo_seg,otro:intervalo2"` dispara
// `execute_mission` periódicamente por cada entrada — las misiones corren
// solas sin endpoint manual. Los pasos con workspace_write/service_control
// siguen pasando por el capability gate (pending_approval): autonomía con
// guardarraíles, no anarquía.

// ─── RAG eval scheduler (capa F/G — medición continua) ──────────────────
//
// `BYEBUT_RAG_EVAL_INTERVAL_SECS` (default 6h, 0=off) corre el golden
// set periódicamente y apenda a `.agents/data/rag_eval_history.jsonl` —
// el loop de aprendizaje mide hit-rate/abstención solo y delata
// regresiones sin esperar a que alguien llame al endpoint.

fn spawn_rag_eval_scheduler() {
    let secs = env::var("BYEBUT_RAG_EVAL_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(21600);
    if secs == 0 {
        tracing::info!("rag eval scheduler: desactivado (BYEBUT_RAG_EVAL_INTERVAL_SECS=0)");
        return;
    }
    tokio::spawn(async move {
        // Dejar bootear + precargar dataset antes del primer eval.
        tokio::time::sleep(std::time::Duration::from_secs(300)).await;
        let mut ticker = jittered_interval("rag_eval", secs, false);
        loop {
            for _ in 0..ticker.tick().await {
                match tokio::task::spawn_blocking(run_rag_eval).await {
                    Ok(Ok(v)) => {
                        let hr = v["hit_rate_at_5"].as_f64().unwrap_or(0.0);
                        let ar = v["abstain_rate"].as_f64().unwrap_or(0.0);
                        tracing::info!(
                            "rag eval: hit_rate={hr:.3} abstain_rate={ar:.3} semantic_ready={}",
                            v["semantic_index_ready"].as_bool().unwrap_or(false)
                        );
                    }
                    Ok(Err(e)) => tracing::warn!("rag eval failed: {}", e),
                    Err(e) => tracing::warn!("rag eval join error: {}", e),
                }
            }
        }
    });
    tracing::info!("rag eval scheduler: cada {}s", secs);
}

fn spawn_mission_scheduler() {
    let spec = match env::var("BYEBUT_MISSION_SCHEDULE") {
        Ok(v) if !v.trim().is_empty() => v,
        _ => {
            tracing::info!("mission scheduler: sin BYEBUT_MISSION_SCHEDULE — off");
            return;
        }
    };
    for entry in spec.split(',') {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        let Some((name, secs_s)) = entry.split_once(':') else {
            tracing::warn!(
                "mission scheduler: entrada inválida '{}' (esperado nombre:secs)",
                entry
            );
            continue;
        };
        let secs: u64 = match secs_s.trim().parse() {
            Ok(v) => v,
            Err(_) => {
                tracing::warn!("mission scheduler: intervalo inválido en '{}'", entry);
                continue;
            }
        };
        if secs == 0 {
            continue;
        }
        let name = name.trim().to_string();
        tracing::info!("mission scheduler: '{}' cada {}s", name, secs);
        tokio::spawn(async move {
            // Dejar bootear el sistema antes del primer disparo.
            tokio::time::sleep(std::time::Duration::from_secs(120)).await;
            let mut ticker = jittered_interval(&name, secs, true);
            loop {
                for _ in 0..ticker.tick().await {
                    let orchestrator = build_orchestrator().await;
                    let req = rust_autonomous_sidecar::subagents::MissionRunRequest {
                        task_id: None,
                        background: true,
                        plan_only: false,
                        auto_execute: None,
                        deduce: None,
                        step_parameters: None,
                        parallel: None,
                    };
                    let out = orchestrator.execute_mission(&name, req).await;
                    let ok = out
                        .get("success")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    tracing::info!(
                        "mission scheduler: '{}' finished success={} ({} ms)",
                        name,
                        ok,
                        out.get("duration_ms").and_then(|v| v.as_u64()).unwrap_or(0)
                    );
                }
            }
        });
    }
}

// ─── Maintenance sweep (demanda real para agentes subutilizados) ─────────
//
// Los agentes con contrato válido pero 0 ejecuciones no fallan por código:
// nadie envía sus task_types. El sweep corre las MAINTENANCE_PROBES
// (tasks read_only/análisis, NUNCA write_scope ni runners pesados) en
// paralelo — les da ejecuciones reales, métricas y datos de aprendizaje.
// Excluidos a propósito: PatchAgent/CodeGenerationAgent/WorkspaceWriterAgent/
// WarningCleanerAgent (workspace_write), ServiceGuardianAgent (service_control),
// E2ETestAgent/AccessibilityTestAgent/IntegrationTestAgent/PerformanceTestAgent
// (runners pesados) — esos necesitan demanda humana/gated, no sweep.

fn last_maintenance_store() -> &'static std::sync::RwLock<Option<serde_json::Value>> {
    static STORE: std::sync::OnceLock<std::sync::RwLock<Option<serde_json::Value>>> =
        std::sync::OnceLock::new();
    STORE.get_or_init(|| std::sync::RwLock::new(None))
}

/// Corre un conjunto acotado de MAINTENANCE_PROBES. El scheduler selecciona
/// una sonda por ciclo; el endpoint manual conserva el sweep completo.
async fn run_maintenance_report() -> serde_json::Value {
    use rust_autonomous_sidecar::agent_contracts::MAINTENANCE_PROBES;
    run_maintenance_report_for(MAINTENANCE_PROBES.iter().collect(), None).await
}

async fn run_maintenance_rotation_report() -> serde_json::Value {
    use rust_autonomous_sidecar::agent_contracts::MAINTENANCE_PROBES;
    static NEXT_PROBE: std::sync::atomic::AtomicUsize =
        std::sync::atomic::AtomicUsize::new(0);
    if MAINTENANCE_PROBES.is_empty() {
        return serde_json::json!({
            "total": 0,
            "passed": 0,
            "failed": 0,
            "results": [],
            "timestamp": chrono::Utc::now().to_rfc3339(),
        });
    }
    let index = NEXT_PROBE.fetch_add(1, Ordering::Relaxed) % MAINTENANCE_PROBES.len();
    let mut report = run_maintenance_report_for(vec![&MAINTENANCE_PROBES[index]], Some(index)).await;
    report["rotation_count"] = serde_json::json!(MAINTENANCE_PROBES.len());
    report
}

async fn run_maintenance_report_for(
    probes: Vec<&'static rust_autonomous_sidecar::agent_contracts::SmokeProbe>,
    rotation_index: Option<usize>,
) -> serde_json::Value {
    const MAINTENANCE_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(300);
    let concurrency = env::var("BYEBUT_MAINTENANCE_CONCURRENCY")
        .ok()
        .and_then(|v| v.trim().parse::<usize>().ok())
        .unwrap_or(3)
        .max(1);
    let semaphore = std::sync::Arc::new(tokio::sync::Semaphore::new(concurrency));
    let started = std::time::Instant::now();

    let mut set = tokio::task::JoinSet::new();
    for probe in probes {
        let agent = probe.agent.to_string();
        let task_type = probe.task_type.to_string();
        let params_json = probe.parameters.to_string();
        let semaphore = semaphore.clone();
        set.spawn(async move {
            let _permit = semaphore
                .acquire()
                .await
                .expect("maintenance semaphore nunca se cierra");
            let started = std::time::Instant::now();
            let parsed = serde_json::from_str::<serde_json::Value>(&params_json)
                .ok()
                .and_then(|v| v.as_object().cloned());
            let outcome: Result<AgentExecutionResponse, String> = match parsed {
                Some(map) => {
                    let request = AgentExecutionRequest {
                        task_id: Some(format!(
                            "maintenance-{}-{}",
                            agent,
                            chrono::Utc::now().timestamp_millis()
                        )),
                        agent_name: Some(agent.clone()),
                        task_type: Some(task_type.clone()),
                        task: None,
                        parameters: Some(map),
                        context: None,
                        required_capability: None,
                        repo: None,
                        background: false,
                        priority: None,
                    };
                    match tokio::time::timeout(MAINTENANCE_TIMEOUT, execute_agent_request(request))
                        .await
                    {
                        Ok(resp) if resp.success => Ok(resp),
                        Ok(resp) => {
                            Err(resp.error.unwrap_or_else(|| "execution failed".to_string()))
                        }
                        Err(_) => Err(format!("timeout after {}s", MAINTENANCE_TIMEOUT.as_secs())),
                    }
                }
                None => Err("probe parameters JSON inválido".to_string()),
            };
            serde_json::json!({
                "agent": agent,
                "task_type": task_type,
                "ok": outcome.is_ok(),
                "wall_ms": started.elapsed().as_millis() as u64,
                "error": outcome.as_ref().err().cloned(),
                "result_preview": outcome
                    .ok()
                    .map(|r| r.result.to_string().chars().take(400).collect::<String>()),
            })
        });
    }

    let mut results = Vec::new();
    while let Some(joined) = set.join_next().await {
        match joined {
            Ok(v) => results.push(v),
            Err(e) => results.push(serde_json::json!({
                "agent": "unknown",
                "ok": false,
                "error": format!("maintenance probe join error: {e}"),
            })),
        }
    }
    results.sort_by(|a, b| a["agent"].as_str().cmp(&b["agent"].as_str()));
    let passed = results
        .iter()
        .filter(|r| r["ok"].as_bool() == Some(true))
        .count();

    serde_json::json!({
        "total": results.len(),
        "passed": passed,
        "failed": results.len() - passed,
        "wall_ms": started.elapsed().as_millis() as u64,
        "rotation_index": rotation_index,
        "results": results,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// POST /api/v1/subagents/maintenance/sweep — corre las MAINTENANCE_PROBES,
/// guarda el último reporte y publica `maintenance.completed` al event bus.
async fn maintenance_sweep() -> HttpResponse {
    let report = run_maintenance_report().await;
    publish_maintenance_report(&report);
    HttpResponse::Ok().json(report)
}

/// GET /api/v1/subagents/trainer/status — estado del Swarm Trainer
async fn trainer_status() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        let status = trainer.get_status().await;
        HttpResponse::Ok().json(status)
    } else {
        HttpResponse::Ok().json(serde_json::json!({
            "is_running": false,
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// GET /api/v1/subagents/trainer/history — historial de entrenamiento
async fn trainer_history() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        let history = trainer.get_training_history().await;
        HttpResponse::Ok().json(serde_json::json!({
            "count": history.len(),
            "sessions": history,
        }))
    } else {
        HttpResponse::Ok().json(serde_json::json!({
            "count": 0,
            "sessions": [],
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// GET /api/v1/subagents/trainer/gamification — leaderboard y niveles
async fn trainer_gamification() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        let gamification = trainer.get_gamification().await;
        HttpResponse::Ok().json(gamification)
    } else {
        HttpResponse::Ok().json(serde_json::json!({
            "leaderboard": [],
            "agent_levels": [],
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// POST /api/v1/subagents/trainer/start — iniciar trainer manualmente
async fn trainer_start() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        trainer.start().await;
        HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "message": "Swarm Trainer started",
        }))
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// POST /api/v1/subagents/trainer/stop — detener trainer
async fn trainer_stop() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        trainer.stop().await;
        HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "message": "Swarm Trainer stop requested",
        }))
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// GET /api/v1/subagents/trainer/metrics — series de rendimiento por agente
/// (para gráficas en tiempo real del dashboard)
async fn trainer_metrics() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        HttpResponse::Ok().json(trainer.get_metrics().await)
    } else {
        HttpResponse::Ok().json(serde_json::json!({
            "agents": {},
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// POST /api/v1/subagents/trainer/config — configurar trainer en caliente.
/// Body: {"interval_secs": 300} — 0 pausa el loop sin detenerlo.
async fn trainer_config(body: web::Json<serde_json::Value>) -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        if let Some(secs) = body.get("interval_secs").and_then(|v| v.as_u64()) {
            trainer.set_interval(secs);
            return HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "training_interval_secs": trainer.interval_secs(),
            }));
        }
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "missing interval_secs (u64)",
        }));
    }
    HttpResponse::BadRequest().json(serde_json::json!({
        "success": false,
        "error": "Swarm Trainer not initialized",
    }))
}

/// POST /api/v1/subagents/trainer/run — ejecutar entrenamiento manual
async fn trainer_run() -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        match trainer.run_manual_training().await {
            Ok(session) => HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "session": session,
            })),
            Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                "success": false,
                "error": e.to_string(),
            })),
        }
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// GET /api/v1/subagents/trainer/agent/{name} — perfil de gamificación
/// de un agente (nivel auto-creado + logros).
async fn trainer_agent(path: web::Path<String>) -> HttpResponse {
    if let Some(trainer) = SWARM_TRAINER.get() {
        HttpResponse::Ok()
            .json(trainer.get_agent_profile(&path.into_inner()).await)
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Swarm Trainer not initialized",
        }))
    }
}

/// GET /api/v1/subagents/maintenance/last — último reporte del sweep.
async fn maintenance_last() -> HttpResponse {
    let guard = last_maintenance_store()
        .read()
        .unwrap_or_else(|e| e.into_inner());
    match guard.as_ref() {
        Some(r) => HttpResponse::Ok().json(r),
        None => HttpResponse::Ok().json(serde_json::json!({
            "error": "no maintenance report yet — POST /api/v1/subagents/maintenance/sweep o esperar al scheduler"
        })),
    }
}

#[derive(serde::Deserialize)]
struct MaintenanceProbeQuery {
    agent: String,
}

/// GET /api/v1/subagents/maintenance/probe?agent=X — devuelve la
/// MAINTENANCE_PROBE de un agente (task_type + parameters) para que
/// drivers externos (capability-loop) corran diagnósticos puntuales
/// sin disparar el sweep completo. 404 si el agente no tiene sonda.
async fn maintenance_probe(query: web::Query<MaintenanceProbeQuery>) -> HttpResponse {
    use rust_autonomous_sidecar::agent_contracts::maintenance_probe_for;
    match maintenance_probe_for(&query.agent) {
        Some(p) => {
            let parameters = serde_json::from_str::<serde_json::Value>(p.parameters)
                .unwrap_or_else(|_| serde_json::json!({}));
            HttpResponse::Ok().json(serde_json::json!({
                "agent": p.agent,
                "task_type": p.task_type,
                "parameters": parameters,
            }))
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": format!("no maintenance probe for agent '{}'", query.agent),
            "agent": query.agent,
        })),
    }
}

// ─── Power Governor endpoints (2026-11-24) ─────────────────────────────
//
// `/power/status`      — tabla de servicios + modo + métricas (?probe=1
//                        agrega health check real por servicio).
// `/power/touch`       — registra actividad (lo llaman proxies/agentes).
// `/power/ensure`      — wake-on-demand idempotente (~1ms en caliente).
// `/power/sleep`       — sleep manual, gated por repair_policy
//                        (PowerGovernor/sleep_service → process_control).

#[derive(Deserialize)]
struct PowerServiceBody {
    service: String,
    #[serde(default)]
    reason: Option<String>,
    #[serde(default)]
    approval_id: Option<String>,
    /// `observe: true` → reporta el estado sin wake ni touch (sondas y
    /// loops de fondo — un probe no es demanda).
    #[serde(default)]
    observe: Option<bool>,
}

#[derive(Deserialize)]
struct PowerStatusQuery {
    probe: Option<String>,
}

async fn power_status(query: web::Query<PowerStatusQuery>) -> HttpResponse {
    let probe = query
        .probe
        .as_deref()
        .map(|v| matches!(v, "1" | "true" | "yes"))
        .unwrap_or(false);
    HttpResponse::Ok().json(rust_autonomous_sidecar::power::status_json(probe).await)
}

async fn power_touch(body: web::Json<PowerServiceBody>) -> HttpResponse {
    let ok = rust_autonomous_sidecar::power::touch(&body.service);
    if ok {
        HttpResponse::Ok().json(serde_json::json!({ "ok": true }))
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "unknown_service",
            "service": body.service,
        }))
    }
}

async fn power_ensure(body: web::Json<PowerServiceBody>) -> HttpResponse {
    let result = if body.observe == Some(true) {
        rust_autonomous_sidecar::power::ensure_observe(&body.service).await
    } else {
        rust_autonomous_sidecar::power::ensure(&body.service).await
    };
    let status = if result["ok"].as_bool() == Some(true) {
        actix_web::http::StatusCode::OK
    } else {
        actix_web::http::StatusCode::SERVICE_UNAVAILABLE
    };
    HttpResponse::build(status).json(result)
}

async fn power_sleep(body: web::Json<PowerServiceBody>) -> HttpResponse {
    let reason = body.reason.clone().unwrap_or_else(|| "manual".to_string());
    // Capability gate: dormir un servicio es process_control —
    // aprobación humana por defecto (bypass dev: BYEBUT_REPAIR_REQUIRE_APPROVAL=off).
    let mut params = serde_json::json!({
        "action": "sleep_service",
        "service": body.service,
        "reason": reason,
    });
    if let Some(aid) = &body.approval_id {
        params["approval_id"] = serde_json::json!(aid);
    }
    match rust_autonomous_sidecar::repair_policy::gate(
        "PowerGovernor",
        "sleep_service",
        &params,
        None,
    ) {
        rust_autonomous_sidecar::repair_policy::GateOutcome::Allow => {
            let result = rust_autonomous_sidecar::power::sleep_now(&body.service, &reason).await;
            let status = if result["ok"].as_bool() == Some(true) {
                actix_web::http::StatusCode::OK
            } else {
                actix_web::http::StatusCode::BAD_REQUEST
            };
            HttpResponse::build(status).json(result)
        }
        rust_autonomous_sidecar::repair_policy::GateOutcome::Pending { approval_id } => {
            HttpResponse::Accepted().json(serde_json::json!({
                "status": "pending_approval",
                "approval_id": approval_id,
                "hint": "POST /api/v1/subagents/repair-approvals/{id}/decision {\"decision\":\"approve\"} y reintentar con approval_id",
            }))
        }
        rust_autonomous_sidecar::repair_policy::GateOutcome::Denied { reason } => {
            HttpResponse::Forbidden().json(serde_json::json!({
                "status": "denied",
                "reason": reason,
            }))
        }
    }
}

/// GET /api/v1/subagents/verdict — la sonda del verificador determinista:
/// agrega smoke + maintenance + power + approvals pendientes en UN
/// veredicto green|yellow|red. Distingue `asleep` de `down` — un
/// servicio dormido NO es una falla.
async fn subagents_verdict() -> HttpResponse {
    let smoke = {
        let guard = last_smoke_store().read().unwrap_or_else(|e| e.into_inner());
        guard.clone()
    };
    let maintenance = {
        let guard = last_maintenance_store()
            .read()
            .unwrap_or_else(|e| e.into_inner());
        guard.clone()
    };
    let power = rust_autonomous_sidecar::power::status_json(false).await;
    let pending_approvals = rust_autonomous_sidecar::repair_policy::list(Some("pending"))
        .get("pending")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    let mut reasons: Vec<String> = Vec::new();
    let mut verdict = "green";

    // Smoke: failed>0 → red; sin reporte → yellow (nunca corrió).
    if let Some(s) = &smoke {
        let failed = s["failed"].as_u64().unwrap_or(0);
        let passed = s["passed"].as_u64().unwrap_or(0);
        if failed > 0 {
            verdict = "red";
            reasons.push(format!("smoke: {} sondas fallaron", failed));
        } else if passed == 0 {
            verdict = "yellow";
            reasons.push("smoke: 0 sondas pasaron".to_string());
        }
    } else {
        if verdict == "green" {
            verdict = "yellow";
        }
        reasons.push("smoke: nunca corrió".to_string());
    }

    // Maintenance: solo cuenta si hay reporte y falló algo.
    if let Some(m) = &maintenance {
        let failed = m["failed"].as_u64().unwrap_or(0);
        if failed > 0 {
            if verdict == "green" {
                verdict = "yellow";
            }
            reasons.push(format!("maintenance: {} agentes fallaron", failed));
        }
    }

    // Power: waking = yellow; asleep se reporta pero NO es falla.
    let asleep: Vec<String> = power["services"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter(|s| s["state"].as_str() == Some("asleep"))
                .filter_map(|s| s["service"].as_str().map(|x| x.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let waking: Vec<String> = power["services"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter(|s| s["state"].as_str() == Some("waking"))
                .filter_map(|s| s["service"].as_str().map(|x| x.to_string()))
                .collect()
        })
        .unwrap_or_default();
    if !waking.is_empty() && verdict == "green" {
        verdict = "yellow";
        reasons.push(format!("power: {} servicios despertando", waking.len()));
    }
    if !asleep.is_empty() {
        reasons.push(format!(
            "power: {} servicios dormidos (no es falla)",
            asleep.len()
        ));
    }

    if pending_approvals > 0 && verdict == "green" {
        verdict = "yellow";
        reasons.push(format!("{} aprobaciones pendientes", pending_approvals));
    }

    HttpResponse::Ok().json(serde_json::json!({
        "verdict": verdict,
        "reasons": reasons,
        "asleep": asleep,
        "waking": waking,
        "pending_approvals": pending_approvals,
        "smoke": smoke.map(|s| serde_json::json!({
            "passed": s["passed"], "failed": s["failed"], "total": s["total"],
        })),
        "maintenance": maintenance.map(|m| serde_json::json!({
            "passed": m["passed"], "failed": m["failed"], "total": m["total"],
        })),
        "power_mode": power["mode"],
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Persiste el último reporte y publica `maintenance.completed` al event bus.
/// `success = (failed == 0)`; `payload.failed_agents` lista los que no
/// respondieron — los candidatos a fix de wiring real.
fn publish_maintenance_report(report: &serde_json::Value) {
    if let Ok(mut guard) = last_maintenance_store().write() {
        *guard = Some(report.clone());
    }
    let failed_agents: Vec<String> = report["results"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter(|r| r["ok"].as_bool() != Some(true))
                .filter_map(|r| r["agent"].as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let all_ok = report["failed"].as_u64().unwrap_or(1) == 0;

    let mut event = rust_shared_modules::events::AgentEvent::new(
        "maintenance.completed",
        "rust-autonomous-sidecar",
    );
    event.success = Some(all_ok);
    event.task_type = Some("maintenance_sweep".to_string());
    event.execution_time_ms = report["wall_ms"].as_u64();
    event.payload = serde_json::json!({
        "passed": report["passed"],
        "failed": report["failed"],
        "total": report["total"],
        "failed_agents": failed_agents,
        "report": report,
    });
    rust_autonomous_sidecar::event_hub::publish_custom(event);
    if all_ok {
        tracing::info!(
            "maintenance sweep: {}/{} agentes subutilizados OK",
            report["passed"],
            report["total"]
        );
    } else {
        tracing::warn!(
            "maintenance sweep: {} agentes FALLARON: {:?}",
            report["failed"],
            failed_agents
        );
    }
}

/// Scheduler de mantenimiento: rota una sonda por ciclo, cada
/// `BYEBUT_MAINTENANCE_INTERVAL_SECS` (default 86400 = diario; 0 = off).
/// Primera corrida espera 120s de warmup.
fn spawn_maintenance_scheduler() {
    let secs = env::var("BYEBUT_MAINTENANCE_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(86_400);
    if secs == 0 {
        tracing::info!("maintenance scheduler: desactivado (BYEBUT_MAINTENANCE_INTERVAL_SECS=0)");
        return;
    }
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(120)).await;
        let mut ticker = jittered_interval("maintenance", secs, false);
        loop {
            for _ in 0..ticker.tick().await {
                let report = run_maintenance_rotation_report().await;
                publish_maintenance_report(&report);
            }
        }
    });
    tracing::info!("maintenance scheduler: cada {}s", secs);
}

// ─── Swarm self-audit → evolution ledger ──────────────────────────────
//
// El enjambre se escanea a sí mismo: cada BYEBUT_SELF_AUDIT_SECS
// (default 6h, 0=off) lee el capacity_snapshot del event bus, detecta
// agentes fuera de umbral y crea proposals `proposed` en el evolution
// ledger — el gate humano sigue intacto (nada se aplica solo).
//
// Umbrales deterministas:
// - executions >= 5 y capacity_pct < 80 → agente degradado.
// - prediction.mae > 0.30 con >=10 samples → calibración pobre.
// Dedup: marker `self_audit:{agent}` en evidence — una propuesta por
// agente por estado; si ya existe (cualquier estado, incl. rejected)
// no se re-crea. BYEBUT_SELF_AUDIT_MAX capa propuestas por pasada (5).

fn spawn_swarm_self_audit() {
    let secs = env::var("BYEBUT_SELF_AUDIT_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(21_600);
    if secs == 0 {
        tracing::info!("swarm self-audit: desactivado (BYEBUT_SELF_AUDIT_SECS=0)");
        return;
    }
    tokio::spawn(async move {
        // Primera pasada temprana post-boot para baseline, después cada secs.
        tokio::time::sleep(std::time::Duration::from_secs(600)).await;
        let mut ticker = jittered_interval("swarm_self_audit", secs, false);
        loop {
            for _ in 0..ticker.tick().await {
                let created = run_swarm_self_audit().await;
                if created > 0 {
                    tracing::info!(
                        "[SelfAudit] {} proposals creadas en evolution ledger",
                        created
                    );
                }
            }
        }
    });
    tracing::info!("swarm self-audit: cada {}s", secs);
}

async fn run_swarm_self_audit() -> usize {
    use rust_autonomous_sidecar::subagents::evolution::{
        create_proposal, list_proposals, CreateProposalRequest,
    };
    const MIN_EXEC: u64 = 5;
    const MIN_CAPACITY_PCT: f64 = 80.0;
    const MAX_MAE: f64 = 0.30;
    const MIN_PRED_SAMPLES: u64 = 10;
    const MAX_NEW: usize = 5;

    if rust_autonomous_sidecar::subagents::evolution::evolution_disabled() {
        return 0;
    }

    let snapshot = rust_autonomous_sidecar::event_hub::capacity_snapshot();
    let agents = match snapshot["agents"].as_array() {
        Some(a) => a.clone(),
        None => return 0,
    };

    // Markers ya propuestos (cualquier estado) — dedup honesto.
    let existing = list_proposals(None).unwrap_or_default();
    let has_marker = |marker: &str| {
        existing
            .iter()
            .any(|p| p.evidence.iter().any(|e| e.contains(marker)))
    };

    let mut created = 0usize;
    for row in &agents {
        if created >= MAX_NEW {
            break;
        }
        let agent = match row["agent"].as_str() {
            Some(a) => a.to_string(),
            None => continue,
        };
        let execs = row["executions"].as_u64().unwrap_or(0);
        if execs < MIN_EXEC {
            continue;
        }
        let capacity = row["capacity_pct"].as_f64();
        let pred = &row["prediction"];
        let mae = pred["mae"].as_f64();
        let pred_samples = pred["samples"].as_u64().unwrap_or(0);

        let degraded = capacity.map(|c| c < MIN_CAPACITY_PCT).unwrap_or(false);
        let miscalibrated =
            mae.map(|m| m > MAX_MAE).unwrap_or(false) && pred_samples >= MIN_PRED_SAMPLES;
        if !degraded && !miscalibrated {
            continue;
        }

        let marker = format!("self_audit:{}", agent);
        if has_marker(&marker) {
            continue;
        }

        let mut reasons = Vec::new();
        if degraded {
            reasons.push(format!(
                "capacity {:.1}% ({} execs, {} fallos)",
                capacity.unwrap_or(0.0),
                execs,
                row["failures"].as_u64().unwrap_or(0)
            ));
        }
        if miscalibrated {
            reasons.push(format!(
                "prediction MAE {:.3} con {} samples",
                mae.unwrap_or(0.0),
                pred_samples
            ));
        }
        let p95 = row["p95_ms"].as_u64();
        let evidence = vec![
            marker,
            format!("capacity_snapshot@{}", chrono::Utc::now().to_rfc3339()),
        ];
        let rationale = format!(
            "Self-audit del swarm: {} está fuera de umbral — {}. Revisar trazas en .nervio/events.jsonl y agent_perf, proponer fix concreto (no auto-aplicar).",
            agent,
            reasons.join("; ")
        );
        let req = CreateProposalRequest {
            kind: "code_improvement".to_string(),
            title: format!("Swarm self-audit: {} degradado", agent),
            rationale,
            evidence,
            target: serde_json::json!({
                "agent": agent,
                "executions": execs,
                "capacity_pct": capacity,
                "success_rate": row["success_rate"],
                "p50_ms": row["p50_ms"],
                "p95_ms": p95,
                "p99_ms": row["p99_ms"],
                "prediction_mae": mae,
                "prediction_samples": pred_samples,
            }),
            artifact: None,
            proposed_by: Some("swarm_self_audit".to_string()),
            duo_pair: None,
            duo_proposer: None,
            duo_verifiers: vec![],
        };
        match create_proposal(req) {
            Ok(p) => {
                created += 1;
                tracing::info!(
                    "[SelfAudit] proposal {} para {} ({})",
                    p.id,
                    agent,
                    reasons.join("; ")
                );
            }
            Err(e) => {
                tracing::warn!("[SelfAudit] create_proposal {} falló: {}", agent, e);
            }
        }
    }
    created
}

/// GET /capacity/export — snapshot JSON completo del EventStats
/// (agentes, slices por repo, samples de latencia, calibración
/// predictiva, últimos 100 eventos). Es el camino corto para restaurar
/// el acumulado in-process tras un restart sin replay masivo del stream
/// (`BYEBUT_EVENTS_FROM=0` sigue disponible para rebuild exacto).
async fn capacity_export() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::event_hub::export_stats_snapshot())
}

/// POST /capacity/restore — body = snapshot de /capacity/export.
/// Reemplaza el estado del bus (conteos, percentiles, calibración).
/// Mismo guard que el resto de rutas: sidecar_api_key_guard exige
/// X-Sidecar-Key cuando SIDECAR_API_KEY está configurada.
async fn capacity_restore(body: web::Json<serde_json::Value>) -> HttpResponse {
    match rust_autonomous_sidecar::event_hub::restore_stats_snapshot(&body) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "restored": true,
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "restored": false,
            "error": e,
        })),
    }
}

async fn event_reactor_snapshot() -> HttpResponse {
    HttpResponse::Ok().json(rust_autonomous_sidecar::event_reactor::snapshot())
}

/// POST /api/v1/subagents/feedback — feedback explícito sobre
/// outputs del swarm/RAG (rating, nota, dominio). Persiste append-only
/// en `.agents/data/rag_feedback.jsonl` — insumo del loop de
/// aprendizaje (capa F) y del RetrievalEvalAgent.
async fn rag_feedback(body: web::Json<serde_json::Value>) -> HttpResponse {
    let record = serde_json::json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "kind": "rag_feedback",
        "rating": body.get("rating").cloned().unwrap_or(serde_json::Value::Null),
        "query": body.get("query").cloned().unwrap_or(serde_json::Value::Null),
        "agent": body.get("agent").cloned().unwrap_or(serde_json::Value::Null),
        "task_id": body.get("task_id").cloned().unwrap_or(serde_json::Value::Null),
        "domain": body.get("domain").cloned().unwrap_or(serde_json::Value::Null),
        "note": body.get("note").cloned().unwrap_or(serde_json::Value::Null),
    });
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data/rag_feedback.jsonl");
    let result = (|| -> std::io::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        use std::io::Write;
        let mut f = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)?;
        writeln!(f, "{}", serde_json::to_string(&record).unwrap_or_default())?;
        Ok(())
    })();
    match result {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "stored": ".agents/data/rag_feedback.jsonl",
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

/// GET /api/v1/subagents/rag/eval — corre el golden set
/// `.agents/eval/rag_golden.jsonl` contra `retrieve_hybrid_scored`
/// (keyword path; semántico si el índice está listo). Métricas:
/// hit-rate@5, abstención correcta, misses. Persiste cada corrida en
/// `.agents/data/rag_eval_history.jsonl` — insumo del loop de
/// aprendizaje (capa F). Read-only: no toca índice ni dataset.
/// `web::block` porque el eval tarda ~1-2min (escaneo del corpus).
/// Núcleo del eval del golden set — sync, lo usan el endpoint HTTP y
/// el scheduler periódico (`BYEBUT_RAG_EVAL_INTERVAL_SECS`).
fn run_rag_eval() -> Result<serde_json::Value, String> {
    let golden_path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/eval/rag_golden.jsonl");
    let raw = std::fs::read_to_string(golden_path).map_err(|e| format!("golden set: {e}"))?;
    let dataset = rust_autonomous_sidecar::subagents::predictions::canonical_dataset()?;
    let semantic_ready = dataset.semantic_index_ready();
    let (mut hits, mut total, mut abstain_ok, mut abstain_total) = (0usize, 0usize, 0usize, 0usize);
    let mut misses: Vec<serde_json::Value> = Vec::new();
    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(rec) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let query = rec["query"].as_str().unwrap_or("").to_string();
        let expect: Vec<String> = rec["expect_any"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|v| v.as_str().map(str::to_lowercase))
                    .collect()
            })
            .unwrap_or_default();
        let scored = dataset.retrieve_hybrid_scored(&query, 5, None, None);
        if expect.is_empty() {
            abstain_total += 1;
            let top = scored.first().map(|(s, _)| *s).unwrap_or(0.0);
            if scored.is_empty() || top < 0.34 {
                abstain_ok += 1;
            }
            continue;
        }
        total += 1;
        let hit = scored.iter().any(|(_, ex)| {
            let hay = format!("{} {}", ex.domain, ex.query).to_lowercase();
            expect.iter().any(|e| hay.contains(e.as_str()))
        });
        if hit {
            hits += 1;
        } else {
            misses.push(serde_json::json!({
                "query": query,
                "top_domain": scored.first().map(|(_, e)| e.domain.clone()),
                "top_score": scored.first().map(|(s, _)| *s),
            }));
        }
    }
    let hit_rate = if total > 0 {
        hits as f64 / total as f64
    } else {
        0.0
    };
    let abstain_rate = if abstain_total > 0 {
        abstain_ok as f64 / abstain_total as f64
    } else {
        1.0
    };
    let out = serde_json::json!({
        "success": true,
        "kind": "rag_eval",
        "ts": chrono::Utc::now().to_rfc3339(),
        "dataset_examples": dataset.len(),
        "semantic_index_ready": semantic_ready,
        "golden_queries": total + abstain_total,
        "hit_rate_at_5": hit_rate,
        "hits": hits,
        "total": total,
        "abstain_correct": abstain_ok,
        "abstain_total": abstain_total,
        "abstain_rate": abstain_rate,
        "misses": misses,
    });
    let hist = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data/rag_eval_history.jsonl");
    if let Some(dir) = hist.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(hist)
    {
        use std::io::Write;
        let _ = writeln!(f, "{}", serde_json::to_string(&out).unwrap_or_default());
    }
    Ok(out)
}

/// POST /rag/pull — Fase C: la battery EMPUJA conocimiento al que lo
/// pide ("tomá esto de favor"). Cualquier sidecar/agente manda
/// {query, k, caller} y recibe los ejemplos canónicos relevantes:
/// retrieve_hybrid (keyword FTS5 + semántico si el índice Gemini está
/// listo) + `few_shot` formateado para prompt.
///
/// Efecto lateral clave: `format_few_shot_for` appenda a rag_usage.jsonl
/// con el `caller` — es la correlación conocimiento↔outcome que alimenta
/// el aprendizaje (qué se inyectó vs cómo le fue al agente).
#[derive(serde::Deserialize)]
struct RagPullRequest {
    query: String,
    #[serde(default)]
    k: Option<usize>,
    /// Quién consume el conocimiento (agente/task) — va a rag_usage.jsonl.
    #[serde(default)]
    caller: Option<String>,
    /// Filtro opcional de dominio (substring, case-insensitive).
    #[serde(default)]
    domain: Option<String>,
    /// false = forzar keyword aunque el índice semántico esté listo.
    #[serde(default)]
    semantic: Option<bool>,
}

async fn rag_pull(body: web::Json<RagPullRequest>) -> HttpResponse {
    let req = body.into_inner();
    if req.query.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false, "error": "query vacía"
        }));
    }
    let k = req.k.unwrap_or(5).clamp(1, 20);
    let ds = match rust_autonomous_sidecar::subagents::predictions::canonical_dataset() {
        Ok(d) => d,
        Err(e) => {
            return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false, "error": format!("canonical dataset: {e}")
            }));
        }
    };
    let semantic_ready = ds.semantic_index_ready();

    // Query embedding solo si el índice semántico está listo — si no,
    // retrieve_hybrid cae a keyword igual y ahorramos la llamada a :8092.
    let mut qvec: Option<Vec<f32>> = None;
    if semantic_ready && req.semantic.unwrap_or(true) {
        let base = std::env::var("BYEBUT_EMBED_URL")
            .ok()
            .filter(|u| !u.trim().is_empty())
            .or_else(|| {
                std::env::var("BYEBUT_EMBED_OLLAMA_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .or_else(|| {
                std::env::var("BYEBUT_LLM_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .or_else(|| {
                std::env::var("BYEBUT_OLLAMA_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty())
            })
            .unwrap_or_else(|| "http://127.0.0.1:8092".to_string());
        let model = std::env::var("BYEBUT_EMBED_MODEL")
            .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());
        if let Ok(mut v) = rust_shared_modules::llm::canonical_rag::ollama_embed(
            &base,
            &model,
            std::slice::from_ref(&req.query),
        )
        .await
        {
            qvec = v.pop();
        }
    }

    let query = req.query.clone();
    let domain_filter = req.domain.clone().map(|d| d.to_lowercase());
    let caller = req.caller.clone();
    let want_semantic = qvec.is_some();
    let fetch_k = if domain_filter.is_some() { k * 4 } else { k };

    let result = web::block(move || {
        let mut examples = if qvec.is_none() {
            if let Some(df) = &domain_filter {
                ds.retrieve_scoped(&query, k, &[df.as_str()])
            } else {
                ds.retrieve_hybrid(&query, fetch_k, None)
            }
        } else {
            let mut ex = ds.retrieve_hybrid(&query, fetch_k, qvec.as_deref());
            if let Some(df) = &domain_filter {
                ex.retain(|e| e.domain.to_lowercase().starts_with(df.as_str()));
                ex.truncate(k);
            }
            ex
        };
        examples.truncate(k);
        let few_shot = ds.format_few_shot_for(&examples, caller.as_deref());
        let items: Vec<serde_json::Value> = examples
            .iter()
            .map(|ex| {
                serde_json::json!({
                    "query": &ex.query,
                    "domain": &ex.domain,
                    "source_file": &ex.source_file,
                    "dedup_key": &ex.dedup_key,
                    "output": &ex.output,
                })
            })
            .collect();
        (items, few_shot, examples.len())
    })
    .await;

    match result {
        Ok((items, few_shot, _n)) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "kind": "rag_pull",
            "query": req.query,
            "count": items.len(),
            "k": k,
            "semantic_used": want_semantic,
            "semantic_index_ready": semantic_ready,
            "dataset_examples": rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
            "examples": items,
            "few_shot": few_shot,
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false, "error": format!("retrieve: {e}")
        })),
    }
}

async fn rag_eval() -> HttpResponse {
    match web::block(run_rag_eval).await {
        Ok(Ok(v)) => HttpResponse::Ok().json(v),
        Ok(Err(e)) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": format!("block: {e}"),
        })),
    }
}

async fn dataset_info() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "examples": rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
        "self_generated": rust_autonomous_sidecar::subagents::self_training::self_generated_count(),
        "source_fingerprint": rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint(),
        "semantic_index_ready": rust_autonomous_sidecar::subagents::predictions::canonical_semantic_ready(),
        "semantic_rebuild": rust_autonomous_sidecar::subagents::predictions::canonical_semantic_status(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// GET /api/v1/autonomous/learning/metrics — métricas + patrones del
/// AutonomousLearningEngine. Consumido por el proxy Express
/// (/api/v1/subagents/learning/metrics) y por el probe de Compass.
/// Si el engine no arrancó (imposible hoy: se crea siempre en main),
/// devuelve enabled:false en vez de 404/503.
async fn learning_metrics() -> HttpResponse {
    match learning_engine_global() {
        Some(engine) => {
            let domains = engine.get_all_metrics().await;
            let patterns = engine.get_execution_patterns().await;
            HttpResponse::Ok().json(serde_json::json!({
                "enabled": true,
                "domains": domains,
                "patterns": patterns,
                "timestamp": chrono::Utc::now().to_rfc3339(),
            }))
        }
        None => HttpResponse::Ok().json(serde_json::json!({
            "enabled": false,
            "domains": {},
            "patterns": {},
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
    }
}

#[derive(Debug, Deserialize)]
struct SuggestRequest {
    #[serde(default)]
    task_type: Option<String>,
    /// Alias libre de task_type (mismo criterio que AgentExecutionRequest).
    #[serde(default)]
    task: Option<String>,
}

/// POST /api/v1/autonomous/suggest (+ alias /api/v1/subagents/suggest) —
/// sugiere el mejor agente para un task_type según los ExecutionPattern
/// aprendidos por el engine. Consumido por el proxy Express
/// POST /api/v1/subagents/suggest.
async fn suggest_agent(payload: web::Json<SuggestRequest>) -> HttpResponse {
    let task_type = payload
        .task_type
        .clone()
        .or_else(|| payload.task.clone())
        .unwrap_or_default()
        .trim()
        .to_string();
    if task_type.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "task_type (or task) is required",
        }));
    }
    match learning_engine_global() {
        Some(engine) => {
            let suggested = engine.get_best_agent_for_task(&task_type).await;
            let pattern = engine
                .get_execution_patterns()
                .await
                .get(&task_type)
                .cloned();
            HttpResponse::Ok().json(serde_json::json!({
                "task_type": task_type,
                "suggested_agent": suggested,
                "learned": suggested.is_some(),
                "pattern": pattern,
            }))
        }
        None => HttpResponse::Ok().json(serde_json::json!({
            "task_type": task_type,
            "suggested_agent": null,
            "learned": false,
            "enabled": false,
        })),
    }
}

/// POST /dataset/examples — self-training: los agentes persisten outputs
/// validados (no simulados) como ejemplos SFT en el dataset canónico.
async fn add_dataset_example(
    payload: web::Json<rust_autonomous_sidecar::subagents::self_training::NewExampleRequest>,
) -> HttpResponse {
    let req = payload.into_inner();
    match rust_autonomous_sidecar::subagents::self_training::append_example(&req) {
        Ok((task_id, total)) => HttpResponse::Ok().json(serde_json::json!({
            "added": true,
            "task_id": task_id,
            "dataset_examples": total,
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "added": false,
            "error": e,
        })),
    }
}

/// GET /dataset/examples?limit=N — últimos ejemplos self-generated.
async fn list_dataset_examples(
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let limit = query
        .get("limit")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(20);
    match rust_autonomous_sidecar::subagents::self_training::recent_examples(limit) {
        Ok(examples) => HttpResponse::Ok().json(serde_json::json!({
            "count": examples.len(),
            "examples": examples,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e,
        })),
    }
}

// ─── Training Loop API (/api/v1/training/*) ──────────────────────────
//
// Implementa los endpoints que `server/routes/training-feedback-loops.ts`
// ya llamaba pero que no existían (código muerto hasta 2026-11-11).

/// GET /api/v1/training/metrics — estado real del pipeline de entrenamiento:
/// dataset canónico, self-generated, agentes registrados y bridge al
/// prediction-sidecar. Usado por /consolidate-metrics del Express route.
async fn training_metrics() -> HttpResponse {
    let dataset_examples = rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len();
    let self_generated = rust_autonomous_sidecar::subagents::self_training::self_generated_count();
    let agents = cached_registered_agents().clone();
    let prediction_url = env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string());

    HttpResponse::Ok().json(serde_json::json!({
        "dataset_examples": dataset_examples,
        "self_generated_examples": self_generated,
        "agents_registered": agents.len(),
        "agents": agents,
        "prediction_sidecar_url": prediction_url,
        "dataset_fingerprint": rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Request de training pass (espejo del TrainingTaskRequest del Express route).
#[derive(Debug, Deserialize)]
struct TrainAgentRequest {
    agent_name: String,
    #[serde(default)]
    domain: Option<String>,
    #[serde(default)]
    corpus_size: Option<usize>,
    #[serde(default)]
    validation_enabled: Option<bool>,
    #[serde(default)]
    store_results: Option<bool>,
}

/// GET /api/v1/training/gap-analysis — cobertura del dataset canónico +
/// unknown unknowns del prediction engine, como gaps priorizados.
async fn training_gap_analysis() -> HttpResponse {
    let report = rust_autonomous_sidecar::training::gap_analysis::gap_analysis().await;
    HttpResponse::Ok().json(report)
}

/// Request de generación de preguntas de entrenamiento.
#[derive(Debug, Deserialize)]
struct GenerateQuestionsRequest {
    #[serde(default)]
    limit: Option<usize>,
    /// Genera preguntas extra con el LLM local (lento en CPU).
    #[serde(default)]
    use_llm: Option<bool>,
}

/// POST /api/v1/training/generate-questions — emite preguntas priorizadas
/// que un oráculo (LLM externo/agente) puede responder para engordar el
/// dataset canónico. Las respuestas se ingieren vía
/// POST /api/v1/subagents/dataset/examples.
async fn training_generate_questions(payload: web::Json<GenerateQuestionsRequest>) -> HttpResponse {
    let req = payload.into_inner();
    let questions = rust_autonomous_sidecar::training::gap_analysis::generate_questions(
        req.limit.unwrap_or(25),
        req.use_llm.unwrap_or(false),
    )
    .await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": questions.len(),
        "questions": questions,
        "ingest_endpoint": "/api/v1/subagents/dataset/examples",
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// POST /api/v1/training/curriculum/run — dispara un ciclo del auto-curriculum
/// ("Peso Cero") manualmente: gap-analysis → preguntas → fast model → battery.
/// Devuelve el CycleReport. El scheduler corre solo cada
/// BYEBUT_CURRICULUM_INTERVAL_SECS; este endpoint es para verificación E2E.
async fn training_curriculum_run() -> HttpResponse {
    let report = rust_autonomous_sidecar::training::curriculum::run_cycle().await;
    HttpResponse::Ok().json(report)
}

/// GET /api/v1/training/curriculum/status — último CycleReport persistido.
async fn training_curriculum_status() -> HttpResponse {
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("data")
        .join("curriculum")
        .join("state.json");
    match std::fs::read_to_string(&path) {
        Ok(content) => HttpResponse::Ok()
            .content_type("application/json")
            .body(content),
        Err(_) => HttpResponse::Ok().json(serde_json::json!({
            "status": "no_cycles_yet",
        })),
    }
}

/// POST /api/v1/training/train-agent — ejecuta una pasada de entrenamiento
/// real: corre el agente pedido vía el orchestrator (mismo path que
/// /subagents/execute) con la domain/corpus como parámetros. NO fabrica
/// accuracy_avg — devuelve las métricas reales de la ejecución.
async fn train_agent(payload: web::Json<TrainAgentRequest>) -> HttpResponse {
    let req = payload.into_inner();
    if req.agent_name.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "agent_name is required"
        }));
    }

    let mut parameters = serde_json::Map::new();
    if let Some(domain) = &req.domain {
        parameters.insert("domain".to_string(), serde_json::json!(domain));
    }
    if let Some(size) = req.corpus_size {
        parameters.insert("corpus_size".to_string(), serde_json::json!(size));
    }
    if let Some(v) = req.validation_enabled {
        parameters.insert("validation_enabled".to_string(), serde_json::json!(v));
    }
    parameters.insert("training_pass".to_string(), serde_json::json!(true));

    let exec_req = AgentExecutionRequest {
        task_id: None,
        agent_name: Some(req.agent_name.clone()),
        task_type: Some(req.domain.clone().unwrap_or_else(|| "training".to_string())),
        task: None,
        parameters: Some(parameters),
        context: None,
        required_capability: None,
        repo: None,
        background: false,
        priority: None,
    };

    let pass_id = Uuid::new_v4().to_string();
    let started = std::time::Instant::now();
    let response = execute_agent_request(exec_req).await;
    let duration_secs = started.elapsed().as_secs_f64();

    HttpResponse::Ok().json(serde_json::json!({
        "pass_id": pass_id,
        "agent_name": req.agent_name,
        "domain": req.domain,
        "success": response.success,
        "duration_secs": duration_secs,
        "execution_time_ms": response.execution_time_ms,
        "task_id": response.task_id,
        "store_results": req.store_results.unwrap_or(false),
        // Métricas reales de la ejecución — no se fabrican accuracy_avg:
        // el caller (Express) persiste los campos que existan.
        "result": response.result,
        "error": response.error,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Tarea periódica de fine-tune (CPU-friendly): vigila el fingerprint del
/// corpus canónico (`.agents/training/canonical/**/*.jsonl` + docs
/// indexados) y recarga el dataset en memoria cuando cambia.
/// Intervalo: `DATASET_REFRESH_SECS` (default 600s, mínimo 30s).
fn spawn_dataset_refresher() {
    let secs = env::var("DATASET_REFRESH_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(600)
        .max(30);
    tokio::spawn(async move {
        let mut last_fp =
            rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint();
        let mut ticker = jittered_interval("dataset_refresh", secs, true);
        loop {
            for _ in 0..ticker.tick().await {
                let fp =
                    rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint();
                if fp != last_fp {
                    match rust_autonomous_sidecar::subagents::predictions::reload_canonical_dataset(
                    ) {
                        Ok(n) => {
                            tracing::info!("Canonical dataset auto-reloaded: {} examples", n);
                            last_fp = fp;
                        }
                        Err(e) => tracing::warn!("Dataset auto-reload failed: {}", e),
                    }
                }
            }
        }
    });
}

/// Battery verifier — corre agentes verificadores periódicamente para que el
/// knowledge battery acumule records `verified` (ground truth objetivo:
/// exit codes, auditorías, estados de filesystem). Cada ejecución pasa por
/// `battery_hook::maybe_record`, que clasifica la evidencia y graba con
/// `source: "verified:agent:<name>"` + confidence ≥0.75 → fine-tune eligible.
///
/// Intervalo: `BATTERY_VERIFIER_INTERVAL_SECS` (default 6h, mínimo 600s).
/// Desactivar: `BYEBUT_BATTERY_VERIFIER=off|0|false|no`.
fn spawn_battery_verifier() {
    let disabled = env::var("BYEBUT_BATTERY_VERIFIER")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false);
    if disabled {
        tracing::info!("[BatteryVerifier] desactivado vía BYEBUT_BATTERY_VERIFIER");
        return;
    }
    let secs = env::var("BATTERY_VERIFIER_INTERVAL_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(21_600)
        .max(600);
    const CRATES: &[&str] = &[
        "rust-patent-forge",
        "rust-intelligent-cache",
        "byebut-lab",
        "rust-dev-core-gateway",
        "rust-game-dev-sidecar",
    ];
    let crate_count = CRATES.len();
    tokio::spawn(async move {
        // Crates en rotación — uno por ciclo. Ordenados liviano → pesado.
        let mut ticker = jittered_interval("battery_verifier", secs, true);
        let mut cycle: usize = 0;
        loop {
            for _ in 0..ticker.tick().await {
                let orchestrator = build_orchestrator().await;
                let mut jobs: Vec<Task> = Vec::new();

                // 1) Validación de predictors — barata, filesystem, defaults.
                jobs.push(Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "validate_predictors".to_string(),
                    parameters: Default::default(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("PredictionValidationAgent".to_string()),
                });

                // 2) Unit tests del crate en rotación.
                let krate = CRATES[cycle % CRATES.len()];
                jobs.push(Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "unit_test".to_string(),
                    parameters: [
                        ("target_path".to_string(), serde_json::json!(krate)),
                        ("timeout_secs".to_string(), serde_json::json!(600)),
                    ]
                    .into_iter()
                    .collect(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("UnitTestAgent".to_string()),
                });

                // 3) Wiring audit — solo graba si el upstream responde 200.
                jobs.push(Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "wiring_audit".to_string(),
                    parameters: Default::default(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("WiringAuditAgent".to_string()),
                });

                // 4) Security audit (cargo/npm audit) cada 8 ciclos — es pesada
                // y requiere cargo-audit instalado; si no está, falla sin grabar.
                if cycle.is_multiple_of(8) {
                    jobs.push(Task {
                        task_id: Uuid::new_v4().to_string(),
                        task_type: "security_test".to_string(),
                        parameters: [("target_path".to_string(), serde_json::json!("."))]
                            .into_iter()
                            .collect(),
                        context: None,
                        required_capability: None,
                        agent_name: Some("SecurityTestAgent".to_string()),
                    });
                }

                for task in jobs {
                    let agent = task.agent_name.clone().unwrap_or_default();
                    let task_type = task.task_type.clone();
                    let task_id = task.task_id.clone();
                    let res = orchestrator
                        .execute_for_agent(&task, task.agent_name.as_deref())
                        .await;
                    tracing::info!(
                        "[BatteryVerifier] cycle={} {} → success={} ({}ms)",
                        cycle,
                        agent,
                        res.success,
                        res.execution_time_ms
                    );
                    // Event bus: estas ejecuciones bypassean execute_agent_request
                    // — publicar acá para que las stats cubran todo el swarm.
                    publish_agent_event(
                        &task_id,
                        &agent,
                        &task_type,
                        res.success,
                        res.error.as_deref(),
                        res.execution_time_ms,
                        None,
                        None,
                        agent_prediction_payload(&res.result),
                    );
                    // Respiro entre jobs — los tests compilan, no spamear CPU.
                    tokio::time::sleep(std::time::Duration::from_secs(10)).await;
                }
                cycle += 1;
            }
        }
    });
    tracing::info!(
        "[BatteryVerifier] activo: cada {}s, rotación de {} crates",
        secs,
        crate_count
    );
}

/// Drift de configuración periódico: corre EnvMeshAgent en modo `full`
/// (local + providers remotos si hay tokens) y graba reporte + battery.
/// Si aparecen `missing_required` o providers remotos inalcanzables,
/// loguea WARN — punto de enganche natural para alertas futuras.
///
/// Intervalo: `ENVMESH_DRIFT_INTERVAL_SECS` (default 6h, mínimo 600s).
/// Desactivar: `ENVMESH_DRIFT=off|0|false|no`.
/// Modo: `ENVMESH_DRIFT_MODE` = local|remote|full (default full).
fn spawn_envmesh_drift() {
    let disabled = env::var("ENVMESH_DRIFT")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false);
    if disabled {
        tracing::info!("[EnvMeshDrift] desactivado vía ENVMESH_DRIFT");
        return;
    }
    let secs = env::var("ENVMESH_DRIFT_INTERVAL_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(21_600)
        .max(600);
    let mode = env::var("ENVMESH_DRIFT_MODE").unwrap_or_else(|_| "full".to_string());
    let drift_mode = mode.clone();
    tokio::spawn(async move {
        let mut ticker = jittered_interval("envmesh_drift", secs, true);
        loop {
            for _ in 0..ticker.tick().await {
                let orchestrator = build_orchestrator().await;
                let task = Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "env_audit".to_string(),
                    parameters: [
                        ("mode".to_string(), serde_json::json!(drift_mode)),
                        ("write_report".to_string(), serde_json::json!(true)),
                    ]
                    .into_iter()
                    .collect(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("EnvMeshAgent".to_string()),
                };
                let task_id = task.task_id.clone();
                let res = orchestrator
                    .execute_for_agent(&task, task.agent_name.as_deref())
                    .await;
                tracing::info!(
                    "[EnvMeshDrift] mode={} → success={} ({}ms)",
                    drift_mode,
                    res.success,
                    res.execution_time_ms
                );
                publish_agent_event(
                    &task_id,
                    "EnvMeshAgent",
                    "env_audit",
                    res.success,
                    res.error.as_deref(),
                    res.execution_time_ms,
                    None,
                    None,
                    agent_prediction_payload(&res.result),
                );
                if let Some(totals) = res.result.get("totals") {
                    let missing_required = totals
                        .get("missing_required")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let undeclared = totals
                        .get("undeclared")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    if missing_required > 0 || undeclared > 0 {
                        tracing::warn!(
                        "[EnvMeshDrift] drift detectado: missing_required={} undeclared={} — ver reports/envmesh-*.json",
                        missing_required, undeclared
                    );
                    }
                }
                if !res.success {
                    tracing::warn!(
                        "[EnvMeshDrift] audit falló: {}",
                        res.error.as_deref().unwrap_or("unknown")
                    );
                }
            }
        }
    });
    tracing::info!("[EnvMeshDrift] activo: cada {}s, mode={}", secs, mode);
}

/// Drift de documentación periódico: corre DocFreshnessAgent en modo
/// `full` (docs + learnings) y graba reporte + battery. Detecta docs
/// canonicos stale, referencias rotas (dirs/puertos) y learnings de alta
/// confianza dormidos — el "conocimiento en el olvido".
///
/// Intervalo: `DOC_FRESHNESS_INTERVAL_SECS` (default 24h, mínimo 3600s).
/// Desactivar: `DOC_FRESHNESS=off|0|false|no`.
/// Modo: `DOC_FRESHNESS_MODE` = docs|learnings|full (default full).
fn spawn_doc_freshness_drift() {
    let disabled = env::var("DOC_FRESHNESS")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false);
    if disabled {
        tracing::info!("[DocFreshnessDrift] desactivado vía DOC_FRESHNESS");
        return;
    }
    let secs = env::var("DOC_FRESHNESS_INTERVAL_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(86_400)
        .max(3_600);
    let mode = env::var("DOC_FRESHNESS_MODE").unwrap_or_else(|_| "full".to_string());
    let drift_mode = mode.clone();
    tokio::spawn(async move {
        let mut ticker = jittered_interval("doc_freshness", secs, true);
        loop {
            for _ in 0..ticker.tick().await {
                let orchestrator = build_orchestrator().await;
                let task = Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "doc_freshness".to_string(),
                    parameters: [
                        ("mode".to_string(), serde_json::json!(drift_mode)),
                        ("write_report".to_string(), serde_json::json!(true)),
                        // apply_addendums: opt-in vía DOC_FRESHNESS_APPLY=on.
                        // Agrega bloques de auditoría fechados a docs stale.
                        (
                            "apply_addendums".to_string(),
                            serde_json::json!(env::var("DOC_FRESHNESS_APPLY")
                                .map(|v| matches!(
                                    v.trim().to_lowercase().as_str(),
                                    "on" | "1" | "true" | "yes" | "apply"
                                ))
                                .unwrap_or(false)),
                        ),
                    ]
                    .into_iter()
                    .collect(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("DocFreshnessAgent".to_string()),
                };
                let task_id = task.task_id.clone();
                let res = orchestrator
                    .execute_for_agent(&task, task.agent_name.as_deref())
                    .await;
                tracing::info!(
                    "[DocFreshnessDrift] mode={} → success={} ({}ms)",
                    drift_mode,
                    res.success,
                    res.execution_time_ms
                );
                publish_agent_event(
                    &task_id,
                    "DocFreshnessAgent",
                    "doc_freshness",
                    res.success,
                    res.error.as_deref(),
                    res.execution_time_ms,
                    None,
                    None,
                    agent_prediction_payload(&res.result),
                );
                if let Some(totals) = res.result.get("totals") {
                    let stale = totals
                        .get("docs_stale")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let dormant = totals
                        .get("learnings_dormant_high_conf")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    if stale > 0 || dormant > 0 {
                        tracing::warn!(
                        "[DocFreshnessDrift] drift detectado: docs_stale={} learnings_dormant={} — ver reports/doc-freshness-*.json",
                        stale, dormant
                    );
                    }
                }
                if !res.success {
                    tracing::warn!(
                        "[DocFreshnessDrift] audit falló: {}",
                        res.error.as_deref().unwrap_or("unknown")
                    );
                }
            }
        }
    });
    tracing::info!("[DocFreshnessDrift] activo: cada {}s, mode={}", secs, mode);
}

/// Briefing periódico del GuardianBriefingAgent — el "socio" del
/// operador: agrega approvals pendientes, salud del event bus, reportes
/// de agentes y el checklist legal/token $BYE en un resumen criollo
/// priorizado. Persiste .agents/guardian/briefing-latest.json.
///
/// Intervalo: `GUARDIAN_BRIEFING_INTERVAL_SECS` (default 6h, mínimo 600s).
/// Desactivar: `GUARDIAN_BRIEFING=off|0|false|no`.
fn spawn_guardian_briefing() {
    let disabled = env::var("GUARDIAN_BRIEFING")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false);
    if disabled {
        tracing::info!("[GuardianBriefing] desactivado vía GUARDIAN_BRIEFING");
        return;
    }
    let secs = env::var("GUARDIAN_BRIEFING_INTERVAL_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(21_600)
        .max(600);
    tokio::spawn(async move {
        let mut ticker = jittered_interval("guardian_briefing", secs, true);
        loop {
            for _ in 0..ticker.tick().await {
                let orchestrator = build_orchestrator().await;
                let task = Task {
                    task_id: Uuid::new_v4().to_string(),
                    task_type: "guardian_briefing".to_string(),
                    parameters: Default::default(),
                    context: None,
                    required_capability: None,
                    agent_name: Some("GuardianBriefingAgent".to_string()),
                };
                let task_id = task.task_id.clone();
                let res = orchestrator
                    .execute_for_agent(&task, task.agent_name.as_deref())
                    .await;
                tracing::info!(
                    "[GuardianBriefing] → success={} status={} ({}ms)",
                    res.success,
                    res.result
                        .get("status")
                        .and_then(|v| v.as_str())
                        .unwrap_or("?"),
                    res.execution_time_ms
                );
                publish_agent_event(
                    &task_id,
                    "GuardianBriefingAgent",
                    "guardian_briefing",
                    res.success,
                    res.error.as_deref(),
                    res.execution_time_ms,
                    None,
                    None,
                    agent_prediction_payload(&res.result),
                );
                if !res.success {
                    tracing::warn!(
                        "[GuardianBriefing] falló: {}",
                        res.error.as_deref().unwrap_or("unknown")
                    );
                }
            }
        }
    });
    tracing::info!("[GuardianBriefing] activo: cada {}s", secs);
}

// ── Observador de fallos (Lynceus) ────────────────────────────────────
//
// docs/FRACTAL_PANTEON.md — el "observador en tiempo real" del swarm:
// el análogo al observador que mira esta sesión, pero adentro del código.
// Se suscribe al event hub y cuando un agente falla (`agent.failed`) o
// una verificación es rechazada (`verification.rejected`), clasifica el
// dominio del agente caído (capa panteón) y despacha la reparación al
// agente que corresponde — fire-and-forget, sin esperar devolución.
//
// Guards anti-loop (la delegación también publica agent.* y volvería a
// entrar por esta puerta):
//   - nunca delega al mismo agente que falló,
//   - cooldown por (agente, firma-de-error),
//   - cap global por minuto y cap por agente por hora,
//   - kill-switch BYEBUT_OBSERVER=off.

struct ObserverState {
    /// Delegaciones de los últimos 60s (rate limit global).
    window: std::collections::VecDeque<std::time::Instant>,
    /// Delegaciones por agente-fallido en la última hora.
    per_agent: std::collections::HashMap<String, std::collections::VecDeque<std::time::Instant>>,
    /// Última delegación por (agente, firma de error) — cooldown.
    cooldowns: std::collections::HashMap<(String, String), std::time::Instant>,
}

static OBSERVER_STATE: std::sync::OnceLock<std::sync::Mutex<ObserverState>> =
    std::sync::OnceLock::new();

fn observer_state() -> &'static std::sync::Mutex<ObserverState> {
    OBSERVER_STATE.get_or_init(|| {
        std::sync::Mutex::new(ObserverState {
            window: std::collections::VecDeque::new(),
            per_agent: std::collections::HashMap::new(),
            cooldowns: std::collections::HashMap::new(),
        })
    })
}

fn observer_env_flag(name: &str) -> bool {
    env::var(name)
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false)
}

fn observer_env_usize(name: &str, default: usize) -> usize {
    env::var(name)
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(default)
}

/// Firma estable del error para dedup/cooldown: lowercase, espacios
/// colapsados, truncado — dos fallos "iguales" comparten cooldown.
fn observer_error_sig(error: &str) -> String {
    let collapsed = error
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    collapsed.chars().take(160).collect()
}

/// Elige el agente reparador según el dominio panteón del agente caído
/// y la pinta del error. Devuelve None si no hay delegación sensata
/// (p.ej. el único candidato razonable es el mismo agente que falló).
fn observer_fixer_for(agent: &str, error: &str) -> Option<&'static str> {
    let domain = rust_autonomous_sidecar::pantheon::pantheon_for(agent)
        .map(|p| p.domain)
        .unwrap_or("general");
    let e = error.to_lowercase();
    let compileish = e.contains("rustc")
        || e.contains("error[")
        || e.contains("compile")
        || e.contains("cargo")
        || e.contains("build failed")
        || e.contains("cannot find");
    let primary: &'static str = match domain {
        "forja" => {
            if compileish {
                "CompilerFixAgent"
            } else {
                "AutoRepairAgent"
            }
        }
        "seguridad" => "SecurityAgent",
        "docs" => "DocFreshnessAgent",
        "infraestructura" => "EnvMeshAgent",
        "testing" | "sanacion" => "AutoRepairAgent",
        "analisis" => "RepoInspectorAgent",
        "prediccion" | "evolucion" => "ImprovementDiscoveryAgent",
        "memoria" | "comunicacion" | "observabilidad" | "navegacion" => {
            "ContextBrokerAgent"
        }
        _ => "AutoRepairAgent",
    };
    if primary != agent {
        return Some(primary);
    }
    // El primario es el que acaba de fallar → fallback a Imhotep si puede.
    if agent != "AutoRepairAgent" {
        return Some("AutoRepairAgent");
    }
    None
}

/// Decide si la falla observada pasa los guards y registra la delegación.
/// Devuelve Some(fixer) solo si corresponde disparar.
fn observer_should_delegate(agent: &str, error: &str) -> Option<&'static str> {
    let fixer = observer_fixer_for(agent, error)?;
    let max_per_min = observer_env_usize("BYEBUT_OBSERVER_MAX_PER_MIN", 6).max(1);
    let cooldown_secs = observer_env_usize("BYEBUT_OBSERVER_COOLDOWN_SECS", 120) as u64;
    let max_per_agent = observer_env_usize("BYEBUT_OBSERVER_MAX_PER_AGENT_HOUR", 3).max(1);

    let mut st = observer_state().lock().unwrap_or_else(|e| e.into_inner());
    let now = std::time::Instant::now();

    // Rate limit global: ventana de 60s.
    while st
        .window
        .front()
        .is_some_and(|t| now.duration_since(*t) > std::time::Duration::from_secs(60))
    {
        st.window.pop_front();
    }
    if st.window.len() >= max_per_min {
        return None;
    }

    // Cap por agente-fallido en la última hora.
    let hour_ago = now - std::time::Duration::from_secs(3600);
    {
        let counts = st.per_agent.entry(agent.to_string()).or_default();
        while counts.front().is_some_and(|t| *t < hour_ago) {
            counts.pop_front();
        }
        if counts.len() >= max_per_agent {
            return None;
        }
    }

    // Cooldown por (agente, firma de error).
    let key = (agent.to_string(), observer_error_sig(error));
    if st
        .cooldowns
        .get(&key)
        .is_some_and(|t| now.duration_since(*t) < std::time::Duration::from_secs(cooldown_secs))
    {
        return None;
    }

    st.window.push_back(now);
    st.per_agent
        .entry(agent.to_string())
        .or_default()
        .push_back(now);
    st.cooldowns.insert(key, now);
    Some(fixer)
}

/// Handler del event hub — barato: clasifica, decide y spawnea el trabajo
/// pesado (orchestrator.execute_for_agent) en una task aparte.
fn observer_on_event(event: &rust_shared_modules::events::AgentEvent) {
    let agent = match event.agent_name.as_deref() {
        Some(a) if !a.is_empty() => a.to_string(),
        _ => return,
    };
    let error = event
        .payload
        .get("error")
        .or_else(|| event.payload.get("reason"))
        .and_then(|v| v.as_str())
        .unwrap_or("fallo sin detalle")
        .to_string();
    let task_id = event.task_id.clone().unwrap_or_default();
    let repo = event.repo.clone();

    let Some(fixer) = observer_should_delegate(&agent, &error) else {
        return;
    };

    tracing::warn!(
        "[Lynceus] agent.failed de {} → delegando reparación a {} (error: {:.120})",
        agent,
        fixer,
        error
    );

    let fixer = fixer.to_string();
    tokio::spawn(async move {
        let orchestrator = build_orchestrator().await;
        let delegate_task_id = Uuid::new_v4().to_string();
        let mut parameters = std::collections::HashMap::new();
        parameters.insert(
            "observer_delegated".to_string(),
            serde_json::Value::Bool(true),
        );
        parameters.insert(
            "source_agent".to_string(),
            serde_json::Value::String(agent.clone()),
        );
        parameters.insert(
            "source_error".to_string(),
            serde_json::Value::String(error.clone()),
        );
        // CompilerFixAgent exige `error_message` no vacío (o
        // run_cargo_check) — sin esto toda delegación "forja" moría en
        // "Sin evidencia" y envenenaba su bin_grade hasta el SILICON
        // REJECTED (espiral de muerte observada 2026-12-19). El error
        // del agente origen ES la evidencia de compilación que parsea.
        parameters.insert(
            "error_message".to_string(),
            serde_json::Value::String(error.clone()),
        );
        parameters.insert(
            "source_task_id".to_string(),
            serde_json::Value::String(task_id.clone()),
        );
        if let Some(repo) = repo {
            parameters.insert("repo".to_string(), serde_json::Value::String(repo));
        }
        let task = Task {
            task_id: delegate_task_id.clone(),
            task_type: "repair".to_string(),
            parameters,
            context: None,
            required_capability: None,
            agent_name: Some(fixer.clone()),
        };
        let res = orchestrator.execute_for_agent(&task, Some(&fixer)).await;
        publish_agent_event(
            &delegate_task_id,
            &fixer,
            "observer_repair",
            res.success,
            res.error.as_deref(),
            res.execution_time_ms,
            None,
            None,
            agent_prediction_payload(&res.result),
        );
        tracing::info!(
            "[Lynceus] delegación {} → {} terminó: success={} ({}ms)",
            agent,
            fixer,
            res.success,
            res.execution_time_ms
        );
    });
}

/// Suscribe el observador a `agent.failed` y `verification.rejected`.
/// Idempotente por proceso (main lo llama una vez al boot).
fn spawn_failure_observer() {
    if observer_env_flag("BYEBUT_OBSERVER") {
        tracing::info!("[Lynceus] observador de fallos desactivado vía BYEBUT_OBSERVER");
        return;
    }
    let events = rust_autonomous_sidecar::event_hub::init();
    for name in ["agent.failed", "verification.rejected"] {
        let handler: rust_shared_modules::events::EventHandler =
            std::sync::Arc::new(|event| observer_on_event(event));
        events.hub.subscribe(name, handler);
    }
    tracing::info!(
        "[Lynceus] observador de fallos activo (agent.failed + verification.rejected → delegación automática)"
    );
}

// ─── Innovation Engines Endpoint ─────────────────────────────────────
//
// POST /api/v1/subagents/engine/{engine}/execute
// Engine → agente registrado: diana→DebtTrackerAgent, spark→AutoRepairAgent,
// omni-test→TestExecutionAgent, nexus→NexusAgent, chronos→ChronosAgent,
// guardian→SecurityAgent. El body es AgentExecutionRequest; agent_name se
// fuerza al del engine salvo que se pida explícitamente otro registrado.

fn engine_agent_name(engine: &str) -> Option<&'static str> {
    match engine.to_ascii_lowercase().as_str() {
        "diana" | "debt" | "debt-tracker" | "debtracker" => Some("DebtTrackerAgent"),
        "spark" | "auto-repair" | "autorepair" => Some("AutoRepairAgent"),
        "omni-test" | "omni_test" | "omnitest" => Some("TestExecutionAgent"),
        "nexus" => Some("NexusAgent"),
        "chronos" => Some("ChronosAgent"),
        "guardian" | "security" => Some("SecurityAgent"),
        // Panel de predicciones (predictions.rs) — registrados 2026-11-11.
        // Mismos nombres que /api/v1/predictions/{engine}/analyze en :8087.
        "code_analysis" | "code-analysis" | "codeanalysis" => Some("CodeAnalysisAgent"),
        "predictions" | "prediction" => Some("PredictionsAgent"),
        "insights" | "insight" => Some("InsightsAgent"),
        "workflow" => Some("WorkflowAgent"),
        "creativity" | "creative" => Some("CreativityAgent"),
        "technology" | "tech" => Some("TechnologyAgent"),
        "market" | "market_agent" => Some("MarketAgent"),
        // Testing agents especializados (testing.rs) — ejecutan runners reales.
        "unit-test" | "unittest" | "unit_test" => Some("UnitTestAgent"),
        "integration-test" | "integration_test" => Some("IntegrationTestAgent"),
        "e2e" | "e2e-test" | "e2etest" => Some("E2ETestAgent"),
        "performance-test" | "performance_test" | "load-test" => Some("PerformanceTestAgent"),
        "security-test" | "security_test" => Some("SecurityTestAgent"),
        "accessibility-test" | "a11y" | "accessibility_test" => Some("AccessibilityTestAgent"),
        "document-writer" | "workspace-writer" | "doc-writer" => Some("WorkspaceWriterAgent"),
        "code-generation" | "codegen" | "code_generation" => Some("CodeGenerationAgent"),
        "compiler-fix" | "rust-fix" | "compiler_fix" => Some("CompilerFixAgent"),
        "migration-validator" | "migration_check" | "migrationvalidate" => {
            Some("MigrationValidatorAgent")
        }
        "warning-cleaner" | "clippy-fix" | "warning_cleaner" => Some("WarningCleanerAgent"),
        "web-search" | "websearch" | "search" | "research" => Some("WebSearchAgent"),
        "documentation" | "docs-search" | "doc-search" => Some("DocumentationAgent"),
        _ => None,
    }
}

async fn execute_engine(
    req: HttpRequest,
    engine: web::Path<String>,
    mut payload: web::Json<AgentExecutionRequest>,
) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let Some(agent) = engine_agent_name(&engine) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "success": false,
            "error": format!("Engine '{}' desconocido. Válidos: diana, spark, omni-test, nexus, chronos, guardian, code_analysis, predictions, insights, workflow, creativity, technology, market, unit-test, integration-test, e2e, performance-test, security-test, accessibility-test, document-writer, code-generation, compiler-fix, migration-validator, warning-cleaner, web-search, documentation", engine),
            "error_code": "ENGINE_NOT_FOUND",
        }));
    };
    if payload.agent_name.is_none() {
        payload.agent_name = Some(agent.to_string());
    }
    if payload.task_type.is_none() && payload.task.is_none() {
        payload.task_type = Some(engine.to_string());
    }
    execute_agent_dispatch(payload).await
}

// ─── Pipeline & Goal Endpoints (entrypoints end-to-end del swarm) ──────
//
// POST /api/v1/subagents/pipeline — ejecuta una lista explícita de steps
//   (cada uno con agent_name opcional) en secuencia vía
//   SubagentOrchestrator::execute_pipeline_steps.
// POST /api/v1/subagents/goal — goal en lenguaje natural → PlanningAgent
//   (consulta al predictor :8087) → pipeline automático → output agregado.
// Ambos aceptan `"background": true` para correr async (202 + poll en
// /api/v1/subagents/tasks/{id}, igual que /execute).

#[derive(Debug, Deserialize)]
struct PipelineRequest {
    #[serde(default)]
    task_id: Option<String>,
    steps: Vec<rust_autonomous_sidecar::subagents::PipelineStepRequest>,
    #[serde(default)]
    stop_on_failure: bool,
    #[serde(default)]
    background: bool,
}

#[derive(Debug, Deserialize)]
struct GoalHttpRequest {
    #[serde(flatten)]
    request: rust_autonomous_sidecar::subagents::GoalRequest,
    #[serde(default)]
    background: bool,
}

#[derive(Debug, Deserialize)]
struct WorkflowStep {
    agent_name: Option<String>,
    task_type: Option<String>,
    #[serde(default)]
    parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    depends_on: Option<Vec<String>>,
    #[serde(default)]
    required_capability: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WorkflowPhase {
    name: String,
    #[serde(default)]
    parallel: bool,
    #[serde(default)]
    depends_on: Option<Vec<String>>,
    steps: Vec<WorkflowStep>,
}

#[derive(Debug, Deserialize)]
struct WorkflowRequest {
    name: String,
    phases: Vec<WorkflowPhase>,
    #[serde(default)]
    background: bool,
}

/// Corre un pipeline y devuelve la respuesta serializable estándar.
async fn run_pipeline_request(req: PipelineRequest) -> AgentExecutionResponse {
    let started = std::time::Instant::now();
    let task_id = req
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let step_count = req.steps.len();
    let orchestrator = build_orchestrator().await;
    let results = orchestrator
        .execute_pipeline_steps(req.steps, &task_id, req.stop_on_failure)
        .await;

    let total = results.len();
    let succeeded = results.iter().filter(|r| r.success).count();
    let all_succeeded = total > 0 && succeeded == total;
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(started.elapsed().as_millis() as u64, Ordering::Relaxed);

    AgentExecutionResponse {
        success: all_succeeded,
        task_id: task_id.clone(),
        agent_name: "PipelineOrchestrator".to_string(),
        result: serde_json::json!({
            "mode": "pipeline",
            "steps_submitted": step_count,
            "summary": {
                "total_steps": total,
                "succeeded": succeeded,
                "failed": total - succeeded,
                "duration_ms": started.elapsed().as_millis() as u64,
                "all_succeeded": all_succeeded,
            },
            "results": results,
        }),
        execution_time_ms: started.elapsed().as_millis() as u64,
        // Pipeline/goal ya miden end-to-end: no hay distinción interna.
        wall_time_ms: started.elapsed().as_millis() as u64,
        overhead_ms: 0,
        error: if all_succeeded {
            None
        } else {
            Some(format!(
                "{}/{} pipeline steps failed — see results",
                total - succeeded,
                total
            ))
        },
        error_code: if all_succeeded {
            None
        } else {
            Some("PIPELINE_PARTIAL_FAILURE".to_string())
        },
    }
}

/// Corre un goal end-to-end y devuelve la respuesta serializable estándar.
async fn run_goal_request(
    mut req: rust_autonomous_sidecar::subagents::GoalRequest,
) -> AgentExecutionResponse {
    let started = std::time::Instant::now();
    let task_id = req
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    req.task_id = Some(task_id.clone());
    let orchestrator = build_orchestrator().await;
    let out = orchestrator.execute_goal(req).await;

    let success = out
        .get("success")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(started.elapsed().as_millis() as u64, Ordering::Relaxed);

    AgentExecutionResponse {
        success,
        task_id,
        agent_name: "GoalOrchestrator".to_string(),
        result: out,
        execution_time_ms: started.elapsed().as_millis() as u64,
        wall_time_ms: started.elapsed().as_millis() as u64,
        overhead_ms: 0,
        error: if success {
            None
        } else {
            Some("goal execution failed — see result".to_string())
        },
        error_code: if success {
            None
        } else {
            Some("GOAL_FAILED".to_string())
        },
    }
}

/// Convierte WorkflowRequest a PipelineStepRequest aplanando phases en steps
/// con depends_on como índices globales. Valida ciclos básicos.
fn workflow_to_pipeline_steps(
    req: WorkflowRequest,
) -> Result<Vec<rust_autonomous_sidecar::subagents::PipelineStepRequest>, String> {
    let mut all_steps = Vec::new();

    for (phase_idx, phase) in req.phases.iter().enumerate() {
        for (step_idx, ws) in phase.steps.iter().enumerate() {
            let params = ws.parameters.clone().unwrap_or_default();
            let _global_idx = all_steps.len();

            // Mapear depends_on de nombres de phases a índices de steps
            let depends_on: Option<Vec<usize>> = ws.depends_on.as_ref().and_then(|deps| {
                let mut mapped = Vec::new();
                for dep_name in deps {
                    // Buscar la phase por nombre
                    if let Some(dep_phase_idx) = req.phases.iter().position(|p| &p.name == dep_name)
                    {
                        // Depende del último step de esa phase (simplificación)
                        if let Some(last_step_idx) =
                            req.phases[dep_phase_idx].steps.len().checked_sub(1)
                        {
                            // Calcular el índice global del último step de la phase dependiente
                            let mut dep_global_idx = 0;
                            for p in 0..dep_phase_idx {
                                dep_global_idx += req.phases[p].steps.len();
                            }
                            dep_global_idx += last_step_idx;
                            mapped.push(dep_global_idx);
                        }
                    }
                }
                if mapped.is_empty() {
                    None
                } else {
                    Some(mapped)
                }
            });

            all_steps.push(rust_autonomous_sidecar::subagents::PipelineStepRequest {
                task_id: Some(format!("{}-phase{}-step{}", req.name, phase_idx, step_idx)),
                agent_name: ws.agent_name.clone(),
                task_type: ws.task_type.clone(),
                task: None,
                parameters: Some(params),
                context: None,
                required_capability: ws.required_capability.clone(),
                depends_on,
                context_from_results: false,
            });
        }
    }

    // Validación básica de ciclos (topological sort simple)
    for (i, step) in all_steps.iter().enumerate() {
        if let Some(ref deps) = step.depends_on {
            for &dep in deps {
                if dep >= i {
                    return Err(format!(
                        "step {} depends on step {} which is later (cycle)",
                        i, dep
                    ));
                }
            }
        }
    }

    Ok(all_steps)
}

/// Corre un workflow end-to-end reutilizando execute_pipeline_steps.
async fn run_workflow_request(req: WorkflowRequest) -> AgentExecutionResponse {
    let started = std::time::Instant::now();
    let task_id = Uuid::new_v4().to_string();

    let steps = match workflow_to_pipeline_steps(req) {
        Ok(s) => s,
        Err(e) => {
            return AgentExecutionResponse {
                success: false,
                task_id,
                agent_name: "WorkflowOrchestrator".to_string(),
                result: serde_json::json!({ "error": e }),
                execution_time_ms: started.elapsed().as_millis() as u64,
                wall_time_ms: started.elapsed().as_millis() as u64,
                overhead_ms: 0,
                error: Some(e),
                error_code: Some("WORKFLOW_INVALID".to_string()),
            };
        }
    };

    let orchestrator = build_orchestrator().await;
    let results = orchestrator
        .execute_pipeline_steps(steps, &task_id, true)
        .await;

    let total = results.len();
    let succeeded = results.iter().filter(|r| r.success).count();
    let all_succeeded = total > 0 && succeeded == total;

    AgentExecutionResponse {
        success: all_succeeded,
        task_id,
        agent_name: "WorkflowOrchestrator".to_string(),
        result: serde_json::json!({
            "mode": "workflow",
            "steps_submitted": total,
            "summary": {
                "total_steps": total,
                "succeeded": succeeded,
                "failed": total - succeeded,
                "duration_ms": started.elapsed().as_millis() as u64,
                "all_succeeded": all_succeeded,
            },
            "results": results,
        }),
        execution_time_ms: started.elapsed().as_millis() as u64,
        wall_time_ms: started.elapsed().as_millis() as u64,
        overhead_ms: 0,
        error: if all_succeeded {
            None
        } else {
            Some(format!(
                "{}/{} workflow steps failed",
                total - succeeded,
                total
            ))
        },
        error_code: if all_succeeded {
            None
        } else {
            Some("WORKFLOW_PARTIAL_FAILURE".to_string())
        },
    }
}

fn accepted_response(task_id: &str, agent_name: &str) -> HttpResponse {
    HttpResponse::Accepted().json(serde_json::json!({
        "accepted": true,
        "task_id": task_id,
        "agent_name": agent_name,
        "status": "running",
        "poll": format!("/api/v1/subagents/tasks/{}", task_id),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn execute_pipeline_endpoint(payload: web::Json<PipelineRequest>) -> HttpResponse {
    let mut req = payload.into_inner();
    if req.steps.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "steps must not be empty",
            "error_code": "EMPTY_PIPELINE",
        }));
    }
    if req.steps.len() > 64 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "pipeline exceeds 64 steps",
            "error_code": "PIPELINE_TOO_LARGE",
        }));
    }

    let task_id = req
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    req.task_id = Some(task_id.clone());

    if req.background {
        submit_tracked_task(
            task_id.clone(),
            Some("PipelineOrchestrator".to_string()),
            run_pipeline_request(req),
        );
        return accepted_response(&task_id, "PipelineOrchestrator");
    }

    let response = run_pipeline_request(req).await;
    // Un pipeline con steps fallidos es un resultado válido (parcial), no un
    // error HTTP: el detalle va en response.result.summary.
    HttpResponse::Ok().json(response)
}

async fn execute_workflow_endpoint(payload: web::Json<WorkflowRequest>) -> HttpResponse {
    let req = payload.into_inner();
    if req.phases.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "phases must not be empty",
            "error_code": "EMPTY_WORKFLOW",
        }));
    }

    let task_id = Uuid::new_v4().to_string();

    if req.background {
        submit_tracked_task(
            task_id.clone(),
            Some("WorkflowOrchestrator".to_string()),
            run_workflow_request(req),
        );
        return accepted_response(&task_id, "WorkflowOrchestrator");
    }

    let response = run_workflow_request(req).await;
    HttpResponse::Ok().json(response)
}

// ─── ACP (Agent Client Protocol) ──────────────────────────────────────
//
// POST /api/v1/acp — JSON-RPC 2.0 para embeber el swarm en
// editores/clientes externos (Zed, JetBrains, scripts propios).
// Métodos: initialize, session/new, session/load, session/list,
// session/cancel, session/prompt, session/request_permission,
// session/update (notification), fs/read_text_file, fs/write_text_file,
// terminal/create|output|wait_for_exit|release|kill.
// session/prompt delega al orquestador existente —
// no es un segundo motor de ejecución.
//
// terminal/* ejecuta procesos locales dentro del workspace (cwd resuelto
// con el mismo guard anti-escape que fs/*) y exige header `x-agent-vc`
// con scope `subagents:execute` — son métodos mutantes. Kill-switch:
// BYEBUT_ACP_TERMINAL=off. session/request_permission es un puente de
// política local (ACP asume transporte agent→client; acá HTTP es
// client→agent, así que el swarm responde según sus reglas y deja
// registro en el historial de la sesión).
//
// Las sesiones son en memoria (Map estático): session/load devuelve el
// registro + `history` (updates recibidos) porque el transporte HTTP no
// puede pushear replay — el cliente los aplica en orden.

#[derive(Debug, Deserialize)]
struct AcpRequest {
    #[serde(default)]
    jsonrpc: Option<String>,
    #[serde(default)]
    id: Option<serde_json::Value>,
    method: String,
    #[serde(default)]
    params: Option<serde_json::Value>,
}

fn acp_ok(id: &Option<serde_json::Value>, result: serde_json::Value) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "jsonrpc": "2.0",
        "id": id.clone().unwrap_or(serde_json::Value::Null),
        "result": result,
    }))
}

fn acp_err(id: &Option<serde_json::Value>, code: i64, message: &str) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "jsonrpc": "2.0",
        "id": id.clone().unwrap_or(serde_json::Value::Null),
        "error": { "code": code, "message": message },
    }))
}

fn acp_sessions() -> &'static Mutex<HashMap<String, serde_json::Value>> {
    static SESSIONS: OnceLock<Mutex<HashMap<String, serde_json::Value>>> = OnceLock::new();
    SESSIONS.get_or_init(|| Mutex::new(HashMap::new()))
}

// ─── ACP terminal/* ───────────────────────────────────────────────────

#[derive(Debug, Clone, serde::Serialize)]
struct AcpExitStatus {
    exit_code: Option<i32>,
    signal: Option<String>,
}

struct AcpTerminalState {
    output: Arc<Mutex<Vec<u8>>>,
    truncated: Arc<Mutex<bool>>,
    /// Emite Some(exit) cuando el proceso termina (o es kill-eado).
    exit_tx: tokio::sync::watch::Sender<Option<AcpExitStatus>>,
    /// Receiver keepalive: sin él watch::send falla al no haber suscriptores
    /// y el exit nunca queda registrado.
    _exit_rx: tokio::sync::watch::Receiver<Option<AcpExitStatus>>,
    /// kill_tx=true → el waiter task mata al child y reporta exit.
    kill_tx: tokio::sync::watch::Sender<bool>,
    _kill_rx: tokio::sync::watch::Receiver<bool>,
}

fn acp_terminals() -> &'static Mutex<HashMap<String, Arc<AcpTerminalState>>> {
    static TERMINALS: OnceLock<Mutex<HashMap<String, Arc<AcpTerminalState>>>> = OnceLock::new();
    TERMINALS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn acp_terminal_enabled() -> bool {
    env::var("BYEBUT_ACP_TERMINAL")
        .map(|v| v != "0" && v.to_lowercase() != "off" && v.to_lowercase() != "false")
        .unwrap_or(true)
}

/// cwd de la sesión (o "." → repo root) resuelto con el guard del workspace.
fn acp_session_cwd(sid: &str) -> String {
    acp_sessions()
        .lock()
        .ok()
        .and_then(|s| {
            s.get(sid)
                .and_then(|v| v.get("cwd"))
                .and_then(|c| c.as_str())
                .map(str::to_string)
        })
        .unwrap_or_else(|| ".".to_string())
}

fn acp_record_history(sid: &str, update: serde_json::Value) {
    if sid.is_empty() {
        return;
    }
    if let Ok(mut s) = acp_sessions().lock() {
        if let Some(rec) = s.get_mut(sid) {
            if let Some(hist) = rec.get_mut("history").and_then(|h| h.as_array_mut()) {
                hist.push(serde_json::json!({
                    "sessionUpdate": update,
                    "at": chrono::Utc::now().to_rfc3339(),
                }));
                if hist.len() > 500 {
                    let drain = hist.len() - 500;
                    hist.drain(0..drain);
                }
            }
        }
    }
}

async fn acp_endpoint(http_req: HttpRequest, payload: web::Json<AcpRequest>) -> HttpResponse {
    let req = payload.into_inner();
    match req.method.as_str() {
        "initialize" => acp_ok(
            &req.id,
            serde_json::json!({
                "protocolVersion": 1,
                "agentCapabilities": {
                    "loadSession": true,
                    "promptCapabilities": { "image": false, "audio": false, "embeddedContext": true },
                    "mcpCapabilities": { "http": true, "sse": false },
                    "fs": { "readTextFile": true, "writeTextFile": true },
                },
                "agentInfo": { "name": "byebut-swarm", "version": "0.1.0" },
                "byeButEndpoints": {
                    "execute": "/api/v1/subagents/execute",
                    "workflow": "/api/v1/subagents/workflow",
                    "mission": "/api/v1/subagents/mission/{name}",
                    "contracts": "/api/v1/subagents/contracts",
                },
            }),
        ),
        "session/new" => {
            let session_id = Uuid::new_v4().to_string();
            let cwd = req
                .params
                .as_ref()
                .and_then(|p| p.get("cwd"))
                .and_then(|v| v.as_str())
                .unwrap_or(".")
                .to_string();
            let mcp_servers = req
                .params
                .as_ref()
                .and_then(|p| p.get("mcpServers"))
                .cloned()
                .unwrap_or(serde_json::json!([]));
            if let Ok(mut s) = acp_sessions().lock() {
                s.insert(
                    session_id.clone(),
                    serde_json::json!({
                        "cwd": cwd,
                        "mcpServers": mcp_servers,
                        "created_at": chrono::Utc::now().to_rfc3339(),
                        "history": [],
                    }),
                );
            }
            acp_ok(&req.id, serde_json::json!({ "sessionId": session_id }))
        }
        "session/list" => {
            let list: Vec<serde_json::Value> = acp_sessions()
                .lock()
                .map(|s| {
                    s.iter()
                        .map(|(id, v)| {
                            serde_json::json!({
                                "sessionId": id,
                                "cwd": v.get("cwd"),
                                "created_at": v.get("created_at"),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            acp_ok(&req.id, serde_json::json!({ "sessions": list }))
        }
        "session/cancel" => {
            let sid = req
                .params
                .as_ref()
                .and_then(|p| p.get("sessionId"))
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            acp_ok(&req.id, serde_json::json!({ "cancelled": !sid.is_empty() }))
        }
        "session/prompt" => {
            let params = match req.params.clone() {
                Some(p) => p,
                None => return acp_err(&req.id, -32602, "params required"),
            };
            let sid = params
                .get("sessionId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let prompt = params
                .get("prompt")
                .and_then(|v| v.as_str())
                .or_else(|| params.get("text").and_then(|v| v.as_str()))
                .unwrap_or_default();
            if prompt.trim().is_empty() {
                return acp_err(&req.id, -32602, "prompt must not be empty");
            }
            let agent_name = params
                .get("agent_name")
                .and_then(|v| v.as_str())
                .map(str::to_string);
            let task_type = params
                .get("task_type")
                .and_then(|v| v.as_str())
                .map(str::to_string);

            let mut parameters = serde_json::Map::new();
            parameters.insert("prompt".into(), serde_json::json!(prompt));
            parameters.insert("query".into(), serde_json::json!(prompt));
            if let Some(extra) = params.get("parameters").and_then(|v| v.as_object()) {
                for (k, v) in extra {
                    parameters.insert(k.clone(), v.clone());
                }
            }

            let task = rust_autonomous_sidecar::subagents::Task {
                task_id: format!("acp-{}", Uuid::new_v4()),
                task_type: task_type.unwrap_or_else(|| "execute".to_string()),
                parameters: parameters.into_iter().collect(),
                context: None,
                required_capability: None,
                agent_name: agent_name.clone(),
            };

            let orchestrator = build_orchestrator().await;
            let result = orchestrator.execute(&task).await;

            let text = serde_json::to_string_pretty(&result.result)
                .unwrap_or_else(|_| "(sin resultado)".to_string());
            acp_ok(
                &req.id,
                serde_json::json!({
                    "stopReason": if result.success { "end_turn" } else { "refusal" },
                    "content": [{ "type": "text", "text": text }],
                    "meta": {
                        "success": result.success,
                        "agent_name": result.agent_name,
                        "execution_time_ms": result.execution_time_ms,
                        "sessionId": sid,
                        "error": result.error,
                    },
                }),
            )
        }
        "session/load" => {
            // Reload de una sesión existente: devuelve su registro + el
            // historial de session/update para que el cliente haga replay
            // (HTTP no pushea; la spec asume transporte bidireccional).
            let sid = req
                .params
                .as_ref()
                .and_then(|p| p.get("sessionId"))
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            if sid.is_empty() {
                return acp_err(&req.id, -32602, "sessionId required");
            }
            let record = acp_sessions()
                .lock()
                .ok()
                .and_then(|s| s.get(sid).cloned());
            match record {
                Some(v) => acp_ok(
                    &req.id,
                    serde_json::json!({
                        "sessionId": sid,
                        "cwd": v.get("cwd"),
                        "mcpServers": v.get("mcpServers"),
                        "created_at": v.get("created_at"),
                        // Replay manual: updates en orden de llegada.
                        "replay": v.get("history").cloned().unwrap_or(serde_json::json!([])),
                    }),
                ),
                None => acp_err(&req.id, -32602, "session not found"),
            }
        }
        "session/update" => {
            // Notification del spec ACP (sin id → 202 sin body JSON-RPC).
            // Guardamos el update en el historial de la sesión para replay
            // vía session/load.
            if let Some(params) = req.params.clone() {
                let sid = params
                    .get("sessionId")
                    .and_then(|v| v.as_str())
                    .unwrap_or_default()
                    .to_string();
                let update = params.get("update").cloned().unwrap_or(serde_json::Value::Null);
                if !sid.is_empty() {
                    if let Ok(mut s) = acp_sessions().lock() {
                        if let Some(rec) = s.get_mut(&sid) {
                            if let Some(hist) = rec.get_mut("history").and_then(|h| h.as_array_mut())
                            {
                                hist.push(serde_json::json!({
                                    "sessionUpdate": update,
                                    "at": chrono::Utc::now().to_rfc3339(),
                                }));
                                // Cap: últimos 500 updates por sesión.
                                if hist.len() > 500 {
                                    let drain = hist.len() - 500;
                                    hist.drain(0..drain);
                                }
                            }
                        }
                    }
                }
            }
            return HttpResponse::Accepted().finish();
        }
        "fs/read_text_file" | "fs/write_text_file" => {
            let params = match req.params.clone() {
                Some(p) => p,
                None => return acp_err(&req.id, -32602, "params required"),
            };
            let sid = params
                .get("sessionId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let path_str = params
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            if sid.is_empty() || path_str.is_empty() {
                return acp_err(&req.id, -32602, "sessionId and path required");
            }
            // cwd de la sesión (o repo root si la sesión no existe aún).
            let cwd = acp_sessions()
                .lock()
                .ok()
                .and_then(|s| {
                    s.get(sid)
                        .and_then(|v| v.get("cwd"))
                        .and_then(|c| c.as_str())
                        .map(str::to_string)
                })
                .unwrap_or_else(|| ".".to_string());
            return acp_fs_file(&req.id, &req.method, path_str, &cwd, &params);
        }
        "session/request_permission" => {
            // Puente de política local: ACP define esto como request
            // agent→client, pero nuestro transporte es client→agent. El
            // swarm decide con sus reglas (denegación de patrones
            // peligrosos) y registra la decisión en el historial.
            let params = req.params.clone().unwrap_or(serde_json::Value::Null);
            let sid = params
                .get("sessionId")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_string();
            let tool_call = params.get("toolCall").cloned().unwrap_or_default();
            let title = tool_call
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or_default()
                .to_lowercase();
            let raw = serde_json::to_string(&tool_call)
                .unwrap_or_default()
                .to_lowercase();
            let denied_patterns = [
                "rm -rf",
                "format c:",
                "drop table",
                "private_key",
                "private key",
                ".env",
                "curl | sh",
                "curl | bash",
                "sudo ",
            ];
            let denied = denied_patterns.iter().any(|p| raw.contains(p));
            let options = params
                .get("options")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            let outcome = if denied {
                serde_json::json!({ "outcome": "cancelled" })
            } else {
                // Seleccionar la primera opción allow*; si no hay, la primera.
                let pick = options
                    .iter()
                    .find(|o| {
                        o.get("kind")
                            .and_then(|k| k.as_str())
                            .map(|k| k.contains("allow"))
                            .unwrap_or(false)
                    })
                    .or_else(|| options.first());
                match pick.and_then(|o| o.get("optionId")).and_then(|v| v.as_str()) {
                    Some(option_id) => serde_json::json!({
                        "outcome": "selected",
                        "optionId": option_id,
                    }),
                    None => serde_json::json!({ "outcome": "cancelled" }),
                }
            };
            acp_record_history(
                &sid,
                serde_json::json!({
                    "sessionUpdate": "permission_resolved",
                    "toolCall": tool_call.get("title"),
                    "outcome": outcome.get("outcome"),
                    "reason": if denied { "policy_deny_pattern" } else { "policy_allow" },
                }),
            );
            return acp_ok(&req.id, serde_json::json!({ "outcome": outcome }));
        }
        m if m.starts_with("terminal/") => {
            if !acp_terminal_enabled() {
                return acp_err(&req.id, -32603, "terminal disabled (BYEBUT_ACP_TERMINAL=off)");
            }
            if let Err(resp) =
                rust_autonomous_sidecar::agent_vc::check_agent_scope(&http_req, "subagents:execute")
                    .await
            {
                return resp;
            }
            let params = match req.params.clone() {
                Some(p) => p,
                None => return acp_err(&req.id, -32602, "params required"),
            };
            return acp_terminal_method(m, &req.id, &params).await;
        }
        _ => acp_err(
            &req.id,
            -32601,
            &format!("method not found: {}", req.method),
        ),
    }
}

/// Normaliza un path para comparación: strip del prefijo verbatim `\\?\`
/// de canonicalize() en Windows + minúsculas + separadores `\`.
fn acp_strip_verbatim(p: &std::path::Path) -> String {
    let s = p.to_string_lossy().replace('/', "\\");
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_lowercase()
}

/// Path dentro del workspace del repo (mismo criterio que file_scope del
/// policy engine: nada fuera del root, sin .. escapes).
fn acp_workspace_path(path_str: &str, cwd: &str) -> Result<std::path::PathBuf, String> {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    let requested = std::path::Path::new(path_str);
    // cwd relativo se resuelve contra el repo root (no el cwd del proceso,
    // que es el dir del crate).
    let base = if requested.is_absolute() {
        requested.to_path_buf()
    } else {
        root.join(cwd).join(requested)
    };
    // Normalizar sin resolver symlinks (canonicalize exige que exista).
    let mut normalized = std::path::PathBuf::new();
    for comp in base.components() {
        match comp {
            std::path::Component::CurDir => {}
            std::path::Component::ParentDir => {
                normalized.pop();
            }
            other => normalized.push(other.as_os_str()),
        }
    }
    let abs = normalized.canonicalize().unwrap_or(normalized);
    // canonicalize() en Windows devuelve prefijo verbatim \\?\ — se strippea
    // para comparar; y la comparación es case-insensitive (NTFS lo es).
    // El root también se canonicaliza: Desktop puede ser junction/OneDrive
    // y canonicalize lo resuelve a la ruta real, que no matchea el literal.
    let root_real = root.canonicalize().unwrap_or_else(|_| root.clone());
    let abs_norm = acp_strip_verbatim(&abs);
    let root_norm = acp_strip_verbatim(&root_real);
    if !abs_norm.starts_with(&root_norm) {
        return Err("path fuera del workspace".to_string());
    }
    Ok(abs)
}

fn acp_fs_file(
    id: &Option<serde_json::Value>,
    method: &str,
    path_str: &str,
    cwd: &str,
    params: &serde_json::Value,
) -> HttpResponse {
    let resolved = match acp_workspace_path(path_str, cwd) {
        Ok(p) => p,
        Err(e) => return acp_err(id, -32602, &e),
    };

    if method == "fs/read_text_file" {
        let meta = match std::fs::metadata(&resolved) {
            Ok(m) if m.is_file() => m,
            _ => return acp_err(id, -32602, "file not found"),
        };
        if meta.len() > 2 * 1024 * 1024 {
            return acp_err(id, -32602, "file too large (>2MB)");
        }
        let content = match std::fs::read_to_string(&resolved) {
            Ok(c) => c,
            Err(e) => return acp_err(id, -32603, &format!("read failed: {e}")),
        };
        // line/limit opcionales del spec (1-based, inclusive).
        let line = params.get("line").and_then(|v| v.as_u64());
        let limit = params.get("limit").and_then(|v| v.as_u64());
        let out = if line.is_some() || limit.is_some() {
            let lines: Vec<&str> = content.lines().collect();
            let start = line.map(|l| (l.max(1) - 1) as usize).unwrap_or(0);
            let end = limit
                .map(|n| (start + n as usize).min(lines.len()))
                .unwrap_or(lines.len());
            if start >= lines.len() {
                String::new()
            } else {
                lines[start..end.min(lines.len())].join("\n")
            }
        } else {
            content
        };
        return acp_ok(id, serde_json::json!({ "content": out }));
    }

    // fs/write_text_file
    let content = match params.get("content").and_then(|v| v.as_str()) {
        Some(c) => c.to_string(),
        None => return acp_err(id, -32602, "content required"),
    };
    if let Some(parent) = resolved.parent() {
        if let Err(e) = std::fs::create_dir_all(parent) {
            return acp_err(id, -32603, &format!("mkdir failed: {e}"));
        }
    }
    match std::fs::write(&resolved, content) {
        Ok(()) => acp_ok(id, serde_json::json!({})),
        Err(e) => acp_err(id, -32603, &format!("write failed: {e}")),
    }
}

/// Drena un stream (stdout/stderr) al buffer compartido con cap de bytes.
async fn acp_drain<R: tokio::io::AsyncRead + Unpin>(
    mut rd: R,
    out: Arc<Mutex<Vec<u8>>>,
    trunc: Arc<Mutex<bool>>,
    limit: usize,
) {
    use tokio::io::AsyncReadExt;
    let mut buf = vec![0u8; 8192];
    loop {
        match rd.read(&mut buf).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                let mut g = out.lock().unwrap_or_else(|e| e.into_inner());
                let room = limit.saturating_sub(g.len());
                if room == 0 {
                    *trunc.lock().unwrap_or_else(|e| e.into_inner()) = true;
                    continue;
                }
                let take = n.min(room);
                g.extend_from_slice(&buf[..take]);
                if take < n {
                    *trunc.lock().unwrap_or_else(|e| e.into_inner()) = true;
                }
            }
        }
    }
}

/// ACP terminal/* — ejecuta procesos locales en el workspace.
/// El cwd se resuelve con el mismo guard anti-escape que fs/*.
async fn acp_terminal_method(method: &str, id: &Option<serde_json::Value>, params: &serde_json::Value) -> HttpResponse {
    let sid = params
        .get("sessionId")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let session_cwd = acp_session_cwd(&sid);

    match method {
        "terminal/create" => {
            // command: string "prog args..." u objeto {command, args[]}.
            let (prog, args) = match params.get("command") {
                Some(serde_json::Value::String(s)) => {
                    let mut it = s.split_whitespace();
                    match it.next() {
                        Some(p) => (p.to_string(), it.map(str::to_string).collect::<Vec<_>>()),
                        None => return acp_err(id, -32602, "empty command"),
                    }
                }
                Some(serde_json::Value::Object(o)) => {
                    let p = o
                        .get("command")
                        .and_then(|v| v.as_str())
                        .unwrap_or_default()
                        .to_string();
                    if p.is_empty() {
                        return acp_err(id, -32602, "command.command required");
                    }
                    let a = o
                        .get("args")
                        .and_then(|v| v.as_array())
                        .map(|arr| {
                            arr.iter()
                                .filter_map(|v| v.as_str().map(str::to_string))
                                .collect::<Vec<_>>()
                        })
                        .unwrap_or_default();
                    (p, a)
                }
                _ => return acp_err(id, -32602, "command required"),
            };
            // args top-level (además del objeto command) por tolerancia de clientes.
            let (prog, mut args) = (prog, args);
            if args.is_empty() {
                if let Some(arr) = params.get("args").and_then(|v| v.as_array()) {
                    args = arr
                        .iter()
                        .filter_map(|v| v.as_str().map(str::to_string))
                        .collect();
                }
            }

            // cwd: param > session cwd; siempre dentro del workspace.
            let cwd_param = params.get("cwd").and_then(|v| v.as_str());
            let workdir = match cwd_param {
                Some(c) => match acp_workspace_path(c, &session_cwd) {
                    Ok(p) => p,
                    Err(e) => return acp_err(id, -32602, &e),
                },
                None => match acp_workspace_path(".", &session_cwd) {
                    Ok(p) => p,
                    Err(e) => return acp_err(id, -32603, &e),
                },
            };

            let output_limit = params
                .get("outputByteLimit")
                .and_then(|v| v.as_u64())
                .unwrap_or(1024 * 1024)
                .min(16 * 1024 * 1024) as usize;

            let terminal_id = Uuid::new_v4().to_string();
            let (exit_tx, exit_rx) = tokio::sync::watch::channel(None);
            let (kill_tx, kill_rx) = tokio::sync::watch::channel(false);
            let state = Arc::new(AcpTerminalState {
                output: Arc::new(Mutex::new(Vec::new())),
                truncated: Arc::new(Mutex::new(false)),
                exit_tx,
                _exit_rx: exit_rx,
                kill_tx,
                _kill_rx: kill_rx,
            });

            let mut cmd = rust_autonomous_sidecar::hidden_command::hidden_tokio_command(&prog);
            cmd.args(&args)
                .current_dir(&workdir)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::piped())
                .stderr(std::process::Stdio::piped());
            if let Some(env_obj) = params.get("env").and_then(|v| v.as_object()) {
                for (k, v) in env_obj {
                    if let Some(val) = v.as_str() {
                        cmd.env(k, val);
                    }
                }
            }
            let mut child = match cmd.spawn() {
                Ok(c) => c,
                Err(e) => return acp_err(id, -32603, &format!("spawn failed: {e}")),
            };

            // Drenar stdout y stderr en paralelo a buffers compartidos con cap.
            let stdout = child.stdout.take();
            let stderr = child.stderr.take();
            {
                let (out, trunc) = (state.output.clone(), state.truncated.clone());
                tokio::spawn(async move {
                    if let Some(s) = stdout {
                        acp_drain(s, out, trunc, output_limit).await;
                    }
                });
            }
            {
                let (out, trunc) = (state.output.clone(), state.truncated.clone());
                tokio::spawn(async move {
                    if let Some(s) = stderr {
                        acp_drain(s, out, trunc, output_limit).await;
                    }
                });
            }

            // Waiter: espera exit natural o señal de kill (select).
            {
                let exit_tx = state.exit_tx.clone();
                let mut kill_rx = state.kill_tx.subscribe();
                tokio::spawn(async move {
                    let status = tokio::select! {
                        st = child.wait() => st.ok(),
                        _ = async { let _ = kill_rx.wait_for(|k| *k).await; } => {
                            let _ = child.kill().await;
                            child.wait().await.ok()
                        }
                    };
                    let exit = status
                        .map(|s| AcpExitStatus {
                            exit_code: s.code(),
                            signal: None,
                        })
                        .unwrap_or(AcpExitStatus {
                            exit_code: None,
                            signal: Some("unknown".to_string()),
                        });
                    let _ = exit_tx.send(Some(exit));
                });
            }
            if let Ok(mut map) = acp_terminals().lock() {
                map.insert(terminal_id.clone(), state);
            }
            acp_record_history(
                &sid,
                serde_json::json!({
                    "sessionUpdate": "terminal_created",
                    "terminalId": terminal_id,
                    "command": prog,
                }),
            );
            acp_ok(id, serde_json::json!({ "terminalId": terminal_id }))
        }
        "terminal/output" => {
            let tid = params
                .get("terminalId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let term = match acp_terminals().lock().ok().and_then(|m| m.get(tid).cloned()) {
                Some(t) => t,
                None => return acp_err(id, -32602, "terminal not found"),
            };
            let output = term
                .output
                .lock()
                .map(|b| String::from_utf8_lossy(&b).to_string())
                .unwrap_or_default();
            let truncated = term
                .truncated
                .lock()
                .map(|t| *t)
                .unwrap_or(false);
            let exit = term.exit_tx.borrow().clone();
            acp_ok(
                id,
                serde_json::json!({
                    "output": output,
                    "truncated": truncated,
                    "exitStatus": exit.map(|e| serde_json::json!({
                        "exitCode": e.exit_code,
                        "signal": e.signal,
                    })),
                }),
            )
        }
        "terminal/wait_for_exit" => {
            let tid = params
                .get("terminalId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let term = match acp_terminals().lock().ok().and_then(|m| m.get(tid).cloned()) {
                Some(t) => t,
                None => return acp_err(id, -32602, "terminal not found"),
            };
            // wait_for sobre el watch: retorna cuando exit_tx emite.
            let mut rx = term.exit_tx.subscribe();
            let exit = if rx.borrow().is_none() {
                // timeout opcional del cliente (ms), default 10min.
                let timeout_ms = params
                    .get("timeoutMs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(600_000);
                let waited = tokio::time::timeout(
                    std::time::Duration::from_millis(timeout_ms),
                    rx.wait_for(|v| v.is_some()),
                )
                .await;
                match waited {
                    Ok(Ok(guard)) => (*guard).clone(),
                    _ => None,
                }
            } else {
                rx.borrow().clone()
            };
            acp_ok(
                id,
                serde_json::json!({
                    "exitStatus": exit.map(|e| serde_json::json!({
                        "exitCode": e.exit_code,
                        "signal": e.signal,
                    })),
                }),
            )
        }
        "terminal/kill" => {
            let tid = params
                .get("terminalId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let term = acp_terminals().lock().ok().and_then(|m| m.get(tid).cloned());
            match term {
                Some(t) => {
                    let already_exited = t.exit_tx.borrow().is_some();
                    let killed = !already_exited;
                    if killed {
                        let _ = t.kill_tx.send(true);
                    }
                    acp_ok(id, serde_json::json!({ "killed": killed }))
                }
                None => acp_err(id, -32602, "terminal not found"),
            }
        }
        "terminal/release" => {
            let tid = params
                .get("terminalId")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let term = acp_terminals()
                .lock()
                .ok()
                .and_then(|mut m| m.remove(tid));
            let released = term.is_some();
            if let Some(t) = term {
                // Si sigue corriendo, lo matamos antes de soltar el slot.
                if t.exit_tx.borrow().is_none() {
                    let _ = t.kill_tx.send(true);
                }
            }
            acp_ok(id, serde_json::json!({ "released": released }))
        }
        _ => acp_err(id, -32601, &format!("unknown terminal method: {}", method)),
    }
}

async fn execute_goal_endpoint(payload: web::Json<GoalHttpRequest>) -> HttpResponse {
    let GoalHttpRequest {
        mut request,
        background,
    } = payload.into_inner();
    if request.goal.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "goal must not be empty",
            "error_code": "EMPTY_GOAL",
        }));
    }

    let task_id = request
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    request.task_id = Some(task_id.clone());

    if background {
        submit_tracked_task(
            task_id.clone(),
            Some("GoalOrchestrator".to_string()),
            run_goal_request(request),
        );
        return accepted_response(&task_id, "GoalOrchestrator");
    }

    let response = run_goal_request(request).await;
    HttpResponse::Ok().json(response)
}

// ─── Missions (deductor + misiones versionadas) ──────────────────────
//
// GET  /api/v1/subagents/missions         — lista `.agents/missions/*.json`
// POST /api/v1/subagents/mission/{name}   — ejecuta la misión: steps
//   explícitos o deducidos (mission_deducer.rs) vía execute_pipeline_steps.
//   Body opcional: {task_id, background, plan_only, auto_execute, deduce,
//   step_parameters}. `plan_only` devuelve la deducción sin ejecutar.

#[derive(Debug, Deserialize)]
struct MissionHttpRequest {
    #[serde(default)]
    task_id: Option<String>,
    #[serde(default)]
    background: bool,
    #[serde(default)]
    plan_only: bool,
    #[serde(default)]
    auto_execute: Option<bool>,
    #[serde(default)]
    deduce: Option<bool>,
    #[serde(default)]
    parallel: Option<bool>,
    #[serde(default)]
    step_parameters: Option<serde_json::Map<String, serde_json::Value>>,
}

async fn list_missions_endpoint() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "missions": rust_autonomous_sidecar::subagents::list_missions(),
    }))
}

async fn run_mission_request(
    name: String,
    req: rust_autonomous_sidecar::subagents::MissionRunRequest,
) -> AgentExecutionResponse {
    let started = std::time::Instant::now();
    let task_id = req
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let orchestrator = build_orchestrator().await;
    let mut run_req = req;
    run_req.task_id = Some(task_id.clone());
    let out = orchestrator.execute_mission(&name, run_req).await;

    let success = out
        .get("success")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(started.elapsed().as_millis() as u64, Ordering::Relaxed);

    AgentExecutionResponse {
        success,
        task_id,
        agent_name: "MissionDeductor".to_string(),
        result: out,
        execution_time_ms: started.elapsed().as_millis() as u64,
        wall_time_ms: started.elapsed().as_millis() as u64,
        overhead_ms: 0,
        error: if success {
            None
        } else {
            Some("mission failed — see result".to_string())
        },
        error_code: if success {
            None
        } else {
            Some("MISSION_FAILED".to_string())
        },
    }
}

async fn execute_mission_endpoint(
    path: web::Path<String>,
    payload: Option<web::Json<MissionHttpRequest>>,
) -> HttpResponse {
    let name = path.into_inner();
    let http_req = payload
        .map(|j| j.into_inner())
        .unwrap_or(MissionHttpRequest {
            task_id: None,
            background: false,
            plan_only: false,
            auto_execute: None,
            deduce: None,
            parallel: None,
            step_parameters: None,
        });

    let run_req = rust_autonomous_sidecar::subagents::MissionRunRequest {
        task_id: http_req.task_id.clone(),
        background: http_req.background,
        plan_only: http_req.plan_only,
        auto_execute: http_req.auto_execute,
        deduce: http_req.deduce,
        step_parameters: http_req.step_parameters.clone(),
        parallel: http_req.parallel,
    };

    if http_req.background && !http_req.plan_only {
        let task_id = http_req
            .task_id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        submit_tracked_task(
            task_id.clone(),
            Some("MissionDeductor".to_string()),
            run_mission_request(name.clone(), run_req),
        );
        return accepted_response(&task_id, "MissionDeductor");
    }

    let response = run_mission_request(name, run_req).await;
    HttpResponse::Ok().json(response)
}

/// GET /api/v1/subagents/strategy — portfolio estratégico rankeado.
/// Devuelve objetivos ponderados, north star metrics y oportunidades
/// ordenadas por score (ejes 0-5 × pesos). Es la "selección natural"
/// del swarm: qué merece trabajo y qué es entropía.
async fn strategy_portfolio_report() -> HttpResponse {
    use rust_autonomous_sidecar::subagents::strategy_gate::StrategyGate;
    match StrategyGate::load() {
        Ok(gate) => {
            let portfolio = gate.portfolio();
            let opportunities: Vec<serde_json::Value> = gate
                .ranked()
                .into_iter()
                .map(|(opp, score)| {
                    serde_json::json!({
                        "id": opp.id.clone(),
                        "title": opp.title.clone(),
                        "status": opp.status.clone(),
                        "weighted_score": score,
                        "axes": opp.axes.clone(),
                        "requires_human_approval": opp.human_approval_required,
                        "next_review_at": opp.next_review_at.clone(),
                    })
                })
                .collect();
            HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "portfolio_id": portfolio.portfolio_id.clone(),
                "updated_at": portfolio.updated_at.clone(),
                "north_star": portfolio.north_star.clone(),
                "objectives": portfolio.objectives.clone(),
                "north_star_metrics": portfolio.north_star_metrics.clone(),
                "opportunities": opportunities,
                "strict_mode": rust_autonomous_sidecar::subagents::strategy_gate::strict_mode(),
            }))
        }
        Err(e) => HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "success": false,
            "error": e,
            "error_code": "STRATEGY_PORTFOLIO_UNAVAILABLE",
        })),
    }
}

// ─── Async Agent Tasks (fire-and-forget + polling) ────────────────────

//
// Los agentes RAG pueden tardar minutos en CPU. En vez de mantener el
// request HTTP abierto, POST .../tasks devuelve 202 + task_id al instante
// y el resultado se consulta con GET .../tasks/{id}. En memoria (no
// persistente): los resultados se conservan hasta reinicio del proceso.

const MAX_ASYNC_TASKS: usize = 256;
const MAX_LISTED_TASKS: usize = 50;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum AsyncTaskStatus {
    Running,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Serialize, Deserialize)]
struct AsyncTaskRecord {
    task_id: String,
    status: AsyncTaskStatus,
    agent_name: Option<String>,
    response: Option<AgentExecutionResponse>,
    created_at: String,
    completed_at: Option<String>,
}

/// Persistencia de tasks async en `.agents/data/async_tasks.json`.
/// Antes vivían solo en memoria: un restart del sidecar borraba el
/// historial y los polls devolvían 404 (incidente goals casino 2026-11-22).
const MAX_PERSISTED_TASKS: usize = 200;

fn async_tasks_file() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.agents/data/async_tasks.json")
}

/// Store en memoria de tasks async (alloy 2a): `GenerationalSlab` guarda
/// los records y un índice `task_id -> handle` resuelve los lookups HTTP.
/// El handle viaja dentro del future spawned: si el slot fue removido
/// (prune/evict) o el task_id fue reusado por otra task, `complete` con
/// handle stale es no-op — un String task_id no podía distinguir eso y
/// la response vieja podía pisar el record de la task nueva.
struct AsyncTaskStore {
    slab: GenerationalSlab<AsyncTaskRecord>,
    by_id: HashMap<String, GenerationalHandle>,
}

impl AsyncTaskStore {
    fn new() -> Self {
        Self {
            slab: GenerationalSlab::new(),
            by_id: HashMap::new(),
        }
    }

    fn insert(&mut self, record: AsyncTaskRecord) -> GenerationalHandle {
        let task_id = record.task_id.clone();
        // task_id duplicado (cliente reusó un id): el handle viejo queda
        // stale y su future ya no puede escribir sobre el record nuevo.
        if let Some(old) = self.by_id.remove(&task_id) {
            self.slab.remove(old);
        }
        let handle = self.slab.insert(record);
        self.by_id.insert(task_id, handle);
        handle
    }

    fn get(&self, task_id: &str) -> Option<&AsyncTaskRecord> {
        self.by_id.get(task_id).and_then(|h| self.slab.get(*h))
    }

    fn remove(&mut self, handle: GenerationalHandle) {
        if let Some(record) = self.slab.remove(handle) {
            self.by_id.remove(&record.task_id);
        }
    }

    fn len(&self) -> usize {
        self.slab.len()
    }

    /// Marca la task como cancelled si sigue Running. Devuelve false si no
    /// existe o ya terminó (completed/failed/cancelled).
    fn mark_cancelled(&mut self, task_id: &str) -> bool {
        let Some(handle) = self.by_id.get(task_id).copied() else {
            return false;
        };
        let Some(record) = self.slab.get_mut(handle) else {
            return false;
        };
        if !matches!(record.status, AsyncTaskStatus::Running) {
            return false;
        }
        record.status = AsyncTaskStatus::Cancelled;
        if record.response.is_none() {
            record.response = Some(AgentExecutionResponse {
                success: false,
                task_id: task_id.to_string(),
                agent_name: record.agent_name.clone().unwrap_or_default(),
                result: serde_json::Value::Null,
                execution_time_ms: 0,
                wall_time_ms: 0,
                overhead_ms: 0,
                error: Some("Task cancelled via POST /tasks/{id}/cancel".to_string()),
                error_code: Some("CANCELLED".to_string()),
            });
        }
        record.completed_at = Some(chrono::Utc::now().to_rfc3339());
        true
    }

    /// El Retumbar (containment halt): marca TODA task Running como
    /// cancelled con error_code CONTAINMENT_HALT. Devuelve cuántas
    /// interrumpió. Las tasks quedan re-ejecutables a pedido post-reset.
    fn interrupt_all_running(&mut self, reason: &str) -> usize {
        let handles: Vec<GenerationalHandle> = self
            .iter()
            .filter(|(_, r)| matches!(r.status, AsyncTaskStatus::Running))
            .map(|(h, _)| h)
            .collect();
        let mut interrupted = 0usize;
        for h in handles {
            if let Some(record) = self.slab.get_mut(h) {
                record.status = AsyncTaskStatus::Cancelled;
                if record.response.is_none() {
                    record.response = Some(AgentExecutionResponse {
                        success: false,
                        task_id: record.task_id.clone(),
                        agent_name: record.agent_name.clone().unwrap_or_default(),
                        result: serde_json::Value::Null,
                        execution_time_ms: 0,
                        wall_time_ms: 0,
                        overhead_ms: 0,
                        error: Some(format!(
                            "Interrumpida por containment halt: {}",
                            reason
                        )),
                        error_code: Some("CONTAINMENT_HALT".to_string()),
                    });
                }
                record.completed_at = Some(chrono::Utc::now().to_rfc3339());
                interrupted += 1;
            }
        }
        interrupted
    }

    fn iter(&self) -> impl Iterator<Item = (GenerationalHandle, &AsyncTaskRecord)> {
        self.slab.iter()
    }
}

fn load_async_tasks() -> AsyncTaskStore {
    let mut store = AsyncTaskStore::new();
    let Ok(raw) = std::fs::read_to_string(async_tasks_file()) else {
        return store;
    };
    let Ok(records) = serde_json::from_str::<Vec<AsyncTaskRecord>>(&raw) else {
        tracing::warn!("async_tasks.json corrupto; arrancando sin historial");
        return store;
    };
    let mut interrupted_ids = Vec::new();
    for mut record in records {
        // Una task "running" en disco significa que el proceso murió a
        // mitad de ejecución: se marca failed de forma honesta.
        if matches!(record.status, AsyncTaskStatus::Running) {
            interrupted_ids.push(record.task_id.clone());
            record.status = AsyncTaskStatus::Failed;
            if let Some(response) = record.response.as_mut() {
                response.success = false;
                response.error = Some("Tarea interrumpida por restart del sidecar".to_string());
            } else {
                record.response = Some(AgentExecutionResponse {
                    success: false,
                    task_id: record.task_id.clone(),
                    agent_name: record.agent_name.clone().unwrap_or_default(),
                    result: serde_json::Value::Null,
                    execution_time_ms: 0,
                    wall_time_ms: 0,
                    overhead_ms: 0,
                    error: Some("Tarea interrumpida por restart del sidecar".to_string()),
                    error_code: Some("INTERRUPTED_BY_RESTART".to_string()),
                });
            }
            record.completed_at = Some(chrono::Utc::now().to_rfc3339());
        }
        store.insert(record);
    }
    let _ = INTERRUPTED_ON_BOOT.set(interrupted_ids);
    // Recorte por si el archivo creció más que el cap en disco.
    if store.len() > MAX_ASYNC_TASKS {
        let mut ordered: Vec<AsyncTaskRecord> = store.iter().map(|(_, r)| r.clone()).collect();
        ordered.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        ordered.truncate(MAX_ASYNC_TASKS);
        let mut fresh = AsyncTaskStore::new();
        for record in ordered {
            fresh.insert(record);
        }
        return fresh;
    }
    store
}

fn persist_async_tasks(store: &AsyncTaskStore) {
    // Las Running también se persisten: si el proceso muere a mitad de
    // ejecución, load_async_tasks las marca INTERRUPTED_BY_RESTART en vez
    // de perderlas (404). Sin esto, un restart borraba todo goal en curso.
    let mut running: Vec<&AsyncTaskRecord> = store
        .iter()
        .map(|(_, r)| r)
        .filter(|t| matches!(t.status, AsyncTaskStatus::Running))
        .collect();
    let mut finished: Vec<&AsyncTaskRecord> = store
        .iter()
        .map(|(_, r)| r)
        .filter(|t| !matches!(t.status, AsyncTaskStatus::Running))
        .collect();
    finished.sort_by(|a, b| {
        b.completed_at
            .cmp(&a.completed_at)
            .then(b.created_at.cmp(&a.created_at))
    });
    // Las Running nunca se truncan: son pocas y son las que el cliente
    // está polleando ahora mismo.
    let finished_cap = MAX_PERSISTED_TASKS.saturating_sub(running.len());
    finished.truncate(finished_cap);
    running.extend(finished);
    let records = running;

    let path = async_tasks_file();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let Ok(json) =
        serde_json::to_string_pretty(&records.iter().map(|r| (*r).clone()).collect::<Vec<_>>())
    else {
        return;
    };
    // Escritura atómica tmp+rename (mismo patrón que repair_approvals).
    let tmp = path.with_extension("json.tmp");
    if std::fs::write(&tmp, json).is_ok() {
        let _ = std::fs::rename(&tmp, &path);
    }
}

fn async_tasks() -> &'static RwLock<AsyncTaskStore> {
    static TASKS: OnceLock<RwLock<AsyncTaskStore>> = OnceLock::new();
    TASKS.get_or_init(|| RwLock::new(load_async_tasks()))
}

// ─── Priority gate (preemption de cola, mejora #7) ────────────────────
//
// Las tasks async spawnean al instante pero NO ejecutan hasta tener
// permit: un semáforo con prioridades. Una task grado A (billing,
// security, guardian) que llega con la cola llena le gana el próximo
// permit a cualquier C en espera — preemption cooperativa de cola.
// Las tasks corriendo no se abortan (sus writes no son seguros de
// matar a mitad de camino); el efecto real es que el backlog trivial
// nunca le roba el turno al trabajo crítico.
// `BYEBUT_ASYNC_CONCURRENCY` fija los permits (default 16, mín 1).

struct GateWaiter {
    priority: u8,
    seq: u64,
    tx: tokio::sync::oneshot::Sender<()>,
}

impl PartialEq for GateWaiter {
    fn eq(&self, other: &Self) -> bool {
        self.priority == other.priority && self.seq == other.seq
    }
}
impl Eq for GateWaiter {}
impl PartialOrd for GateWaiter {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
impl Ord for GateWaiter {
    // Max-heap: mayor priority primero; a igual priority, menor seq
    // (más vieja) primero — aging implícito contra starvation.
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.priority
            .cmp(&other.priority)
            .then_with(|| other.seq.cmp(&self.seq))
    }
}

struct PriorityGate {
    available: usize,
    waiters: std::collections::BinaryHeap<GateWaiter>,
}

fn priority_gate() -> &'static Mutex<PriorityGate> {
    static GATE: OnceLock<Mutex<PriorityGate>> = OnceLock::new();
    GATE.get_or_init(|| {
        Mutex::new(PriorityGate {
            available: async_concurrency_permits(),
            waiters: std::collections::BinaryHeap::new(),
        })
    })
}

fn async_concurrency_permits() -> usize {
    static PERMITS: OnceLock<usize> = OnceLock::new();
    *PERMITS.get_or_init(|| {
        std::env::var("BYEBUT_ASYNC_CONCURRENCY")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(16)
            .max(1)
    })
}

static GATE_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Prioridad de una task async: `priority` explícita (0-9) gana;
/// si no, el grado que el task_type exige en silicon (A=crítico → 7,
/// B=estándar → 5, C=trivial → 3). Sin task_type → 4 (media).
fn async_task_priority(payload: &AgentExecutionRequest) -> u8 {
    if let Some(p) = payload.priority {
        return p.min(9);
    }
    let tt = payload.task_type.as_deref().or(payload.task.as_deref());
    match tt {
        Some(t) => match rust_autonomous_sidecar::silicon::required_grade(t) {
            "A" => 7,
            "B" => 5,
            _ => 3,
        },
        None => 4,
    }
}

/// RAII: suelta el permit al salir del scope — incluidas las salidas
/// por abort del JoinHandle (un abort a mitad de ejecución no puede
/// fugar el permit).
struct TaskPermit;

impl Drop for TaskPermit {
    fn drop(&mut self) {
        release_task_permit();
    }
}

async fn acquire_task_permit(priority: u8) -> TaskPermit {
    enum Path {
        Granted,
        Wait(tokio::sync::oneshot::Receiver<()>),
    }
    let path = {
        let mut g = priority_gate().lock().unwrap_or_else(|e| e.into_inner());
        if g.available > 0 && g.waiters.is_empty() {
            g.available -= 1;
            Path::Granted
        } else {
            let (tx, rx) = tokio::sync::oneshot::channel();
            let seq = GATE_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            g.waiters.push(GateWaiter {
                priority,
                seq,
                tx,
            });
            Path::Wait(rx)
        }
    };
    match path {
        Path::Granted => TaskPermit,
        // Si el emisor se dropea sin enviar (gate nunca se destruye en
        // la práctica), igual retorna — la task corre sin permit antes
        // que colgarse.
        Path::Wait(rx) => {
            let _ = rx.await;
            TaskPermit
        }
    }
}

fn release_task_permit() {
    let mut g = priority_gate().lock().unwrap_or_else(|e| e.into_inner());
    // El permit se TRANSFIERE al waiter más prioritario; si su receiver
    // murió (task abortada en cola), se prueba con el siguiente — un
    // waiter zombie no puede comerse el permit.
    while let Some(w) = g.waiters.pop() {
        if w.tx.send(()).is_ok() {
            return;
        }
    }
    g.available += 1;
}

/// task_ids marcadas INTERRUPTED_BY_RESTART en el load del boot — main()
/// las usa para cerrar sus write-intents en Nervio (si no, los leases
/// quedan open hasta el TTL y bloquean writes sobre los mismos paths).
static INTERRUPTED_ON_BOOT: OnceLock<Vec<String>> = OnceLock::new();

fn interrupted_task_ids() -> Vec<String> {
    INTERRUPTED_ON_BOOT.get().cloned().unwrap_or_default()
}

/// JoinHandles de las tasks async vivas, indexados por task_id. Permite
/// `abort()` real desde POST /tasks/{id}/cancel — sin esto la task seguía
/// corriendo hasta terminar aunque el cliente la diera por cancelada.
fn task_handles() -> &'static RwLock<HashMap<String, tokio::task::JoinHandle<()>>> {
    static HANDLES: OnceLock<RwLock<HashMap<String, tokio::task::JoinHandle<()>>>> =
        OnceLock::new();
    HANDLES.get_or_init(|| RwLock::new(HashMap::new()))
}

fn track_task_handle(task_id: &str, handle: tokio::task::JoinHandle<()>) {
    if let Ok(mut map) = task_handles().write() {
        map.insert(task_id.to_string(), handle);
    }
}

fn untrack_task_handle(task_id: &str) {
    if let Ok(mut map) = task_handles().write() {
        map.remove(task_id);
    }
}

fn prune_async_tasks(store: &mut AsyncTaskStore) {
    if store.len() <= MAX_ASYNC_TASKS {
        return;
    }
    let mut completed: Vec<(GenerationalHandle, String)> = store
        .iter()
        .filter(|(_, t)| !matches!(t.status, AsyncTaskStatus::Running))
        .map(|(h, t)| {
            (
                h,
                t.completed_at
                    .clone()
                    .unwrap_or_else(|| t.created_at.clone()),
            )
        })
        .collect();
    completed.sort_by(|a, b| b.1.cmp(&a.1)); // más recientes primero
    for (handle, _) in completed.into_iter().skip(MAX_ASYNC_TASKS / 2) {
        store.remove(handle);
    }
    // Si aún excede (muchos running), eliminar los running más viejos.
    while store.len() > MAX_ASYNC_TASKS {
        let oldest = store
            .iter()
            .min_by(|a, b| a.1.created_at.cmp(&b.1.created_at))
            .map(|(h, _)| h);
        match oldest {
            Some(handle) => store.remove(handle),
            None => break,
        }
    }
}

/// Registra una tarea async en estado Running y devuelve su handle
/// generacional (el future spawned lo usa para cerrar el registro sin
/// riesgo de escribir sobre un slot reusado).
fn register_async_task(task_id: &str, agent_name: Option<String>) -> GenerationalHandle {
    let mut store = async_tasks().write().unwrap_or_else(|e| e.into_inner());
    let handle = store.insert(AsyncTaskRecord {
        task_id: task_id.to_string(),
        status: AsyncTaskStatus::Running,
        agent_name,
        response: None,
        created_at: chrono::Utc::now().to_rfc3339(),
        completed_at: None,
    });
    prune_async_tasks(&mut store);
    // Persistir el estado Running apenas nace la task: si el proceso
    // muere antes de complete_async_task, el registro ya está en disco
    // y el próximo boot la reporta como INTERRUPTED_BY_RESTART.
    persist_async_tasks(&store);
    handle
}

/// Cierra el registro async con la response final (completed/failed).
/// Handle stale (slot removido por prune o task_id reusado) = no-op:
/// la response no debe pisar el record de otra task.
fn complete_async_task(handle: GenerationalHandle, response: AgentExecutionResponse) {
    let status = if response.success {
        AsyncTaskStatus::Completed
    } else {
        AsyncTaskStatus::Failed
    };
    let mut store = async_tasks().write().unwrap_or_else(|e| e.into_inner());
    let Some(record) = store.slab.get_mut(handle) else {
        tracing::debug!(
            task_id = %response.task_id,
            "complete_async_task ignorado: handle stale (slot removido o task_id reusado)"
        );
        return;
    };
    // Cancel explícito: el resultado tardío del future abortado (si llegó a
    // producirlo antes del drop) no pisa el estado cancelled.
    if matches!(record.status, AsyncTaskStatus::Cancelled) {
        return;
    }
    record.status = status;
    record.response = Some(response);
    record.completed_at = Some(chrono::Utc::now().to_rfc3339());
    persist_async_tasks(&store);
}

// ─── Agent-task FSM trace (alloy 5c — pendiente cerrado) ──────────────
//
// Cada task async conduce su ciclo `queued → running → {succeeded,
// failed}` por la spec canónica `agent` de `common/lifecycle.rs` y el
// snapshot (estado final + trace de transiciones) se appenda a
// `.agents/data/agent_fsm_traces.jsonl` — evidencia JSONL del ciclo de
// vida por task, mismo patrón que agent_audit/agent_dlq. Barato: una
// SpecMachine chica + un append por task → default ON;
// `BYEBUT_AGENT_FSM=off` lo apaga (cero máquinas ni escrituras).
//
// NOTA — `common/vector_clock.rs` (VectorClock + CausalLog): evaluado y
// descartado como fit acá. La primitiva sirve para orden causal entre
// réplicas/nodos que comparten estado (snapshot/delta sync estilo CRDT);
// este crate es single-process: las tasks async no comparten reloj
// causal entre sí (cada una es una raíz independiente) y no hay capa de
// replicación que consumir `CausalLog`. Si en el futuro aparece sync
// multi-nodo (p.ej. entre sidecars), el candidato natural es estampar el
// `VectorClock` por task en `agent_fsm_traces.jsonl` — hoy sería
// ceremonial, no aporta orden real.

fn agent_fsm_enabled() -> bool {
    static ENABLED: OnceLock<bool> = OnceLock::new();
    *ENABLED.get_or_init(|| {
        std::env::var("BYEBUT_AGENT_FSM")
            .map(|v| !v.eq_ignore_ascii_case("off"))
            .unwrap_or(true)
    })
}

fn agent_fsm_trace_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../.agents/data/agent_fsm_traces.jsonl")
}

/// Abre la máquina `agent` y dispara `dispatch` (queued→running).
/// `None` si el trace está apagado — el caller no paga nada.
fn agent_fsm_start(_task_id: &str) -> Option<SpecMachine> {
    if !agent_fsm_enabled() {
        return None;
    }
    let mut m =
        SpecMachine::canonical("agent").expect("agent lifecycle spec is static and duplicate-free");
    let _ = m.fire("dispatch", &serde_json::Value::Null);
    Some(m)
}

/// Dispara el evento final (`succeed`/`fail`) y appenda el snapshot a
/// `.agents/data/agent_fsm_traces.jsonl`. Best-effort: un fallo de IO
/// no debe tumbar la task.
fn agent_fsm_finish(
    machine: Option<SpecMachine>,
    task_id: &str,
    agent_name: Option<&str>,
    success: bool,
) {
    let Some(mut m) = machine else { return };
    let _ = m.fire(
        if success { "succeed" } else { "fail" },
        &serde_json::Value::Null,
    );
    let mut line = m.snapshot_json("agent");
    line["task_id"] = serde_json::json!(task_id);
    line["agent"] = serde_json::json!(agent_name);
    line["ts"] = serde_json::json!(chrono::Utc::now().to_rfc3339());

    let path = agent_fsm_trace_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        let _ = writeln!(f, "{line}");
    }
}

/// Wall-clock máximo por task async. Sin esto una task podía quedar
/// `running` horas (goal trabado en un agente lento) y el cliente
/// polleaba indefinidamente. Configurable: BYEBUT_ASYNC_TASK_TIMEOUT_SECS
/// (default 7200s = 2h; 0 = sin límite).
fn async_task_wall_timeout() -> std::time::Duration {
    static TIMEOUT: OnceLock<std::time::Duration> = OnceLock::new();
    *TIMEOUT.get_or_init(|| {
        std::env::var("BYEBUT_ASYNC_TASK_TIMEOUT_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .map(std::time::Duration::from_secs)
            .unwrap_or_else(|| std::time::Duration::from_secs(7200))
    })
}

/// Response de fallo por timeout de wall-clock (task supera el budget).
fn wall_timeout_response(task_id: &str, agent_name: &str) -> AgentExecutionResponse {
    let secs = async_task_wall_timeout().as_secs();
    AgentExecutionResponse {
        success: false,
        task_id: task_id.to_string(),
        agent_name: agent_name.to_string(),
        result: serde_json::Value::Null,
        execution_time_ms: 0,
        wall_time_ms: 0,
        overhead_ms: 0,
        error: Some(format!(
            "Task excedió el wall-clock budget ({secs}s) — BYEBUT_ASYNC_TASK_TIMEOUT_SECS"
        )),
        error_code: Some("WALL_TIMEOUT".to_string()),
    }
}

/// Versión genérica de submit_async_task para futures que ya producen un
/// AgentExecutionResponse (pipeline, goal). Misma semántica: 202 + poll.
fn submit_tracked_task(
    task_id: String,
    agent_name: Option<String>,
    fut: impl std::future::Future<Output = AgentExecutionResponse> + Send + 'static,
) {
    let handle = register_async_task(&task_id, agent_name.clone());
    let fsm = agent_fsm_start(&task_id);
    let trace_agent = agent_name.clone();
    let wall = async_task_wall_timeout();
    let join = tokio::spawn({
        let task_id = task_id.clone();
        async move {
            let fut = async move { fut.await };
            let response = if wall.is_zero() {
                fut.await
            } else {
                match tokio::time::timeout(wall, fut).await {
                    Ok(resp) => resp,
                    Err(_) => wall_timeout_response(&task_id, trace_agent.as_deref().unwrap_or("")),
                }
            };
            let success = response.success;
            complete_async_task(handle, response);
            agent_fsm_finish(fsm, &task_id, trace_agent.as_deref(), success);
            untrack_task_handle(&task_id);
        }
    });
    track_task_handle(&task_id, join);
}

fn submit_async_task(mut payload: AgentExecutionRequest) -> (String, Option<String>) {
    let task_id = payload
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    payload.task_id = Some(task_id.clone());
    let agent_name = payload.agent_name.clone();

    let handle = register_async_task(&task_id, agent_name.clone());
    let fsm = agent_fsm_start(&task_id);
    let trace_agent = agent_name.clone();
    let wall = async_task_wall_timeout();
    // Priority gate: la task espera su permit por prioridad (grado del
    // task_type) — las críticas no hacen cola detrás de las triviales.
    let priority = async_task_priority(&payload);

    let join = tokio::spawn({
        let task_id = task_id.clone();
        async move {
            let _permit = acquire_task_permit(priority).await;
            let req_fut = execute_agent_request(payload);
            let response = if wall.is_zero() {
                req_fut.await
            } else {
                match tokio::time::timeout(wall, req_fut).await {
                    Ok(resp) => resp,
                    Err(_) => wall_timeout_response(&task_id, trace_agent.as_deref().unwrap_or("")),
                }
            };
            let success = response.success;
            complete_async_task(handle, response);
            agent_fsm_finish(fsm, &task_id, trace_agent.as_deref(), success);
            untrack_task_handle(&task_id);
        }
    });
    track_task_handle(&task_id, join);

    (task_id, agent_name)
}

async fn execute_agent_async(
    req: HttpRequest,
    payload: web::Json<AgentExecutionRequest>,
) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let (task_id, agent_name) = submit_async_task(payload.into_inner());
    HttpResponse::Accepted().json(serde_json::json!({
        "accepted": true,
        "task_id": task_id,
        "agent_name": agent_name,
        "status": "running",
        "poll": format!("/api/v1/subagents/tasks/{}", task_id),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn execute_engine_async(
    req: HttpRequest,
    engine: web::Path<String>,
    mut payload: web::Json<AgentExecutionRequest>,
) -> HttpResponse {
    if let Err(resp) = rust_autonomous_sidecar::agent_vc::check_agent_scope_with_payload(
        &req,
        "subagents:execute",
        Some(&*payload),
    )
    .await
    {
        return resp;
    }
    let Some(agent) = engine_agent_name(&engine) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "success": false,
            "error": format!("Engine '{}' desconocido. Válidos: diana, spark, omni-test, nexus, chronos, guardian, code_analysis, predictions, insights, workflow, creativity, technology, market, unit-test, integration-test, e2e, performance-test, security-test, accessibility-test, document-writer, code-generation, compiler-fix, migration-validator, warning-cleaner, web-search, documentation", engine),
            "error_code": "ENGINE_NOT_FOUND",
        }));
    };
    if payload.agent_name.is_none() {
        payload.agent_name = Some(agent.to_string());
    }
    if payload.task_type.is_none() && payload.task.is_none() {
        payload.task_type = Some(engine.to_string());
    }
    let (task_id, agent_name) = submit_async_task(payload.into_inner());
    HttpResponse::Accepted().json(serde_json::json!({
        "accepted": true,
        "task_id": task_id,
        "engine": engine.to_string(),
        "agent_name": agent_name,
        "status": "running",
        "poll": format!("/api/v1/subagents/tasks/{}", task_id),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_async_task(task_id: web::Path<String>) -> HttpResponse {
    let store = async_tasks().read().unwrap_or_else(|e| e.into_inner());
    match store.get(task_id.as_str()) {
        Some(record) => HttpResponse::Ok().json(record),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "task not found",
            "task_id": task_id.as_str(),
        })),
    }
}

async fn list_async_tasks() -> HttpResponse {
    let store = async_tasks().read().unwrap_or_else(|e| e.into_inner());
    let mut tasks: Vec<&AsyncTaskRecord> = store.iter().map(|(_, r)| r).collect();
    tasks.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    let running = tasks
        .iter()
        .filter(|t| matches!(t.status, AsyncTaskStatus::Running))
        .count();
    HttpResponse::Ok().json(serde_json::json!({
        "count": tasks.len().min(MAX_LISTED_TASKS),
        "running": running,
        "tasks": tasks.iter().take(MAX_LISTED_TASKS).collect::<Vec<_>>(),
    }))
}

/// POST /tasks/{id}/cancel — cancel real: marca el record `cancelled` y
/// aborta el JoinHandle del future spawned (sin handle = task ya terminó
/// o nunca fue async). 404 si no existe, 409 si ya está en estado terminal.
async fn cancel_async_task(req: HttpRequest, task_id: web::Path<String>) -> HttpResponse {
    if let Err(resp) =
        rust_autonomous_sidecar::agent_vc::check_agent_scope(&req, "subagents:execute").await
    {
        return resp;
    }
    let tid = task_id.into_inner();
    let join = task_handles()
        .write()
        .map(|mut m| m.remove(&tid))
        .unwrap_or(None);

    let mut store = async_tasks().write().unwrap_or_else(|e| e.into_inner());
    if store.mark_cancelled(&tid) {
        persist_async_tasks(&store);
        if let Some(handle) = join {
            handle.abort();
        }
        return HttpResponse::Ok().json(serde_json::json!({
            "cancelled": true,
            "task_id": tid,
            "status": "cancelled",
            "timestamp": chrono::Utc::now().to_rfc3339(),
        }));
    }
    match store.get(&tid) {
        Some(record) => HttpResponse::Conflict().json(serde_json::json!({
            "cancelled": false,
            "task_id": tid,
            "status": record.status,
            "error": "task already in terminal state",
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "task not found",
            "task_id": tid,
        })),
    }
}

/// GET /tasks/{id}/stream — SSE: empuja el estado de la tarea cada ~1.5s
/// hasta completed/failed (o ~15min). El cliente puede cerrar cuando quiera;
/// al dropear el stream se libera el future sin trabajo extra.
async fn stream_async_task(task_id: web::Path<String>) -> HttpResponse {
    let tid = task_id.into_inner();
    {
        let store = async_tasks().read().unwrap_or_else(|e| e.into_inner());
        if store.get(&tid).is_none() {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "task not found",
                "task_id": tid,
            }));
        }
    }

    let stream = futures_util::stream::unfold((tid, 0u32), |(tid, ticks)| async move {
        const MAX_TICKS: u32 = 600; // ~15 min a 1.5s/tick
        if ticks >= MAX_TICKS {
            return None;
        }
        tokio::time::sleep(std::time::Duration::from_millis(1500)).await;

        let store = async_tasks().read().unwrap_or_else(|e| e.into_inner());
        let rec = store.get(&tid)?;
        let terminal = !matches!(rec.status, AsyncTaskStatus::Running);
        let payload = serde_json::json!({
            "task_id": rec.task_id,
            "status": rec.status,
            "agent_name": rec.agent_name,
            "created_at": rec.created_at,
            "completed_at": rec.completed_at,
            "response": if terminal { rec.response.clone() } else { None },
        });
        let data = serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string());
        let item = Ok::<actix_web::web::Bytes, actix_web::Error>(actix_web::web::Bytes::from(
            format!("event: task\ndata: {}\n\n", data),
        ));
        // Tras emitir el estado terminal, la siguiente iteración devuelve None
        // y el stream termina limpio.
        let next_ticks = if terminal { MAX_TICKS } else { ticks + 1 };
        Some((item, (tid, next_ticks)))
    });

    HttpResponse::Ok()
        .insert_header(("Content-Type", "text/event-stream"))
        .insert_header(("Cache-Control", "no-cache"))
        .insert_header(("Connection", "keep-alive"))
        .insert_header(("X-Accel-Buffering", "no"))
        .streaming(stream)
}

// ─── Dependency Health (aggregated) ───────────────────────────────────
//
// GET /api/health/dependencies — estado de Ollama + sidecars + dataset.
// Timeouts cortos para no bloquear el health check.

async fn probe_url(client: &reqwest::Client, url: &str) -> bool {
    client
        .get(url)
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false)
}

async fn dependency_health() -> HttpResponse {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(1500))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let llm_url = env::var("BYEBUT_LLM_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .or_else(|| {
            env::var("BYEBUT_OLLAMA_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
        })
        .or_else(|| env::var("OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
        .unwrap_or_else(|| "http://127.0.0.1:11434".to_string());
    let ollama_ok = probe_url(&client, &format!("{}/api/tags", llm_url)).await;

    let sidecars = [
        (
            "media",
            env::var("MEDIA_SIDECAR_URL").unwrap_or_else(|_| "http://127.0.0.1:8083".to_string()),
        ),
        (
            "prediction",
            env::var("PREDICTION_SIDECAR_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string()),
        ),
        (
            "dev-gateway",
            env::var("DEV_GATEWAY_URL").unwrap_or_else(|_| "http://127.0.0.1:4040".to_string()),
        ),
    ];

    let mut sidecar_status = serde_json::Map::new();
    for (name, base) in sidecars {
        let ok = probe_url(&client, &format!("{}/health", base)).await
            || probe_url(&client, &format!("{}/live", base)).await;
        sidecar_status.insert(
            name.to_string(),
            serde_json::json!({ "url": base, "healthy": ok }),
        );
    }

    let start_time = *START_TIME.get_or_init(|| chrono::Utc::now().timestamp());
    HttpResponse::Ok().json(serde_json::json!({
        "service": "rust-autonomous-sidecar",
        "status": "healthy",
        "timestamp": chrono::Utc::now().to_rfc3339(),
        "uptime_seconds": (chrono::Utc::now().timestamp() - start_time).max(0) as u64,
        "dependencies": {
            "llm": { "url": llm_url, "healthy": ollama_ok, "model": env::var("BYEBUT_LLM_MODEL").unwrap_or_else(|_| "openai/gpt-oss-120b".to_string()) },
            "ollama": { "url": llm_url, "healthy": ollama_ok, "deprecated": true },
            "sidecars": sidecar_status,
        },
        "dataset_examples": rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
        "agents_registered": cached_registered_agents().len(),
    }))
}

// ─── Main ─────────────────────────────────────────────────────────────

static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    if matches!(req.path(), "/live" | "/ready" | "/health") {
        return next.call(req).await;
    }

    if let Some(expected) = SIDECAR_API_KEY.get().and_then(|k| k.as_deref()) {
        let header_key = req
            .headers()
            .get("x-sidecar-key")
            .and_then(|v| v.to_str().ok());
        let query_key = req
            .query_string()
            .split('&')
            .find_map(|pair| pair.strip_prefix("key=").map(str::to_string));
        let provided = header_key.map(str::to_string).or(query_key);

        if provided.as_deref() != Some(expected) {
            return Err(actix_web::error::ErrorUnauthorized(
                "invalid or missing X-Sidecar-Key",
            ));
        }

        // Firma HMAC por request (anti-TOFU/replay): si vienen
        // x-sidecar-ts/x-sidecar-sig se verifican siempre; con
        // SIDECAR_REQUIRE_HMAC=1 pasan a ser obligatorias.
        let sig_ts = req
            .headers()
            .get("x-sidecar-ts")
            .and_then(|v| v.to_str().ok());
        let sig = req
            .headers()
            .get("x-sidecar-sig")
            .and_then(|v| v.to_str().ok());
        if let Err(msg) = rust_shared_modules::sidecar_auth::guard_check(
            req.method().as_str(),
            req.path(),
            sig_ts,
            sig,
            expected,
        ) {
            return Err(actix_web::error::ErrorUnauthorized(msg));
        }
    }

    next.call(req).await
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing. Writer NO-BLOCKING: fmt() default escribe a
    // stdout de forma síncrona — bajo saturación del host pm2 deja de
    // drenar el pipe y el write() bloquea el runtime entero (TCP sigue
    // aceptando por backlog pero HTTP nunca responde — el wedge
    // recurrente de :9084). El canal acotado dropea líneas si se
    // satura en vez de congelar el proceso.
    let (log_writer, _log_guard) = tracing_appender::non_blocking(std::io::stdout());
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .with_writer(log_writer)
        .init();

    // Load environment variables. dotenv() se detiene en el .env más
    // cercano (rust-autonomous-sidecar/.env) y NO sigue subiendo — las vars
    // que solo viven en el .env raíz (p.ej. SIDECAR_API_KEY) quedaban
    // invisibles y todos los POST a :8087 volvían 401. from_path no pisa
    // vars ya cargadas, así que el .env del crate gana y la raíz rellena.
    dotenvy::dotenv().ok();
    dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/../.env")).ok();

    let host = env::var("HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match env::var("RUST_AUTONOMOUS_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);

    let sidecar_api_key = env::var("SIDECAR_API_KEY").ok().filter(|k| !k.is_empty());
    if host != DEFAULT_HOST && sidecar_api_key.is_none() {
        tracing::warn!(
            host = %host,
            "SIDECAR WARNING: bound to non-localhost interface WITHOUT SIDECAR_API_KEY — \
             all API routes are reachable by anyone who can connect"
        );
    }
    let _ = SIDECAR_API_KEY.set(sidecar_api_key);

    // Cierre de write-intents Nervio para tasks interrumpidas por el
    // restart anterior: sin el release, sus leases quedan open y el gate
    // rechaza writes posteriores sobre los mismos paths (o hasta el TTL
    // de expiración, que ahora también existe en el crate nervio).
    let _ = async_tasks(); // fuerza load_async_tasks → llena INTERRUPTED_ON_BOOT
    let interrupted = interrupted_task_ids();
    if !interrupted.is_empty() {
        tracing::info!(
            "liberando {} write-intent(s) nervio de tasks interrumpidas",
            interrupted.len()
        );
        tokio::spawn(async move {
            let released = rust_autonomous_sidecar::subagents::nervio_hook::release_interrupted_write_intents(
                &interrupted,
                5,
                2,
            )
            .await;
            tracing::info!(
                "nervio write-intent release: {}/{} emitidos",
                released,
                interrupted.len()
            );
        });
    }

    // Fase 2: Scalability - Optimizar Tokio runtime
    let threads = env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(num_cpus::get); // Usar todos los cores por defecto

    // Fase 3: Performance - Configurar blocking threads mejor
    let blocking_threads = env::var("TOKIO_BLOCKING_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| threads * 4); // 4x blocking threads por defecto

    tracing::info!(
        "Starting rust-autonomous-sidecar on {} with {} worker threads and {} blocking threads",
        bind_address,
        threads,
        blocking_threads
    );

    // Loop de fine-tune periódico: recarga el CanonicalDataset en memoria
    // cuando cambian los datasets canónicos o los docs indexados.
    // Precarga en background (spawn_blocking): antes era sync y bloqueaba
    // el boot decenas de segundos bajo carga — el puerto quedaba cerrado
    // y los health-gates de blue-green expiraban. /health responde igual
    // (dataset_examples=0 hasta que termina la carga).
    tokio::task::spawn_blocking(|| {
        match rust_autonomous_sidecar::subagents::predictions::reload_canonical_dataset() {
            Ok(n) => tracing::info!("Canonical dataset loaded at startup: {} examples", n),
            Err(e) => tracing::warn!(
                "Canonical dataset preload failed (se reintentará en el primer tick): {}",
                e
            ),
        }
    });
    spawn_dataset_refresher();
    spawn_battery_verifier();
    // Auto-curriculum "Peso Cero": gap-analysis → preguntas → fast model →
    // battery. Default 6h, BYEBUT_CURRICULUM=off desactiva.
    rust_autonomous_sidecar::training::curriculum::spawn_scheduler();
    spawn_envmesh_drift();
    spawn_doc_freshness_drift();
    spawn_guardian_briefing();
    spawn_failure_observer();
    // Smoke runner periódico: wiring agente→sidecar cada
    // BYEBUT_SMOKE_INTERVAL_SECS (default 15min) → evento smoke.completed.
    spawn_smoke_scheduler();
    // power.wake → smoke debounced (verificación post-wake del path
    // delegate completo, no solo /health).
    spawn_power_wake_probe_trigger();
    spawn_rag_eval_scheduler();
    // BYEBUT_MAINTENANCE_INTERVAL_SECS (default 86400=daily, 0=off).
    spawn_maintenance_scheduler();
    // BYEBUT_SELF_AUDIT_SECS (default 6h) → proposals en evolution ledger.
    spawn_swarm_self_audit();
    // BYEBUT_MISSION_SCHEDULE="nombre:secs,..." → misiones periódicas (capa G).
    spawn_mission_scheduler();
    // UptimeSentry: Proof-of-Uptime — sweep firmado cada
    // BYEBUT_UPTIME_INTERVAL_SECS (default 60s) → POST a Express +
    // evento uptime.check al bus.
    rust_autonomous_sidecar::subagents::uptime_sentry_agent::spawn_uptime_scheduler();
    rust_autonomous_sidecar::calibration_monitor::spawn();
    // Power Governor: sleep/wake por demanda (BYEBUT_POWER_MODE
    // off|monitor|on, default monitor — observe-only hasta calibrar).
    rust_autonomous_sidecar::power::spawn_governor();
    // Event bus: hub local + stats + consumer XREAD sobre byebut:agent_events.
    // Los stats alimentan GET /api/v1/subagents/events y ObservabilityAgent.
    rust_autonomous_sidecar::event_hub::init();
    // Containment: state-hook del Retumbar — cada trip propaga el halt
    // por todos los caminos (abort tasks vivas + broadcast bus/nervio).
    register_containment_hook();
    // UPTIME AUTO-HEALING: event_reactor está suscrito a `uptime.check`
    // (init() de abajo) — despacha AutoRepairAgent restart_service por
    // cada down_services[] con cooldown. Gate: BYEBUT_UPTIME_HEALING.
    // Event reactor: reacciona a spec.candidate / session.turn_verified
    // del pipeline SCRIBE (backlog de specs + detección de sesiones
    // que están fallando). Suscriptores del hub — ver event_reactor.rs.
    rust_autonomous_sidecar::event_reactor::init();

    // Swarm Trainer: auto-entrenamiento continuo con gamificación
    // BYEBUT_SWARM_TRAINER_INTERVAL_SECS (default 300=5min, 0=off)
    let trainer_interval = env::var("BYEBUT_SWARM_TRAINER_INTERVAL_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(300);
    let learning_engine = Arc::new(rust_autonomous_sidecar::learning::AutonomousLearningEngine::new());
    rust_autonomous_sidecar::learning::set_global_engine(learning_engine.clone());
    if trainer_interval > 0 {
        // El orchestrator (68 agentes + Redis + PredictionBridge) tarda
        // ~15s+ en construirse y antes bloqueaba el bind del puerto —
        // los health-gates de blue-green expiraban por eso. Se construye
        // en background: el server abre apenas y el trainer arranca solo.
        tokio::spawn(async move {
            let orchestrator = build_orchestrator().await;
            let trainer = Arc::new(SwarmTrainer::new(
                Arc::new(orchestrator),
                learning_engine,
                trainer_interval,
            ));
            SWARM_TRAINER.set(trainer.clone()).ok();
            trainer.start().await;
            tracing::info!("Swarm Trainer started with interval {}s", trainer_interval);
        });
    } else {
        tracing::info!("Swarm Trainer disabled (BYEBUT_SWARM_TRAINER_INTERVAL_SECS=0)");
    }

    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop →
    // max_restarts → swarm caído (incidente 2026-12-20).
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind_address) {
                Ok(listener) => {
                    drop(listener);
                    break;
                }
                Err(e)
                    if e.kind() == std::io::ErrorKind::AddrInUse && bind_attempts < 45 =>
                {
                    bind_attempts += 1;
                    tracing::warn!(
                        %bind_address,
                        attempt = bind_attempts,
                        "puerto ocupado (posible huérfano) — reintento en 2s (máx 90s)"
                    );
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
                Err(e) => return Err(e.into()),
            }
        }
    }

    HttpServer::new(|| {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::from_fn(sidecar_api_key_guard))
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            // Harness Kernel — Ticket FSM (sin LLM)
            .route("/api/v1/tickets", web::get().to(harness_list_tickets))
            .route("/api/v1/tickets", web::post().to(harness_create_ticket))
            .route("/api/v1/tickets/{id}", web::get().to(harness_get_ticket))
            .route("/api/v1/tickets/{id}/approve", web::post().to(harness_approve_ticket))
            // Rutas canónicas v1
            .route("/api/v1/autonomous/agents", web::get().to(list_agents))
            .route("/api/v1/autonomous/execute", web::post().to(execute_agent))
            .route(
                "/api/v1/autonomous/capabilities",
                web::get().to(get_capabilities),
            )
            .route("/api/v1/autonomous/dataset", web::get().to(dataset_info))
            .route("/api/v1/autonomous/events", web::get().to(event_bus_stats))
            .route(
                "/api/v1/autonomous/dataset/examples",
                web::get().to(list_dataset_examples),
            )
            .route(
                "/api/v1/autonomous/dataset/examples",
                web::post().to(add_dataset_example),
            )
            .route(
                "/api/v1/autonomous/reload-dataset",
                web::post().to(reload_dataset),
            )
            .route(
                "/api/v1/autonomous/engine/{engine}/execute",
                web::post().to(execute_engine),
            )
            .route(
                "/api/v1/autonomous/tasks",
                web::post().to(execute_agent_async),
            )
            .route("/api/v1/autonomous/tasks", web::get().to(list_async_tasks))
            .route(
                "/api/v1/autonomous/tasks/{task_id}",
                web::get().to(get_async_task),
            )
            .route(
                "/api/v1/autonomous/tasks/{task_id}/cancel",
                web::post().to(cancel_async_task),
            )
            .route(
                "/api/v1/autonomous/tasks/{task_id}/stream",
                web::get().to(stream_async_task),
            )
            .route(
                "/api/v1/autonomous/engine/{engine}/tasks",
                web::post().to(execute_engine_async),
            )
            // Alias de subagentes para Gateway proxy (/api/v1/subagents/*)
            .route("/api/v1/subagents/agents", web::get().to(list_agents))
            .route("/api/v1/subagents/execute", web::post().to(execute_agent))
            .route(
                "/api/v1/subagents/capabilities",
                web::get().to(get_capabilities),
            )
            .route("/api/v1/subagents/dataset", web::get().to(dataset_info))
            .route("/api/v1/subagents/feedback", web::post().to(rag_feedback))
            .route("/api/v1/subagents/rag/eval", web::get().to(rag_eval))
            .route("/api/v1/subagents/rag/pull", web::post().to(rag_pull))
            .route("/api/v1/autonomous/rag/pull", web::post().to(rag_pull))
            // Aliases que el proxy Express ya consume: /learning/metrics
            // (Express + Compass) y /suggest (Express POST /suggest).
            .route(
                "/api/v1/autonomous/learning/metrics",
                web::get().to(learning_metrics),
            )
            .route(
                "/api/v1/autonomous/suggest",
                web::post().to(suggest_agent),
            )
            .route(
                "/api/v1/subagents/suggest",
                web::post().to(suggest_agent),
            )
            // Alias de pipeline: Express POST /subagents/pipeline proxea
            // a /api/v1/autonomous/pipeline — mismo handler, ambos paths.
            .route(
                "/api/v1/autonomous/pipeline",
                web::post().to(execute_pipeline_endpoint),
            )
            .route("/api/v1/subagents/events", web::get().to(event_bus_stats))
            .route("/api/v1/subagents/capacity", web::get().to(agent_capacity))
            .route(
                "/api/v1/subagents/capacity/export",
                web::get().to(capacity_export),
            )
            .route(
                "/api/v1/subagents/capacity/restore",
                web::post().to(capacity_restore),
            )
            .route(
                "/api/v1/subagents/contracts",
                web::get().to(agent_contracts),
            )
            .route(
                "/api/v1/subagents/pantheon",
                web::get().to(pantheon_index),
            )
            // Skill Sync endpoints — para auto-actualización de skills
            .route(
                "/api/v1/skills/sync-status",
                web::get().to(skill_sync_status),
            )
            .route(
                "/api/v1/skills/suggest-update",
                web::post().to(skill_suggest_update),
            )
            // Dogfood Ads — conectores de marketing + core de crecimiento
            // (rust_shared_modules::growth). El sidecar es puro: stats y
            // variantes llegan en el body, Postgres vive en Express.
            .route(
                "/api/v1/marketing/connectors/status",
                web::get().to(rust_autonomous_sidecar::marketing_api::connectors_status),
            )
            .route(
                "/api/v1/marketing/connectors/publish",
                web::post().to(rust_autonomous_sidecar::marketing_api::connectors_publish),
            )
            .route(
                "/api/v1/marketing/connectors/{platform}/metrics/{post_id}",
                web::get().to(rust_autonomous_sidecar::marketing_api::connectors_metrics),
            )
            .route(
                "/api/v1/growth/status",
                web::get().to(rust_autonomous_sidecar::marketing_api::growth_status),
            )
            .route(
                "/api/v1/growth/validate",
                web::post().to(rust_autonomous_sidecar::marketing_api::growth_validate),
            )
            .route(
                "/api/v1/growth/select",
                web::post().to(rust_autonomous_sidecar::marketing_api::growth_select),
            )
            .route(
                "/api/v1/growth/qr",
                web::post().to(rust_autonomous_sidecar::marketing_api::growth_qr),
            )
            .route(
                "/api/v1/growth/holdout",
                web::post().to(rust_autonomous_sidecar::marketing_api::growth_holdout),
            )
            .route(
                "/api/v1/growth/classify-angle",
                web::post().to(rust_autonomous_sidecar::marketing_api::growth_classify_angle),
            )
            .route(
                "/api/v1/subagents/composites",
                web::get().to(composites_index),
            )
            .route(
                "/api/v1/subagents/overview",
                web::get().to(subagents_overview),
            )
            .route("/api/v1/subagents/compose", web::post().to(compose_agents))
            .route("/api/v1/subagents/smoke", web::post().to(smoke_agents))
            .route("/api/v1/subagents/smoke/last", web::get().to(smoke_last))
            .route(
                "/api/v1/subagents/maintenance/sweep",
                web::post().to(maintenance_sweep),
            )
            .route(
                "/api/v1/subagents/maintenance/last",
                web::get().to(maintenance_last),
            )
            .route(
                "/api/v1/subagents/maintenance/probe",
                web::get().to(maintenance_probe),
            )
            // Power Governor — sleep/wake por demanda (2026-11-24)
            .route("/api/v1/power/status", web::get().to(power_status))
            .route("/api/v1/power/touch", web::post().to(power_touch))
            .route("/api/v1/power/ensure", web::post().to(power_ensure))
            .route("/api/v1/power/sleep", web::post().to(power_sleep))
            .route(
                "/api/v1/subagents/verdict",
                web::get().to(subagents_verdict),
            )
            // Architecture Patterns API (system_architecture, wired 2026-11-18)
            .route(
                "/api/v1/architecture/patterns",
                web::get().to(architecture_patterns),
            )
            .route(
                "/api/v1/architecture/patterns/{id}",
                web::get().to(architecture_pattern),
            )
            .route(
                "/api/v1/subagents/event-reactor",
                web::get().to(event_reactor_snapshot),
            )
            .route(
                "/api/v1/subagents/repair-approvals",
                web::get().to(list_repair_approvals),
            )
            .route(
                "/api/v1/subagents/repair-approvals/{id}/decision",
                web::post().to(decide_repair_approval),
            )
            // Containment — halt global del enjambre (2026-12-11)
            .route(
                "/api/v1/subagents/containment/status",
                web::get().to(containment_status),
            )
            .route(
                "/api/v1/subagents/containment/trip",
                web::post().to(containment_trip),
            )
            .route(
                "/api/v1/subagents/containment/reset",
                web::post().to(containment_reset),
            )
            .route(
                "/api/v1/subagents/containment/audit",
                web::get().to(containment_audit),
            )
            // Silicon — capa de silicio del enjambre (2026-12-16)
            .route(
                "/api/v1/subagents/silicon/status",
                web::get().to(silicon_status),
            )
            .route(
                "/api/v1/subagents/silicon/revive",
                web::post().to(silicon_revive),
            )
            // Visibilidad del gate NERVIO (B7) — rejects, fail-closed,
            // latencia del POST a la médula. Contadores por instancia.
            .route(
                "/api/v1/subagents/nervio/stats",
                web::get().to(nervio_gate_stats),
            )
            .route(
                "/api/v1/subagents/guardian/briefing",
                web::get().to(get_guardian_briefing),
            )
            .route(
                "/api/v1/subagents/pipeline",
                web::post().to(execute_pipeline_endpoint),
            )
            .route(
                "/api/v1/subagents/workflow",
                web::post().to(execute_workflow_endpoint),
            )
            .route("/api/v1/acp", web::post().to(acp_endpoint))
            .route(
                "/api/v1/subagents/goal",
                web::post().to(execute_goal_endpoint),
            )
            .route(
                "/api/v1/subagents/missions",
                web::get().to(list_missions_endpoint),
            )
            .route(
                "/api/v1/subagents/mission/{name}",
                web::post().to(execute_mission_endpoint),
            )
            // Duo Engine — proposer↔verifier debate loop (duo/mod.rs).
            .route(
                "/api/v1/subagents/duo",
                web::post().to(execute_duo_endpoint),
            )
            .route("/api/v1/subagents/duo/pairs", web::get().to(duo_pairs))
            // Oracle patch-edits — TECH_LEAD y callers externos piden
            // edits {search,replace} validados por anchor al oráculo
            // (:8092, modelo rápido) sin pasar por el LLM propose propio.
            .route(
                "/api/v1/subagents/patch-edits",
                web::post().to(oracle_patch_edits_endpoint),
            )
            .route("/api/v1/subagents/duo/stats", web::get().to(duo_stats))
            .route(
                "/api/v1/subagents/duo/trace/{task_id}",
                web::get().to(duo_trace),
            )
            // Swarm Trainer endpoints
            .route("/api/v1/subagents/trainer/status", web::get().to(trainer_status))
            .route("/api/v1/subagents/trainer/history", web::get().to(trainer_history))
            .route("/api/v1/subagents/trainer/gamification", web::get().to(trainer_gamification))
            .route("/api/v1/subagents/trainer/metrics", web::get().to(trainer_metrics))
            .route("/api/v1/subagents/trainer/config", web::post().to(trainer_config))
            .route("/api/v1/subagents/trainer/start", web::post().to(trainer_start))
            .route("/api/v1/subagents/trainer/stop", web::post().to(trainer_stop))
            .route("/api/v1/subagents/trainer/run", web::post().to(trainer_run))
            .route(
                "/api/v1/subagents/trainer/agent/{name}",
                web::get().to(trainer_agent),
            )
            // Evolution Ledger — propuestas de auto-mejora gobernadas
            // (subagents/evolution/mod.rs). Debate vía Duo Engine real;
            // decisión siempre humana; auditoría en Nervio + jsonl.
            .route(
                "/api/v1/subagents/evolution/proposals",
                web::post().to(evolution_propose),
            )
            .route(
                "/api/v1/subagents/evolution/proposals",
                web::get().to(evolution_list),
            )
            .route(
                "/api/v1/subagents/evolution/proposals/{id}",
                web::get().to(evolution_get),
            )
            .route(
                "/api/v1/subagents/evolution/proposals/{id}/debate",
                web::post().to(evolution_debate),
            )
            .route(
                "/api/v1/subagents/evolution/proposals/{id}/decision",
                web::post().to(evolution_decision),
            )
            .route(
                "/api/v1/subagents/evolution/status",
                web::get().to(evolution_status),
            )
            .route(
                "/api/v1/subagents/strategy",
                web::get().to(strategy_portfolio_report),
            )
            .route(
                "/api/v1/subagents/dataset/examples",
                web::get().to(list_dataset_examples),
            )
            .route(
                "/api/v1/subagents/dataset/examples",
                web::post().to(add_dataset_example),
            )
            .route(
                "/api/v1/subagents/reload-dataset",
                web::post().to(reload_dataset),
            )
            .route(
                "/api/v1/subagents/engine/{engine}/execute",
                web::post().to(execute_engine),
            )
            .route(
                "/api/v1/subagents/tasks",
                web::post().to(execute_agent_async),
            )
            .route("/api/v1/subagents/tasks", web::get().to(list_async_tasks))
            .route(
                "/api/v1/subagents/tasks/{task_id}",
                web::get().to(get_async_task),
            )
            .route(
                "/api/v1/subagents/tasks/{task_id}/cancel",
                web::post().to(cancel_async_task),
            )
            .route(
                "/api/v1/subagents/tasks/{task_id}/stream",
                web::get().to(stream_async_task),
            )
            .route(
                "/api/v1/subagents/engine/{engine}/tasks",
                web::post().to(execute_engine_async),
            )
            // Training loop API — consumido por server/routes/training-feedback-loops.ts
            .route("/api/v1/training/metrics", web::get().to(training_metrics))
            .route("/api/v1/training/train-agent", web::post().to(train_agent))
            .route(
                "/api/v1/training/gap-analysis",
                web::get().to(training_gap_analysis),
            )
            .route(
                "/api/v1/training/generate-questions",
                web::post().to(training_generate_questions),
            )
            .route(
                "/api/v1/training/curriculum/run",
                web::post().to(training_curriculum_run),
            )
            .route(
                "/api/v1/training/curriculum/status",
                web::get().to(training_curriculum_status),
            )
            // UX Orchestration API
            .route(
                "/api/v1/ux-orchestration/status",
                web::get().to(get_ux_status),
            )
            .route(
                "/api/v1/ux-orchestration/schedule",
                web::post().to(schedule_phase),
            )
            .route(
                "/api/v1/ux-orchestration/blockers",
                web::get().to(get_blockers),
            )
            .route(
                "/api/v1/ux-orchestration/runnable",
                web::get().to(get_runnable_tasks),
            )
            .route(
                "/api/v1/ux-orchestration/tasks",
                web::get().to(get_all_ux_tasks),
            )
            .route(
                "/api/v1/ux-orchestration/dag",
                web::get().to(get_execution_dag),
            )
            .route(
                "/api/v1/ux-orchestration/tasks/update",
                web::post().to(update_task_status),
            )
            // Compatibilidad legacy
            .route("/api/agent/capabilities", web::get().to(get_capabilities))
            .route("/metrics", web::get().to(get_metrics)) // Fase 3: Performance metrics
            .route("/api/health/dependencies", web::get().to(dependency_health))
            .route("/carbon", web::get().to(get_carbon_metrics)) // Fase 4: Carbon footprint
    })
    .workers(threads) // Fase 2: Scalability - Configurar workers de Actix
    .worker_max_blocking_threads(blocking_threads) // Fase 3: Performance - Configurar blocking threads
    .bind(&bind_address)?
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::body::to_bytes;
    use actix_web::{http::StatusCode, test, App};

    // ── Observador de fallos (Lynceus) ──────────────────────────────

    #[actix_web::test]
    async fn observer_fixer_routes_by_domain() {
        // forja + error de compilación → CompilerFixAgent
        assert_eq!(
            observer_fixer_for("CodeGenerationAgent", "rustc error[E0308]: mismatched types"),
            Some("CompilerFixAgent")
        );
        // forja + error genérico → AutoRepairAgent
        assert_eq!(
            observer_fixer_for("PatchAgent", "timeout esperando respuesta"),
            Some("AutoRepairAgent")
        );
        // seguridad: el primario sería él mismo → cae al fallback Imhotep
        assert_eq!(
            observer_fixer_for("SecurityAgent", "cualquier error"),
            Some("AutoRepairAgent")
        );
        assert_eq!(
            observer_fixer_for("WiringAuditAgent", "scan falló"),
            Some("AutoRepairAgent")
        );
    }

    #[actix_web::test]
    async fn observer_error_sig_is_stable() {
        let a = observer_error_sig("Error   FAILED\n  at line 3");
        let b = observer_error_sig("error failed at line 3");
        assert_eq!(a, b);
    }

    #[actix_web::test]
    async fn contracts_endpoint_includes_machine_readable_delegate_schemas() {
        let app = test::init_service(App::new().route(
            "/api/v1/subagents/contracts",
            web::get().to(agent_contracts),
        ))
        .await;
        let response = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/subagents/contracts")
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&to_bytes(response.into_body()).await.expect("response body"))
                .expect("valid contract response");
        let contracts = body["contracts"].as_array().expect("contracts array");
        let codegen = contracts
            .iter()
            .find(|contract| contract["agent"] == "CodeGenerationAgent")
            .expect("CodeGenerationAgent contract");
        assert!(codegen["parameter_fields"]
            .as_array()
            .expect("parameter fields")
            .iter()
            .any(|field| field == "evidence_files"));
        assert!(codegen["env_vars"]
            .as_array()
            .expect("environment variables")
            .iter()
            .any(|name| name == "BYEBUT_CODEGEN_MODEL"));
        assert!(codegen["stats"]["caller_error_rate"].is_number()
            || codegen["stats"]["caller_error_rate"].is_null());
        assert!(codegen["stats"]["agent_error_rate"].is_number()
            || codegen["stats"]["agent_error_rate"].is_null());
        assert!(codegen["stats"]["failure_breakdown"].is_object());
    }

    #[actix_web::test]
    async fn agent_audit_breakdown_excludes_caller_failures_from_agent_rates() {
        let rows = [
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":true}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":true}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"failure_kind":"caller_error"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"failure_kind":"caller_error"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"error":"invalid input: missing field `task_type`"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"error":"No audit content: pass content or file_path"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"failure_kind":"agent_error"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"failure_kind":"infra_error"}"#,
            r#"{"kind":"agent_execute","agent":"ExampleAgent","success":false,"failure_kind":"unclassified"}"#,
        ]
        .join("\n");
        let stats = aggregate_agent_audit(&rows);
        let metrics = audit_stats_json(stats.get("ExampleAgent"));

        assert_eq!(metrics["failure_breakdown"]["caller_errors"], 4);
        assert_eq!(metrics["failure_breakdown"]["agent_errors"], 1);
        assert_eq!(metrics["failure_breakdown"]["infra_errors"], 1);
        assert_eq!(metrics["failure_breakdown"]["unclassified_errors"], 1);
        assert_eq!(metrics["caller_error_rate"], 4.0 / 7.0);
        assert_eq!(metrics["caller_health"], 5.0 / 9.0);
        assert_eq!(metrics["agent_error_rate"], 1.0 / 5.0);
        assert_eq!(metrics["adjusted_success_rate"], 2.0 / 5.0);
        assert_eq!(metrics["failure_breakdown"]["caller_failure_share"], 4.0 / 7.0);
    }

    #[actix_web::test]
    async fn smoke_registry_probes_cover_registered_agents_without_execution_probes() {
        let registered = cached_registered_agents();
        let task_probes: std::collections::HashSet<&str> =
            rust_autonomous_sidecar::agent_contracts::SMOKE_PROBES
                .iter()
                .map(|probe| probe.agent)
                .collect();
        let registry_probes = build_registry_probe_results(&task_probes, registered);
        let mut covered: std::collections::HashSet<String> =
            task_probes.iter().map(|agent| agent.to_string()).collect();

        for result in &registry_probes {
            let agent = result["agent"].as_str().expect("probe agent");
            assert!(result["ok"].as_bool() == Some(true), "{result}");
            assert_eq!(result["probe_kind"], "registry");
            assert!(
                covered.insert(agent.to_string()),
                "probe duplicado para {agent}"
            );
        }

        assert_eq!(
            covered.len(),
            rust_autonomous_sidecar::agent_contracts::all().len()
        );
    }

    #[actix_web::test]
    async fn smoke_registry_probe_fails_when_an_agent_is_not_registered() {
        let mut registered = cached_registered_agents().clone();
        registered.retain(|agent| agent != "CodeGenerationAgent");
        let task_probes: std::collections::HashSet<&str> =
            rust_autonomous_sidecar::agent_contracts::SMOKE_PROBES
                .iter()
                .map(|probe| probe.agent)
                .collect();
        let registry_probes = build_registry_probe_results(&task_probes, &registered);
        let probe = registry_probes
            .iter()
            .find(|result| result["agent"] == "CodeGenerationAgent")
            .expect("registry probe for CodeGenerationAgent");

        assert_eq!(probe["ok"], false);
        assert_eq!(
            probe["error"],
            "agent contract is not registered in SubagentOrchestrator"
        );
    }

    #[actix_web::test]
    async fn health_and_agent_registry_report_only_executable_agents() {
        let health = health_check().await;
        let health_body = to_bytes(health.into_body())
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let health_json: serde_json::Value = serde_json::from_slice(&health_body)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let agents = list_agents().await;
        let agents_body = to_bytes(agents.into_body()).await.expect("to_bytes(agents.into_body()).await must succeed");
        let agents_json: serde_json::Value = serde_json::from_slice(&agents_body).expect("serde_json::from_slice(&agents_body) must succeed");
        let registered_agents = agents_json["agents"].as_array().unwrap();

        let capabilities = get_capabilities().await;
        let capabilities_body = to_bytes(capabilities.into_body()).await.unwrap();
        let capabilities_json: serde_json::Value =
            serde_json::from_slice(&capabilities_body).unwrap();

        assert_eq!(health_json["subagents_count"], registered_agents.len());
        assert_eq!(agents_json["count"], registered_agents.len());
        assert_eq!(
            capabilities_json["capabilities"]["autonomous"],
            agents_json["agents"]
        );
        assert!(capabilities_json["capabilities"]
            .get("meta_learning")
            .is_none());
        assert!(capabilities_json["capabilities"]
            .get("prediction")
            .is_none());
        // 2026-11-11: el registry creció a 27 agentes (22 base + 3 rescatados
        // de _attic + 2 condicionales). El count exacto depende de si el
        // workspace root resuelve para los condicionales — assert por rango.
        assert!(
            registered_agents.len() >= 25,
            "expected >=25 agents, got {}",
            registered_agents.len()
        );
        assert!(registered_agents
            .iter()
            .any(|name| name == "AutoDiscoveryAgent"));
        assert!(registered_agents.iter().any(|name| name == "WorkflowAgent"));
        assert!(registered_agents
            .iter()
            .any(|name| name == "CompilerFixAgent"));
    }

    #[actix_web::test]
    async fn liveness_reports_only_process_availability() {
        let response = liveness_check().await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let liveness: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(liveness["status"], "alive");
        assert_eq!(liveness["service"], "rust-autonomous-sidecar");
        assert!(liveness.get("subagents_count").is_none());
    }

    #[actix_web::test]
    async fn health_routes_are_available_with_legacy_health_preserved() {
        let app = test::init_service(
            App::new()
                .route("/health", web::get().to(health_check))
                .route("/ready", web::get().to(health_check))
                .route("/live", web::get().to(liveness_check)),
        )
        .await;

        for path in ["/health", "/ready", "/live"] {
            let response =
                test::call_service(&app, test::TestRequest::get().uri(path).to_request()).await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    #[actix_web::test]
    async fn execute_runs_supported_agents_and_rejects_unregistered_agents() {
        let app = test::init_service(
            App::new().route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "known-task",
                    "task_type": "security audit",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["success"], true);
        assert_eq!(json["task_id"], "known-task");
        assert_eq!(json["agent_name"], "SecurityAgent");
        assert_eq!(json["result"]["security_type"], "guardian_sentinel_audit");
        assert!(json["result"]["report"].is_object());

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "unknown-task",
                    "task_type": "unmatched task type",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["success"], false);
        assert_eq!(json["task_id"], "unknown-task");
        assert_eq!(json["agent_name"], "unassigned");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
        assert!(json["error"]
            .as_str()
            .unwrap()
            .contains("No agent matches task_type"));
    }

    #[actix_web::test]
    async fn execute_honors_an_explicit_registered_agent() {
        let app = test::init_service(
            App::new().route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "explicit-agent-task",
                    "task_type": "unmatched task type",
                    "agent_name": "SecurityAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["agent_name"], "SecurityAgent");
        assert_eq!(json["success"], true);
    }

    #[actix_web::test]
    async fn execute_rejects_an_explicit_unregistered_agent() {
        let app = test::init_service(
            App::new().route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "unsupported-agent-task",
                    "task_type": "security audit",
                    "agent_name": "NonExistentAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["agent_name"], "NonExistentAgent");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
    }

    #[actix_web::test]
    async fn async_tasks_submit_poll_and_report_unregistered_agent() {
        let app = test::init_service(
            App::new()
                .route(
                    "/api/v1/subagents/tasks",
                    web::post().to(execute_agent_async),
                )
                .route("/api/v1/subagents/tasks", web::get().to(list_async_tasks))
                .route(
                    "/api/v1/subagents/tasks/{task_id}",
                    web::get().to(get_async_task),
                ),
        )
        .await;

        // Agente no registrado → la tarea async debe terminar en Failed rápido.
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/subagents/tasks")
                .set_json(serde_json::json!({
                    "task_id": "async-unknown-agent",
                    "task_type": "security audit",
                    "agent_name": "NonExistentAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::ACCEPTED);

        let body = to_bytes(response.into_body()).await.expect("to_bytes(response.into_body()).await must succeed");
        let submit: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(submit["accepted"], true);
        assert_eq!(submit["task_id"], "async-unknown-agent");
        assert_eq!(submit["status"], "running");

        // Poll hasta que termine (máx ~5s).
        let mut final_status = String::new();
        for _ in 0..50 {
            tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            let resp = test::call_service(
                &app,
                test::TestRequest::get()
                    .uri("/api/v1/subagents/tasks/async-unknown-agent")
                    .to_request(),
            )
            .await;
            assert_eq!(resp.status(), StatusCode::OK);
            let b = to_bytes(resp.into_body()).await.expect("to_bytes(resp.into_body()).await must succeed");
            let rec: serde_json::Value = serde_json::from_slice(&b).unwrap();
            final_status = rec["status"].as_str().unwrap_or_default().to_string();
            if final_status != "running" {
                assert_eq!(rec["response"]["error_code"], "AGENT_NOT_REGISTERED");
                break;
            }
        }
        assert_eq!(final_status, "failed");

        // Task inexistente → 404.
        let resp = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/subagents/tasks/no-existe")
                .to_request(),
        )
        .await;
        assert_eq!(resp.status(), StatusCode::NOT_FOUND);

        // List incluye la tarea completada.
        let resp = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/subagents/tasks")
                .to_request(),
        )
        .await;
        assert_eq!(resp.status(), StatusCode::OK);
        let b = to_bytes(resp.into_body()).await.expect("to_bytes(resp.into_body()).await must succeed");
        let list: serde_json::Value = serde_json::from_slice(&b).unwrap();
        assert!(list["tasks"]
            .as_array()
            .unwrap()
            .iter()
            .any(|t| t["task_id"] == "async-unknown-agent"));
    }

    // OJO: `#[test]` acá resuelve al macro `actix_web::test` (importado como
    // `test`), que exige `async fn` — por eso va la forma calificada.
    #[actix_web::test]
    async fn task_store_stale_handle_cannot_overwrite_reused_task_id() {
        fn record(task_id: &str) -> AsyncTaskRecord {
            AsyncTaskRecord {
                task_id: task_id.to_string(),
                status: AsyncTaskStatus::Running,
                agent_name: None,
                response: None,
                created_at: "2026-01-01T00:00:00Z".to_string(),
                completed_at: None,
            }
        }

        let mut store = AsyncTaskStore::new();
        let h1 = store.insert(record("reused-id"));
        // El cliente reusó el task_id: el handle viejo queda stale y no
        // puede escribir sobre (ni borrar) el record de la task nueva.
        let h2 = store.insert(record("reused-id"));

        assert!(store.slab.get_mut(h1).is_none());
        store.remove(h1);
        assert!(store.get("reused-id").is_some());

        store.slab.get_mut(h2).unwrap().status = AsyncTaskStatus::Completed;
        assert!(matches!(
            store.get("reused-id").unwrap().status,
            AsyncTaskStatus::Completed
        ));
    }

    /// Alloy 5c: el ciclo queued→running→succeeded de una task async
    /// queda en `.agents/data/agent_fsm_traces.jsonl` con su trace.
    #[actix_web::test]
    async fn agent_fsm_trace_records_dispatch_and_final_state() {
        let task_id = format!("fsm-test-{}", Uuid::new_v4());
        let m = agent_fsm_start(&task_id).expect("BYEBUT_AGENT_FSM default on");
        agent_fsm_finish(Some(m), &task_id, Some("TestAgent"), true);

        let raw = std::fs::read_to_string(agent_fsm_trace_path())
            .expect("agent_fsm_traces.jsonl debe existir tras finish");
        let line = raw
            .lines()
            .rev()
            .find(|l| l.contains(&task_id))
            .expect("línea FSM para el task_id");
        let v: serde_json::Value = serde_json::from_str(line).unwrap();
        assert_eq!(v["machine"], "agent");
        assert_eq!(v["state"], "succeeded");
        assert_eq!(v["agent"], "TestAgent");
        let trace = v["trace"].as_array().unwrap();
        assert_eq!(trace.len(), 2);
        assert_eq!(trace[0]["on"], "dispatch");
        assert_eq!(trace[0]["to"], "running");
        assert_eq!(trace[1]["on"], "succeed");
        assert_eq!(trace[1]["to"], "succeeded");
    }
}
