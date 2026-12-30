//! Domain Predictors API — expone los predictores migrados desde el legacy
//! `rust-sidecar` al workspace (`prediction_modules::{timing, fatigue}`).
//!
//! Instancias globales vía `OnceLock` (mismo patrón que `dimension_registry`):
//! actix crea un `App` por worker y cada worker necesita ver el MISMO estado
//! de los predictores para que tracking/métricas no se fragmenten.
//!
//! Rutas (bajo /api/v1/predictions/):
//! - POST /timing/record        — registrar duración de un step
//! - GET  /timing/predict       — predecir duración total de ejecución
//! - POST /timing/actualize     — reportar duración real (cierra el loop)
//! - POST /fatigue/ingest       — ingerir muestra de uso de pantalla
//! - POST /fatigue/predict      — predecir cuándo se alcanza el límite diario
//! - POST /fatigue/actualize    — reportar minutos reales hasta el umbral
//! - GET  /domain/metrics       — métricas de ambos predictores

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::{Mutex, OnceLock};

use crate::prediction_modules::fatigue::{FatiguePredictor, UsageSample};
use crate::prediction_modules::timing::TimingPredictor;
use crate::prediction_modules::validation::PredictionTrackingSystem;
use std::sync::Arc;

/// Tracker compartido (Postgres-backed) inyectado por `configure_domain_predictors`.
/// Los predictores migrados reportan a ESTE tracker — mismas métricas,
/// drift y calibración que el resto del validation layer.
static SHARED_TRACKER: OnceLock<Arc<PredictionTrackingSystem>> = OnceLock::new();

fn shared_tracker() -> Option<Arc<PredictionTrackingSystem>> {
    SHARED_TRACKER.get().cloned()
}

fn timing() -> &'static TimingPredictor {
    static INSTANCE: OnceLock<TimingPredictor> = OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => TimingPredictor::with_shared_tracking(t),
        None => TimingPredictor::new(),
    })
}

fn fatigue() -> &'static FatiguePredictor {
    static INSTANCE: OnceLock<FatiguePredictor> = OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => FatiguePredictor::with_shared_tracking(t),
        None => FatiguePredictor::new(),
    })
}

fn ensemble_weights_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("ensemble_weights.json")
}

/// Ensemble forecaster global: pesos por (dominio, método) persistidos en
/// `.agents/state/ensemble_weights.json` — aprendidos via Hedge update desde
/// los execution records del learning engine.
fn ensemble() -> Arc<crate::prediction_modules::ensemble_forecaster::EnsembleForecaster> {
    static INSTANCE: OnceLock<
        Arc<crate::prediction_modules::ensemble_forecaster::EnsembleForecaster>,
    > = OnceLock::new();
    INSTANCE
        .get_or_init(|| {
            let forecaster =
                crate::prediction_modules::ensemble_forecaster::EnsembleForecaster::with_store(
                    ensemble_weights_path(),
                );
            // Overrides de estrategias `promoted` persistidas — al boot el
            // ensemble arranca ya gobernado por la mejor estrategia
            // validada de cada dominio (Fase 3 StrategyRegistry).
            for (domain_key, methods, weights) in
                crate::prediction_modules::strategy_registry::promoted_overrides()
            {
                forecaster.set_strategy_override(&domain_key, methods, weights);
            }
            // Backends estadísticos: domain_stats / recent_ema /
            // global_stats — votan desde el historial y le dan al
            // CombinationSearcher métodos reales que combinar.
            crate::api::statistical_backends::register_statistical_backends(&forecaster);
            // Backends del motor matemático (rust-math-engine): math_trend
            // (least squares) y math_bayes (shrinkage gaussiano) — votan
            // desde el mismo historial con estimadores distintos.
            crate::api::math_backends::register_math_backends(&forecaster);
            // Backend de física energética: primer motor multi-dim real —
            // vota lcoe_usd_mwh/capacity_factor/payback_years/
            // annual_generation_mwh en DomainType::EnergySystems sin
            // falsear el triple.
            forecaster.register_backend(std::sync::Arc::new(
                crate::api::energy_backend::EnergyBackend,
            ));
            // Backend UniverseSim: solo vota cuando el PredictionContext
            // trae features sim_* (escenarios what-if del endpoint
            // /api/v1/simulations/scenarios) — None en predicciones
            // normales, cero costo. Sin él, consult_ensemble devolvía
            // FusedPredictions idénticos entre ramas.
            crate::api::sim_backend::register_sim_backend(&forecaster);
            Arc::new(forecaster)
        })
        .clone()
}

/// Sincroniza los overrides del forecaster con el StrategyRegistry:
/// aplica las `promoted` y limpia las que ya no lo están (retire).
/// `pub(crate)` — autopilot la reusa tras cada promote/retire (el sync
/// es idempotente: reconcilia TODAS las keys, no solo un dominio).
pub(crate) fn sync_strategy_overrides() {
    let promoted: std::collections::HashMap<
        String,
        (Vec<String>, std::collections::HashMap<String, f64>),
    > = crate::prediction_modules::strategy_registry::promoted_overrides()
        .into_iter()
        .map(|(d, m, w)| (d, (m, w)))
        .collect();

    let fc = ensemble();
    for key in fc.strategy_override_keys() {
        if !promoted.contains_key(&key) {
            fc.clear_strategy_override(&key);
        }
    }
    for (domain_key, (methods, weights)) in promoted {
        fc.set_strategy_override(&domain_key, methods, weights);
    }
}

/// Directorio de modelos ML persistidos.
fn ml_models_dir() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("models")
}

/// MlPredictor global: ridge + k-NN por (dominio, target), entrenado batch
/// desde los execution records del learning engine. Se registra como
/// backend "ml_v1" del EnsembleForecaster — con <min_train_samples por
/// dominio devuelve None (cold-start honesto).
fn ml_predictor() -> Arc<crate::prediction_modules::ml_backend::MlPredictor> {
    static INSTANCE: OnceLock<Arc<crate::prediction_modules::ml_backend::MlPredictor>> =
        OnceLock::new();
    INSTANCE
        .get_or_init(|| {
            let min_samples = std::env::var("BYEBUT_ML_MIN_SAMPLES")
                .ok()
                .and_then(|v| v.parse::<usize>().ok())
                .unwrap_or(100);
            let ml = Arc::new(
                crate::prediction_modules::ml_backend::MlPredictor::with_store_dir(ml_models_dir())
                    .with_min_samples(min_samples),
            );
            // Registrar como backend del ensemble (method_id "ml_v1").
            ensemble().register_backend(ml.clone());
            ml
        })
        .clone()
}

fn learning_engine() -> Arc<crate::prediction_modules::learning_engine::PredictionLearningEngine> {
    static INSTANCE: OnceLock<
        Arc<crate::prediction_modules::learning_engine::PredictionLearningEngine>,
    > = OnceLock::new();
    INSTANCE
        .get_or_init(|| {
            // Persistencia JSONL: las métricas de accuracy sobreviven
            // restarts (antes vivían solo en memoria — bug 2026-11-11).
            let engine =
                crate::prediction_modules::learning_engine::PredictionLearningEngine::with_store(
                    crate::prediction_modules::learning_engine::default_store_path(),
                )
                .with_ensemble_forecaster(ensemble());
            let loaded = engine.load_persisted();
            if loaded > 0 {
                tracing::info!("[LearningEngine] {} execution records restaurados", loaded);
            }
            Arc::new(engine)
        })
        .clone()
}

/// Accessors compartidos para módulos internos del sidecar (self-play v2,
/// schedulers) — exponen las instancias globales sin duplicar estado.
pub(crate) fn timing_shared() -> &'static TimingPredictor {
    timing()
}

// `pub` (no pub(crate)): lib y bin son crates separados y el pre-warm del
// OnceLock en main.rs necesita cruzar el boundary.
pub fn learning_engine_shared(
) -> Arc<crate::prediction_modules::learning_engine::PredictionLearningEngine> {
    learning_engine()
}

pub(crate) fn ensemble_shared(
) -> Arc<crate::prediction_modules::ensemble_forecaster::EnsembleForecaster> {
    ensemble()
}

// ─── Request types ────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct TimingRecordRequest {
    pub step_name: String,
    pub duration_ms: u64,
}

#[derive(Debug, Deserialize)]
pub struct TimingActualizeRequest {
    pub prediction_id: uuid::Uuid,
    pub actual_duration_ms: f64,
}

#[derive(Debug, Deserialize)]
pub struct FatigueIngestRequest {
    /// Minutos acumulados de pantalla desde medianoche.
    pub screen_minutes: f64,
    #[serde(default)]
    pub app_category: Option<String>,
    #[serde(default)]
    pub device_id: Option<String>,
    /// ISO-8601; default ahora.
    #[serde(default)]
    pub timestamp: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct FatiguePredictRequest {
    pub daily_limit_minutes: u32,
}

#[derive(Debug, Deserialize)]
pub struct FatigueActualizeRequest {
    pub prediction_id: uuid::Uuid,
    pub actual_minutes_until: f64,
}

/// El body es el JSON de `BusinessContext` (segment, market_tier, etc.).

// ─── Handlers ─────────────────────────────────────────────────────────────────

async fn timing_record(body: web::Json<TimingRecordRequest>) -> impl Responder {
    if body.step_name.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": "step_name is required"
        }));
    }
    timing()
        .record_step_timing(body.step_name.clone(), body.duration_ms)
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "step_name": body.step_name,
        "duration_ms": body.duration_ms,
        "sample_count": timing().get_sample_count(),
    }))
}

async fn timing_predict() -> impl Responder {
    match timing().predict_execution_duration().await {
        Some(prediction) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "prediction": prediction,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "insufficient_samples",
            "sample_count": timing().get_sample_count(),
            "min_samples": 3,
        })),
    }
}

async fn timing_actualize(body: web::Json<TimingActualizeRequest>) -> impl Responder {
    match timing().actualize_prediction(body.prediction_id, body.actual_duration_ms) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({"status": "ok"})),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

async fn fatigue_ingest(body: web::Json<FatigueIngestRequest>) -> impl Responder {
    let sample = UsageSample {
        timestamp: body.timestamp.unwrap_or_else(chrono::Utc::now),
        screen_minutes: body.screen_minutes,
        app_category: body.app_category.clone(),
        device_id: body.device_id.clone().unwrap_or_else(|| "api".to_string()),
    };
    fatigue().ingest_sample(sample);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "sample_count": fatigue().sample_count(),
    }))
}

async fn fatigue_predict(body: web::Json<FatiguePredictRequest>) -> impl Responder {
    match fatigue().predict_threshold(body.daily_limit_minutes) {
        Some(prediction) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "prediction": prediction,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "insufficient_samples",
            "sample_count": fatigue().sample_count(),
            "min_samples": 3,
        })),
    }
}

async fn fatigue_actualize(body: web::Json<FatigueActualizeRequest>) -> impl Responder {
    match fatigue().actualize_prediction(body.prediction_id, body.actual_minutes_until) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({"status": "ok"})),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/segment — predicciones por segmento de negocio
/// (ParentalControl/ESG/COPPA/GDPRK/CarbonFootprint/DeviceAgentSecurity).
async fn segment_predictions(
    body: web::Json<crate::prediction_modules::business_context::BusinessContext>,
) -> impl Responder {
    let context = body.into_inner();
    let predictions = match shared_tracker() {
        Some(t) => crate::prediction_modules::specialized_predictors::generate_segment_predictions_with_tracking(
            &context,
            t,
        ),
        None => crate::prediction_modules::specialized_predictors::generate_segment_predictions(
            &context,
        ),
    };
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "simulated": true,
        "basis": "heuristic_templates",
        "note": "Segment predictions are fixed heuristic templates — scores/costs/ROI/confidence are illustrative, not derived from measured business data",
        "segment": context.segment,
        "count": predictions.len(),
        "predictions": predictions,
    }))
}

#[derive(Debug, Deserialize)]
pub struct BiologicalRequest {
    pub data: Vec<crate::prediction_modules::biological_engine::HistoricalDataPoint>,
}

/// POST /api/v1/predictions/biological/predict — forecast ARIMA 7 días.
async fn biological_predict(body: web::Json<BiologicalRequest>) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::predict_efficiency_7days(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/biological/degradation — análisis MTBF/degradación.
async fn biological_degradation(body: web::Json<BiologicalRequest>) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::analyze_degradation(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/biological/recovery — trayectoria de recuperación.
async fn biological_recovery(body: web::Json<BiologicalRequest>) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::estimate_recovery_trajectory(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// GET /api/v1/predictions/learning/metrics — accuracy metrics por dominio.
async fn learning_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "global": learning_engine().get_metrics(),
        "by_domain": learning_engine().get_all_domain_metrics(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct CalibrateRequest {
    pub base_confidence: f64,
    #[serde(default)]
    pub domain: Option<crate::prediction_modules::domain_type::DomainType>,
}

/// POST /api/v1/predictions/learning/calibrate — ajusta confianza según
/// la accuracy histórica del dominio (feedback loop del learning engine).
async fn learning_calibrate(body: web::Json<CalibrateRequest>) -> impl Responder {
    let calibrated = learning_engine().calibrate_confidence(body.base_confidence, body.domain);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "base_confidence": body.base_confidence,
        "domain": body.domain,
        "calibrated_confidence": calibrated,
    }))
}

/// POST /api/v1/predictions/learning/feedback — registra la ejecución real
/// de una predicción (impact/cost/time predichos vs reales) → alimenta
/// las métricas por dominio y la calibración dinámica.
async fn learning_feedback(
    body: web::Json<crate::prediction_modules::learning_engine::PredictionExecutionRecord>,
) -> impl Responder {
    let record = body.into_inner();
    // OutcomeBus: stream `external` — record arbitrario del caller; se
    // estampa source_stream_code sin tocar su method_id.
    crate::prediction_modules::outcome_bus::dispatch_record(
        crate::prediction_modules::outcome_bus::OutcomeStream::External,
        record,
    );
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "metrics": learning_engine().get_metrics(),
    }))
}

