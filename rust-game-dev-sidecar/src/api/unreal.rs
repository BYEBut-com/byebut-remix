//! Unreal API - Endpoints for Unreal Engine integration

use crate::modules::asset_generator::{AssetGenerationRequest, AssetGenerator};
use crate::services::ServiceBridge;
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
    pub carbon_footprint_g: f64,
    pub generation_time_ms: u64,
    pub error: Option<String>,
}

pub async fn generate_unreal_asset(req: web::Json<UnrealAssetRequest>) -> impl Responder {
    info!("Unreal asset generation request: {:?}", req);

    // Initialize ServiceBridge and AssetGenerator
    let service_bridge = ServiceBridge::new();
    let generator = AssetGenerator::new(service_bridge);

    // Convert to AssetGenerationRequest
    let asset_request = AssetGenerationRequest {
        prompt: req.prompt.clone(),
        output_type: req.output_type.clone(),
        format: req.format.clone(),
        quality: req.quality.clone(),
        custom_width: req.width,
        custom_height: req.height,
        genre: None,
        postprocess: None,
    };

    // Call media-sidecar via AssetGenerator
    match generator.generate(asset_request).await {
        Ok(response) => {
            info!(
                "Unreal asset generated successfully: asset_id={}",
                response.asset_id
            );
            HttpResponse::Ok().json(UnrealAssetResponse {
                success: response.success,
                asset_id: response.asset_id,
                asset_data: response.asset_data,
                width: response.width,
                height: response.height,
                carbon_footprint_g: response.carbon_footprint_g,
                generation_time_ms: response.generation_time_ms,
                error: None,
            })
        }
        Err(e) => {
            let error_msg = e.to_string();
            info!("Unreal asset generation failed: {}", error_msg);
            HttpResponse::InternalServerError().json(UnrealAssetResponse {
                success: false,
                asset_id: uuid::Uuid::new_v4().to_string(),
                asset_data: None,
                width: req.width.unwrap_or(1024),
                height: req.height.unwrap_or(1024),
                carbon_footprint_g: 0.0,
                generation_time_ms: 0,
                error: Some(error_msg),
            })
        }
    }
}

pub fn configure_unreal_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/generate", web::post().to(generate_unreal_asset))
        .route("/status", web::get().to(unreal_status));
}

async fn unreal_status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ready",
        "version": "0.1.0",
        "blueprint_support": true,
        "sequencer_integration": true,
        "supported_output_types": ["image", "video"]
    }))
}
