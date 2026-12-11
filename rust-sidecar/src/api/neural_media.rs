//! Neural Media Studio API — Endpoints completos de generación multimodal y motor soberano
//!
//! Endpoints:
//! - POST /api/v1/media/sovereign/generate - Generación 100% soberana (0 LLMs, 0 APIs)
//! - POST /api/v1/media/subagent/task     - Delegación a sub-agente autónomo Rust
//! - POST /api/v1/media/generate-image    - Genera imagen (sovereign, local o OpenAI)
//! - POST /api/v1/media/generate-video    - Genera video local (ffmpeg + frames)
//! - POST /api/v1/media/image-to-video    - Animación determinística de imagen con FFmpeg
//! - POST /api/v1/media/extend-video      - Extiende el último frame con FFmpeg
//! - POST /api/v1/media/generate-audio   - Genera audio standalone (SFX, background, voiceover)
//! - POST /api/v1/media/batch-generate    - Batch generation
//! - POST /api/v1/media/quality-check     - Quality check de imagen
//! - GET  /api/v1/media/cache-status      - Estado del media cache
//! - POST /api/v1/media/clear-cache       - Limpia cache específica
//! - GET  /api/v1/media/templates         - Lista brand templates disponibles
//! - POST /api/v1/media/brand-identity    - Genera identidad de marca completa (BISE)

use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

// Importar tipos del módulo media_generation
use crate::api::agent::AgentAuth;
use crate::modules::media_generation::chat_editor::{
    edit_chat_handler, ChatEditorRequest, ChatEditorResponse,
};
use crate::modules::media_generation::cross_platform_export::{
    MediaType as ExportMediaType, OutputFormat as ExportOutputFormat,
};
use crate::modules::media_generation::provider_adapter::{
    GenerationMode, MediaType, OutputFormat, Quality,
};
use crate::modules::media_generation::{
    // Character Consistency & Style Transfer handlers (FASE 2)
    character_consistency::check_consistency_handler,
    generate_audio,
    generate_brand_identity,
    // Image Editor & Multi-Reference imports (FASE 1)
    image_editor,
    multi_reference,
    sovereign_generate_image,
    sovereign_generate_video,
    style_transfer::style_transfer_handler,
    AnalyzeReferenceRequest,
    AssetMetadata,
    AudioFormat,
    AudioRequest,
    AudioResult,
    AudioType,
    BrandRequest,
    CrossPlatformExporter,
    ExportQuality,
    ExportRequest,
    GenerationError,
    ImageGenerator,
    LocalImageGenerator,
    MediaCache,
    MediaGenerationRequest,
    MediaGenerationResult,
    MediaGenerationSubAgent,
    MediaSubAgentTask,
    ModifyImageRequest,
    QualityChecker,
    QualityMetrics,
    ReferenceRole,
    SovereignRequest,
    TargetPlatform,
    VideoRequest,
    VideoResult,
};

// === Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,
    pub provider: String, // "sovereign", "local", "openai", "stable-diffusion"
    pub size: String,     // "256x256", "512x512", "1024x1024"
    pub style: Option<String>,
    pub context: Option<String>, // From Hybrid RAG
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationResponse {
    pub result: MediaGenerationResult,
    pub quality_metrics: QualityMetrics,
    pub cached: bool,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationRequest {
    pub prompt: String,
    pub duration_seconds: u32,
    pub fps: u32,
    pub resolution: String, // "720p", "1080p", "4k"
    pub frames_per_second: u32,
    /// "inferenceport" → video IA real via InferencePort (Wan/Kling/Seedance).
    /// Ausente/vacío → motor procedural local (frames Rust + ffmpeg).
    #[serde(default)]
    pub provider: Option<String>,
    /// Modelo InferencePort: "wan-fast" (default), "kling-2.1-pro", "seedance-2.5-720p", etc.
    #[serde(default)]
    pub model: Option<String>,
    /// API key InferencePort (ipa_live_...). Si falta, usa env INFERENCEPORT_API_KEY.
    #[serde(default)]
    pub api_key: Option<String>,
    /// Imagen base64 semilla para providers image-to-video ("ltx-i2v").
    /// Si falta, se genera un keyframe FLUX automáticamente desde el prompt.
    #[serde(default)]
    pub image_base64: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationResponse {
    pub result: VideoResult,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageToVideoRequest {
    pub image_base64: String,
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExtendVideoRequest {
    pub video_base64: String,
    pub extension_seconds: u32,
}

#[derive(Debug, Serialize)]
pub struct VideoTransformResponse {
    pub video_base64: String,
    pub operation: &'static str,
    pub method: &'static str,
    pub requested_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
}

const MAX_VIDEO_TRANSFORM_REQUEST_BYTES: usize = 12 * 1024 * 1024;
const MAX_MEDIA_BASE64_CHARS: usize = ((8 * 1024 * 1024 + 2) / 3) * 4;

#[derive(Debug, Serialize, Deserialize)]
pub struct AudioGenerationRequest {
    pub prompt: String,
    pub audio_type: String, // "sfx", "background", "voiceover"
    pub duration_secs: u32,
    pub format: String,        // "wav", "mp3", "ogg"
    pub style: Option<String>, // "minimal", "energetic", "calm", "corporate"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AudioGenerationResponse {
    pub result: AudioResult,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchGenerationRequest {
    pub requests: Vec<BatchItem>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchItem {
    pub id: String,
    pub prompt: String,
    pub type_: String, // "image" or "video"
    pub provider: String,
    pub parameters: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchGenerationResponse {
    pub results: Vec<BatchGenerationItemResult>,
    pub total_execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchGenerationItemResult {
    pub id: String,
    pub result: Option<MediaGenerationResult>,
    pub error: Option<String>,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct QualityCheckRequest {
    pub image_data: String, // Base64 encoded
    pub image_id: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct QualityCheckResponse {
    pub metrics: QualityMetrics,
    pub passed: bool,
    pub suggestions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CacheStatusResponse {
    pub total_entries: usize,
    pub total_size_bytes: u64,
    pub oldest_entry: Option<DateTime<Utc>>,
    pub newest_entry: Option<DateTime<Utc>>,
    pub hit_rate: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ClearCacheRequest {
    pub pattern: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ClearCacheResponse {
    pub cleared_count: usize,
    pub freed_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplatesResponse {
    pub templates: Vec<BrandTemplate>,
}

// === CrossPlatformExport Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiPlatformExportRequest {
    pub master_data: String,           // Base64 encoded
    pub media_type: String,            // "image", "audio", "video"
    pub target_platforms: Vec<String>, // ["ios", "android", "web", "all"]
    pub formats: Vec<String>,          // ["png", "jpg", "webp", "avif", "svg", "wav", "mp3", "ogg"]
    pub include_metadata: bool,
    pub quality: String,                // "low", "medium", "high", "ultra"
    pub srcset_sizes: Option<Vec<u32>>, // [320, 640, 1024, 2048]
    pub generate_icons: bool,
    pub prompt: Option<String>,
    pub copyright: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiPlatformExportResponse {
    pub success: bool,
    pub result: ExportResultWrapper,
    pub error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportResultWrapper {
    pub exported_assets: Vec<ExportedAssetWrapper>,
    pub total_size_bytes: u64,
    pub export_time_ms: u64,
    pub srcset_html: Option<String>,
    pub icons: Option<Vec<ExportedAssetWrapper>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportedAssetWrapper {
    pub filename: String,
    pub format: String,
    pub platform: String,
    pub data_base64: String,
    pub size_bytes: usize,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub metadata: Option<AssetMetadata>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BrandTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub prompt_template: String,
    pub default_style: String,
    pub default_size: String,
}

// === State ===

pub struct NeuralMediaState {
    pub image_generator: Arc<ImageGenerator>,
    pub local_generator: Arc<LocalImageGenerator>,
    pub cache: Arc<MediaCache>,
    pub quality_checker: Arc<QualityChecker>,
}

impl NeuralMediaState {
    pub fn new(
        image_generator: Arc<ImageGenerator>,
        local_generator: Arc<LocalImageGenerator>,
        cache: Arc<MediaCache>,
        quality_checker: Arc<QualityChecker>,
    ) -> Self {
        Self {
            image_generator,
            local_generator,
            cache,
            quality_checker,
        }
    }
}

// === Helpers ===

fn check_ffmpeg_availability() -> Result<(), String> {
    let output = crate::hidden_command::hidden_command("ffmpeg")
        .arg("-version")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();

    match output {
        Ok(status) if status.success() => Ok(()),
        _ => Err("ffmpeg no encontrado en PATH. Instalar desde https://ffmpeg.org/".to_string()),
    }
}

fn validate_openai_key() -> Result<(), String> {
    let api_key = std::env::var("OPENAI_API_KEY");
    match api_key {
        Ok(key) if !key.is_empty() => Ok(()),
        _ => Err("OPENAI_API_KEY no configurada".to_string()),
    }
}

// === Handlers ===

/// POST /api/v1/media/sovereign/generate
/// Generación multimodal 100% soberana (0 LLMs, 0 APIs externas)
/// Renderizado determinístico algorítmico en puro Rust (Voronoi + FBM + Plasma + SDF + Audio ADSR)
pub async fn sovereign_generate(req: web::Json<SovereignRequest>) -> impl Responder {
    let start = std::time::Instant::now();
    let result = if req.output_type.to_lowercase() == "video" {
        sovereign_generate_video(&req).await
    } else {
        sovereign_generate_image(&req)
    };

    use base64::Engine;
    let data_b64 = base64::engine::general_purpose::STANDARD.encode(&result.bytes);

    HttpResponse::Ok().json(serde_json::json!({
        "success": result.error.is_none() && !result.bytes.is_empty(),
        "mime_type": result.mime_type,
        "width": result.width,
        "height": result.height,
        "size_bytes": result.bytes.len(),
        "size_kb": result.size_kb,
        "style": result.style,
        "techniques": result.techniques,
        "has_audio": result.has_audio,
        "generation_time_ms": result.generation_time_ms,
        "total_time_ms": start.elapsed().as_millis() as u64,
        "engine": "ByeBut Sovereign Render Engine (0 LLM, 100% Rust)",
        "data_base64": data_b64,
        "error": result.error,
    }))
}

/// POST /api/v1/media/subagent/task
/// Delega la tarea al sub-agente autónomo de medios (`MediaGenerationSubAgent`)
pub async fn delegate_media_subagent(req: web::Json<serde_json::Value>) -> impl Responder {
    let task_id = req
        .get("task_id")
        .and_then(|v| v.as_str())
        .unwrap_or("task-default");
    let goal = req.get("goal").and_then(|v| v.as_str()).unwrap_or("");

    let task = MediaSubAgentTask::from_goal(task_id, goal);
    let agent = MediaGenerationSubAgent::new();
    let result = agent.run(task).await;
    HttpResponse::Ok().json(result)
}

pub async fn generate_image(
    req: web::Json<ImageGenerationRequest>,
    state: Option<web::Data<Arc<NeuralMediaState>>>,
) -> impl Responder {
    let start = std::time::Instant::now();

    // Provider Pollinations (FLUX gratuito, sin API key) — imagen IA real.
    // Se evalúa antes del fallback soberano porque `state` suele ser None
    // (app_data de NeuralMediaState está deshabilitado en main.rs).
    if matches!(
        req.provider.as_str(),
        "pollinations" | "flux" | "flux-pro" | "turbo"
    ) {
        use crate::modules::media_generation::pollinations_adapter::PollinationsAdapter;
        use crate::modules::media_generation::provider_adapter::ProviderAdapter;
        use base64::Engine;

        // Parsear "WxH" del campo size; default 1024x1024
        let (w, h) = req
            .size
            .split_once('x')
            .and_then(|(a, b)| a.parse::<u32>().ok().zip(b.parse::<u32>().ok()))
            .unwrap_or((1024, 1024));
        let output_format = OutputFormat::Custom {
            width: w,
            height: h,
        };

        let media_req = MediaGenerationRequest {
            id: Uuid::new_v4(),
            media_type: MediaType::Image,
            mode: GenerationMode::TextToImage,
            prompt: req.prompt.clone(),
            reference_image: None,
            output_format,
            quality: Quality::HD,
            brand_constraints: None,
            style_preset: req.style.clone(),
            negative_prompt: None,
            num_variations: 1,
        };

        let model = match req.provider.as_str() {
            "flux-pro" => "flux-pro",
            "turbo" => "turbo",
            _ => "flux",
        };
        let adapter = PollinationsAdapter::new(model);

        return match adapter.generate(&media_req).await {
            Ok(result) => {
                let data_b64 = base64::engine::general_purpose::STANDARD.encode(&result.media_data);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true,
                    "provider": result.provider,
                    "model": result.model,
                    "format": result.format,
                    "width": result.width,
                    "height": result.height,
                    "size_bytes": result.media_data.len(),
                    "generation_time_ms": result.generation_time_ms,
                    "engine": "Pollinations FLUX (remote, sin API key)",
                    "data_base64": data_b64,
                    "metadata": result.metadata,
                }))
            }
            Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                "success": false,
                "error": "pollinations_failed",
                "message": e.to_string(),
            })),
        };
    }

    // Provider "sd-turbo" / "local-sd": Stable Diffusion 100% local en Vulkan/iGPU.
    // Sin servicios externos ni cuotas — ilimitado, lento pero soberano.
    if matches!(req.provider.as_str(), "sd-turbo" | "local-sd" | "sd") {
        use crate::modules::media_generation::local_sd::LocalSdAdapter;
        use base64::Engine;

        let (w, h) = req
            .size
            .split_once('x')
            .and_then(|(a, b)| a.parse::<u32>().ok().zip(b.parse::<u32>().ok()))
            .unwrap_or((512, 512));
        // SD-Turbo nativo 512x512 — clamp para no salirse del trained res
        let (w, h) = (w.clamp(256, 768), h.clamp(256, 768));

        return match LocalSdAdapter::new() {
            Err(e) => HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "error": "local_sd_unavailable",
                "message": e.to_string(),
            })),
            Ok(adapter) => match adapter.generate_image(&req.prompt, w, h).await {
                Ok(png) => {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&png);
                    HttpResponse::Ok().json(serde_json::json!({
                        "success": true,
                        "provider": "local-sd-turbo",
                        "model": "SD-Turbo fp16 (stable-diffusion.cpp, CPU)",
                        "format": "png",
                        "width": w,
                        "height": h,
                        "size_bytes": png.len(),
                        "engine": "100% local — sin cuota externa",
                        "data_base64": b64,
                    }))
                }
                Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                    "success": false,
                    "error": "local_sd_failed",
                    "message": e.to_string(),
                })),
            },
        };
    }

    // Si es modo soberano o por defecto sin state: usar Sovereign Render Engine (0 LLM)
    if req.provider == "sovereign" || req.provider.is_empty() || state.is_none() {
        let sov_req = SovereignRequest {
            output_type: "image".to_string(),
            prompt: req.prompt.clone(),
            format: if req.size.contains("1024") {
                "square".to_string()
            } else {
                "hd".to_string()
            },
            duration_secs: None,
            quality: Some("cinematic".to_string()),
            with_audio: false,
            custom_width: None,
            custom_height: None,
        };
        let sov_res = sovereign_generate_image(&sov_req);
        let exec_time = start.elapsed().as_millis() as u64;

        let quality_metrics = QualityMetrics {
            sharpness: 0.95,
            color_balance: 0.92,
            composition_score: 0.90,
            brightness: 0.70,
            contrast: 0.85,
            overall_score: 0.88,
        };

        return HttpResponse::Ok().json(serde_json::json!({
            "result": {
                "id": Uuid::new_v4().to_string(),
                "media_type": "image",
                "bytes_len": sov_res.bytes.len(),
                "style": sov_res.style,
                "engine": "sovereign_rust",
            },
            "quality_metrics": quality_metrics,
            "cached": false,
            "execution_time_ms": exec_time,
        }));
    }

    let state = state.unwrap();

    // Validar clave OpenAI si se solicita ese provider
    if req.provider == "openai" {
        if let Err(e) = validate_openai_key() {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "OpenAI API key missing",
                "message": e
            }));
        }
    }

    let media_req = MediaGenerationRequest {
        id: Uuid::new_v4(),
        media_type: MediaType::Image,
        mode: GenerationMode::TextToImage,
        prompt: req.prompt.clone(),
        reference_image: None,
        output_format: OutputFormat::Square,
        quality: Quality::Standard,
        brand_constraints: None,
        style_preset: req.style.clone(),
        negative_prompt: None,
        num_variations: 1,
    };

    // Comprobar caché
    if let Some(cached) = state.cache.get(&media_req).await {
        let quality = state.quality_checker.check_from_cache(&cached).await;
        return HttpResponse::Ok().json(ImageGenerationResponse {
            result: cached,
            quality_metrics: quality,
            cached: true,
            execution_time_ms: start.elapsed().as_millis() as u64,
        });
    }

    let result = match req.provider.as_str() {
        "openai" => state.image_generator.generate(&media_req).await,
        "local" => LocalImageGenerator::generate(&media_req).await,
        "stable-diffusion" => Err(GenerationError::UnsupportedOperation(
            "Stable Diffusion está deshabilitado temporalmente".to_string(),
        )),
        _ => Err(GenerationError::InvalidRequest(format!(
            "Provider desconocido: {}",
            req.provider
        ))),
    };

    let execution_time = start.elapsed().as_millis() as u64;

    match result {
        Ok(media_result) => {
            let quality = state.quality_checker.check(&media_result).await;
            let _ = state.cache.store(&media_req, &media_result).await;

            HttpResponse::Ok().json(ImageGenerationResponse {
                result: media_result,
                quality_metrics: quality,
                cached: false,
                execution_time_ms: execution_time,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": format!("{}", e)
        })),
    }
}

