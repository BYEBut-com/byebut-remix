//! rust-tech-lead-sidecar — Director Técnico Autónomo del swarm.
//!
//! Expone:
//!   GET  /live, /health, /metrics
//!   GET  /api/v1/techlead/status
//!   GET  /api/v1/techlead/agents        — salud + prioridad por agente
//!   GET  /api/v1/techlead/cycles        — historial de ciclos
//!   GET  /api/v1/techlead/audit         — tail del audit.jsonl
//!   POST /api/v1/techlead/cycle         — {"agent"?: "Name"} corre un ciclo
//!   POST /api/v1/techlead/halt|resume   — kill-switch
//!   POST /api/v1/techlead/agent/{name}/improve — ciclo forzado a un agente

mod api;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use rust_tech_lead_sidecar::config::Config;
use rust_tech_lead_sidecar::cycle::{AppState, Stats};
use rust_tech_lead_sidecar::engine::Engine;
use rust_tech_lead_sidecar::safety::SafetyState;
use std::sync::Arc;
use tokio::sync::Mutex;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let cfg = Config::from_env();
    tracing::info!(
        "[TECHLEAD] arrancando en {}:{} mode={} root={} interval={}s",
        cfg.host, cfg.port, cfg.mode.as_str(), cfg.root.display(), cfg.cycle_interval_secs
    );

    let state = Arc::new(AppState {
        engine: Engine::new(cfg.clone()),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .unwrap_or_default(),
        safety: Mutex::new(SafetyState::new()),
        cycles: Mutex::new(Vec::new()),
        running: Mutex::new(false),
        started: std::time::Instant::now(),
        stats: Mutex::new(Stats::default()),
        cfg,
    });

    // Scheduler: primer ciclo tras warmup, luego cada interval_secs.
    {
        let st = state.clone();
        let delay = st.cfg.first_cycle_delay_secs;
        let interval = st.cfg.cycle_interval_secs;
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_secs(delay)).await;
            loop {
                let report = rust_tech_lead_sidecar::cycle::run_cycle(&st, None).await;
                tracing::info!("[TECHLEAD] ciclo: {}", report.get("status").and_then(|s| s.as_str()).unwrap_or("?"));
                tokio::time::sleep(std::time::Duration::from_secs(interval)).await;
            }
        });
    }

    let bind = format!("{}:{}", state.cfg.host, state.cfg.port);
    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind) {
                Ok(listener) => {
                    drop(listener);
                    break;
                }
                Err(e)
                    if e.kind() == std::io::ErrorKind::AddrInUse && bind_attempts < 45 =>
                {
                    bind_attempts += 1;
                    tracing::warn!(attempt = bind_attempts, "puerto ocupado (posible huérfano) — reintento en 2s (máx 90s)");
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
                Err(e) => return Err(e.into()),
            }
        }
    }

    HttpServer::new(move || {
        App::new()
            .wrap(Cors::permissive())
            .app_data(web::Data::new(state.clone()))
            .route("/health", web::get().to(api::health))
            .route("/live", web::get().to(api::live))
            .route("/metrics", web::get().to(api::metrics))
            .route("/api/v1/techlead/status", web::get().to(api::status))
            .route("/api/v1/techlead/agents", web::get().to(api::agents))
            .route("/api/v1/techlead/cycles", web::get().to(api::cycles))
            .route("/api/v1/techlead/audit", web::get().to(api::audit))
            .route("/api/v1/techlead/pending", web::get().to(api::pending))
            .route("/api/v1/techlead/pending/{id}/approve", web::post().to(api::approve_pending))
            .route("/api/v1/techlead/pending/{id}/reject", web::post().to(api::reject_pending))
            .route("/api/v1/techlead/cycle", web::post().to(api::run_cycle))
            .route("/api/v1/techlead/halt", web::post().to(api::halt))
            .route("/api/v1/techlead/resume", web::post().to(api::resume))
            .route(
                "/api/v1/techlead/agent/{name}/improve",
                web::post().to(api::improve_agent),
            )
    })
    .bind(&bind)?
    .run()
    .await
}
