//! Neural Media Studio API — Endpoints completos de generación multimodal
//!
//! Endpoints:
//! - POST /api/v1/media/generate-image - Genera imagen (DALL-E 3 o local)
//! - POST /api/v1/media/generate-video - Genera video (ffmpeg + frames)
//! - POST /api/v1/media/batch-generate - Batch generation
//! - POST /api/v1/media/quality-check - Quality check
//! - GET /api/v1/media/cache-status - Estado del media cache
//! - POST /api/v1/media/clear-cache - Limpia cache específica
//! - GET /api/v1/media/templates - Lista brand templates disponibles

use actix_web::{web, HttpResponse, Responder, Result};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use std::sync::Arc;
use uuid::Uuid;

// Importar módulos de media_generation
use crate::modules::media_generation::{
    ImageGenerator, LocalImageGenerator, MediaCache, CacheStatus,
    QualityChecker, MediaGenerationRequest, MediaGenerationResult,
    VideoRequest, VideoResult,
};

// === Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,
    pub provider: String, // "openai", "local", "stable-diffusion"
    pub size: String, // "256x256", "512x512", "1024x1024"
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
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationResponse {
    pub result: VideoResult,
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
pub struct QualityMetrics {
    pub sharpness: f64,
    pub color_balance: f64,
    pub composition_score: f64,
    pub brightness: f64,
    pub contrast: f64,
    pub overall_score: f64,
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
    pub pattern: Option<String>, // Clear by pattern or all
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

/// Check if ffmpeg is available (Required for video generation)
fn check_ffmpeg_availability() -> Result<(), String> {
    let output = std::process::Command::new("ffmpeg")
        .arg("-version")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();
    
    match output {
        Ok(status) if status.success() => Ok(()),
        _ => Err("ffmpeg not found in PATH. Install from https://ffmpeg.org/download.html".to_string()),
    }
}

/// Validate OPENAI_API_KEY before DALL-E 3 calls
fn validate_openai_key() -> Result<(), String> {
    let api_key = std::env::var("OPENAI_API_KEY");
    match api_key {
        Ok(key) if !key.is_empty() => Ok(()),
        _ => Err("OPENAI_API_KEY env var not set".to_string()),
    }
}

// === Handlers ===

pub async fn generate_image(
    req: web::Json<ImageGenerationRequest>,
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    
    // Validate provider
    if req.provider == "openai" {
        if let Err(e) = validate_openai_key() {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "OpenAI API key missing",
                "message": e
            }));
        }
    }

    // Check cache first
    let cache_key = format!("image:{}:{}:{}", req.provider, req.size, req.prompt);
    if let Some(cached) = state.cache.get(&cache_key).await {
        let quality = state.quality_checker.check_from_cache(&cached).await;
        
        return HttpResponse::Ok().json(ImageGenerationResponse {
            result: cached,
            quality_metrics: quality,
            cached: true,
            execution_time_ms: start.elapsed().as_millis() as u64,
        });
    }
    
    // Generate based on provider
    let result = match req.provider.as_str() {
        "openai" => {
            state.image_generator.generate(&GenerationRequest {
                prompt: req.prompt.clone(),
                size: req.size.clone(),
                style: req.style.clone(),
                context: req.context.clone(),
            }).await
        }
        "local" => {
            state.local_generator.generate(&GenerationRequest {
                prompt: req.prompt.clone(),
                size: req.size.clone(),
                style: req.style.clone(),
                context: req.context.clone(),
            }).await
        }
        "stable-diffusion" => {
            // Stable Diffusion is disabled due to dependency conflicts
            Err("Stable Diffusion is currently disabled due to dependency conflicts with Candle/rand".to_string())
        }
        _ => {
            Err(format!("Unknown provider: {}", req.provider))
        }
    };
    
    let execution_time = start.elapsed().as_millis() as u64;
    
    match result {
        Ok(media_result) => {
            // Check quality
            let quality = state.quality_checker.check(&media_result).await;
            
            // Cache result
            state.cache.insert(&cache_key, media_result.clone()).await;
            
            HttpResponse::Ok().json(ImageGenerationResponse {
                result: media_result,
                quality_metrics: quality,
                cached: false,
                execution_time_ms: execution_time.as_millis() as u64,
            })
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

pub async fn generate_video_handler(
    req: web::Json<VideoGenerationRequest>,
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    
    // CRITICAL: Check ffmpeg availability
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
        width: if req.resolution.contains("4k") { 3840 } else if req.resolution.contains("1080") { 1920 } else { 1280 },
        height: if req.resolution.contains("4k") { 2160 } else if req.resolution.contains("1080") { 1080 } else { 720 },
        quality_preset: None,
        include_audio: false,
    };
    
    let result = generate_video(video_request).await;
    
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

pub async fn batch_generate(
    req: web::Json<BatchGenerationRequest>,
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let mut results = Vec::new();
    
    for item in &req.requests {
        let item_start = std::time::Instant::now();
        
        let item_result = match item.type_.as_str() {
            "image" => {
                let img_req = ImageGenerationRequest {
                    prompt: item.prompt.clone(),
                    provider: item.provider.clone(),
                    size: "1024x1024".to_string(), // Default
                    style: None,
                    context: None,
                };
                
                match generate_image(
                    web::Json(img_req),
                    state.clone()
                ).await {
                    Ok(resp) => {
                        if let Ok(data) = resp.into_body() {
                            let data: ImageGenerationResponse = serde_json::from_slice(&data).unwrap();
                            Some(BatchGenerationItemResult {
                                id: item.id.clone(),
                                result: Some(data.result),
                                error: None,
                                execution_time_ms: item_start.elapsed().as_millis() as u64,
                            })
                        } else {
                            None
                        }
                    }
                    Err(_) => None
                }
            }
            "video" => {
                let vid_req = VideoGenerationRequest {
                    prompt: item.prompt.clone(),
                    duration_seconds: 5,
                    fps: 30,
                    resolution: "720p".to_string(),
                    frames_per_second: 30,
                };
                
                match generate_video(
                    web::Json(vid_req),
                    state.clone()
                ).await {
                    Ok(resp) => {
                        if let Ok(data) = resp.into_body() {
                            let data: VideoGenerationResponse = serde_json::from_slice(&data).unwrap();
                            Some(BatchGenerationItemResult {
                                id: item.id.clone(),
                                result: None, // Video result type different
                                error: None,
                                execution_time_ms: item_start.elapsed().as_millis() as u64,
                            })
                        } else {
                            None
                        }
                    }
                    Err(_) => None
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
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let metrics = state.quality_checker.check_from_base64(&req.image_data).await;
    
    let passed = metrics.overall_score > 0.7;
    let mut suggestions = Vec::new();
    
    if metrics.sharpness < 0.5 {
        suggestions.push("Image is blurry - consider sharpening".to_string());
    }
    if metrics.color_balance < 0.5 {
        suggestions.push("Color balance is off - adjust saturation/contrast".to_string());
    }
    if metrics.composition_score < 0.5 {
        suggestions.push("Composition could be improved - consider rule of thirds".to_string());
    }
    
    HttpResponse::Ok().json(QualityCheckResponse {
        metrics,
        passed,
        suggestions,
    })
}

pub async fn get_cache_status(
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let status = state.cache.get_status().await;
    
    HttpResponse::Ok().json(CacheStatusResponse {
        total_entries: status.total_entries,
        total_size_bytes: status.total_size_bytes,
        oldest_entry: status.oldest_entry,
        newest_entry: status.newest_entry,
        hit_rate: status.hit_rate,
    })
}

pub async fn clear_cache(
    req: web::Json<ClearCacheRequest>,
    state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
    let (cleared, freed) = state.cache.clear_pattern(req.pattern.as_deref()).await;
    
    HttpResponse::Ok().json(ClearCacheResponse {
        cleared_count: cleared,
        freed_bytes: freed,
    })
}

pub async fn get_templates(
    _state: web::Data<Arc<NeuralMediaState>>,
) -> impl Responder {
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

// === Route Configuration ===

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/media")
            .route("/generate-image", web::post().to(generate_image))
            .route("/generate-video", web::post().to(generate_video))
            .route("/batch-generate", web::post().to(batch_generate))
            .route("/quality-check", web::post().to(quality_check))
            .route("/cache-status", web::get().to(get_cache_status))
            .route("/clear-cache", web::post().to(clear_cache))
            .route("/templates", web::get().to(get_templates))
    );
}
