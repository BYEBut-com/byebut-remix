//! Media Generation API — Endpoints soberanos de imagen y video
//!
//! POST /api/v1/media/image/generate → bytes PNG reales (FLUX via Pollinations)
//! POST /api/v1/media/video/generate → bytes MP4 reales (h264 via ffmpeg)
//!
//! Diseño:
//! - Imagen: proxy opaco de Pollinations FLUX. El cliente recibe PNG bytes, no URL.
//! - Video: render de frames en Rust + ffmpeg h264. El cliente recibe MP4 bytes.
//! - Ambos sin API key. Sin dependencias externas de modelos.
//! - Content-Type apropiado en la respuesta (image/png, video/mp4).

use actix_web::{web, HttpRequest, HttpResponse};
use serde::{Deserialize, Serialize};
use tracing::{error, info, warn};

use crate::modules::business_context::BusinessSegment;
use crate::modules::media_generation::{
    generate_video,
    pollinations_adapter::PollinationsAdapter,
    provider_adapter::{
        GenerationMode, MediaGenerationRequest, MediaGenerationResult, MediaType, OutputFormat,
        ProviderAdapter, Quality,
    },
    LocalImageGenerator, VideoRequest,
};

// ─────────────────────────────────────────────
// Tipos de request/response
// ─────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct ImageGenRequest {
    pub prompt: String,
    #[serde(default = "default_format")]
    pub format: String, // "square" | "portrait" | "landscape" | "story"
    #[serde(default = "default_quality")]
    pub quality: String, // "standard" | "hd"
    #[serde(default = "default_model")]
    pub model: String, // "flux" | "flux-pro" | "turbo"
    #[serde(default = "default_style")]
    pub style_preset: Option<String>,
}

fn default_format() -> String {
    "square".to_string()
}
fn default_quality() -> String {
    "standard".to_string()
}
fn default_model() -> String {
    "flux".to_string()
}
fn default_style() -> Option<String> {
    Some("marketing".to_string())
}

#[derive(Debug, Deserialize)]
pub struct VideoGenRequest {
    pub prompt: String,
    #[serde(default = "default_duration")]
    pub duration_seconds: u32, // 1–30
    #[serde(default = "default_fps")]
    pub fps: u32, // 8, 15, 24
    #[serde(default = "default_width")]
    pub width: u32,
    #[serde(default = "default_height")]
    pub height: u32,
    #[serde(default)]
    pub creative_mode: bool, // Modo creativo para generar estilos híbridos
    #[serde(default)]
    pub segment: Option<String>, // Segmento de negocio: "families", "enterprise", "healthcare", etc.
}

fn default_duration() -> u32 {
    3
}
fn default_fps() -> u32 {
    15
}
fn default_width() -> u32 {
    854
}
fn default_height() -> u32 {
    480
}

/// Convierte un string de segmento a BusinessSegment enum
fn parse_segment(segment_str: Option<&str>) -> Option<BusinessSegment> {
    match segment_str {
        Some(s) => match s.to_lowercase().as_str() {
            "families" => Some(BusinessSegment::Families),
            "enterprise" => Some(BusinessSegment::Enterprise),
            "healthcare" => Some(BusinessSegment::Healthcare),
            "schools" => Some(BusinessSegment::Schools),
            "government" => Some(BusinessSegment::Government),
            "casino" => Some(BusinessSegment::Casino),
            "retail" => Some(BusinessSegment::Retail),
            "office" => Some(BusinessSegment::Office),
            _ => None, // Segmento inválido
        },
        None => None,
    }
}

#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub details: Option<String>,
}

// ─────────────────────────────────────────────
// POST /api/v1/media/image/generate
// ─────────────────────────────────────────────

