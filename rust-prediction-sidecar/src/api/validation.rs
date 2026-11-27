//! Prediction Validation API — Validación, tracking, ensemble y backtesting
//! de predicciones.
//!
//! Expone el módulo `prediction_modules::validation` vía HTTP:
//!   POST /api/v1/validation/track           — registrar predicción
//!   POST /api/v1/validation/actualize       — registrar valor real
//!   GET  /api/v1/validation/pending         — predicciones sin actualizer
//!   GET  /api/v1/validation/metrics         — métricas de todos los predictores
//!   GET  /api/v1/validation/metrics/{name}  — métricas de un predictor
//!   GET  /api/v1/validation/drift/{name}    — drift status
//!   POST /api/v1/validation/calibrate/{name}— auto-calibración
//!   POST /api/v1/validation/validate        — validación completa con chequeo de contradicción
//!   POST /api/v1/validation/ensemble        — validación ensemble cross-predictor
//!   POST /api/v1/validation/backtest        — backtesting walk-forward
//!   GET  /api/v1/validation/status          — estado del servicio
//!
//! Persistencia: si `DATABASE_URL` está configurada, los registros se persisten
//! en PostgreSQL (tabla `prediction_records`, creada on-demand) y se cargan al
//! startup vía `ValidationApiState::connect_and_load`.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use tracing::{info, warn};

use crate::prediction_modules::validation::{
    Backtester, ConfidenceInterval, DataSource, EnsemblePrediction, EnsembleValidator, ErrorMargin,
    HistoricalSample, Methodology, PredictionDomain, PredictionTrackingSystem, PredictionValidator,
};

// ─── State ────────────────────────────────────────────────────────────────────

pub struct ValidationApiState {
    /// Arc para compartir la MISMA instancia con PredictionEngine
    /// (configure_predictions_with_tracker) — una sola fuente de métricas.
    pub tracker: Arc<PredictionTrackingSystem>,
    pub persistence_enabled: bool,
}

impl ValidationApiState {
    /// Estado en memoria puro (sin persistencia).
    pub fn new() -> Self {
        Self {
            tracker: Arc::new(PredictionTrackingSystem::new()),
            persistence_enabled: false,
        }
    }

    /// Con pool PostgreSQL. Llama `ensure_schema` + `load_persisted` para
    /// hidratar el estado desde disco. Devuelve el state listo para servir.
    pub async fn with_postgres(pool: sqlx::PgPool) -> Result<Self, sqlx::Error> {
        let tracker = Arc::new(PredictionTrackingSystem::with_pool(pool));
        tracker.ensure_schema().await?;
        let loaded = tracker.load_persisted().await?;
        info!(
            "[ValidationAPI] Loaded {} persisted prediction records",
            loaded
        );
        Ok(Self {
            tracker,
            persistence_enabled: true,
        })
    }

    /// Helper de startup: intenta conectar con `DATABASE_URL` (timeout 5s).
    /// Sin variable o sin conexión → state en memoria (persistence_enabled=false).
    pub async fn from_env() -> Self {
        let Ok(database_url) = std::env::var("DATABASE_URL") else {
            return Self::new();
        };
        let pool = match tokio::time::timeout(
            std::time::Duration::from_secs(5),
            sqlx::postgres::PgPoolOptions::new()
                .max_connections(5)
                .connect(&database_url),
        )
        .await
        {
            Ok(Ok(pool)) => pool,
            Ok(Err(e)) => {
                warn!(
                    "[ValidationAPI] DATABASE_URL set but connect failed: {} — in-memory mode",
                    e
                );
                return Self::new();
            }
            Err(_) => {
                warn!("[ValidationAPI] DATABASE_URL connect timeout — in-memory mode");
                return Self::new();
            }
        };
        match Self::with_postgres(pool).await {
            Ok(state) => {
                info!("[ValidationAPI] PostgreSQL persistence enabled");
                state
            }
            Err(e) => {
                warn!(
                    "[ValidationAPI] ensure_schema/load failed: {} — in-memory mode",
                    e
                );
                Self::new()
            }
        }
    }
}

// ─── Request types ────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct TrackRequest {
    pub predictor_name: String,
    pub prediction_type: String,
    pub predicted_value: f64,
    pub predicted_confidence: f64,
}

#[derive(Debug, Deserialize)]
pub struct ActualizeRequest {
    pub prediction_id: uuid::Uuid,
    pub actual_value: f64,
}

