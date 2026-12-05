//! Service Bridge — rust-media-sidecar → rust-autonomous-sidecar.
//!
//! Implementación REAL (2026-11-18): antes era un ejemplo simulado que
//! devolvía `"media_generated": true` sin llamar a nada. Ahora:
//!
//! - `POST /api/v1/orchestrate-media` → `POST {AUTONOMOUS_URL}/api/v1/subagents/execute`
//!   ejecuta un subagente real del orchestrator (:8084) y devuelve su resultado.
//! - `GET /health/with-dependencies` → ping real a /health de :8084 y :8087.
//!
//! Config:
//! - `RUST_AUTONOMOUS_SIDECAR_URL` (default http://127.0.0.1:8084)
//! - `RUST_PREDICTION_SIDECAR_URL` (default http://127.0.0.1:8087)
//! - `SIDECAR_API_KEY` — si está seteada se envía como `X-Sidecar-Key`.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

/// Request para orquestar una tarea compleja
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestrationRequest {
    pub task_type: String,
    pub prompt: String,
    pub context: Option<serde_json::Value>,
    /// Subagente del orchestrator :8084 a ejecutar.
    /// Default: "PlanningAgent".
    pub agent_name: Option<String>,
}

fn autonomous_url() -> String {
    std::env::var("RUST_AUTONOMOUS_SIDECAR_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8084".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn prediction_url() -> String {
    std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn sidecar_key_header() -> Option<(&'static str, String)> {
    std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
        .map(|k| ("X-Sidecar-Key", k))
}

/// Endpoint: rust-media-sidecar delega orquestación a un subagente real
/// de rust-autonomous-sidecar (:8084) vía HTTP.
pub async fn orchestrate_media_generation(req: web::Json<OrchestrationRequest>) -> impl Responder {
    let agent_name = req
        .agent_name
        .clone()
        .unwrap_or_else(|| "PlanningAgent".to_string());
    let url = format!("{}/api/v1/subagents/execute", autonomous_url());

    let mut payload = serde_json::json!({
        "agent_name": agent_name,
        "task_type": req.task_type,
        "parameters": {
            "goal": req.prompt,
            "context": req.context.clone().unwrap_or(serde_json::json!({})),
        },
    });
    // El endpoint :8084 acepta task/context top-level también.
    if let Some(ctx) = &req.context {
        payload["context"] = ctx.clone();
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let mut request = client.post(&url).json(&payload);
    if let Some((name, value)) = sidecar_key_header() {
        request = request.header(name, value);
    }

    match request.send().await {
        Ok(resp) => {
            let status = resp.status();
            match resp.json::<serde_json::Value>().await {
                Ok(body) => {
                    tracing::info!(
                        "[ServiceBridge] orchestrate → {} status={} agent={}",
                        url,
                        status,
                        agent_name
                    );
                    HttpResponse::Ok().json(serde_json::json!({
                        "execution_id": uuid::Uuid::new_v4().to_string(),
                        "status": if status.is_success() { "completed" } else { "upstream_error" },
                        "upstream_status": status.as_u16(),
                        "agent": agent_name,
                        "result": body,
                        "message": "Orquestación delegada a rust-autonomous-sidecar"
                    }))
                }
                Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                    "error": "UPSTREAM_BAD_JSON",
                    "details": e.to_string(),
                })),
            }
        }
        Err(e) => {
            tracing::warn!("[ServiceBridge] orchestrate failed: {}", e);
            HttpResponse::BadGateway().json(serde_json::json!({
                "error": "AUTONOMOUS_SIDECAR_UNREACHABLE",
                "url": url,
                "details": e.to_string(),
            }))
        }
    }
}

async fn ping_health(client: &reqwest::Client, name: &str, base: &str) -> (String, bool, u16) {
    let url = format!("{}/health", base);
    match client.get(&url).send().await {
        Ok(resp) => (
            name.to_string(),
            resp.status().is_success(),
            resp.status().as_u16(),
        ),
        Err(_) => (name.to_string(), false, 0),
    }
}

/// Health check con verificación REAL de dependencias (:8084, :8087).
pub async fn health_with_dependencies() -> impl Responder {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(3))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let auto_base = autonomous_url();
    let pred_base = prediction_url();

    let (a, ap, as_) = ping_health(&client, "rust-autonomous-sidecar", &auto_base).await;
    let (p, pp, ps) = ping_health(&client, "rust-prediction-sidecar", &pred_base).await;

    let deps = vec![
        serde_json::json!({"name": a, "url": format!("{}/health", auto_base), "available": ap, "status": as_}),
        serde_json::json!({"name": p, "url": format!("{}/health", pred_base), "available": pp, "status": ps}),
    ];
    let all_up = ap && pp;

    HttpResponse::Ok().json(serde_json::json!({
        "status": if all_up { "healthy" } else { "degraded" },
        "service": "rust-media-sidecar",
        "version": "0.1.0",
        "dependencies": deps,
    }))
}

/// Registra rutas con paths completos — montar con `.configure()` a nivel App.
pub fn configure_service_bridge_routes(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/api/v1/orchestrate-media",
        web::post().to(orchestrate_media_generation),
    )
    .route(
        "/health/with-dependencies",
        web::get().to(health_with_dependencies),
    );
}