/// GET /api/v1/predictions/learning/unknown-unknowns — anomalías detectadas
/// (desviaciones >50% entre predicción y realidad). Alimenta el gap-analysis
/// del training loop.
async fn learning_unknown_unknowns() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "unknown_unknowns": learning_engine().get_unknown_unknowns(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct ExportDatasetQuery {
    /// Filtrar por dominio (DomainType serializado, ej. "Technology").
    #[serde(default)]
    pub domain: Option<crate::prediction_modules::domain_type::DomainType>,
    /// Si true (default), cada ensemble_members genera su propia fila de
    /// entrenamiento con el method_id del miembro y las actuals del padre.
    #[serde(default = "default_true")]
    pub expand_members: bool,
    #[serde(default = "default_export_limit")]
    pub limit: usize,
}

fn default_export_limit() -> usize {
    10_000
}

/// GET /api/v1/predictions/learning/export-dataset — exporta los execution
/// records como dataset de entrenamiento ML: una fila por predicción (y por
/// miembro de ensemble si expand_members=true) con predicted vs actual por
/// dimensión (impact/cost/time_hours), method_id y features.
async fn learning_export_dataset(query: web::Query<ExportDatasetQuery>) -> impl Responder {
    let q = query.into_inner();
    let mut rows: Vec<serde_json::Value> = Vec::new();

    for record in learning_engine().get_execution_history() {
        if let Some(d) = q.domain {
            if record.domain != d {
                continue;
            }
        }
        if rows.len() >= q.limit {
            break;
        }

        let base = |method_id: &str,
                    predicted_impact: f64,
                    predicted_cost: f64,
                    predicted_time_hours: f64,
                    confidence: f64,
                    member: bool| {
            serde_json::json!({
                "prediction_id": record.prediction_id,
                "domain": record.domain,
                "method_id": method_id,
                "predicted_impact": predicted_impact,
                "actual_impact": record.actual_impact,
                "predicted_cost": predicted_cost,
                "actual_cost": record.actual_cost,
                "predicted_time_hours": predicted_time_hours,
                "actual_time_hours": record.actual_time_hours,
                "confidence_pct": confidence,
                "was_successful": record.was_successful,
                "features": record.features,
                "outcomes": record.outcomes,
                "ensemble_member": member,
                "executed_at": record.executed_at,
            })
        };

        // Fila del método que emitió la predicción final.
        let final_method = record.method_id.clone().unwrap_or_else(|| {
            if record.ensemble_members.is_empty() {
                "unknown".to_string()
            } else {
                "ensemble".to_string()
            }
        });
        rows.push(base(
            &final_method,
            record.predicted_impact,
            record.predicted_cost,
            record.predicted_time_hours,
            record.confidence_pct,
            false,
        ));

        // Filas por miembro del ensemble: cada método votante con sus propias
        // predicciones y las actuals del registro padre.
        if q.expand_members {
            for m in &record.ensemble_members {
                if rows.len() >= q.limit {
                    break;
                }
                rows.push(base(
                    &m.method_id,
                    m.predicted_impact,
                    m.predicted_cost,
                    m.predicted_time_hours,
                    m.confidence,
                    true,
                ));
            }
        }
    }

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "count": rows.len(),
        "rows": rows,
    }))
}

/// Feedback escalar (predicted_value vs actual_value) — payload simple que
/// usa el Express `training-feedback-loops.ts`. Como el struct canónico
/// exige impact/cost/time, el escalar se replica en las 3 dimensiones para
/// que las métricas queden coherentes (mismo error observable en todas).
#[derive(Debug, Deserialize)]
pub struct ScalarFeedbackRequest {
    /// UUID de la predicción, o string arbitrario (se genera UUID nuevo).
    pub prediction_id: Option<String>,
    /// Label de dominio libre ("repo:code_quality", "market", ...).
    #[serde(default)]
    pub domain: Option<String>,
    /// Scalar legacy — requerido salvo que vengan `outcomes`/`dimension`
    /// (modo dims propias: el triple queda sin voto y estos valores se
    /// ignoran; default 0.0 para no romper el contrato).
    #[serde(default)]
    pub predicted_value: f64,
    #[serde(default)]
    pub actual_value: f64,
    #[serde(default)]
    pub confidence_pct: f64,
    #[serde(default)]
    pub was_successful: bool,
    /// Método que generó la predicción ("stats_ema", "ml_v1", "llm"...).
    /// Default: "scalar_feedback".
    #[serde(default)]
    pub method_id: Option<String>,
    /// Features de entrada para el dataset ML (complexity, priority, risk,
    /// market_score, y cualquier numérico extra).
    #[serde(default)]
    pub features: Option<std::collections::HashMap<String, f64>>,
    /// Metadata libre del caller — los campos numéricos se aplanan dentro
    /// de `features` (el ML backend toma las claves canónicas).
    #[serde(default)]
    pub metadata: Option<serde_json::Value>,
    /// Si es Some y es un nombre de dim extra válido, el par
    /// predicted/actual va a `record.outcomes[dim]` y el triple queda
    /// sin voto (campos en 0) — evita contaminar impact/cost/time con
    /// un scalar que no es ninguno de los tres.
    #[serde(default)]
    pub dimension: Option<String>,
    /// Outcomes multi-dim en una sola llamada:
    /// `{"lcoe_usd_mwh": {"predicted": 58.0, "actual": 55.0}, ...}`.
    /// Si viene no-vacío, el triple queda sin voto y cada par completo
    /// (predicted+actual) va a `record.outcomes`. Tiene precedencia
    /// sobre `dimension` (que queda como atajo single-dim).
    #[serde(default)]
    pub outcomes: Option<std::collections::BTreeMap<String, OutcomePairLite>>,
    /// Votos del ensemble que produjo la predicción (eco del campo
    /// `members` de /ensemble/predict). Con members no-vacío el
    /// Hedge update aprende pesos POR DIMENSION para cada método —
    /// sin ellos el record solo deja residuos, no enseña pesos.
    #[serde(default)]
    pub members: Vec<crate::prediction_modules::learning_engine::EnsembleMember>,
}

/// Par predicted/actual liviano para `outcomes` en feedback-scalar.
#[derive(Debug, Deserialize)]
pub struct OutcomePairLite {
    pub predicted: Option<f64>,
    pub actual: Option<f64>,
}

/// Mapea un label de dominio libre al DomainType más cercano.
fn domain_from_label(label: &str) -> crate::prediction_modules::domain_type::DomainType {
    use crate::prediction_modules::domain_type::DomainType as D;
    let l = label.to_lowercase();
    if l.contains("code")
        || l.contains("software")
        || l.contains("repo")
        || l.contains("test")
        || l.contains("rust")
        || l.contains("bug")
    {
        D::SoftwareEngineering
    } else if l.contains("esg") || l.contains("carbon") || l.contains("climate") {
        D::ESGCompliance
    } else if l.contains("sustain") || l.contains("environment") {
        D::Sustainability
    } else if l.contains("market")
        || l.contains("business")
        || l.contains("financ")
        || l.contains("pricing")
        || l.contains("revenue")
    {
        D::Finance
    } else if l.contains("health") || l.contains("wellness") || l.contains("biolog") {
        D::Health
    } else if l.contains("energy")
        || l.contains("solar")
        || l.contains("lcoe")
        || l.contains("renewable")
        || l.contains("wind")
        || l.contains("photovolta")
    {
        D::EnergySystems
    } else if l.contains("predict") || l.contains("timing") || l.contains("fatigue") {
        D::Technology
    } else {
        D::Technology
    }
}

/// POST /api/v1/predictions/learning/feedback-scalar — versión simplificada
/// del feedback para callers que solo tienen un par predicted/actual.
async fn learning_feedback_scalar(body: web::Json<ScalarFeedbackRequest>) -> impl Responder {
    let b = body.into_inner();
    let prediction_id = b
        .prediction_id
        .as_deref()
        .and_then(|s| uuid::Uuid::parse_str(s).ok())
        .unwrap_or_else(uuid::Uuid::new_v4);
    let domain = b
        .domain
        .as_deref()
        .map(domain_from_label)
        .unwrap_or(crate::prediction_modules::domain_type::DomainType::Technology);

    // Features: las explícitas + los campos numéricos del metadata.
    let mut features = b.features.unwrap_or_default();
    if let Some(serde_json::Value::Object(map)) = &b.metadata {
        for (k, v) in map {
            if let Some(n) = v.as_f64() {
                features.entry(k.clone()).or_insert(n);
            }
        }
    }

    // Modo outcomes: `outcomes` map (multi-dim) > `dimension` (single-dim
    // shortcut) > legacy triple replicado.
    let outcome_pairs: Vec<(String, f64, f64)> = b
        .outcomes
        .as_ref()
        .map(|m| {
            m.iter()
                .filter(|(dim, _)| {
                    crate::prediction_modules::learning_engine::is_valid_extra_dim(dim)
                })
                .filter_map(|(dim, p)| match (p.predicted, p.actual) {
                    (Some(pred), Some(act)) if pred.is_finite() && act.is_finite() => {
                        Some((dim.clone(), pred, act))
                    }
                    _ => None,
                })
                .collect()
        })
        .unwrap_or_default();

    let use_dim_mode = !outcome_pairs.is_empty()
        || b.dimension
            .as_deref()
            .map(crate::prediction_modules::learning_engine::is_valid_extra_dim)
            .unwrap_or(false);
    // Legacy sin dimension/outcomes: el par predicted/actual es UN scalar
    // de significado desconocido — NO se puede replicar en impact+cost+
    // time_hours (fabricaba outcomes idénticos en las 3 dims → el bug de
    // los ~31K records envenenados). Va a outcomes["scalar"]: se preserva
    // el ground truth bajo una dim honesta y el triple queda sin voto.
    let (pi, ai, pc, ac, pt, at) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    let legacy_scalar = (!use_dim_mode).then_some((b.predicted_value, b.actual_value));
    // Atribución: con members eco el record ES una predicción de ensemble;
    // sin ellos, scalar_feedback (o el method_id explícito del caller).
    let default_method = if b.members.is_empty() {
        "scalar_feedback"
    } else {
        "ensemble"
    };
    let mut record = crate::prediction_modules::learning_engine::PredictionExecutionRecord {
        prediction_id,
        domain,
        predicted_impact: pi,
        actual_impact: ai,
        predicted_cost: pc,
        actual_cost: ac,
        predicted_time_hours: pt,
        actual_time_hours: at,
        confidence_pct: b.confidence_pct,
        was_successful: b.was_successful,
        executed_at: chrono::Utc::now(),
        method_id: Some(b.method_id.unwrap_or_else(|| default_method.to_string())),
        features,
        ensemble_members: b.members,
        outcomes: std::collections::BTreeMap::new(),
    };
    for (dim, pred, act) in outcome_pairs {
        record.set_outcome(&dim, pred, act);
    }
    if let Some((pred, act)) = legacy_scalar {
        record.set_outcome("scalar", pred, act);
    }
    if record.outcomes.is_empty() {
        if let Some(dim) = b.dimension.as_deref() {
            if crate::prediction_modules::learning_engine::is_valid_extra_dim(dim) {
                record.set_outcome(dim, b.predicted_value, b.actual_value);
            }
        }
    }
    crate::prediction_modules::outcome_bus::dispatch_record(
        crate::prediction_modules::outcome_bus::OutcomeStream::External,
        record,
    );
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "metrics": learning_engine().get_metrics(),
    }))
}

async fn domain_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "timing": {
            "sample_count": timing().get_sample_count(),
            "metrics": timing().get_metrics(),
        },
        "fatigue": {
            "sample_count": fatigue().sample_count(),
            "metrics": fatigue().get_metrics(),
        },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── Unified engine (legacy PredictionEngine + Orchestrator) ──────────────────

fn orchestrator() -> &'static crate::prediction_modules::unified_engine::PredictionOrchestrator {
    static INSTANCE: OnceLock<crate::prediction_modules::unified_engine::PredictionOrchestrator> =
        OnceLock::new();
    INSTANCE.get_or_init(|| match (shared_tracker(), Some(learning_engine())) {
        (Some(t), Some(l)) => {
            crate::prediction_modules::unified_engine::PredictionOrchestrator::with_shared_systems(
                None, t, l,
            )
        }
        _ => crate::prediction_modules::unified_engine::PredictionOrchestrator::new(None),
    })
}

fn market_research(
) -> &'static crate::prediction_modules::market_research_engine::MarketResearchEngine {
    static INSTANCE: OnceLock<
        crate::prediction_modules::market_research_engine::MarketResearchEngine,
    > = OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => crate::prediction_modules::market_research_engine::MarketResearchEngine::with_shared_tracking(t),
        None => crate::prediction_modules::market_research_engine::MarketResearchEngine::new(),
    })
}

#[derive(Debug, Deserialize)]
pub struct UnifiedPredictRequest {
    /// "CodeOnly" | "CodeWithKnowledge" | "DomainSpecific" | "Comprehensive"
    /// (serde del enum legacy — PascalCase). Default: Comprehensive.
    #[serde(default)]
    pub scope: Option<crate::prediction_modules::unified_engine::PredictionScope>,
    #[serde(default)]
    pub context: Option<crate::prediction_modules::business_context::BusinessContext>,
}

/// POST /api/v1/predictions/unified/predict — orquestador completo:
/// code + knowledge + dominio + métricas de producción, con calibración
/// del learning engine aplicada a cada confianza.
async fn unified_predict(body: web::Json<UnifiedPredictRequest>) -> impl Responder {
    let scope = body
        .scope
        .clone()
        .unwrap_or(crate::prediction_modules::unified_engine::PredictionScope::Comprehensive);
    match orchestrator()
        .generate_comprehensive_predictions(scope, body.context.clone())
        .await
    {
        Ok(batch) => HttpResponse::Ok().json(batch),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
    }
}

#[derive(Debug, Deserialize)]
pub struct MarketResearchRequest {
    pub niche: String,
}

/// POST /api/v1/predictions/unified/market-research — investigación de nicho
/// (market size, growth, oportunidades) con tracking en el validation layer.
async fn unified_market_research(body: web::Json<MarketResearchRequest>) -> impl Responder {
    match market_research().research_niche(body.niche.clone()).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::UnprocessableEntity().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
    }
}

/// GET /api/v1/predictions/ensemble/weights — pesos aprendidos por
/// (dominio, método) del EnsembleForecaster: softmax normalizado por
/// dominio. La máquina de estados interna son log-weights (Hedge); acá se
/// expone la versión interpretable (suman 1.0 por dominio).
pub async fn ensemble_weights() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "weights_by_domain": ensemble().all_domain_weights(),
    }))
}

/// GET /api/v1/predictions/ensemble/drift — reporte de drift detection:
/// por cada (dominio:método:dimensión) con historial suficiente, compara
/// la media de |error| de los últimos 20 residuos vs el baseline histórico.
/// `drifted: true` cuando el error reciente supera 1.5× el histórico.
pub async fn ensemble_drift() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "drift": ensemble().drift_report(),
    }))
}

/// Cantidad de execution records en el learning engine — usado por el
/// scheduler de re-entrenamiento para detectar datos nuevos.
pub fn execution_record_count() -> usize {
    learning_engine().get_execution_history().len()
}

/// Re-entrena los modelos ML desde todo el historial de execution records.
/// Usado por el endpoint `/ml/retrain` y por el scheduler automático
/// (Fase 3b). Devuelve cuántos (dominio, target) quedaron con modelo.
pub fn retrain_ml_models() -> usize {
    let _ = ml_predictor(); // fuerza init + registro como backend
    let records = learning_engine().get_execution_history();
    ml_predictor().train(&records)
}

