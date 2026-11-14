//! Asset Generator - Bridge to Sovereign Render Engine
//!
//! Llama a rust-media-sidecar:8083:
//! - images → POST /api/v1/media/generate-image (BSRE/Sovereign Render)
//! - videos → POST /api/v1/media/generate-video
//!
//! Devuelve asset_data como base64 crudo (sin prefijo data:) + metadata.
//! carbon_footprint_g es una ESTIMACIÓN por tiempo de CPU (ver
//! estimate_carbon_g) — el sidecar de media no reporta huella real todavía.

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
    /// Proveniencia de la estimación: "media-sidecar" si el número vino del
    /// media-sidecar:8083, "game-dev-estimate" si se calculó local.
    #[serde(default)]
    pub carbon_source: String,
    pub generation_time_ms: u64,
}

// --- Contratos reales de rust-media-sidecar:8083 ---

#[derive(Debug, Serialize)]
struct MediaImageRequest {
    prompt: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    provider: Option<String>,
    size: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    style: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MediaImageResponse {
    id: String,
    status: String,
    image_base64: Option<String>,
    execution_time_ms: u64,
    /// Estimación de CO₂e reportada por el media-sidecar (cpu_time_estimate).
    #[serde(default)]
    carbon_footprint_g: Option<f64>,
    #[serde(default)]
    carbon_source: Option<String>,
}

#[derive(Debug, Serialize)]
struct MediaVideoRequest {
    prompt: String,
    duration_seconds: u32,
    fps: u32,
    resolution: String,
    creative_mode: bool,
}

#[derive(Debug, Deserialize)]
struct MediaVideoResponse {
    id: String,
    status: String,
    video_base64: Option<String>,
    execution_time_ms: u64,
    #[serde(default)]
    carbon_footprint_g: Option<f64>,
    #[serde(default)]
    carbon_source: Option<String>,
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
        let is_video = request.output_type.eq_ignore_ascii_case("video");
        info!(
            "[AssetGenerator] Generating {}: prompt='{}', format='{}', quality='{}'",
            request.output_type, request.prompt, request.format, request.quality
        );

        let start_time = std::time::Instant::now();
        let result = if is_video {
            self.generate_video(&request).await
        } else {
            self.generate_image(&request).await
        };
        let elapsed_ms = start_time.elapsed().as_millis() as u64;

        match result {
            Ok((asset_id, asset_data, width, height, media_carbon)) => {
                info!(
                    "[AssetGenerator] Asset generated in {}ms. asset_id={}",
                    elapsed_ms, asset_id
                );
                // Proveniencia honesta: si el media-sidecar reportó su
                // estimación, la usamos y declaramos la fuente; si no,
                // caemos a la estimación local por CPU time.
                let (carbon_footprint_g, carbon_source) = match media_carbon {
                    Some((g, src)) => (g, format!("media-sidecar:{}", src)),
                    None => (estimate_carbon_g(elapsed_ms), "game-dev-estimate".to_string()),
                };
                Ok(AssetGenerationResponse {
                    success: true,
                    asset_id,
                    asset_data: Some(asset_data),
                    width,
                    height,
                    carbon_footprint_g,
                    carbon_source,
                    generation_time_ms: elapsed_ms,
                })
            }
            Err(e) => {
                error!("[AssetGenerator] Generation failed: {}", e);
                Ok(AssetGenerationResponse {
                    success: false,
                    asset_id: uuid::Uuid::new_v4().to_string(),
                    asset_data: None,
                    width: request.custom_width.unwrap_or(1024),
                    height: request.custom_height.unwrap_or(1024),
                    carbon_footprint_g: 0.0,
                    carbon_source: "none".to_string(),
                    generation_time_ms: elapsed_ms,
                })
            }
        }
    }

