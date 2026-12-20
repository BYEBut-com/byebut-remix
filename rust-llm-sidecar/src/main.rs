//! rust-llm-sidecar — servidor de inferencia propio (ByeBut Engine).
//!
//! Expone el protocolo Ollama (/api/generate, /api/chat, /api/embed,
//! /api/tags) sobre runners `llama-server` (llama.cpp, MIT) spawneados
//! por modelo .gguf. Auth por API keys con planes + usage en SQLite
//! (patrón factcheck). Registry: manifests/blobs de Ollama + .gguf
//! sueltos en BYEBUT_LLM_MODELS_DIR.
//!
//! Consumidores: cambiar OLLAMA_URL/BYEBUT_OLLAMA_URL a este puerto —
//! `OllamaClient` y `ollama_embed` funcionan sin cambios.

mod api;
mod billing;
mod config;
mod digest;
mod fusion;
mod models;
mod remote;
mod runner;
mod store;

use actix_cors::Cors;
use actix_web::middleware;
use actix_web::{web, App, HttpServer};
use config::Config;
use runner::RunnerPool;
use std::sync::Arc;
use std::time::Instant;

#[derive(Clone)]
pub struct AppState {
    pub cfg: Arc<Config>,
    pub pool: Arc<RunnerPool>,
    pub http: reqwest::Client,
    pub started: Instant,
    /// ByeBut Fusion: sesiones multi-modelo main+sidekick.
    pub fusion: fusion::FusionRegistry,
    /// Persistent reasoning: tasks /api/v1/persistent en curso
    /// (background responses de OpenAI, polleadas hasta estado terminal).
    pub persistent: Arc<std::sync::Mutex<std::collections::HashMap<String, api::PersistentTask>>>,
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let cfg = Arc::new(Config::from_env());
    store::init(&cfg.db_path);
    let pool = Arc::new(RunnerPool::new(cfg.clone()));

    // Reaper de runners idle.
    {
        let pool = pool.clone();
        let idle = cfg.idle_secs;
        tokio::spawn(async move {
            let mut tick = tokio::time::interval(std::time::Duration::from_secs(60));
            loop {
                tick.tick().await;
                if idle > 0 {
                    pool.evict_idle().await;
                }
            }
        });
    }