/// POST /api/v1/predictions/ml/retrain — re-entrena los modelos ML desde
/// TODOS los execution records persistidos. Devuelve cuántos
/// (dominio, target) quedaron con modelo.
async fn ml_retrain() -> impl Responder {
    let records = learning_engine().get_execution_history();
    let n_records = records.len();
    let trained = retrain_ml_models();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "records_used": n_records,
        "models_trained": trained,
        "models": ml_predictor().status(),
    }))
}

/// GET /api/v1/predictions/ml/status — modelos ML cargados por
/// (dominio, target) con kind (ridge|knn), holdout MAE y samples.
async fn ml_status() -> impl Responder {
    let _ = ml_predictor();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "models": ml_predictor().status(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct EnsembleFuseRequest {
    pub domain: crate::prediction_modules::domain_type::DomainType,
    pub members: Vec<crate::prediction_modules::learning_engine::EnsembleMember>,
}

/// POST /api/v1/predictions/ensemble/fuse — fusiona un conjunto de
/// predicciones de métodos con los pesos aprendidos para el dominio.
/// Devuelve la predicción combinada + flag de contradicción + pesos usados.
/// Con <2 miembros devuelve la predicción del único miembro (passthrough).
pub async fn ensemble_fuse(body: web::Json<EnsembleFuseRequest>) -> impl Responder {
    let b = body.into_inner();
    match ensemble().fuse(Some(b.domain), &b.members) {
        Some(fused) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "domain": b.domain,
            "fused": fused,
        })),
        None => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": "members list is empty",
        })),
    }
}

#[derive(Debug, Deserialize)]
pub struct EnsemblePredictRequest {
    pub domain: crate::prediction_modules::domain_type::DomainType,
    #[serde(default)]
    pub features: std::collections::HashMap<String, f64>,
    #[serde(default)]
    pub timestamp: Option<chrono::DateTime<chrono::Utc>>,
    /// Escape explícito del value-of-information gate (fase D): el
    /// consumer pide el número aunque la evidencia sea baja.
    #[serde(default)]
    pub allow_low_evidence: bool,
    /// Horizontes en días para predicción multi-horizonte coherente
    /// (fase B3): si viene, corre el ensemble por cada horizonte
    /// inyectando `features["horizon_days"]` (feature real — viability/
    /// business oracles ya la graban) y reporta coherencia entre ellos.
    #[serde(default)]
    pub horizons: Option<Vec<i64>>,
}

/// Value-of-information gate (fase D, ORACLE_INTELLIGENCE_SPEC): si el
/// dominio no tiene historia suficiente, la respuesta honesta es
/// `insufficient_evidence` — no un punto con confianza inflada.
/// Activo por defecto (`BYEBUT_VOI_GATE=0` lo apaga); el umbral es
/// `BYEBUT_VOI_MIN_SAMPLES` (default 20 = MIN_INTERVAL_SAMPLES).
fn voi_gate_enabled() -> bool {
    std::env::var("BYEBUT_VOI_GATE")
        .map(|v| !matches!(v.to_lowercase().as_str(), "0" | "off" | "false" | "no"))
        .unwrap_or(true)
}

fn voi_min_samples() -> usize {
    std::env::var("BYEBUT_VOI_MIN_SAMPLES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(20)
        .max(1)
}

/// POST /api/v1/predictions/ensemble/predict — corre TODOS los backends
/// registrados (ml_v1 y los que se agreguen) sobre el contexto y devuelve
/// los votos crudos + la predicción fusionada con los pesos aprendidos.
/// Acá es donde el sistema completo opina: estadística + ML + futuros.
async fn ensemble_predict(body: web::Json<EnsemblePredictRequest>) -> impl Responder {
    // Forzar init: registra ml_v1 como backend si aún no lo hizo.
    let _ = ml_predictor();
    let b = body.into_inner();
    let ctx = crate::prediction_modules::ensemble_forecaster::PredictionContext {
        domain: Some(b.domain),
        features: b.features,
        timestamp: b.timestamp,
    };
    let forecaster = ensemble();

    // VOI gate pre-fusión (barato): sin residuos del dominio no hay
    // evidencia que justifique correr los backends — la respuesta
    // honesta es insufficient_evidence, no un número de priors.
    if voi_gate_enabled() && !b.allow_low_evidence {
        let samples = forecaster.domain_evidence_samples(b.domain);
        let min = voi_min_samples();
        if samples < min {
            return HttpResponse::Ok().json(serde_json::json!({
                "status": "insufficient_evidence",
                "domain": b.domain,
                "evidence_samples": samples,
                "min_samples": min,
                "note": "Dominio sin historia suficiente para una predicción respaldada (value-of-information gate). Para forzar el número igual: allow_low_evidence:true en el body, o BYEBUT_VOI_GATE=0.",
            }));
        }
    }

    let members = forecaster.collect_members(&ctx);
    let fused = forecaster.fuse(ctx.domain, &members);
    if members.is_empty() {
        return HttpResponse::Ok().json(serde_json::json!({
            "status": "no_backends",
            "domain": b.domain,
            "note": "Ningún backend pudo predecir (cold-start de ml_v1 u otros).",
        }));
    }
    // VOI gate post-fusión: aunque haya muestras, si el evidence score
    // resultó "low" (pocos residuos efectivos, drift activo, etc.) el
    // status declara que el número no es decision-grade. `fused` se
    // incluye para transparencia — el status es la verdad.
    let low_evidence = fused
        .as_ref()
        .and_then(|f| f.evidence.as_ref())
        .map(|e| e.level == "low")
        .unwrap_or(false);
    let status = if voi_gate_enabled() && !b.allow_low_evidence && low_evidence {
        "insufficient_evidence"
    } else {
        "ok"
    };

    // B3 — multi-horizonte coherente: una corrida por horizonte con
    // `horizon_days` inyectado (feature real del dataset) + chequeo de
    // coherencia entre horizontes. Si un horizonte no produce fused,
    // se reporta honestamente en `skipped`.
    let mut multi_horizon = None;
    if let Some(hs) = &b.horizons {
        let mut seen = std::collections::BTreeSet::new();
        let horizons: Vec<i64> = hs
            .iter()
            .copied()
            .map(|h| h.clamp(1, 730))
            .filter(|h| seen.insert(*h))
            .take(4)
            .collect();
        if !horizons.is_empty() {
            let mut results = Vec::new();
            let mut skipped = Vec::new();
            for h in &horizons {
                let mut feats = ctx.features.clone();
                feats.insert("horizon_days".to_string(), *h as f64);
                let hctx = crate::prediction_modules::ensemble_forecaster::PredictionContext {
                    domain: ctx.domain,
                    features: feats,
                    timestamp: ctx.timestamp,
                };
                let hm = forecaster.collect_members(&hctx);
                match forecaster.fuse(ctx.domain, &hm) {
                    Some(hf) => results.push(serde_json::json!({
                        "horizon_days": h,
                        "member_count": hf.member_count,
                        "predicted_impact": hf.predicted_impact,
                        "predicted_cost": hf.predicted_cost,
                        "predicted_time_hours": hf.predicted_time_hours,
                        "confidence_pct": hf.confidence_pct,
                        "trust_score": hf.trust_score,
                        "outcomes": hf.outcomes,
                    })),
                    None => skipped.push(*h),
                }
            }
            multi_horizon = Some(serde_json::json!({
                "horizons": horizons,
                "results": results,
                "skipped_no_prediction": skipped,
                "coherence": horizon_coherence(&results),
                "note": "horizon_days es feature real del dataset (viability/business oracles la graban). Coherencia: dims del triple se marcan incoherent_horizon si max/min>3 entre horizontes; dims extra firmadas si cambia el signo. Sin members en un horizonte → skipped."
            }));
        }
    }

    HttpResponse::Ok().json(serde_json::json!({
        "status": status,
        "domain": b.domain,
        "members": members,
        "fused": fused,
        "multi_horizon": multi_horizon,
    }))
}

/// Chequeo de coherencia multi-horizonte (B3): para cada dimensión
/// reporta los valores por horizonte y si son coherentes.
/// - Triple canónico (impact/cost/time_hours): magnitudes ≥0 →
///   incoherente si max/min > 3 (la predicción cambia >3× con el
///   horizonte = señal débil o regímenes distintos).
/// - Dims extra (outcomes): pueden ser firmadas (retornos %) →
///   incoherente si el SIGNO cambia entre horizontes.
fn horizon_coherence(results: &[serde_json::Value]) -> serde_json::Value {
    let mut dims: std::collections::BTreeMap<String, Vec<(i64, f64)>> =
        std::collections::BTreeMap::new();
    for r in results {
        let h = r.get("horizon_days").and_then(|v| v.as_i64()).unwrap_or(0);
        for d in ["impact", "cost", "time_hours"] {
            let key = format!("predicted_{}", d);
            if let Some(v) = r.get(&key).and_then(|v| v.as_f64()) {
                dims.entry(d.to_string()).or_default().push((h, v));
            }
        }
        if let Some(out) = r.get("outcomes").and_then(|o| o.as_object()) {
            for (k, v) in out {
                if let Some(f) = v.as_f64() {
                    dims.entry(k.clone()).or_default().push((h, f));
                }
            }
        }
    }
    let mut report = serde_json::Map::new();
    let mut incoherent = Vec::new();
    for (dim, vals) in dims {
        if vals.len() < 2 {
            continue;
        }
        let signed = vals.iter().any(|(_, v)| *v < 0.0);
        let coherent = if signed {
            let pos = vals.iter().any(|(_, v)| *v > 0.0);
            let neg = vals.iter().any(|(_, v)| *v < 0.0);
            !(pos && neg) // signo mixto = incoherente
        } else {
            let min = vals.iter().map(|(_, v)| *v).fold(f64::INFINITY, f64::min);
            let max = vals.iter().map(|(_, v)| *v).fold(f64::NEG_INFINITY, f64::max);
            min <= 0.0 || max / min <= 3.0
        };
        if !coherent {
            incoherent.push(dim.clone());
        }
        report.insert(
            dim.clone(),
            serde_json::json!({
                "values_by_horizon": vals.iter().map(|(h, v)| serde_json::json!({"horizon_days": h, "value": v})).collect::<Vec<_>>(),
                "coherent": coherent,
            }),
        );
    }
    serde_json::json!({
        "dims": report,
        "incoherent_dims": incoherent,
    })
}

#[derive(Debug, Deserialize)]
pub struct CombinationSearchRequest {
    /// Dominio específico; si falta, corre sobre TODOS los dominios con datos.
    #[serde(default)]
    pub domain: Option<crate::prediction_modules::domain_type::DomainType>,
    /// Mínimo de records para que un dominio sea evaluable (default 30).
    #[serde(default)]
    pub min_samples: Option<usize>,
    /// Folds walk-forward (default 5).
    #[serde(default)]
    pub folds: Option<usize>,
    /// Cuántos StrategyCandidate devolver por dominio (default 3).
    #[serde(default)]
    pub top_k: Option<usize>,
    /// Rounds de robustness bootstrap por candidato (default 25; 0 = off).
    #[serde(default)]
    pub robustness_rounds: Option<usize>,
    /// Si false, no persiste el reporte en .agents/state/models/strategy_reports/.
    #[serde(default = "default_true")]
    pub persist: bool,
    /// Dimensión de outcome a buscar ("impact"/"cost"/"time_hours" o una
    /// dim extra como "lcoe_usd_mwh"). Si falta: TODAS las dims presentes
    /// en el historial — un DomainSearchReport por dominio×dim.
    #[serde(default)]
    pub dimension: Option<String>,
}

/// POST /api/v1/predictions/combination-search — "MCTS-lite" offline:
/// busca qué SUBSET de métodos del ensemble + qué pesos (aprendidos por
/// replay Hedge walk-forward, mismo algoritmo que producción) minimiza el
/// error real sobre el historial de execution records.
///
/// READ-ONLY: nunca adopta estrategias — devuelve StrategyCandidate con
/// evidencia (folds ganados, delta vs baselines, eligible_for_promotion).
/// La promoción es decisión de una capa superior (Fase 3 del plan).
async fn combination_search(body: web::Json<CombinationSearchRequest>) -> impl Responder {
    use crate::prediction_modules::combination_search as cs;

    let b = body.into_inner();
    let mut cfg = cs::SearchConfig::default();
    if let Some(v) = b.min_samples {
        cfg.min_samples = v.max(2);
    }
    if let Some(v) = b.folds {
        cfg.folds = v.clamp(2, 20);
    }
    if let Some(v) = b.top_k {
        cfg.top_k = v.clamp(1, 10);
    }
    if let Some(v) = b.robustness_rounds {
        cfg.robustness_rounds = v.min(200);
    }

    let records = learning_engine().get_execution_history();
    let domain_weights = ensemble().all_domain_weights();
    let dim_weights = ensemble().all_domain_dim_weights();

    // Dimensión pedida explícita: validar nombre (canónica o extra válida).
    let dim_filter: Option<String> = match b.dimension.as_deref() {
        Some(d)
            if matches!(d, "impact" | "cost" | "time_hours")
                || crate::prediction_modules::learning_engine::is_valid_extra_dim(d) =>
        {
            Some(d.to_string())
        }
        Some(d) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "status": "error",
                "error": format!("dimensión inválida: '{}'", d),
            }));
        }
        None => None,
    };

    let reports = match b.domain {
        Some(d) => {
            let key = format!("{:?}", d);
            let current = domain_weights.get(&key).cloned().unwrap_or_default();
            match &dim_filter {
                Some(dim) => vec![cs::search_domain(d, &records, &current, &cfg, dim)],
                None => {
                    // Todas las dims presentes en los records DE ESTE dominio.
                    let domain_records: Vec<_> =
                        records.iter().filter(|r| r.domain == d).cloned().collect();
                    cs::observed_dimensions(&domain_records)
                        .into_iter()
                        .map(|dim| cs::search_domain(d, &records, &current, &cfg, &dim))
                        .collect()
                }
            }
        }
        None => match &dim_filter {
            Some(dim) => {
                // Un solo dim across domains: mismos dominios que search_all.
                let mut domains: Vec<crate::prediction_modules::domain_type::DomainType> = {
                    let mut seen = std::collections::HashSet::new();
                    records
                        .iter()
                        .map(|r| r.domain)
                        .filter(|d| seen.insert(*d))
                        .collect()
                };
                domains.sort_by(|a, b| format!("{:?}", a).cmp(&format!("{:?}", b)));
                domains
                    .into_iter()
                    .map(|d| {
                        let key = format!("{:?}", d);
                        let current = domain_weights.get(&key).cloned().unwrap_or_default();
                        cs::search_domain(d, &records, &current, &cfg, dim)
                    })
                    .collect()
            }
            None => cs::search_all(&records, &domain_weights, &dim_weights, &cfg),
        },
    };

    // Registrar candidatos en el StrategyRegistry (Fase 3): el searcher
    // reporta, el registry lleva el lifecycle candidate→…→promoted.
    // upsert_candidate nunca degrada estados superiores.
    for report in &reports {
        for cand in &report.candidates {
            let evidence = serde_json::json!({
                "eligible_for_promotion": cand.eligible_for_promotion,
                "walkforward_score": cand.walkforward_score,
                "delta_pct_vs_uniform": cand.delta_pct_vs_uniform,
                "delta_pct_vs_current": cand.delta_pct_vs_current,
                "folds_won_vs_uniform": cand.folds_won_vs_uniform,
                "folds_won_vs_current": cand.folds_won_vs_current,
                "records_used": cand.records_used,
                "robustness": cand.robustness,
                "report_status": report.status,
                "dimension": report.dimension,
            });
            crate::prediction_modules::strategy_registry::upsert_candidate(
                &cand.strategy_id,
                &report.domain,
                Some(report.dimension.as_str()),
                cand.methods.clone(),
                cand.weights.clone(),
                evidence,
                "history_replay",
            );
        }
    }

    let persisted_path = if b.persist {
        cs::persist_report(&cs::default_reports_dir(), &reports)
    } else {
        None
    };

    let summary: Vec<serde_json::Value> = reports
        .iter()
        .map(|r| {
            serde_json::json!({
                "domain": r.domain,
                "dimension": r.dimension,
                "status": r.status,
                "records_total": r.records_total,
                "methods": r.methods_available.len(),
                "top_candidate": r.candidates.first().map(|c| serde_json::json!({
                    "strategy_id": c.strategy_id,
                    "methods": c.methods,
                    "walkforward_score": c.walkforward_score,
                    "delta_pct_vs_uniform": c.delta_pct_vs_uniform,
                    "delta_pct_vs_current": c.delta_pct_vs_current,
                    "folds_won_vs_uniform": c.folds_won_vs_uniform,
                    "folds_won_vs_current": c.folds_won_vs_current,
                    "eligible_for_promotion": c.eligible_for_promotion,
                })),
            })
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "reports": reports,
        "summary": summary,
        "persisted_report": persisted_path,
    }))
}