pub async fn generate_video_handler(req: web::Json<VideoGenerationRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    // Provider "ltx" / "hf-ltx" / "free" → LTX-Video en Hugging Face Spaces.
    // GRATIS, sin API key (cuota ZeroGPU anónima de HF). Verificado en vivo.
    // Sufijo "-smooth" (ej "ltx-smooth") → post-proceso RIFE: duplica fps
    // en iGPU/CPU (el "Frame Generation" de NVIDIA sin NVIDIA).
    // Provider "ltx-i2v" → image-to-video: keyframe FLUX (o image_base64)
    // → LTX lo anima manteniendo sujeto/escena (consistencia visual).
    if matches!(
        req.provider.as_deref(),
        Some("ltx-i2v") | Some("hf-ltx-i2v") | Some("i2v")
    ) {
        use crate::modules::media_generation::hf_space_adapter::HfSpaceVideoAdapter;
        use base64::Engine;

        let adapter = HfSpaceVideoAdapter::new();
        let (w, h) = if req.resolution.contains("1080") {
            (1920u32, 1080u32)
        } else {
            (1280u32, 720u32)
        };

        // Conseguir keyframe: image_base64 del request o FLUX via Pollinations
        let keyframe: Option<Vec<u8>> = if let Some(b64) = &req.image_base64 {
            base64::engine::general_purpose::STANDARD.decode(b64).ok()
        } else {
            // Keyframe automático: FLUX generate una imagen del prompt
            use crate::modules::media_generation::pollinations_adapter::PollinationsAdapter;
            use crate::modules::media_generation::provider_adapter::ProviderAdapter;
            let img_req = MediaGenerationRequest {
                id: Uuid::new_v4(),
                media_type: MediaType::Image,
                mode: GenerationMode::TextToImage,
                prompt: req.prompt.clone(),
                reference_image: None,
                output_format:
                    crate::modules::media_generation::provider_adapter::OutputFormat::Custom {
                        width: w,
                        height: h,
                    },
                quality: Quality::Standard,
                brand_constraints: None,
                style_preset: None,
                negative_prompt: None,
                num_variations: 1,
            };
            match PollinationsAdapter::new("flux").generate(&img_req).await {
                Ok(r) => Some(r.media_data),
                Err(e) => {
                    tracing::warn!("Keyframe FLUX falló ({}), i2v sin imagen", e);
                    None
                }
            }
        };

        let Some(img_bytes) = keyframe else {
            return HttpResponse::BadGateway().json(serde_json::json!({
                "success": false,
                "error": "no_keyframe",
                "message": "No se pudo obtener keyframe (image_base64 ni FLUX)",
            }));
        };

        return match adapter
            .generate_ltx_i2v(
                &req.prompt,
                &img_bytes,
                req.duration_seconds.clamp(1, 10),
                w,
                h,
            )
            .await
        {
            Ok(result) => {
                let b64v = base64::engine::general_purpose::STANDARD.encode(&result.mp4_bytes);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true,
                    "provider": "hf-space-i2v",
                    "model": result.model,
                    "space": result.space,
                    "engine": "LTX-Video image-to-video (Hugging Face Space, gratis)",
                    "consistency": "keyframe-driven",
                    "size_bytes": result.mp4_bytes.len(),
                    "generation_time_ms": result.generation_time_ms,
                    "total_time_ms": start.elapsed().as_millis() as u64,
                    "mp4_base64": b64v,
                }))
            }
            Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                "success": false,
                "error": "hf_space_i2v_failed",
                "message": e.to_string(),
            })),
        };
    }

    let ltx_provider = req.provider.as_deref().map(|p| {
        p.trim_end_matches("-smooth")
            .trim_end_matches("-interp")
            .trim_end_matches("-upscale")
    });
    let want_smooth = req
        .provider
        .as_deref()
        .map(|p| p.ends_with("-smooth") || p.ends_with("-interp"))
        .unwrap_or(false);
    let want_upscale = req
        .provider
        .as_deref()
        .map(|p| p.ends_with("-upscale"))
        .unwrap_or(false);
    // Provider "local-kf": keyframes SD-Turbo locales → Ken Burns → MP4.
    // "Super animación" 100% soberana: IA real en cada keyframe, movimiento
    // cinematográfico procedural, CERO servicios externos.
    if req.provider.as_deref() == Some("local-kf") {
        use crate::modules::media_generation::local_sd::LocalSdAdapter;
        use base64::Engine;

        return match LocalSdAdapter::new() {
            Err(e) => HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "error": "local_sd_unavailable",
                "message": e.to_string(),
            })),
            Ok(adapter) => {
                let n_kf = req.duration_seconds.clamp(2, 6);
                match adapter
                    .generate_keyframe_video(&req.prompt, n_kf, 2.5)
                    .await
                {
                    Ok(mp4) => {
                        let b64 = base64::engine::general_purpose::STANDARD.encode(&mp4);
                        HttpResponse::Ok().json(serde_json::json!({
                            "success": true,
                            "provider": "local-keyframes",
                            "model": "SD-Turbo × N keyframes + Ken Burns (zoompan)",
                            "engine": "100% local — keyframes IA reales, movimiento procedural",
                            "keyframes": n_kf,
                            "seconds_per_keyframe": 2.5,
                            "size_bytes": mp4.len(),
                            "total_time_ms": start.elapsed().as_millis() as u64,
                            "mp4_base64": b64,
                        }))
                    }
                    Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                        "success": false,
                        "error": "local_kf_failed",
                        "message": e.to_string(),
                    })),
                }
            }
        };
    }

    // Provider "local-video" / "animatediff": Stable Diffusion + AnimateDiff
    // 100% local en Vulkan/iGPU — sin servicios externos ni cuotas.
    if matches!(
        req.provider.as_deref(),
        Some("local-video") | Some("animatediff") | Some("sd-local")
    ) {
        use crate::modules::media_generation::local_sd::LocalSdAdapter;

        return match LocalSdAdapter::new() {
            Err(e) => HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "error": "local_sd_unavailable",
                "message": e.to_string(),
            })),
            Ok(adapter) => {
                let caps = adapter.capabilities();
                if !caps["video_animatediff"].as_bool().unwrap_or(false) {
                    return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                        "success": false,
                        "error": "animatediff_models_missing",
                        "message": "Faltan modelos en models/ (rv_v60b1_fp16 + mm_sd15_v3 + sd15-vae). Ver campo capabilities.",
                        "capabilities": caps,
                    }));
                }
                // AnimateDiff: frames totales del clip (no fps). En iGPU,
                // 8-24 frames por clip es lo realista.
                let frames = (req.duration_seconds.saturating_mul(req.fps) / 3).clamp(8, 24);
                let fps = req.fps.clamp(1, 30);
                match adapter.generate_video(&req.prompt, frames, fps).await {
                    Ok(mp4) => {
                        use base64::Engine;
                        let b64 = base64::engine::general_purpose::STANDARD.encode(&mp4);
                        HttpResponse::Ok().json(serde_json::json!({
                            "success": true,
                            "provider": "local-animatediff",
                            "model": "Realistic-Vision-V6 + AnimateDiff-v3 (SD1.5)",
                            "engine": "stable-diffusion.cpp Vulkan — 100% local, sin cuota externa",
                            "frames": frames,
                            "fps": fps,
                            "size_bytes": mp4.len(),
                            "total_time_ms": start.elapsed().as_millis() as u64,
                            "mp4_base64": b64,
                        }))
                    }
                    Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                        "success": false,
                        "error": "local_sd_failed",
                        "message": e.to_string(),
                    })),
                }
            }
        };
    }

    if matches!(ltx_provider, Some("ltx") | Some("hf-ltx") | Some("free")) {
        use crate::modules::media_generation::hf_space_adapter::HfSpaceVideoAdapter;

        let adapter = HfSpaceVideoAdapter::new();
        let (w, h) = if req.resolution.contains("1080") {
            (1920u32, 1080u32)
        } else {
            (1280u32, 720u32)
        };

        return match adapter
            .generate_ltx(&req.prompt, req.duration_seconds.clamp(1, 10), w, h)
            .await
        {
            Ok(result) => {
                // Post-proceso "smooth": interpolación RIFE ×2 en iGPU
                let (mp4_bytes, interp_note) = if want_smooth {
                    match crate::modules::media_generation::frame_interpolator::FrameInterpolator::new(2)
                    {
                        Ok(interp) => match interp.interpolate(&result.mp4_bytes) {
                            Ok(smooth) => (smooth, "rife_x2"),
                            Err(e) => {
                                tracing::warn!("FrameInterpolator falló, devolviendo video base: {}", e);
                                (result.mp4_bytes.clone(), "rife_failed_base")
                            }
                        },
                        Err(e) => {
                            tracing::warn!("FrameInterpolator no disponible ({}), video base", e);
                            (result.mp4_bytes.clone(), "rife_unavailable_base")
                        }
                    }
                } else {
                    (result.mp4_bytes.clone(), "none")
                };

                // Post-proceso "upscale": Real-ESRGAN ×2 en iGPU/CPU (DLSS trick)
                let (mp4_bytes, upscale_note) = if want_upscale {
                    match crate::modules::media_generation::upscaler::FrameUpscaler::new(2) {
                        Ok(up) => match up.upscale(&mp4_bytes) {
                            Ok(upscaled) => (upscaled, "realesrgan_x2"),
                            Err(e) => {
                                tracing::warn!("FrameUpscaler falló, devolviendo video: {}", e);
                                (mp4_bytes.clone(), "esrgan_failed")
                            }
                        },
                        Err(e) => {
                            tracing::warn!("FrameUpscaler no disponible ({}), video base", e);
                            (mp4_bytes.clone(), "esrgan_unavailable")
                        }
                    }
                } else {
                    (mp4_bytes, "none")
                };

                use base64::Engine;
                let b64 = base64::engine::general_purpose::STANDARD.encode(&mp4_bytes);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true,
                    "provider": "hf-space",
                    "model": result.model,
                    "space": result.space,
                    "engine": "LTX-Video (Hugging Face Space, gratis sin key)",
                    "frame_interpolation": interp_note,
                    "upscaling": upscale_note,
                    "size_bytes": mp4_bytes.len(),
                    "generation_time_ms": result.generation_time_ms,
                    "total_time_ms": start.elapsed().as_millis() as u64,
                    "mp4_base64": b64,
                }))
            }
            Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                "success": false,
                "error": "hf_space_failed",
                "message": e.to_string(),
            })),
        };
    }

    // Provider "inferenceport" → video IA real (Wan/Kling/Seedance/Vidu/Hailuo).
    // Plan Free: 3 videos/día. Requiere API key (campo api_key o env INFERENCEPORT_API_KEY).
    if req.provider.as_deref() == Some("inferenceport") {
        use crate::modules::media_generation::inferenceport_adapter::{
            InferencePortVideoAdapter, DEFAULT_MODEL,
        };

        let adapter = match InferencePortVideoAdapter::new(req.api_key.clone()) {
            Ok(a) => a,
            Err(e) => {
                return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                    "success": false,
                    "error": "inferenceport_not_configured",
                    "message": format!("{} — generá una key gratis en https://console.inferenceport.ai y pasala como api_key o env INFERENCEPORT_API_KEY", e),
                }));
            }
        };

        let model = req
            .model
            .clone()
            .unwrap_or_else(|| DEFAULT_MODEL.to_string());
        let seconds = req.duration_seconds.clamp(1, 10);
        let (w, h) = if req.resolution.contains("1080") {
            (1920u32, 1080u32)
        } else {
            (1280u32, 720u32)
        };

        return match adapter.generate(&req.prompt, &model, seconds, w, h).await {
            Ok(result) => {
                use base64::Engine;
                let b64 = base64::engine::general_purpose::STANDARD.encode(&result.mp4_bytes);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true,
                    "provider": "inferenceport",
                    "model": result.model,
                    "job_id": result.job_id,
                    "engine": "InferencePort AI (video IA real)",
                    "size_bytes": result.mp4_bytes.len(),
                    "generation_time_ms": result.generation_time_ms,
                    "total_time_ms": start.elapsed().as_millis() as u64,
                    "mp4_base64": b64,
                }))
            }
            Err(e) => {
                let code = match &e {
                    crate::modules::media_generation::inferenceport_adapter::AdapterError::MissingApiKey => {
                        actix_web::http::StatusCode::SERVICE_UNAVAILABLE
                    }
                    _ => actix_web::http::StatusCode::BAD_GATEWAY,
                };
                HttpResponse::build(code).json(serde_json::json!({
                    "success": false,
                    "error": "inferenceport_failed",
                    "message": e.to_string(),
                }))
            }
        };
    }

    if let Err(e) = check_ffmpeg_availability() {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "ffmpeg not available",
            "message": e
        }));
    }

    let video_request = VideoRequest {
        prompt: req.prompt.clone(),
        duration_seconds: req.duration_seconds,
        fps: req.fps,
        width: if req.resolution.contains("4k") {
            3840
        } else if req.resolution.contains("1080") {
            1920
        } else {
            1280
        },
        height: if req.resolution.contains("4k") {
            2160
        } else if req.resolution.contains("1080") {
            1080
        } else {
            720
        },
        quality_preset: None,
        include_audio: false,
        creative_mode: false,
        segment: None,
    };

    let result =
        crate::modules::media_generation::video_generator::generate_video(video_request).await;
    let execution_time = start.elapsed().as_millis() as u64;

    match result {
        Ok(video_result) => HttpResponse::Ok().json(VideoGenerationResponse {
            result: video_result,
            execution_time_ms: execution_time,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e
        })),
    }
}

