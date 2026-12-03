//! Swarm Gate API — expone `swarm_integration` (SWARM_HARNESS +
//! SupabaseTraceSink) que estaba declarado en lib.rs pero nunca
//! inicializado ni consumido (WIRE_IT, 2026-11-18).
//!
//! El harness gatea acciones de agentes por tenant con niveles de
//! autonomía (Off/Shadow/Assisted/Full) y persiste decision traces,
//! desviaciones y correlation IDs en Supabase — audit trail
//! multi-tenant verificable.
//!
//! Rutas bajo `/api/v1/swarm-gate`:
//!   GET  /status                     estado del harness/sink
//!   GET  /autonomy/{tenant_id}       nivel de autonomía actual
//!   POST /autonomy                   {tenant_id, level} setea nivel
//!   POST /dispatch                   simula/ejecuta un dispatch gateado
//!                                    (registra trace en Supabase)
//!
//! Requiere `init_swarm_harness(pool)` en startup — sin eso los
//! endpoints responden `initialized:false`.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

use crate::swarm_integration;

/// GET /api/v1/swarm-gate/status
pub async fn status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "initialized": swarm_integration::get_harness().is_some(),
        "sink_ready": swarm_integration::get_sink().is_some(),
    }))
}

/// GET /api/v1/swarm-gate/autonomy/{tenant_id}
pub async fn get_autonomy(path: web::Path<String>) -> impl Responder {
    let tenant_id = path.into_inner();
    let level = swarm_integration::get_tenant_autonomy(&tenant_id);
    HttpResponse::Ok().json(serde_json::json!({
        "tenant_id": tenant_id,
        "autonomy": level,
    }))
}

#[derive(Debug, Deserialize)]
pub struct SetAutonomyRequest {
    pub tenant_id: String,
    pub level: swarm_harness::AutonomyLevel,
}

/// POST /api/v1/swarm-gate/autonomy
pub async fn set_autonomy(req: web::Json<SetAutonomyRequest>) -> impl Responder {
    if !swarm_integration::get_harness().is_some() {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "SWARM_HARNESS_NOT_INITIALIZED",
            "hint": "init_swarm_harness(pool) no corrió en startup (DB degradada?)"
        }));
    }
    swarm_integration::set_tenant_autonomy(&req.tenant_id, req.level);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "set",
        "tenant_id": req.tenant_id,
        "autonomy": req.level,
    }))
}

#[derive(Debug, Deserialize)]
pub struct DispatchRequest {
    pub tenant_id: String,
    pub correlation_id: Option<String>,
    pub agent: Option<swarm_harness::SwarmAgent>,
    pub action: String,
    pub meta: Option<std::collections::HashMap<String, String>>,
    pub payload_bytes_len: Option<u64>,
    pub learning_delta: Option<f64>,
    pub explanation: Option<String>,
}

/// POST /api/v1/swarm-gate/dispatch — pasa una acción por el gate del
/// harness: decide Observe/RecordOnly/NeedsApproval/Execute/Block según
/// autonomía del tenant + rate limits, y persiste el trace en Supabase.
pub async fn dispatch(req: web::Json<DispatchRequest>) -> impl Responder {
    if req.tenant_id.trim().is_empty() || req.action.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_DISPATCH",
            "constraints": "tenant_id y action son requeridos"
        }));
    }
    let correlation_id = req
        .correlation_id
        .clone()
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let decision = swarm_integration::before_dispatch_hook(
        &req.tenant_id,
        &correlation_id,
        req.agent,
        &req.action,
        req.meta.clone().unwrap_or_default(),
        req.payload_bytes_len.unwrap_or(0),
        req.learning_delta,
        req.explanation.as_deref().unwrap_or(""),
    );
    HttpResponse::Ok().json(serde_json::json!({
        "correlation_id": correlation_id,
        "tenant_id": req.tenant_id,
        "decision": format!("{:?}", decision),
        "allows_side_effect": decision.allows_side_effect(),
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/swarm-gate")
            .route("/status", web::get().to(status))
            .route("/autonomy/{tenant_id}", web::get().to(get_autonomy))
            .route("/autonomy", web::post().to(set_autonomy))
            .route("/dispatch", web::post().to(dispatch)),
    );
}
