//! rust-prediction-sidecar - Servicio de predicciones independiente
//!
//! Puerto: 8087
//! Propósito: Motor de predicciones separado del monolito

use actix_web::{middleware::Logger, App, HttpResponse, HttpServer};
use rust_prediction_sidecar::services::ServiceBridge;
use rust_shared_modules::meta_orchestrator::MetaOrchestrator; // Wave 4 Task 6.4: Meta-Orchestrator integration
use std::sync::OnceLock;
use tracing::info;
use tracing_subscriber::{fmt, EnvFilter};

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "alive",
        "service": "rust-prediction-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();
static START_INSTANT: OnceLock<std::time::Instant> = OnceLock::new();
static DEFAULT_HOST: &str = "127.0.0.1";

/// GET /metrics — formato Prometheus (text 0.0.4) para scrape del mesh.
/// Incluye gauges de calidad del battery (legitimacy/quality reports) con
/// caché de 60s: el scrape corre cada 15s pero re-escanear el dataset
/// canónico completo en cada tick sería desperdicio de IO.
static BATTERY_METRICS_CACHE: OnceLock<std::sync::Mutex<Option<(std::time::Instant, String)>>> =
    OnceLock::new();
const BATTERY_METRICS_TTL: std::time::Duration = std::time::Duration::from_secs(60);

fn battery_prometheus_body() -> String {
    use rust_shared_modules::learning::battery as batt;
    use rust_shared_modules::prometheus::{render_labeled, LabeledMetric};

    let cache = BATTERY_METRICS_CACHE.get_or_init(|| std::sync::Mutex::new(None));
    if let Ok(guard) = cache.lock() {
        if let Some((ts, body)) = guard.as_ref() {
            if ts.elapsed() < BATTERY_METRICS_TTL {
                return body.clone();
            }
        }
    }

    let start = START_INSTANT.get_or_init(std::time::Instant::now);
    let mut plain: Vec<(&str, &str, f64)> = vec![(
        "byebut_prediction_sidecar_uptime_seconds",
        "Uptime del prediction sidecar en segundos",
        start.elapsed().as_secs_f64(),
    )];

    // ── Battery quality (quality_report: confidence/elegibilidad) ──
    let qr = batt::quality_report_default();
    plain.extend([
        (
            "byebut_battery_total_records",
            "Records totales en self_generated",
            qr.total_records as f64,
        ),
        (
            "byebut_battery_fine_tune_eligible",
            "Records elegibles para fine-tune (confidence >= 0.7)",
            qr.fine_tune_eligible as f64,
        ),
        (
            "byebut_battery_verified_domains",
            "Domains con al menos un record verificado",
            qr.verified_domains as f64,
        ),
        (
            "byebut_battery_total_domains",
            "Domains totales con records",
            qr.total_domains as f64,
        ),
        (
            "byebut_battery_verified_ratio",
            "Ratio domains verificados / total",
            qr.verified_ratio,
        ),
    ]);

    // ── Battery legitimacy (legitimacy_report: clases de origen) ──
    let lr = batt::legitimacy_report_default();
    let total = lr
        .get("total_records")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as f64;
    let legit = lr
        .get("legit_records")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as f64;
    let legit_ratio = lr
        .get("legit_ratio")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    plain.extend([
        (
            "byebut_battery_legit_total_records",
            "Records totales del dataset canónico",
            total,
        ),
        (
            "byebut_battery_legit_records",
            "Records que pasan legitimacy_check",
            legit,
        ),
        (
            "byebut_battery_legit_ratio",
            "Ratio legit/total del dataset",
            legit_ratio,
        ),
    ]);

    let mut labeled: Vec<LabeledMetric> = Vec::new();
    if let Some(classes) = lr.get("by_origin_class").and_then(|v| v.as_object()) {
        for (class, count) in classes {
            let n = count.as_f64().unwrap_or(0.0);
            // Leak mínimo y acotado: las clases son un set cerrado
            // (verified|measured|synthetic|self_reported) — seguro para 'static.
            let class_static: &'static str = match class.as_str() {
                "verified" => "verified",
                "measured" => "measured",
                "synthetic" => "synthetic",
                "self_reported" => "self_reported",
                _ => "other",
            };
            labeled.push(LabeledMetric {
                name: "byebut_battery_legitimacy_class_records",
                help: "Records por clase de legitimidad",
                labels: vec![("class".to_string(), class_static.to_string())],
                value: n,
            });
        }
    }
    // Top dominios agregados por familia estable — cardinalidad acotada y
    // sin leaks de strings dinámicos. Se suman los dominios que colapsan
    // en la misma label (p.ej. todos los selfplay:* → "selfplay:*"),
    // porque Prometheus rechaza series duplicadas en un mismo scrape.
    let mut fam_records: std::collections::BTreeMap<&'static str, (f64, f64)> =
        std::collections::BTreeMap::new();
    for d in qr.by_domain.iter() {
        let family: &'static str = if d.domain.starts_with("selfplay:") {
            "selfplay:*"
        } else if d.domain.starts_with("agent:") {
            "agent:*"
        } else if d.domain.starts_with("prediction:") {
            "prediction:*"
        } else if d.domain.starts_with("factcheck") {
            "factcheck:*"
        } else {
            match d.domain.as_str() {
                "math2corpus" => "math2corpus",
                "research:fast_digest" => "research:fast_digest",
                "research_learnings" => "research_learnings",
                "battery_regulated" => "battery_regulated",
                _ => continue,
            }
        };
        let e = fam_records.entry(family).or_insert((0.0, 0.0));
        e.0 += d.records as f64;
        e.1 += d.high_confidence as f64;
    }
    for (family, (records, eligible)) in fam_records {
        let label = vec![("domain".to_string(), family.to_string())];
        labeled.push(LabeledMetric {
            name: "byebut_battery_domain_records",
            help: "Records por familia de dominio",
            labels: label.clone(),
            value: records,
        });
        labeled.push(LabeledMetric {
            name: "byebut_battery_domain_fine_tune_eligible",
            help: "Records fine-tune eligible por familia de dominio",
            labels: label,
            value: eligible,
        });
    }

    let mut body = rust_shared_modules::prometheus::render(&plain);
    body.push_str(&render_labeled(&labeled));

    if let Ok(mut guard) = cache.lock() {
        *guard = Some((std::time::Instant::now(), body.clone()));
    }
    body
}

