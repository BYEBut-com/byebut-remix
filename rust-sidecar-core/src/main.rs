// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Sidecar Core - Main entry point
//!
//! This is the main binary that runs the Rust sidecar CORE service.
//! It provides REST API and WebSocket endpoints for core features only:
//! - 5 Superpoderes: Intelligence Engine, Crypto Envelope, CO2 Tracker, Security Sentry, Energy Discovery
//! - Blind Relay (E2E encrypted synchronization)
//! - Wellness Engine (curfew, habits, fatigue)
//! - XP Calculator (gamification logic)
//! - Auth Engine (JWT authentication)
//! - Policy Validator (compliance enforcement)
//! - DRP Orchestrator (Disaster Recovery)
//! - ESG Reporting Engine (GRI, SASB, TCFD, ESRS)
//! - Nuclear IAEA Integration (7 modules)
//! - Service Bridge (inter-service communication)

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
#![cfg_attr(
    test,
    allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)
)]

use actix_cors::Cors;
use actix_governor::{Governor, GovernorConfigBuilder};
use actix_web::http::header;
use actix_web::{middleware, web, App, HttpResponse, HttpServer};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator; // Wave 4 Task 6.1: Meta-Orchestrator integration
use rust_sidecar_core::compliance::{init_compliance, start_compliance_monitor};
use rust_sidecar_core::init_logging;
use rust_sidecar_core::modules::blind_relay;
use rust_sidecar_core::modules::co2_tracker::Co2Tracker;
use rust_sidecar_core::modules::drp_orchestrator::DrpOrchestrator;
use rust_sidecar_core::modules::esg_reporting_engine::EsgReportingEngine;
use rust_sidecar_core::modules::policy_validator::PolicyValidator;
use rust_sidecar_core::modules::security_sentry::SecuritySentry;
use rust_sidecar_core::modules::system_bridge::SystemBridge;
use rust_sidecar_core::modules::xp_calculator::XpCalculator;
use rust_sidecar_core::services::{ServiceBridge, ServiceHealth};
use rust_sidecar_core::telemetry::{init_telemetry, start_memory_sampler};
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::env;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tracing::info;

// Constants
const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8091;
const DEFAULT_WORKERS: usize = 4;
const HEALTH_CHECK_TIMEOUT: Duration = Duration::from_millis(1200);

// ─── Helper Functions for Initialization ─────────────────────────────────────

async fn init_database() -> (PgPool, String) {
    let mut database_url = env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/byebut".to_string());

    // sqlx only accepts disable, allow, prefer, require, verify-ca, verify-full
    if database_url.contains("sslmode=no-verify") {
        database_url = database_url.replace("sslmode=no-verify", "sslmode=require");
    }

    let pool = match PgPoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await
    {
        Ok(pool) => {
            tracing::info!("Connected to PostgreSQL database");
            pool
        }
        Err(err) => {
            tracing::warn!(
                "PostgreSQL unavailable at startup ({}). Starting in degraded mode with lazy connection pool.",
                err
            );
            match PgPoolOptions::new()
                .max_connections(10)
                .connect_lazy(&database_url)
            {
                Ok(p) => p,
                Err(lazy_err) => {
                    tracing::error!(
                        "Lazy PostgreSQL pool could not initialize ({}). Attempting local development URL.",
                        lazy_err
                    );
                    match PgPoolOptions::new()
                        .max_connections(10)
                        .connect_lazy("postgres://postgres:postgres@localhost:5432/byebut")
                    {
                        Ok(p) => p,
                        Err(fallback_err) => {
                            tracing::error!(
                                "Fallback PostgreSQL URL failed ({}). Exiting cleanly.",
                                fallback_err
                            );
                            std::process::exit(1);
                        }
                    }
                }
            }
        }
    };

    (pool, database_url)
}

fn default_host(is_production: bool) -> &'static str {
    if is_production {
        "0.0.0.0"
    } else {
        DEFAULT_HOST
    }
}

