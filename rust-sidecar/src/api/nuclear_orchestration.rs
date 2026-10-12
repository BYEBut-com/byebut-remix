//! Nuclear Orchestration API Endpoints
//!
//! Endpoints para el Nuclear Orchestrator (NO)
//! Fase 6: Implementación completa

use crate::modules::nuclear_orchestrator::NuclearOrchestrator;
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

/// Orquestación nuclear request
#[derive(Debug, Deserialize)]
pub struct NuclearOrchestrationRequest {
    pub task: String,
}

/// Detección de patrones request
#[derive(Debug, Deserialize)]
pub struct PatternDetectionRequest {
    pub data_stream_size: u32,
}

/// Endpoint para orquestación nuclear
pub async fn orchestrate_nuclear(req: web::Json<NuclearOrchestrationRequest>) -> impl Responder {
    let no = NuclearOrchestrator::default();

    match no.orchestrate_nuclear(&req.task).await {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para detección de patrones nucleares
pub async fn detect_patterns(req: web::Json<PatternDetectionRequest>) -> impl Responder {
    let no = NuclearOrchestrator::default();

    // Simular data stream
    let data_stream = vec![0u8; req.data_stream_size as usize];

    match no.detect_nuclear_patterns(&data_stream).await {
        Ok(patterns) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "patterns_detected": patterns.len(),
            "patterns": patterns
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para auto-optimización nuclear
pub async fn auto_optimize() -> impl Responder {
    let no = NuclearOrchestrator::default();

    match no.auto_optimize_nuclear().await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para verificación de compliance IAEA
pub async fn verify_compliance() -> impl Responder {
    let no = NuclearOrchestrator::default();

    match no.verify_iaea_compliance().await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para iniciar detección de patrones en tiempo real
pub async fn start_pattern_detection() -> impl Responder {
    let no = NuclearOrchestrator::default();

    match no.start_pattern_detection().await {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "message": "Pattern detection started in real-time"
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Configurar rutas de orquestación nuclear
pub fn configure_nuclear_orchestration_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/orchestrate", web::post().to(orchestrate_nuclear))
        .route("/detect-patterns", web::post().to(detect_patterns))
        .route("/auto-optimize", web::post().to(auto_optimize))
        .route("/verify-compliance", web::post().to(verify_compliance))
        .route(
            "/start-pattern-detection",
            web::post().to(start_pattern_detection),
        );
}
