//! Asset Generator - Bridge to Sovereign Render Engine
//!
//! Llama a rust-media-sidecar:8083:
//! - images → POST /api/v1/media/generate-image (BSRE/Sovereign Render)
//! - videos → POST /api/v1/media/generate-video
//! - postproceso → POST /api/v1/media/postprocess (asset-forge, si se
//!   piden ops — explícitas vía `postprocess` o advisory vía `genre`
//!   playbook, ver docs/ASSET_FORGE.md y docs/GAME_GENRE_PLAYBOOKS.md)
//!
//! Devuelve asset_data como base64 crudo (sin prefijo data:) + metadata.
//! carbon_footprint_g es una ESTIMACIÓN por tiempo de CPU (ver
//! estimate_carbon_g) — el sidecar de media no reporta huella real todavía.

use crate::modules::genre_playbook;
use crate::services::ServiceBridge;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tracing::{error, info, warn};

#[derive(Error, Debug)]
pub enum AssetGeneratorError {
    #[error("Service bridge error: {0}")]
    ServiceBridgeError(String),

    #[error("Generation failed: {0}")]
    GenerationFailed(String),
}

pub type AssetGeneratorResult<T> = Result<T, AssetGeneratorError>;

/// Op de postproceso determinista — espejo del contrato de
/// `rust-media-sidecar` `POST /api/v1/media/postprocess`
/// (docs/ASSET_FORGE.md). Mismo JSON en ambos lados.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum PostOp {
    ChromaKey {
        /// "#RRGGBB" o "green"|"magenta". Default media-side: "#00FF00".
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<String>,
        /// Distancia euclídea RGB máxima para keyear. Default 60.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        tolerance: Option<u32>,
        /// Descontamina spill del color key en bordes. Default true.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        despill: Option<bool>,
    },
    Trim,
    Resize {
        width: u32,
        height: u32,
        /// "exact" (default) | "contain" | "cover"
        #[serde(default, skip_serializing_if = "Option::is_none")]
        fit: Option<String>,
    },
    /// Terminal: devuelve `cells` en vez de imagen única.
    SliceGrid {
        cols: u32,
        rows: u32,
        /// Recorta alpha de cada celda. Default false.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        trim_cells: Option<bool>,
    },
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetGenerationRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub custom_width: Option<u32>,
    pub custom_height: Option<u32>,
    /// Género del juego — si no hay `postprocess` explícito, el playbook
    /// del género (docs/GAME_GENRE_PLAYBOOKS.md → genre_playbook.rs)
    /// aporta ops advisory deterministas.
    #[serde(default)]
    pub genre: Option<String>,
    /// Ops de postproceso explícitas (tienen prioridad sobre el playbook).
    #[serde(default)]
    pub postprocess: Option<Vec<PostOp>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostprocessCellMeta {
    pub index: usize,
    pub col: u32,
    pub row: u32,
    pub width: u32,
    pub height: u32,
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
    /// Ops de postproceso aplicadas (proveniencia replayable, ASSET_FORGE).
    #[serde(default)]
    pub ops_applied: Vec<String>,
    /// Solo cuando la pipeline termina en slice_grid: PNGs por celda.
    #[serde(default)]
    pub cells: Option<Vec<String>>,
    #[serde(default)]
    pub cells_meta: Option<Vec<PostprocessCellMeta>>,
    /// Postproceso falló pero el asset crudo se devolvió igual
    /// (solo posible con ops advisory del playbook; ops explícitas
    /// propagan el error y success=false).
    #[serde(default)]
    pub postprocess_error: Option<String>,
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
    #[serde(default)]
    carbon_footprint_g: Option<f64>,
    #[serde(default)]
    carbon_source: Option<String>,
}

#[derive(Debug, Serialize)]
struct PostprocessCall {
    image_base64: String,
    ops: Vec<PostOp>,
}

#[derive(Debug, Deserialize)]
struct PostprocessResponse {
    #[serde(default)]
    success: bool,
    #[serde(default)]
    width: u32,
    #[serde(default)]
    height: u32,
    image_base64: Option<String>,
    cells: Option<Vec<String>>,
    cells_meta: Option<Vec<PostprocessCellMeta>>,
    #[serde(default)]
    ops_applied: Vec<String>,
    #[serde(default)]
    error: Option<String>,
}

/// Resultado del paso de postproceso dentro de `generate`.
struct PostprocessOutcome {
    asset_data: Option<String>,
    width: u32,
    height: u32,
    ops_applied: Vec<String>,
    cells: Option<Vec<String>>,
    cells_meta: Option<Vec<PostprocessCellMeta>>,
    postprocess_error: Option<String>,
}

