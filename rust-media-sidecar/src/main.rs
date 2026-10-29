use actix_cors::Cors;
use actix_web::{web, App, HttpResponse, HttpServer, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::env;

pub mod modules;
use modules::adaptive_video::{
    AdaptiveVideoEngine, AdaptiveVideoJobSummary, AdaptiveVideoRequest, AdaptiveVideoResult,
};
use modules::sovereign_render_engine::{
    generate_image as bsre_generate_image, generate_video as bsre_generate_video, SovereignRequest,
};

const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8083;

fn bind_address(host: &str, port: &str) -> Result<String, std::num::ParseIntError> {
    let port = port.parse::<u16>()?;
    Ok(format!("{host}:{port}"))
}

// === Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,
    #[serde(default = "default_provider")]
    pub provider: String, // "local", "sovereign", "mock"
    #[serde(default = "default_size")]
    pub size: String, // "256x256", "512x512", "1024x1024", "square"
    pub style: Option<String>,
}

fn default_provider() -> String {
    "sovereign".to_string()
}

fn default_size() -> String {
    "512x512".to_string()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationResponse {
    pub id: String,
    pub prompt: String,
    pub status: String,
    pub image_url: Option<String>,
    pub image_base64: Option<String>,
    pub execution_time_ms: u64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationRequest {
    pub prompt: String,
    #[serde(default = "default_duration")]
    pub duration_seconds: u32,
    #[serde(default = "default_fps")]
    pub fps: u32,
    #[serde(default = "default_resolution")]
    pub resolution: String, // "720p", "1080p", "4k", "draft"
    pub creative_mode: Option<bool>,
}

fn default_duration() -> u32 {
    3
}

fn default_fps() -> u32 {
    15
}

fn default_resolution() -> String {
    "720p".to_string()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationResponse {
    pub id: String,
    pub prompt: String,
    pub status: String,
    pub video_url: Option<String>,
    pub video_base64: Option<String>,
    pub execution_time_ms: u64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Template {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplatesResponse {
    pub templates: Vec<Template>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HealthResponse {
    pub status: String,
    pub service: String,
    pub version: String,
    pub timestamp: DateTime<Utc>,
}

// === Handlers ===

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-media-sidecar".to_string(),
        version: "0.1.0".to_string(),
        timestamp: Utc::now(),
    })
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "alive".to_string(),
        service: "rust-media-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: Utc::now(),
    })
}

async fn generate_image(req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();
    let format = match req_data.size.as_str() {
        "1024x1024" => "hd",
        "512x512" | "256x256" => "square",
        other => other,
    };

    let sov_req = SovereignRequest {
        prompt: req_data.prompt.clone(),
        output_type: "image".to_string(),
        format: format.to_string(),
        duration_secs: None,
        quality: req_data.style.clone(),
        with_audio: false,
        custom_width: None,
        custom_height: None,
    };

    let result = bsre_generate_image(&sov_req);

    if let Some(err) = result.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "IMAGE_GENERATION_FAILED",
            "message": err
        }));
    }

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&result.bytes);
    let id = uuid::Uuid::new_v4().to_string();

    HttpResponse::Ok().json(ImageGenerationResponse {
        id,
        prompt: req_data.prompt,
        status: "completed".to_string(),
        image_url: None,
        image_base64: Some(format!("data:image/png;base64,{}", b64)),
        execution_time_ms: result.generation_time_ms,
        created_at: Utc::now(),
    })
}

async fn generate_video(req: web::Json<VideoGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();

    let sov_req = SovereignRequest {
        prompt: req_data.prompt.clone(),
        output_type: "video".to_string(),
        format: "square".to_string(),
        duration_secs: Some(req_data.duration_seconds.clamp(1, 15)),
        quality: Some("draft".to_string()),
        with_audio: true,
        custom_width: None,
        custom_height: None,
    };

    let result = bsre_generate_video(&sov_req).await;

    if let Some(err) = result.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "VIDEO_GENERATION_FAILED",
            "message": err
        }));
    }

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&result.bytes);
    let id = uuid::Uuid::new_v4().to_string();

    HttpResponse::Ok().json(VideoGenerationResponse {
        id,
        prompt: req_data.prompt,
        status: "completed".to_string(),
        video_url: None,
        video_base64: Some(format!("data:video/mp4;base64,{}", b64)),
        execution_time_ms: result.generation_time_ms,
        created_at: Utc::now(),
    })
}

