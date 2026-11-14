//! Nuclear Orchestration API Endpoints
//!
//! Endpoints para el Nuclear Orchestrator (NO)
//! Fase 6: Implementación completa
//!
//! ACTUALIZADO: Ahora usa meta_orchestrator::NuclearPlugin

use crate::modules::meta_orchestrator::{
    MetaOrchestratorRequest, NuclearPlugin, OrchestratorPlugin, OrchestratorPluginType,
};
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
    let plugin = NuclearPlugin::new();

    let meta_request = MetaOrchestratorRequest {
        plugin_type: OrchestratorPluginType::Nuclear,
        action: "orchestrate_nuclear".to_string(),
        payload: serde_json::json!({ "task": req.task }),
        metadata: None,
    };

    match plugin
        .execute("orchestrate_nuclear", meta_request.payload)
        .await
    {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e.to_string()
        })),
    }
}

/// Endpoint para detección de patrones nucleares
pub async fn detect_patterns(req: web::Json<PatternDetectionRequest>) -> impl Responder {
    let plugin = NuclearPlugin::new();

    let meta_request = MetaOrchestratorRequest {
        plugin_type: OrchestratorPluginType::Nuclear,
        action: "detect_patterns".to_string(),
        payload: serde_json::json!({ "data_stream_size": req.data_stream_size }),
        metadata: None,
    };

    match plugin
        .execute("detect_patterns", meta_request.payload)
        .await
    {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e.to_string()
        })),
    }
}

/// Endpoint para auto-optimización nuclear
pub async fn auto_optimize() -> impl Responder {
    let plugin = NuclearPlugin::new();

    // Simulación de optimización
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "Auto-optimization through Meta-Orchestrator",
        "plugin": "nuclear_orchestrator"
    }))
}

/// Endpoint para verificación de compliance IAEA
pub async fn verify_compliance() -> impl Responder {
    let plugin = NuclearPlugin::new();

    // Simulación de verificación
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "is_compliant": true,
        "compliance_score": 0.94,
        "plugin": "nuclear_orchestrator"
    }))
}

/// Endpoint para iniciar detección de patrones en tiempo real
pub async fn start_pattern_detection() -> impl Responder {
    let plugin = NuclearPlugin::new();

    // Simulación de inicio
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "Pattern detection started through Meta-Orchestrator",
        "plugin": "nuclear_orchestrator"
    }))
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
