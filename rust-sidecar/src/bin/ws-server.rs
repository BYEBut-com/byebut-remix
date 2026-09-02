//! ByeBut dashboard WebSocket server — standalone binary.
//!
//! This is the Axum-based real-time sidecar for the ByeBut Unified Platform
//! Dashboard.  It is intentionally separate from the main actix-web binary
//! (`byebut-sidecar`) so the two can evolve independently.
//!
//! ## Environment variables
//! - `WS_PORT`  — port to listen on (default: 8080)
//! - `WS_HOST`  — interface to bind    (default: 0.0.0.0 in production / 127.0.0.1 locally)
//! - `RAILWAY_ENVIRONMENT` / `NODE_ENV` — detect production vs. local
//!
//! ## Endpoints
//! - `GET  /ws`        — WebSocket upgrade; clients connect here
//! - `POST /broadcast` — Internal; Express backend pushes events here
//! - `GET  /health`    — Liveness probe
//!
//! ## Usage
//! ```bash
//! # Development
//! cargo run --bin ws-server
//!
//! # Production (Railway)
//! cargo run --release --bin ws-server
//! ```

use std::{env, net::SocketAddr, sync::Arc};

use axum::{routing::get, Json, Router};
use byebut_sidecar::websocket::axum_server::{build_router, AppState};
use serde_json::json;
use tracing::info;

#[tokio::main]
async fn main() {
    // ── Logging ───────────────────────────────────────────────────────────
    // Initialise the tracing subscriber.  In production RUST_LOG controls
    // verbosity (e.g. `RUST_LOG=byebut_sidecar=info,tower_http=debug`).
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();

    // ── Bind address ──────────────────────────────────────────────────────
    let is_production = env::var("RAILWAY_ENVIRONMENT").is_ok()
        || env::var("NODE_ENV").unwrap_or_default() == "production";

    let host = env::var("WS_HOST").unwrap_or_else(|_| {
        if is_production {
            "0.0.0.0".to_string()
        } else {
            "127.0.0.1".to_string()
        }
    });
    let port: u16 = env::var("WS_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080);

    let addr: SocketAddr = format!("{host}:{port}")
        .parse()
        .expect("Invalid bind address — check WS_HOST / WS_PORT");

    // ── App state ─────────────────────────────────────────────────────────
    let state = Arc::new(AppState::new());

    // ── Router ────────────────────────────────────────────────────────────
    // Start with the dashboard real-time routes (/ws + /broadcast) then add
    // the shared health check.
    let app = build_router(state).merge(
        Router::new().route(
            "/health",
            get(|| async { Json(json!({ "status": "ok", "service": "ws-server" })) }),
        ),
    );

    // ── Serve ─────────────────────────────────────────────────────────────
    info!("ByeBut WS server starting on ws://{addr}/ws");
    info!("Broadcast endpoint: http://{addr}/broadcast (internal only)");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .unwrap_or_else(|e| panic!("Failed to bind {addr}: {e}"));

    axum::serve(listener, app)
        .await
        .expect("Axum server error");
}