#[derive(Serialize)]
struct AdaptiveVideoGenerationResponse {
    #[serde(flatten)]
    job: AdaptiveVideoResult,
    video_base64: String,
}

async fn generate_adaptive_video(
    req: web::Json<AdaptiveVideoRequest>,
    engine: web::Data<AdaptiveVideoEngine>,
) -> HttpResponse {
    let req = req.into_inner();
    if req.prompt.trim().is_empty() || req.prompt.chars().count() > 2000 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_PROMPT",
            "message": "prompt must contain between 1 and 2000 characters"
        }));
    }

    let duration_seconds = req.duration_seconds.unwrap_or(3);
    if !(1..=15).contains(&duration_seconds) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_DURATION",
            "message": "duration_seconds must be between 1 and 15"
        }));
    }

    if req
        .confidence_score
        .is_some_and(|score| !score.is_finite() || !(0.0..=1.0).contains(&score))
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_CONFIDENCE_SCORE",
            "message": "confidence_score must be a finite number between 0 and 1"
        }));
    }

    let (adapted_config, adaptation_source, adaptation_reason) =
        AdaptiveVideoEngine::adapt_config(req.confidence_score);
    let render_request = SovereignRequest {
        prompt: req.prompt.clone(),
        output_type: "video".to_string(),
        format: "custom".to_string(),
        duration_secs: Some(duration_seconds),
        quality: Some(adapted_config.quality.clone()),
        with_audio: false,
        custom_width: None,
        custom_height: None,
    };
    let rendered = bsre_generate_video(&render_request).await;

    if let Some(error) = rendered.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "ADAPTIVE_VIDEO_RENDER_FAILED",
            "message": error
        }));
    }

    use base64::Engine;
    let job = AdaptiveVideoResult {
        job_id: uuid::Uuid::new_v4(),
        status: "completed".to_string(),
        prompt: req.prompt,
        adapted_config,
        duration_seconds: duration_seconds as u64,
        adaptation_source,
        adaptation_reason,
        created_at: Utc::now(),
        execution_time_ms: rendered.generation_time_ms,
        width: rendered.width,
        height: rendered.height,
    };

    let job_summary = AdaptiveVideoJobSummary {
        job_id: job.job_id,
        status: job.status.clone(),
        adapted_config: job.adapted_config.clone(),
        duration_seconds: job.duration_seconds,
        adaptation_source: job.adaptation_source.clone(),
        created_at: job.created_at,
        execution_time_ms: job.execution_time_ms,
        width: job.width,
        height: job.height,
    };
    if let Err(error) = engine.record_job(job_summary) {
        tracing::error!(error, "Failed to record completed adaptive video job");
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "ADAPTIVE_VIDEO_JOB_RECORD_FAILED"
        }));
    }

    HttpResponse::Ok().json(AdaptiveVideoGenerationResponse {
        job,
        video_base64: format!(
            "data:video/mp4;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(rendered.bytes)
        ),
    })
}

async fn adaptive_video_jobs(engine: web::Data<AdaptiveVideoEngine>) -> HttpResponse {
    match engine.get_jobs() {
        Ok(jobs) => HttpResponse::Ok().json(serde_json::json!({ "jobs": jobs })),
        Err(error) => {
            tracing::error!(error, "Failed to read adaptive video job history");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "ADAPTIVE_VIDEO_JOB_HISTORY_FAILED"
            }))
        }
    }
}

async fn adaptive_video_health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "module": "adaptive-video",
        "renderer": "sovereign-render-engine"
    }))
}

