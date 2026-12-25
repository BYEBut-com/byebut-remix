//! Rust Game Dev Sidecar - Main Entry Point
//!
//! HTTP server on port 8090 for Game Dev SDK
//! Provides API endpoints for Unity, Unreal, and Godot integration
//! Connects to rust-media-sidecar:8083 for Sovereign Render
//! Integrates Game Learning Engine for continuous improvement

use actix_cors::Cors;
use actix_web::{middleware, web, App, HttpResponse, HttpServer, Responder};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator;
use std::sync::{Arc, OnceLock};
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt}; // Wave 4 Task 6.5: Meta-Orchestrator integration

mod api;
mod modules;
mod services;

#[cfg(test)]
mod tests;

use api::configure_routes;
use modules::game_learning_engine::{GameLearningBridge, GameLearningEngine};

static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();
static START_INSTANT: OnceLock<std::time::Instant> = OnceLock::new();
static DEFAULT_HOST: &str = "127.0.0.1";
static DEFAULT_PORT: u16 = 8090;

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    if matches!(req.path(), "/live" | "/ready" | "/health")
        || req.path().starts_with("/api/v1/referrals/r/")
    {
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

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    dotenvy::dotenv().ok();
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let _ = START_INSTANT.set(std::time::Instant::now());

    // GAME_DEV_SIDECAR_HOST / GAME_DEV_SIDECAR_PORT (default 127.0.0.1:8090)
    let host = std::env::var("GAME_DEV_SIDECAR_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match std::env::var("GAME_DEV_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(std::env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);

    let sidecar_api_key = std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.is_empty());
    if host != DEFAULT_HOST && sidecar_api_key.is_none() {
        tracing::warn!(
            host = %host,
            "SIDECAR WARNING: bound to non-localhost interface WITHOUT SIDECAR_API_KEY — \
             all API routes are reachable by anyone who can connect"
        );
    }
    let _ = SIDECAR_API_KEY.set(sidecar_api_key);

    info!("🎮 ByeBut Game Dev Sidecar starting on {}...", bind_address);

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

    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.5
                                                             // Stores compartidos: el factory de HttpServer corre por worker (6) —
                                                             // instancias creadas adentro quedan fragmentadas por worker.
    let asset_store = Arc::new(api::assets::AssetStore::default());
    let llm_cache = Arc::new(modules::llm_cache::LlmCache::new());
    // History + manifest: instanciados FUERA del factory (compartidos por workers).
    let history_store = Arc::new(api::history::HistoryStore::new());
    let asset_manifest = Arc::new(api::assets::AssetManifest::new());
    // Casino games: catálogo con seeds provably-fair (builtins + generados).
    let casino_catalog = Arc::new(api::casino::CasinoCatalog::new());
    // Kinship — store de referidos multi-marca (JSONL en reports/referrals/).
    let referral_store = Arc::new(modules::referrals::ReferralStore::open(
        modules::referrals::ReferralStore::default_dir(),
    ));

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
        let cors = Cors::permissive();
        let engine = game_learning_engine.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.5
        let asset_store = asset_store.clone();
        let llm_cache = llm_cache.clone();
        let history_store = history_store.clone();
        let asset_manifest = asset_manifest.clone();
        let casino_catalog = casino_catalog.clone();
        let referral_store = referral_store.clone();

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .wrap(middleware::from_fn(sidecar_api_key_guard))
            .app_data(web::Data::new(engine))
            .app_data(web::Data::new(asset_store))
            .app_data(web::Data::new(llm_cache))
            .app_data(web::Data::new(history_store))
            .app_data(web::Data::new(asset_manifest))
            .app_data(web::Data::new(casino_catalog))
            .app_data(web::Data::new(referral_store))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.5: Meta-Orchestrator registration
            // Intelligence endpoints — LLM-backed (Ollama byebut-mistral).
            // OJO: van ANTES de configure_routes — el scope "/api/v1/game-dev"
            // matchea por prefijo y devolvía 404 para /design y /translate.
            .route(
                "/api/v1/game-dev/design",
                web::post().to(api::intelligence::generate_design),
            )
            .route(
                "/api/v1/game-dev/translate",
                web::post().to(api::intelligence::translate_code),
            )
            .route(
                "/api/v1/game-dev/consistency",
                web::post().to(api::intelligence::check_consistency),
            )
            .route(
                "/api/v1/game-dev/learning/metrics",
                web::get().to(get_learning_metrics),
            )
            .route(
                "/api/v1/game-dev/learning/insights",
                web::get().to(get_learning_insights),
            )
            .route(
                "/api/v1/game-dev/learning/suggestions",
                web::get().to(get_learning_suggestions),
            )
            .route(
                "/api/v1/game-dev/services/status",
                web::get().to(get_services_status),
            )
            .route(
                "/api/v1/game-dev/learning/sync",
                web::post().to(sync_learning),
            )
            .route(
                "/api/v1/game-dev/overview",
                web::get().to(game_dev_overview),
            )
            .configure(configure_routes)
            .route("/health", web::get().to(health_check))
            .route("/live", web::get().to(liveness_check))
            .route("/metrics", web::get().to(prometheus_metrics))
    })
    .bind(bind_address)?
    .run()
    .await
}