// ─── Strategy Registry (Fase 3 — lifecycle candidate→validated→promoted→retired) ──

#[derive(Debug, Deserialize)]
pub struct StrategyActionRequest {
    pub strategy_id: String,
    /// Obligatorio para retire; informativo para promote/validate.
    #[serde(default)]
    pub reason: Option<String>,
}

/// GET /api/v1/predictions/strategies — todas las estrategias registradas.
async fn strategies_list() -> impl Responder {
    let entries = crate::prediction_modules::strategy_registry::list();
    let promoted = entries
        .iter()
        .filter(|e| {
            e.state == crate::prediction_modules::strategy_registry::StrategyState::Promoted
        })
        .count();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "count": entries.len(),
        "promoted_count": promoted,
        "strategies": entries,
    }))
}

/// POST /api/v1/predictions/strategies/validate {strategy_id} —
/// candidate → validated. Gate: robustness win_rate ≥ 0.6 (la estrategia
/// aguanta mundos perturbados con residuos reales).
async fn strategies_validate(body: web::Json<StrategyActionRequest>) -> impl Responder {
    let sid = body.strategy_id.trim();
    let Some(entry) = crate::prediction_modules::strategy_registry::get(sid) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "status": "error", "message": format!("strategy '{}' not found", sid),
        }));
    };
    let win_rate = entry
        .evidence
        .pointer("/robustness/win_rate")
        .and_then(|v| v.as_f64());
    match win_rate {
        Some(wr) if wr >= 0.6 => {}
        Some(wr) => {
            return HttpResponse::Ok().json(serde_json::json!({
                "status": "rejected",
                "reason": format!("robustness win_rate {:.2} < 0.60", wr),
            }));
        }
        None => {
            return HttpResponse::Ok().json(serde_json::json!({
                "status": "rejected",
                "reason": "no robustness evidence — correr combination-search con robustness_rounds>0",
            }));
        }
    }
    match crate::prediction_modules::strategy_registry::transition(
        sid,
        crate::prediction_modules::strategy_registry::StrategyState::Validated,
        body.reason.as_deref().unwrap_or("robustness_passed"),
    ) {
        Ok(e) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok", "strategy": e,
        })),
        Err(msg) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error", "message": msg,
        })),
    }
}

/// POST /api/v1/predictions/strategies/promote {strategy_id} —
/// candidate|validated → promoted. Aplica TODOS los gates del registry
/// (folds ≥60%, mejora ≥5%, robustness ≥60%) y luego inyecta el override
/// en el EnsembleForecaster — a partir de acá la estrategia GOBIERNA
/// las predicciones de su dominio.
async fn strategies_promote(body: web::Json<StrategyActionRequest>) -> impl Responder {
    let sid = body.strategy_id.trim();
    let Some(entry) = crate::prediction_modules::strategy_registry::get(sid) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "status": "error", "message": format!("strategy '{}' not found", sid),
        }));
    };
    if let Err(gate) = crate::prediction_modules::strategy_registry::promotion_gates(&entry) {
        return HttpResponse::Ok().json(serde_json::json!({
            "status": "rejected", "strategy_id": sid, "gate": gate,
        }));
    }
    match crate::prediction_modules::strategy_registry::transition(
        sid,
        crate::prediction_modules::strategy_registry::StrategyState::Promoted,
        body.reason.as_deref().unwrap_or("promotion_gates_passed"),
    ) {
        Ok(e) => {
            sync_strategy_overrides();
            HttpResponse::Ok().json(serde_json::json!({
                "status": "promoted",
                "strategy": e,
                "note": "override applied to EnsembleForecaster for domain",
            }))
        }
        Err(msg) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error", "message": msg,
        })),
    }
}

/// POST /api/v1/predictions/strategies/retire {strategy_id, reason} —
/// cualquier estado → retired. Quita el override del forecaster.
async fn strategies_retire(body: web::Json<StrategyActionRequest>) -> impl Responder {
    let sid = body.strategy_id.trim();
    let reason = body.reason.clone().unwrap_or_default();
    if reason.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error", "message": "reason is required for retire",
        }));
    }
    match crate::prediction_modules::strategy_registry::transition(
        sid,
        crate::prediction_modules::strategy_registry::StrategyState::Retired,
        &reason,
    ) {
        Ok(e) => {
            sync_strategy_overrides();
            HttpResponse::Ok().json(serde_json::json!({
                "status": "retired", "strategy": e,
            }))
        }
        Err(msg) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error", "message": msg,
        })),
    }
}

// ─── Config ───────────────────────────────────────────────────────────────────

/// Registra los endpoints de los predictores de dominio migrados.
/// `tracker` es el PredictionTrackingSystem compartido del validation layer
/// (Postgres-backed si DATABASE_URL está configurada).
pub fn configure_domain_predictors(
    cfg: &mut web::ServiceConfig,
    tracker: Arc<PredictionTrackingSystem>,
) {
    // Se llama una vez por worker — el primer set gana, el resto se ignora.
    let _ = SHARED_TRACKER.set(tracker);
    cfg.route(
        "/api/v1/predictions/timing/record",
        web::post().to(timing_record),
    )
    .route(
        "/api/v1/predictions/timing/predict",
        web::get().to(timing_predict),
    )
    .route(
        "/api/v1/predictions/timing/actualize",
        web::post().to(timing_actualize),
    )
    .route(
        "/api/v1/predictions/fatigue/ingest",
        web::post().to(fatigue_ingest),
    )
    .route(
        "/api/v1/predictions/fatigue/predict",
        web::post().to(fatigue_predict),
    )
    .route(
        "/api/v1/predictions/fatigue/actualize",
        web::post().to(fatigue_actualize),
    )
    .route(
        "/api/v1/predictions/domain/metrics",
        web::get().to(domain_metrics),
    )
    .route(
        "/api/v1/predictions/segment",
        web::post().to(segment_predictions),
    )
    .route(
        "/api/v1/predictions/biological/predict",
        web::post().to(biological_predict),
    )
    .route(
        "/api/v1/predictions/biological/degradation",
        web::post().to(biological_degradation),
    )
    .route(
        "/api/v1/predictions/biological/recovery",
        web::post().to(biological_recovery),
    )
    .route(
        "/api/v1/predictions/learning/metrics",
        web::get().to(learning_metrics),
    )
    .route(
        "/api/v1/predictions/learning/calibrate",
        web::post().to(learning_calibrate),
    )
    .route(
        "/api/v1/predictions/learning/feedback",
        web::post().to(learning_feedback),
    )
    .route(
        "/api/v1/predictions/learning/feedback-scalar",
        web::post().to(learning_feedback_scalar),
    )
    .route(
        "/api/v1/predictions/learning/unknown-unknowns",
        web::get().to(learning_unknown_unknowns),
    )
    .route(
        "/api/v1/predictions/learning/export-dataset",
        web::get().to(learning_export_dataset),
    )
    .route(
        "/api/v1/predictions/unified/predict",
        web::post().to(unified_predict),
    )
    .route(
        "/api/v1/predictions/unified/market-research",
        web::post().to(unified_market_research),
    )
    .route(
        "/api/v1/predictions/ensemble/weights",
        web::get().to(ensemble_weights),
    )
    .route(
        "/api/v1/predictions/ensemble/drift",
        web::get().to(ensemble_drift),
    )
    .route(
        "/api/v1/predictions/ensemble/fuse",
        web::post().to(ensemble_fuse),
    )
    .route("/api/v1/predictions/ml/retrain", web::post().to(ml_retrain))
    .route("/api/v1/predictions/ml/status", web::get().to(ml_status))
    .route(
        "/api/v1/predictions/ensemble/predict",
        web::post().to(ensemble_predict),
    )
    .route(
        "/api/v1/predictions/agro/yield",
        web::post().to(agro_yield_predict),
    )
    .route(
        "/api/v1/predictions/combination-search",
        web::post().to(combination_search),
    )
    .route(
        "/api/v1/predictions/selfplay/run",
        web::post().to(crate::api::self_play::trigger),
    )
    .route(
        "/api/v1/predictions/selfplay/status",
        web::get().to(crate::api::self_play::status),
    )
    .route(
        "/api/v1/predictions/oracles/run",
        web::post().to(crate::api::outcome_oracles::trigger),
    )
    .route(
        "/api/v1/predictions/oracles/status",
        web::get().to(crate::api::outcome_oracles::status),
    )
    .route(
        "/api/v1/predictions/outcomes/streams",
        web::get().to(crate::api::outcome_oracles::stream_stats),
    )
    // OJO: GET /api/v1/predictions/{id} (configure_predictions) capturaría
    // "/strategies" como UUID — el listado vive en /strategies/list.
    .route(
        "/api/v1/predictions/strategies/list",
        web::get().to(strategies_list),
    )
    .route(
        "/api/v1/predictions/strategies/validate",
        web::post().to(strategies_validate),
    )
    .route(
        "/api/v1/predictions/strategies/promote",
        web::post().to(strategies_promote),
    )
    .route(
        "/api/v1/predictions/strategies/retire",
        web::post().to(strategies_retire),
    )
    .route(
        "/api/v1/predictions/research/query",
        web::post().to(research_query),
    )
    .route(
        "/api/v1/predictions/research/jobs/{job_id}",
        web::get().to(research_job_status),
    )
    .route(
        "/api/v1/predictions/research/sources",
        web::get().to(research_sources_catalog),
    )
    .route(
        "/api/v1/predictions/research/usage",
        web::get().to(research_usage),
    )
    .route("/api/v1/battery/stats", web::get().to(battery_stats))
    .route("/api/v1/battery/quality", web::get().to(battery_quality))
    .route("/api/v1/battery/export", web::get().to(battery_export))
    .route(
        "/api/v1/battery/export/sft",
        web::get().to(battery_sft_export),
    )
    .route(
        "/api/v1/battery/legitimacy",
        web::get().to(battery_legitimacy),
    )
    .route(
        "/api/v1/battery/finetune-progress",
        web::get().to(battery_finetune_progress),
    )
    .route("/api/v1/battery/record", web::post().to(battery_record))
    .route("/api/v1/battery/sense", web::get().to(battery_sense))
    .route("/api/v1/battery/act", web::post().to(battery_act))
    .route("/api/v1/battery/balance", web::post().to(battery_balance))
    .route(
        "/api/v1/battery/adaptive-memory",
        web::get().to(battery_adaptive_memory_status),
    )
    .route(
        "/api/v1/battery/adaptive-memory/build",
        web::post().to(battery_adaptive_memory_build),
    )
    // Alloy 5d — sync multi-deployment del dataset canónico (pull-based).
    .route(
        "/api/v1/state/canonical/snapshot",
        web::get().to(canonical_snapshot),
    )
    .route(
        "/api/v1/state/canonical/delta",
        web::get().to(canonical_delta),
    );
}

#[derive(Debug, Deserialize)]
pub struct ResearchQueryRequest {
    pub query: String,
    /// Si es false, devuelve solo las fuentes sin interpretación LLM.
    /// Default: true.
    #[serde(default = "default_true")]
    pub interpret: bool,
    /// Si es true (default), una interpretación exitosa se destila al dataset
    /// canónico (`self_generated/research_learnings.jsonl`) — knowledge flywheel.
    #[serde(default = "default_true")]
    pub learn: bool,
    /// "fast" (default): interpretación determinista sin LLM (~ms).
    /// "llm": síntesis + autocrítica con byebut-mistral (~min en CPU).
    /// También configurable con BYEBUT_RESEARCH_MODE=llm.
    #[serde(default)]
    pub mode: Option<String>,
    /// Repo/workspace del aprendizaje (namespacing multi-repo). Default:
    /// `repo_tag()` del deployment (BYEBUT_REPO → "byebut-remix").
    #[serde(default)]
    pub repo: Option<String>,
    /// Filtro de proveedores: lista de ids separados por coma
    /// ("arxiv,gdelt,github_repos") o "all" para el catálogo completo.
    /// "auto"/ausente → query planner por categorías detectadas.
    #[serde(default)]
    pub sources: Option<String>,
    /// "fast" (default) o "deep": deep sube per_page, dispara todos los
    /// proveedores y corre el post-pass Unpaywall sobre DOIs encontrados.
    #[serde(default)]
    pub depth: Option<String>,
}

fn default_true() -> bool {
    true
}

