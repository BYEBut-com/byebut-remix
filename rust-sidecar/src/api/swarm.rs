//! Actix-web API endpoints for Swarm inspection, autonomy control, multi-tenant isolation, and event dispatching.
//!
//! ## Endpoints
//! - GET  /api/swarm/status               → Agent statuses & system health
//! - GET  /api/swarm/metrics              → Real-time latency & throughput
//! - GET  /api/swarm/decisions            → Tenant-isolated recent decision log
//! - POST /api/swarm/dispatch             → Dispatch event to swarm (supports X-Tenant-ID)
//! - GET  /api/swarm/autonomy             → Current autonomy level
//! - POST /api/swarm/autonomy             → Change autonomy level
//! - GET  /api/swarm/learning             → Learned thresholds + weekly summary
//! - POST /api/swarm/decisions/{id}/approve  → Approve pending decision (Assisted mode)
//! - POST /api/swarm/decisions/{id}/feedback → Submit 1-5 star user feedback  [NEW Iter.3]

use actix_web::{web, HttpRequest, HttpResponse, Responder, Scope};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::nervio_swarm_interceptor::NervioSwarmInterceptor;
use crate::swarm::{
    types::{FeedbackType, SwarmAutonomyConfig, UserFeedback, DEFAULT_TENANT_ID},
    AgentDecision, AgentRole, AutonomyLevel, MessagePriority, SwarmMessage, SwarmMessagePayload,
    SwarmOrchestrator,
};

// ─────────────────────────────────────────────────────────────────────────────
// Request / Response types
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct DispatchEventRequest {
    pub event_type: String,
    pub tenant_id: Option<String>,
    pub user_id: Option<String>,
    pub device_id: Option<String>,
    pub action: Option<String>,
    pub burnout_index: Option<f64>,
    pub stress_level: Option<String>,
    pub co2_kg: Option<f64>,
    pub source_ip: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct DispatchEventResponse {
    pub status: String,
    pub tenant_id: String,
    pub correlation_id: String,
    pub decisions_made: usize,
    pub decisions: Vec<AgentDecision>,
    pub autonomy_level: String,
}

#[derive(Debug, Deserialize)]
pub struct SetAutonomyLevelRequest {
    pub level: String,
}

#[derive(Debug, Serialize)]
pub struct AutonomyLevelResponse {
    pub level: String,
    pub description: String,
    pub requires_encryption_key: bool,
    pub auto_executes: bool,
}

#[derive(Debug, Deserialize)]
pub struct SetAutonomyConfigRequest {
    /// Global default autonomy level
    pub global_level: String,
    /// Optional time windows for global autonomy
    #[serde(default)]
    pub time_windows: Vec<serde_json::Value>,
    /// Optional agent-specific overrides
    #[serde(default)]
    pub agent_overrides: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Serialize)]
pub struct AutonomyConfigResponse {
    pub global_level: String,
    pub time_windows: Vec<serde_json::Value>,
    pub agent_overrides: std::collections::HashMap<String, serde_json::Value>,
}

#[derive(Debug, Deserialize)]
pub struct SubmitFeedbackRequest {
    /// Explicit 1 to 5 star rating
    pub rating: u8,
    pub comment: Option<String>,
    /// Device ID for contextual learning
    pub device_id: Option<String>,
    /// Decision type for contextual learning
    pub decision_type: Option<String>,
}

// Helper to extract Tenant-ID from header or default
fn extract_tenant_id(req: &HttpRequest) -> String {
    if let Some(val) = req.headers().get("X-Tenant-ID") {
        if let Ok(s) = val.to_str() {
            if !s.trim().is_empty() {
                return s.trim().to_string();
            }
        }
    }
    DEFAULT_TENANT_ID.to_string()
}

// ─────────────────────────────────────────────────────────────────────────────
// Endpoints
// ─────────────────────────────────────────────────────────────────────────────