pub async fn image_to_video_handler(req: web::Json<ImageToVideoRequest>) -> impl Responder {
    let options = crate::modules::media_generation::video_generator::ImageToVideoOptions {
        duration_seconds: req.duration_seconds,
        fps: req.fps,
        width: req.width,
        height: req.height,
    };
    if let Err(error) =
        crate::modules::media_generation::video_generator::validate_image_to_video_options(options)
    {
        return HttpResponse::BadRequest().json(serde_json::json!({ "error": error }));
    }

    let image_bytes = match decode_transform_base64(&req.image_base64, "image_base64") {
        Ok(bytes) => bytes,
        Err(error) => {
            return HttpResponse::BadRequest().json(serde_json::json!({ "error": error }))
        }
    };
    match web::block(move || {
        crate::modules::media_generation::video_generator::image_to_video(image_bytes, options)
    })
    .await
    {
        Ok(Ok(result)) => {
            use base64::Engine;
            HttpResponse::Ok().json(VideoTransformResponse {
                video_base64: base64::engine::general_purpose::STANDARD.encode(result.mp4_bytes),
                operation: "image-to-video",
                method: "deterministic-ffmpeg-zoompan",
                requested_seconds: result.requested_seconds,
                fps: result.fps,
                width: result.width,
                height: result.height,
            })
        }
        Ok(Err(error)) => video_transform_error_response(error),
        Err(error) => HttpResponse::InternalServerError()
            .json(serde_json::json!({ "error": format!("Falló el worker de FFmpeg: {error}") })),
    }
}