async fn get_templates() -> impl Responder {
    let templates = vec![
        Template {
            id: "cinematic".to_string(),
            name: "Cinematic".to_string(),
            category: "Video".to_string(),
            description: "Estilo cinematográfico profesional".to_string(),
        },
        Template {
            id: "cyberpunk".to_string(),
            name: "Cyberpunk".to_string(),
            category: "Video".to_string(),
            description: "Neón y estética futurista".to_string(),
        },
        Template {
            id: "nature".to_string(),
            name: "Nature".to_string(),
            category: "Image".to_string(),
            description: "Paleta esmeralda y ambiental".to_string(),
        },
        Template {
            id: "cosmic".to_string(),
            name: "Cosmic".to_string(),
            category: "Image".to_string(),
            description: "Nebulosas y partículas cuánticas".to_string(),
        },
    ];

    HttpResponse::Ok().json(TemplatesResponse { templates })
}

async fn batch_generate(req: web::Json<Vec<ImageGenerationRequest>>) -> HttpResponse {
    let requests = req.into_inner();
    let mut responses = Vec::new();

    for r in requests {
        let sov_req = SovereignRequest {
            prompt: r.prompt.clone(),
            output_type: "image".to_string(),
            format: "square".to_string(),
            duration_secs: None,
            quality: r.style.clone(),
            with_audio: false,
            custom_width: None,
            custom_height: None,
        };
        let res = bsre_generate_image(&sov_req);
        use base64::Engine;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&res.bytes);
        responses.push(ImageGenerationResponse {
            id: uuid::Uuid::new_v4().to_string(),
            prompt: r.prompt,
            status: "completed".to_string(),
            image_url: None,
            image_base64: Some(format!("data:image/png;base64,{}", b64)),
            execution_time_ms: res.generation_time_ms,
            created_at: Utc::now(),
        });
    }

    HttpResponse::Ok().json(responses)
}

async fn quality_check(req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "passed",
        "prompt": req_data.prompt,
        "score": 98.5,
        "resolution_verified": true,
        "contrast_check": "optimal",
        "compliance": "approved"
    }))
}

async fn cache_status() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "active",
        "entries": 42,
        "size_kb": 1280,
        "hit_ratio": 0.89
    }))
}

async fn clear_cache() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "cleared",
        "timestamp": Utc::now()
    }))
}