/// GET /api/swarm/status
pub async fn get_swarm_status(orchestrator: web::Data<Arc<SwarmOrchestrator>>) -> impl Responder {
    let statuses = orchestrator.get_agents_status().await;
    let level = orchestrator.get_autonomy_level().await;
    let circuit_statuses = orchestrator.get_circuit_breaker_statuses().await;
    let open_circuits = orchestrator.get_open_circuits_count().await;
    let metrics = orchestrator.get_metrics().await;
    let fallback_count = metrics.fallback_used;

    let overall_status = if open_circuits > 0 || fallback_count > 10 {
        "degraded"
    } else if fallback_count > 0 {
        "warning"
    } else {
        "healthy"
    };

    HttpResponse::Ok().json(serde_json::json!({
        "status": overall_status,
        "autonomy_level": level.to_string(),
        "active_agents": statuses.len(),
        "open_circuits": open_circuits,
        "fallback_count": fallback_count,
        "agents": statuses,
        "circuit_breakers": circuit_statuses,
    }))
}

/// GET /api/swarm/metrics
pub async fn get_swarm_metrics(orchestrator: web::Data<Arc<SwarmOrchestrator>>) -> impl Responder {
    let metrics = orchestrator.get_metrics().await;
    HttpResponse::Ok().json(metrics)
}

/// GET /api/swarm/decisions (Multi-tenant isolated)
pub async fn get_swarm_decisions(
    req: HttpRequest,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
) -> impl Responder {
    let tenant_id = extract_tenant_id(&req);
    let decisions = orchestrator
        .get_recent_decisions_tenant(&tenant_id, 50)
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "tenant_id": tenant_id,
        "total": decisions.len(),
        "decisions": decisions,
    }))
}

/// POST /api/swarm/dispatch
pub async fn dispatch_swarm_event(
    http_req: HttpRequest,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    interceptor: Option<web::Data<Arc<NervioSwarmInterceptor>>>,
    req: web::Json<DispatchEventRequest>,
) -> impl Responder {
    let tenant_id = req
        .tenant_id
        .clone()
        .unwrap_or_else(|| extract_tenant_id(&http_req));

    let payload = match req.event_type.as_str() {
        "curfew_check" => SwarmMessagePayload::CurfewCheck {
            user_id: req
                .user_id
                .clone()
                .unwrap_or_else(|| "anon-user".to_string()),
            device_id: req
                .device_id
                .clone()
                .unwrap_or_else(|| "device-001".to_string()),
            timestamp: chrono::Utc::now().to_rfc3339(),
            requested_action: req
                .action
                .clone()
                .unwrap_or_else(|| "app_launch".to_string()),
        },
        "sentiment_alert" => SwarmMessagePayload::SentimentAlert {
            user_id: req
                .user_id
                .clone()
                .unwrap_or_else(|| "anon-user".to_string()),
            device_id: req
                .device_id
                .clone()
                .unwrap_or_else(|| "device-001".to_string()),
            burnout_index: req.burnout_index.unwrap_or(0.82),
            stress_level: req
                .stress_level
                .clone()
                .unwrap_or_else(|| "high".to_string()),
            trigger_context: "Overtime screen usage detected".to_string(),
        },
        "co2_alert" => SwarmMessagePayload::CarbonAlert {
            device_id: req
                .device_id
                .clone()
                .unwrap_or_else(|| "device-001".to_string()),
            co2_kg: req.co2_kg.unwrap_or(1.45),
            recommendation: "Reduce HD streaming quality during peak hours".to_string(),
            decision_context: None,
        },
        "security_anomaly" => SwarmMessagePayload::SecurityAnomaly {
            source_ip: req
                .source_ip
                .clone()
                .unwrap_or_else(|| "192.168.1.100".to_string()),
            event_type: "rapid_auth_failure".to_string(),
            severity: "high".to_string(),
        },
        _ => SwarmMessagePayload::Heartbeat {
            sender: AgentRole::Orchestrator,
            timestamp: 0,
        },
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload)
        .with_tenant(&tenant_id)
        .with_priority(MessagePriority::High);

    let correlation_id = msg.correlation_id.0.clone();
    let level = orchestrator.get_autonomy_level().await;
    let decisions = if let Some(ref inter) = interceptor {
        inter.dispatch(msg).await
    } else {
        orchestrator.dispatch(msg).await
    };

    HttpResponse::Ok().json(DispatchEventResponse {
        status: "dispatched".to_string(),
        tenant_id,
        correlation_id,
        decisions_made: decisions.len(),
        decisions,
        autonomy_level: level.to_string(),
    })
}