/// GET /metrics — formato Prometheus (text 0.0.4) para scrape del mesh.
async fn prometheus_metrics() -> HttpResponse {
    let start = START_INSTANT.get_or_init(std::time::Instant::now);
    let body = rust_shared_modules::prometheus::render(&[(
        "byebut_game_dev_sidecar_uptime_seconds",
        "Uptime del game-dev sidecar en segundos",
        start.elapsed().as_secs_f64(),
    )]);
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

/// Liveness probe: 200 sin dependencias — para monitores de latencia
/// (session:check forecast, speed:bench). /health sigue siendo el reporte
/// completo del servicio.
async fn liveness_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "service": "rust-game-dev-sidecar",
    }))
}

async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "rust-game-dev-sidecar",
        "version": "0.1.0",
        "port": std::env::var("GAME_DEV_SIDECAR_PORT").ok().and_then(|v| v.parse::<u16>().ok()).unwrap_or(8090),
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

async fn game_dev_overview(
    engine: web::Data<Arc<GameLearningEngine>>,
    casino_catalog: web::Data<Arc<api::casino::CasinoCatalog>>,
) -> impl Responder {
    let metrics = engine.get_all_metrics().await;
    let games = casino_catalog.list();
    let bridge = crate::services::ServiceBridge::new();
    let uptime_secs = START_INSTANT
        .get()
        .map(|s| s.elapsed().as_secs())
        .unwrap_or(0);
    HttpResponse::Ok().json(serde_json::json!({
        "service": "rust-game-dev-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "uptime_seconds": uptime_secs,
        "casino_games_count": games.len(),
        "learning_domains_tracked": metrics.len(),
        "connected_services": bridge.service_names(),
        "endpoints": [
            "/health", "/metrics", "/api/v1/game-dev/overview",
            "/api/v1/game-dev/casino/games", "/api/v1/game-dev/casino/stats",
            "/api/v1/game-dev/design", "/api/v1/game-dev/translate",
            "/api/v1/game-dev/consistency", "/api/v1/game-dev/consistency/palette",
            "/api/v1/unity/*", "/api/v1/unreal/*", "/api/v1/godot/*", "/api/v1/assets/*"
        ],
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_learning_suggestions(engine: web::Data<Arc<GameLearningEngine>>) -> impl Responder {
    use modules::game_learning_engine::GameLearningDomain;
    let domains = [
        GameLearningDomain::AssetGeneration,
        GameLearningDomain::CharacterConsistency,
        GameLearningDomain::CodeTranslation,
        GameLearningDomain::GameDesign,
        GameLearningDomain::RenderOptimization,
    ];
    let mut out = serde_json::Map::new();
    for d in domains {
        let suggestions = engine.suggest_optimizations(&d).await;
        if !suggestions.is_empty() {
            out.insert(format!("{:?}", d), serde_json::json!(suggestions));
        }
    }
    HttpResponse::Ok().json(serde_json::json!({
        "suggestions": out,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/game-dev/services/status — health de los sidecars que el
/// ServiceBridge conoce (rust-sidecar :8080, media :8083, core :8091).
/// Fail-soft por servicio: uno caído no tumba el reporte de los demás.
async fn get_services_status() -> impl Responder {
    let bridge = crate::services::ServiceBridge::new();
    let mut results = Vec::new();
    for name in bridge.service_names() {
        match bridge.health_check(&name).await {
            Ok(h) => results.push(serde_json::json!({
                "service": if h.service.is_empty() { name.clone() } else { h.service },
                "ok": h.status == "healthy" || h.status == "ok",
                "status": h.status,
                "version": h.version,
            })),
            Err(e) => results.push(serde_json::json!({
                "service": name,
                "ok": false,
                "error": e.to_string(),
            })),
        }
    }
    HttpResponse::Ok().json(serde_json::json!({
        "services": results,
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
        })),
    }
}
