//! Health check endpoints

use actix_web::{web, HttpResponse, Responder};
use serde::Serialize;
use std::sync::Arc;

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    version: String,
    timestamp: String,
    /// Number of fallback operations performed (indicates degraded system state)
    fallback_count: u64,
    /// Overall system health status
    system_health: String,
}

pub async fn health_check(
    orchestrator: web::Data<Arc<crate::swarm::SwarmOrchestrator>>,
) -> impl Responder {
    let metrics = orchestrator.get_metrics().await;
    let fallback_count = metrics.fallback_used;

    let system_health = if fallback_count > 10 {
        "degraded".to_string()
    } else if fallback_count > 0 {
        "warning".to_string()
    } else {
        "healthy".to_string()
    };

    HttpResponse::Ok().json(HealthResponse {
        status: system_health.clone(),
        version: crate::VERSION.to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        fallback_count,
        system_health,
    })
}

/// Liveness probe: responde 200 sin tocar dependencias ni métricas del
/// orchestrator. Lo usan los monitores de latencia (session:check, speed:bench)
/// — /health es readiness profundo y bajo carga no sirve para forecast.
pub async fn liveness_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "service": "byebut-sidecar",
        "version": crate::VERSION,
    }))
}

pub fn health_routes() -> actix_web::Scope {
    web::scope("/health").route("", web::get().to(health_check))
}