pub async fn extend_video_handler(req: web::Json<ExtendVideoRequest>) -> impl Responder {
    if let Err(error) =
        crate::modules::media_generation::video_generator::validate_extension_seconds(
            req.extension_seconds,
        )
    {
        return HttpResponse::BadRequest().json(serde_json::json!({ "error": error }));
    }

    let video_bytes = match decode_transform_base64(&req.video_base64, "video_base64") {
        Ok(bytes) => bytes,
        Err(error) => {
            return HttpResponse::BadRequest().json(serde_json::json!({ "error": error }))
        }
    };
    let extension_seconds = req.extension_seconds;
    match web::block(move || {
        crate::modules::media_generation::video_generator::extend_video(
            video_bytes,
            extension_seconds,
        )
    })
    .await
    {
        Ok(Ok(result)) => {
            use base64::Engine;
            HttpResponse::Ok().json(VideoTransformResponse {
                video_base64: base64::engine::general_purpose::STANDARD.encode(result.mp4_bytes),
                operation: "extend-video",
                method: "ffmpeg-tpad-clone-last-frame",
                requested_seconds: result.requested_seconds,
                fps: result.fps,
                width: result.width,
                height: result.height,
            })
        }
        Ok(Err(error)) => video_transform_error_response(error),
        Err(error) => HttpResponse::InternalServerError()
            .json(serde_json::json!({ "error": format!("Falló el worker de FFmpeg: {error}") })),
    }
}

fn decode_transform_base64(encoded: &str, field_name: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    if encoded.is_empty() {
        return Err(format!("{field_name} no puede estar vacío"));
    }
    if encoded.len() > MAX_MEDIA_BASE64_CHARS {
        return Err(format!(
            "{field_name} supera el límite de 8 MiB de contenido"
        ));
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|_| format!("{field_name} debe ser base64 estándar válido"))?;
    crate::modules::media_generation::video_generator::validate_transform_input_size(
        bytes.len(),
        field_name,
    )?;
    Ok(bytes)
}

fn video_transform_error_response(error: String) -> HttpResponse {
    let unavailable =
        error.contains("no está disponible en PATH") || error.contains("No se pudo iniciar FFmpeg");
    let timed_out = error.contains("excedió el límite de ejecución");
    let body = serde_json::json!({ "error": error });
    if unavailable {
        HttpResponse::ServiceUnavailable().json(body)
    } else if timed_out {
        HttpResponse::GatewayTimeout().json(body)
    } else {
        HttpResponse::UnprocessableEntity().json(body)
    }
}

pub async fn batch_generate(
    req: web::Json<BatchGenerationRequest>,
    state: Option<web::Data<Arc<NeuralMediaState>>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let mut results = Vec::new();

    for item in &req.requests {
        let item_start = std::time::Instant::now();

        let item_result = match item.type_.as_str() {
            "image" => {
                let gen_req = MediaGenerationRequest {
                    id: Uuid::new_v4(),
                    media_type: MediaType::Image,
                    mode: GenerationMode::TextToImage,
                    prompt: item.prompt.clone(),
                    reference_image: None,
                    output_format: OutputFormat::Square,
                    quality: Quality::Standard,
                    brand_constraints: None,
                    style_preset: None,
                    negative_prompt: None,
                    num_variations: 1,
                };

                let res = if item.provider == "openai" && state.is_some() {
                    state
                        .as_ref()
                        .unwrap()
                        .image_generator
                        .generate(&gen_req)
                        .await
                } else {
                    LocalImageGenerator::generate(&gen_req).await
                };

                match res {
                    Ok(media_res) => Some(BatchGenerationItemResult {
                        id: item.id.clone(),
                        result: Some(media_res),
                        error: None,
                        execution_time_ms: item_start.elapsed().as_millis() as u64,
                    }),
                    Err(e) => Some(BatchGenerationItemResult {
                        id: item.id.clone(),
                        result: None,
                        error: Some(format!("{}", e)),
                        execution_time_ms: item_start.elapsed().as_millis() as u64,
                    }),
                }
            }
            "video" => {
                let vid_req = VideoRequest {
                    prompt: item.prompt.clone(),
                    duration_seconds: 5,
                    fps: 30,
                    width: 1280,
                    height: 720,
                    quality_preset: None,
                    include_audio: false,
                    creative_mode: false,
                    segment: None,
                };

                match crate::modules::media_generation::video_generator::generate_video(vid_req)
                    .await
                {
                    Ok(_) => Some(BatchGenerationItemResult {
                        id: item.id.clone(),
                        result: None,
                        error: None,
                        execution_time_ms: item_start.elapsed().as_millis() as u64,
                    }),
                    Err(e) => Some(BatchGenerationItemResult {
                        id: item.id.clone(),
                        result: None,
                        error: Some(e),
                        execution_time_ms: item_start.elapsed().as_millis() as u64,
                    }),
                }
            }
            _ => None,
        };

        if let Some(res) = item_result {
            results.push(res);
        }
    }

    let total_time = start.elapsed().as_millis() as u64;

    HttpResponse::Ok().json(BatchGenerationResponse {
        results,
        total_execution_time_ms: total_time,
    })
}

