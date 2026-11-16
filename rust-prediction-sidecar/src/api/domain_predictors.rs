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

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::OnceLock;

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
            Arc::new(
                crate::prediction_modules::ensemble_forecaster::EnsembleForecaster::with_store(
                    ensemble_weights_path(),
                ),
            )
        })
        .clone()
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
    learning_engine().record_execution(record);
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
    pub predicted_value: f64,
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

    let record = crate::prediction_modules::learning_engine::PredictionExecutionRecord {
        prediction_id,
        domain,
        predicted_impact: b.predicted_value,
        actual_impact: b.actual_value,
        predicted_cost: b.predicted_value,
        actual_cost: b.actual_value,
        predicted_time_hours: b.predicted_value,
        actual_time_hours: b.actual_value,
        confidence_pct: b.confidence_pct,
        was_successful: b.was_successful,
        executed_at: chrono::Utc::now(),
        method_id: Some(b.method_id.unwrap_or_else(|| "scalar_feedback".to_string())),
        features,
        ensemble_members: Vec::new(),
    };
    learning_engine().record_execution(record);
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
    let members = forecaster.collect_members(&ctx);
    let fused = forecaster.fuse(ctx.domain, &members);
    if members.is_empty() {
        return HttpResponse::Ok().json(serde_json::json!({
            "status": "no_backends",
            "domain": b.domain,
            "note": "Ningún backend pudo predecir (cold-start de ml_v1 u otros).",
        }));
    }
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "domain": b.domain,
        "members": members,
        "fused": fused,
    }))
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
        "/api/v1/predictions/research/query",
        web::post().to(research_query),
    )
    .route("/api/v1/battery/stats", web::get().to(battery_stats))
    .route("/api/v1/battery/quality", web::get().to(battery_quality))
    .route("/api/v1/battery/export", web::get().to(battery_export))
    .route(
        "/api/v1/battery/export/sft",
        web::get().to(battery_sft_export),
    )
    .route("/api/v1/battery/legitimacy", web::get().to(battery_legitimacy))
    .route(
        "/api/v1/battery/finetune-progress",
        web::get().to(battery_finetune_progress),
    )
    .route("/api/v1/battery/record", web::post().to(battery_record))
    .route("/api/v1/battery/balance", web::post().to(battery_balance));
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
}

fn default_true() -> bool {
    true
}