/// GET /api/swarm/autonomy
pub async fn get_autonomy_level(orchestrator: web::Data<Arc<SwarmOrchestrator>>) -> impl Responder {
    let config = orchestrator.get_autonomy_config().await;
    HttpResponse::Ok().json(AutonomyConfigResponse {
        global_level: config.global_level.to_string(),
        time_windows: config
            .time_windows
            .into_iter()
            .map(|w| serde_json::to_value(w).unwrap_or(serde_json::Value::Null))
            .collect(),
        agent_overrides: config
            .agent_overrides
            .into_iter()
            .map(|(k, v)| {
                (
                    k,
                    serde_json::to_value(v).unwrap_or(serde_json::Value::Null),
                )
            })
            .collect(),
    })
}

/// POST /api/swarm/autonomy
pub async fn set_autonomy_level(
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    req: web::Json<SetAutonomyLevelRequest>,
) -> impl Responder {
    // For backward compatibility, handle simple level string
    let level = match req.level.to_lowercase().as_str() {
        "off" => AutonomyLevel::Off,
        "shadow" => AutonomyLevel::Shadow,
        "assisted" => AutonomyLevel::Assisted,
        "full" => AutonomyLevel::Full,
        other => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("Invalid autonomy level: '{}'. Valid values: off, shadow, assisted, full.", other)
            }));
        }
    };

    match orchestrator.set_autonomy_level(level).await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "updated",
            "level": level.to_string(),
            "message": format!("Autonomy level set to '{}'.", level),
        })),
        Err(e) => HttpResponse::Forbidden().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

/// POST /api/swarm/autonomy/config (new endpoint for rich configuration)
pub async fn set_autonomy_config(
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    req: web::Json<SetAutonomyConfigRequest>,
) -> impl Responder {
    use crate::swarm::types::{AgentAutonomyConfig, TimeWindow};

    // Parse global level
    let global_level = match req.global_level.parse::<AutonomyLevel>() {
        Ok(level) => level,
        Err(()) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("Invalid global autonomy level: '{}'. Valid values: off, shadow, assisted, full.", req.global_level)
            }));
        }
    };

    // Parse time windows
    let mut time_windows = Vec::new();
    for window_value in &req.time_windows {
        if let Ok(window) = serde_json::from_value::<TimeWindow>(window_value.clone()) {
            time_windows.push(window);
        } else {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "Invalid time window format. Expected: {\"start\": \"HH:MM\", \"end\": \"HH:MM\", \"level\": \"off|shadow|assisted|full\"}"
            }));
        }
    }

    // Parse agent overrides
    let mut agent_overrides = std::collections::HashMap::new();
    for (agent_role, override_value) in &req.agent_overrides {
        // Try to parse as simple fixed level first
        if let Some(level_str) = override_value.as_str() {
            if let Ok(level) = level_str.parse::<AutonomyLevel>() {
                agent_overrides.insert(agent_role.clone(), AgentAutonomyConfig::Fixed { level });
                continue;
            }
        }

        // Try to parse as time-based config
        if let Ok(config) = serde_json::from_value::<AgentAutonomyConfig>(override_value.clone()) {
            agent_overrides.insert(agent_role.clone(), config);
        } else {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("Invalid agent override format for '{}'. Use either a string level or a time-based config object.", agent_role)
            }));
        }
    }

    let config = SwarmAutonomyConfig {
        global_level,
        time_windows,
        agent_overrides,
    };

    match orchestrator.set_autonomy_config(config).await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "updated",
            "message": "Autonomy configuration updated successfully.",
        })),
        Err(e) => HttpResponse::Forbidden().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