fn passthrough_outcome(
    asset_data: String,
    width: u32,
    height: u32,
    postprocess_error: Option<String>,
) -> PostprocessOutcome {
    PostprocessOutcome {
        asset_data: Some(asset_data),
        width,
        height,
        ops_applied: Vec::new(),
        cells: None,
        cells_meta: None,
        postprocess_error,
    }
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
                // Asset-forge: postproceso determinista sobre el asset crudo.
                let pp = self
                    .maybe_postprocess(&request, asset_data, width, height, is_video)
                    .await?;
                // Proveniencia honesta: si el media-sidecar reportó su
                // estimación, la usamos y declaramos la fuente; si no,
                // caemos a la estimación local por CPU time.
                let (carbon_footprint_g, carbon_source) = match media_carbon {
                    Some((g, src)) => (g, format!("media-sidecar:{}", src)),
                    None => (
                        estimate_carbon_g(elapsed_ms),
                        "game-dev-estimate".to_string(),
                    ),
                };
                Ok(AssetGenerationResponse {
                    success: true,
                    asset_id,
                    asset_data: pp.asset_data,
                    width: pp.width,
                    height: pp.height,
                    carbon_footprint_g,
                    carbon_source,
                    generation_time_ms: elapsed_ms,
                    ops_applied: pp.ops_applied,
                    cells: pp.cells,
                    cells_meta: pp.cells_meta,
                    postprocess_error: pp.postprocess_error,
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
                    ops_applied: Vec::new(),
                    cells: None,
                    cells_meta: None,
                    postprocess_error: None,
                })
            }
        }
    }

    /// Decide y ejecuta el postproceso. Prioridad: `postprocess` explícito
    /// > playbook del `genre`. Sin ops → passthrough.
    ///
    /// Política de fallos (honesta):
    /// - Ops EXPLÍCITAS: si el postproceso falla, la generación entera
    ///   falla — el caller pidió un pipeline determinista y romperlo en
    ///   silencio viola el contrato del forge.
    /// - Ops ADVISORY (playbook): si falla (ej. media-sidecar viejo sin la
    ///   ruta), se devuelve el asset crudo con `postprocess_error` —
    ///   nunca se pierde un asset generado por un extra opcional.
    async fn maybe_postprocess(
        &self,
        request: &AssetGenerationRequest,
        asset_data: String,
        width: u32,
        height: u32,
        is_video: bool,
    ) -> AssetGeneratorResult<PostprocessOutcome> {
        if is_video {
            return Ok(passthrough_outcome(asset_data, width, height, None));
        }
        let explicit = request.postprocess.clone();
        let is_explicit = explicit.as_ref().map(|o| !o.is_empty()).unwrap_or(false);
        let ops = match (&explicit, &request.genre) {
            (Some(ops), _) if !ops.is_empty() => ops.clone(),
            (_, Some(g)) => genre_playbook::recommended_ops(g),
            _ => Vec::new(),
        };
        if ops.is_empty() {
            return Ok(passthrough_outcome(asset_data, width, height, None));
        }

        let call = PostprocessCall {
            image_base64: asset_data,
            ops,
        };
        let resp: PostprocessResponse = match self
            .service_bridge
            .call_service(
                "rust-media-sidecar",
                "/api/v1/media/postprocess",
                Some(&call),
            )
            .await
        {
            Ok(r) => r,
            Err(e) => {
                let msg = format!("postprocess falló: {}", e);
                if is_explicit {
                    return Err(AssetGeneratorError::GenerationFailed(msg));
                }
                warn!("[AssetGenerator] {}", msg);
                return Ok(passthrough_outcome(
                    call.image_base64,
                    width,
                    height,
                    Some(msg),
                ));
            }
        };
        if !resp.success {
            let msg = resp
                .error
                .clone()
                .unwrap_or_else(|| "postprocess success=false".to_string());
            if is_explicit {
                return Err(AssetGeneratorError::GenerationFailed(msg));
            }
            warn!("[AssetGenerator] postprocess advisory falló: {}", msg);
            return Ok(passthrough_outcome(
                call.image_base64,
                width,
                height,
                Some(msg),
            ));
        }

        Ok(PostprocessOutcome {
            asset_data: resp.image_base64,
            width: resp.width,
            height: resp.height,
            ops_applied: resp.ops_applied,
            cells: resp.cells,
            cells_meta: resp.cells_meta,
            postprocess_error: None,
        })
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
        let carbon = resp.carbon_footprint_g.zip(resp.carbon_source);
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
        let carbon = resp.carbon_footprint_g.zip(resp.carbon_source);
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
