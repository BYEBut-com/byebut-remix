//! Assets API - General asset generation endpoints

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct AssetGenerationRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub engine: String, // "unity", "unreal", "godot"
}

#[derive(Debug, Serialize)]
pub struct AssetGenerationResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_url: Option<String>,
    pub metadata: Option<AssetMetadata>,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AssetMetadata {
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub size_bytes: u64,
    pub carbon_footprint_g: f64,
}

pub async fn generate_asset(
    _req: web::Json<AssetGenerationRequest>,
) -> impl Responder {
    HttpResponse::NotImplemented().json(serde_json::json!({
        "error": "ASSET_GENERATION_NOT_IMPLEMENTED",
        "message": "Asset generation is not available in this sidecar yet."
    }))
}

pub async fn get_asset(asset_id: web::Path<String>) -> impl Responder {
    let asset_id = asset_id.into_inner();
    HttpResponse::NotImplemented().json(serde_json::json!({
        "error": "ASSET_STORAGE_NOT_IMPLEMENTED",
        "asset_id": asset_id,
        "message": "Asset storage is not available in this sidecar yet."
    }))
}

pub fn configure_assets_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/generate", web::post().to(generate_asset))
        .route("/{asset_id}", web::get().to(get_asset))
        .route("/formats", web::get().to(supported_formats));
}

async fn supported_formats() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "formats": ["square", "hd", "portrait", "story", "custom"],
        "output_types": ["image", "video"],
        "qualities": ["draft", "standard", "cinematic"]
    }))
}