/// GET /api/swarm/learning
pub async fn get_learning_state(
    http_req: HttpRequest,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
) -> impl Responder {
    let tenant_id = extract_tenant_id(&http_req);
    let thresholds = orchestrator.get_learned_thresholds_tenant(&tenant_id).await;
    HttpResponse::Ok().json(serde_json::json!({
        "tenant_id": tenant_id,
        "thresholds": thresholds.thresholds,
        "total_observations": thresholds.total_observations,
        "last_adjusted_at": thresholds.last_adjusted_at,
        "weekly_summary": thresholds.weekly_summary.unwrap_or_else(|| {
            "No hay ajustes registrados aún. Se necesitan al menos 10 observaciones.".to_string()
        }),
    }))
}

/// POST /api/swarm/decisions/{id}/approve
pub async fn approve_decision(
    http_req: HttpRequest,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    path: web::Path<String>,
) -> impl Responder {
    let decision_id = path.into_inner();
    let tenant_id = extract_tenant_id(&http_req);
    let approved = orchestrator
        .approve_decision_tenant(&tenant_id, &decision_id)
        .await;

    if approved {
        HttpResponse::Ok().json(serde_json::json!({
            "status": "approved",
            "tenant_id": tenant_id,
            "decision_id": decision_id,
            "was_executed": true,
        }))
    } else {
        HttpResponse::NotFound().json(serde_json::json!({
            "error": format!(
                "Decision '{}' not found for tenant '{}', already approved, or expired (TTL: 60 min).",
                decision_id, tenant_id
            ),
        }))
    }
}

/// POST /api/swarm/decisions/{id}/feedback (Iteration 3 Addition)
pub async fn submit_decision_feedback(
    http_req: HttpRequest,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    path: web::Path<String>,
    req: web::Json<SubmitFeedbackRequest>,
) -> impl Responder {
    let decision_id = path.into_inner();
    let tenant_id = extract_tenant_id(&http_req);

    if req.rating < 1 || req.rating > 5 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Rating must be between 1 and 5 stars."
        }));
    }

    let feedback = UserFeedback {
        decision_id: decision_id.clone(),
        tenant_id: tenant_id.clone(),
        agent_role: AgentRole::Sentiment,
        feedback: FeedbackType::ExplicitRating(req.rating),
        comment: req.comment.clone(),
        timestamp_ms: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64,
        device_id: req.device_id.clone(),
        decision_type: req.decision_type.clone(),
    };

    // Broadcast feedback event to swarm (LearningAgent will process it)
    let payload = SwarmMessagePayload::UserFeedbackReceived(feedback);
    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload).with_tenant(&tenant_id);
    orchestrator.dispatch(msg).await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "feedback_recorded",
        "tenant_id": tenant_id,
        "decision_id": decision_id,
        "rating": req.rating,
    }))
}

// ─────────────────────────────────────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────────────────────────────────────

pub fn swarm_routes() -> Scope {
    web::scope("/swarm")
        .route("/status", web::get().to(get_swarm_status))
        .route("/metrics", web::get().to(get_swarm_metrics))
        .route("/decisions", web::get().to(get_swarm_decisions))
        .route("/dispatch", web::post().to(dispatch_swarm_event))
        .route("/autonomy", web::get().to(get_autonomy_level))
        .route("/autonomy", web::post().to(set_autonomy_level))
        .route("/autonomy/config", web::post().to(set_autonomy_config))
        .route("/learning", web::get().to(get_learning_state))
        .route("/decisions/{id}/approve", web::post().to(approve_decision))
        .route(
            "/decisions/{id}/feedback",
            web::post().to(submit_decision_feedback),
        )
        // ── Nervio meta-coordinator endpoints ────────────────────────────────
        .route("/nervio/audit", web::get().to(get_nervio_audit))
        .route("/nervio/handoff", web::get().to(get_nervio_handoff))
        .route("/nervio/replay", web::post().to(replay_nervio_events))
        .route(
            "/nervio/conflicts",
            web::get().to(get_nervio_conflict_stats),
        )
        .route("/nervio/event", web::post().to(post_nervio_event))
        .route("/nervio/metrics", web::get().to(get_nervio_metrics))
}