    /// Devuelve (asset_id, asset_data_b64, width, height, carbon).
    /// `carbon` es Some((g, source)) si el media-sidecar lo reportó.
    async fn generate_image(
        &self,
        request: &AssetGenerationRequest,
    ) -> AssetGeneratorResult<(String, String, u32, u32, Option<(f64, String)>)> {
        let (width, height) = image_dims(request);
        let media_req = MediaImageRequest {
            prompt: request.prompt.clone(),
            provider: Some("sovereign".to_string()),
            size: format!("{}x{}", width, height),
            style: Some(request.quality.clone()),
        };

        let resp: MediaImageResponse = self
            .service_bridge
            .call_service(
                "rust-media-sidecar",
                "/api/v1/media/generate-image",
                Some(&media_req),
            )
            .await
            .map_err(|e| AssetGeneratorError::ServiceBridgeError(e.to_string()))?;

        if resp.status != "completed" {
            return Err(AssetGeneratorError::GenerationFailed(format!(
                "media-sidecar status={}",
                resp.status
            )));
        }

        let b64 = resp
            .image_base64
            .ok_or_else(|| AssetGeneratorError::GenerationFailed("sin image_base64".into()))?;
        let raw = strip_data_url(&b64);
        let carbon = resp
            .carbon_footprint_g
            .zip(resp.carbon_source)
            .map(|(g, s)| (g, s));
        Ok((resp.id, raw, width, height, carbon))
    }

    async fn generate_video(
        &self,
        request: &AssetGenerationRequest,
    ) -> AssetGeneratorResult<(String, String, u32, u32, Option<(f64, String)>)> {
        let media_req = MediaVideoRequest {
            prompt: request.prompt.clone(),
            duration_seconds: 5,
            fps: 24,
            resolution: video_resolution(&request.quality),
            creative_mode: request.quality == "cinematic",
        };

        let resp: MediaVideoResponse = self
            .service_bridge
            .call_service(
                "rust-media-sidecar",
                "/api/v1/media/generate-video",
                Some(&media_req),
            )
            .await
            .map_err(|e| AssetGeneratorError::ServiceBridgeError(e.to_string()))?;

        if resp.status != "completed" {
            return Err(AssetGeneratorError::GenerationFailed(format!(
                "media-sidecar status={}",
                resp.status
            )));
        }

        let b64 = resp
            .video_base64
            .ok_or_else(|| AssetGeneratorError::GenerationFailed("sin video_base64".into()))?;
        let raw = strip_data_url(&b64);
        // Dimensiones de video no las reporta el endpoint; usar las pedidas.
        let (w, h) = image_dims(request);
        let carbon = resp
            .carbon_footprint_g
            .zip(resp.carbon_source)
            .map(|(g, s)| (g, s));
        Ok((resp.id, raw, w, h, carbon))
    }
}

/// Dimensiones objetivo: custom > mapa de format.
fn image_dims(request: &AssetGenerationRequest) -> (u32, u32) {
    if let (Some(w), Some(h)) = (request.custom_width, request.custom_height) {
        return (w, h);
    }
    match request.format.as_str() {
        "hd" => (1024, 1024),
        "portrait" => (768, 1024),
        "story" => (540, 960),
        _ => (512, 512), // square, custom sin dims, default
    }
}

fn video_resolution(quality: &str) -> String {
    match quality {
        "cinematic" => "1080p".to_string(),
        "standard" => "720p".to_string(),
        _ => "draft".to_string(),
    }
}

/// Quita el prefijo "data:<mime>;base64," si viene como data URL.
fn strip_data_url(b64: &str) -> String {
    if let Some(idx) = b64.find("base64,") {
        b64[idx + 7..].to_string()
    } else {
        b64.to_string()
    }
}

/// Estimación de CO₂ por tiempo de CPU: 65W × 0.4 kg CO₂e/kWh.
/// ~0.0072 g por segundo de cómputo local. Documentado como estimación —
/// el media-sidecar no reporta huella real (eso llega con CAG/ESG).
fn estimate_carbon_g(elapsed_ms: u64) -> f64 {
    let seconds = elapsed_ms as f64 / 1000.0;
    seconds * 65.0 * (0.4 / 3_600_000.0) * 1000.0 // J→kWh→kg→g
}
