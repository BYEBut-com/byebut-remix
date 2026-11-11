//! Meta-Orchestrator API — expone el hub de orquestación unificada.
//!
//! Antes de este módulo, `MetaOrchestrator` se inicializaba en 5 sidecars
//! y se registraba como `app_data` pero NINGÚN handler lo invocaba:
//! la "fusión de 5 orquestadores" era código inalcanzable.
//!
//! Rutas (bajo `/api/v1/meta-orchestrator`):
//! - POST /execute  — ejecuta una acción en un plugin (user_flow, ai,
//!   biological_recovery, blockchain, drp)
//! - GET  /plugins  — lista plugins registrados con estado
//! - GET  /health   — health check de los 5 plugins
//! - GET  /stats    — contadores del orchestrator

use actix_web::{web, HttpResponse, Responder};
use rust_shared_modules::meta_orchestrator::{
    MetaOrchestrator, MetaOrchestratorRequest, OrchestratorPluginType,
};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct ExecuteRequest {
    /// "user_flow" | "ai" | "biological_recovery" | "blockchain" | "drp"
    pub plugin_type: String,
    pub action: String,
    #[serde(default)]
    pub payload: serde_json::Value,
    #[serde(default)]
    pub metadata: Option<HashMap<String, String>>,
}

fn parse_plugin_type(raw: &str) -> Option<OrchestratorPluginType> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "user_flow" | "userflow" | "user-flow" => Some(OrchestratorPluginType::UserFlow),
        "ai" | "ai_orchestrator" => Some(OrchestratorPluginType::Ai),
        "biological_recovery" | "biological" | "bio" => {
            Some(OrchestratorPluginType::BiologicalRecovery)
        }
        "blockchain" | "chain" | "l1" => Some(OrchestratorPluginType::Blockchain),
        "drp" | "disaster_recovery" => Some(OrchestratorPluginType::Drp),
        _ => None,
    }
}

async fn execute_action(
    req: web::Json<ExecuteRequest>,
    orchestrator: web::Data<Arc<MetaOrchestrator>>,
) -> impl Responder {
    let plugin_type = match parse_plugin_type(&req.plugin_type) {
        Some(t) => t,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "error": format!(
                    "plugin_type inválido: '{}'. Válidos: user_flow, ai, biological_recovery, blockchain, drp",
                    req.plugin_type
                ),
            }))
        }
    };

    let mut request = MetaOrchestratorRequest::new(
        plugin_type,
        req.action.clone(),
        req.payload.clone(),
    );
    request.metadata = req.metadata.clone();

    let response = orchestrator.execute(request).await;
    HttpResponse::Ok().json(response)
}

async fn list_plugins(
    orchestrator: web::Data<Arc<MetaOrchestrator>>,
) -> impl Responder {
    match orchestrator.list_plugins().await {
        Ok(plugins) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "plugins": plugins,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

async fn health_check(
    orchestrator: web::Data<Arc<MetaOrchestrator>>,
) -> impl Responder {
    match orchestrator.health_check_all().await {
        Ok(health) => {
            let healthy = health.values().filter(|&&h| h).count();
            HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "healthy_plugins": healthy,
                "total_plugins": health.len(),
                "plugins": health.iter().map(|(t, h)| {
                    serde_json::json!({ "plugin_type": t.as_str(), "healthy": h })
                }).collect::<Vec<_>>(),
            }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
        })),
    }
}

async fn stats(orchestrator: web::Data<Arc<MetaOrchestrator>>) -> impl Responder {
    let stats = orchestrator.get_stats().await;
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "stats": stats,
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/meta-orchestrator")
            .route("/execute", web::post().to(execute_action))
            .route("/plugins", web::get().to(list_plugins))
            .route("/health", web::get().to(health_check))
            .route("/stats", web::get().to(stats)),
    );
}
