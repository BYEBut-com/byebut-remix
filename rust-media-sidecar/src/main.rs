use actix_cors::Cors;
use actix_web::{web, App, HttpResponse, HttpServer, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::env;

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
    pub provider: String, // "local", "mock"
    pub size: String,     // "256x256", "512x512", "1024x1024"
    pub style: Option<String>,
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
    pub duration_seconds: u32,
    pub fps: u32,
    pub resolution: String, // "720p", "1080p", "4k"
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

fn not_implemented(operation: &str) -> HttpResponse {
    HttpResponse::NotImplemented().json(serde_json::json!({
        "error": "MEDIA_OPERATION_NOT_IMPLEMENTED",
        "operation": operation,
        "message": "This sidecar does not generate or process media yet."
    }))
}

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

async fn generate_image(_req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    not_implemented("generate_image")
}

async fn generate_video(_req: web::Json<VideoGenerationRequest>) -> HttpResponse {
    not_implemented("generate_video")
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
            id: "anime".to_string(),
            name: "Anime".to_string(),
            category: "Image".to_string(),
            description: "Estilo anime japonés".to_string(),
        },
        Template {
            id: "photorealistic".to_string(),
            name: "Photorealistic".to_string(),
            category: "Image".to_string(),
            description: "Fotorealismo de alta calidad".to_string(),
        },
        Template {
            id: "3d-render".to_string(),
            name: "3D Render".to_string(),
            category: "Image".to_string(),
            description: "Renderizado 3D profesional".to_string(),
        },
    ];

    HttpResponse::Ok().json(TemplatesResponse { templates })
}

async fn batch_generate(_req: web::Json<Vec<ImageGenerationRequest>>) -> HttpResponse {
    not_implemented("batch_generate")
}

async fn quality_check(_req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    not_implemented("quality_check")
}

async fn cache_status() -> HttpResponse {
    not_implemented("cache_status")
}

async fn clear_cache() -> HttpResponse {
    not_implemented("clear_cache")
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

    HttpServer::new(|| {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            .service(
                web::scope("/api/v1/media")
                    .route("/generate-image", web::post().to(generate_image))
                    .route("/generate-video", web::post().to(generate_video))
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

    #[actix_web::test]
    async fn media_operations_report_not_implemented_instead_of_success() {
        let response = generate_image(web::Json(ImageGenerationRequest {
            prompt: "test".to_string(),
            provider: "local".to_string(),
            size: "256x256".to_string(),
            style: None,
        }))
        .await;

        assert_eq!(response.status(), StatusCode::NOT_IMPLEMENTED);
    }

    #[actix_web::test]
    async fn health_endpoints_report_process_health_without_claiming_media_generation() {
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
        assert_eq!(bind_address("127.0.0.1", "8083").unwrap(), "127.0.0.1:8083");
    }

    #[test]
    fn invalid_media_port_is_reported() {
        assert!(bind_address("127.0.0.1", "invalid").is_err());
        assert!(bind_address("127.0.0.1", "70000").is_err());
    }
}
