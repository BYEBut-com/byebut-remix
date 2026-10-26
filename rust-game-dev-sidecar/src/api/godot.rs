//! Godot API - Endpoints for Godot Engine integration

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Deserialize)]
pub struct GodotAssetRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
}

#[derive(Debug, Serialize)]
pub struct GodotAssetResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_data: Option<String>,
    pub error: Option<String>,
}

pub async fn generate_godot_asset(
    req: web::Json<GodotAssetRequest>,
) -> impl Responder {
    info!("Godot asset generation request: {:?}", req);

    HttpResponse::Ok().json(GodotAssetResponse {
        success: true,
        asset_id: uuid::Uuid::new_v4().to_string(),
        asset_data: None,
        error: None,
    })
}

pub fn configure_godot_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/generate", web::post().to(generate_godot_asset))
        .route("/status", web::get().to(godot_status));
}

async fn godot_status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ready",
        "version": "0.1.0",
        "gdscript_support": true
    }))
}