#[derive(Debug, Deserialize)]
pub struct ValidateRequest {
    #[serde(default)]
    pub domain: Option<PredictionDomain>,
    pub data_sources: Vec<DataSource>,
    pub methodology: Methodology,
    pub confidence: ConfidenceInterval,
    pub error_margin: ErrorMargin,
    #[serde(default)]
    pub assumptions: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct EnsembleRequest {
    pub predictions: Vec<EnsemblePrediction>,
    #[serde(default)]
    pub max_divergence_threshold: Option<f64>,
    #[serde(default)]
    pub max_cv_threshold: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct BacktestRequest {
    pub samples: Vec<HistoricalSample>,
    #[serde(default)]
    pub window_size: Option<usize>,
    #[serde(default)]
    pub step_size: Option<usize>,
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

/// POST /api/v1/validation/track
async fn track_prediction(
    req: web::Json<TrackRequest>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    if req.predictor_name.trim().is_empty() || req.prediction_type.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_field",
            "message": "predictor_name and prediction_type are required"
        }));
    }
    if !(0.0..=1.0).contains(&req.predicted_confidence) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "invalid_confidence",
            "message": "predicted_confidence must be in [0.0, 1.0]"
        }));
    }

    let id = state.tracker.record_prediction(
        req.predictor_name.clone(),
        req.prediction_type.clone(),
        req.predicted_value,
        req.predicted_confidence,
    );

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "prediction_id": id,
        "predictor_name": req.predictor_name,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/validation/actualize
async fn actualize_prediction(
    req: web::Json<ActualizeRequest>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    match state
        .tracker
        .actualize_prediction(req.prediction_id, req.actual_value)
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "prediction_id": req.prediction_id,
            "actual_value": req.actual_value,
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        Err(e) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "not_found",
            "message": e
        })),
    }
}