// ─────────────────────────────────────────────────────────────────────────────
// Nervio meta-coordinator handlers
// ─────────────────────────────────────────────────────────────────────────────

use crate::nervio_bridge::NervioBridge;

#[derive(Debug, Deserialize)]
pub struct NervioAuditQuery {
    pub limit: Option<usize>,
    pub kind_filter: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct NervioReplayRequest {
    pub from_ts: Option<String>,
    pub to_ts: Option<String>,
    pub agent_filter: Option<String>,
}

/// GET /api/swarm/nervio/audit
///
/// Devuelve los últimos N eventos Nervio-Swarm del events.jsonl.
/// Incluye eventos de dispatch_start y decisiones auditadas.
pub async fn get_nervio_audit(
    nervio: web::Data<Arc<NervioBridge>>,
    query: web::Query<NervioAuditQuery>,
) -> impl Responder {
    let limit = query.limit.unwrap_or(50).min(500);
    let kind_filter = query.kind_filter.as_deref();

    let events = nervio.get_recent_events(limit, kind_filter).await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "total": events.len(),
        "limit": limit,
        "events": events,
    }))
}

/// GET /api/swarm/nervio/handoff
///
/// Devuelve el estado actual del handoff Nervio-Swarm:
/// número de eventos, tareas abiertas, último evento procesado.
pub async fn get_nervio_handoff(nervio: web::Data<Arc<NervioBridge>>) -> impl Responder {
    let handoff = nervio.get_handoff().await;
    let detail = nervio.get_handoff_detail().await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "handoff": handoff,
        "detail": detail,
    }))
}

/// POST /api/swarm/nervio/replay
///
/// Devuelve eventos Nervio del rango de tiempo especificado para replay.
/// Los eventos son el registro nativo Nervio — mismos datos que se persisten.
pub async fn replay_nervio_events(
    nervio: web::Data<Arc<NervioBridge>>,
    body: web::Json<NervioReplayRequest>,
) -> impl Responder {
    let events = nervio
        .get_events_for_replay(
            body.from_ts.as_deref(),
            body.to_ts.as_deref(),
            body.agent_filter.as_deref(),
        )
        .await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "replay_count": events.len(),
        "from_ts": body.from_ts,
        "to_ts": body.to_ts,
        "agent_filter": body.agent_filter,
        "events": events,
    }))
}

/// GET /api/swarm/nervio/conflicts
///
/// Devuelve estadísticas de predicciones de conflictos del interceptor.
/// Los conflictos se detectan en tiempo real — este endpoint muestra
/// los eventos de tipo "swarm:decision" con conflict=true.
pub async fn get_nervio_conflict_stats(nervio: web::Data<Arc<NervioBridge>>) -> impl Responder {
    // Filtramos eventos de decisión con conflictos del log
    let conflict_events = nervio.get_recent_events(200, Some("swarm:decision")).await;

    let conflict_count = conflict_events
        .iter()
        .filter(|ev| {
            ev.get("note")
                .and_then(|n| n.as_str())
                .map(|note| note.contains("\"conflict\":true"))
                .unwrap_or(false)
        })
        .count();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "total_decisions_audited": conflict_events.len(),
        "decisions_with_conflicts": conflict_count,
        "conflict_rate": if conflict_events.is_empty() { 0.0 } else {
            conflict_count as f64 / conflict_events.len() as f64
        },
    }))
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/swarm/nervio/event — emisión genérica de eventos Nervio
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct NervioEventRequest {
    /// Célula emisora. Default `hook:api` (bypassea ownership, no conflictos).
    /// Usar el id de una célula de `.nervio/nervio.toml` para ownership real.
    pub from: Option<String>,
    /// Tipo de evento: boot|write_intent|implement|adjust|cell_done|commit|
    /// test|cell_ask|override|growth|pulse|custom:<nombre>. Default adjust.
    pub kind: Option<String>,
    pub task: Option<String>,
    #[serde(default)]
    pub paths: Vec<String>,
    #[serde(default)]
    pub units: Vec<String>,
    pub note: Option<String>,
}

