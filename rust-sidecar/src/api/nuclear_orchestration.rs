//! Nuclear Orchestration API Endpoints
//!
//! Endpoints para el Nuclear Orchestrator (NO)
//! Fase 6: Implementación completa
//!
//! ACTUALIZADO: Usa un NuclearPlugin compartido (estado real de tareas/patrones
//! entre requests). Los endpoints que no tienen motor de análisis real
//! (auto-optimize, verify-compliance, start-pattern-detection, detect-patterns)
//! devuelven 503 honesto en vez de fabricar resultados.

use crate::modules::meta_orchestrator::{
    MetaOrchestratorRequest, NuclearPlugin, OrchestratorPlugin, OrchestratorPluginType,
};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::{Arc, OnceLock};

/// Plugin nuclear compartido — una sola instancia para que las tareas y
/// patrones detectados persistan entre requests (antes se creaba uno nuevo
/// por request y el estado se perdía).
fn nuclear_plugin() -> Arc<NuclearPlugin> {
    static PLUGIN: OnceLock<Arc<NuclearPlugin>> = OnceLock::new();
    PLUGIN
        .get_or_init(|| Arc::new(NuclearPlugin::new()))
        .clone()
}

fn not_implemented(endpoint: &str) -> HttpResponse {
    HttpResponse::ServiceUnavailable().json(serde_json::json!({
        "status": "error",
        "error": "not_implemented",
        "message": format!(
            "{} no tiene motor de análisis real en el monolito; no se devuelven resultados simulados",
            endpoint
        )
    }))
}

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

/// Endpoint para orquestación nuclear — registra tarea real en el plugin compartido.
pub async fn orchestrate_nuclear(req: web::Json<NuclearOrchestrationRequest>) -> impl Responder {
    let plugin = nuclear_plugin();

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

/// Estado real del plugin nuclear (tareas activas, patrones, health check).
pub async fn nuclear_status() -> impl Responder {
    let plugin = nuclear_plugin();
    let state = plugin.get_state().await;
    let healthy = plugin.health_check().await.unwrap_or(false);

    match state {
        Ok(data) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "healthy": healthy,
            "state": data,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e.to_string()
        })),
    }
}

/// Detección de patrones — no hay motor de análisis real; honesto.
pub async fn detect_patterns(req: web::Json<PatternDetectionRequest>) -> impl Responder {
    let _ = req;
    not_implemented("detect-patterns")
}

/// Endpoint para auto-optimización nuclear — no implementado realmente.
pub async fn auto_optimize() -> impl Responder {
    not_implemented("auto-optimize")
}

/// Endpoint para verificación de compliance IAEA — no implementado realmente.
pub async fn verify_compliance() -> impl Responder {
    not_implemented("verify-compliance")
}

/// Endpoint para iniciar detección de patrones en tiempo real — no implementado.
pub async fn start_pattern_detection() -> impl Responder {
    not_implemented("start-pattern-detection")
}

/// Configurar rutas de orquestación nuclear
pub fn configure_nuclear_orchestration_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/status", web::get().to(nuclear_status))
        .route("/orchestrate", web::post().to(orchestrate_nuclear))
        .route("/detect-patterns", web::post().to(detect_patterns))
        .route("/auto-optimize", web::post().to(auto_optimize))
        .route("/verify-compliance", web::post().to(verify_compliance))
        .route(
            "/start-pattern-detection",
            web::post().to(start_pattern_detection),
        );
}