/// GET /api/v1/validation/pending
async fn pending_actualizations(state: web::Data<Arc<ValidationApiState>>) -> impl Responder {
    let pending = state.tracker.get_pending_actualizations();
    HttpResponse::Ok().json(serde_json::json!({
        "count": pending.len(),
        "pending": pending,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/validation/metrics
async fn all_metrics(state: web::Data<Arc<ValidationApiState>>) -> impl Responder {
    let metrics = state.tracker.get_all_metrics();
    HttpResponse::Ok().json(serde_json::json!({
        "count": metrics.len(),
        "metrics": metrics,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/validation/metrics/{name}
async fn predictor_metrics(
    name: web::Path<String>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    match state.tracker.get_metrics(&name) {
        Some(m) => HttpResponse::Ok().json(serde_json::json!({
            "found": true,
            "metrics": m,
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "found": false,
            "predictor_name": name.as_str(),
            "message": "No metrics for predictor"
        })),
    }
}

/// GET /api/v1/validation/drift/{name}
async fn drift_status(
    name: web::Path<String>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    let drift = state.tracker.detect_drift(&name);
    HttpResponse::Ok().json(serde_json::json!({
        "predictor_name": name.as_str(),
        "drift": drift,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/validation/calibrate/{name}
async fn auto_calibrate(
    name: web::Path<String>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    match state.tracker.auto_calibrate(&name) {
        Ok(adj) => HttpResponse::Ok().json(serde_json::json!({
            "predictor_name": name.as_str(),
            "adjustment": adj,
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        Err(e) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "not_found",
            "message": e
        })),
    }
}

/// POST /api/v1/validation/validate
async fn validate_prediction_endpoint(
    req: web::Json<ValidateRequest>,
    state: web::Data<Arc<ValidationApiState>>,
) -> impl Responder {
    let _ = state; // validator es stateless; state reservado para futuras políticas por dominio persistidas
    let validator = match req.domain {
        Some(d) => PredictionValidator::for_domain(d),
        None => PredictionValidator::new(),
    };

    let result = validator.validate_prediction_with_contradiction_check(
        req.data_sources.clone(),
        req.methodology.clone(),
        req.confidence.clone(),
        req.error_margin.clone(),
        req.assumptions.clone(),
    );

    let status_code = match result.status {
        crate::prediction_modules::validation::ValidationStatus::Validated => {
            actix_web::http::StatusCode::OK
        }
        _ => actix_web::http::StatusCode::UNPROCESSABLE_ENTITY,
    };

    HttpResponse::build(status_code).json(serde_json::json!({
        "validation": result,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/validation/ensemble
async fn validate_ensemble_endpoint(req: web::Json<EnsembleRequest>) -> impl Responder {
    let mut validator = EnsembleValidator::new();
    if let Some(t) = req.max_divergence_threshold {
        validator.max_divergence_threshold = t;
    }
    if let Some(t) = req.max_cv_threshold {
        validator.max_cv_threshold = t;
    }

    let result = validator.validate_ensemble(&req.predictions);
    let consensus = validator.consensus_confidence_interval(&req.predictions);

    let status_code = match result.status {
        crate::prediction_modules::validation::ValidationStatus::Validated => {
            actix_web::http::StatusCode::OK
        }
        crate::prediction_modules::validation::ValidationStatus::InsufficientData => {
            actix_web::http::StatusCode::BAD_REQUEST
        }
        _ => actix_web::http::StatusCode::CONFLICT,
    };

    HttpResponse::build(status_code).json(serde_json::json!({
        "ensemble": result,
        "consensus_confidence_interval": consensus,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/validation/backtest
async fn run_backtest(req: web::Json<BacktestRequest>) -> impl Responder {
    if req.samples.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "empty_samples",
            "message": "samples array must not be empty"
        }));
    }

    let backtester = Backtester::new(req.window_size.unwrap_or(20), req.step_size.unwrap_or(5));
    let result = backtester.backtest(req.samples.clone());

    HttpResponse::Ok().json(serde_json::json!({
        "backtest": result,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/validation/status
async fn validation_status(state: web::Data<Arc<ValidationApiState>>) -> impl Responder {
    let metrics = state.tracker.get_all_metrics();
    let tracked_records = state.tracker.records_len();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "operational",
        "service": "rust-prediction-sidecar/validation",
        "persistence_enabled": state.persistence_enabled,
        "predictors_tracked": metrics.len(),
        "tracked_records": tracked_records,
        "pending_actualizations": state.tracker.get_pending_actualizations().len(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

// ─── Config ───────────────────────────────────────────────────────────────────

/// Registra las rutas de validación. `state` debe construirse con
/// `ValidationApiState::from_env().await` en main para habilitar persistencia.
pub fn configure_validation(cfg: &mut web::ServiceConfig, state: Arc<ValidationApiState>) {
    info!(
        "[ValidationAPI] Configuring validation endpoints (persistence={})",
        state.persistence_enabled
    );

    cfg.app_data(web::Data::new(state))
        .route("/api/v1/validation/track", web::post().to(track_prediction))
        .route(
            "/api/v1/validation/actualize",
            web::post().to(actualize_prediction),
        )
        .route(
            "/api/v1/validation/pending",
            web::get().to(pending_actualizations),
        )
        .route("/api/v1/validation/metrics", web::get().to(all_metrics))
        .route(
            "/api/v1/validation/metrics/{name}",
            web::get().to(predictor_metrics),
        )
        .route(
            "/api/v1/validation/drift/{name}",
            web::get().to(drift_status),
        )
        .route(
            "/api/v1/validation/calibrate/{name}",
            web::post().to(auto_calibrate),
        )
        .route(
            "/api/v1/validation/validate",
            web::post().to(validate_prediction_endpoint),
        )
        .route(
            "/api/v1/validation/ensemble",
            web::post().to(validate_ensemble_endpoint),
        )
        .route("/api/v1/validation/backtest", web::post().to(run_backtest))
        .route(
            "/api/v1/validation/status",
            web::get().to(validation_status),
        );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{body::to_bytes, http::StatusCode, test, App};

    fn test_app_state() -> Arc<ValidationApiState> {
        Arc::new(ValidationApiState::new())
    }

    #[actix_web::test]
    async fn track_and_metrics_flow() {
        let app = test::init_service(
            App::new().configure(|cfg| configure_validation(cfg, test_app_state())),
        )
        .await;

        let track_req = test::TestRequest::post()
            .uri("/api/v1/validation/track")
            .set_json(serde_json::json!({
                "predictor_name": "test_pred",
                "prediction_type": "market_size",
                "predicted_value": 100.0,
                "predicted_confidence": 0.9
            }))
            .to_request();
        let resp = test::call_service(&app, track_req).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body = to_bytes(resp.into_body()).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        let prediction_id = json["prediction_id"]
            .as_str()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .to_string();

        let act_req = test::TestRequest::post()
            .uri("/api/v1/validation/actualize")
            .set_json(serde_json::json!({
                "prediction_id": prediction_id,
                "actual_value": 105.0
            }))
            .to_request();
        let resp = test::call_service(&app, act_req).await;
        assert_eq!(resp.status(), StatusCode::OK);

        let metrics_req = test::TestRequest::get()
            .uri("/api/v1/validation/metrics/test_pred")
            .to_request();
        let resp = test::call_service(&app, metrics_req).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body = to_bytes(resp.into_body()).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["metrics"]["total_actualized"], 1);
    }

    #[actix_web::test]
    async fn ensemble_endpoint_flags_divergence() {
        let app = test::init_service(
            App::new().configure(|cfg| configure_validation(cfg, test_app_state())),
        )
        .await;
        let req = test::TestRequest::post()
            .uri("/api/v1/validation/ensemble")
            .set_json(serde_json::json!({
                "predictions": [
                    {"predictor_name": "a", "predicted_value": 100.0, "confidence": 0.9},
                    {"predictor_name": "b", "predicted_value": 500.0, "confidence": 0.8}
                ]
            }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::CONFLICT);
    }

    #[actix_web::test]
    async fn status_endpoint() {
        let app = test::init_service(
            App::new().configure(|cfg| configure_validation(cfg, test_app_state())),
        )
        .await;
        let resp = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/validation/status")
                .to_request(),
        )
        .await;
        assert_eq!(resp.status(), StatusCode::OK);
    }
}