async fn prometheus_metrics() -> HttpResponse {
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(battery_prometheus_body())
}

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    // /api/v1/factcheck* tiene su propia auth multi-key (BYEBUT_FACTCHECK_API_KEYS)
    // — exento del guard global para que la API pública B2B funcione con keys propias.
    // /api/v1/battery* es ingesta interna del knowledge flywheel: los productores
    // (battery_hook de subagentes, self-play, harvest, research) corren en
    // procesos locales sin SIDECAR_API_KEY en su entorno. El sidecar está
    // bindeado a 127.0.0.1 y el dataset son archivos locales legibles de todos
    // modos — el guard no aporta seguridad real acá y sí rompe el flywheel.
    if matches!(req.path(), "/live" | "/ready" | "/health")
        || req.path().starts_with("/api/v1/factcheck")
        || req.path().starts_with("/api/v1/battery")
        || req.path().starts_with("/api/v1/uy")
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
    // Inicializar logging. dotenv() se detiene en el .env más cercano
    // (rust-prediction-sidecar/.env) y NO sigue subiendo — las vars que
    // solo viven en el .env raíz (p.ej. BYEBUT_AGENT_VC_SELFPLAY) quedaban
    // invisibles y los probes a :8084 iban sin x-agent-vc. from_path no
    // pisa vars ya cargadas, así que el .env del crate gana y la raíz rellena.
    dotenvy::dotenv().ok();
    dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/../.env")).ok();
    let _ = START_INSTANT.set(std::time::Instant::now());
    // OJO: no agregar directiva DEBUG global — anulaba RUST_LOG=info
    // y todos los debug! del proceso se escribían igual (con el
    // UnknownUnknown spam eso eran ~400K líneas y logs de 117MB).
    // Para debug real: RUST_LOG=debug (o crate=debug).
    let env_filter = EnvFilter::from_default_env().add_directive(tracing::Level::INFO.into());

    fmt().with_env_filter(env_filter).init();

    let host = std::env::var("HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match std::env::var("RUST_PREDICTION_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(std::env::VarError::NotPresent) => 8087,
        Err(error) => return Err(std::io::Error::other(error)),
    };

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

    info!("Starting rust-prediction-sidecar on {}:{}", host, port);

    let messaging_state =
        std::sync::Arc::new(rust_prediction_sidecar::api::messaging::MessagingState::new());
    let shared_state =
        std::sync::Arc::new(rust_prediction_sidecar::api::state::SharedStateStore::new());
    let marketplace_state = std::sync::Arc::new(
        rust_prediction_sidecar::api::marketplace::MarketplaceState {
            marketplace: std::sync::Arc::new(
                rust_shared_modules::marketplace::CarbonMarketplace::new(),
            ),
        },
    );

    // Wave 4 Task 6.4: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            std::sync::Arc::new(orchestrator)
        }
        Err(e) => {
            tracing::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            std::sync::Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.4

    // Self-play medido v2 (:8087): probes reales (HTTP/TCP/git/file) →
    // TimingPredictor → execution records → ensemble/ML/battery
    // (source selfplay:measured). Primer ciclo inmediato + intervalo
    // configurable por BYEBUT_SELFPLAY_V2_INTERVAL_SECS (default 300s).
    rust_prediction_sidecar::api::self_play::spawn_scheduler();

    // Market Data (:8087): observaciones de mercado UY (índices oficiales
    // datosuruguay + ML UY token-gated + ingest client_push) → tasador con
    // certificado sha256. Scheduler propio; store en .agents/state/.
    let market_data_state = rust_prediction_sidecar::api::market_data::MarketDataState::new();
    rust_prediction_sidecar::api::market_data::spawn_scheduler(market_data_state.clone());

    // Outcome oracles: dominios sin self-play posible pero con API
    // ground-truth (Finance/Binance hoy). Predict → pending → resolve
    // con precio real → execution records medidos por dominio.
    rust_prediction_sidecar::api::outcome_oracles::spawn_scheduler();

    // Niche Probe (:8087): scraping on-demand por nicho/URL → serie
    // numérica → forecast verificable (rust-math-engine). learn:true
    // crea pendientes que este scheduler resuelve re-scrapeando la
    // misma fuente (auto ground truth, sin humano).
    rust_prediction_sidecar::api::niche_oracle::spawn_scheduler();

    // AUTOPILOT (Option A — SHADOW por defecto): governance automático del
    // StrategyRegistry. Cada BYEBUT_AUTOPILOT_INTERVAL_SECS (default 6h)
    // corre combination-search sobre todos los dominios, auto-valida
    // candidatos con robustness ≥0.6 y — solo si BYEBUT_AUTOPILOT_PROMOTE=on —
    // promueve de verdad. En shadow (default) loguea qué se promovería.
    rust_prediction_sidecar::api::autopilot::spawn_scheduler();

    // Restaurar dimension_registry persistido: sin esto, tras cada restart
    // las predicciones viejas no podían actualizarse vía feedback.
    {
        let loaded =
            rust_prediction_sidecar::prediction_modules::validation::load_dimension_registry();
        if loaded > 0 {
            info!("[DimensionRegistry] {} predicciones restauradas", loaded);
        }
    }

    // Pre-warm del OnceLock del learning engine en spawn_blocking:
    // `load_persisted` replaya ~30K records JSONL de forma síncrona dentro de
    // get_or_init — si queda lazy, el PRIMER request que toque el engine
    // bloquea un worker async durante segundos. Acá corre en un blocking
    // thread durante el boot, fuera del hot path.
    tokio::task::spawn_blocking(|| {
        let _ = rust_prediction_sidecar::api::domain_predictors::learning_engine_shared();
    });

    // Prediction validation API: tracking + ensemble + backtest.
    // Persiste en PostgreSQL si DATABASE_URL está configurada.
    let validation_state = std::sync::Arc::new(
        rust_prediction_sidecar::api::validation::ValidationApiState::from_env().await,
    );
    // MISMA instancia de tracking para engine + validation API:
    // las predicciones emitidas alimentan métricas/drift/calibración.
    let shared_tracker = validation_state.tracker.clone();

    // PredictionState compartido entre TODOS los workers — crearla una vez
    // acá evita que cada worker actix tenga su propio engine/learning/
    // agent_perf fragmentado (bug encontrado en smoke test 2026-11-11).
    let predictions_state = std::sync::Arc::new(
        rust_prediction_sidecar::api::predictions::PredictionState::with_tracker(
            shared_tracker.clone(),
        ),
    );

    // Fase 3b — scheduler de re-entrenamiento ML: cada
    // BYEBUT_ML_RETRAIN_INTERVAL_SECS (default 1h) re-entrena solo si
    // llegaron ≥ BYEBUT_ML_RETRAIN_MIN_NEW (default 25) records nuevos.
    // Corre en su propia task tokio — nunca bloquea el path de predicción.
    {
        let interval_secs = std::env::var("BYEBUT_ML_RETRAIN_INTERVAL_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(3600);
        let min_new = std::env::var("BYEBUT_ML_RETRAIN_MIN_NEW")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(25);
        tokio::spawn(async move {
            use rust_prediction_sidecar::api::domain_predictors as dp;
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(interval_secs));
            ticker.tick().await; // consume el tick inmediato
            let mut last_count = dp::execution_record_count();
            loop {
                ticker.tick().await;
                let count = dp::execution_record_count();
                if count >= last_count + min_new {
                    let trained = dp::retrain_ml_models();
                    tracing::info!(
                        "[ML retrain] {} records nuevos ({} total) → {} modelos",
                        count - last_count,
                        count,
                        trained
                    );
                    last_count = count;
                }
            }
        });
        info!(
            "[ML retrain] scheduler activo: cada {}s, mínimo {} records nuevos",
            interval_secs, min_new
        );
    }

    // Battery regulator: equilibra la cobertura del dataset canónico.
    // Cada BYEBUT_BATTERY_INTERVAL_SECS (default 6h) revisa BatteryStats y,
    // para dominios estratégicos bajo BYEBUT_BATTERY_MIN_DOMAIN (default 3)
    // records, corre research web fast-path y graba en battery_regulated.jsonl.
    // BYEBUT_BATTERY_REGULATOR=off lo desactiva. Primer ciclo tras el primer
    // intervalo — no dispara research al boot.
    {
        let cfg = rust_prediction_sidecar::prediction_modules::battery_regulator::RegulatorConfig::from_env();
        if cfg.enabled {
            let interval = cfg.interval_secs;
            let min_domain = cfg.min_domain_records;
            let max_q = cfg.max_queries_per_cycle;
            tokio::spawn(async move {
                rust_prediction_sidecar::prediction_modules::battery_regulator::run_loop(cfg).await;
            });
            info!(
                "[BatteryRegulator] activo: cada {}s, min {} records/dominio, máx {} queries/ciclo",
                interval, min_domain, max_q
            );
        } else {
            info!("[BatteryRegulator] desactivado (BYEBUT_BATTERY_REGULATOR=off)");
        }
    }

    // Battery Sense — los sentidos de la batería (Fase A). Cada
    // BYEBUT_BATTERY_SENSE_SECS (default 1h) lee llm_sidecar.db (:8092) +
    // BatteryStats y produce findings: cuota free-tier por provider,
    // hit-rate del cache semántico, task_types, dominios hambrientos.
    // BYEBUT_BATTERY_SENSE=off desactiva el loop (el endpoint /battery/sense
    // sigue respondiendo siempre — cálculo live, sin loop).
    {
        let enabled = std::env::var("BYEBUT_BATTERY_SENSE")
            .map(|v| {
                !matches!(
                    v.trim().to_lowercase().as_str(),
                    "off" | "0" | "false" | "no"
                )
            })
            .unwrap_or(true);
        if enabled {
            let interval = std::env::var("BYEBUT_BATTERY_SENSE_SECS")
                .ok()
                .and_then(|v| v.parse::<u64>().ok())
                .unwrap_or(3_600);
            tokio::spawn(async move {
                rust_prediction_sidecar::prediction_modules::battery_sense::run_loop(interval)
                    .await;
            });
            info!("[BatterySense] activo: cada {}s", interval);
        } else {
            info!("[BatterySense] desactivado (BYEBUT_BATTERY_SENSE=off)");
        }
    }

    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(format!("{}:{}", host, port)) {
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
        let msg_state = messaging_state.clone();
        let st_store = shared_state.clone();
        let mkt_state = marketplace_state.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.4
        let val_state = validation_state.clone();
        let tracker = shared_tracker.clone();
        let pred_state = predictions_state.clone();
        let md_state = market_data_state.clone();

        let app = App::new()
            .wrap(actix_cors::Cors::permissive())
            .wrap(Logger::default())
            .wrap(actix_web::middleware::from_fn(sidecar_api_key_guard))
            .route("/live", actix_web::web::get().to(liveness_check))
            .route("/metrics", actix_web::web::get().to(prometheus_metrics))
            // Prometheus exposition del learning loop (execution records,
            // strategies, oráculos) — módulo api::prometheus_metrics.
            // NOTA: /api/v1/predictions/metrics ya existe (métricas del
            // engine, JSON) — esta ruta usa /prometheus para no pisarla.
            // Hereda el guard SIDECAR_API_KEY como el /metrics raíz:
            // scraper con ?key=... o header X-Sidecar-Key.
            .route(
                "/api/v1/predictions/prometheus",
                actix_web::web::get()
                    .to(rust_prediction_sidecar::api::prometheus_metrics::metrics_handler),
            )
            .route(
                "/api/v1/predictions/autopilot/status",
                actix_web::web::get().to(rust_prediction_sidecar::api::autopilot::status),
            )
            .route(
                "/api/v1/predictions/autopilot/run",
                actix_web::web::post().to(rust_prediction_sidecar::api::autopilot::trigger),
            )
            // vai va ANTES de configure_predictions_with_state: el scope
            // "/api/v1/predictions/{id}" de predictions parsea el segmento
            // como UUID y devolvía 400 invalid_uuid a /predictions/vai
            // (actix no hace fallthrough — gana el primero registrado).
            .configure(rust_prediction_sidecar::api::configure_vai)
            .configure(move |cfg| {
                rust_prediction_sidecar::api::predictions::configure_predictions_with_state(
                    cfg,
                    pred_state.clone(),
                )
            })
            .configure(|cfg| {
                rust_prediction_sidecar::api::messaging::configure_messaging(cfg, msg_state)
            })
            .configure(|cfg| rust_prediction_sidecar::api::state::configure_state(cfg, st_store))
            .configure(|cfg| {
                rust_prediction_sidecar::api::validation::configure_validation(cfg, val_state)
            })
            .configure(rust_prediction_sidecar::api::configure_distill)
            .configure(|cfg| {
                rust_prediction_sidecar::api::configure_domain_predictors(cfg, tracker.clone())
            })
            .configure(rust_prediction_sidecar::api::configure_factcheck)
            .configure(rust_prediction_sidecar::api::uy_public::configure_uy_public)
            .configure(rust_prediction_sidecar::api::configure_metrology)
            .configure(rust_prediction_sidecar::api::configure_business_oracle)
            .configure(rust_prediction_sidecar::api::configure_viability_oracle)
            // Niche Probe — scope /api/v1/niche/* propio (sin colisión
            // con /predictions/{id} UUID ni con scopes de ollama).
            .configure(rust_prediction_sidecar::api::configure_niche_oracle)
            .configure(rust_prediction_sidecar::api::code_archive::configure_code_archive)
            // Billing legacy DESMONTADO: la fuente de verdad del dinero es
            // Express (:3102) — preapproval MP + webhook firmado →
            // provisionFactCheckKey → admin/keys + billing-events aquí.
            // El módulo factcheck_billing.rs queda en el repo como referencia
            // pero no expone rutas (evita dos flujos contradictorios).
            // .configure(rust_prediction_sidecar::api::factcheck_billing::configure_factcheck_billing)
            // crypto_health va ANTES de configure_ollama_inference: el scope
            // "/api/v1/predictions" de ollama captura por prefijo todo
            // /api/v1/predictions/* y devolvía 404 a /crypto/* (actix no
            // hace fallthrough entre scopes — gana el primero registrado).
            .configure(rust_prediction_sidecar::api::configure_crypto_health)
            .configure(rust_prediction_sidecar::api::configure_ollama_inference)
            .configure(rust_prediction_sidecar::api::configure_meta_orchestrator)
            .configure(rust_prediction_sidecar::api::configure_media_generation)
            .configure(move |cfg| {
                rust_prediction_sidecar::api::market_data::configure(cfg, md_state.clone())
            })
            .app_data(actix_web::web::Data::from(mkt_state))
            .app_data(actix_web::web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.4: Meta-Orchestrator registration
            .configure(rust_prediction_sidecar::api::configure_marketplace)
            .configure(rust_prediction_sidecar::api::configure_simulations)
            .app_data(actix_web::web::Data::new(ServiceBridge::new()));

        // Rate-limit global (debate B5): un flood de requests no debe
        // estrangular el motor de predicción ni el pool de Supabase.
        // Defaults permisivos (20 rps sostenido, burst 200) — solo dispara
        // ante carga real. `BYEBUT_GOVERNOR=off` → modo permissive.
        let conf = governor_config();
        app.wrap(actix_governor::Governor::new(&conf))
    })
    .bind(format!("{}:{}", host, port))?
    .run()
    .await
}