/// POST /api/v1/predictions/research/query — investigación web libre.
///
/// 1. Recolecta evidencia real (HackerNews, Wikipedia, arXiv, DuckDuckGo,
///    GitHub, Reddit, StackExchange) como DataSources validados.
/// 2. `interpret` (default true) agrega interpretación: determinista en modo
///    fast; LLM de dos pasadas solo con `mode="llm"` o env equivalente.
const RESEARCH_QUERY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(90);
const RESEARCH_LLM_JOB_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(300);
const RESEARCH_JOBS_PATH: &str = "data/research_jobs.jsonl";

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct ResearchJobRecord {
    job_id: String,
    status: String,
    query: String,
    mode: String,
    created_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    completed_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

static RESEARCH_JOBS: std::sync::OnceLock<
    std::sync::RwLock<std::collections::HashMap<String, ResearchJobRecord>>,
> = std::sync::OnceLock::new();

fn research_jobs_store(
) -> &'static std::sync::RwLock<std::collections::HashMap<String, ResearchJobRecord>> {
    RESEARCH_JOBS.get_or_init(|| {
        let mut map = std::collections::HashMap::new();
        if let Ok(content) = std::fs::read_to_string(RESEARCH_JOBS_PATH) {
            for line in content.lines().filter(|l| !l.trim().is_empty()) {
                if let Ok(rec) = serde_json::from_str::<ResearchJobRecord>(line) {
                    map.insert(rec.job_id.clone(), rec);
                }
            }
        }
        std::sync::RwLock::new(map)
    })
}

fn persist_research_job(record: &ResearchJobRecord) {
    if let Ok(mut map) = research_jobs_store().write() {
        map.insert(record.job_id.clone(), record.clone());
    }
    if let Some(parent) = std::path::Path::new(RESEARCH_JOBS_PATH).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(line) = serde_json::to_string(record) {
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(RESEARCH_JOBS_PATH)
        {
            use std::io::Write;
            let _ = writeln!(f, "{}", line);
        }
    }
}

/// GET /api/v1/predictions/research/jobs/{job_id} — polling de jobs async (mode="llm").
async fn research_job_status(path: web::Path<String>) -> HttpResponse {
    let job_id = path.into_inner();
    let record = research_jobs_store()
        .read()
        .ok()
        .and_then(|map| map.get(&job_id).cloned());
    match record {
        Some(rec) => HttpResponse::Ok().json(rec),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "status": "error",
            "error": "job_not_found",
            "job_id": job_id,
        })),
    }
}

async fn research_query(req: HttpRequest, body: web::Json<ResearchQueryRequest>) -> HttpResponse {
    with_research_timeout(RESEARCH_QUERY_TIMEOUT, research_query_inner(req, body)).await
}

async fn with_research_timeout<F>(budget: std::time::Duration, work: F) -> HttpResponse
where
    F: std::future::Future<Output = HttpResponse>,
{
    match tokio::time::timeout(budget, work).await {
        Ok(response) => response,
        Err(_) => {
            tracing::warn!(
                timeout_secs = budget.as_secs(),
                "Research query exceeded synchronous request deadline"
            );
            HttpResponse::GatewayTimeout().json(serde_json::json!({
                "status": "error",
                "error": "research_timeout",
                "timeout_secs": budget.as_secs(),
                "message": "Research query exceeded the synchronous request budget; retry with fewer sources or fast mode."
            }))
        }
    }
}

async fn research_query_inner(
    req: actix_web::HttpRequest,
    body: web::Json<ResearchQueryRequest>,
) -> HttpResponse {
    // Auth de producto (BYEBUT_RESEARCH_API_KEYS): si hay keys configuradas
    // se exige Bearer/x-api-key con plan y límite diario; sin keys = abierto
    // (mismo criterio que el factcheck B2B).
    let provided_key = research_provided_key(&req);
    let mut plan = "open".to_string();
    if let Some(plans) = research_key_plans() {
        match provided_key.as_deref().and_then(|k| plans.get(k)) {
            Some(p) => plan = p.clone(),
            None => {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "status": "error",
                    "error": "invalid_api_key",
                    "message": "BYEBUT_RESEARCH_API_KEYS configurado: se requiere Authorization: Bearer <key> o x-api-key"
                }));
            }
        }
        if let Some(limit_msg) = research_daily_limit_check(&plan) {
            return HttpResponse::TooManyRequests().json(serde_json::json!({
                "status": "error",
                "error": "plan_limit_exceeded",
                "plan": plan,
                "message": limit_msg,
            }));
        }
    }
    if research_rate_limited(provided_key.as_deref()) {
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "status": "error",
            "error": "rate_limited",
            "message": format!("Rate limit excedido ({} req/min)", research_rate_per_min()),
        }));
    }
    research_record_usage(provided_key.as_deref(), &plan);

    // Fast path por defecto: sin llamadas LLM. mode="llm" o
    // BYEBUT_RESEARCH_MODE=llm es opt-in y queda limitado por el deadline
    // total del handler; fast mode normaliza con keyword_query heurístico.
    let llm_mode = body
        .mode
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false)
        || std::env::var("BYEBUT_RESEARCH_MODE")
            .map(|v| v.eq_ignore_ascii_case("llm"))
            .unwrap_or(false);

    if llm_mode {
        let job_id = uuid::Uuid::new_v4().to_string();
        let body_owned = body.into_inner();
        let initial = ResearchJobRecord {
            job_id: job_id.clone(),
            status: "pending".to_string(),
            query: body_owned.query.clone(),
            mode: "llm".to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
            completed_at: None,
            result: None,
            error: None,
        };
        persist_research_job(&initial);

        let job_id_bg = job_id.clone();
        let query_bg = body_owned.query.clone();
        let created_at_bg = initial.created_at.clone();
        tokio::spawn(async move {
            let outcome = tokio::time::timeout(
                RESEARCH_LLM_JOB_TIMEOUT,
                execute_research_query(&body_owned, &plan, true),
            )
            .await;
            let final_rec = match outcome {
                Ok(result) => ResearchJobRecord {
                    job_id: job_id_bg,
                    status: "completed".to_string(),
                    query: query_bg,
                    mode: "llm".to_string(),
                    created_at: created_at_bg,
                    completed_at: Some(chrono::Utc::now().to_rfc3339()),
                    result: Some(result),
                    error: None,
                },
                Err(_) => ResearchJobRecord {
                    job_id: job_id_bg,
                    status: "failed".to_string(),
                    query: query_bg,
                    mode: "llm".to_string(),
                    created_at: created_at_bg,
                    completed_at: Some(chrono::Utc::now().to_rfc3339()),
                    result: None,
                    error: Some(format!(
                        "llm_research_timeout after {}s",
                        RESEARCH_LLM_JOB_TIMEOUT.as_secs()
                    )),
                },
            };
            persist_research_job(&final_rec);
        });

        return HttpResponse::Accepted().json(serde_json::json!({
            "status": "accepted",
            "job_id": job_id,
            "mode": "llm",
            "poll_url": format!("/api/v1/predictions/research/jobs/{}", job_id),
        }));
    }

    let response = execute_research_query(&body, &plan, false).await;
    HttpResponse::Ok().json(response)
}

async fn execute_research_query(
    body: &ResearchQueryRequest,
    plan: &str,
    llm_mode: bool,
) -> serde_json::Value {
    let search_query = if llm_mode {
        crate::prediction_modules::interpretation::english_search_keywords(&body.query)
            .await
            .unwrap_or_else(|| body.query.clone())
    } else {
        body.query.clone()
    };

    let deep = body
        .depth
        .as_deref()
        .map(|d| d.eq_ignore_ascii_case("deep"))
        .unwrap_or(false);

    // sources: "a,b,c" | "all" | "auto" → filtro de providers.
    let source_filter: Option<Vec<String>> = body.sources.as_ref().map(|s| {
        s.split(',')
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty())
            .collect::<Vec<_>>()
    });

    let client = crate::prediction_modules::web_research::WebResearchClient::new();
    let detailed = client
        .research_detailed(&search_query, source_filter.as_deref(), deep)
        .await;
    let sources = detailed.sources;
    let source_providers = detailed.source_providers;
    let provider_matrix = detailed.provider_matrix;
    let corroboration = detailed.corroboration;
    let plan_ids = detailed.plan;
    let cache_hit = detailed.cache_hit;

    // Enriquecer cada fuente con provenance (provider/category/tier) sin
    // romper el shape DataSource que consumen los agentes.
    let health_by_provider: std::collections::HashMap<
        &str,
        &crate::prediction_modules::web_research::ProviderHealth,
    > = provider_matrix.iter().map(|h| (h.provider, h)).collect();
    let enriched_sources: Vec<serde_json::Value> = sources
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let mut v = serde_json::to_value(s).unwrap_or_else(|_| serde_json::json!({}));
            if let Some(pid) = source_providers.get(i) {
                if let Some(h) = health_by_provider.get(pid.as_str()) {
                    v["provider"] = serde_json::json!(pid);
                    v["category"] = serde_json::json!(h.category);
                    v["tier"] = serde_json::json!(h.tier);
                    v["latency_ms"] = serde_json::json!(h.latency_ms);
                }
            }
            v
        })
        .collect();

    let findings: Vec<String> = sources
        .iter()
        .flat_map(|s| s.data_points.iter().cloned())
        .collect();

    // Digest determinista pre-computado (sources se mueve al json! de abajo).
    let fast_digest = if body.interpret && !llm_mode {
        Some(fast_interpretation(&body.query, &sources))
    } else {
        None
    };

    let mut response = serde_json::json!({
        "status": "ok",
        "query": body.query,
        "sources_retrieved": sources.len(),
        "sources": enriched_sources,
        "findings": findings,
        "provider_matrix": provider_matrix,
        "corroboration": corroboration,
        "plan": plan_ids,
        "cache_hit": cache_hit,
        "depth": if deep { "deep" } else { "fast" },
        "plan_tier": plan,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });

    if body.interpret {
        if llm_mode {
            let interpretation =
                crate::prediction_modules::interpretation::interpret(&body.query, &sources).await;
            response["interpretation"] = serde_json::to_value(&interpretation)
                .unwrap_or_else(|_| serde_json::json!({"degraded": "serialization failed"}));

            if body.learn {
                match crate::prediction_modules::interpretation::record_learning_scoped(
                    &body.query,
                    &interpretation,
                    sources.len(),
                    body.repo.as_deref(),
                ) {
                    Ok(()) => response["learning_recorded"] = serde_json::json!(true),
                    Err(e) => {
                        tracing::warn!("[ResearchQuery] learning record failed: {}", e);
                        response["learning_recorded"] = serde_json::json!(false);
                    }
                }
            }
        } else if let Some(digest) = fast_digest {
            // Knowledge flywheel fast-path: el digest determinista también se
            // aprende — energía gratis que antes se descartaba. Confidence
            // baja (0.4): es síntesis estructural sin interpretación LLM.
            if body.learn {
                let mut entry = rust_shared_modules::learning::BatteryEntry::new(
                    "research_learnings.jsonl",
                    "research:fast_digest",
                    &body.query,
                    digest.clone(),
                );
                entry.confidence = 0.4;
                entry.source = "automated".to_string();
                entry.repo = body.repo.clone();
                entry.metadata = serde_json::json!({
                    "type": "research_fastpath",
                    "mode": "fast_deterministic",
                    "sources_retrieved": sources.len(),
                });
                match rust_shared_modules::learning::BatteryRecorder::new().record(&entry) {
                    Ok(outcome) if !outcome.deduplicated => {
                        response["learning_recorded"] = serde_json::json!(true);
                    }
                    Ok(_) => response["learning_recorded"] = serde_json::json!("deduplicated"),
                    Err(e) => {
                        tracing::warn!("[ResearchQuery] fast-path learning failed: {}", e);
                        response["learning_recorded"] = serde_json::json!(false);
                    }
                }
            }
            response["interpretation"] = digest;
            response["mode"] = serde_json::json!("fast_deterministic");
        }
    }

    response
}

/// Interpretación determinista (~ms): digest estructurado de la evidencia
/// web recolectada, sin generación LLM. Mismo principio que el fast path
/// del PlanningAgent y del panel RAG — velocidad por no-generación.
fn fast_interpretation(
    query: &str,
    sources: &[crate::prediction_modules::validation::DataSource],
) -> serde_json::Value {
    let mut synthesis = format!(
        "[fast-path determinista — sin interpretación LLM] Consulta: {}\n\n",
        query
    );
    if sources.is_empty() {
        synthesis.push_str("Sin evidencia web recuperada para esta consulta.\n");
    }
    for source in sources.iter().take(7) {
        synthesis.push_str(&format!("## {}\n", source.name));
        for dp in source.data_points.iter().take(5) {
            synthesis.push_str(&format!("- {}\n", dp.chars().take(200).collect::<String>()));
        }
        synthesis.push('\n');
    }
    synthesis.push_str(
        "NOTA: síntesis determinista de evidencia — no es interpretación LLM.          Usar mode=\"llm\" o BYEBUT_RESEARCH_MODE=llm para síntesis + autocrítica.",
    );
    serde_json::json!({
        "mode": "fast_deterministic",
        "model": "none",
        "synthesis": synthesis,
        "self_critique": "",
        "internal_context_used": false,
        "internal_examples_count": 0,
        "degraded": serde_json::Value::Null,
    })
}

// ─── Research API: catálogo, auth por keys y usage ──────────────────────────
//
// Capa de producto sobre el research service (mismo patrón que el factcheck
// B2B pero sin SQLite — los contadores son in-memory por worker; para billing
// real se puede persistir luego igual que factcheck_store).
//
// Env:
//   BYEBUT_RESEARCH_API_KEYS   — comma-sep `key` o `key:plan`.
//                                Planes: free=30 req/día, pro=500/día,
//                                enterprise=ilimitado. Sin env = abierto.
//   BYEBUT_RESEARCH_RATE_PER_MIN — req/min global por key/IP (default 30).

/// Parsea `BYEBUT_RESEARCH_API_KEYS` → mapa key → plan.
/// None si no hay keys configuradas (API abierta, dev).
fn research_key_plans() -> Option<std::collections::HashMap<String, String>> {
    let raw = std::env::var("BYEBUT_RESEARCH_API_KEYS").ok()?;
    let mut plans = std::collections::HashMap::new();
    for entry in raw.split(',') {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        let (key, plan) = match entry.rsplit_once(':') {
            Some((k, p)) if matches!(p, "free" | "pro" | "business" | "enterprise") => {
                (k.trim(), p.to_string())
            }
            _ => (entry, "pro".to_string()),
        };
        if !key.is_empty() {
            plans.insert(key.to_string(), plan);
        }
    }
    if plans.is_empty() {
        None
    } else {
        Some(plans)
    }
}