/// Genera imagen PNG real usando Pollinations FLUX.
/// Devuelve bytes PNG directos con Content-Type: image/png.
pub async fn generate_image(
    _req: HttpRequest,
    payload: web::Json<ImageGenRequest>,
) -> HttpResponse {
    info!(
        "Image generation request: prompt='{}' format={} quality={} model={}",
        &payload.prompt[..payload.prompt.len().min(80)],
        payload.format,
        payload.quality,
        payload.model,
    );

    // Validaciones básicas
    if payload.prompt.trim().is_empty() {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "prompt cannot be empty".to_string(),
            details: None,
        });
    }
    if payload.prompt.len() > 4000 {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "prompt too long (max 4000 chars)".to_string(),
            details: None,
        });
    }

    // Parsear formato y calidad
    let output_format = match payload.format.as_str() {
        "portrait" => OutputFormat::Portrait,
        "landscape" => OutputFormat::Landscape,
        "story" => OutputFormat::Story,
        _ => OutputFormat::Square,
    };
    let quality = match payload.quality.as_str() {
        "hd" => Quality::HD,
        _ => Quality::Standard,
    };

    // Construir request interno
    let media_request = MediaGenerationRequest {
        id: uuid::Uuid::new_v4(),
        media_type: MediaType::Image,
        mode: GenerationMode::TextToImage,
        prompt: payload.prompt.clone(),
        reference_image: None,
        output_format,
        quality,
        brand_constraints: None,
        style_preset: payload.style_preset.clone(),
        negative_prompt: None,
        num_variations: 1,
    };

    // Selección de provider según `model` (antes se ignoraba):
    // "flux"/"flux-pro"/"turbo" → Pollinations FLUX real (API gratuita,
    // bytes PNG verdaderos); "local" → generador algorítmico soberano.
    // Si Pollinations falla tras sus reintentos, fallback a local — el
    // header X-Provider declara siempre el provider REAL usado.
    let use_pollinations = !payload.model.eq_ignore_ascii_case("local");
    let result: Result<MediaGenerationResult, String> = if use_pollinations {
        let adapter = PollinationsAdapter::new(&payload.model);
        match adapter.generate(&media_request).await {
            Ok(r) => Ok(r),
            Err(poll_err) => {
                warn!(
                    "Pollinations failed ({}), falling back to local generator",
                    poll_err
                );
                LocalImageGenerator::generate(&media_request)
                    .await
                    .map_err(|e| e.to_string())
            }
        }
    } else {
        LocalImageGenerator::generate(&media_request)
            .await
            .map_err(|e| e.to_string())
    };

    match result {
        Ok(result) => {
            info!(
                "Image ready: {} bytes PNG in {}ms via {}",
                result.media_data.len(),
                result.generation_time_ms,
                result.provider
            );

            // Cabeceras de metadatos para el cliente
            // Content-Type según el formato REAL devuelto (Pollinations
            // puede devolver JPEG; el generador local siempre PNG).
            let content_type = match result.format.as_str() {
                "jpeg" | "jpg" => "image/jpeg",
                _ => "image/png",
            };
            HttpResponse::Ok()
                .content_type(content_type)
                .append_header((
                    "X-Generation-Time-Ms",
                    result.generation_time_ms.to_string(),
                ))
                .append_header(("X-Provider", result.provider.clone()))
                .append_header(("X-Model", result.model.clone()))
                .append_header((
                    "X-Resolution",
                    format!("{}x{}", result.width, result.height),
                ))
                .body(result.media_data)
        }
        Err(e) => {
            error!("Image generation failed: {}", e);
            HttpResponse::InternalServerError().json(ErrorResponse {
                error: "Image generation failed".to_string(),
                details: Some(e.to_string()),
            })
        }
    }
}

// ─────────────────────────────────────────────
// POST /api/v1/media/video/generate
// ─────────────────────────────────────────────