/// Config del rate-limit global (actix-governor). `BYEBUT_GOVERNOR=off`
/// → modo permissive (nunca bloquea). `BYEBUT_GOVERNOR_MS` = ms mínimos
/// entre requests por IP (default 50 → ~20 rps); `BYEBUT_GOVERNOR_BURST`
/// = ráfaga permitida (default 200).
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
        .unwrap_or(50)
        .max(1);
    let burst = std::env::var("BYEBUT_GOVERNOR_BURST")
        .ok()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(200);
    let mut builder = actix_governor::GovernorConfigBuilder::default();
    builder.per_millisecond(ms).burst_size(burst).permissive(off);
    Box::new(
        builder
            .finish()
            .expect("GovernorConfigBuilder: invalid rate-limit configuration"),
    )
}

#[cfg(test)]
mod tests {
    use super::liveness_check;
    use actix_web::{dev::Service, http::StatusCode, test, web, App, HttpServer};
    use rust_prediction_sidecar::{
        api::{
            configure_domain_predictors,
            predictions::{
                configure_predictions, configure_predictions_with_state, PredictionState,
            },
        },
        prediction_modules::validation::PredictionTrackingSystem,
        services::ServiceBridge,
    };
    use std::{
        sync::Arc,
        time::{Duration, Instant},
    };
    use tokio::sync::Notify;

