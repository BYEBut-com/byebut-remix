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
use actix_web::{middleware, web, App, HttpResponse, HttpServer};
use serde::{Deserialize, Serialize};
use std::env;
use std::sync::Arc;
use uuid::Uuid;

use rust_autonomous_sidecar::carbon::CarbonEngine;
use rust_autonomous_sidecar::subagents::{SubagentOrchestrator, Task};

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

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;

static TOTAL_REQUESTS: AtomicU64 = AtomicU64::new(0);
static TOTAL_EXECUTION_TIME_MS: AtomicU64 = AtomicU64::new(0);
static CACHE_HITS: AtomicU64 = AtomicU64::new(0);
static CACHE_MISSES: AtomicU64 = AtomicU64::new(0);
static START_TIME: OnceLock<i64> = OnceLock::new();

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
}

async fn get_metrics() -> HttpResponse {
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
        .unwrap_or_else(|| num_cpus::get());

    let blocking_threads = std::env::var("TOKIO_BLOCKING_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| worker_threads * 4);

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

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-autonomous-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        subagents_count: SubagentOrchestrator::new().list_agents().len(),
        dataset_examples: rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
    })
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "alive",
        "service": "rust-autonomous-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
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
    let agents = SubagentOrchestrator::new().list_agents();
    HttpResponse::Ok().json(AgentsListResponse {
        count: agents.len(),
        agents,
    })
}

#[derive(Serialize)]
struct CapabilitiesResponse {
    capabilities: serde_json::Value,
}

async fn get_capabilities() -> HttpResponse {
    let agents = SubagentOrchestrator::new().list_agents();
    HttpResponse::Ok().json(CapabilitiesResponse {
        capabilities: serde_json::json!({
            "autonomous": agents,
        }),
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
}

#[derive(Debug, Serialize)]
struct AgentExecutionResponse {
    success: bool,
    task_id: String,
    agent_name: String,
    result: serde_json::Value,
    execution_time_ms: u64,
    error: Option<String>,
    error_code: Option<&'static str>,
}

async fn execute_agent(payload: web::Json<AgentExecutionRequest>) -> HttpResponse {
    let task_type = payload
        .task_type
        .clone()
        .or_else(|| payload.task.clone())
        .unwrap_or_else(|| "workflow".to_string());

    let task_id = payload
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let task = Task {
        task_id: task_id.clone(),
        task_type: task_type.clone(),
        parameters: payload
            .parameters
            .clone()
            .unwrap_or_default()
            .into_iter()
            .collect(),
        context: payload
            .context
            .as_ref()
            .map(|ctx| ctx.clone().into_iter().collect()),
    };

    // Fase 2: Scalability - Habilitar caché Redis si REDIS_URL está configurado
    let orchestrator = if env::var("REDIS_URL").is_ok() {
        match SubagentOrchestrator::with_cache().await {
            Ok(orch) => {
                tracing::info!("Redis cache enabled for autonomous sidecar");
                orch
            }
            Err(e) => {
                tracing::warn!(
                    "Failed to initialize Redis cache, proceeding without cache: {}",
                    e
                );
                SubagentOrchestrator::new()
            }
        }
    } else {
        SubagentOrchestrator::new()
    };

    let requested_agent = payload
        .agent_name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty());

    let result = orchestrator.execute_for_agent(&task, requested_agent).await;
    let agent_not_registered = result
        .error
        .as_deref()
        .is_some_and(|error| error.contains("is not registered in orchestrator"));

    // Fase 3: Performance - Actualizar métricas
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(result.execution_time_ms, Ordering::Relaxed);

    let response = AgentExecutionResponse {
        success: result.success,
        task_id: result.task_id,
        agent_name: result.agent_name,
        result: result.result,
        execution_time_ms: result.execution_time_ms,
        error: result.error,
        error_code: if result.success {
            None
        } else if agent_not_registered {
            Some("AGENT_NOT_REGISTERED")
        } else {
            Some("EXECUTION_FAILED")
        },
    };

    let status = if result.success {
        actix_web::http::StatusCode::OK
    } else if agent_not_registered {
        actix_web::http::StatusCode::NOT_FOUND
    } else {
        actix_web::http::StatusCode::INTERNAL_SERVER_ERROR
    };

    HttpResponse::build(status).json(response)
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

async fn dataset_info() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "examples": rust_autonomous_sidecar::subagents::predictions::canonical_dataset_len(),
        "self_generated": rust_autonomous_sidecar::subagents::self_training::self_generated_count(),
        "source_fingerprint": rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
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
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(secs));
        loop {
            interval.tick().await;
            let fp = rust_autonomous_sidecar::subagents::predictions::canonical_source_fingerprint();
            if fp != last_fp {
                match rust_autonomous_sidecar::subagents::predictions::reload_canonical_dataset()
                {
                    Ok(n) => {
                        tracing::info!("Canonical dataset auto-reloaded: {} examples", n);
                        last_fp = fp;
                    }
                    Err(e) => tracing::warn!("Dataset auto-reload failed: {}", e),
                }
            }
        }
    });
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
        _ => None,
    }
}