fn is_production_mode(host: &str, node_env: &str, railway_marker_present: bool) -> bool {
    railway_marker_present
        || (node_env == "production" && host != "127.0.0.1" && host != "localhost")
}

static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();
static START_INSTANT: OnceLock<std::time::Instant> = OnceLock::new();

/// GET /metrics — formato Prometheus (text 0.0.4) para scrape del mesh.
async fn prometheus_metrics() -> HttpResponse {
    let start = START_INSTANT.get_or_init(std::time::Instant::now);
    let body = rust_shared_modules::prometheus::render(&[(
        "byebut_sidecar_core_uptime_seconds",
        "Uptime del sidecar-core en segundos",
        start.elapsed().as_secs_f64(),
    )]);
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    if matches!(req.path(), "/live" | "/ready" | "/health") {
        return next.call(req).await;
    }

    if let Some(expected) = SIDECAR_API_KEY.get().and_then(|k| k.as_deref()) {
        let header_key = req
            .headers()
            .get("x-sidecar-key")
            .and_then(|v| v.to_str().ok());
        let query_key = req
            .query_string()
            .split('&')
            .find_map(|pair| pair.strip_prefix("key=").map(str::to_string));
        let provided = header_key.map(str::to_string).or(query_key);

        if provided.as_deref() != Some(expected) {
            return Err(actix_web::error::ErrorUnauthorized(
                "invalid or missing X-Sidecar-Key",
            ));
        }

        // Firma HMAC por request (anti-TOFU/replay): ver sidecar_auth.
        let sig_ts = req
            .headers()
            .get("x-sidecar-ts")
            .and_then(|v| v.to_str().ok());
        let sig = req
            .headers()
            .get("x-sidecar-sig")
            .and_then(|v| v.to_str().ok());
        if let Err(msg) = rust_shared_modules::sidecar_auth::guard_check(
            req.method().as_str(),
            req.path(),
            sig_ts,
            sig,
            expected,
        ) {
            return Err(actix_web::error::ErrorUnauthorized(msg));
        }
    }

    next.call(req).await
}

#[allow(dead_code)]
fn not_implemented(feature: &'static str) -> HttpResponse {
    HttpResponse::NotImplemented().json(serde_json::json!({
        "error": "CORE_ENDPOINT_NOT_IMPLEMENTED",
        "feature": feature
    }))
}

// WebSocket handler for subagents logs - simple echo implementation
async fn subagents_logs_ws(
    _req: actix_web::HttpRequest,
    _stream: web::Payload,
) -> Result<HttpResponse, actix_web::Error> {
    // For now, return a simple text response instead of full WebSocket
    // This is a temporary fix to prevent the 400 error
    Ok(HttpResponse::Ok()
        .content_type("text/plain")
        .body("WebSocket logs endpoint - logs available via HTTP polling"))
}

#[derive(serde::Serialize)]
struct HealthResponse {
    status: String,
    service: String,
    version: String,
    timestamp: String,
    database: &'static str,
    dependencies: Vec<ServiceHealth>,
}

#[derive(serde::Serialize)]
struct LivenessResponse {
    status: &'static str,
    service: &'static str,
    version: &'static str,
    timestamp: String,
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(LivenessResponse {
        status: "alive",
        service: "rust-sidecar-core",
        version: env!("CARGO_PKG_VERSION"),
        timestamp: chrono::Utc::now().to_rfc3339(),
    })
}

async fn database_health_check(db_pool: &PgPool) -> bool {
    match tokio::time::timeout(
        HEALTH_CHECK_TIMEOUT,
        sqlx::query("SELECT 1").execute(db_pool),
    )
    .await
    {
        Ok(Ok(_)) => true,
        Ok(Err(error)) => {
            tracing::error!(error = %error, "PostgreSQL health check failed");
            false
        }
        Err(_) => {
            tracing::error!(
                timeout_ms = HEALTH_CHECK_TIMEOUT.as_millis() as u64,
                "PostgreSQL health check timed out"
            );
            false
        }
    }
}