/// Extrae la API key del request: `Authorization: Bearer <k>` o `x-api-key`.
fn research_provided_key(req: &HttpRequest) -> Option<String> {
    if let Some(auth) = req
        .headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok())
    {
        if let Some(k) = auth.strip_prefix("Bearer ") {
            let k = k.trim();
            if !k.is_empty() {
                return Some(k.to_string());
            }
        }
    }
    req.headers()
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn research_rate_per_min() -> u64 {
    std::env::var("BYEBUT_RESEARCH_RATE_PER_MIN")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(30)
}

fn research_plan_daily_limit(plan: &str) -> Option<u64> {
    match plan {
        "free" => Some(30),
        "pro" | "business" => Some(500),
        "enterprise" => None,
        _ => Some(500), // "open"/desconocido → default pro
    }
}

// Contadores in-memory: (key_id, bucket) → count.
// bucket_min = epoch_minuto; bucket_day = "YYYY-MM-DD" UTC.
fn research_counters() -> &'static Mutex<std::collections::HashMap<(String, String), u64>> {
    static C: OnceLock<Mutex<std::collections::HashMap<(String, String), u64>>> = OnceLock::new();
    C.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

fn research_day_bucket() -> String {
    chrono::Utc::now().format("%Y-%m-%d").to_string()
}

fn research_min_bucket() -> String {
    (chrono::Utc::now().timestamp() / 60).to_string()
}

/// Rate limit por minuto por key (o IP anónimo "open"). Devuelve true si
/// excedió. Lazy cleanup: purga buckets de minutos viejos cada ~512 inserts.
fn research_rate_limited(key: Option<&str>) -> bool {
    let limit = research_rate_per_min();
    if limit == 0 {
        return false;
    }
    let id = key.unwrap_or("open").to_string();
    let bucket = format!("min:{}", research_min_bucket());
    let over = {
        let mut map = research_counters()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if map.len() > 4096 {
            let current_min = research_min_bucket();
            let keep_min = format!("min:{}", current_min);
            map.retain(|(_, b), _| b.starts_with("day:") || *b == keep_min);
        }
        let count = map.entry((id, bucket)).or_insert(0);
        *count += 1;
        *count > limit
    };
    over
}

/// Chequeo de límite diario por plan. Devuelve Some(mensaje) si excedió.
fn research_daily_limit_check(plan: &str) -> Option<String> {
    if plan == "open" || plan == "enterprise" {
        return None;
    }
    let Some(limit) = research_plan_daily_limit(plan) else {
        return None;
    };
    let id = format!("__plan__:{}", plan);
    let bucket = format!("day:{}", research_day_bucket());
    let mut map = research_counters()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let count = map.entry((id, bucket)).or_insert(0);
    // No incrementamos acá — el incremento real ocurre en record_usage.
    if *count >= limit {
        Some(format!(
            "Límite diario del plan '{}' excedido ({} req/día)",
            plan, limit
        ))
    } else {
        None
    }
}

/// Registra uso: día por key + día por plan. El contador por minuto ya lo
/// hizo `research_rate_limited` (no duplicar).
fn research_record_usage(key: Option<&str>, plan: &str) {
    let mut map = research_counters()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(k) = key {
        *map.entry((k.to_string(), format!("day:{}", research_day_bucket())))
            .or_insert(0) += 1;
    }
    if plan != "open" {
        *map.entry((
            format!("__plan__:{}", plan),
            format!("day:{}", research_day_bucket()),
        ))
        .or_insert(0) += 1;
    }
}

/// GET /api/v1/predictions/research/sources — catálogo público de
/// proveedores + métricas agregadas del servicio.
async fn research_sources_catalog() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "auth_required": research_key_plans().is_some(),
        "rate_limit_per_min": research_rate_per_min(),
        "plans": {
            "free": {"requests_per_day": 30},
            "pro": {"requests_per_day": 500},
            "enterprise": {"requests_per_day": "unlimited"},
        },
        "providers": crate::prediction_modules::web_research::provider_catalog(),
        "stats": crate::prediction_modules::web_research::research_stats(),
    }))
}

/// GET /api/v1/predictions/research/usage — consumo por key (solo visible
/// con API key válida o cuando no hay keys configuradas → open).
async fn research_usage(req: HttpRequest) -> impl Responder {
    let provided = research_provided_key(&req);
    let plans = research_key_plans();
    if let Some(map) = &plans {
        let valid = provided
            .as_deref()
            .map(|k| map.contains_key(k))
            .unwrap_or(false);
        if !valid {
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "status": "error",
                "error": "invalid_api_key"
            }));
        }
    }
    let day = format!("day:{}", research_day_bucket());
    let counters = research_counters()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let mut usage: Vec<serde_json::Value> = Vec::new();
    for ((id, bucket), count) in counters.iter() {
        if bucket == &day && !id.starts_with("__plan__:") {
            // Solo mostrar la key del requester si hay keys configuradas.
            if plans.is_some() && provided.as_deref() != Some(id.as_str()) {
                continue;
            }
            usage.push(serde_json::json!({
                "key_prefix": id.chars().take(10).collect::<String>(),
                "requests_today": count,
            }));
        }
    }
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "day_utc": research_day_bucket(),
        "usage": usage,
    }))
}

// ─── Knowledge battery: stats + ingesta genérica ─────────────────────────────

/// Query param `repo` compartido por los endpoints de battery: namespacing
/// multi-repo del dataset canónico. `"local"` = repo_tag() del deployment;
/// ausente = todos los repos (comportamiento histórico).
#[derive(Debug, Deserialize)]
pub struct RepoQuery {
    pub repo: Option<String>,
}

/// Resuelve el filtro `?repo=`: None → todos; "local" → repo_tag();
/// otro string → sanitizado (inválido → error 400).
fn resolve_repo_filter(raw: Option<&str>) -> Result<Option<String>, String> {
    match raw.map(str::trim).filter(|s| !s.is_empty()) {
        None => Ok(None),
        Some("local") => Ok(Some(rust_shared_modules::learning::repo_tag())),
        Some(r) => rust_shared_modules::learning::sanitize_repo(r)
            .map(Some)
            .ok_or_else(|| format!("repo inválido: '{}'", r)),
    }
}

fn repo_filter_or_400(raw: Option<&str>) -> Result<Option<String>, actix_web::Error> {
    resolve_repo_filter(raw).map_err(actix_web::error::ErrorBadRequest)
}

fn battery_worker_failed(operation: &'static str, error: tokio::task::JoinError) -> HttpResponse {
    tracing::error!(
        operation,
        error = %error,
        "battery blocking worker failed"
    );
    HttpResponse::InternalServerError().json(serde_json::json!({
        "status": "error",
        "error": format!("battery {operation} worker failed"),
    }))
}

/// GET /api/v1/battery/stats — el medidor de la batería: registros totales,
/// formato SFT, por dominio/productor/archivo/repo, growth últimas 24h.
/// `?repo=` filtra los records contados a un solo repo.
async fn battery_stats(query: web::Query<RepoQuery>) -> impl Responder {
    match repo_filter_or_400(query.repo.as_deref()) {
        Ok(repo) => {
            let root = rust_shared_modules::learning::canonical_root();
            match tokio::task::spawn_blocking(move || {
                rust_shared_modules::learning::BatteryStats::collect_filtered(root, repo.as_deref())
            })
            .await
            {
                Ok(stats) => HttpResponse::Ok().json(stats),
                Err(error) => battery_worker_failed("stats", error),
            }
        }
        Err(e) => e.error_response(),
    }
}

/// GET /api/v1/battery/quality — quality gate: cruza records de la batería
/// contra ground truth verificado (feedback real). Reporta por dominio cuántos
/// records tienen respaldo de outcome, confidence promedio, sources y cuántos
/// son elegibles para fine-tune (confidence >= 0.7). Solo lectura.
/// `?repo=` limita el reporte a un repo.
async fn battery_quality(query: web::Query<RepoQuery>) -> impl Responder {
    match repo_filter_or_400(query.repo.as_deref()) {
        Ok(repo) => {
            match tokio::task::spawn_blocking(move || {
                rust_shared_modules::learning::quality_report_repo_default(repo.as_deref())
            })
            .await
            {
                Ok(report) => HttpResponse::Ok().json(report),
                Err(error) => battery_worker_failed("quality", error),
            }
        }
        Err(e) => e.error_response(),
    }
}

#[derive(Debug, Deserialize)]
pub struct BatteryExportQuery {
    /// Confidence mínima (default 0.7 = `FINE_TUNE_CONFIDENCE_THRESHOLD`).
    pub min_confidence: Option<f64>,
    /// Repo a exportar (namespacing). "local" = repo del deployment;
    /// ausente = todos los repos.
    pub repo: Option<String>,
}

/// GET /api/v1/battery/export?min_confidence=0.7&repo=byebut-remix — exporta
/// el subset fine-tune-ready como NDJSON (una línea JSON por record canónico).
/// Insumo directo para `scripts/build_training_dataset.sh` / fine-tune.
/// STREAMING: el scan corre en spawn_blocking y las líneas salen por
/// socket a medida que se generan — memoria plana (~canal de 8 chunks)
/// en vez de Vec<Value> + String de ~145MB (antes: 48s y pico enorme).
/// El header x-record-count se eliminó: con streaming el total no se
/// conoce hasta terminar el body.
async fn battery_export(query: web::Query<BatteryExportQuery>) -> impl Responder {
    let repo = match repo_filter_or_400(query.repo.as_deref()) {
        Ok(r) => r,
        Err(e) => return e.error_response(),
    };
    let min_conf = query
        .min_confidence
        .unwrap_or(rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD);
    let root = rust_shared_modules::learning::canonical_root();
    // Canal de Bytes pelados: actix_web::Error NO es Send (Box<dyn
    // ResponseError>) y no puede cruzar al spawn_blocking — el producer
    // solo manda Ok chunks; el Err lo fabrica el stream en el worker.
    let (tx, rx) = tokio::sync::mpsc::channel::<actix_web::web::Bytes>(8);
    let _producer = tokio::task::spawn_blocking(move || {
        // Batch ~64KB por chunk: mandar 1 línea (~500B) por chunk
        // saturaba el path del socket (chunked-encoding por línea →
        // ~300K writes chicos, throughput ~680KB/s). Con batches el
        // export baja a velocidad de disco/red real.
        let mut buf = String::with_capacity(1 << 16);
        rust_shared_modules::learning::for_each_finetune_record(
            &root,
            min_conf,
            repo.as_deref(),
            |v| match serde_json::to_string(&v) {
                Ok(line) => {
                    buf.push_str(&line);
                    buf.push('\n');
                    if buf.len() >= (1 << 16)
                        && tx
                            .blocking_send(actix_web::web::Bytes::from(std::mem::take(&mut buf)))
                            .is_err()
                    {
                        return false;
                    }
                    true
                }
                Err(_) => true,
            },
        );
        if !buf.is_empty() {
            let _ = tx.blocking_send(actix_web::web::Bytes::from(buf));
        }
    });
    let stream = futures_util::stream::unfold(rx, |mut rx| async move {
        rx.recv()
            .await
            .map(|bytes| (Ok::<_, actix_web::Error>(bytes), rx))
    });
    HttpResponse::Ok()
        .content_type("application/x-ndjson")
        .streaming(stream)
}

#[derive(Debug, Deserialize)]
pub struct BatteryProgressQuery {
    /// Target de records elegibles para considerar masa crítica (default 2000).
    pub target: Option<usize>,
    /// Repo a medir (namespacing). "local" = repo del deployment;
    /// ausente = todos los repos.
    pub repo: Option<String>,
}

/// GET /api/v1/battery/finetune-progress?target=2000&repo=byebut-remix —
/// progreso hacia masa crítica de fine-tune: {eligible, target, pct}.
/// pct >= 1.0 = listo.
async fn battery_finetune_progress(query: web::Query<BatteryProgressQuery>) -> impl Responder {
    let repo = match repo_filter_or_400(query.repo.as_deref()) {
        Ok(r) => r,
        Err(e) => return e.error_response(),
    };
    let target = query.target.unwrap_or(2000);
    let root = rust_shared_modules::learning::canonical_root();
    let worker_repo = repo.clone();
    let (eligible, real_incl_feedback, selfplay_excluded, target, pct) =
        match tokio::task::spawn_blocking(move || {
            rust_shared_modules::learning::finetune_progress_split_repo(
                &root,
                target,
                worker_repo.as_deref(),
            )
        })
        .await
        {
            Ok(progress) => progress,
            Err(error) => return battery_worker_failed("finetune progress", error),
        };
    HttpResponse::Ok().json(serde_json::json!({
        "eligible": eligible,
        "eligible_including_feedback": real_incl_feedback,
        "selfplay_excluded": selfplay_excluded,
        "target": target,
        "pct": pct,
        "repo": repo,
        "threshold": rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD,
        "note": "eligible excluye selfplay:* y prediction:feedback:* para reflejar masa crítica real SFT",
    }))
}

#[derive(Debug, Deserialize)]
pub struct BatterySftExportQuery {
    /// Formato de salida: "chatml" (default) | "alpaca".
    pub format: Option<String>,
    /// Confidence mínima (default 0.7 = FINE_TUNE_CONFIDENCE_THRESHOLD).
    pub min_confidence: Option<f64>,
    /// Repo a exportar (namespacing). "local" = repo del deployment;
    /// ausente = todos los repos.
    pub repo: Option<String>,
    /// Si es true, excluye dominios selfplay (métricas de performance,
    /// no conocimiento SFT). Recomendado para el dataset de fine-tune.
    pub exclude_selfplay: Option<bool>,
    /// Máximo de líneas NDJSON a emitir (default: todas). Permite probes
    /// baratos — el health check `export_sft_valid` del self-play loop
    /// antes bajaba el export COMPLETO (50-105MB) para validar la primera
    /// línea, saturando CPU/RAM del sidecar cada pocos minutos.
    pub limit: Option<usize>,
}