async fn execute_engine(
    engine: web::Path<String>,
    mut payload: web::Json<AgentExecutionRequest>,
) -> HttpResponse {
    let Some(agent) = engine_agent_name(&engine) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "success": false,
            "error": format!("Engine '{}' desconocido. Válidos: diana, spark, omni-test, nexus, chronos, guardian", engine),
            "error_code": "ENGINE_NOT_FOUND",
        }));
    };
    if payload.agent_name.is_none() {
        payload.agent_name = Some(agent.to_string());
    }
    if payload.task_type.is_none() && payload.task.is_none() {
        payload.task_type = Some(engine.to_string());
    }
    execute_agent(payload).await
}

// ─── Main ─────────────────────────────────────────────────────────────

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();

    // Load environment variables
    dotenvy::dotenv().ok();

    let host = env::var("HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match env::var("RUST_AUTONOMOUS_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);

    // Fase 2: Scalability - Optimizar Tokio runtime
    let threads = env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| num_cpus::get()); // Usar todos los cores por defecto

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
    // Precarga inicial para que /health reporte dataset_examples de inmediato.
    match rust_autonomous_sidecar::subagents::predictions::reload_canonical_dataset() {
        Ok(n) => tracing::info!("Canonical dataset loaded at startup: {} examples", n),
        Err(e) => tracing::warn!("Canonical dataset preload failed (se reintentará en el primer tick): {}", e),
    }
    spawn_dataset_refresher();

    HttpServer::new(|| {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            // Rutas canónicas v1
            .route("/api/v1/autonomous/agents", web::get().to(list_agents))
            .route("/api/v1/autonomous/execute", web::post().to(execute_agent))
            .route(
                "/api/v1/autonomous/capabilities",
                web::get().to(get_capabilities),
            )
            .route("/api/v1/autonomous/dataset", web::get().to(dataset_info))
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
            // Alias de subagentes para Gateway proxy (/api/v1/subagents/*)
            .route("/api/v1/subagents/agents", web::get().to(list_agents))
            .route("/api/v1/subagents/execute", web::post().to(execute_agent))
            .route(
                "/api/v1/subagents/capabilities",
                web::get().to(get_capabilities),
            )
            .route("/api/v1/subagents/dataset", web::get().to(dataset_info))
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
            // Compatibilidad legacy
            .route("/api/agent/capabilities", web::get().to(get_capabilities))
            .route("/metrics", web::get().to(get_metrics)) // Fase 3: Performance metrics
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

    #[actix_web::test]
    async fn health_and_agent_registry_report_only_executable_agents() {
        let health = health_check().await;
        let health_body = to_bytes(health.into_body()).await.unwrap();
        let health_json: serde_json::Value = serde_json::from_slice(&health_body).unwrap();

        let agents = list_agents().await;
        let agents_body = to_bytes(agents.into_body()).await.unwrap();
        let agents_json: serde_json::Value = serde_json::from_slice(&agents_body).unwrap();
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
        assert_eq!(registered_agents.len(), 12);
        assert!(registered_agents
            .iter()
            .any(|name| name == "AutoDiscoveryAgent"));
        assert!(!registered_agents.iter().any(|name| name == "WorkflowAgent"));
    }

    #[actix_web::test]
    async fn liveness_reports_only_process_availability() {
        let response = liveness_check().await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.unwrap();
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

        let body = to_bytes(response.into_body()).await.unwrap();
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

        let body = to_bytes(response.into_body()).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["success"], false);
        assert_eq!(json["task_id"], "unknown-task");
        assert_eq!(json["agent_name"], "WorkflowAgent");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
        assert!(json["error"]
            .as_str()
            .unwrap()
            .contains("not registered in orchestrator"));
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

        let body = to_bytes(response.into_body()).await.unwrap();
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
                    "agent_name": "WorkflowAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = to_bytes(response.into_body()).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["agent_name"], "WorkflowAgent");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
    }
}