/// Genera video MP4 real con h264.
/// Devuelve bytes MP4 directos con Content-Type: video/mp4.
///
/// Internamente:
/// 1. Renderiza frames PNG con la crate `image` (gradientes animados)
/// 2. Codifica con ffmpeg libx264 via subprocess
/// 3. Devuelve MP4 con moov atom al inicio (faststart = listo para streaming)
pub async fn generate_video_endpoint(
    _req: HttpRequest,
    payload: web::Json<VideoGenRequest>,
) -> HttpResponse {
    info!(
        "Video generation request: prompt='{}' {}s @{}fps {}x{} segment={:?}",
        &payload.prompt[..payload.prompt.len().min(80)],
        payload.duration_seconds,
        payload.fps,
        payload.width,
        payload.height,
        payload.segment
    );

    // Validaciones
    if payload.prompt.trim().is_empty() {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "prompt cannot be empty".to_string(),
            details: None,
        });
    }
    if payload.duration_seconds > 30 {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "duration_seconds must be <= 30".to_string(),
            details: None,
        });
    }

    // Parsear segmento
    let segment = parse_segment(payload.segment.as_deref());

    let request = VideoRequest {
        prompt: payload.prompt.clone(),
        duration_seconds: payload.duration_seconds,
        fps: payload.fps,
        width: payload.width,
        height: payload.height,
        quality_preset: None, // usa fps/width/height del payload directamente
        include_audio: false, // audio opt-in, deshabilitado por defecto en endpoint
        creative_mode: payload.creative_mode, // modo creativo para estilos híbridos
        segment,              // segmento de negocio para personalización
    };

    // generate_video usa ffmpeg (subprocess bloqueante + FS IO).
    // Actix-web: usamos actix_web::web::block para no bloquear el thread pool del runtime.
    let result = actix_web::web::block(move || {
        // Crear runtime local dentro del thread bloqueante para ejecutar async
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .map_err(|e| format!("Failed to create tokio runtime: {}", e))
            .and_then(|rt| rt.block_on(generate_video(request)))
    })
    .await;

    match result {
        Ok(Ok(video)) => {
            info!(
                "Video ready: {} bytes MP4 in {}ms ({} frames, {})",
                video.mp4_bytes.len(),
                video.generation_time_ms,
                video.frame_count,
                video.codec,
            );

            // actix-web 4.x: HttpResponseBuilder methods take &mut self -> &mut Self,
            // so the builder must be bound before chaining (a chained expression
            // would borrow a temporary and fail with E0716).
            let mut builder = HttpResponse::Ok();
            builder
                .content_type("video/mp4")
                .append_header((
                    "Content-Disposition",
                    "inline; filename=\"byebut_video.mp4\"",
                ))
                .append_header(("X-Generation-Time-Ms", video.generation_time_ms.to_string()))
                .append_header(("X-Frame-Count", video.frame_count.to_string()))
                .append_header(("X-Codec", video.codec.clone()))
                .append_header(("X-Style", video.style.clone()))
                .append_header(("X-Size-KB", video.size_kb.to_string()))
                .append_header(("X-Resolution", format!("{}x{}", video.width, video.height)))
                .append_header(("X-Has-Audio", video.has_audio.to_string()));

            // Agregar cabecera de modo creativo si está activo
            if payload.creative_mode {
                builder.append_header(("X-Creative-Mode", "true".to_string()));
            }

            // Agregar cabecera de segmento si está presente
            if let Some(ref seg) = payload.segment {
                builder.append_header(("X-Segment", seg.clone()));
            }

            builder.body(video.mp4_bytes)
        }
        Ok(Err(e)) => {
            error!("Video generation failed: {}", e);
            let is_ffmpeg_missing = e.contains("ffmpeg not found") || e.contains("Install with");
            if is_ffmpeg_missing {
                HttpResponse::ServiceUnavailable().json(ErrorResponse {
                    error: "ffmpeg not available".to_string(),
                    details: Some("Install ffmpeg: winget install Gyan.FFmpeg".to_string()),
                })
            } else {
                HttpResponse::InternalServerError().json(ErrorResponse {
                    error: "Video generation failed".to_string(),
                    details: Some(e),
                })
            }
        }
        Err(e) => {
            error!("Task panicked: {}", e);
            HttpResponse::InternalServerError().json(ErrorResponse {
                error: "Internal error".to_string(),
                details: Some(e.to_string()),
            })
        }
    }
}

// ─────────────────────────────────────────────
// GET /api/v1/media/capabilities
// ─────────────────────────────────────────────

#[derive(Serialize)]
pub struct MediaCapabilities {
    pub image: ImageCapabilities,
    pub video: VideoCapabilities,
}

