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
static DEFAULT_HOST: &str = "127.0.0.1";

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    // /api/v1/factcheck* tiene su propia auth multi-key (BYEBUT_FACTCHECK_API_KEYS)
    // — exento del guard global para que la API pública B2B funcione con keys propias.
    if matches!(req.path(), "/live" | "/ready" | "/health")
        || req.path().starts_with("/api/v1/factcheck")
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
    }

    next.call(req).await
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Inicializar logging
    dotenvy::dotenv().ok();
    let env_filter = EnvFilter::from_default_env()
        .add_directive(tracing::Level::INFO.into())
        .add_directive(tracing::Level::DEBUG.into());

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

    HttpServer::new(move || {
        let msg_state = messaging_state.clone();
        let st_store = shared_state.clone();
        let mkt_state = marketplace_state.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.4
        let val_state = validation_state.clone();
        let tracker = shared_tracker.clone();
        let pred_state = predictions_state.clone();

        App::new()
            .wrap(actix_cors::Cors::permissive())
            .wrap(Logger::default())
            .wrap(actix_web::middleware::from_fn(sidecar_api_key_guard))
            .route("/live", actix_web::web::get().to(liveness_check))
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
            .configure(|cfg| {
                rust_prediction_sidecar::api::configure_domain_predictors(cfg, tracker.clone())
            })
            .configure(rust_prediction_sidecar::api::configure_factcheck)
            .configure(rust_prediction_sidecar::api::factcheck_billing::configure_factcheck_billing)
            .configure(rust_prediction_sidecar::api::configure_ollama_inference)
            .configure(rust_prediction_sidecar::api::configure_meta_orchestrator)
            .app_data(actix_web::web::Data::from(mkt_state))
            .app_data(actix_web::web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.4: Meta-Orchestrator registration
            .configure(rust_prediction_sidecar::api::configure_marketplace)
            .app_data(actix_web::web::Data::new(ServiceBridge::new()))
    })
    .bind(format!("{}:{}", host, port))?
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::liveness_check;
    use actix_web::{http::StatusCode, test, web, App};
    use rust_prediction_sidecar::{
        api::predictions::configure_predictions, services::ServiceBridge,
    };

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
}
