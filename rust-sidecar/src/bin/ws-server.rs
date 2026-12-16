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
//! - `SUPABASE_URL` + `SUPABASE_ANON_KEY` (or publishable) — required for `/ws`
//!   auth: GoTrue verifies the JWT signature and PostgREST binds the
//!   `account_id` channel to the token subject. Loaded from `.env` when present.
//! - `SIDECAR_API_KEY` / `INTERNAL_BROADCAST_SECRET` — shared secrets that
//!   `POST /broadcast` requires via `x-sidecar-key` / `x-internal-broadcast-secret`.
//!
//! ## Endpoints
//! - `GET  /ws`        — WebSocket upgrade; clients connect here
//! - `POST /broadcast` — Internal; Express backend pushes events here
//! - `GET  /health`    — Health check
//! - `GET  /live`      — Liveness probe (sin dependencias)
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

    // Load .env files so SUPABASE_URL / SUPABASE_*_KEY (GoTrue token
    // verification + PostgREST account binding) and SIDECAR_API_KEY /
    // INTERNAL_BROADCAST_SECRET (the /broadcast guard) are available without
    // requiring every launcher (pm2, dev.mjs, cargo run) to inject them.
    // dotenvy does NOT override variables already present in the environment.
    // Same lookup order as the main `byebut-sidecar` binary (main.rs).
    let manifest_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    for env_path in [manifest_dir.join(".env"), manifest_dir.join("../.env")] {
        if env_path.is_file() {
            if let Err(error) = dotenvy::from_path(&env_path) {
                tracing::warn!(
                    path = %env_path.display(),
                    %error,
                    "Could not fully load optional environment file"
                );
            }
        }
    }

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
    let health = || async { Json(json!({ "status": "ok", "service": "ws-server" })) };
    let app = build_router(state).merge(Router::new().route("/health", get(health)).route("/live", get(health)));

    // ── Serve ─────────────────────────────────────────────────────────────
    info!("ByeBut WS server starting on ws://{addr}/ws");
    info!("Broadcast endpoint: http://{addr}/broadcast (internal only)");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .unwrap_or_else(|e| panic!("Failed to bind {addr}: {e}"));

    axum::serve(listener, app).await.expect("Axum server error");
}