    #[actix_web::test]
    async fn health_routes_are_available_with_legacy_health_preserved() {
        let app = test::init_service(
            App::new()
                .route("/live", web::get().to(liveness_check))
                .configure(configure_predictions)
                .app_data(web::Data::new(ServiceBridge::new())),
        )
        .await;

        for path in ["/health", "/ready", "/live"] {
            let response =
                test::call_service(&app, test::TestRequest::get().uri(path).to_request()).await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    #[actix_web::test]
    async fn health_stays_responsive_during_battery_quality_scan() {
        let scan_started = Arc::new(Notify::new());
        let tracker = Arc::new(PredictionTrackingSystem::new());
        let prediction_state = Arc::new(PredictionState::new());
        let server = HttpServer::new({
            let scan_started = scan_started.clone();
            let tracker = tracker.clone();
            let prediction_state = prediction_state.clone();
            move || {
                let scan_started = scan_started.clone();
                let tracker = tracker.clone();
                let prediction_state = prediction_state.clone();
                App::new()
                    .wrap_fn(move |req, srv| {
                        if req.path() == "/api/v1/battery/quality" {
                            scan_started.notify_one();
                        }
                        srv.call(req)
                    })
                    .route("/live", web::get().to(liveness_check))
                    .configure(move |cfg| {
                        configure_predictions_with_state(cfg, prediction_state.clone())
                    })
                    .configure(move |cfg| configure_domain_predictors(cfg, tracker.clone()))
                    .app_data(web::Data::new(ServiceBridge::new()))
            }
        })
        .workers(1)
        .bind(("127.0.0.1", 0))
        .expect("test server should bind to an available local port");
        let address = server.addrs()[0];
        let server = server.run();
        let server_handle = server.handle();
        let server_task = actix_web::rt::spawn(server);
        let client = reqwest::Client::new();
        let scan_client = client.clone();
        let scan = tokio::spawn(async move {
            scan_client
                .get(format!("http://{address}/api/v1/battery/quality"))
                .send()
                .await
        });

        tokio::time::timeout(Duration::from_secs(5), scan_started.notified())
            .await
            .expect("battery quality request should reach the server");
        assert!(
            !scan.is_finished(),
            "battery quality scan should still be running when /health is checked"
        );

        let health_started = Instant::now();
        let health_response = tokio::time::timeout(
            Duration::from_secs(2),
            client.get(format!("http://{address}/health")).send(),
        )
        .await
        .expect("/health should respond within the session-check timeout")
        .expect("/health request should succeed");
        assert_eq!(health_response.status(), reqwest::StatusCode::OK);
        assert!(health_started.elapsed() < Duration::from_secs(2));

        let scan_response = tokio::time::timeout(Duration::from_secs(120), scan)
            .await
            .expect("battery quality scan should finish within two minutes")
            .expect("battery quality request task should not panic")
            .expect("battery quality request should succeed");
        assert_eq!(scan_response.status(), reqwest::StatusCode::OK);

        server_handle.stop(true).await;
        server_task
            .await
            .expect("test server task should not panic")
            .expect("test server should shut down cleanly");
    }
}