/// POST /api/v1/predictions/research/query — investigación web libre.
///
/// 1. Recolecta evidencia real (HackerNews, Wikipedia, arXiv, DuckDuckGo,
///    GitHub, Reddit, StackExchange) como DataSources validados.
/// 2. Si `interpret` (default true), el LLM local interpreta los hallazgos
///    junto con el conocimiento interno canónico de ByeBut, y luego se
///    auto-evalúa la coherencia de su interpretación (segunda pasada).
async fn research_query(body: web::Json<ResearchQueryRequest>) -> impl Responder {
    // Fast path por defecto: sin llamadas LLM. La traducción de keywords
    // (~90s en CPU) y la interpretación de dos pasadas (~14min worst-case)
    // son opt-in vía mode="llm" o BYEBUT_RESEARCH_MODE=llm. En fast mode
    // web_research normaliza la query con su heurística keyword_query.
    let llm_mode = body
        .mode
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false)
        || std::env::var("BYEBUT_RESEARCH_MODE")
            .map(|v| v.eq_ignore_ascii_case("llm"))
            .unwrap_or(false);

    let search_query = if llm_mode {
        crate::prediction_modules::interpretation::english_search_keywords(&body.query)
            .await
            .unwrap_or_else(|| body.query.clone())
    } else {
        body.query.clone()
    };

    let client = crate::prediction_modules::web_research::WebResearchClient::new();
    let sources = client.research(&search_query).await;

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
        "sources": sources,
        "findings": findings,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });

    if body.interpret {
        if llm_mode {
            let interpretation =
                crate::prediction_modules::interpretation::interpret(&body.query, &sources).await;
            response["interpretation"] = serde_json::to_value(&interpretation)
                .unwrap_or_else(|_| serde_json::json!({"degraded": "serialization failed"}));

            if body.learn {
                match crate::prediction_modules::interpretation::record_learning(
                    &body.query,
                    &interpretation,
                    sources.len(),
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

    HttpResponse::Ok().json(response)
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

// ─── Knowledge battery: stats + ingesta genérica ─────────────────────────────

/// GET /api/v1/battery/stats — el medidor de la batería: registros totales,
/// formato SFT, por dominio/productor/archivo, growth últimas 24h.
async fn battery_stats() -> impl Responder {
    HttpResponse::Ok().json(rust_shared_modules::learning::BatteryStats::collect_default())
}

/// GET /api/v1/battery/quality — quality gate: cruza records de la batería
/// contra ground truth verificado (feedback real). Reporta por dominio cuántos
/// records tienen respaldo de outcome, confidence promedio, sources y cuántos
/// son elegibles para fine-tune (confidence >= 0.7). Solo lectura.
async fn battery_quality() -> impl Responder {
    HttpResponse::Ok().json(rust_shared_modules::learning::quality_report_default())
}

#[derive(Debug, Deserialize)]
pub struct BatteryExportQuery {
    /// Confidence mínima (default 0.7 = `FINE_TUNE_CONFIDENCE_THRESHOLD`).
    pub min_confidence: Option<f64>,
}

/// GET /api/v1/battery/export?min_confidence=0.7 — exporta el subset
/// fine-tune-ready como NDJSON (una línea JSON por record canónico).
/// Insumo directo para `scripts/build_training_dataset.sh` / fine-tune.
async fn battery_export(query: web::Query<BatteryExportQuery>) -> impl Responder {
    let min_conf = query
        .min_confidence
        .unwrap_or(rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD);
    let records = rust_shared_modules::learning::export_finetune_set(
        &rust_shared_modules::learning::canonical_root(),
        min_conf,
    );
    let mut body = String::with_capacity(records.len() * 256);
    for r in &records {
        if let Ok(line) = serde_json::to_string(r) {
            body.push_str(&line);
            body.push('\n');
        }
    }
    HttpResponse::Ok()
        .content_type("application/x-ndjson")
        .insert_header(("x-record-count", records.len().to_string()))
        .body(body)
}

#[derive(Debug, Deserialize)]
pub struct BatteryProgressQuery {
    /// Target de records elegibles para considerar masa crítica (default 2000).
    pub target: Option<usize>,
}

/// GET /api/v1/battery/finetune-progress?target=2000 — progreso hacia masa
/// crítica de fine-tune: {eligible, target, pct}. pct >= 1.0 = listo.
async fn battery_finetune_progress(query: web::Query<BatteryProgressQuery>) -> impl Responder {
    let target = query.target.unwrap_or(2000);
    let (eligible, target, pct) = rust_shared_modules::learning::finetune_progress_default(target);
    HttpResponse::Ok().json(serde_json::json!({
        "eligible": eligible,
        "target": target,
        "pct": pct,
        "threshold": rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD,
    }))
}

#[derive(Debug, Deserialize)]
pub struct BatterySftExportQuery {
    /// Formato de salida: "chatml" (default) | "alpaca".
    pub format: Option<String>,
    /// Confidence mínima (default 0.7 = FINE_TUNE_CONFIDENCE_THRESHOLD).
    pub min_confidence: Option<f64>,
}

/// GET /api/v1/battery/export/sft?format=chatml|min_confidence=0.7 — exporta
/// el subset fine-tune-ready YA filtrado por legitimacy_check y convertido a
/// formato de trainer (chatml = messages system/user/assistant; alpaca =
/// instruction/input/output). NDJSON, una línea por record. Insumo directo
/// para fine-tuning.
async fn battery_sft_export(query: web::Query<BatterySftExportQuery>) -> impl Responder {
    let min_conf = query
        .min_confidence
        .unwrap_or(rust_shared_modules::learning::FINE_TUNE_CONFIDENCE_THRESHOLD);
    let format = query.format.as_deref().unwrap_or("chatml");
    let records = rust_shared_modules::learning::export_sft_set(
        &rust_shared_modules::learning::canonical_root(),
        format,
        min_conf,
    );
    let mut body = String::with_capacity(records.len() * 512);
    for r in &records {
        if let Ok(line) = serde_json::to_string(r) {
            body.push_str(&line);
            body.push('\n');
        }
    }
    HttpResponse::Ok()
        .content_type("application/x-ndjson")
        .insert_header(("x-record-count", records.len().to_string()))
        .insert_header(("x-format", format.to_string()))
        .body(body)
}

/// GET /api/v1/battery/legitimacy — reporte de legitimidad SFT sobre TODO el
/// árbol canónico: cuántos records pasan las reglas duras, desglose por clase
/// de origen (verified/synthetic/self_reported) y razones de rechazo.
/// Solo lectura.
async fn battery_legitimacy() -> impl Responder {
    HttpResponse::Ok().json(rust_shared_modules::learning::legitimacy_report_default())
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
    if let Some(meta) = &body.metadata {
        entry.metadata = meta.clone();
    }

    match rust_shared_modules::learning::BatteryRecorder::new().record(&entry) {
        Ok(outcome) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "task_id": outcome.task_id,
            "file": outcome.file,
            "deduplicated": outcome.deduplicated,
            "file_records": outcome.file_records,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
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
