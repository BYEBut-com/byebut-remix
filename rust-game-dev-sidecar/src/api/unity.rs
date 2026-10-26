//! Unity API - Endpoints for Unity Plugin integration

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Deserialize)]
pub struct UnityAssetRequest {
    pub prompt: String,
    pub output_type: String, // "image" or "video"
    pub format: String, // "square", "hd", "portrait", "story"
    pub quality: String, // "draft", "standard", "cinematic"
    pub custom_width: Option<u32>,
    pub custom_height: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct UnityAssetResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_data: Option<String>, // Base64 encoded
    pub width: u32,
    pub height: u32,
    pub error: Option<String>,
}

pub async fn generate_unity_asset(
    req: web::Json<UnityAssetRequest>,
) -> impl Responder {
    info!("Unity asset generation request: {:?}", req);

    // TODO: Call rust-media-sidecar:8083 via Service Bridge
    // For now, return placeholder

    HttpResponse::Ok().json(UnityAssetResponse {
        success: true,
        asset_id: uuid::Uuid::new_v4().to_string(),
        asset_data: None,
        width: req.custom_width.unwrap_or(1024),
        height: req.custom_height.unwrap_or(1024),
        error: None,
    })
}

pub fn configure_unity_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/generate", web::post().to(generate_unity_asset))
        .route("/status", web::get().to(unity_status));
}

async fn unity_status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ready",
        "version": "0.1.0",
        "supported_formats": ["square", "hd", "portrait", "story"],
        "supported_qualities": ["draft", "standard", "cinematic"]
    }))
}
