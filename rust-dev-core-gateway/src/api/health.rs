// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Health Handler

use crate::proxy::ProxyState;
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Serialize, Deserialize)]
pub struct GatewayHealthResponse {
    pub service: String,
    pub status: String,
    pub version: String,
    pub port: u16,
    pub uptime_secs: u64,
}

pub async fn health_handler(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    let uptime = data.started_at.elapsed().as_secs();
    HttpResponse::Ok().json(GatewayHealthResponse {
        service: "rust-dev-core-gateway".to_string(),
        status: "healthy".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        port: data.config.port,
        uptime_secs: uptime,
    })
}

pub async fn ready_handler() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({ "ready": true }))
}

pub async fn live_handler() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({ "live": true }))
}