/// GET /api/v1/battery/export/sft?format=chatml|min_confidence=0.7&repo=local&exclude_selfplay=1 —
/// exporta el subset fine-tune-ready YA filtrado por legitimacy_check y
/// convertido a formato de trainer (chatml = messages system/user/assistant;
/// alpaca = instruction/input/output). NDJSON, una línea por record. Insumo
/// directo para fine-tuning.
async fn battery_sft_export(query: web::Query<BatterySftExportQuery>) -> impl Responder {
    let repo = match repo_filter_or_400(query.repo.as_deref()) {
        Ok(r) => r,
        Err(e) => return e.error_response(),
    };
    let min_conf = query
        .min_confidence
        .unwrap_or(rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD);
    let format = query.format.as_deref().unwrap_or("chatml").to_string();
    let format_hdr = format.clone();
    let exclude_selfplay = query.exclude_selfplay.unwrap_or(false);
    let limit = query.limit;
    let root = rust_shared_modules::learning::canonical_root();
    let (tx, rx) = tokio::sync::mpsc::channel::<actix_web::web::Bytes>(8);
    let _producer = tokio::task::spawn_blocking(move || {
        // Batch ~64KB por chunk (ver battery_export — misma razón).
        let mut buf = String::with_capacity(1 << 16);
        let mut sent = 0usize;
        rust_shared_modules::learning::for_each_sft_record(
            &root,
            &format,
            min_conf,
            repo.as_deref(),
            exclude_selfplay,
            |v| {
                if limit.is_some_and(|l| sent >= l) {
                    return false;
                }
                match serde_json::to_string(&v) {
                    Ok(line) => {
                        sent += 1;
                        buf.push_str(&line);
                        buf.push('\n');
                        if buf.len() >= (1 << 16)
                            && tx
                                .blocking_send(actix_web::web::Bytes::from(std::mem::take(&mut buf)))
                                .is_err()
                        {
                            return false;
                        }
                        true
                    }
                    Err(_) => true,
                }
            },
        );
        if !buf.is_empty() {
            let _ = tx.blocking_send(actix_web::web::Bytes::from(buf));
        }
    });
    let stream = futures_util::stream::unfold(rx, |mut rx| async move {
        rx.recv()
            .await
            .map(|bytes| (Ok::<_, actix_web::Error>(bytes), rx))
    });
    HttpResponse::Ok()
        .content_type("application/x-ndjson")
        .insert_header(("x-format", format_hdr))
        .streaming(stream)
}

/// GET /api/v1/battery/legitimacy?repo=local — reporte de legitimidad SFT
/// sobre TODO el árbol canónico: cuántos records pasan las reglas duras,
/// desglose por clase de origen (verified/synthetic/self_reported) y razones
/// de rechazo. Solo lectura. `?repo=` limita a un repo.
async fn battery_legitimacy(query: web::Query<RepoQuery>) -> impl Responder {
    match repo_filter_or_400(query.repo.as_deref()) {
        Ok(repo) => {
            match tokio::task::spawn_blocking(move || {
                rust_shared_modules::learning::legitimacy_report_repo_default(repo.as_deref())
            })
            .await
            {
                Ok(report) => HttpResponse::Ok().json(report),
                Err(error) => battery_worker_failed("legitimacy", error),
            }
        }
        Err(e) => e.error_response(),
    }
}

/// GET /api/v1/battery/adaptive-memory — status del Adaptive Memory
/// ("Peso Cero"): modo shadow/live/off, tamaño del índice semántico,
/// hits/misses/shadow_hits y errores del último rebuild. Solo lectura.
async fn battery_adaptive_memory_status() -> impl Responder {
    HttpResponse::Ok().json(rust_shared_modules::llm::adaptive_memory::status_json())
}

/// POST /api/v1/battery/adaptive-memory/build — warmup manual del índice
/// Adaptive Memory. Sin este endpoint el índice solo se construye lazy en
/// el primer consult del path Ollama (rag chat); en procesos que nunca
/// consultan queda en records_total:0 para siempre. El build corre en
/// background — poll GET /api/v1/battery/adaptive-memory para ver progreso.
async fn battery_adaptive_memory_build() -> impl Responder {
    rust_shared_modules::llm::adaptive_memory::warmup().await;
    HttpResponse::Ok().json(serde_json::json!({
        "ok": true,
        "hint": "build en background — GET /api/v1/battery/adaptive-memory para building/records_total"
    }))
}

/// GET /api/v1/battery/sense?hours=24 — los sentidos de la batería (Fase A):
/// consumo/cuota de providers LLM remotos desde llm_sidecar.db, hit-rate
/// del cache semántico, task_types, cobertura de dominios y findings
/// deterministas. Cálculo live (SQLite local, ms) — no depende del loop.
#[derive(Debug, Deserialize)]
pub struct SenseQuery {
    pub hours: Option<u64>,
    #[serde(default)]
    pub fresh: Option<bool>,
}

async fn battery_sense(query: web::Query<SenseQuery>) -> impl Responder {
    let hours = query.hours.unwrap_or(24).clamp(1, 24 * 30);
    let fresh = query.fresh.unwrap_or(false);
    HttpResponse::Ok().json(crate::prediction_modules::battery_sense::sense_once_cached(
        hours, fresh,
    ))
}

/// POST /api/v1/battery/act — dispara un ciclo de acción manual (Fase B):
/// sense live + act sobre dominios hambrientos (research web → battery) +
/// recomendaciones de routing. Body opcional: {"max_domains": N}.
#[derive(Debug, Deserialize)]
pub struct BatteryActRequest {
    pub max_domains: Option<usize>,
}

async fn battery_act(body: Option<web::Json<BatteryActRequest>>) -> impl Responder {
    let max_domains = body
        .and_then(|b| b.into_inner().max_domains)
        .unwrap_or(2)
        .min(5);
    let report = crate::prediction_modules::battery_sense::sense_once(24);
    let act = crate::prediction_modules::battery_sense::act_once(&report, max_domains).await;
    HttpResponse::Ok().json(serde_json::json!({
        "sense_findings": report.findings.len(),
        "act": act,
    }))
}

#[derive(Debug, Deserialize)]
pub struct BatteryRecordRequest {
    /// Query/pregunta en lenguaje natural.
    pub query: String,
    /// Output esperado: string u objeto JSON.
    pub output: serde_json::Value,
    /// Dominio SFT (default "battery:inbox").
    #[serde(default)]
    pub domain: Option<String>,
    /// Confianza [0,1] (default 0.5).
    #[serde(default)]
    pub confidence: Option<f64>,
    /// Productor (default "agent:http").
    #[serde(default)]
    pub source: Option<String>,
    /// Archivo destino en self_generated/ (default "battery_inbox.jsonl").
    #[serde(default)]
    pub file: Option<String>,
    /// Clave de dedup alternativa (p.ej. prediction_id, task_id).
    #[serde(default)]
    pub dedup_key: Option<String>,
    /// Repo/workspace del aprendizaje (namespacing multi-repo). Default:
    /// `repo_tag()` del deployment. También se acepta `metadata.repo`.
    #[serde(default)]
    pub repo: Option<String>,
    #[serde(default)]
    pub metadata: Option<serde_json::Value>,
}

/// POST /api/v1/battery/record — ingesta genérica al knowledge flywheel.
/// Cualquier sidecar/agente puede enchufar trabajo exitoso vía HTTP sin
/// depender del crate compartido. Rechaza outputs [SIMULATED].
async fn battery_record(body: web::Json<BatteryRecordRequest>) -> impl Responder {
    let mut entry = rust_shared_modules::learning::BatteryEntry::new(
        body.file.as_deref().unwrap_or("battery_inbox.jsonl"),
        body.domain.as_deref().unwrap_or("battery:inbox"),
        &body.query,
        body.output.clone(),
    );
    entry.confidence = body.confidence.unwrap_or(0.5);
    entry.source = body
        .source
        .clone()
        .unwrap_or_else(|| "agent:http".to_string());
    entry.dedup_key = body.dedup_key.clone();
    // Repo: campo top-level `repo` o `metadata.repo` (namespacing).
    entry.repo = body.repo.clone().or_else(|| {
        body.metadata
            .as_ref()
            .and_then(|m| m.get("repo"))
            .and_then(|r| r.as_str())
            .map(String::from)
    });
    if let Some(meta) = &body.metadata {
        entry.metadata = meta.clone();
    }
    // Provenance fallback (alloy 4e): productores que no declaran linaje
    // reciben uno mínimo sintetizado por el endpoint — el reader
    // canónico (canonical_rag) siempre encuentra metadata.provenance.
    // Productores que sí declaran (battery_hook, curriculum, distill)
    // lo preservan intacto.
    if let Some(obj) = entry.metadata.as_object_mut() {
        if !obj.contains_key("provenance") {
            obj.insert(
                "provenance".to_string(),
                serde_json::json!({
                    "origin": entry.source,
                    "hops": [{
                        "step": "battery_record",
                        "at": chrono::Utc::now().to_rfc3339(),
                    }],
                }),
            );
        }
    }

    match tokio::task::spawn_blocking(move || {
        rust_shared_modules::learning::BatteryRecorder::new().record(&entry)
    })
    .await
    {
        Ok(Ok(outcome)) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "task_id": outcome.task_id,
            "file": outcome.file,
            "deduplicated": outcome.deduplicated,
            "file_records": outcome.file_records,
        })),
        Ok(Err(e)) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
        Err(error) => battery_worker_failed("record", error),
    }
}

#[derive(Debug, Deserialize)]
pub struct BatteryBalanceRequest {
    /// Limita el balanceo a estos dominios de la watchlist.
    #[serde(default)]
    pub domains: Option<Vec<String>>,
}

/// POST /api/v1/battery/balance — dispara un ciclo del battery regulator
/// on-demand (mismo motor que el scheduler periódico de main.rs).
/// Body opcional: {"domains": ["vertical:esg", ...]} para forzar dominios.
async fn battery_balance(body: Option<web::Json<BatteryBalanceRequest>>) -> impl Responder {
    let cfg = crate::prediction_modules::battery_regulator::RegulatorConfig::from_env();
    let domains = body.and_then(|b| b.domains.clone());
    let report = crate::prediction_modules::battery_regulator::balance_once(&cfg, domains).await;
    HttpResponse::Ok().json(report)
}

// ─── Alloy 5d: snapshot + delta sync del dataset canónico ────────────────────
//
// En una sola máquina todos los procesos comparten FS y ya convergen; el gap
// real es multi-deployment (cada repo tiene su copia de
// `.agents/training/canonical/` y divergen). Estos endpoints exponen el
// canonical root como store append-only para que el deployment remoto pullee
// los `*.jsonl` nuevos por byte-offset — sin CRDTs ni vector clocks (MVP).

/// Valida `file` como path relativo `.jsonl` dentro del canonical root.
/// Rechaza vacíos, absolutos, `..`/root/prefix y extensiones no-jsonl.
/// Devuelve el PathBuf relativo seguro para `root.join(...)`.
fn validate_canonical_rel(file: &str) -> Result<std::path::PathBuf, &'static str> {
    let trimmed = file.trim();
    if trimmed.is_empty() {
        return Err("file es requerido");
    }
    let rel = std::path::Path::new(trimmed);
    use std::path::Component;
    if rel.is_absolute()
        || rel.components().any(|c| {
            matches!(
                c,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err("file debe ser un path relativo dentro del canonical root");
    }
    if rel.extension().and_then(|e| e.to_str()) != Some("jsonl") {
        return Err("solo se sincronizan archivos .jsonl");
    }
    Ok(rel.to_path_buf())
}

/// Resuelve `file` a un path absoluto existente bajo `canonical_root()`.
/// Doble check: componentes ya validados + canonicalize contra escapes por
/// symlink. Errores: BadRequest (inválido/fuera del root), NotFound (inexistente).
fn resolve_canonical_file(file: &str) -> Result<std::path::PathBuf, Result<&'static str, ()>> {
    let rel = validate_canonical_rel(file).map_err(Ok)?;
    let root = rust_shared_modules::learning::canonical_root();
    let joined = root.join(&rel);
    // canonicalize exige existencia → distingue 404 de 400.
    let canon = joined.canonicalize().map_err(|_| Err(()))?;
    let canon_root = root.canonicalize().unwrap_or_else(|_| root.clone());
    if !canon.starts_with(&canon_root) || !canon.is_file() {
        return Err(Ok("file fuera del canonical root"));
    }
    Ok(canon)
}

/// Manifest de un `*.jsonl` del canonical root (sin contenido — los archivos
/// son grandes; el consumidor decide qué pullear).
fn canonical_manifest() -> serde_json::Value {
    let root = rust_shared_modules::learning::canonical_root();
    let mut files = Vec::new();
    for entry in walkdir::WalkDir::new(&root)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let p = entry.path();
        if !p.is_file() || p.extension().and_then(|e| e.to_str()) != Some("jsonl") {
            continue;
        }
        let rel = p
            .strip_prefix(&root)
            .unwrap_or(p)
            .to_string_lossy()
            .replace('\\', "/");
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let mtime = meta
            .modified()
            .ok()
            .map(|t| chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339())
            .unwrap_or_default();
        files.push(serde_json::json!({
            "file": rel,
            "bytes": meta.len(),
            "mtime": mtime,
        }));
    }
    files.sort_by(|a, b| a["file"].as_str().cmp(&b["file"].as_str()));
    serde_json::json!({
        "repo": rust_shared_modules::learning::repo_tag(),
        "files": files,
    })
}

/// GET /api/v1/state/canonical/snapshot — manifest de todos los `*.jsonl`
/// del canonical root: `{file, bytes, mtime}` ordenados por path relativo.
/// El consumidor compara `bytes`/`mtime` contra su copia local y pide delta.
async fn canonical_snapshot() -> impl Responder {
    match tokio::task::spawn_blocking(canonical_manifest).await {
        Ok(manifest) => HttpResponse::Ok().json(manifest),
        Err(e) => HttpResponse::InternalServerError()
            .json(serde_json::json!({"status": "error", "error": e.to_string()})),
    }
}

#[derive(Debug, Deserialize)]
pub struct CanonicalDeltaQuery {
    /// Path relativo `.jsonl` (p.ej. "self_generated/research_learnings.jsonl").
    pub file: String,
    /// Byte offset desde el que leer (default 0 = archivo entero).
    pub since: Option<u64>,
}

/// Lee `path` desde `since` y devuelve solo líneas JSONL completas.
/// Append-only ⇒ delta = bytes nuevos. La última línea se devuelve solo si
/// termina en `\n`; si está parcial, `to_offset` queda antes de ella y el
/// consumidor re-pide cuando el writer la cierre. Devuelve
/// `(to_offset, lines, size)`; error si `since > size`.
fn read_canonical_delta(
    path: &std::path::Path,
    since: u64,
) -> Result<(u64, Vec<serde_json::Value>, u64), std::io::Error> {
    use std::io::{Read, Seek, SeekFrom};
    let mut f = std::fs::File::open(path)?;
    let size = f.metadata()?.len();
    if since > size {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidInput,
            format!("since ({}) > size ({})", since, size),
        ));
    }
    f.seek(SeekFrom::Start(since))?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf)?;

    // Cortar en el último '\n': todo lo posterior es una línea parcial.
    let complete = match buf.iter().rposition(|&b| b == b'\n') {
        Some(i) => i + 1,
        None => 0,
    };
    let to_offset = since + complete as u64;

    let mut lines = Vec::new();
    for chunk in buf[..complete].split(|&b| b == b'\n') {
        if chunk.is_empty() {
            continue;
        }
        let raw = String::from_utf8_lossy(chunk);
        let raw = raw.trim_end_matches('\r');
        if raw.trim().is_empty() {
            continue;
        }
        // JSON parseado si es válido; string crudo como fallback defensivo.
        let v = serde_json::from_str::<serde_json::Value>(raw)
            .unwrap_or_else(|_| serde_json::Value::String(raw.to_string()));
        lines.push(v);
    }
    Ok((to_offset, lines, size))
}