/// Mapea el string de kind al `nervio::EventKind`. Acepta los nombres de
/// `as_str()` y alias cortos; `custom:<x>` y desconocidos → `Custom`.
fn parse_nervio_event_kind(s: &str) -> nervio::EventKind {
    use nervio::EventKind::*;
    match s {
        "boot" => Boot,
        "write_intent" | "intent" => WriteIntent,
        "implement" => Implement,
        "adjust" => Adjust,
        "cell_done" | "done" => CellDone,
        "commit" => Commit,
        "test" => Test,
        "cell_ask" | "ask" => CellAsk,
        "override" => Override,
        "growth" => Growth,
        "pulse" => Pulse,
        other if other.starts_with("custom:") => Custom(other[7..].to_string()),
        other => Custom(other.to_string()),
    }
}

/// POST /api/swarm/nervio/event
///
/// Punto de entrada único para que agentes/servicios externos emitan
/// eventos al sistema nervioso. Devuelve las decisiones de la médula
/// (`admit`/`reject`/`serialize`/`parallelize`/...) para que callers con
/// gate (ej. `nervio_hook` del sidecar autónomo) puedan bloquear.
pub async fn post_nervio_event(
    nervio: web::Data<Arc<NervioBridge>>,
    body: web::Json<NervioEventRequest>,
) -> impl Responder {
    let from = body.from.clone().unwrap_or_else(|| "hook:api".to_string());
    let kind = parse_nervio_event_kind(body.kind.as_deref().unwrap_or("adjust"));
    let mut ev = nervio::Event::new(from, kind);
    if let Some(t) = &body.task {
        ev = ev.with_task(t.clone());
    }
    if !body.paths.is_empty() {
        ev = ev.with_paths(body.paths.clone());
    }
    if !body.units.is_empty() {
        ev = ev.with_units(body.units.clone());
    }
    if let Some(n) = &body.note {
        ev = ev.with_note(n.clone());
    }

    match nervio.emit_event_with_decisions(ev).await {
        Ok(decisions) => {
            let serialized: Vec<serde_json::Value> = decisions
                .iter()
                .map(|d| {
                    serde_json::json!({
                        "kind": d.reflex.kind(),
                        "reasons": d.reasons,
                        "event_id": d.event_id,
                        "ts": d.ts,
                    })
                })
                .collect();
            HttpResponse::Ok().json(serde_json::json!({
                "status": "ok",
                "decisions": serialized,
            }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

/// GET /api/swarm/nervio/metrics
///
/// Agregador de métricas sobre `.nervio/events.jsonl` + `decisions.jsonl`:
/// velocidad (series horaria), efectividad (admit/reject, success rate del
/// enjambre), eficiencia (rework: intents repetidos, fallos) y cobertura
/// del gate (implements vs write_intents). Todo desde disco — nada estimado.
pub async fn get_nervio_metrics(nervio: web::Data<Arc<NervioBridge>>) -> impl Responder {
    let (events_path, decisions_path) = nervio.log_paths();
    let metrics = crate::nervio_metrics::compute_metrics(&events_path, &decisions_path);
    HttpResponse::Ok().json(metrics)
}
