//! Asset Generator - Bridge to Sovereign Render Engine
//!
//! Handles asset generation via rust-media-sidecar:8083

use crate::services::ServiceBridge;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tracing::{info, error};

#[derive(Error, Debug)]
pub enum AssetGeneratorError {
    #[error("Service bridge error: {0}")]
    ServiceBridgeError(String),

    #[error("Generation failed: {0}")]
    GenerationFailed(String),

    #[error("Media sidecar error: {0}")]
    MediaSidecarError(String),
}

pub type AssetGeneratorResult<T> = Result<T, AssetGeneratorError>;

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetGenerationRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub custom_width: Option<u32>,
    pub custom_height: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetGenerationResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_data: Option<String>,
    pub width: u32,
    pub height: u32,
    pub carbon_footprint_g: f64,
    pub generation_time_ms: u64,
}

/// DPG (Differentiable Procedural Generation) request sent to media-sidecar
#[derive(Debug, Serialize, Deserialize)]
pub struct DPGRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub width: u32,
    pub height: u32,
}

/// Response from media-sidecar DPG engine
#[derive(Debug, Serialize, Deserialize)]
pub struct DPGResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_data: String, // Base64 encoded image data
    pub width: u32,
    pub height: u32,
    pub carbon_footprint_g: f64,
    pub generation_time_ms: u64,
}

pub struct AssetGenerator {
    service_bridge: ServiceBridge,
}

impl AssetGenerator {
    pub fn new(service_bridge: ServiceBridge) -> Self {
        Self { service_bridge }
    }

    pub async fn generate(
        &self,
        request: AssetGenerationRequest,
    ) -> AssetGeneratorResult<AssetGenerationResponse> {
        let width = request.custom_width.unwrap_or(1024);
        let height = request.custom_height.unwrap_or(1024);
        let asset_id = uuid::Uuid::new_v4().to_string();

        info!(
            "[AssetGenerator] Generating asset: prompt='{}', format='{}', quality='{}', {}x{}",
            request.prompt, request.format, request.quality, width, height
        );

        // Build DPG request for media-sidecar:8083
        let dpg_request = DPGRequest {
            prompt: request.prompt.clone(),
            output_type: request.output_type.clone(),
            format: request.format.clone(),
            quality: request.quality.clone(),
            width,
            height,
        };

        // Call media-sidecar DPG engine
        let start_time = std::time::Instant::now();
        match self
            .service_bridge
            .call_service::<DPGRequest, DPGResponse>(
                "rust-media-sidecar",
                "/api/v1/fusion/dpg/generate",
                Some(&dpg_request),
            )
            .await
        {
            Ok(dpg_response) => {
                let generation_time_ms = start_time.elapsed().as_millis() as u64;

                info!(
                    "[AssetGenerator] Asset generated successfully in {}ms. Carbon footprint: {}g",
                    generation_time_ms, dpg_response.carbon_footprint_g
                );

                Ok(AssetGenerationResponse {
                    success: true,
                    asset_id: dpg_response.asset_id,
                    asset_data: Some(dpg_response.asset_data),
                    width: dpg_response.width,
                    height: dpg_response.height,
                    carbon_footprint_g: dpg_response.carbon_footprint_g,
                    generation_time_ms,
                })
            }
            Err(e) => {
                error!(
                    "[AssetGenerator] Failed to generate asset: {}. Returning fallback response.",
                    e
                );

                // FALLBACK: Return placeholder with circuit breaker logic
                let generation_time_ms = start_time.elapsed().as_millis() as u64;

                Ok(AssetGenerationResponse {
                    success: false,
                    asset_id,
                    asset_data: None,
                    width,
                    height,
                    carbon_footprint_g: 0.0,
                    generation_time_ms,
                })
            }
        }
    }
}