/// GET /api/v1/state/canonical/delta?file=<rel>&since=<byte_offset> — bytes
/// nuevos del archivo desde `since`. Respuesta:
/// `{file, from_offset, to_offset, lines, eof: true, size}`.
/// 400 file inválido / since>size; 404 file inexistente.
async fn canonical_delta(query: web::Query<CanonicalDeltaQuery>) -> impl Responder {
    let since = query.since.unwrap_or(0);
    let path = match resolve_canonical_file(&query.file) {
        Ok(p) => p,
        Err(Err(())) => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "status": "error",
                "error": "file no existe en el canonical root",
            }));
        }
        Err(Ok(msg)) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "status": "error",
                "error": msg,
            }));
        }
    };
    let file_label = query.file.trim().replace('\\', "/");
    match tokio::task::spawn_blocking(move || read_canonical_delta(&path, since)).await {
        Ok(Ok((to_offset, lines, size))) => HttpResponse::Ok().json(serde_json::json!({
            "file": file_label,
            "from_offset": since,
            "to_offset": to_offset,
            "lines": lines,
            "eof": true,
            "size": size,
        })),
        Ok(Err(e)) if e.kind() == std::io::ErrorKind::InvalidInput => HttpResponse::BadRequest()
            .json(serde_json::json!({
                "status": "error",
                "error": e.to_string(),
            })),
        Ok(Err(e)) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Agro yield ensemble — POST /api/v1/predictions/agro/yield
//
// Ensemble de sub-modelos agronómicos deterministas sobre las features que
// Express ya computa (server/services/agroYield.ts → buildFeatures). Cold-start
// honesto: sin histórico de rindes reales el ensemble pesa solo los modelos
// mecanicistas; cuando `history` trae ≥2 campañas se activa el sub-modelo de
// tendencia. Cada miembro reporta su peso (completitud de features) y el fuse
// es promedio ponderado — mismo contrato que /ensemble/predict pero con
// miembros agronómicos en vez de backends ML.
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct AgroYieldHistoryPoint {
    pub yield_kg_ha: f64,
}

#[derive(Debug, Deserialize)]
pub struct AgroYieldRequest {
    pub crop: String,
    #[serde(default)]
    pub hectares: Option<f64>,
    #[serde(default)]
    pub features: std::collections::HashMap<String, f64>,
    #[serde(default)]
    pub missing: Vec<String>,
    #[serde(default)]
    pub history: Vec<AgroYieldHistoryPoint>,
}

fn agro_base_yield(crop: &str) -> f64 {
    match crop.to_lowercase().as_str() {
        "soja" => 2800.0,
        "trigo" => 3500.0,
        "maiz" => 6000.0,
        "cebada" => 3000.0,
        "girasol" => 1500.0,
        "arroz" => 8000.0,
        "sorgo" => 2500.0,
        _ => 3000.0,
    }
}

fn agro_feat(f: &std::collections::HashMap<String, f64>, k: &str) -> Option<f64> {
    f.get(k).copied().filter(|v| v.is_finite())
}

/// Clamps compartidos con el fallback TS (agroYield.ts::fallbackYield).
fn agro_pad_factor(pad_mean: Option<f64>) -> (f64, bool) {
    match pad_mean {
        Some(p) if p > 0.0 => ((p / 50.0).clamp(0.5, 1.2), true),
        _ => (1.0, false),
    }
}

fn agro_precip_factor(anomaly: Option<f64>) -> (f64, bool) {
    match anomaly {
        Some(a) => (1.0 + (a / 200.0).clamp(-0.2, 0.2), true),
        None => (1.0, false),
    }
}

fn agro_temp_factor(tmax: Option<f64>) -> (f64, bool) {
    match tmax {
        Some(t) => ((if t > 32.0 { 0.85 } else { 1.0 }), true),
        None => (1.0, false),
    }
}

struct AgroMember {
    method: &'static str,
    yield_kg_ha: f64,
    weight: f64,
    note: String,
}

/// POST /api/v1/predictions/agro/yield — ensemble de rindes estimados.
///
/// Miembros:
/// - `baseline_agronomic`: base(cultivo) × pad × precip × temp (paridad TS).
/// - `water_stress`: castiga déficit hídrico — pad^1.5 × ANR × IBH.
/// - `climate_macro`: precip × temp × momentum PIB agro WB.
/// - `yield_trend`: solo con ≥2 puntos de histórico (último × Δ medio ±15%).
async fn agro_yield_predict(body: web::Json<AgroYieldRequest>) -> impl Responder {
    let b = body.into_inner();
    let base = agro_base_yield(&b.crop);
    let f = &b.features;

    let (pad_f, pad_ok) = agro_pad_factor(agro_feat(f, "pad_mean_30d"));
    let (precip_f, precip_ok) = agro_precip_factor(agro_feat(f, "precip_anomaly"));
    let (temp_f, temp_ok) = agro_temp_factor(agro_feat(f, "temp_max_7d_mean"));

    let mut members: Vec<AgroMember> = Vec::new();

    // 1) Baseline — paridad con fallbackYield del lado Express.
    {
        let mut w = 0.4;
        if pad_ok { w += 0.2; }
        if precip_ok { w += 0.2; }
        if temp_ok { w += 0.2; }
        members.push(AgroMember {
            method: "baseline_agronomic",
            yield_kg_ha: (base * pad_f * precip_f * temp_f).round(),
            weight: w,
            note: "base(cultivo) × pad × precip_anomaly × temp_7d".to_string(),
        });
    }

    // 2) Water stress — modelo de estrés hídrico (suelo + balance ANR/IBH).
    {
        let anr = agro_feat(f, "anr_latest");
        let ibh = agro_feat(f, "ibh_latest");
        // ANR (agua útil relativa): >60 óptimo, <40 déficit. IBH: >30 sin estrés.
        let anr_f = anr.map(|v| if v > 60.0 { 1.05 } else if v > 40.0 { 1.0 } else { 0.9 }).unwrap_or(1.0);
        let ibh_f = ibh.map(|v| if v > 30.0 { 1.0 } else { 0.95 }).unwrap_or(1.0);
        let mut w = 0.3;
        if pad_ok { w += 0.25; }
        if anr.is_some() { w += 0.2; }
        if ibh.is_some() { w += 0.15; }
        let stress_pad = if pad_ok { pad_f.powf(1.5) } else { 1.0 };
        members.push(AgroMember {
            method: "water_stress",
            yield_kg_ha: (base * stress_pad * anr_f * ibh_f).round(),
            weight: w,
            note: "base × pad^1.5 × anr_factor × ibh_factor".to_string(),
        });
    }

    // 3) Climate macro — clima + momentum del PIB agro (World Bank).
    {
        let wb = agro_feat(f, "wb_agro_gdp_yoy").unwrap_or(0.0);
        let wb_f = 1.0 + (wb * 0.02).clamp(-0.1, 0.1);
        let mut w = 0.3;
        if precip_ok { w += 0.25; }
        if temp_ok { w += 0.2; }
        if agro_feat(f, "wb_agro_gdp_yoy").is_some() { w += 0.15; }
        members.push(AgroMember {
            method: "climate_macro",
            yield_kg_ha: (base * precip_f * temp_f * wb_f).round(),
            weight: w,
            note: "base × precip_anomaly × temp_7d × wb_gdp_momentum".to_string(),
        });
    }

    // 4) Yield trend — solo con histórico real de la org (≥2 campañas).
    if b.history.len() >= 2 {
        let ys: Vec<f64> = b
            .history
            .iter()
            .map(|h| h.yield_kg_ha)
            .filter(|v| v.is_finite() && *v > 0.0)
            .collect();
        if ys.len() >= 2 {
            let last = *ys.last().unwrap();
            let deltas: Vec<f64> = ys.windows(2).map(|w| w[1] / w[0] - 1.0).collect();
            let avg_delta = deltas.iter().sum::<f64>() / deltas.len() as f64;
            let trend = last * (1.0 + avg_delta.clamp(-0.15, 0.15));
            members.push(AgroMember {
                method: "yield_trend",
                yield_kg_ha: trend.round(),
                weight: 0.6,
                note: format!(
                    "último rinde {:.0} kg/ha × delta medio {:.1}% ({} campañas)",
                    last,
                    avg_delta * 100.0,
                    ys.len()
                ),
            });
        }
    }

    // Fuse ponderado + dispersión para confidence.
    let total_w: f64 = members.iter().map(|m| m.weight).sum();
    let fused = if total_w > 0.0 {
        members.iter().map(|m| m.yield_kg_ha * m.weight).sum::<f64>() / total_w
    } else {
        base
    };
    let mean = fused;
    let variance = if members.len() > 1 {
        members
            .iter()
            .map(|m| (m.yield_kg_ha - mean).powi(2))
            .sum::<f64>()
            / members.len() as f64
    } else {
        0.0
    };
    let cv = if mean > 0.0 { variance.sqrt() / mean } else { 1.0 };

    let missing_count = b.missing.len() as f64;
    let data_bonus = ((9.0 - missing_count) / 9.0).clamp(0.0, 1.0);
    let agreement = (1.0 - cv * 4.0).clamp(0.0, 1.0);
    let confidence = (0.45 + 0.35 * data_bonus + 0.2 * agreement).clamp(0.2, 0.95);

    let hectares = b.hectares.unwrap_or(0.0);
    let members_json: Vec<serde_json::Value> = members
        .iter()
        .map(|m| {
            serde_json::json!({
                "method": m.method,
                "yield_kg_ha": m.yield_kg_ha,
                "weight": (m.weight * 1000.0).round() / 1000.0,
                "note": m.note,
            })
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "model": "ensemble",
        "engine": "rust-prediction-sidecar",
        "crop": b.crop,
        "yield_kg_ha": fused.round() as i64,
        "yield_tons_total": ((fused * hectares) / 1000.0 * 100.0).round() / 100.0,
        "confidence": (confidence * 1000.0).round() / 1000.0,
        "members": members_json,
        "member_count": members.len(),
        "coefficient_of_variation": (cv * 1000.0).round() / 1000.0,
        "missing": b.missing,
        "features_used": b.features,
        "history_points": b.history.len(),
    }))
}

#[cfg(test)]
mod canonical_sync_tests {
    use super::*;
    use std::io::Write;

    fn tmp_jsonl(name: &str, content: &[u8]) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "byebut-canonical-test-{}-{}",
            name,
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join(format!("{}.jsonl", name));
        let mut f = std::fs::File::create(&p).unwrap();
        f.write_all(content).unwrap();
        p
    }

    #[test]
    fn validate_rejects_traversal_and_bad_ext() {
        assert!(validate_canonical_rel("self_generated/a.jsonl").is_ok());
        assert!(validate_canonical_rel("a.jsonl").is_ok());
        for bad in [
            "",
            "   ",
            "../escape.jsonl",
            "self_generated/../../etc.jsonl",
            "/abs/path.jsonl",
            "C:\\win\\abs.jsonl",
            "sub/dir/file.txt",
            "noext",
        ] {
            assert!(
                validate_canonical_rel(bad).is_err(),
                "debió rechazar: {:?}",
                bad
            );
        }
    }

    #[test]
    fn delta_from_zero_returns_all_complete_lines() {
        let p = tmp_jsonl("all", b"{\"a\":1}\n{\"b\":2}\n");
        let (to, lines, size) = read_canonical_delta(&p, 0).unwrap();
        assert_eq!(to, size as u64);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0]["a"], 1);
        assert_eq!(lines[1]["b"], 2);
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn delta_partial_last_line_not_returned() {
        // Última línea sin '\n' = append en curso → no se devuelve.
        let content = b"{\"a\":1}\n{\"b\":";
        let p = tmp_jsonl("partial", content);
        let (to, lines, _size) = read_canonical_delta(&p, 0).unwrap();
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0]["a"], 1);
        // to_offset = tamaño de la primera línea completa (7 bytes + \n).
        assert_eq!(to, 8);
        // Re-pedir desde to_offset cuando la línea se complete.
        let mut f = std::fs::OpenOptions::new().append(true).open(&p).unwrap();
        f.write_all(b"2}\n").unwrap();
        drop(f);
        let (to2, lines2, _s2) = read_canonical_delta(&p, to).unwrap();
        assert_eq!(to2, content.len() as u64 + 3);
        assert_eq!(lines2.len(), 1);
        assert_eq!(lines2[0]["b"], 2);
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn delta_since_offset_and_bounds() {
        let content = b"{\"a\":1}\n{\"b\":2}\n{\"c\":3}\n";
        let p = tmp_jsonl("offset", content);
        let size = content.len() as u64;
        // since en offset alineado a línea (9 = fin de la primera línea).
        let (to, lines, _) = read_canonical_delta(&p, 9).unwrap();
        assert_eq!(to, size);
        assert_eq!(lines.len(), 2);
        // since == size → delta vacío.
        let (to_eof, lines_eof, _) = read_canonical_delta(&p, size).unwrap();
        assert_eq!(to_eof, size);
        assert!(lines_eof.is_empty());
        // since > size → error.
        assert!(read_canonical_delta(&p, size + 1).is_err());
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn delta_non_json_line_falls_back_to_string() {
        let p = tmp_jsonl("raw", b"not json\n{\"ok\":true}\n");
        let (_, lines, _) = read_canonical_delta(&p, 0).unwrap();
        assert_eq!(lines[0], serde_json::Value::String("not json".into()));
        assert_eq!(lines[1]["ok"], true);
        let _ = std::fs::remove_file(&p);
    }
}

#[cfg(test)]
mod research_timeout_tests {
    use super::with_research_timeout;
    use actix_web::{body::to_bytes, http::StatusCode, HttpResponse};
    use std::time::Duration;

    #[actix_web::test]
    async fn completed_research_preserves_its_response() {
        let response = with_research_timeout(
            Duration::from_secs(1),
            std::future::ready(HttpResponse::Ok().finish()),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
    }

    #[actix_web::test]
    async fn expired_research_budget_returns_explicit_gateway_timeout() {
        let response = with_research_timeout(
            Duration::from_secs(1),
            std::future::pending::<HttpResponse>(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::GATEWAY_TIMEOUT);
        let body = to_bytes(response.into_body())
            .await
            .expect("timeout response body should be readable");
        let payload: serde_json::Value =
            serde_json::from_slice(&body).expect("timeout response should be JSON");
        assert_eq!(payload["error"], "research_timeout");
        assert_eq!(payload["timeout_secs"], 1);
    }
}