async fn health_check(
    db_pool: web::Data<PgPool>,
    bridge: web::Data<Arc<ServiceBridge>>,
) -> HttpResponse {
    let (database_healthy, media_res) = tokio::join!(
        database_health_check(db_pool.get_ref()),
        tokio::time::timeout(
            Duration::from_millis(800),
            bridge.health_check("rust-media-sidecar"),
        )
    );
    let dependencies = match media_res {
        Ok(Ok(health)) => vec![health],
        Ok(Err(error)) => {
            tracing::warn!(error = %error, "Media sidecar health check failed");
            vec![ServiceHealth {
                name: "rust-media-sidecar".to_string(),
                status: "unavailable".to_string(),
                version: "unknown".to_string(),
                timestamp: chrono::Utc::now().to_rfc3339(),
            }]
        }
        Err(_) => vec![ServiceHealth {
            name: "rust-media-sidecar".to_string(),
            status: "timeout".to_string(),
            version: "unknown".to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
        }],
    };

    let response = HealthResponse {
        status: if database_healthy {
            "healthy"
        } else {
            "degraded"
        }
        .to_string(),
        service: "rust-sidecar-core".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        database: if database_healthy {
            "connected"
        } else {
            "unavailable"
        },
        dependencies,
    };
    // 503 cuando la base de datos está caída: /ready y /health son probes de
    // readiness — reportar healthy sin DB rompería el balanceo de carga.
    // El body sigue detallando "degraded" para monitoreo.
    if database_healthy {
        HttpResponse::Ok().json(response)
    } else {
        HttpResponse::ServiceUnavailable().json(response)
    }
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize logging
    init_logging();
    let workspace_env = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../.env");
    if workspace_env.is_file() {
        dotenvy::from_path(&workspace_env).map_err(|error| {
            std::io::Error::other(format!(
                "Failed to load workspace environment file {}: {error}",
                workspace_env.display()
            ))
        })?;
        tracing::info!(path = %workspace_env.display(), "Loaded workspace environment");
    } else if let Err(error) = dotenvy::dotenv() {
        tracing::warn!(error = %error, "No environment file loaded; relying on process environment");
    }

    let _ = START_INSTANT.set(std::time::Instant::now());

    // Load environment variables
    let node_env = env::var("NODE_ENV").unwrap_or_default();
    let railway_marker_present = env::var("RAILWAY_ENVIRONMENT").is_ok();
    let production_environment =
        node_env.eq_ignore_ascii_case("production") || railway_marker_present;
    let host =
        env::var("HOST").unwrap_or_else(|_| default_host(production_environment).to_string());
    let port = match env::var("RUST_SIDECAR_CORE_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);
    let is_production = is_production_mode(&host, &node_env, railway_marker_present);
    tracing::info!(
        host = %host,
        node_env = %node_env,
        is_production,
        railway_marker_present,
        "Runtime mode selected"
    );
    let local_frontend_origins = ["http://localhost:3100", "http://127.0.0.1:3100"];
    let is_loopback_origin = |origin: &str| {
        origin
            .strip_prefix("http://")
            .and_then(|authority| authority.split_once(':'))
            .is_some_and(|(hostname, port)| {
                matches!(hostname, "localhost" | "127.0.0.1") && port.parse::<u16>().is_ok()
            })
    };
    let cors_allowed_origins = env::var("CORS_ALLOWED_ORIGINS")
        .map(|origins| {
            origins
                .split(',')
                .map(str::trim)
                .filter(|origin| {
                    !origin.is_empty()
                        && !origin.contains('*')
                        && (is_production
                            || local_frontend_origins.contains(origin)
                            || is_loopback_origin(origin))
                })
                .map(str::to_owned)
                .collect::<Vec<_>>()
        })
        .unwrap_or_else(|_| {
            if is_production {
                Vec::new()
            } else {
                local_frontend_origins
                    .iter()
                    .map(|origin| (*origin).to_owned())
                    .collect()
            }
        });
    if cors_allowed_origins.is_empty() {
        tracing::warn!(
            "No CORS origins are allowed; configure CORS_ALLOWED_ORIGINS explicitly when needed"
        );
    }

    // ─── Database (PostgreSQL) ─────────────────────────────────────────
    let (db_pool, _database_url) = init_database().await;

    // ─── SWARM_HARNESS + Supabase TraceSink (2026-11-18 WIRE_IT) ────────
    // swarm_integration existía declarado pero nunca inicializado.
    // Best-effort: si la DB está degradada el harness queda off y los
    // endpoints /api/v1/swarm-gate responden initialized:false.
    match rust_sidecar_core::swarm_integration::init_swarm_harness(db_pool.clone()).await {
        Ok(()) => tracing::info!("[SWARM_HARNESS] inicializado con Supabase backend"),
        Err(e) => tracing::warn!("[SWARM_HARNESS] init falló (degraded): {}", e),
    }

    // NOTE: JWT_SECRET is still read by modules that need it (e.g. DRP device
    // JWTs). There is no AuthEngine in this crate — user auth lives in
    // rust-sidecar (GoTrue/Supabase). Do not reintroduce a local fake auth.

    // Optional shared-secret guard for non-health routes. When SIDECAR_API_KEY is
    // set, callers must send `X-Sidecar-Key` (or `?key=` for WebSocket clients).
    // Localhost callers are unaffected only if the key is unset; once set, all
    // non-health traffic requires the key regardless of origin.
    let sidecar_api_key = env::var("SIDECAR_API_KEY").ok().filter(|k| !k.is_empty());
    if host != DEFAULT_HOST && sidecar_api_key.is_none() {
        tracing::warn!(
            host = %host,
            "SIDECAR WARNING: bound to non-localhost interface WITHOUT SIDECAR_API_KEY — \
             all API routes are reachable by anyone who can connect"
        );
    }
    let _ = SIDECAR_API_KEY.set(sidecar_api_key);

    // Initialize blind relay state
    let relay_state = Arc::new(Mutex::new(blind_relay::BlindRelayState::new()));
    let system_bridge = Arc::new(SystemBridge::new());

    // ─── Service Bridge (Inter-Service Communication) ───────────────────
    let service_bridge = Arc::new(ServiceBridge::new());
    tracing::info!("[ServiceBridge] Inicializado - Registro de microservicios activo");

    // ─── Initialize Core Modules ─────────────────────────────────────────────
    let co2_wal_dir = std::env::var("BYEBUT_CO2_WAL_DIR")
        .unwrap_or_else(|_| ".local-runtime/co2-wal".to_string());
    let co2_tracker = Arc::new(Co2Tracker::with_wal_dir(co2_wal_dir));
    let drp_orchestrator = Arc::new(DrpOrchestrator::new());
    let esg_engine = Arc::new(EsgReportingEngine::new());
    let policy_validator = Arc::new(PolicyValidator::new());
    let security_sentry = Arc::new(SecuritySentry::new());
    let xp_calculator = Arc::new(XpCalculator::new());

    // Wave 4 Task 6.1: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            tracing::info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            Arc::new(orchestrator)
        }
        Err(e) => {
            tracing::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    tracing::info!("[Core Modules] Inicializados - 5 Superpoderes + DRP + ESG + Nuclear IAEA + Meta-Orchestrator");

    // ─── Initialize SPARK Telemetry ───────────────────────────────────────────
    let telemetry = init_telemetry();
    let telemetry_sampler = telemetry.clone();
    tokio::spawn(async move {
        start_memory_sampler(telemetry_sampler, 30).await;
    });
    tracing::info!("[SPARK] Telemetría de memoria activa - muestreo cada 30s");

    // ─── Initialize GUARDIAN Compliance ────────────────────────────────────────
    let compliance = init_compliance();
    let compliance_monitor = compliance.clone();
    tokio::spawn(async move {
        start_compliance_monitor(compliance_monitor, 60).await;
    });
    tracing::info!("[GUARDIAN] Monitor de compliance activo - verificación cada 60s");

    // ─── CO2 WAL checkpoint periódico ─────────────────────────────────────
    // append_wal_event corre por evento en process_real_time_event; acá se
    // materializa el snapshot Merkle atómico (A/B) que acelera el recovery.
    {
        let co2_tracker_ckpt = co2_tracker.clone();
        tokio::spawn(async move {
            let interval_secs = std::env::var("BYEBUT_CO2_WAL_CHECKPOINT_SECS")
                .ok()
                .and_then(|v| v.parse::<u64>().ok())
                .filter(|v| *v > 0)
                .unwrap_or(300);
            let mut ticker =
                tokio::time::interval(std::time::Duration::from_secs(interval_secs));
            ticker.tick().await; // consumir el tick inmediato
            loop {
                ticker.tick().await;
                match co2_tracker_ckpt.checkpoint_wal() {
                    Ok(Some(root)) => {
                        tracing::info!(merkle_root = %root, "CO2 WAL checkpoint written")
                    }
                    Ok(None) => {}
                    Err(e) => tracing::warn!("CO2 WAL checkpoint failed: {e}"),
                }
            }
        });
        tracing::info!("[CO2Tracker] WAL checkpoint periódico activo (default 300s)");
    }

    // ─── Start HTTP Server ───────────────────────────────────────────────
    let workers = env::var("WORKERS")
        .unwrap_or_else(|_| DEFAULT_WORKERS.to_string())
        .parse::<usize>()
        .unwrap_or(DEFAULT_WORKERS);

    info!("Starting rust-sidecar-core on {}", bind_address);

    // Clone CORS origins for use in server closure
    let cors_allowed_origins_clone = Arc::new(cors_allowed_origins);
    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.1

    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind_address) {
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
        let cors_origins = cors_allowed_origins_clone.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.1
                                                                      // Configure CORS
        let cors = Cors::default()
            .allowed_origin_fn(move |origin, _req_head| {
                let origin_str = origin.to_str().unwrap_or("");
                cors_origins.iter().any(|allowed| {
                    allowed == origin_str || (!is_production && is_loopback_origin(origin_str))
                })
            })
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec![
                header::AUTHORIZATION,
                header::ACCEPT,
                header::CONTENT_TYPE,
            ])
            .max_age(3600);

        // Configure rate limiting
        let governor_conf = Box::new(
            match GovernorConfigBuilder::default()
                .seconds_per_request(1)
                .burst_size(30)
                .finish()
            {
                Some(cfg) => cfg,
                None => {
                    tracing::error!("GovernorConfigBuilder: invalid rate-limit configuration");
                    std::process::exit(1);
                }
            },
        );

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .wrap(Governor::new(&governor_conf))
            .wrap(middleware::from_fn(sidecar_api_key_guard))
            .configure(rust_sidecar_core::api::co2::configure)
            .configure(rust_sidecar_core::api::crypto::configure)
            .configure(rust_sidecar_core::api::sentry::configure)
            .configure(rust_sidecar_core::api::intelligence::configure)
            .configure(rust_sidecar_core::api::swarm_gate::configure)
            .configure(rust_sidecar_core::api::esg_drp::configure)
            .configure(rust_sidecar_core::api::esg_unified::configure)
            .configure(rust_sidecar_core::api::imperial_intelligence::configure)
            .configure(rust_sidecar_core::api::wellness::configure)
            .configure(rust_sidecar_core::api::blind_relay::configure)
            .app_data(web::Data::new(db_pool.clone()))
            .app_data(web::Data::new(relay_state.clone()))
            .app_data(web::Data::new(system_bridge.clone()))
            .app_data(web::Data::new(service_bridge.clone()))
            .app_data(web::Data::new(co2_tracker.clone()))
            .app_data(web::Data::new(drp_orchestrator.clone()))
            .app_data(web::Data::new(esg_engine.clone()))
            .app_data(web::Data::new(policy_validator.clone()))
            .app_data(web::Data::new(security_sentry.clone()))
            .app_data(web::Data::new(xp_calculator.clone()))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.1: Meta-Orchestrator registration
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            .route("/metrics", web::get().to(prometheus_metrics))
            .route(
                "/api/v1/subagents/logs/ws",
                web::get().to(subagents_logs_ws),
            )
            // zkp_relay_auth ANTES de zkp para evitar prefix shadowing (/api/v1/zkp)
            .configure(rust_sidecar_core::api::zkp_relay_auth::configure)
            .configure(rust_sidecar_core::api::zkp::configure)
        // Temporarily disabled due to pqcrypto compilation issues on Windows
        // .configure(rust_sidecar_core::api::certificates::configure)
    })
    .bind(&bind_address)?
    .workers(workers)
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::{health_check, liveness_check, not_implemented};
    use actix_web::{body::to_bytes, http::StatusCode, test as actix_test, web, App};
    use rust_sidecar_core::services::ServiceBridge;
    use sqlx::postgres::PgPoolOptions;
    use std::{sync::Arc, time::Duration};

    #[test]
    fn core_default_port_avoids_rust_sidecar_collision() {
        // 8080 belongs to rust-sidecar (Blockchain L1 monolith). sidecar-core
        // defaults to 8091; scripts/setup/start-all-sidecars.ps1 still pins
        // RUST_SIDECAR_CORE_PORT=8080 explicitly when it owns the port.
        assert_eq!(super::DEFAULT_PORT, 8091);
    }

    #[test]
    fn unhandled_feature_reports_not_implemented() {
        for feature in ["future-quantum-mesh", "unsupported-legacy-sync"] {
            assert_eq!(
                not_implemented(feature).status(),
                StatusCode::NOT_IMPLEMENTED
            );
        }
    }

    #[actix_web::test]
    async fn health_check_reports_database_outage_as_service_unavailable() {
        let pool = PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(100))
            .connect_lazy("postgresql://test:test@127.0.0.1:1/test")
            .expect("valid lazy PostgreSQL URL");
        let bridge = Arc::new(ServiceBridge::new());

        let started_at = std::time::Instant::now();
        let response = health_check(web::Data::new(pool), web::Data::new(bridge)).await;
        assert!(started_at.elapsed() < Duration::from_secs(3));
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);

        let body = to_bytes(response.into_body())
            .await
            .expect("health response body");
        let health: serde_json::Value =
            serde_json::from_slice(&body).expect("valid health response JSON");
        assert_eq!(health["status"], "degraded");
        assert_eq!(health["database"], "unavailable");
    }

    #[actix_web::test]
    async fn liveness_check_does_not_depend_on_postgres_or_optional_services() {
        let response = liveness_check().await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body())
            .await
            .expect("liveness response body");
        let liveness: serde_json::Value =
            serde_json::from_slice(&body).expect("valid liveness response JSON");
        assert_eq!(liveness["status"], "alive");
        assert_eq!(liveness["service"], "rust-sidecar-core");
    }

    #[actix_web::test]
    async fn health_routes_preserve_legacy_health_and_separate_liveness() {
        let pool = PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(100))
            .connect_lazy("postgres://postgres:postgres@127.0.0.1:1/test")
            .expect("valid lazy PostgreSQL URL");
        let bridge = Arc::new(ServiceBridge::new());
        let app = actix_test::init_service(
            App::new()
                .app_data(web::Data::new(pool))
                .app_data(web::Data::new(bridge))
                .route("/live", web::get().to(liveness_check))
                .route("/ready", web::get().to(health_check))
                .route("/health", web::get().to(health_check)),
        )
        .await;

        let live = actix_test::call_service(
            &app,
            actix_test::TestRequest::get().uri("/live").to_request(),
        )
        .await;
        assert_eq!(live.status(), StatusCode::OK);

        for path in ["/ready", "/health"] {
            let response = actix_test::call_service(
                &app,
                actix_test::TestRequest::get().uri(path).to_request(),
            )
            .await;
            assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE, "{path}");
        }
    }
}
