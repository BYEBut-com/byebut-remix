// src/api/subagents/state.rs
//! Endpoint GET /api/v1/subagents/state
//!
//! Retorna un snapshot del estado interno del sistema de sub‑agentes:
//! tareas activas, suscriptores WebSocket, historial reciente y métricas.

use actix_web::{get, web, HttpResponse};
use crate::autonomous::subagents::state_inspector::take_snapshot;

/// GET /api/v1/subagents/state
/// Devuelve el estado completo del sistema de sub‑agentes.
#[get("/state")]
pub async fn get_state() -> HttpResponse {
    let snapshot = take_snapshot().await;
    HttpResponse::Ok().json(snapshot)
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(get_state);
}
