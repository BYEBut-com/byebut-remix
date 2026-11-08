//! Rust Game Dev Sidecar - Main Entry Point
//!
//! HTTP server on port 8090 for Game Dev SDK
//! Provides API endpoints for Unity, Unreal, and Godot integration
//! Connects to rust-media-sidecar:8083 for Sovereign Render
//! Integrates Game Learning Engine for continuous improvement

use actix_web::{web, App, HttpServer, HttpResponse, Responder, middleware};
use actix_cors::Cors;
use std::sync::Arc;
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator; // Wave 4 Task 6.5: Meta-Orchestrator integration

mod api;
mod modules;
mod services;

#[cfg(test)]
mod tests;

use api::configure_routes;
use modules::game_learning_engine::{GameLearningEngine, GameLearningBridge};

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

    // Initialize Game Learning Engine
    let game_learning_engine = Arc::new(GameLearningEngine::new());
    let _learning_bridge = Arc::new(GameLearningBridge::new(game_learning_engine.clone()));

    info!("🧠 Game Learning Engine initialized");

    // Wave 4 Task 6.5: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            Arc::new(orchestrator)
        }
        Err(e) => {
            tracing::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    let bind_address = "127.0.0.1:8090";
    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.5

    HttpServer::new(move || {
        let cors = Cors::permissive();
        let engine = game_learning_engine.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.5

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .app_data(web::Data::new(engine))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.5: Meta-Orchestrator registration
            .configure(configure_routes)
            .route("/health", web::get().to(health_check))
            .route("/api/v1/game-dev/learning/metrics", web::get().to(get_learning_metrics))
            .route("/api/v1/game-dev/learning/insights", web::get().to(get_learning_insights))
            .route("/api/v1/game-dev/learning/sync", web::post().to(sync_learning))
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

async fn get_learning_metrics(engine: web::Data<Arc<GameLearningEngine>>) -> impl Responder {
    let metrics = engine.get_all_metrics().await;
    HttpResponse::Ok().json(serde_json::json!({
        "metrics": metrics,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_learning_insights(engine: web::Data<Arc<GameLearningEngine>>) -> impl Responder {
    let insights = engine.get_insights().await;
    HttpResponse::Ok().json(serde_json::json!({
        "insights": insights,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn sync_learning(engine: web::Data<Arc<GameLearningEngine>>) -> impl Responder {
    let bridge = GameLearningBridge::new(engine.get_ref().clone());
    match bridge.sync_with_sidecar().await {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "status": "synced",
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
            "timestamp": chrono::Utc::now().to_rfc3339()
        }))
    }
}