    let state = AppState {
        cfg: cfg.clone(),
        pool,
        fusion: Arc::new(std::sync::Mutex::new(std::collections::HashMap::new())),
        persistent: Arc::new(std::sync::Mutex::new(std::collections::HashMap::new())),
        // Timeout del cliente HTTP hacia los runners llama-server.
        // Generaciones largas en CPU (prompts RAG grandes) superan los 600s
        // por defecto y morían con "error sending request" — los agentes
        // del swarm lo reportaban como fallo de generación LLM.
        // BYEBUT_LLM_REQUEST_TIMEOUT_SECS lo hace configurable.
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(
                std::env::var("BYEBUT_LLM_REQUEST_TIMEOUT_SECS")
                    .ok()
                    .and_then(|v| v.parse::<u64>().ok())
                    .filter(|v| *v > 0)
                    .unwrap_or(600),
            ))
            .build()
            .unwrap_or_default(),
        started: Instant::now(),
    };

    let bind = format!("{}:{}", cfg.bind_host, cfg.port);
    tracing::info!(
        "[LLM] rust-llm-sidecar escuchando en http://{} (llama-server: {}, max_runners: {})",
        bind,
        cfg.llama_bin.display(),
        cfg.max_runners
    );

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
        let app = App::new()
            .wrap(Cors::permissive())
            .wrap(middleware::from_fn(api::auth_guard))
            .app_data(web::Data::new(state.clone()))
            // Salud y métricas
            .route("/health", web::get().to(api::health))
            .route("/live", web::get().to(api::live))
            .route("/ready", web::get().to(api::ready))
            .route("/metrics", web::get().to(api::metrics))
            // Protocolo Ollama (compat drop-in)
            .route("/api/tags", web::get().to(api::tags))
            .route("/api/generate", web::post().to(api::generate))
            .route("/api/chat", web::post().to(api::chat))
            .route("/api/embed", web::post().to(api::embed))
            // OpenAI-compatible
            .route("/v1/models", web::get().to(api::openai_models))
            .route(
                "/v1/chat/completions",
                web::post().to(api::openai_chat_completions),
            )
            .route("/v1/embeddings", web::post().to(api::openai_embeddings))
            // Responses API (Astra): persistent reasoning, video/audio
            // understanding, tools. POST crea, GET {id} pollea background.
            .route("/v1/responses", web::post().to(api::openai_responses))
            .route(
                "/v1/responses/{id}",
                web::get().to(api::openai_responses_get),
            )
            // Files API (uploads video/audio para understanding tools)
            .route("/v1/files", web::post().to(api::openai_files_upload))
            .route("/v1/files", web::get().to(api::openai_files_list))
            .route("/v1/files/{id}", web::get().to(api::openai_files_get))
            .route(
                "/v1/files/{id}/content",
                web::get().to(api::openai_files_get_content),
            )
            .route(
                "/v1/files/{id}",
                web::delete().to(api::openai_files_delete),
            )
            // Persistent reasoning: background responses + polling interno
            .route(
                "/api/v1/persistent",
                web::post().to(api::persistent_create),
            )
            .route(
                "/api/v1/persistent/{id}",
                web::get().to(api::persistent_get),
            )
            // Routing por agente
            .route("/api/v1/route", web::post().to(api::route_model))
            // ByeBut Fusion: sesiones multi-modelo main+sidekick
            .route(
                "/api/v1/fusion/models",
                web::get().to(fusion::fusion_models),
            )
            .route(
                "/api/v1/fusion/session",
                web::post().to(fusion::create_session),
            )
            .route(
                "/api/v1/fusion/session/{id}",
                web::get().to(fusion::get_session),
            )
            .route(
                "/api/v1/fusion/session/{id}",
                web::delete().to(fusion::delete_session),
            )
            .route(
                "/api/v1/fusion/session/{id}/turn",
                web::post().to(fusion::session_turn),
            )
            .route(
                "/api/v1/fusion/session/{id}/delegate",
                web::post().to(fusion::session_delegate),
            )
            .route(
                "/api/v1/fusion/session/{id}/switch",
                web::post().to(fusion::session_switch),
            )
            // Billing (patrón factcheck)
            .route("/api/v1/billing/plans", web::get().to(billing::plans))
            .route(
                "/api/v1/billing/checkout",
                web::post().to(billing::checkout),
            )
            .route("/api/v1/billing/webhook", web::post().to(billing::webhook))
            .route(
                "/api/v1/billing/usage-cost",
                web::get().to(billing::usage_cost),
            )
            // Superficie propia
            .route("/api/v1/models", web::get().to(api::list_models))
            .route("/api/v1/cache/stats", web::get().to(api::cache_stats))
            .route("/api/v1/overview", web::get().to(api::overview))
            .route("/api/v1/usage", web::get().to(api::usage))
            .route("/api/v1/admin/keys", web::post().to(api::admin_create_key))
            .route("/api/v1/admin/keys", web::get().to(api::admin_list_keys))
            .route(
                "/api/v1/admin/keys/{key}",
                web::delete().to(api::admin_delete_key),
            )
            // Spec Digestion
            .route("/api/v1/llm/digest-spec", web::post().to(api::digest_spec));

        // Rate-limit global (debate B5): las inferencias LLM son caras —
        // un flood no debe saturar los runners ni el upstream. Defaults
        // permisivos (10 rps sostenido, burst 50). `BYEBUT_GOVERNOR=off`
        // lo desactiva (modo permissive); mismos knobs que :8087.
        let conf = governor_config();
        app.wrap(actix_governor::Governor::new(&conf))
    })
    .bind(&bind)?
    .run()
    .await
}

/// Config del rate-limit global (actix-governor). `BYEBUT_GOVERNOR=off`
/// → modo permissive (nunca bloquea). `BYEBUT_GOVERNOR_MS` = ms mínimos
/// entre requests por IP (default 100 → ~10 rps); `BYEBUT_GOVERNOR_BURST`
/// = ráfaga permitida (default 50).
fn governor_config() -> Box<actix_governor::GovernorConfig<
    actix_governor::PeerIpKeyExtractor,
    actix_governor::governor::middleware::NoOpMiddleware,
>> {
    let off = std::env::var("BYEBUT_GOVERNOR")
        .map(|v| v.trim().eq_ignore_ascii_case("off"))
        .unwrap_or(false);
    let ms = std::env::var("BYEBUT_GOVERNOR_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(100)
        .max(1);
    let burst = std::env::var("BYEBUT_GOVERNOR_BURST")
        .ok()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(50);
    let mut builder = actix_governor::GovernorConfigBuilder::default();
    builder.per_millisecond(ms).burst_size(burst).permissive(off);
    Box::new(
        builder
            .finish()
            .expect("GovernorConfigBuilder: invalid rate-limit configuration"),
    )
}