#[derive(Serialize)]
pub struct ImageCapabilities {
    pub provider: String,
    pub models: Vec<String>,
    pub formats: Vec<String>,
    pub qualities: Vec<String>,
    pub max_resolution: String,
    pub api_key_required: bool,
    pub cost_per_image: f64,
}

#[derive(Serialize)]
pub struct VideoCapabilities {
    pub provider: String,
    pub codec: String,
    pub max_duration_seconds: u32,
    pub fps_options: Vec<u32>,
    pub max_resolution: String,
    pub api_key_required: bool,
    pub cost_per_video: f64,
    pub ffmpeg_required: bool,
}

pub async fn get_capabilities(_req: HttpRequest) -> HttpResponse {
    // Verificar si ffmpeg está disponible
    let _ = crate::hidden_command::hidden_command("ffmpeg")
        .arg("-version")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);

    HttpResponse::Ok().json(MediaCapabilities {
        image: ImageCapabilities {
            provider: "Local Algorithmic Generator".to_string(),
            models: vec!["algorithmic".to_string()],
            formats: vec![
                "square".to_string(),
                "portrait".to_string(),
                "landscape".to_string(),
                "story".to_string(),
            ],
            qualities: vec!["standard".to_string(), "hd".to_string()],
            max_resolution: "1920x1920".to_string(),
            api_key_required: false,
            cost_per_image: 0.0,
        },
        video: VideoCapabilities {
            provider: "Rust image crate + ffmpeg h264".to_string(),
            codec: "libx264 (h264)".to_string(),
            max_duration_seconds: 30,
            fps_options: vec![8, 15, 24, 30],
            max_resolution: "1920x1080".to_string(),
            api_key_required: false,
            cost_per_video: 0.0,
            ffmpeg_required: true,
        },
    })
}

// ─────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────

/// Configura las rutas del módulo media bajo /api/v1/media/
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route("/image/generate", web::post().to(generate_image))
        .route("/video/generate", web::post().to(generate_video_endpoint))
        .route("/capabilities", web::get().to(get_capabilities));
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_segment_families() {
        let segment = parse_segment(Some("families"));
        assert!(matches!(segment, Some(BusinessSegment::Families)));
    }

    #[test]
    fn test_parse_segment_enterprise() {
        let segment = parse_segment(Some("enterprise"));
        assert!(matches!(segment, Some(BusinessSegment::Enterprise)));
    }

    #[test]
    fn test_parse_segment_healthcare() {
        let segment = parse_segment(Some("healthcare"));
        assert!(matches!(segment, Some(BusinessSegment::Healthcare)));
    }

    #[test]
    fn test_parse_segment_schools() {
        let segment = parse_segment(Some("schools"));
        assert!(matches!(segment, Some(BusinessSegment::Schools)));
    }

    #[test]
    fn test_parse_segment_government() {
        let segment = parse_segment(Some("government"));
        assert!(matches!(segment, Some(BusinessSegment::Government)));
    }

    #[test]
    fn test_parse_segment_casino() {
        let segment = parse_segment(Some("casino"));
        assert!(matches!(segment, Some(BusinessSegment::Casino)));
    }

    #[test]
    fn test_parse_segment_retail() {
        let segment = parse_segment(Some("retail"));
        assert!(matches!(segment, Some(BusinessSegment::Retail)));
    }

    #[test]
    fn test_parse_segment_office() {
        let segment = parse_segment(Some("office"));
        assert!(matches!(segment, Some(BusinessSegment::Office)));
    }

    #[test]
    fn test_parse_segment_none() {
        let segment = parse_segment(None);
        assert!(segment.is_none());
    }

    #[test]
    fn test_parse_segment_invalid() {
        let segment = parse_segment(Some("invalid_segment"));
        assert!(segment.is_none());
    }

    #[test]
    fn test_parse_segment_case_insensitive() {
        let segment = parse_segment(Some("FAMILIES"));
        assert!(matches!(segment, Some(BusinessSegment::Families)));
    }
}