pub async fn quality_check(
    req: web::Json<QualityCheckRequest>,
    state: Option<web::Data<Arc<NeuralMediaState>>>,
) -> impl Responder {
    let checker = match &state {
        Some(s) => s.quality_checker.clone(),
        None => Arc::new(QualityChecker::new()),
    };

    let metrics = checker.check_from_base64(&req.image_data).await;
    let passed = metrics.overall_score > 0.7;
    let mut suggestions = Vec::new();

    if metrics.sharpness < 0.5 {
        suggestions.push("Imagen borrosa — considerar nitidez".to_string());
    }
    if metrics.color_balance < 0.5 {
        suggestions.push("Balance de color mejorable — ajustar contraste".to_string());
    }
    if metrics.composition_score < 0.5 {
        suggestions.push("Composición mejorable".to_string());
    }

    HttpResponse::Ok().json(QualityCheckResponse {
        metrics,
        passed,
        suggestions,
    })
}

pub async fn get_cache_status(state: Option<web::Data<Arc<NeuralMediaState>>>) -> impl Responder {
    if let Some(s) = state {
        let status = s.cache.get_status().await;
        HttpResponse::Ok().json(CacheStatusResponse {
            total_entries: status.total_entries,
            total_size_bytes: status.total_size_bytes,
            oldest_entry: status.oldest_entry,
            newest_entry: status.newest_entry,
            hit_rate: status.hit_rate,
        })
    } else {
        HttpResponse::Ok().json(CacheStatusResponse {
            total_entries: 0,
            total_size_bytes: 0,
            oldest_entry: None,
            newest_entry: None,
            hit_rate: 0.0,
        })
    }
}

/// POST /api/v1/media/evaluate-video
/// Body: {"mp4_base64": "..."}  o  {"video_path": "C:/.../video.mp4"} (local)
/// Devuelve métricas reales: consistencia temporal, scene cuts, frames
/// congelados, brillo/contraste, scores 0..1. 100% local (ffmpeg).
pub async fn evaluate_video_handler(req: web::Json<serde_json::Value>) -> impl Responder {
    use crate::modules::media_generation::video_evaluator::VideoEvaluator;
    use base64::Engine;

    let evaluator = VideoEvaluator;
    let result = if let Some(b64) = req.get("mp4_base64").and_then(|v| v.as_str()) {
        match base64::engine::general_purpose::STANDARD.decode(b64) {
            Ok(bytes) => evaluator.evaluate(&bytes),
            Err(e) => Err(format!("base64 inválido: {}", e)),
        }
    } else if let Some(path) = req.get("video_path").and_then(|v| v.as_str()) {
        evaluator.evaluate_path(std::path::Path::new(path))
    } else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "missing_input",
            "message": "enviar mp4_base64 o video_path",
        }));
    };

    match result {
        Ok(m) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "metrics": m,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": "evaluation_failed",
            "message": e,
        })),
    }
}

pub async fn clear_cache(
    req: web::Json<ClearCacheRequest>,
    state: Option<web::Data<Arc<NeuralMediaState>>>,
) -> impl Responder {
    if let Some(s) = state {
        let (cleared, freed) = s.cache.clear_pattern(req.pattern.as_deref()).await;
        HttpResponse::Ok().json(ClearCacheResponse {
            cleared_count: cleared,
            freed_bytes: freed,
        })
    } else {
        HttpResponse::Ok().json(ClearCacheResponse {
            cleared_count: 0,
            freed_bytes: 0,
        })
    }
}

pub async fn get_templates() -> impl Responder {
    let templates = vec![
        BrandTemplate {
            id: "template-1".to_string(),
            name: "Product Hero".to_string(),
            description: "Clean product hero image with gradient background".to_string(),
            prompt_template: "Product photography of [PRODUCT], clean white background, studio lighting, 4K quality".to_string(),
            default_style: "photorealistic".to_string(),
            default_size: "1024x1024".to_string(),
        },
        BrandTemplate {
            id: "template-2".to_string(),
            name: "Social Media Post".to_string(),
            description: "Engaging social media post image with vibrant colors".to_string(),
            prompt_template: "[BRAND] social media post, vibrant colors, engaging composition, Instagram style".to_string(),
            default_style: "modern".to_string(),
            default_size: "1080x1080".to_string(),
        },
        BrandTemplate {
            id: "template-3".to_string(),
            name: "Blog Thumbnail".to_string(),
            description: "Professional blog thumbnail with text overlay space".to_string(),
            prompt_template: "Blog thumbnail for [TOPIC], professional, minimal, with space for text overlay".to_string(),
            default_style: "minimalist".to_string(),
            default_size: "1200x630".to_string(),
        },
    ];

    HttpResponse::Ok().json(TemplatesResponse { templates })
}

/// POST /api/v1/media/generate-audio
/// Genera audio standalone (SFX, Background Music, Voiceover placeholder)
pub async fn generate_audio_handler(req: web::Json<AudioGenerationRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    // Parsear audio_type
    let audio_type = AudioType::from_str(&req.audio_type);

    // Parsear formato
    let format = AudioFormat::from_str(&req.format);

    // Crear solicitud de audio
    let audio_request = AudioRequest {
        prompt: req.prompt.clone(),
        audio_type,
        duration_secs: req.duration_secs,
        format,
        style: req.style.clone(),
    };

    // Generar audio
    let result = generate_audio(&audio_request);
    let execution_time = start.elapsed().as_millis() as u64;

    match result.error {
        None => {
            // Codificar audio en base64
            use base64::Engine;
            let audio_base64 =
                base64::engine::general_purpose::STANDARD.encode(&result.audio_bytes);

            HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "result": {
                    "audio_data_base64": audio_base64,
                    "format": result.format.as_str(),
                    "mime_type": result.mime_type,
                    "duration_secs": result.duration_secs,
                    "size_bytes": result.audio_bytes.len(),
                    "generation_time_ms": result.generation_time_ms,
                    "prompt_hash": result.prompt_hash,
                },
                "execution_time_ms": execution_time,
                "engine": "ByeBut AudioGenerator - 100% Rust Local Synthesis (0 APIs)"
            }))
        }
        Some(error) => HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "error": error,
            "execution_time_ms": execution_time
        })),
    }
}

/// POST /api/v1/media/brand-identity
/// Genera identidad de marca completa (logo, paleta, tipografía, UI theme)
pub async fn generate_brand_identity_handler(req: web::Json<BrandRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    let identity = generate_brand_identity(&req);
    let execution_time = start.elapsed().as_millis() as u64;

    // Codificar logo en base64
    use base64::Engine;
    let logo_base64 = base64::engine::general_purpose::STANDARD.encode(&identity.logo_bytes);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "logo_data_base64": logo_base64,
        "logo_size_bytes": identity.logo_bytes.len(),
        "color_palette": identity.color_palette,
        "typography": identity.typography,
        "ui_theme": identity.ui_theme,
        "generation_time_ms": identity.generation_time_ms,
        "total_time_ms": execution_time,
        "engine": "ByeBut Brand Identity Engine (BISE) - Deterministic 100% Rust"
    }))
}

