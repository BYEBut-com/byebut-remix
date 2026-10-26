//! Rust Game Dev Sidecar - Main Entry Point
//!
//! HTTP server on port 8090 for Game Dev SDK
//! Provides API endpoints for Unity, Unreal, and Godot integration
//! Connects to rust-media-sidecar:8083 for Sovereign Render

use actix_web::{web, App, HttpServer, HttpResponse, Responder, middleware};
use actix_cors::Cors;
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

mod api;
mod modules;
mod services;

use api::configure_routes;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("🎮 ByeBut Game Dev Sidecar starting on port 8090...");

    let bind_address = "127.0.0.1:8090";

    HttpServer::new(|| {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .configure(configure_routes)
            .route("/health", web::get().to(health_check))
    })
    .bind(bind_address)?
    .run()
    .await
}

async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "rust-game-dev-sidecar",
        "version": "0.1.0",
        "port": 8090,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}
