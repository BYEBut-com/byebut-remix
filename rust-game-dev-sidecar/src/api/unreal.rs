//! Unreal API - Endpoints for Unreal Engine integration

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Deserialize)]
pub struct UnrealAssetRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct UnrealAssetResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_data: Option<String>,
    pub width: u32,
    pub height: u32,
    pub error: Option<String>,
}

pub async fn generate_unreal_asset(
    req: web::Json<UnrealAssetRequest>,
) -> impl Responder {
    info!("Unreal asset generation request: {:?}", req);

    // TODO: Call rust-media-sidecar:8083 via Service Bridge
    HttpResponse::Ok().json(UnrealAssetResponse {
        success: true,
        asset_id: uuid::Uuid::new_v4().to_string(),
        asset_data: None,
        width: req.width.unwrap_or(1024),
        height: req.height.unwrap_or(1024),
        error: None,
    })
}

pub fn configure_unreal_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/generate", web::post().to(generate_unreal_asset))
        .route("/status", web::get().to(unreal_status));
}

async fn unreal_status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ready",
        "version": "0.1.0",
        "blueprint_support": true,
        "sequencer_integration": true
    }))
}