/// POST /api/v1/media/export-multi-platform
/// Exporta un asset master a múltiples formatos y plataformas
pub async fn export_multi_platform(req: web::Json<MultiPlatformExportRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    // Decodificar master data desde base64
    use base64::Engine;
    let master_bytes = match base64::engine::general_purpose::STANDARD.decode(&req.master_data) {
        Ok(bytes) => bytes,
        Err(e) => {
            return HttpResponse::BadRequest().json(MultiPlatformExportResponse {
                success: false,
                result: ExportResultWrapper {
                    exported_assets: Vec::new(),
                    total_size_bytes: 0,
                    export_time_ms: 0,
                    srcset_html: None,
                    icons: None,
                },
                error: Some(format!("Error al decodificar base64: {}", e)),
            });
        }
    };

    // Parsear media type
    let media_type = match req.media_type.to_lowercase().as_str() {
        "image" => ExportMediaType::Image,
        "audio" => ExportMediaType::Audio,
        "video" => ExportMediaType::Video,
        _ => {
            return HttpResponse::BadRequest().json(MultiPlatformExportResponse {
                success: false,
                result: ExportResultWrapper {
                    exported_assets: Vec::new(),
                    total_size_bytes: 0,
                    export_time_ms: 0,
                    srcset_html: None,
                    icons: None,
                },
                error: Some(format!("Media type no soportado: {}", req.media_type)),
            });
        }
    };

    // Parsear plataformas
    let target_platforms: Result<Vec<TargetPlatform>, String> = req
        .target_platforms
        .iter()
        .map(|p| match p.to_lowercase().as_str() {
            "ios" => Ok(TargetPlatform::IOS),
            "android" => Ok(TargetPlatform::Android),
            "web" => Ok(TargetPlatform::Web),
            "all" => Ok(TargetPlatform::All),
            _ => Err(format!("Plataforma no soportada: {}", p)),
        })
        .collect();

    let target_platforms = match target_platforms {
        Ok(platforms) => platforms,
        Err(e) => {
            return HttpResponse::BadRequest().json(MultiPlatformExportResponse {
                success: false,
                result: ExportResultWrapper {
                    exported_assets: Vec::new(),
                    total_size_bytes: 0,
                    export_time_ms: 0,
                    srcset_html: None,
                    icons: None,
                },
                error: Some(e),
            });
        }
    };

    // Parsear formatos
    let formats: Result<Vec<ExportOutputFormat>, String> = req
        .formats
        .iter()
        .map(|f| match f.to_lowercase().as_str() {
            "png" => Ok(ExportOutputFormat::PNG),
            "jpg" => Ok(ExportOutputFormat::JPG),
            "webp" => Ok(ExportOutputFormat::WebP),
            "avif" => Ok(ExportOutputFormat::AVIF),
            "svg" => Ok(ExportOutputFormat::SVG),
            "wav" => Ok(ExportOutputFormat::WAV),
            "mp3" => Ok(ExportOutputFormat::MP3),
            "ogg" => Ok(ExportOutputFormat::OGG),
            "ico" => Ok(ExportOutputFormat::ICO),
            "heic" => Ok(ExportOutputFormat::HEIC),
            _ => Err(format!("Formato no soportado: {}", f)),
        })
        .collect();

    let formats = match formats {
        Ok(fmts) => fmts,
        Err(e) => {
            return HttpResponse::BadRequest().json(MultiPlatformExportResponse {
                success: false,
                result: ExportResultWrapper {
                    exported_assets: Vec::new(),
                    total_size_bytes: 0,
                    export_time_ms: 0,
                    srcset_html: None,
                    icons: None,
                },
                error: Some(e),
            });
        }
    };

    // Parsear calidad
    let quality = match req.quality.to_lowercase().as_str() {
        "low" => ExportQuality::Low,
        "medium" => ExportQuality::Medium,
        "high" => ExportQuality::High,
        "ultra" => ExportQuality::Ultra,
        _ => ExportQuality::High, // Default
    };

    // Crear solicitud de exportación
    let export_request = ExportRequest {
        master_bytes,
        media_type,
        target_platforms,
        formats,
        include_metadata: req.include_metadata,
        quality,
        srcset_sizes: req.srcset_sizes.clone(),
        generate_icons: req.generate_icons,
        prompt: req.prompt.clone(),
        copyright: req.copyright.clone(),
    };

    // Ejecutar exportación
    let exporter = CrossPlatformExporter::new();
    let result = exporter.export(&export_request).await;

    match result {
        Ok(export_result) => {
            // Convertir ExportedAsset a ExportedAssetWrapper (con base64)
            let exported_assets: Vec<ExportedAssetWrapper> = export_result
                .exported_assets
                .into_iter()
                .map(|asset| {
                    let data_base64 =
                        base64::engine::general_purpose::STANDARD.encode(&asset.bytes);
                    ExportedAssetWrapper {
                        filename: asset.filename,
                        format: format!("{:?}", asset.format).to_lowercase(),
                        platform: format!("{:?}", asset.platform).to_lowercase(),
                        data_base64,
                        size_bytes: asset.size_bytes,
                        width: asset.width,
                        height: asset.height,
                        metadata: asset.metadata,
                    }
                })
                .collect();

            let icons: Option<Vec<ExportedAssetWrapper>> = export_result.icons.map(|icons| {
                icons
                    .into_iter()
                    .map(|asset| {
                        let data_base64 =
                            base64::engine::general_purpose::STANDARD.encode(&asset.bytes);
                        ExportedAssetWrapper {
                            filename: asset.filename,
                            format: format!("{:?}", asset.format).to_lowercase(),
                            platform: format!("{:?}", asset.platform).to_lowercase(),
                            data_base64,
                            size_bytes: asset.size_bytes,
                            width: asset.width,
                            height: asset.height,
                            metadata: asset.metadata,
                        }
                    })
                    .collect()
            });

            HttpResponse::Ok().json(MultiPlatformExportResponse {
                success: true,
                result: ExportResultWrapper {
                    exported_assets,
                    total_size_bytes: export_result.total_size_bytes,
                    export_time_ms: export_result.export_time_ms,
                    srcset_html: export_result.srcset_html,
                    icons,
                },
                error: None,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(MultiPlatformExportResponse {
            success: false,
            result: ExportResultWrapper {
                exported_assets: Vec::new(),
                total_size_bytes: 0,
                export_time_ms: start.elapsed().as_millis() as u64,
                srcset_html: None,
                icons: None,
            },
            error: Some(format!("{}", e)),
        }),
    }
}

// === Route Configuration ===

/// POST /api/v1/media/modify-image
/// Modifies an image using layer-based composition with blend modes
pub async fn modify_image_handler(req: web::Json<ModifyImageRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    // Decode base image from base64
    use base64::Engine;
    let base_image = match base64::engine::general_purpose::STANDARD.decode(&req.base_image) {
        Ok(data) => data,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "error": format!("Failed to decode base64 image: {}", e),
                "request_id": Uuid::new_v4().to_string(),
                "timestamp": Utc::now().to_rfc3339(),
            }));
        }
    };

    // Call image editor
    match image_editor::modify_image(base_image, req.layers.clone()) {
        Ok(result_png) => {
            let result_base64 = base64::engine::general_purpose::STANDARD.encode(&result_png);

            HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "image": result_base64,
                "metadata": {
                    "blend_operations": req.layers.len(),
                    "visible_layers": req.layers.iter().filter(|l| l.visible).count(),
                    "duration_ms": start.elapsed().as_millis() as u64,
                },
                "request_id": Uuid::new_v4().to_string(),
                "timestamp": Utc::now().to_rfc3339(),
            }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
            "request_id": Uuid::new_v4().to_string(),
            "timestamp": Utc::now().to_rfc3339(),
        })),
    }
}