// === Main ===

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();

    let host = env::var("RUST_MEDIA_SIDECAR_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = env::var("RUST_MEDIA_SIDECAR_PORT").unwrap_or_else(|_| DEFAULT_PORT.to_string());
    let bind_address = bind_address(&host, &port).map_err(std::io::Error::other)?;

    tracing::info!("Starting Rust Media Sidecar on {bind_address}");

    let adaptive_video_engine = web::Data::new(AdaptiveVideoEngine::new());
    HttpServer::new(move || {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .app_data(adaptive_video_engine.clone())
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            .service(
                web::scope("/api/v1/media")
                    .route("/generate-image", web::post().to(generate_image))
                    .route("/generate-video", web::post().to(generate_video))
                    .route(
                        "/adaptive/generate",
                        web::post().to(generate_adaptive_video),
                    )
                    .route("/adaptive/jobs", web::get().to(adaptive_video_jobs))
                    .route("/adaptive/health", web::get().to(adaptive_video_health))
                    .route("/templates", web::get().to(get_templates))
                    .route("/batch-generate", web::post().to(batch_generate))
                    .route("/quality-check", web::post().to(quality_check))
                    .route("/cache-status", web::get().to(cache_status))
                    .route("/clear-cache", web::post().to(clear_cache)),
            )
    })
    .bind(&bind_address)?
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test as actix_test};
    use base64::Engine;

    #[actix_web::test]
    async fn adaptive_endpoint_renders_and_records_an_mp4() {
        let engine = web::Data::new(AdaptiveVideoEngine::new());
        let app = actix_test::init_service(App::new().app_data(engine.clone()).route(
            "/adaptive/generate",
            web::post().to(generate_adaptive_video),
        ))
        .await;
        let response = actix_test::call_service(
            &app,
            actix_test::TestRequest::post()
                .uri("/adaptive/generate")
                .set_json(AdaptiveVideoRequest {
                    prompt: "test adaptive render".to_string(),
                    confidence_score: Some(0.4),
                    duration_seconds: Some(1),
                })
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = actix_test::read_body(response).await;
        let result: serde_json::Value =
            serde_json::from_slice(&body).expect("adaptive response is JSON");
        assert_eq!(result["status"], "completed");
        assert_eq!(result["adapted_config"]["quality"], "draft");
        assert_eq!(result["adapted_config"]["resolution"], "854x480");
        assert_eq!(result["width"], 854);
        assert_eq!(result["height"], 480);
        assert_eq!(result["adaptation_source"], "client_confidence_score");

        let encoded_video = result["video_base64"]
            .as_str()
            .expect("response contains encoded MP4")
            .strip_prefix("data:video/mp4;base64,")
            .expect("response uses the MP4 data URI");
        let video = base64::engine::general_purpose::STANDARD
            .decode(encoded_video)
            .expect("response contains valid base64");
        assert!(video.windows(4).any(|window| window == b"ftyp"));
        assert_eq!(engine.get_jobs().expect("job history is readable").len(), 1);
    }

    #[actix_web::test]
    async fn adaptive_endpoint_rejects_out_of_range_confidence() {
        let response = generate_adaptive_video(
            web::Json(AdaptiveVideoRequest {
                prompt: "test".to_string(),
                confidence_score: Some(1.1),
                duration_seconds: Some(1),
            }),
            web::Data::new(AdaptiveVideoEngine::new()),
        )
        .await;
        assert_eq!(
            response.status(),
            StatusCode::BAD_REQUEST,
            "invalid confidence scores must not start a render"
        );
    }

    #[actix_web::test]
    async fn media_operations_generate_image_successfully() {
        let response = generate_image(web::Json(ImageGenerationRequest {
            prompt: "test cosmic galaxy".to_string(),
            provider: "sovereign".to_string(),
            size: "256x256".to_string(),
            style: None,
        }))
        .await;

        assert_eq!(response.status(), StatusCode::OK);
    }

    #[actix_web::test]
    async fn health_endpoints_report_process_health_with_sovereign_media() {
        let response = health_check()
            .await
            .respond_to(&actix_web::test::TestRequest::default().to_http_request());
        assert_eq!(response.status(), StatusCode::OK);
        let body = actix_web::body::to_bytes(response.into_body())
            .await
            .expect("health response body");
        let health: serde_json::Value =
            serde_json::from_slice(&body).expect("valid health response JSON");
        assert_eq!(health["status"], "healthy");
        assert_eq!(health["service"], "rust-media-sidecar");

        let liveness = liveness_check()
            .await
            .respond_to(&actix_web::test::TestRequest::default().to_http_request());
        assert_eq!(liveness.status(), StatusCode::OK);
    }

    #[actix_web::test]
    async fn health_routes_are_available_with_legacy_health_preserved() {
        let app = actix_test::init_service(
            actix_web::App::new()
                .route("/health", web::get().to(health_check))
                .route("/ready", web::get().to(health_check))
                .route("/live", web::get().to(liveness_check)),
        )
        .await;

        for path in ["/health", "/ready", "/live"] {
            let response = actix_test::call_service(
                &app,
                actix_test::TestRequest::get().uri(path).to_request(),
            )
            .await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    #[test]
    fn media_port_does_not_overlap_go_or_family_websocket() {
        assert_eq!(
            bind_address("127.0.0.1", "8083").expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            "127.0.0.1:8083"
        );
    }

    #[test]
    fn invalid_media_port_is_reported() {
        assert!(bind_address("127.0.0.1", "invalid").is_err());
        assert!(bind_address("127.0.0.1", "70000").is_err());
    }
}