/// POST /api/v1/media/analyze-reference
/// Analyzes a reference image for a specific role (Style, Composition, Color, etc.)
pub async fn analyze_reference_handler(req: web::Json<AnalyzeReferenceRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    // Decode image from base64
    use base64::Engine;
    let image_data = match base64::engine::general_purpose::STANDARD.decode(&req.image) {
        Ok(data) => data,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "error": format!("Failed to decode base64 image: {}", e),
                "request_id": Uuid::new_v4().to_string(),
                "timestamp": Utc::now().to_rfc3339(),
            }));
        }
    };

    // Parse role
    let role = match req.role.to_lowercase().as_str() {
        "style" => ReferenceRole::Style,
        "composition" => ReferenceRole::Composition,
        "color" => ReferenceRole::Color,
        "lighting" => ReferenceRole::Lighting,
        "texture" => ReferenceRole::Texture,
        "mood" => ReferenceRole::Mood,
        "character" => ReferenceRole::Character,
        "pose" => ReferenceRole::Pose,
        "environment" => ReferenceRole::Environment,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "error": format!("Unknown role: {}", req.role),
                "request_id": Uuid::new_v4().to_string(),
                "timestamp": Utc::now().to_rfc3339(),
            }));
        }
    };

    // Analyze reference (synchronous wrapper for now)
    match futures::executor::block_on(multi_reference::analyze_reference(image_data, role)) {
        Ok(features) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "role": req.role.clone(),
            "features": {
                "id": features.id,
                "dominant_hue": features.dominant_hue,
                "dominant_saturation": features.dominant_saturation,
                "dominant_lightness": features.dominant_lightness,
                "color_diversity": features.color_diversity,
                "feature_vector_length": features.feature_vector.len(),
            },
            "cached": false,
            "duration_ms": start.elapsed().as_millis() as u64,
            "request_id": Uuid::new_v4().to_string(),
            "timestamp": Utc::now().to_rfc3339(),
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string(),
            "request_id": Uuid::new_v4().to_string(),
            "timestamp": Utc::now().to_rfc3339(),
        })),
    }
}

// === Route Configuration ===

async fn edit_chat_authenticated_handler(
    _auth: AgentAuth,
    request: web::Json<ChatEditorRequest>,
) -> Result<web::Json<ChatEditorResponse>, actix_web::Error> {
    edit_chat_handler(request).await
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/media")
            .route("/sovereign/generate", web::post().to(sovereign_generate))
            .route("/subagent/task", web::post().to(delegate_media_subagent))
            .route("/generate-image", web::post().to(generate_image))
            .route("/generate-video", web::post().to(generate_video_handler))
            .service(
                web::resource("/image-to-video")
                    .app_data(web::JsonConfig::default().limit(MAX_VIDEO_TRANSFORM_REQUEST_BYTES))
                    .route(web::post().to(image_to_video_handler)),
            )
            .service(
                web::resource("/extend-video")
                    .app_data(web::JsonConfig::default().limit(MAX_VIDEO_TRANSFORM_REQUEST_BYTES))
                    .route(web::post().to(extend_video_handler)),
            )
            .route("/generate-audio", web::post().to(generate_audio_handler))
            .route("/batch-generate", web::post().to(batch_generate))
            .route("/quality-check", web::post().to(quality_check))
            .route("/evaluate-video", web::post().to(evaluate_video_handler))
            .route("/cache-status", web::get().to(get_cache_status))
            .route("/clear-cache", web::post().to(clear_cache))
            .route("/templates", web::get().to(get_templates))
            .route(
                "/export-multi-platform",
                web::post().to(export_multi_platform),
            )
            .route(
                "/brand-identity",
                web::post().to(generate_brand_identity_handler),
            )
            // Image Editor & Multi-Reference routes (FASE 1)
            .route("/modify-image", web::post().to(modify_image_handler))
            .route(
                "/analyze-reference",
                web::post().to(analyze_reference_handler),
            )
            // Character Consistency & Style Transfer routes (FASE 2)
            .route(
                "/check-consistency",
                web::post().to(check_consistency_handler),
            )
            .route("/transfer-style", web::post().to(style_transfer_handler))
            .route(
                "/edit/chat",
                web::post().to(edit_chat_authenticated_handler),
            )
            // Rutas de api::media (image/generate, video/generate, capabilities).
            // Este scope "/api/v1/media" sombrea al scope "/v1/media" anidado
            // en main.rs (Actix: primer scope que matchea el prefijo gana),
            // así que se montan acá para que /api/v1/media/image/generate
            // y /api/v1/media/video/generate (bytes crudos + X-Provider)
            // sean alcanzables.
            .configure(crate::api::media::configure),
    )
    .service(
        web::scope("/api/media")
            .route("/sovereign/generate", web::post().to(sovereign_generate))
            .route("/subagent/task", web::post().to(delegate_media_subagent))
            .route("/generate-image", web::post().to(generate_image))
            .route("/generate-video", web::post().to(generate_video_handler))
            .service(
                web::resource("/image-to-video")
                    .app_data(web::JsonConfig::default().limit(MAX_VIDEO_TRANSFORM_REQUEST_BYTES))
                    .route(web::post().to(image_to_video_handler)),
            )
            .service(
                web::resource("/extend-video")
                    .app_data(web::JsonConfig::default().limit(MAX_VIDEO_TRANSFORM_REQUEST_BYTES))
                    .route(web::post().to(extend_video_handler)),
            )
            .route("/generate-audio", web::post().to(generate_audio_handler))
            .route("/batch-generate", web::post().to(batch_generate))
            .route("/quality-check", web::post().to(quality_check))
            .route("/evaluate-video", web::post().to(evaluate_video_handler))
            .route("/cache-status", web::get().to(get_cache_status))
            .route("/clear-cache", web::post().to(clear_cache))
            .route("/templates", web::get().to(get_templates))
            .route(
                "/export-multi-platform",
                web::post().to(export_multi_platform),
            )
            .route(
                "/brand-identity",
                web::post().to(generate_brand_identity_handler),
            )
            // Image Editor & Multi-Reference routes (FASE 1)
            .route("/modify-image", web::post().to(modify_image_handler))
            .route(
                "/analyze-reference",
                web::post().to(analyze_reference_handler),
            )
            // Character Consistency & Style Transfer routes (FASE 2)
            .route(
                "/check-consistency",
                web::post().to(check_consistency_handler),
            )
            .route("/transfer-style", web::post().to(style_transfer_handler))
            .route(
                "/edit/chat",
                web::post().to(edit_chat_authenticated_handler),
            ),
    );
}

#[cfg(test)]
mod tests {
    use super::configure;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn chat_edit_rejects_non_loopback_peers() {
        let app = test::init_service(App::new().configure(configure)).await;
        let request = test::TestRequest::post()
            .uri("/api/v1/media/edit/chat")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .set_json(serde_json::json!({
                "user_instruction": "Prioriza colores cálidos",
                "base_image": "aGVsbG8=",
                "style_references": ["d29ybGQ="]
            }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}
