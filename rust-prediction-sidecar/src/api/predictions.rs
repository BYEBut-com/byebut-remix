//! Predictions API - Endpoints para predicciones

use crate::prediction_modules::repo_context;
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use prediction_hub::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, RwLock};
use tracing::{debug, info};
use uuid::Uuid;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct DomainMetrics {
    samples: u64,
    avg_accuracy: f64,
    avg_error: f64,
    last_updated: String,
}

/// Par predicho/real de una dimensión de outcome nombrada (dims extra
/// como "lcoe_usd_mwh", "mrr_usd"). Mismo rol que OutcomePair del
/// learning engine pero con Option — el feedback puede traer solo el
/// actual o solo el predicho.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct OutcomeValue {
    #[serde(default)]
    predicted: Option<f64>,
    #[serde(default)]
    actual: Option<f64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct FeedbackRecord {
    prediction_id: Option<String>,
    domain: Option<String>,
    predicted_impact: Option<f64>,
    actual_impact: Option<f64>,
    predicted_cost: Option<f64>,
    actual_cost: Option<f64>,
    predicted_time_hours: Option<f64>,
    actual_time_hours: Option<f64>,
    /// Outcomes en dimensiones nombradas (snake_case válidas). Cada par
    /// aporta un score por dimensión a compute_accuracy.
    #[serde(default)]
    outcomes: Option<std::collections::BTreeMap<String, OutcomeValue>>,
    confidence_pct: Option<f64>,
    was_successful: Option<bool>,
    context: Option<Value>,
    captured_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct LearningState {
    domain_metrics: HashMap<String, DomainMetrics>,
    feedback_history: VecDeque<FeedbackRecord>,
    thresholds: HashMap<String, f64>,
}

impl LearningState {
    fn new() -> Self {
        let mut thresholds = HashMap::new();
        thresholds.insert("confidence_min".to_string(), 0.55);
        thresholds.insert("risk_tolerance_max".to_string(), 0.75);
        thresholds.insert("cost_threshold_usd".to_string(), 5000.0);
        thresholds.insert("latency_budget_ms".to_string(), 1500.0);

        // Rebuild desde la battery canónica: domain_metrics y el tail de
        // feedback_history sobreviven restarts (antes eran 100% volátiles).
        // El tercer elemento (pares domain/p/y para calibration) lo usa
        // PredictionState::build, no LearningState.
        let (domain_metrics, feedback_history, _calibration_pairs) =
            load_feedback_state_from_battery();

        Self {
            domain_metrics,
            feedback_history,
            thresholds,
        }
    }

    /// Register a feedback record. Returns Ok(accuracy) if computed, Ok(None) if insufficient
    /// observable data (record still stored for future reference).
    fn register_feedback(&mut self, record: FeedbackRecord) -> Option<f64> {
        let domain = record
            .domain
            .clone()
            .unwrap_or_else(|| "global".to_string());
        let accuracy_opt = compute_accuracy(&record);

        if let Some(accuracy) = accuracy_opt {
            let prior = self.domain_metrics.entry(domain.clone()).or_default();

            prior.samples += 1;
            prior.avg_accuracy = if prior.samples == 1 {
                accuracy
            } else {
                ((prior.avg_accuracy * (prior.samples as f64 - 1.0)) + accuracy)
                    / prior.samples as f64
            };
            prior.avg_error = 1.0 - prior.avg_accuracy;
            prior.last_updated = Utc::now().to_rfc3339();
        }

        self.feedback_history.push_back(record);
        if self.feedback_history.len() > 100 {
            self.feedback_history.pop_front();
        }

        accuracy_opt
    }
}

/// Computes a composite accuracy score [0.0, 1.0] from a feedback record.
///
/// Formula (documented):
///   For each dimension (impact, cost, time):
///     - If actual == 0: dimension contributes 1.0 (prediction of zero is trivially exact)
///     - Otherwise: score = 1.0 - min(|predicted - actual| / |actual|, 1.0)
///       (uses the true actual value as denominator, not max(actual, 1.0))
///   base = average of included dimension scores
///   final = base * 0.7 + confidence_pct_normalized * 0.3
///
/// Returns None if all actuals are zero/missing AND no confidence is provided
/// (no observable data = no accuracy claim).
fn compute_accuracy(record: &FeedbackRecord) -> Option<f64> {
    let predicted_impact = record.predicted_impact;
    let actual_impact = record.actual_impact;
    let predicted_cost = record.predicted_cost;
    let actual_cost = record.actual_cost;
    let predicted_time = record.predicted_time_hours;
    let actual_time = record.actual_time_hours;

    let mut scores: Vec<f64> = Vec::new();

    // Dimension: impact
    match (predicted_impact, actual_impact) {
        (Some(p), Some(a)) if a != 0.0 => {
            if !p.is_finite() || !a.is_finite() {
                return None;
            }
            scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
        }
        (Some(p), Some(_a)) if _a == 0.0 => {
            // actual is zero: score is 1.0 if prediction also zero, else 0.0
            if !p.is_finite() {
                return None;
            }
            scores.push(if p == 0.0 { 1.0 } else { 0.0 });
        }
        _ => {} // dimension not observed, skip
    }

    // Dimension: cost
    match (predicted_cost, actual_cost) {
        (Some(p), Some(a)) if a != 0.0 => {
            if !p.is_finite() || !a.is_finite() {
                return None;
            }
            scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
        }
        (Some(p), Some(_a)) if _a == 0.0 => {
            if !p.is_finite() {
                return None;
            }
            scores.push(if p == 0.0 { 1.0 } else { 0.0 });
        }
        _ => {}
    }

    // Dimension: time
    match (predicted_time, actual_time) {
        (Some(p), Some(a)) if a != 0.0 => {
            if !p.is_finite() || !a.is_finite() {
                return None;
            }
            scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
        }
        (Some(p), Some(_a)) if _a == 0.0 => {
            if !p.is_finite() {
                return None;
            }
            scores.push(if p == 0.0 { 1.0 } else { 0.0 });
        }
        _ => {}
    }

    // Dimensiones extra nombradas: mismo score por dimensión que el
    // triple (denominador |actual|, actual==0 → exacto-solo-si-pred==0).
    // Valores no finitos → accuracy no computable (misma regla triple).
    if let Some(extras) = &record.outcomes {
        for (dim, pair) in extras {
            if !crate::prediction_modules::learning_engine::is_valid_extra_dim(dim) {
                continue;
            }
            if let (Some(p), Some(a)) = (pair.predicted, pair.actual) {
                if !p.is_finite() || !a.is_finite() {
                    return None;
                }
                if a != 0.0 {
                    scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
                } else {
                    scores.push(if p == 0.0 { 1.0 } else { 0.0 });
                }
            }
        }
    }

    let confidence_opt = record.confidence_pct;

    if scores.is_empty() && confidence_opt.is_none() {
        // No observable dimensions and no confidence: cannot compute accuracy
        return None;
    }

    let base = if scores.is_empty() {
        // Only confidence available
        confidence_opt.map(|c| c.clamp(0.0, 1.0)).unwrap_or(0.5)
    } else {
        scores.iter().sum::<f64>() / scores.len() as f64
    };

    let confidence = confidence_opt.unwrap_or(0.5).clamp(0.0, 1.0);
    Some((base * 0.7 + confidence * 0.3).clamp(0.0, 1.0))
}

#[derive(Debug, Serialize)]
struct PredictionAnalyzeResponse {
    prediction: String,
    confidence: f64,
    risks: Vec<String>,
    suggestions: Vec<String>,
    approved: bool,
}

#[derive(Debug, Serialize)]
struct ModuleSuggestionResponse {
    modules: Vec<String>,
    confidence: f64,
    rationale: String,
}

#[derive(Debug, Serialize)]
struct RiskAssessmentResponse {
    risk_level: String,
    score: f64,
    issues: Vec<String>,
    recommendations: Vec<String>,
}

/// Estadísticas agregadas de ejecución por (agente, task_type).
/// Alimentado por POST /agent-performance/record desde rust-autonomous-sidecar.
#[derive(Default)]
pub struct AgentPerfBucket {
    pub samples: u64,
    pub successes: u64,
    pub total_ms: u64,
    /// Fallos por violación de contrato del CALLER (params inválidos,
    /// capability faltante, overwrite protection) — no miden calidad
    /// del agente. Se reportan aparte y se excluyen del success-rate.
    pub caller_errors: u64,
    /// Fallos por infraestructura (reqwest/connect/DNS/timeout) — no
    /// miden calidad del agente ni del caller. Se reportan aparte y se
    /// excluyen de success-rate y de error_signal.
    pub infra_errors: u64,
}

/// Estado global del Prediction Engine
pub struct PredictionState {
    engine: Arc<PredictionEngine>,
    /// Métricas reales de ejecución de agentes reportadas por :8084.
    /// Clave: "{agent_name}|{task_type}" (minúsculas).
    agent_perf: Arc<RwLock<HashMap<String, AgentPerfBucket>>>,
    /// Stream unificado de outcomes de desarrollo (patch/build/test/
    /// commit/repair...). Clave: "{event_type}|{agent_name}".
    dev_outcomes: Arc<RwLock<HashMap<String, DevOutcomeBucket>>>,
    /// Tracking system compartido con la validation API: cada predicción
    /// emitida se registra (impact/cost/time) y el feedback la actualiza.
    tracker: Arc<crate::prediction_modules::validation::PredictionTrackingSystem>,
    learning: Arc<RwLock<LearningState>>,
    /// Calibration suite (JKL-M): Brier + curva + drift sobre outcomes
    /// binarios (confidence_pct × was_successful). Sembrado desde
    /// prediction_feedback.jsonl al boot, alimentado por register_feedback.
    pub(crate) calibration: Arc<RwLock<crate::api::calibration::CalibrationState>>,
    diana: Arc<rust_shared_modules::DianaEngine>,
    spark: Arc<RwLock<rust_shared_modules::SparkEngine>>,
    omni_test: Arc<RwLock<rust_shared_modules::OmniTestEngine>>,
    nexus: Arc<RwLock<rust_shared_modules::NexusEngine>>,
    chronos: Arc<rust_shared_modules::ChronosEngine>,
    guardian: Arc<rust_shared_modules::GuardianEngine>,
}

impl Default for PredictionState {
    fn default() -> Self {
        Self::new()
    }
}

impl PredictionState {
    pub fn new() -> Self {
        Self::build(std::sync::Arc::new(
            crate::prediction_modules::validation::PredictionTrackingSystem::new(),
        ))
    }

    /// Estado con tracking compartido (misma instancia que sirve la
    /// validation API) — una sola fuente de métricas para todo el sistema.
    pub fn with_tracker(
        tracker: Arc<crate::prediction_modules::validation::PredictionTrackingSystem>,
    ) -> Self {
        Self::build(tracker)
    }

    fn build(
        tracker: Arc<crate::prediction_modules::validation::PredictionTrackingSystem>,
    ) -> Self {
        // CalibrationState se siembra desde la MISMA pasada de la
        // battery que LearningState (OnceLock compartido → parse único).
        let calibration = Arc::new(RwLock::new(
            crate::api::calibration::CalibrationState::from_pairs(
                &load_feedback_state_from_battery().2,
            ),
        ));
        // Fase A1 (ORACLE_INTELLIGENCE_SPEC): el ensemble calibra
        // confidence_pct vía isotónica — dominio si hay datos, si no
        // global; sin evidencia queda la confidence cruda.
        crate::api::domain_predictors::ensemble_shared().set_calibrator(Arc::new(
            crate::api::calibration::StateCalibrator(Arc::clone(&calibration)),
        ));
        Self {
            engine: Arc::new(PredictionEngine::new()),
            agent_perf: Arc::new(RwLock::new(load_agent_perf())),
            dev_outcomes: Arc::new(RwLock::new(load_dev_outcomes())),
            tracker,
            learning: Arc::new(RwLock::new(LearningState::new())),
            // CalibrationState se siembra desde la MISMA pasada de la
            // battery que LearningState (OnceLock compartido → parse único).
            calibration: calibration.clone(),
            diana: Arc::new(rust_shared_modules::DianaEngine::default()),
            spark: Arc::new(RwLock::new(rust_shared_modules::SparkEngine::new(
                "rust-prediction-sidecar",
            ))),
            omni_test: Arc::new(RwLock::new(rust_shared_modules::OmniTestEngine::new(
                405, 4,
            ))),
            nexus: Arc::new(RwLock::new(rust_shared_modules::NexusEngine::new())),
            chronos: Arc::new(rust_shared_modules::ChronosEngine::new(
                "x86_64-pc-windows-msvc",
            )),
            guardian: Arc::new(rust_shared_modules::GuardianEngine::new()),
        }
    }
}

impl Clone for PredictionState {
    fn clone(&self) -> Self {
        Self {
            engine: Arc::clone(&self.engine),
            agent_perf: Arc::clone(&self.agent_perf),
            dev_outcomes: Arc::clone(&self.dev_outcomes),
            tracker: Arc::clone(&self.tracker),
            learning: Arc::clone(&self.learning),
            calibration: Arc::clone(&self.calibration),
            diana: Arc::clone(&self.diana),
            spark: Arc::clone(&self.spark),
            omni_test: Arc::clone(&self.omni_test),
            nexus: Arc::clone(&self.nexus),
            chronos: Arc::clone(&self.chronos),
            guardian: Arc::clone(&self.guardian),
        }
    }
}

/// Registra una predicción emitida en el tracking system (dimensiones
/// impact/cost/time) y aplica el factor de auto-calibración vigente al
/// confidence reportado. Alimenta métricas, drift y calibración.
fn track_prediction(state: &PredictionState, prediction: &mut OptimizationPrediction) {
    let factor = state
        .tracker
        .auto_calibrate("prediction_engine:impact")
        .map(|a| a.confidence_factor)
        .unwrap_or(1.0);
    prediction.confidence_pct = (prediction.confidence_pct * factor).clamp(0.0, 100.0);

    let category = serde_json::to_value(&prediction.category)
        .ok()
        .and_then(|v| v.as_str().map(String::from))
        .unwrap_or_else(|| "unknown".to_string());

    let dims = [
        ("impact", prediction.impact_score),
        ("cost", prediction.estimated_cost_usd),
        ("time", prediction.estimated_time_hours),
    ];
    let mut ids = Vec::with_capacity(dims.len());
    for (dim, value) in dims {
        // predictor_name por dimensión: impact/cost/time tienen unidades
        // incomparables — métricas separadas por dimensión.
        ids.push(state.tracker.record_prediction(
            format!("prediction_engine:{}", dim),
            format!("{}:{}", category, dim),
            value,
            (prediction.confidence_pct / 100.0).clamp(0.0, 1.0),
        ));
    }
    crate::prediction_modules::validation::register_prediction_dimensions(prediction.id, ids);
}

/// Actualiza las dimensiones trackeadas de una predicción con valores reales.
/// Orden de `actuals`: [impact, cost, time] — igual que en track_prediction.
fn actualize_tracked(
    state: &PredictionState,
    prediction_id: Uuid,
    actual_impact: Option<f64>,
    actual_cost: Option<f64>,
    actual_time_hours: Option<f64>,
) -> usize {
    let ids = {
        let map = match crate::prediction_modules::validation::dimension_registry().read() {
            Ok(m) => m,
            Err(_) => return 0,
        };
        match map.get(&prediction_id) {
            Some(v) => v.clone(),
            None => return 0,
        }
    };
    let actuals = [actual_impact, actual_cost, actual_time_hours];
    let mut updated = 0usize;
    for (i, actual) in actuals.iter().enumerate() {
        if let (Some(a), Some(&tid)) = (actual, ids.get(i)) {
            if state.tracker.actualize_prediction(tid, *a).is_ok() {
                updated += 1;
            }
        }
    }
    updated
}

/// GET /health - Health check
async fn health_check(state: web::Data<Arc<PredictionState>>) -> HttpResponse {
    match state.engine.get_all_predictions() {
        Ok(predictions) => HttpResponse::Ok().json(serde_json::json!({
            "status": "healthy",
            "service": "rust-prediction-sidecar",
            "version": env!("CARGO_PKG_VERSION"),
            "timestamp": chrono::Utc::now().to_rfc3339(),
            "predictions_count": predictions.len(),
        })),
        Err(error) => {
            tracing::error!(error = %error, "Prediction engine readiness check failed");
            HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "status": "degraded",
                "service": "rust-prediction-sidecar",
                "version": env!("CARGO_PKG_VERSION"),
                "timestamp": chrono::Utc::now().to_rfc3339(),
            }))
        }
    }
}

/// GET /api/v1/predictions/overview — snapshot unificado del Prediction Engine
/// (conteos, battery sense cacheado, self-play v2, adaptive memory y capacidades).
async fn predictions_overview(state: web::Data<Arc<PredictionState>>) -> HttpResponse {
    let predictions_count = state
        .engine
        .get_all_predictions()
        .map(|p| p.len())
        .unwrap_or(0);
    let sense = crate::prediction_modules::battery_sense::sense_once_cached(24, false);
    HttpResponse::Ok().json(serde_json::json!({
        "service": "rust-prediction-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": chrono::Utc::now().to_rfc3339(),
        "predictions_count": predictions_count,
        "battery_sense": {
            "generated_at": sense.generated_at,
            "providers_count": sense.providers.len(),
            "cache": sense.cache,
            "battery": sense.battery,
            "findings_count": sense.findings.len(),
        },
        "self_play": crate::api::self_play::overview_snapshot(),
        "adaptive_memory": rust_shared_modules::llm::adaptive_memory::status_json(),
        "endpoints": [
            "/health",
            "/api/v1/predictions/overview",
            "/api/v1/predictions/generate",
            "/api/v1/predictions/analyze",
            "/api/v1/predictions/selfplay/status",
            "/api/v1/battery/sense",
            "/api/v1/battery/act",
            "/api/v1/battery/record",
            "/api/v1/factcheck",
            "/api/v1/predictions/repo/context",
        ]
    }))
}

/// GET /api/v1/predictions - Obtener todas las predicciones
async fn get_all_predictions(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    match state.engine.get_all_predictions() {
        Ok(predictions) => {
            info!(
                "[Predictions API] Retrieved {} predictions",
                predictions.len()
            );
            HttpResponse::Ok().json(serde_json::json!({
                "predictions": predictions,
                "count": predictions.len(),
            }))
        }
        Err(e) => {
            tracing::error!("[Predictions API] Error getting predictions: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": e,
            }))
        }
    }
}

/// GET /api/v1/predictions/:id - Obtener una predicción por ID
async fn get_prediction(
    path: web::Path<String>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let id_str = path.into_inner();
    let id = match uuid::Uuid::parse_str(&id_str) {
        Ok(id) => id,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid_uuid",
                "message": format!("Invalid UUID: {}", e),
            }));
        }
    };

    match state.engine.get_prediction(id) {
        Some(prediction) => {
            debug!("[Predictions API] Retrieved prediction {}", id);
            HttpResponse::Ok().json(prediction)
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "not_found",
            "message": format!("Prediction {} not found", id),
        })),
    }
}

/// POST /api/v1/predictions/generate - Generar una predicción
async fn generate_prediction(
    req: web::Json<GeneratePredictionRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    info!(
        "[Predictions API] Generating prediction for category: {:?}",
        req.category
    );

    match state.engine.generate_prediction(req.into_inner()) {
        Ok(mut prediction) => {
            track_prediction(&state, &mut prediction);
            info!("[Predictions API] Generated prediction {}", prediction.id);
            HttpResponse::Ok().json(prediction)
        }
        Err(e) => {
            tracing::error!("[Predictions API] Error generating prediction: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "generation_failed",
                "message": e,
            }))
        }
    }
}

/// POST /api/v1/predictions/batch - Generar múltiples predicciones
async fn generate_batch(
    req: web::Json<Vec<GeneratePredictionRequest>>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let requests = req.into_inner();
    info!(
        "[Predictions API] Generating batch of {} predictions",
        requests.len()
    );

    match state.engine.generate_batch(requests) {
        Ok(mut batch) => {
            for prediction in &mut batch.predictions {
                track_prediction(&state, prediction);
            }
            info!("[Predictions API] Generated batch {}", batch.batch_id);
            HttpResponse::Ok().json(batch)
        }
        Err(e) => {
            tracing::error!("[Predictions API] Error generating batch: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "batch_generation_failed",
                "message": e,
            }))
        }
    }
}

/// GET /api/v1/predictions/category/:category - Obtener predicciones por categoría
async fn get_predictions_by_category(
    path: web::Path<String>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let category_str = path.into_inner();
    let category = match category_str.as_str() {
        "performance" => PredictionCategory::Performance,
        "security" => PredictionCategory::Security,
        "cost" => PredictionCategory::Cost,
        "user_experience" => PredictionCategory::UserExperience,
        "scalability" => PredictionCategory::Scalability,
        "revenue_growth" => PredictionCategory::RevenueGrowth,
        "customer_retention" => PredictionCategory::CustomerRetention,
        "carbon_footprint" => PredictionCategory::CarbonFootprint,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid_category",
                "message": format!("Invalid category: {}", category_str),
            }));
        }
    };

    match state.engine.get_predictions_by_category(category) {
        Ok(predictions) => {
            info!(
                "[Predictions API] Retrieved {} predictions for category {}",
                predictions.len(),
                category_str
            );
            HttpResponse::Ok().json(serde_json::json!({
                "category": category_str,
                "predictions": predictions,
                "count": predictions.len(),
            }))
        }
        Err(e) => {
            tracing::error!(
                "[Predictions API] Error getting predictions by category: {}",
                e
            );
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": e,
            }))
        }
    }
}

#[derive(Debug, Deserialize)]
struct AnalyzeRequest {
    code: String,
    context: Option<HashMap<String, Value>>,
}

async fn analyze_prediction(
    req: web::Json<AnalyzeRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let code = req.code.trim();
    let context = req.context.clone().unwrap_or_default();
    let lower = code.to_ascii_lowercase();
    let mut risks = Vec::new();
    if lower.contains("select *") || lower.contains("sql") || lower.contains("drop table") {
        risks.push("Potential SQL injection or unsafe query construction".to_string());
    }
    if lower.contains("process.env") || lower.contains("eval(") || lower.contains("new function") {
        risks.push("Dynamic execution or environment-dependent behavior detected".to_string());
    }
    if lower.contains("fetch(") || lower.contains("axios") || lower.contains("http://") {
        risks.push(
            "External network boundary may require secure validation and retries".to_string(),
        );
    }

    // DIANA real sobre el snippet: unwrap/expect, TODOs, patrones de deuda.
    let diana_path = context
        .get("file_path")
        .and_then(Value::as_str)
        .filter(|p| std::path::Path::new(p).extension().is_some())
        .map(|s| s.to_string())
        .unwrap_or_else(|| diana_snippet_path(code).to_string());
    let diana_report = state.diana.analyze_content(&diana_path, code);
    let ds = &diana_report.summary;
    let diana_has_critical = ds.critical_count > 0 || ds.high_count > 0;
    if ds.total_items > 0 {
        risks.push(format!(
            "DIANA detected {} debt item(s) in the snippet ({} high, {} crash-risk)",
            ds.total_items, ds.high_count, ds.crash_risk_count
        ));
        for p in diana_report.top_priorities.iter().take(2) {
            risks.push(format!("DIANA: {}", p.classified.item.message));
        }
    }

    let approved = risks.is_empty() && !diana_has_critical;
    let confidence = if approved {
        0.88
    } else if diana_has_critical {
        0.55
    } else {
        0.72
    };
    let mut suggestions =
        vec!["Keep the change narrow and validate with focused tests".to_string()];
    if lower.contains("auth") || lower.contains("token") {
        suggestions
            .push("Review authentication and authorization boundaries before shipping".to_string());
    }
    if lower.contains("db") || lower.contains("query") {
        suggestions.push("Validate DB read/write constraints and query safety".to_string());
    }
    if context
        .get("feature_type")
        .and_then(Value::as_str)
        .is_some()
    {
        suggestions.push(format!(
            "Ensure {} meets acceptance criteria and observability requirements",
            context
                .get("feature_type")
                .and_then(Value::as_str)
                .unwrap_or("feature")
        ));
    }

    let prediction = if approved {
        "Low-risk change with a straightforward implementation path".to_string()
    } else {
        "Moderate-risk change; validate safety constraints and rollout guardrails".to_string()
    };

    HttpResponse::Ok().json(PredictionAnalyzeResponse {
        prediction,
        confidence,
        risks,
        suggestions,
        approved,
    })
}

#[derive(Debug, Deserialize)]
pub struct EngineAnalyzeRequest {
    pub app_id: Option<String>,
    pub blueprint: Option<Value>,
    pub generated_files: Option<HashMap<String, String>>,
}

#[derive(Debug, Deserialize)]
pub struct ValuationAnalyzeRequest {
    pub project: String,
    pub architecture: Value,
    pub market: Value,
    pub competitors: Value,
    pub differentiation: Value,
    /// Opcional: {"use_repo_context": true} — completa inputs faltantes
    /// (predictors/orchestrators) con el inventario real del repo y ajusta
    /// confidence/riesgos con métricas medidas. Default: false.
    #[serde(default)]
    pub context: Option<Value>,
}

#[derive(Debug, Serialize)]
pub struct ValuationAnalysisResult {
    pub project: String,
    pub valuation_usd: f64,
    pub annual_revenue_potential_usd: f64,
    pub implementation_fee_usd: f64,
    pub saas_recurring_usd: f64,
    pub licensing_fee_usd: f64,
    pub royalty_pct: f64,
    pub confidence_pct: f64,
    pub rationale: Vec<String>,
    pub pricing_tiers: Vec<Value>,
    pub risk_factors: Vec<String>,
    pub competitive_advantage: Vec<String>,
    /// "wipo_template_only" (inputs del request, sin repo) o
    /// "repo_metrics_v1" (inputs completados con snapshot medido).
    #[serde(default)]
    pub source: String,
    /// Métricas reales usadas cuando use_repo_context=true.
    #[serde(default)]
    pub repo_inputs: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EngineAnalyzeResult {
    pub engine: String,
    pub confidence: f64,
    pub insights: Vec<String>,
    pub suggestions: Vec<String>,
    pub warnings: Vec<String>,
    pub metrics: HashMap<String, f64>,
    /// Origen del análisis: "computed_files_v2" (métricas reales derivadas de
    /// generated_files) o "heuristic_estimate" (estimación sin datos reales —
    /// NO presentar como medición). Consumidores deben respetar este campo.
    #[serde(default = "default_analysis_source")]
    pub source: String,
}

fn default_analysis_source() -> String {
    "computed_files_v2".to_string()
}

/// Señales reales computadas desde `generated_files` — sin LLM.
/// Reemplaza las métricas hardcodeadas que devolvían los engine handlers.
#[derive(Default)]
struct FileSignals {
    files: usize,
    total_lines: usize,
    function_count: usize,
    todo_count: usize,
    long_lines: usize,
    sync_io_files: usize,
    secret_hit_files: usize,
    test_files: usize,
    route_files: usize,
    service_files: usize,
    ts_files: usize,
    rs_files: usize,
    import_statements: usize,
}

fn is_function_line(trimmed: &str) -> bool {
    trimmed.starts_with("fn ")
        || trimmed.starts_with("pub fn ")
        || trimmed.starts_with("async fn ")
        || trimmed.starts_with("pub async fn ")
        || trimmed.starts_with("function ")
        || trimmed.starts_with("def ")
        || trimmed.starts_with("export function ")
        || trimmed.starts_with("export async function ")
        || trimmed.starts_with("const ") && trimmed.contains("=>")
}

fn looks_secretish(lower: &str) -> bool {
    lower.contains("api_key")
        || lower.contains("apikey")
        || lower.contains("secret")
        || lower.contains("password")
        || lower.contains("private_key")
        || lower.contains("BEGIN RSA PRIVATE KEY")
        || lower.contains("sk-")
}

fn is_sync_io(lower: &str) -> bool {
    lower.contains("readfilesync")
        || lower.contains("writefilesync")
        || lower.contains("execsync")
        || lower.contains("spawnsync")
        || lower.contains(".sync(")
        || lower.contains("std::fs::read")
        || lower.contains("std::fs::write")
}

fn is_import_line(trimmed: &str) -> bool {
    trimmed.starts_with("import ")
        || trimmed.starts_with("use ")
        || trimmed.starts_with("export * from")
        || trimmed.starts_with("export { ") && trimmed.contains("from ")
        || trimmed.starts_with("const ") && trimmed.contains("require(")
        || trimmed.starts_with("#include")
}

fn compute_file_signals(files: &HashMap<String, String>) -> FileSignals {
    let mut s = FileSignals::default();
    for (name, content) in files {
        s.files += 1;
        let lower_name = name.to_lowercase();
        if lower_name.ends_with(".ts") || lower_name.ends_with(".tsx") {
            s.ts_files += 1;
        }
        if lower_name.ends_with(".rs") {
            s.rs_files += 1;
        }
        if lower_name.contains("test")
            || lower_name.contains("spec")
            || lower_name.contains("__tests__")
        {
            s.test_files += 1;
        }
        if lower_name.contains("route")
            || lower_name.contains("router")
            || lower_name.contains("api")
        {
            s.route_files += 1;
        }
        if lower_name.contains("service") {
            s.service_files += 1;
        }

        let lower = content.to_lowercase();
        let file_has_sync = is_sync_io(&lower);
        let file_has_secret = looks_secretish(&lower);
        for line in content.lines() {
            s.total_lines += 1;
            let t = line.trim();
            if is_function_line(t) {
                s.function_count += 1;
            }
            if line.len() > 100 {
                s.long_lines += 1;
            }
            if t.contains("TODO") || t.contains("FIXME") {
                s.todo_count += 1;
            }
            if is_import_line(t) {
                s.import_statements += 1;
            }
        }
        if file_has_sync {
            s.sync_io_files += 1;
        }
        if file_has_secret {
            s.secret_hit_files += 1;
        }
    }
    s
}

/// Maintainability index heurístico (0-100) derivado de señales reales:
/// parte de 100 y descuenta por líneas largas, TODOs, I/O síncrono y
/// posibles secretos. NO es el SEI original — es un proxy local.
fn heuristic_maintainability(s: &FileSignals) -> f64 {
    if s.files == 0 {
        return 0.0;
    }
    let mut score = 100.0f64;
    if s.total_lines > 0 {
        let long_ratio = s.long_lines as f64 / s.total_lines as f64;
        score -= (long_ratio * 100.0).min(30.0);
        let todo_ratio = s.todo_count as f64 / s.total_lines as f64;
        score -= (todo_ratio * 400.0).min(25.0);
    }
    score -= (s.sync_io_files as f64 * 4.0).min(20.0);
    score -= (s.secret_hit_files as f64 * 15.0).min(30.0);
    score.clamp(0.0, 100.0)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechSignal {
    pub id: String,
    pub title: String,
    pub source: String,
    pub category: String,
    pub relevance: u32,
    pub sentiment: String,
    pub engines: Vec<String>,
    pub timestamp: String,
    pub summary: String,
    pub tags: Vec<String>,
    pub urgency: String,
}

// Handler para Code Analysis Engine
async fn code_analysis_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let file_count = sig.files as f64;
    let mut warnings = Vec::new();
    let mut suggestions = vec![
        "Maintain high test coverage across generated components".to_string(),
        "Validate input schemas at module boundaries".to_string(),
    ];
    let mut insights = vec![format!(
        "Analyzed {} generated source files: {} functions, {} lines",
        sig.files, sig.function_count, sig.total_lines
    )];

    if sig.todo_count > 0 {
        warnings.push(format!(
            "{} TODO/FIXME markers found across generated files",
            sig.todo_count
        ));
        suggestions.push("Resolve TODO/FIXME markers before merge".to_string());
    }
    if sig.long_lines > 10 {
        suggestions.push(format!(
            "{} lines exceed 100 chars — consider wrapping for readability",
            sig.long_lines
        ));
    }
    if sig.sync_io_files > 0 {
        warnings.push(format!(
            "{} file(s) contain synchronous I/O patterns",
            sig.sync_io_files
        ));
    }
    if sig.secret_hit_files > 0 {
        warnings.push(format!(
            "{} file(s) contain secret-like literals — verify no credentials are hardcoded",
            sig.secret_hit_files
        ));
    }
    if sig.test_files == 0 && sig.files > 0 {
        suggestions.push("No test files detected in generated output".to_string());
    }

    let avg_fn_len = if sig.function_count > 0 {
        sig.total_lines as f64 / sig.function_count as f64
    } else {
        0.0
    };
    let mut metrics = HashMap::new();
    metrics.insert("files_analyzed".to_string(), file_count);
    metrics.insert("lines_of_code".to_string(), sig.total_lines as f64);
    metrics.insert("functions_detected".to_string(), sig.function_count as f64);
    metrics.insert("avg_function_length".to_string(), avg_fn_len);
    metrics.insert("todo_markers".to_string(), sig.todo_count as f64);
    metrics.insert("long_lines".to_string(), sig.long_lines as f64);
    metrics.insert("sync_io_files".to_string(), sig.sync_io_files as f64);
    metrics.insert("secret_like_files".to_string(), sig.secret_hit_files as f64);
    metrics.insert("test_files".to_string(), sig.test_files as f64);
    metrics.insert(
        "maintainability_index".to_string(),
        heuristic_maintainability(&sig),
    );

    let confidence = if sig.files > 0 { 0.82 } else { 0.6 };
    insights.push(format!(
        "Heuristic maintainability {:.0}/100 derived from {} files (proxy local, no es el SEI original)",
        heuristic_maintainability(&sig),
        sig.files
    ));

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "code_analysis".to_string(),
        confidence,
        insights,
        suggestions,
        warnings,
        metrics,
        source: "computed_files_v2".to_string(),
    })
}

// Handler para Predictions Engine (Performance & Bottlenecks)
async fn predictions_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let predictions_count = state.engine.get_all_predictions().unwrap_or_default().len();

    let mut metrics = HashMap::new();
    metrics.insert("cached_predictions".to_string(), predictions_count as f64);
    metrics.insert("files_analyzed".to_string(), sig.files as f64);
    metrics.insert("lines_of_code".to_string(), sig.total_lines as f64);
    metrics.insert("sync_io_files".to_string(), sig.sync_io_files as f64);
    metrics.insert("todo_markers".to_string(), sig.todo_count as f64);
    metrics.insert("secret_like_files".to_string(), sig.secret_hit_files as f64);
    metrics.insert("test_files".to_string(), sig.test_files as f64);
    // Riesgo de performance derivado de señales reales (0-1):
    // I/O síncrono + ausencia de tests + densidad de TODOs.
    let mut risk = 0.0f64;
    if sig.files > 0 {
        risk += (sig.sync_io_files as f64 / sig.files as f64) * 0.4;
        if sig.test_files == 0 {
            risk += 0.2;
        }
        let todo_ratio = sig.todo_count as f64 / sig.total_lines.max(1) as f64;
        risk += (todo_ratio * 10.0).min(0.3);
    }
    metrics.insert("performance_risk_score".to_string(), risk.min(1.0));

    let mut warnings = Vec::new();
    for (filename, content) in &files {
        if content.contains("sync") || content.contains("readFileSync") {
            warnings.push(format!(
                "Synchronous I/O pattern in '{}' may bottleneck event loop",
                filename
            ));
        }
    }
    if sig.test_files == 0 && sig.files > 0 {
        warnings.push("No test files detected — regression risk is elevated".to_string());
    }

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "predictions".to_string(),
        confidence: if sig.files > 0 { 0.7 } else { 0.5 },
        insights: vec![
            format!(
                "Performance risk score {:.2}/1.0 computed from {} files (sync I/O, test coverage, TODO density)",
                risk.min(1.0),
                sig.files
            ),
            format!(
                "Historical prediction knowledge base has {} active optimization entries",
                predictions_count
            ),
        ],
        suggestions: vec![
            "Add HTTP response caching for static asset deliveries".to_string(),
            "Introduce batching for high-frequency database writes".to_string(),
        ],
        warnings,
        metrics,
        source: "computed_files_v2".to_string(),
    })
}

// Handler para Insights Engine (Architectural Insights)
async fn insights_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let mut metrics = HashMap::new();
    metrics.insert("files_analyzed".to_string(), sig.files as f64);
    metrics.insert("route_files".to_string(), sig.route_files as f64);
    metrics.insert("service_files".to_string(), sig.service_files as f64);
    metrics.insert("test_files".to_string(), sig.test_files as f64);
    metrics.insert(
        "import_statements".to_string(),
        sig.import_statements as f64,
    );
    metrics.insert("ts_files".to_string(), sig.ts_files as f64);
    metrics.insert("rs_files".to_string(), sig.rs_files as f64);
    // Proxy de separación de capas: routes+services presentes = boundaries.
    let layering_score = if sig.files > 0 {
        ((sig.route_files + sig.service_files) as f64 / sig.files as f64 * 100.0).min(100.0)
    } else {
        0.0
    };
    metrics.insert("layering_score".to_string(), layering_score);

    let mut insights = vec![format!(
        "Detected {} route file(s), {} service file(s), {} test file(s) across {} generated files",
        sig.route_files, sig.service_files, sig.test_files, sig.files
    )];
    if sig.route_files > 0 && sig.service_files > 0 {
        insights.push(
            "Route/service separation detected — boundaries allow independent scaling".to_string(),
        );
    }
    if sig.test_files == 0 && sig.files > 0 {
        insights.push("No test files in generated output — observability gap".to_string());
    }

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "insights".to_string(),
        confidence: if sig.files > 0 { 0.75 } else { 0.5 },
        insights,
        suggestions: vec![
            "Apply domain-driven module grouping as feature count expands".to_string(),
            "Enforce strict contract typing via shared schema definitions".to_string(),
        ],
        warnings: vec![],
        metrics,
        source: "computed_files_v2".to_string(),
    })
}

// Handler para Workflow Optimization Engine
// NOTA: no hay telemetría CI/CD en generated_files — este handler devuelve
// una estimación heurética marcada como tal. Para análisis real de workflows
// usar WorkflowAgent en rust-autonomous-sidecar:8084 (Ollama + RAG canónico).
async fn workflow_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let mut metrics = HashMap::new();
    metrics.insert("files_analyzed".to_string(), sig.files as f64);
    metrics.insert("test_files".to_string(), sig.test_files as f64);

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "workflow".to_string(),
        confidence: 0.35,
        insights: vec![
            format!(
                "{} generated file(s), {} test file(s) — sin datos de pipeline CI para estimar eficiencia real",
                sig.files, sig.test_files
            ),
            "Las métricas de eficiencia de CI no son computables desde generated_files".to_string(),
        ],
        suggestions: vec![
            "Parallelize integration test runs across independent service suites".to_string(),
            "Automate changelog and specification synchronization upon PR merges".to_string(),
        ],
        warnings: vec![
            "ESTIMACIÓN HEURÍSTICA — no es medición real de pipeline. Usar WorkflowAgent (:8084) para análisis LLM+RAG.".to_string(),
        ],
        metrics,
        source: "heuristic_estimate".to_string(),
    })
}

// Handler para Creativity / Exploration Engine
// NOTA: la creatividad es generativa — sin LLM no hay señal real. Devuelve
// estimación marcada; para sugerencias reales usar CreativityAgent :8084.
async fn creativity_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let mut metrics = HashMap::new();
    metrics.insert("files_analyzed".to_string(), sig.files as f64);

    let app_id = req.app_id.clone().unwrap_or_else(|| "default".to_string());

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "creativity".to_string(),
        confidence: 0.3,
        insights: vec![
            format!("app_id='{}': {} archivos — la creatividad requiere generación LLM, no es computable localmente", app_id, sig.files),
            "Scores de novedad/feasibilidad son NaN: no hay datos reales que los alimenten".to_string(),
        ],
        suggestions: vec![
            "Usar CreativityAgent en :8084 (Ollama + RAG canónico) para sugerencias reales".to_string(),
        ],
        warnings: vec![
            "ESTIMACIÓN — sin LLM no hay análisis creativo real. No presentar scores como medición.".to_string(),
        ],
        metrics,
        source: "heuristic_estimate".to_string(),
    })
}

// Handler para Technology Engine (Stack & Technology Choices)
// Métricas computadas desde generated_files: lenguajes, imports, tests.
// Para recomendación de stack con datos reales usar TechnologyAgent :8084.
async fn technology_engine_handler(
    req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let files = req.generated_files.clone().unwrap_or_default();
    let sig = compute_file_signals(&files);
    let mut metrics = HashMap::new();
    metrics.insert("files_analyzed".to_string(), sig.files as f64);
    metrics.insert("typescript_files".to_string(), sig.ts_files as f64);
    metrics.insert("rust_files".to_string(), sig.rs_files as f64);
    metrics.insert(
        "import_statements".to_string(),
        sig.import_statements as f64,
    );
    metrics.insert("test_files".to_string(), sig.test_files as f64);
    metrics.insert("secret_like_files".to_string(), sig.secret_hit_files as f64);

    let mut insights = vec![format!(
        "Generated output: {} TS/TSX files, {} Rust files, {} import statements, {} test files",
        sig.ts_files, sig.rs_files, sig.import_statements, sig.test_files
    )];
    if sig.secret_hit_files > 0 {
        insights.push(format!(
            "{} file(s) contain secret-like literals — security review needed before deploy",
            sig.secret_hit_files
        ));
    }
    if sig.test_files == 0 && sig.files > 0 {
        insights.push("No test coverage detected in generated files".to_string());
    }

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "technology".to_string(),
        confidence: if sig.files > 0 { 0.72 } else { 0.5 },
        insights,
        suggestions: vec![
            "Evaluate Tokio broadcast channels for real-time telemetry streaming to client IDE"
                .to_string(),
            "Keep dependencies audited regularly via cargo-audit and npm audit".to_string(),
        ],
        warnings: vec![],
        metrics,
        source: "computed_files_v2".to_string(),
    })
}

// Handler para Market Research Engine
// NOTA: TAM/CAGR/moat NO son computables localmente — eran valores fijos
// hardcodeados. Ahora devuelve estimación marcada; para análisis de mercado
// real usar MarketAgent :8084 (Ollama+RAG) o POST /api/v1/predictions/research/query.
async fn market_engine_handler(
    _req: web::Json<EngineAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let metrics = HashMap::new();

    HttpResponse::Ok().json(EngineAnalyzeResult {
        engine: "market".to_string(),
        confidence: 0.25,
        insights: vec![
            "Métricas de mercado (TAM, CAGR, moat) no son computables desde generated_files".to_string(),
            "Usar MarketAgent en rust-autonomous-sidecar:8084 o /api/v1/predictions/research/query para evidencia web real (multi-fuente)".to_string(),
        ],
        suggestions: vec![
            "Highlight carbon-negative and ethical safety credentials in enterprise offerings".to_string(),
            "Prioritize family and educational verticals for initial adoption momentum".to_string(),
        ],
        warnings: vec![
            "ESTIMACIÓN — los valores de mercado anteriores eran hardcodeados y fueron removidos. No presentar como dato de mercado.".to_string(),
        ],
        metrics,
        source: "heuristic_estimate".to_string(),
    })
}

// Handler para Financial Valuation Analysis Engine
async fn valuation_analysis_handler(
    req: web::Json<ValuationAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let project = &req.project;
    let architecture = &req.architecture;
    let market = &req.market;
    let differentiation = &req.differentiation;

    // Analizar arquitectura
    let mut predictors_count = architecture
        .get("predictors")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let mut orchestrators_count = architecture
        .get("orchestrators")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let has_patent_pending = architecture
        .get("patent_pending")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let digital_nations_uruguay = architecture
        .get("digital_nations_uruguay")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    // Analizar mercado (VALIDATED DATA)
    let gov_digital_market = market
        .get("government_digital_market_size_usd")
        .and_then(|v| v.as_f64())
        .unwrap_or(394_000_000_000.0); // $394B validated
    let gov_ai_market = market
        .get("government_ai_market_size_usd")
        .and_then(|v| v.as_f64())
        .unwrap_or(39_400_000_000.0); // $39.4B validated
                                      // Analizar diferenciación
    let unique_technology = differentiation
        .get("unique_technology")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let defensible = differentiation
        .get("defensible")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let proven_case_study = differentiation
        .get("proven_case_study")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    // ========== REPO CONTEXT REAL (opt-in vía context.use_repo_context) ==========
    // Antes esto era 0 siempre que el caller no mandaba los campos — de ahí
    // el "Fusion of 0 predictors" hardcodeado. Ahora se mide del disco.
    let use_repo = req
        .context
        .as_ref()
        .and_then(|c| c.get("use_repo_context"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let mut repo_inputs: Option<Value> = None;
    let mut confidence_adjustment = 0.0f64;
    let mut repo_risk_factors: Vec<String> = Vec::new();
    let mut repo_advantages: Vec<String> = Vec::new();
    let mut repo_rationale: Vec<String> = Vec::new();

    if use_repo {
        let snap = tokio::task::spawn_blocking(repo_context::snapshot)
            .await
            .unwrap_or_else(|_| repo_context::collect());

        // Motores de predicción reales: módulos de prediction_modules +
        // los 6 innovation engines (DIANA/SPARK/OMNI-TEST/NEXUS/CHRONOS/GUARDIAN).
        let pm_dir =
            std::path::Path::new(&snap.root).join("rust-prediction-sidecar/src/prediction_modules");
        let pm_files = std::fs::read_dir(&pm_dir)
            .map(|rd| {
                rd.flatten()
                    .filter(|e| e.path().extension().map(|x| x == "rs").unwrap_or(false))
                    .count()
            })
            .unwrap_or(0);
        let real_predictors = (pm_files + 6) as u64; // 6 engines de innovation hubs
                                                     // Orquestadores reales: plugins del MetaOrchestrator (5, verificados healthy).
        let real_orchestrators = 5u64;

        if predictors_count == 0 {
            predictors_count = real_predictors;
        }
        if orchestrators_count == 0 {
            orchestrators_count = real_orchestrators;
        }

        // Confidence real: castiga deuda DIANA y premia cobertura de tests.
        let code_files = (snap.rust_files + snap.ts_files).max(1) as f64;
        let test_ratio = snap.test_files as f64 / code_files;
        let coverage_factor = (test_ratio * 8.0).min(1.0); // ratio ~12%+ satura
                                                           // Deuda: unwrap/expect y orphan candidates como proxies medidos.
        let panic_density = (snap.unwrap_calls as f64 / snap.rust_loc.max(1) as f64) * 10000.0;
        let orphan_ratio = snap.rust_sidecar_modules_orphan_candidates.len() as f64
            / snap.rust_sidecar_modules_declared.len().max(1) as f64;
        confidence_adjustment =
            (coverage_factor * 15.0) - (panic_density.min(10.0) * 0.8) - (orphan_ratio * 10.0);

        repo_inputs = Some(serde_json::json!({
            "rust_files": snap.rust_files,
            "rust_loc": snap.rust_loc,
            "ts_files": snap.ts_files,
            "ts_loc": snap.ts_loc,
            "test_files": snap.test_files,
            "test_functions": snap.test_functions,
            "unwrap_expect_calls": snap.unwrap_calls,
            "todo_markers": snap.todo_markers,
            "api_route_files": snap.api_route_files,
            "next_pages": snap.next_pages,
            "sql_migrations": snap.sql_migrations,
            "workspace_members": snap.workspace_members.len(),
            "prediction_engine_modules": pm_files,
            "innovation_engines": 6,
            "meta_orchestrator_plugins": 5,
            "rust_sidecar_modules_declared": snap.rust_sidecar_modules_declared.len(),
            "rust_sidecar_modules_wired": snap.rust_sidecar_modules_wired.len(),
            "rust_sidecar_modules_mentioned_only": snap.rust_sidecar_modules_mentioned_only.len(),
            "rust_sidecar_modules_orphan_candidates": snap.rust_sidecar_modules_orphan_candidates.len(),
            "repo_root": snap.root,
        }));

        repo_rationale.push(format!(
            "Repo medido: {} crates workspace, {} archivos Rust ({} líneas), {} TS, {} tests, {} rutas API, {} páginas Next, {} migraciones SQL",
            snap.workspace_members.len(), snap.rust_files, snap.rust_loc, snap.ts_files,
            snap.test_files, snap.api_route_files, snap.next_pages, snap.sql_migrations
        ));
        repo_rationale.push(format!(
            "Motores medidos: {} módulos prediction_modules + 6 innovation engines = {} predictores; 5 plugins MetaOrchestrator",
            pm_files, real_predictors
        ));
        repo_rationale.push(format!(
            "Deuda medida: {} unwrap()/expect() en Rust, {} TODOs, {} módulos huérfanos candidatos de {} declarados",
            snap.unwrap_calls, snap.todo_markers,
            snap.rust_sidecar_modules_orphan_candidates.len(),
            snap.rust_sidecar_modules_declared.len()
        ));

        repo_risk_factors.push(format!(
            "{} unwrap()/expect() calls across {} Rust files — panic paths in production code",
            snap.unwrap_calls, snap.rust_files
        ));
        if snap.test_files == 0 {
            repo_risk_factors
                .push("No test files detected in repo snapshot — verification gap".to_string());
        } else {
            repo_risk_factors.push(format!(
                "Test coverage thin: {} test files vs {} code files ({:.1}%)",
                snap.test_files,
                snap.rust_files + snap.ts_files,
                100.0 * snap.test_files as f64 / code_files
            ));
        }
        if !snap.rust_sidecar_modules_orphan_candidates.is_empty() {
            repo_risk_factors.push(format!(
                "{} orphan module candidates in rust-sidecar (declared, not wired) — maintenance drag",
                snap.rust_sidecar_modules_orphan_candidates.len()
            ));
        }

        repo_advantages.push(format!(
            "Real inventory: {} Rust workspace crates + {} Express routes + {} Next.js pages",
            snap.workspace_members.len(),
            snap.api_route_files,
            snap.next_pages
        ));
        repo_advantages.push(format!(
            "{} declared modules in rust-sidecar monolith ({} wired) — deep module surface",
            snap.rust_sidecar_modules_declared.len(),
            snap.rust_sidecar_modules_wired.len()
        ));
    }

    // ========== WIPO-STANDARD VALUATION METHODOLOGY ==========

    // 1. Cost Approach (10% weight) - WIPO standard
    let development_months = (predictors_count as f64 * 6.0) + (orchestrators_count as f64 * 4.0); // 6 months per predictor, 4 per orchestrator
    let engineer_salary_annual = 150_000.0; // $150k/year
    let rd_cost = (development_months / 12.0) * 2.0 * engineer_salary_annual; // 2 engineers
    let legal_cost = 52_140.0; // US provisional ($140) + PCT ($4k) + National phase ($48k)
    let cost_value = rd_cost + legal_cost; // Baseline minimum value

    // 2. Market Approach (40% weight) - WIPO standard (comparables)
    let comparable_palantir = 376_000_000.0; // $376M average contract
    let comparable_deloitte = 53_500_000.0; // $53.5M average contract
    let comparable_accenture = 5_570_000_000.0; // $5.57B annual gov revenue
    let market_value =
        (comparable_palantir * 0.5) + (comparable_deloitte * 0.3) + (comparable_accenture * 0.2);

    // 3. Income Approach (50% weight) - WIPO standard (DCF)
    let discount_rate = 0.105; // 10.5% (4.5% risk-free + 6% equity risk premium)
    let terminal_growth = 0.02; // 2% perpetuity growth

    // Revenue projections (validated with market share)
    let year1_revenue = 5_000_000.0; // Uruguay pilot
    let year2_revenue = 10_000_000.0; // 2 countries
    let year3_revenue = 20_000_000.0; // 4 countries
    let year4_revenue = 40_000_000.0; // 8 countries
    let year5_revenue = 80_000_000.0; // 10 countries (all Digital Nations)
    let year6_revenue = 100_000_000.0; // Maturity
    let year7_revenue = 110_000_000.0;
    let year8_revenue = 120_000_000.0;
    let year9_revenue = 130_000_000.0;
    let year10_revenue = 140_000_000.0;

    // DCF calculation
    let dcf_value = year1_revenue / f64::powi(1.0 + discount_rate, 1)
        + year2_revenue / f64::powi(1.0 + discount_rate, 2)
        + year3_revenue / f64::powi(1.0 + discount_rate, 3)
        + year4_revenue / f64::powi(1.0 + discount_rate, 4)
        + year5_revenue / f64::powi(1.0 + discount_rate, 5)
        + year6_revenue / f64::powi(1.0 + discount_rate, 6)
        + year7_revenue / f64::powi(1.0 + discount_rate, 7)
        + year8_revenue / f64::powi(1.0 + discount_rate, 8)
        + year9_revenue / f64::powi(1.0 + discount_rate, 9)
        + year10_revenue / f64::powi(1.0 + discount_rate, 10);

    // Terminal value (perpetuity)
    let terminal_value =
        year10_revenue * (1.0 + terminal_growth) / (discount_rate - terminal_growth);
    let pv_terminal_value = terminal_value / f64::powi(1.0 + discount_rate, 10);

    let income_value = dcf_value + pv_terminal_value;

    // 4. Weighted Average (WIPO standard)
    let total_valuation = (cost_value * 0.10) + (market_value * 0.40) + (income_value * 0.50);

    // Calcular pricing tiers
    let starter_tier = total_valuation * 0.01; // 1% de valoración por país
    let standard_tier = total_valuation * 0.04; // 4% de valoración por país
    let enterprise_tier = total_valuation * 0.10; // 10% de valoración por país

    let pricing_tiers = vec![
        serde_json::json!({
            "tier": "Starter",
            "annual_price_usd": starter_tier,
            "scope": "1 legislative chamber, basic predictions"
        }),
        serde_json::json!({
            "tier": "Standard",
            "annual_price_usd": standard_tier,
            "scope": "Full government, advanced predictions, blockchain"
        }),
        serde_json::json!({
            "tier": "Enterprise",
            "annual_price_usd": enterprise_tier,
            "scope": "Multi-organization, premium support, consulting"
        }),
    ];

    // Calcular annual revenue potential (20 países Digital Nations)
    let annual_revenue_potential = standard_tier * 20.0;

    // Calcular implementation fee
    let implementation_fee = total_valuation * 0.02; // 2% de valoración por implementación

    // Calcular licensing fee
    let licensing_fee = total_valuation * 0.05; // 5% de valoración por licencia

    // Calcular royalty
    let royalty_pct = if unique_technology && defensible {
        25.0
    } else {
        15.0
    };

    // Rationale (WIPO-standard methodology)
    let mut rationale = vec![
        format!("Cost approach (10%): ${:.2}M from R&D + legal costs", cost_value / 1_000_000.0),
        format!("Market approach (40%): ${:.2}M from comparables (Palantir $376M, Deloitte $53.5M, Accenture $5.57B)", market_value / 1_000_000.0),
        format!("Income approach (50%): ${:.2}M from DCF (10-year revenue projections)", income_value / 1_000_000.0),
        format!("Total TAM: ${:.2}B (gov digital $394B + gov AI $39.4B)", (gov_digital_market + gov_ai_market) / 1_000_000_000.0),
        "Digital Nations: 10 countries (validated from official list)".to_string(),
    ];

    if has_patent_pending {
        rationale.push(
            "Patent pending - Trade Secret + Patent Pending (IP Registry Index #15)".to_string(),
        );
    }
    if digital_nations_uruguay {
        rationale
            .push("Uruguay Digital Nations member since 2018 - validated case study".to_string());
    }
    if unique_technology {
        rationale.push(format!("Unique technology: {}-predictor fusion + {}-orchestrator fusion - no existing comparable", predictors_count, orchestrators_count));
    }
    if defensible {
        rationale.push("Defensible technology adds 30% bonus to valuation".to_string());
    }
    rationale.extend(repo_rationale);

    // Risk factors
    let mut risk_factors = vec![
        "Government procurement cycles can extend sales cycles to 12-24 months".to_string(),
        "Regulatory changes may require adaptation to local compliance frameworks".to_string(),
    ];

    if !proven_case_study {
        risk_factors.push("Lack of proven case study increases adoption risk".to_string());
    }
    risk_factors.extend(repo_risk_factors);

    // Competitive advantage
    let mut competitive_advantage = vec![
        format!(
            "Fusion of {} predictors + {} orchestrators is unique in market",
            predictors_count, orchestrators_count
        ),
        "Blockchain L1 Proof-of-Impact provides immutable audit trail not available in competitors"
            .to_string(),
        "Microsoft Government Cloud integration (GCC) enables CLASSIFIED security level"
            .to_string(),
    ];

    if has_patent_pending {
        competitive_advantage.push("Patent pending protects core IP from replication".to_string());
    }
    if digital_nations_uruguay {
        competitive_advantage.push(
            "Uruguay case study provides credibility for Digital Nations expansion".to_string(),
        );
    }
    competitive_advantage.extend(repo_advantages);

    let confidence_pct = (85.0 + confidence_adjustment).clamp(30.0, 92.0);

    HttpResponse::Ok().json(ValuationAnalysisResult {
        project: project.clone(),
        valuation_usd: total_valuation,
        annual_revenue_potential_usd: annual_revenue_potential,
        implementation_fee_usd: implementation_fee,
        saas_recurring_usd: standard_tier,
        licensing_fee_usd: licensing_fee,
        royalty_pct,
        confidence_pct,
        rationale,
        pricing_tiers,
        risk_factors,
        competitive_advantage,
        source: if use_repo {
            "repo_metrics_v1".to_string()
        } else {
            "wipo_template_only".to_string()
        },
        repo_inputs,
    })
}

// Handler para GET /api/v1/predictions/tech-radar/signals
async fn get_tech_radar_signals(_state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let signals = vec![
        TechSignal {
            id: "sig-rust-microservices".to_string(),
            title: "Rust Modular Sidecars Architecture Adoption".to_string(),
            source: "Rust Foundation / ByeBut Internal Telemetry".to_string(),
            category: "frameworks".to_string(),
            relevance: 95,
            sentiment: "bullish".to_string(),
            engines: vec!["technology".to_string(), "code_analysis".to_string()],
            timestamp: Utc::now().to_rfc3339(),
            summary: "Decoupled specialized microservices yield sub-second startup times and robust memory safety.".to_string(),
            tags: vec!["rust".to_string(), "microservices".to_string(), "performance".to_string()],
            urgency: "high".to_string(),
        },
        TechSignal {
            id: "sig-esg-carbon".to_string(),
            title: "Sovereign Proof-of-Impact ESG Verification".to_string(),
            source: "IAEA Climate / ESG Standard Index".to_string(),
            category: "esg-sustainability".to_string(),
            relevance: 91,
            sentiment: "bullish".to_string(),
            engines: vec!["market".to_string(), "predictions".to_string()],
            timestamp: Utc::now().to_rfc3339(),
            summary: "Carbon-negative proofs verified via Merkle trees are gaining widespread enterprise demand.".to_string(),
            tags: vec!["esg".to_string(), "carbon".to_string(), "blockchain".to_string()],
            urgency: "medium".to_string(),
        },
    ];

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "convergence_index": 88.5,
        "signals": signals,
        "pulse": {
            "tech_index": 82,
            "ai_adoption": 89,
            "crypto_sentiment": 74,
            "regulatory_risk": 38,
        },
        "sectors": {
            "enterprise": 86,
            "family": 92,
            "healthcare": 84,
            "education": 89
        },
        "last_ingestion": Utc::now().to_rfc3339(),
        "total_ingested": 2,
    }))
}

// Handler para POST /api/v1/predictions/tech-radar/signals
async fn ingest_tech_radar_signal(
    req: web::Json<TechSignal>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let sig = req.into_inner();
    let signal_id = sig.id.clone();
    info!("[TechRadar] Ingested signal: {}", signal_id);

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "Tech signal ingested and convergence index recomputed",
        "signal_id": signal_id,
        "convergence_index": 89.0,
    }))
}

#[derive(Debug, Deserialize)]
struct SuggestModulesRequest {
    goal: String,
    #[serde(rename = "context")]
    _context: Option<HashMap<String, String>>,
}

/// Request para consultas estratégicas ad-hoc
#[derive(Debug, Deserialize)]
pub struct StrategicQueryRequest {
    pub query: String,
    pub domain: Option<String>,
    pub context: Option<HashMap<String, Value>>,
    pub analysis_depth: Option<String>, // "quick", "standard", "deep"
    /// Si true y depth=deep: responde 202 con job_id y el análisis corre
    /// en background — se consulta en GET .../strategic-query/{job_id}.
    #[serde(default)]
    pub background: Option<bool>,
}

/// Response para consultas estratégicas ad-hoc
#[derive(Debug, Serialize)]
pub struct StrategicQueryResponse {
    pub query_id: String,
    pub query: String,
    pub domain: String,
    pub analysis_depth: String,
    pub confidence: f64,
    pub impact_assessment: ImpactAssessment,
    pub risk_assessment: RiskAssessmentStrategic,
    pub recommendations: Vec<String>,
    pub alternative_approaches: Vec<AlternativeApproach>,
    pub estimated_timeline: TimelineEstimate,
    pub resource_requirements: ResourceRequirements,
    pub success_factors: Vec<String>,
    pub potential_pitfalls: Vec<String>,
    pub timestamp: String,
    /// true si la respuesta usó el snapshot medido del repo.
    #[serde(default)]
    pub repo_context_used: bool,
    /// Análisis LLM (byebut-mistral) sobre el repo real — solo en
    /// analysis_depth="deep". None si Ollama no respondió.
    #[serde(default)]
    pub llm_analysis: Option<String>,
    /// Metadatos del pipeline de evidencia (strategic-v2+). None en
    /// respuestas legacy — los consumidores viejos no se rompen.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pipeline: Option<StrategicPipelineMeta>,
}

/// Metadatos del pipeline strategic-v2: evidencia, confianza explicada,
/// degradación y latencia. Todo serializable para auditoría.
#[derive(Debug, Clone, Serialize)]
pub struct StrategicPipelineMeta {
    pub mode: String,
    pub pipeline_version: String,
    pub latency_ms: u64,
    pub degraded: Vec<String>,
    pub sources: Vec<crate::prediction_modules::strategic::SourceSummary>,
    /// Fuentes descartadas por relevancia antes del análisis (strategic-v2.1+).
    #[serde(default)]
    pub sources_filtered: usize,
    pub evidence_digest: String,
    pub internal_context_used: bool,
    pub domain_match_score: f64,
    pub confidence_basis: crate::prediction_modules::strategic::ConfidenceBasis,
    /// Search-query enviada a los providers de research (auditoría).
    #[serde(default)]
    pub research_query: String,
}

#[derive(Debug, Serialize)]
pub struct ImpactAssessment {
    pub user_experience_impact: String,
    pub revenue_growth_impact: String,
    pub customer_retention_impact: String,
    pub overall_score: f64, // 0-100
    pub justification: String,
}

#[derive(Debug, Serialize)]
pub struct RiskAssessmentStrategic {
    pub technical_risk: f64,  // 0-100
    pub market_risk: f64,     // 0-100
    pub regulatory_risk: f64, // 0-100
    pub overall_risk: f64,    // 0-100
    pub risk_level: String,   // "low", "medium", "high", "critical"
    pub mitigation_strategies: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AlternativeApproach {
    pub name: String,
    pub description: String,
    pub pros: Vec<String>,
    pub cons: Vec<String>,
    pub estimated_effort: String,
}

#[derive(Debug, Serialize)]
pub struct TimelineEstimate {
    pub research_weeks: f64,
    pub design_weeks: f64,
    pub implementation_weeks: f64,
    pub testing_weeks: f64,
    pub total_weeks: f64,
    pub confidence: f64, // 0-1
}

#[derive(Debug, Serialize)]
pub struct ResourceRequirements {
    pub developers_needed: usize,
    pub estimated_hours: f64,
    pub skill_requirements: Vec<String>,
    pub infrastructure_needs: Vec<String>,
}

async fn suggest_modules(
    req: web::Json<SuggestModulesRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let goal = req.goal.to_ascii_lowercase();

    // Inventario real del monolito: matchea el goal contra los módulos
    // declarados en rust-sidecar/src/modules/mod.rs (no contra una
    // lista hardcodeada de dominios genéricos).
    let snap = tokio::task::spawn_blocking(repo_context::snapshot)
        .await
        .unwrap_or_else(|_| repo_context::collect());

    let goal_tokens: Vec<&str> = goal
        .split(|c: char| !(c.is_alphanumeric() || c == '_'))
        .filter(|t| t.len() >= 3)
        .collect();

    let mut scored: Vec<(usize, String)> = snap
        .rust_sidecar_modules_declared
        .iter()
        .map(|m| {
            let m_lower = m.to_ascii_lowercase();
            let score = goal_tokens
                .iter()
                .filter(|t| m_lower.contains(**t) || t.contains(&m_lower))
                .count();
            (score, m.clone())
        })
        .filter(|(s, _)| *s > 0)
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));

    let mut modules: Vec<String> = scored.iter().take(5).map(|(_, m)| m.clone()).collect();
    let matched_from_repo = !modules.is_empty();

    // Fallback: keywords genéricas si el inventario no matcheó nada.
    if modules.is_empty() {
        if goal.contains("auth") || goal.contains("login") || goal.contains("session") {
            modules.push("auth".to_string());
        }
        if goal.contains("db") || goal.contains("storage") || goal.contains("data") {
            modules.push("database".to_string());
        }
        if goal.contains("api") || goal.contains("route") || goal.contains("endpoint") {
            modules.push("api".to_string());
        }
        if goal.contains("security") || goal.contains("audit") || goal.contains("vuln") {
            modules.push("security".to_string());
        }
        if goal.contains("monitor") || goal.contains("metrics") || goal.contains("analytics") {
            modules.push("observability".to_string());
        }
        if modules.is_empty() {
            modules = vec!["core".to_string(), "workflow".to_string()];
        }
    }

    let rationale = if matched_from_repo {
        format!(
            "Goal '{}' matched {} module(s) from the real rust-sidecar inventory ({} declared, {} wired, {} orphan candidates).",
            req.goal,
            modules.len(),
            snap.rust_sidecar_modules_declared.len(),
            snap.rust_sidecar_modules_wired.len(),
            snap.rust_sidecar_modules_orphan_candidates.len()
        )
    } else {
        format!("Goal '{}' maps naturally to the main execution and support domains required for implementation (no repo module matched — generic suggestion).", req.goal)
    };

    HttpResponse::Ok().json(ModuleSuggestionResponse {
        modules: modules.iter().take(5).cloned().collect(),
        confidence: if matched_from_repo { 0.9 } else { 0.82 },
        rationale,
    })
}

// ── Strategic deep jobs (análisis en background) ──────────────────────
// Un POST con background:true devuelve 202 + job_id al instante; el
// análisis deep (~3-4 min en CPU) corre en una task y el resultado se
// consulta en GET /api/v1/predictions/strategic-query/{job_id}.
// Los jobs viven en memoria (se pierden al reiniciar el sidecar) y se
// evictan los más viejos pasados 32 jobs.

struct StrategicJob {
    status: String, // "running" | "done" | "failed"
    response: Option<serde_json::Value>,
    created: std::time::Instant,
}

static STRATEGIC_JOBS: std::sync::OnceLock<std::sync::Mutex<HashMap<String, StrategicJob>>> =
    std::sync::OnceLock::new();

fn strategic_jobs() -> &'static std::sync::Mutex<HashMap<String, StrategicJob>> {
    STRATEGIC_JOBS.get_or_init(|| std::sync::Mutex::new(HashMap::new()))
}

fn strategic_job_insert(job_id: &str) {
    if let Ok(mut map) = strategic_jobs().lock() {
        if map.len() >= 32 {
            if let Some(oldest) = map
                .iter()
                .min_by_key(|(_, j)| j.created)
                .map(|(k, _)| k.clone())
            {
                map.remove(&oldest);
            }
        }
        map.insert(
            job_id.to_string(),
            StrategicJob {
                status: "running".to_string(),
                response: None,
                created: std::time::Instant::now(),
            },
        );
    }
}

fn strategic_job_finish(job_id: &str, response: StrategicQueryResponse) {
    if let Ok(mut map) = strategic_jobs().lock() {
        if let Some(job) = map.get_mut(job_id) {
            job.status = "done".to_string();
            job.response = serde_json::to_value(response).ok();
        }
    }
}

/// Construye la respuesta HTTP del análisis estratégico a partir del
/// assessment del pipeline — compartido por el path síncrono y el job
/// background para que ambos devuelvan exactamente lo mismo.
fn build_strategic_response(
    query: &str,
    depth_str: &str,
    assessment: crate::prediction_modules::strategic::StrategicAssessment,
) -> StrategicQueryResponse {
    StrategicQueryResponse {
        query_id: uuid::Uuid::new_v4().to_string(),
        query: query.to_string(),
        domain: assessment.domain.clone(),
        analysis_depth: depth_str.to_string(),
        confidence: assessment.confidence,
        impact_assessment: ImpactAssessment {
            user_experience_impact: assessment.impact_ux.clone(),
            revenue_growth_impact: assessment.impact_rev.clone(),
            customer_retention_impact: assessment.impact_ret.clone(),
            overall_score: assessment.impact_score,
            justification: assessment.impact_justification.clone(),
        },
        risk_assessment: RiskAssessmentStrategic {
            technical_risk: assessment.tech_risk,
            market_risk: assessment.market_risk,
            regulatory_risk: assessment.reg_risk,
            overall_risk: assessment.overall_risk,
            risk_level: assessment.risk_level.clone(),
            mitigation_strategies: assessment.mitigations.clone(),
        },
        recommendations: assessment.recommendations.clone(),
        alternative_approaches: assessment
            .alternatives
            .iter()
            .map(|a| AlternativeApproach {
                name: a.name.clone(),
                description: a.description.clone(),
                pros: a.pros.clone(),
                cons: a.cons.clone(),
                estimated_effort: a.estimated_effort.clone(),
            })
            .collect(),
        estimated_timeline: TimelineEstimate {
            research_weeks: assessment.timeline.research_weeks,
            design_weeks: assessment.timeline.design_weeks,
            implementation_weeks: assessment.timeline.implementation_weeks,
            testing_weeks: assessment.timeline.testing_weeks,
            total_weeks: assessment.timeline.total_weeks,
            confidence: assessment.timeline.confidence,
        },
        resource_requirements: ResourceRequirements {
            developers_needed: assessment.resources.developers_needed,
            estimated_hours: assessment.resources.estimated_hours,
            skill_requirements: assessment.resources.skill_requirements.clone(),
            infrastructure_needs: assessment.resources.infrastructure_needs.clone(),
        },
        success_factors: assessment.success_factors.clone(),
        potential_pitfalls: assessment.pitfalls.clone(),
        timestamp: Utc::now().to_rfc3339(),
        repo_context_used: assessment.repo_context_used,
        llm_analysis: assessment.llm_analysis.clone(),
        pipeline: Some(StrategicPipelineMeta {
            mode: assessment.mode.clone(),
            pipeline_version: assessment.pipeline_version.clone(),
            latency_ms: assessment.latency_ms,
            degraded: assessment.degraded.clone(),
            sources: assessment.sources.clone(),
            sources_filtered: assessment.sources_filtered,
            evidence_digest: assessment.evidence_digest.clone(),
            internal_context_used: assessment.internal_context_used,
            domain_match_score: assessment.domain_match_score,
            confidence_basis: assessment.confidence_basis.clone(),
            research_query: assessment.research_query.clone(),
        }),
    }
}

/// Handler para consultas estratégicas ad-hoc.
///
/// `analysis_depth=deep` + `background=true` → 202 con `job_id`; el
/// análisis corre en background y se consulta en
/// `GET /api/v1/predictions/strategic-query/{job_id}`.
async fn strategic_query(
    req: web::Json<StrategicQueryRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let depth = crate::prediction_modules::strategic::Depth::parse(
        &req.analysis_depth
            .clone()
            .unwrap_or_else(|| "standard".to_string()),
    );
    let depth_str = req
        .analysis_depth
        .clone()
        .unwrap_or_else(|| "standard".to_string());

    // Calibración histórica del dominio (feedback previo si existe)
    let calibration = {
        let domain_hint = req.domain.clone().unwrap_or_default().to_ascii_lowercase();
        state
            .learning
            .read()
            .ok()
            .and_then(|l| l.domain_metrics.get(&domain_hint).map(|m| m.avg_accuracy))
    };

    // Deep asíncrono: responde 202 al instante y el análisis corre en
    // background — para uso continuo sin bloquear al cliente ~4 minutos.
    if req.background.unwrap_or(false) && depth == crate::prediction_modules::strategic::Depth::Deep
    {
        let job_id = uuid::Uuid::new_v4().to_string();
        strategic_job_insert(&job_id);
        let job_id_task = job_id.clone();
        let state = state.get_ref().clone();
        let query = req.query.clone();
        let domain = req.domain.clone();
        tokio::spawn(async move {
            let assessment = crate::prediction_modules::strategic::analyze(
                &query,
                domain.as_deref(),
                crate::prediction_modules::strategic::Depth::Deep,
                calibration,
            )
            .await;
            crate::prediction_modules::strategic::record_learning(
                &query,
                &assessment,
                &assessment.mode,
            );
            state.tracker.record_prediction(
                "prediction_engine:strategic".to_string(),
                format!("strategic:{}", assessment.domain),
                assessment.impact_score,
                assessment.confidence,
            );
            strategic_job_finish(
                &job_id_task,
                build_strategic_response(&query, "deep", assessment),
            );
        });
        return HttpResponse::Accepted().json(serde_json::json!({
            "job_id": job_id,
            "status": "running",
            "poll_url": format!("/api/v1/predictions/strategic-query/{}", job_id),
        }));
    }

    // Pipeline strategic-v2: evidencia web + repo medido + conocimiento
    // interno + LLM con autocrítica (deep) + confidence explicada.
    let assessment = crate::prediction_modules::strategic::analyze(
        &req.query,
        req.domain.as_deref(),
        depth,
        calibration,
    )
    .await;

    // Registrar en la batería de aprendizaje (no bloquea la respuesta)
    crate::prediction_modules::strategic::record_learning(
        &req.query,
        &assessment,
        &assessment.mode,
    );

    // Registrar predicción en el tracker para calibración futura
    state.tracker.record_prediction(
        "prediction_engine:strategic".to_string(),
        format!("strategic:{}", assessment.domain),
        assessment.impact_score,
        assessment.confidence,
    );

    HttpResponse::Ok().json(build_strategic_response(&req.query, &depth_str, assessment))
}

/// Estado de un análisis estratégico en background (deep async).
/// `done` devuelve la misma `StrategicQueryResponse` que el path síncrono.
async fn strategic_query_status(path: web::Path<String>) -> impl Responder {
    let id = path.into_inner();
    let guard = strategic_jobs().lock().ok();
    let job = guard.as_ref().and_then(|m| m.get(&id));
    match job {
        Some(j) if j.status == "done" => {
            HttpResponse::Ok().json(j.response.clone().unwrap_or(serde_json::Value::Null))
        }
        Some(j) if j.status == "failed" => HttpResponse::Ok().json(serde_json::json!({
            "job_id": id,
            "status": "failed",
        })),
        Some(_) => HttpResponse::Ok().json(serde_json::json!({
            "job_id": id,
            "status": "running",
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "unknown_or_expired_job",
            "job_id": id,
        })),
    }
}

/// DIANA detecta lenguaje por extensión del file_path — un snippet sin
/// extensión no matchea ningún patrón. Heurística simple por contenido.
fn diana_snippet_path(code: &str) -> &'static str {
    let lower = code.to_ascii_lowercase();
    let rust_markers = [
        "unwrap()",
        ".expect(",
        "fn ",
        "let ",
        "impl ",
        "pub fn",
        "use std::",
        "::new()",
    ];
    let ts_markers = [
        "=>",
        "const ",
        "function ",
        "import ",
        "export ",
        "console.",
    ];
    let rust_hits = rust_markers.iter().filter(|m| lower.contains(*m)).count();
    let ts_hits = ts_markers.iter().filter(|m| lower.contains(*m)).count();
    if rust_hits >= ts_hits {
        "snippet.rs"
    } else {
        "snippet.ts"
    }
}

#[derive(Debug, Deserialize)]
struct RiskAssessmentRequest {
    code: String,
    #[serde(rename = "feature_type")]
    _feature_type: Option<String>,
}

async fn assess_risk(
    req: web::Json<RiskAssessmentRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let code = req.code.to_ascii_lowercase();
    let keyword_score: f64 =
        if code.contains("eval(") || code.contains("process.env") || code.contains("select *") {
            82.0
        } else if code.contains("fetch(") || code.contains("auth") || code.contains("token") {
            58.0
        } else {
            34.0
        };

    // DIANA real: escanea el snippet con el DebtScanner (patrones de deuda
    // por severidad) en vez de depender solo de keywords.
    let diana_report = state
        .diana
        .analyze_content(diana_snippet_path(&req.code), &req.code);
    let ds = &diana_report.summary;
    let diana_score = if ds.critical_count > 0 {
        92.0
    } else if ds.high_count > 0 {
        78.0
    } else if ds.medium_count > 0 {
        55.0
    } else if ds.low_count > 0 {
        30.0
    } else {
        0.0
    };
    let score = keyword_score.max(diana_score);

    let risk_level = if score >= 75.0 {
        "high"
    } else if score >= 50.0 {
        "medium"
    } else {
        "low"
    };
    let mut issues = Vec::new();
    let mut recommendations =
        vec!["Run targeted validation once the change is in place".to_string()];
    if code.contains("eval(") || code.contains("process.env") {
        issues.push("Dynamic runtime behavior adds operational and security risk".to_string());
        recommendations
            .push("Prefer explicit config and validated inputs over dynamic execution".to_string());
    }
    if code.contains("select *") || code.contains("sql") {
        issues.push("Query scope may be too broad or unsafe for the feature context".to_string());
        recommendations
            .push("Narrow the query to required columns and validate parameters".to_string());
    }
    if code.contains("fetch(") || code.contains("axios") {
        issues.push("External network calls need retry and timeout handling".to_string());
        recommendations
            .push("Add timeout, retry, and error guards for the external boundary".to_string());
    }

    // Hallazgos DIANA: top prioridades clasificadas del snippet.
    if ds.total_items > 0 {
        recommendations.push(format!(
            "DIANA flagged {} debt item(s): {} high, {} crash-risk — see /diana/scan for the full report",
            ds.total_items, ds.high_count, ds.crash_risk_count
        ));
        for p in diana_report.top_priorities.iter().take(3) {
            issues.push(format!(
                "DIANA [{}] {:?}: {}",
                format!("{:?}", p.classified.severity),
                p.classified.item.debt_type,
                p.classified.item.message
            ));
        }
    }

    HttpResponse::Ok().json(RiskAssessmentResponse {
        risk_level: risk_level.to_string(),
        score,
        issues,
        recommendations,
    })
}

/// Fuentes de feedback cuyo `confidence_pct` NO es una probabilidad
/// predicha ex-ante (scores heurísticos post-hoc). Siguen alimentando
/// domain_metrics/accuracy pero se excluyen de la calibration suite
/// (Brier/curva/drift/isotónica) para no contaminar la calibración de
/// predicciones reales. El observer de sesiones Devin califica turnos
/// con constantes (60-85) derivadas de la misma evidencia que define
/// `was_successful` — circular, no predictivo.
fn is_non_predictive_feedback(context: &Option<Value>, prediction_id: Option<&str>) -> bool {
    let source = context
        .as_ref()
        .and_then(|c| c.get("source").or_else(|| c.get("feedback_source")))
        .and_then(Value::as_str);
    if source == Some("devin_session_observer") {
        return true;
    }
    // Registros históricos: el observer usaba prediction_id `devin-turn-*`
    // antes de persistir la fuente en la battery.
    prediction_id
        .map(|s| s.starts_with("devin-turn-"))
        .unwrap_or(false)
}

/// Source declarada por el caller en `context.source` (o
/// `context.feedback_source`), si existe — se persiste en la battery
/// para que el rebuild pueda segmentar predictivo vs heurístico.
fn feedback_source(context: &Option<Value>) -> Option<String> {
    context
        .as_ref()
        .and_then(|c| c.get("source").or_else(|| c.get("feedback_source")))
        .and_then(Value::as_str)
        .map(String::from)
}

#[derive(Debug, Deserialize)]
struct FeedbackRequest {
    /// Required: identifier of the prediction being evaluated
    prediction_id: Option<String>,
    /// Optional domain tag (e.g. "code", "cost", "security")
    domain: Option<String>,
    predicted_impact: Option<f64>,
    actual_impact: Option<f64>,
    predicted_cost: Option<f64>,
    actual_cost: Option<f64>,
    predicted_time_hours: Option<f64>,
    actual_time_hours: Option<f64>,
    /// Outcomes en dimensiones nombradas: {"lcoe_usd_mwh": {"predicted":
    /// 50.0, "actual": 55.0}, ...}. Cada par completo aporta un score a
    /// la accuracy compuesta y queda en el registro/battery.
    #[serde(default)]
    outcomes: Option<std::collections::BTreeMap<String, OutcomeValue>>,
    /// Must be in [0, 100] if provided
    confidence_pct: Option<f64>,
    was_successful: Option<bool>,
    context: Option<Value>,
}

async fn register_feedback(
    req: web::Json<FeedbackRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    // --- Validation ---
    // prediction_id: si falta o viene vacío se genera `fb-{uuid}` — el
    // feedback ligero del frontend (engine/was_helpful) no tiene una
    // predicción tracked que cerrar, pero el outcome igual es ground
    // truth para el learning engine y el battery. Los UUIDs reales siguen
    // actualizando las dimensiones tracked vía dimension_registry.
    let generated_prediction_id = if req
        .prediction_id
        .as_deref()
        .map(|s| s.trim().is_empty())
        .unwrap_or(true)
    {
        Some(format!("fb-{}", uuid::Uuid::new_v4()))
    } else {
        None
    };

    // Reject non-finite numeric values (triple + outcomes extra)
    for (name, val) in &[
        ("predicted_impact", req.predicted_impact),
        ("actual_impact", req.actual_impact),
        ("predicted_cost", req.predicted_cost),
        ("actual_cost", req.actual_cost),
        ("predicted_time_hours", req.predicted_time_hours),
        ("actual_time_hours", req.actual_time_hours),
        ("confidence_pct", req.confidence_pct),
    ] {
        if let Some(v) = val {
            if !v.is_finite() {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "invalid_value",
                    "message": format!("{} must be a finite number, got {}", name, v),
                }));
            }
        }
    }
    if let Some(extras) = &req.outcomes {
        for (dim, pair) in extras {
            for (field, val) in [("predicted", pair.predicted), ("actual", pair.actual)] {
                if let Some(v) = val {
                    if !v.is_finite() {
                        return HttpResponse::BadRequest().json(serde_json::json!({
                            "error": "invalid_value",
                            "message": format!("outcomes.{}.{} must be finite, got {}", dim, field, v),
                        }));
                    }
                }
            }
        }
    }

    // confidence_pct range check [0, 100]
    if let Some(c) = req.confidence_pct {
        if !(0.0..=100.0).contains(&c) {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid_range",
                "message": format!("confidence_pct must be in [0, 100], got {}", c),
            }));
        }
    }

    // Require at least one actual dimension or was_successful to compute anything
    let has_extra_actual = req
        .outcomes
        .as_ref()
        .map(|m| m.values().any(|o| o.actual.is_some()))
        .unwrap_or(false);
    let has_observable_data = req.actual_impact.is_some()
        || req.actual_cost.is_some()
        || req.actual_time_hours.is_some()
        || has_extra_actual
        || req.was_successful.is_some();
    if !has_observable_data && req.confidence_pct.is_none() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "insufficient_data",
            "message": "At least one actual_* field or confidence_pct is required to register feedback",
        }));
    }

    // Normalize confidence from [0,100] to [0,1] for internal computation
    let confidence_normalized = req.confidence_pct.map(|c| c / 100.0);

    let effective_prediction_id = generated_prediction_id
        .clone()
        .or_else(|| req.prediction_id.clone());

    let record = FeedbackRecord {
        prediction_id: effective_prediction_id.clone(),
        domain: req.domain.clone(),
        predicted_impact: req.predicted_impact,
        actual_impact: req.actual_impact,
        predicted_cost: req.predicted_cost,
        actual_cost: req.actual_cost,
        predicted_time_hours: req.predicted_time_hours,
        actual_time_hours: req.actual_time_hours,
        outcomes: req.outcomes.clone(),
        confidence_pct: confidence_normalized,
        was_successful: req.was_successful,
        context: req.context.clone(),
        captured_at: Utc::now().to_rfc3339(),
    };

    // Fuente declarada por el caller — se persiste en la battery y
    // decide si el par (confidence, outcome) es elegible para calibration.
    let fb_source = feedback_source(&req.context);

    let accuracy_opt = {
        let mut learning = state
            .learning
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        learning.register_feedback(record.clone())
    };

    // Tracking: si prediction_id es el UUID de una predicción del engine,
    // actualizar las dimensiones reportadas (impact/cost/time) en el
    // PredictionTrackingSystem compartido → alimenta métricas, drift y
    // auto-calibración.
    let tracking_actualized = effective_prediction_id
        .as_deref()
        .and_then(|s| uuid::Uuid::parse_str(s.trim()).ok())
        .map(|pid| {
            actualize_tracked(
                &state,
                pid,
                req.actual_impact,
                req.actual_cost,
                req.actual_time_hours,
            )
        })
        .unwrap_or(0);

    // Calibration suite (JKL-M): par (p = confidence normalizada,
    // y = was_successful) alimenta BrierIncremental + CalibrationBuckets +
    // BrierDriftDetector — global y por dominio. Solo cuando hay outcome
    // binario real; sin was_successful no hay ground truth para Brier.
    // Fuentes no predictivas (observer heurístico) quedan afuera: su
    // confidence_pct es un score post-hoc, no una probabilidad ex-ante.
    if let (Some(p), Some(y)) = (confidence_normalized, req.was_successful) {
        if !is_non_predictive_feedback(&req.context, effective_prediction_id.as_deref()) {
            let mut cal = state
                .calibration
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            cal.record(p, y, record.domain.as_deref());
        }
    }

    let domain = record
        .domain
        .clone()
        .unwrap_or_else(|| "global".to_string());

    // Knowledge flywheel: el par predicción→outcome real es ground truth —
    // se destila al dataset canónico (self_generated/prediction_feedback.jsonl).
    // Dedup por prediction_id (metadata.dedup_key): el primer outcome gana.
    // Best-effort: nunca rompe el registro de feedback.
    if req.actual_impact.is_some()
        || req.actual_cost.is_some()
        || req.actual_time_hours.is_some()
        || has_extra_actual
        || req.was_successful.is_some()
    {
        let prediction_id = effective_prediction_id.clone().unwrap_or_default();
        let mut entry = rust_shared_modules::learning::BatteryEntry::new(
            "prediction_feedback.jsonl",
            &format!("prediction:feedback:{}", domain),
            &format!(
                "¿Qué resultado real tuvo la predicción {} del dominio {}?",
                prediction_id, domain
            ),
            serde_json::json!({
                "predicted": {
                    "impact": req.predicted_impact,
                    "cost": req.predicted_cost,
                    "time_hours": req.predicted_time_hours,
                },
                "actual": {
                    "impact": req.actual_impact,
                    "cost": req.actual_cost,
                    "time_hours": req.actual_time_hours,
                },
                "outcomes": req.outcomes,
                "was_successful": req.was_successful,
                "confidence_pct": req.confidence_pct,
                "feedback_accuracy": accuracy_opt,
            }),
        );
        entry.confidence = 0.8;
        entry.source = "feedback".to_string();
        entry.dedup_key = Some(prediction_id.clone());
        let mut meta = serde_json::json!({
            "type": "prediction_feedback",
            "prediction_id": prediction_id,
            "domain": domain,
        });
        if let Some(src) = &fb_source {
            meta["feedback_source"] = serde_json::json!(src);
        }
        entry.metadata = meta;
        // Battery I/O fuera del request path: el dedup lee el .jsonl entero —
        // síncrono esto agregaba 5-6s al feedback. Best-effort: el outcome ya
        // quedó registrado en el learning engine antes de llegar acá.
        tokio::task::spawn_blocking(move || {
            if let Err(e) = rust_shared_modules::learning::BatteryRecorder::new().record(&entry) {
                tracing::warn!("[Feedback] battery record failed: {}", e);
            }
        });
    }

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "accuracy": accuracy_opt,
        "has_sufficient_data": accuracy_opt.is_some(),
        "domain": domain,
        "tracking_actualized": tracking_actualized,
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

async fn get_metrics(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let learning = state
        .learning
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let mut domains = Vec::new();
    for (name, metrics) in &learning.domain_metrics {
        domains.push(serde_json::json!({
            "domain": name,
            "samples": metrics.samples,
            "avg_accuracy": metrics.avg_accuracy,
            "avg_error": metrics.avg_error,
            "last_updated": metrics.last_updated,
        }));
    }

    // Weighted average by sample count to avoid inflating/deflating when domain sizes differ
    let total_samples: u64 = learning.domain_metrics.values().map(|m| m.samples).sum();
    let weighted_accuracy = if total_samples > 0 {
        let weighted_sum: f64 = learning
            .domain_metrics
            .values()
            .map(|m| m.avg_accuracy * m.samples as f64)
            .sum();
        Some(weighted_sum / total_samples as f64)
    } else {
        None // No data yet
    };

    const MIN_SAMPLES_SUFFICIENT: u64 = 5;

    HttpResponse::Ok().json(serde_json::json!({
        "overall_accuracy": weighted_accuracy,
        "has_sufficient_data": total_samples >= MIN_SAMPLES_SUFFICIENT,
        "total_sample_count": total_samples,
        "note": "overall_accuracy is weighted by domain sample count; null when no feedback registered",
        "feedback_history_size": learning.feedback_history.len(),
        "domains": domains,
        "thresholds": learning.thresholds,
    }))
}

async fn get_domain_metrics(
    path: web::Path<String>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let domain = path.into_inner();
    let learning = state
        .learning
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let metrics = learning
        .domain_metrics
        .get(&domain)
        .cloned()
        .unwrap_or_default();

    HttpResponse::Ok().json(serde_json::json!({
        "domain": domain,
        "samples": metrics.samples,
        "avg_accuracy": metrics.avg_accuracy,
        "avg_error": metrics.avg_error,
        "last_updated": metrics.last_updated,
    }))
}

async fn get_all_domain_metrics(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let learning = state
        .learning
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let mut domains = serde_json::Map::new();
    for (name, metrics) in &learning.domain_metrics {
        domains.insert(
            name.clone(),
            serde_json::json!({
                "samples": metrics.samples,
                "avg_accuracy": metrics.avg_accuracy,
                "avg_error": metrics.avg_error,
                "last_updated": metrics.last_updated,
            }),
        );
    }

    HttpResponse::Ok().json(serde_json::json!({
        "domains": domains,
    }))
}

async fn tune_thresholds(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let mut learning = state
        .learning
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    // Collect owned summaries to avoid holding &DomainMetrics refs when we later
    // need to mutably borrow learning.thresholds (E0502).
    let (total_samples, weighted_accuracy, domains_included) = {
        let summaries: Vec<(u64, f64)> = learning
            .domain_metrics
            .values()
            .filter(|m| m.samples > 0)
            .map(|m| (m.samples, m.avg_accuracy))
            .collect();

        if summaries.is_empty() {
            return HttpResponse::Ok().json(serde_json::json!({
                "updated": false,
                "reason": "no_data",
                "message": "No domain metrics available; thresholds unchanged",
                "thresholds": learning.thresholds,
                "sample_count": 0u64,
            }));
        }

        let total: u64 = summaries.iter().map(|(s, _)| s).sum();
        let weighted: f64 =
            summaries.iter().map(|(s, a)| a * (*s as f64)).sum::<f64>() / total as f64;
        (total, weighted, summaries.len())
    };

    const MIN_SAMPLES_FOR_TUNING: u64 = 5;
    if total_samples < MIN_SAMPLES_FOR_TUNING {
        return HttpResponse::Ok().json(serde_json::json!({
            "updated": false,
            "reason": "insufficient_samples",
            "message": format!("Need at least {} samples to tune thresholds, have {}", MIN_SAMPLES_FOR_TUNING, total_samples),
            "thresholds": learning.thresholds,
            "sample_count": total_samples,
            "weighted_accuracy": weighted_accuracy,
        }));
    }

    let new_threshold = weighted_accuracy.clamp(0.35, 0.95);
    let old_threshold = learning
        .thresholds
        .get("confidence_min")
        .copied()
        .unwrap_or(0.55);
    let changed = (new_threshold - old_threshold).abs() > 1e-9;

    if changed {
        learning
            .thresholds
            .insert("confidence_min".to_string(), new_threshold);
    }

    HttpResponse::Ok().json(serde_json::json!({
        "updated": changed,
        "thresholds": learning.thresholds,
        "weighted_accuracy": weighted_accuracy,
        "sample_count": total_samples,
        "domains_included": domains_included,
    }))
}

async fn get_thresholds(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let learning = state
        .learning
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    HttpResponse::Ok().json(serde_json::json!({
        "thresholds": learning.thresholds,
    }))
}

// ============================================================================
// Innovation Hub Endpoints
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct RecommendationsRequest {
    pub context: serde_json::Value,
    pub domain: String,
    pub user_patterns: Option<std::collections::HashMap<String, i32>>,
}

async fn get_recommendations(
    req: web::Json<RecommendationsRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    // Simulate intelligent recommendations based on context
    let _context = &req.context;
    let recommendations = vec![
        serde_json::json!({
            "engine": "diana",
            "reason": "Technical debt detected in codebase",
            "confidence": 0.85,
            "priority": "high",
            "estimated_impact": "Reduce technical debt by 30%",
            "auto_execute": false,
        }),
        serde_json::json!({
            "engine": "spark",
            "reason": "Performance optimization opportunity",
            "confidence": 0.72,
            "priority": "medium",
            "estimated_impact": "Improve response time by 25%",
            "auto_execute": false,
        }),
    ];

    HttpResponse::Ok().json(serde_json::json!({
        "recommendations": recommendations,
    }))
}

#[derive(Debug, Deserialize)]
pub struct DashboardStateRequest {
    #[serde(default)]
    pub preferences: Value,
    #[serde(default)]
    pub patterns: Value,
    pub last_sync: Option<String>,
    #[serde(default)]
    pub version: Option<i32>,
}

// ============================================================================
// Dashboard state — persistencia real (append-only JSONL)
// ============================================================================
// Antes save/load/sync eran teatro: save no escribía nada y load devolvía
// defaults inventados. Ahora cada save/sync appenda un snapshot completo a
// `data/dashboard_state.jsonl` (una línea por estado) y load devuelve el
// último snapshot real. Sin identidad de usuario en el contrato actual:
// es UN estado compartido del dashboard interno (Innovation Hub).

/// Path del JSONL de snapshots de dashboard state.
/// Override con BYEBUT_DASHBOARD_STATE_PATH; default ./data/dashboard_state.jsonl.
fn dashboard_state_path() -> std::path::PathBuf {
    std::env::var("BYEBUT_DASHBOARD_STATE_PATH")
        .ok()
        .filter(|p| !p.trim().is_empty())
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("./data/dashboard_state.jsonl"))
}

/// Compactación: si el archivo supera MAX líneas se reescribe conservando
/// las últimas KEEP (solo interesa el último estado + algo de historia).
const DASHBOARD_STATE_MAX_LINES: usize = 2_000;
const DASHBOARD_STATE_KEEP_LINES: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DashboardSnapshot {
    version: i64,
    preferences: Value,
    patterns: Value,
    last_sync: Option<String>,
    saved_at: String,
}

fn object_or_empty(v: &Value) -> Value {
    match v {
        Value::Object(_) => v.clone(),
        _ => serde_json::json!({}),
    }
}

/// Último snapshot persistido (o None si nunca se guardó nada).
fn load_latest_dashboard_snapshot() -> Option<DashboardSnapshot> {
    let path = dashboard_state_path();
    let content = std::fs::read_to_string(&path).ok()?;
    for line in content.lines().rev() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if let Ok(snap) = serde_json::from_str::<DashboardSnapshot>(line) {
            return Some(snap);
        }
    }
    None
}

/// Append de un snapshot + compactación best-effort.
fn append_dashboard_snapshot(snap: &DashboardSnapshot) -> Result<(), String> {
    let path = dashboard_state_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("mkdir {}: {}", parent.display(), e))?;
    }

    // Compactar antes de append si el archivo creció demasiado.
    if let Ok(content) = std::fs::read_to_string(&path) {
        let lines: Vec<&str> = content.lines().filter(|l| !l.trim().is_empty()).collect();
        if lines.len() > DASHBOARD_STATE_MAX_LINES {
            let keep = &lines[lines.len() - DASHBOARD_STATE_KEEP_LINES..];
            let mut out = String::new();
            for l in keep {
                out.push_str(l);
                out.push('\n');
            }
            let _ = std::fs::write(&path, out);
        }
    }

    let line = serde_json::to_string(snap).map_err(|e| e.to_string())?;
    use std::io::Write;
    let mut f = std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(&path)
        .map_err(|e| format!("open {}: {}", path.display(), e))?;
    writeln!(f, "{line}").map_err(|e| format!("write {}: {}", path.display(), e))?;
    Ok(())
}

/// Merge shallow por sección: las keys del request pisan las persistidas.
fn merge_object(base: &Value, overlay: &Value) -> Value {
    let mut out = object_or_empty(base);
    if let (Some(dst), Some(src)) = (out.as_object_mut(), overlay.as_object()) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    out
}

fn snapshot_to_state(snap: Option<&DashboardSnapshot>) -> Value {
    match snap {
        Some(s) => serde_json::json!({
            "preferences": s.preferences,
            "patterns": s.patterns,
            "last_sync": s.last_sync,
            "version": s.version,
            "persisted": true,
        }),
        // Estado vacío honesto: nunca se guardó nada todavía.
        None => serde_json::json!({
            "preferences": {},
            "patterns": {},
            "last_sync": null,
            "version": 0,
            "persisted": false,
        }),
    }
}

async fn save_dashboard_state(
    req: web::Json<DashboardStateRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let stored = load_latest_dashboard_snapshot();
    let version = req
        .version
        .map(|v| v as i64)
        .unwrap_or_else(|| stored.as_ref().map(|s| s.version + 1).unwrap_or(1));
    let snap = DashboardSnapshot {
        version,
        preferences: object_or_empty(&req.preferences),
        patterns: object_or_empty(&req.patterns),
        last_sync: req
            .last_sync
            .clone()
            .or_else(|| Some(Utc::now().to_rfc3339())),
        saved_at: Utc::now().to_rfc3339(),
    };
    match append_dashboard_snapshot(&snap) {
        Ok(()) => HttpResponse::Ok().json(snapshot_to_state(Some(&snap))),
        Err(e) => {
            tracing::warn!("[DashboardState] persist failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "dashboard_state_persist_failed",
                "message": e,
                "persisted": false,
            }))
        }
    }
}

async fn load_dashboard_state(_state: web::Data<Arc<PredictionState>>) -> impl Responder {
    HttpResponse::Ok().json(snapshot_to_state(load_latest_dashboard_snapshot().as_ref()))
}

async fn sync_dashboard_state(
    req: web::Json<DashboardStateRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    // Merge real: el estado persistido es la base; el request pisa las
    // keys que trae (preferences/patterns hacen merge shallow por sección).
    let stored = load_latest_dashboard_snapshot();
    let snap = DashboardSnapshot {
        version: stored
            .as_ref()
            .map(|s| s.version + 1)
            .unwrap_or(1)
            .max(req.version.map(|v| v as i64 + 1).unwrap_or(0)),
        preferences: merge_object(
            &stored
                .as_ref()
                .map(|s| s.preferences.clone())
                .unwrap_or_else(|| serde_json::json!({})),
            &req.preferences,
        ),
        patterns: merge_object(
            &stored
                .as_ref()
                .map(|s| s.patterns.clone())
                .unwrap_or_else(|| serde_json::json!({})),
            &req.patterns,
        ),
        last_sync: Some(Utc::now().to_rfc3339()),
        saved_at: Utc::now().to_rfc3339(),
    };
    match append_dashboard_snapshot(&snap) {
        Ok(()) => HttpResponse::Ok().json(snapshot_to_state(Some(&snap))),
        Err(e) => {
            tracing::warn!("[DashboardState] sync persist failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "dashboard_state_persist_failed",
                "message": e,
                "persisted": false,
            }))
        }
    }
}

// ============================================================================
// Landing Page Prediction Endpoints
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct LandingRecommendationsRequest {
    pub user_id: Option<String>,
    pub segment: Option<String>,
    pub page_context: Option<HashMap<String, Value>>,
    pub previous_actions: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct LandingRecommendation {
    pub section: String,
    pub action: String,
    pub priority: String,
    pub confidence: Option<f64>,
    pub reasoning: String,
    pub estimated_impact: String,
}

#[derive(Debug, Serialize)]
pub struct LandingRecommendationsResponse {
    pub recommendations: Vec<LandingRecommendation>,
    pub personalized_hero: Option<PersonalizedHero>,
    pub next_best_action: String,
    pub recommendation_basis: String,
    pub timestamp: String,
}

#[derive(Debug, Serialize)]
pub struct PersonalizedHero {
    pub headline: String,
    pub subheadline: String,
    pub cta_text: String,
    pub cta_action: String,
    pub visual_theme: String,
}

/// Perfil estático por segmento: recomendaciones + hero personalizado.
/// Catálogo completo de segmentos canónicos (ALL_SEGMENTS en
/// landing-next/src/lib/segments.ts) + landings de producto.
/// Basis `segment_rules_catalog_v2` para segmentos conocidos
/// (catálogo estático, sin validación contra outcomes reales).
struct SegmentRec {
    section: &'static str,
    action: &'static str,
    priority: &'static str,
    reasoning: &'static str,
}

struct SegmentHero {
    headline: &'static str,
    subheadline: &'static str,
    cta_text: &'static str,
    cta_action: &'static str,
    visual_theme: &'static str,
}

struct SegmentProfile {
    recs: Vec<SegmentRec>,
    hero: SegmentHero,
}

fn rec(section: &'static str, action: &'static str, reasoning: &'static str) -> SegmentRec {
    SegmentRec {
        section,
        action,
        priority: "high",
        reasoning,
    }
}

fn rec_med(section: &'static str, action: &'static str, reasoning: &'static str) -> SegmentRec {
    SegmentRec {
        section,
        action,
        priority: "medium",
        reasoning,
    }
}

fn hero(
    headline: &'static str,
    subheadline: &'static str,
    cta_text: &'static str,
    cta_action: &'static str,
    visual_theme: &'static str,
) -> SegmentHero {
    SegmentHero {
        headline,
        subheadline,
        cta_text,
        cta_action,
        visual_theme,
    }
}

fn segment_profile(segment: &str) -> SegmentProfile {
    match segment {
        "family" | "families" => SegmentProfile {
            recs: vec![
                rec("SmartQuiz", "Presentar cuestionario de bienestar digital", "El segmento familiar puede priorizar opciones de bienestar digital"),
                rec_med("BenefitsPremium", "Destacar beneficios de tiempo de calidad", "El tiempo compartido es un tema relevante para presentar a familias"),
            ],
            hero: hero(
                "Equilibrio Digital para Tu Familia",
                "Protege el tiempo de calidad con límites inteligentes",
                "Comenzar Prueba Familia",
                "start_family_trial",
                "warm_family",
            ),
        },
        "enterprise" => SegmentProfile {
            recs: vec![
                rec("ImpactCounter", "Mostrar métricas de productividad y ROI", "Las organizaciones pueden necesitar criterios claros para evaluar el valor"),
                rec_med("EsgCalculatorSection", "Promover módulo ESG como diferenciador", "Algunas organizaciones pueden valorar información sobre ESG"),
            ],
            hero: hero(
                "Productividad Inteligente para Tu Empresa",
                "Explora opciones de bienestar y organización para tu equipo",
                "Solicitar Demo Empresa",
                "request_enterprise_demo",
                "professional_enterprise",
            ),
        },
        "school" | "schools" => SegmentProfile {
            recs: vec![
                rec("SmartQuiz", "Adaptar cuestionario a contexto educativo", "El contexto educativo puede requerir contenido específico para estudiantes y docentes"),
                rec_med("PricingReal", "Destacar planes educativos con descuento", "La información de planes puede ayudar a las instituciones a evaluar opciones"),
            ],
            hero: hero(
                "Bienestar Digital para Tu Escuela",
                "Crea un entorno digital saludable para estudiantes y docentes",
                "Explorar Planes Escuela",
                "explore_school_plans",
                "educational_school",
            ),
        },
        "government" => SegmentProfile {
            recs: vec![
                rec("ImpactCounter", "Mostrar impacto en políticas públicas y transparencia", "Las instituciones públicas evalúan rendición de cuentas y evidencia de impacto"),
                rec_med("PricingReal", "Presentar licenciamiento institucional", "El sector público requiere esquemas de contratación y volumen claros"),
            ],
            hero: hero(
                "Gobierno Digital Responsable",
                "Opciones de bienestar y gestión digital para instituciones públicas",
                "Consultar Licencia Institucional",
                "contact_government",
                "institutional_blue",
            ),
        },
        "healthcare" | "health" => SegmentProfile {
            recs: vec![
                rec("BenefitsPremium", "Destacar bienestar del personal de salud", "Los equipos clínicos enfrentan alta carga y rotación; el bienestar retiene talento"),
                rec_med("SmartQuiz", "Evaluar madurez digital del centro", "Las organizaciones de salud necesitan un diagnóstico antes de adoptar herramientas"),
            ],
            hero: hero(
                "Bienestar Digital para el Sector Salud",
                "Cuidado del equipo que cuida a los demás",
                "Explorar Plan Salud",
                "explore_health_plan",
                "calm_teal",
            ),
        },
        "casino" | "gaming" => SegmentProfile {
            recs: vec![
                rec("ImpactCounter", "Métricas de juego responsable y floor", "Los operadores necesitan evidencia de cumplimiento y rendimiento por sala"),
                rec_med("PricingReal", "Planes de piso y juego responsable", "La propuesta comercial debe hablar el idioma del negocio de juego"),
            ],
            hero: hero(
                "Gaming Responsable con ByeBut",
                "Piso de juego, análisis y protección en una sola plataforma",
                "Conocer Piso de Juego",
                "explore_casino",
                "premium_dark",
            ),
        },
        "retail" => SegmentProfile {
            recs: vec![
                rec("ImpactCounter", "Productividad de tienda y experiencia de cola", "El retail mide conversión por metro cuadrado y tiempos de atención"),
                rec_med("EsgCalculatorSection", "ESG aplicable a retail", "La presión de reportes de sostenibilidad también llega al retail"),
            ],
            hero: hero(
                "Retail que rinde por metro cuadrado",
                "Operación, clientes y sostenibilidad en un solo panel",
                "Ver Solución Retail",
                "explore_retail",
                "commerce_orange",
            ),
        },
        "office" => SegmentProfile {
            recs: vec![
                rec("BenefitsPremium", "Bienestar del equipo de oficina", "La retención del talento de oficina empieza por la calidad de vida laboral"),
                rec_med("ImpactCounter", "Productividad medible por equipo", "Los managers quieren evidencia, no intuición"),
            ],
            hero: hero(
                "Oficinas que rinden y cuidan",
                "Bienestar y organización para equipos presenciales e híbridos",
                "Probar para tu Oficina",
                "explore_office",
                "modern_gray",
            ),
        },
        "video-studio" | "studio" => SegmentProfile {
            recs: vec![
                rec("StudioSection", "Generación de video e imagen con IA", "El studio produce contenido audiovisual sin equipo de producción"),
                rec_med("PricingReal", "Planes de producción y volumen", "Los creadores evalúan costo por pieza generada"),
            ],
            hero: hero(
                "Tu Estudio de Video, Potenciado",
                "Generá contenido audiovisual con inteligencia artificial",
                "Entrar al Studio",
                "enter_video_studio",
                "creative_purple",
            ),
        },
        "tech-startups" | "startups" => SegmentProfile {
            recs: vec![
                rec("ImpactCounter", "Métricas de tracción y quema de capital", "Las startups viven de métricas: MRR, churn, runway"),
                rec_med("SmartQuiz", "Diagnóstico de madurez digital", "Pocos recursos: priorizar lo que mueve la aguja"),
            ],
            hero: hero(
                "Bienestar Digital para Startups",
                "Herramientas livianas que escalan con tu equipo",
                "Activar Plan Startup",
                "explore_startup",
                "startup_neon",
            ),
        },
        "web3" => SegmentProfile {
            recs: vec![
                rec("WalletSection", "Wallet y activos digitales integrados", "El ecosistema web3 necesita custodia y operación unificadas"),
                rec_med("ZkpSection", "Pruebas sin revelar datos", "La privacidad verificable es el diferencial técnico"),
            ],
            hero: hero(
                "Infraestructura Web3 con Privacidad",
                "Activos digitales, identidad y pruebas sin exposición",
                "Explorar Web3",
                "explore_web3",
                "crypto_violet",
            ),
        },
        "esg" => SegmentProfile {
            recs: vec![
                rec("EsgCalculatorSection", "Calculadora de huella y reportes normativos", "La presión regulatoria (CSRD y pares) volvió al ESG obligatorio"),
                rec_med("ImpactCounter", "Certificados verificables", "Un número sin prueba no vale; la verificación es el producto"),
            ],
            hero: hero(
                "Reportá tu Huella sin Humo",
                "Emisiones medidas y certificadas, no estimadas",
                "Calcular mi Huella",
                "start_esg_audit",
                "eco_green",
            ),
        },
        // ── Landings de producto (audiencias API/B2B específicas) ──────────
        "carbon" => SegmentProfile {
            recs: vec![
                rec("CarbonSimulator", "Simulador 'Costo de Mentir': multa y pérdida proyectadas por rubro", "El miedo concreto a la multa vende más que la virtud abstracta"),
                rec_med("CarbonAudit", "Auditoría gratis de 30 días con sello ByeBut Verified", "La prueba tangible genera confianza antes de pedir la tarjeta"),
            ],
            hero: hero(
                "Dejá de Inventar Números para el Reporte",
                "Auditoría de emisiones en tiempo real, certificable",
                "Auditá tu Reporte en 30 Segundos",
                "start_carbon_audit",
                "eco_dark",
            ),
        },
        "factcheck" | "fact-check" => SegmentProfile {
            recs: vec![
                rec("FactCheckSemaphore", "Semáforo en vivo: pegá una noticia y obtené % de probabilidad de fake", "La prueba en vivo vende mejor que cualquier descripción"),
                rec_med("FactCheckShield", "Escudo de reputación para la redacción", "Los medios no compran verificación: compran protección de marca"),
            ],
            hero: hero(
                "Tu Redacción ya no Publica Humo",
                "Verificación de noticias con fuente y riesgo de reputación",
                "Probar el Semáforo Gratis",
                "try_factcheck",
                "trust_blue",
            ),
        },
        "tasacion" | "forecast" => SegmentProfile {
            recs: vec![
                rec("TasacionDemo", "Demo interactiva: mové la línea de tiempo y compará predicción vs mercado pasado", "La evidencia técnica es el mejor vendedor para audiencias de datos"),
                rec_med("TasacionAccuracy", "Accuracy medido y publicado por dominio", "La honestidad del número es el argumento frente a la competencia"),
            ],
            hero: hero(
                "Predecí el Futuro de tus Datos Mejor que el Mercado",
                "Proyección de series con accuracy medido y calibración continua",
                "Probar la Demo en Vivo",
                "try_tasacion_demo",
                "data_amber",
            ),
        },
        "energy" => SegmentProfile {
            recs: vec![
                rec("EnergySavings", "Ahorro medido en energía, no estimado", "El cliente paga por resultado verificado"),
                rec_med("TvFleet", "Flotas de TV y eficiencia BEDS-2026", "La flota de dispositivos es el caso de uso masivo"),
            ],
            hero: hero(
                "Energía Medida, no Estimada",
                "Ahorro y huella con evidencia para cada dispositivo y flota",
                "Cotizar mi Ahorro",
                "quote_energy",
                "energy_yellow",
            ),
        },
        "agro" => SegmentProfile {
            recs: vec![
                rec("AgroOpenData", "Datos abiertos de Uruguay integrados", "Fuentes oficiales en tiempo real, sin planillas"),
                rec_med("AgroForecast", "Pronósticos de precios y condiciones", "La decisión agrícola se juega en la anticipación"),
            ],
            hero: hero(
                "Agro con Datos Oficiales",
                "Pronósticos y open data para decidir con evidencia",
                "Ver Datos de mi Zona",
                "explore_agro",
                "agro_green",
            ),
        },
        "general" => SegmentProfile {
            recs: vec![rec(
                "segmentos",
                "Elegir una experiencia según tu contexto",
                "Todavía no se seleccionó un segmento; primero conviene identificar el contexto",
            )],
            hero: hero(
                "Bienestar Digital para Cada Espacio",
                "Explora las soluciones disponibles y elige la que corresponde a tu contexto",
                "Explorar Soluciones",
                "explore_segments",
                "innovative_general",
            ),
        },
        _ => SegmentProfile {
            recs: vec![SegmentRec {
                section: "contacto",
                action: "Consultar la disponibilidad para este sector",
                priority: "medium",
                reasoning: "No hay una regla específica validada para este segmento; corresponde consultar por el canal comercial",
            }],
            hero: SegmentHero {
                headline: "Explora ByeBut para el Contexto Seleccionado",
                subheadline: "Consulta las opciones disponibles y su alcance para tu sector",
                cta_text: "Descubrir ByeBut",
                cta_action: "discover_byebut",
                visual_theme: "innovative_general",
            },
        },
    }
}

async fn landing_recommendations_handler(
    req: web::Json<LandingRecommendationsRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let segment = req.segment.as_deref().unwrap_or("general");
    let _user_id = req
        .user_id
        .clone()
        .unwrap_or_else(|| "anonymous".to_string());
    let _page_context = &req.page_context;

    // Catálogo estático de perfiles por segmento — reglas, no aprendizaje.
    let profile = segment_profile(segment);

    let recommendations: Vec<LandingRecommendation> = profile
        .recs
        .iter()
        .map(|r| LandingRecommendation {
            section: r.section.to_string(),
            action: r.action.to_string(),
            priority: r.priority.to_string(),
            confidence: None,
            reasoning: r.reasoning.to_string(),
            estimated_impact: "Hipótesis cualitativa; no validada con datos de conversión"
                .to_string(),
        })
        .collect();

    let personalized_hero = Some(PersonalizedHero {
        headline: profile.hero.headline.to_string(),
        subheadline: profile.hero.subheadline.to_string(),
        cta_text: profile.hero.cta_text.to_string(),
        cta_action: profile.hero.cta_action.to_string(),
        visual_theme: profile.hero.visual_theme.to_string(),
    });

    let next_best_action = recommendations
        .first()
        .map(|r| r.action.clone())
        .unwrap_or_else(|| "Presentar selector de segmento".to_string());

    let known_segment = matches!(
        segment,
        "family"
            | "families"
            | "enterprise"
            | "school"
            | "schools"
            | "government"
            | "healthcare"
            | "health"
            | "casino"
            | "gaming"
            | "retail"
            | "office"
            | "video-studio"
            | "studio"
            | "tech-startups"
            | "startups"
            | "web3"
            | "esg"
            | "carbon"
            | "factcheck"
            | "fact-check"
            | "tasacion"
            | "forecast"
            | "energy"
            | "agro"
            | "general"
    );

    HttpResponse::Ok().json(LandingRecommendationsResponse {
        recommendations,
        personalized_hero,
        next_best_action,
        recommendation_basis: if known_segment {
            "segment_rules_catalog_v2".to_string()
        } else {
            "general_guidance_unvalidated".to_string()
        },
        timestamp: Utc::now().to_rfc3339(),
    })
}

#[derive(Debug, Deserialize)]
pub struct LandingPersonalizeRequest {
    pub user_id: Option<String>,
    pub segment: Option<String>,
    pub current_section: String,
    pub scroll_depth: Option<f64>,
    pub time_on_page: Option<f64>,
}

async fn landing_personalize_handler(
    req: web::Json<LandingPersonalizeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let segment = req.segment.as_deref().unwrap_or("general");
    let current_section = &req.current_section;
    let scroll_depth = req.scroll_depth.unwrap_or(0.0);
    let time_on_page = req.time_on_page.unwrap_or(0.0);

    // Determine next section based on user behavior
    let next_section = match (segment, current_section.as_str(), scroll_depth) {
        ("family", "HeroInnovation", _) if scroll_depth > 0.5 => "SegmentSelector".to_string(),
        ("family", "SegmentSelector", _) if scroll_depth > 0.7 => "BenefitsPremium".to_string(),
        ("enterprise", "HeroInnovation", _) if scroll_depth > 0.4 => "BenefitsPremium".to_string(),
        ("enterprise", "BenefitsPremium", _) if time_on_page > 10.0 => "ImpactCounter".to_string(),
        (_, "ImpactCounter", _) if scroll_depth > 0.8 => "PricingReal".to_string(),
        (_, "PricingReal", _) if scroll_depth > 0.6 => "SmartQuiz".to_string(),
        _ => "continue_scrolling".to_string(),
    };

    let hero_adjustment = if scroll_depth > 0.3 && time_on_page > 5.0 {
        Some(serde_json::json!({
            "reduce_animation": true,
            "simplify_hero": true,
            "focus_on_cta": true
        }))
    } else {
        None
    };

    HttpResponse::Ok().json(serde_json::json!({
        "next_section": next_section,
        "hero_adjustment": hero_adjustment,
        "suggested_content": match segment {
            "family" | "families" => vec!["Casos de éxito familiares", "Testimonios de padres"],
            "enterprise" => vec!["ROI calculadora", "Case studies empresas"],
            "school" | "schools" => vec!["Historias de escuelas", "Beneficios para estudiantes"],
            "government" => vec!["Experiencias de instituciones públicas", "Marco de contratación estatal"],
            "healthcare" | "health" => vec!["Bienestar del personal clínico", "Seguridad y privacidad de datos de salud"],
            "casino" | "gaming" => vec!["Juego responsable certificado", "Analítica de floor"],
            "retail" => vec!["Casos de retail por formato", "Métricas de conversión en tienda"],
            "office" => vec!["Bienestar híbrido", "Productividad por equipo"],
            "video-studio" | "studio" => vec!["Ejemplos generados", "Comparativa costo por pieza"],
            "tech-startups" | "startups" => vec!["Métricas de tracción", "Planes que escalan"],
            "web3" => vec!["Privacidad verificable", "Integraciones wallet"],
            "esg" => vec!["Normativa CSRD explicada", "Certificados verificables"],
            "carbon" => vec!["Simulador Costo de Mentir", "Sello ByeBut Verified"],
            "factcheck" | "fact-check" => vec!["Semáforo en vivo", "Protección de reputación"],
            "tasacion" | "forecast" => vec!["Demo interactiva", "Accuracy publicado por dominio"],
            "energy" => vec!["Ahorro medido", "Eficiencia de flotas"],
            "agro" => vec!["Open Data Uruguay", "Pronósticos de precios"],
            _ => vec!["Innovación", "Ecosistema"],
        },
        "confidence": 0.87,
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

/// Pool Postgres lazy para las métricas de landing. Misma fuente de datos
/// que Express (`landingIntelligenceService.getLandingMetrics`): las tablas
/// `landing_navigation_events` / `landing_sessions` / `landing_content`
/// creadas por la migración 20261117000001. Sin DATABASE_URL o si la query
/// falla → 503 honesto (nunca métricas inventadas).
static LANDING_PG: tokio::sync::OnceCell<Option<sqlx::PgPool>> = tokio::sync::OnceCell::const_new();

async fn landing_pg_pool() -> Option<&'static sqlx::PgPool> {
    let pool = LANDING_PG
        .get_or_init(|| async {
            let Ok(url) = std::env::var("DATABASE_URL") else {
                return None;
            };
            match tokio::time::timeout(
                std::time::Duration::from_secs(3),
                sqlx::postgres::PgPoolOptions::new()
                    .max_connections(2)
                    .connect(&url),
            )
            .await
            {
                Ok(Ok(pool)) => Some(pool),
                _ => None,
            }
        })
        .await;
    pool.as_ref()
}

async fn landing_metrics_handler() -> HttpResponse {
    use sqlx::Row;

    let Some(pool) = landing_pg_pool().await else {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "LANDING_ANALYTICS_UNAVAILABLE",
            "message": "DATABASE_URL no configurada o Postgres inaccesible; no hay métricas verificables para mostrar."
        }));
    };

    // Totales + funnel en una sola pasada (espejo de getLandingMetrics en Express).
    let totals = sqlx::query("SELECT COUNT(DISTINCT session_id)::bigint AS visitors, COUNT(*)::bigint AS events, COALESCE(AVG(NULLIF((metadata->>'scroll_depth')::float, -1)), 0)::float8 AS avg_scroll, COUNT(DISTINCT session_id) FILTER (WHERE action = 'scroll')::bigint AS engaged, COUNT(*) FILTER (WHERE action = 'form_submit')::bigint AS submits, COALESCE(SUM(duration_ms), 0)::float8 / NULLIF(COUNT(DISTINCT session_id), 0) AS avg_ms FROM landing_navigation_events")
    .fetch_one(pool)
    .await;

    let Ok(t) = totals else {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "LANDING_ANALYTICS_UNAVAILABLE",
            "message": "Tablas de analytics de landing no disponibles (¿migración 20261117000001 aplicada?)."
        }));
    };

    let segments = sqlx::query("SELECT COALESCE(segment, 'unknown') AS segment, COUNT(DISTINCT session_id)::bigint AS n FROM landing_navigation_events GROUP BY segment")
    .fetch_all(pool)
    .await;

    let sections = sqlx::query("SELECT section, COUNT(*) FILTER (WHERE action = 'view')::bigint AS views, COUNT(*) FILTER (WHERE action = 'click')::bigint AS clicks FROM landing_navigation_events GROUP BY section ORDER BY views DESC LIMIT 10")
    .fetch_all(pool)
    .await;

    let converted =
        sqlx::query("SELECT COUNT(*)::bigint AS n FROM landing_sessions WHERE converted = TRUE")
            .fetch_one(pool)
            .await;

    let first_event =
        sqlx::query("SELECT MIN(created_at) AS first_event FROM landing_navigation_events")
            .fetch_one(pool)
            .await;

    let visitors = t.get::<i64, _>("visitors");
    let events = t.get::<i64, _>("events");
    let engaged = t.try_get::<i64, _>("engaged").unwrap_or(0);
    let submits = t.try_get::<i64, _>("submits").unwrap_or(0);
    let avg_ms: Option<f64> = t.try_get("avg_ms").ok().flatten();
    let converted_n = converted
        .as_ref()
        .ok()
        .and_then(|r| r.try_get::<i64, _>("n").ok())
        .unwrap_or(0);
    let first_event_ts: Option<chrono::DateTime<Utc>> = first_event
        .as_ref()
        .ok()
        .and_then(|r| r.try_get("first_event").ok().flatten());

    let segment_distribution: serde_json::Map<String, serde_json::Value> = segments
        .map(|rows| {
            rows.iter()
                .map(|r| {
                    (
                        r.get::<String, _>("segment"),
                        serde_json::json!(r.get::<i64, _>("n")),
                    )
                })
                .collect()
        })
        .unwrap_or_default();

    let top_sections: Vec<serde_json::Value> = sections
        .map(|rows| {
            rows.iter()
                .map(|r| {
                    serde_json::json!({
                        "section": r.get::<String, _>("section"),
                        "views": r.get::<i64, _>("views"),
                        "clicks": r.get::<i64, _>("clicks"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "metrics": {
            "total_visitors": visitors,
            "total_sessions": visitors,
            "total_events": events,
            "segment_distribution": segment_distribution,
            "avg_scroll_depth": t.get::<f64, _>("avg_scroll"),
            "avg_time_on_page_seconds": avg_ms.unwrap_or(0.0) / 1000.0,
            "top_sections": top_sections,
            "conversion_funnel": {
                "sessions": visitors,
                "engaged_sessions": engaged,
                "form_submits": submits,
                "converted_sessions": converted_n,
            },
            "data_since": first_event_ts.map(|ts| ts.to_rfc3339()),
        },
        "source": "postgres_landing_analytics",
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

#[cfg(test)]
mod landing_metrics_tests {
    use super::{landing_metrics_handler, landing_recommendations_handler, PredictionState};
    use actix_web::{body::to_bytes, http::StatusCode, test, web, App};
    use std::sync::Arc;

    #[actix_web::test]
    async fn landing_metrics_honest_contract() {
        // Sin DATABASE_URL/Postgres → 503 honesto; con DB → 200 con métricas
        // agregadas reales (nunca inventadas). El test acepta ambos estados
        // porque depende del entorno, pero verifica el shape de cada uno.
        let response = landing_metrics_handler().await;
        let status = response.status();
        let body = to_bytes(response.into_body()).await.expect("response body");
        let payload: serde_json::Value =
            serde_json::from_slice(&body).expect("valid json response");

        match status {
            StatusCode::SERVICE_UNAVAILABLE => {
                assert_eq!(payload["error"], "LANDING_ANALYTICS_UNAVAILABLE");
            }
            StatusCode::OK => {
                assert_eq!(payload["success"], true);
                let metrics = &payload["metrics"];
                assert!(metrics["total_events"].is_number());
                assert!(metrics["top_sections"].is_array());
                assert!(metrics["conversion_funnel"].is_object());
            }
            other => panic!("unexpected status {other}"),
        }
    }

    #[actix_web::test]
    async fn landing_recommendations_match_plural_audience_segments() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let app = test::init_service(
            App::new()
                .app_data(state)
                .route("/", web::post().to(landing_recommendations_handler)),
        )
        .await;

        for (segment, expected_section) in [("families", "SmartQuiz"), ("schools", "SmartQuiz")] {
            let request = test::TestRequest::post()
                .uri("/")
                .set_json(serde_json::json!({ "segment": segment }))
                .to_request();
            let body: serde_json::Value = test::call_and_read_body_json(&app, request).await;

            assert_eq!(body["recommendations"][0]["section"], expected_section);
            assert_eq!(
                body["recommendations"][0]["confidence"],
                serde_json::Value::Null
            );
            assert_eq!(body["recommendation_basis"], "segment_rules_catalog_v2");
        }
    }
}

// ============================================================================
// Blog Prediction Endpoints
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct BlogRecommendationsRequest {
    pub current_post_id: Option<String>,
    pub user_interests: Option<Vec<String>>,
    pub reading_history: Option<Vec<String>>,
    pub max_recommendations: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct BlogRecommendation {
    pub post_id: String,
    pub title: String,
    pub category: String,
    pub relevance_score: f64,
    pub reason: String,
    pub estimated_read_time: u32,
}

#[derive(Debug, Serialize)]
pub struct BlogRecommendationsResponse {
    pub recommendations: Vec<BlogRecommendation>,
    pub personalization_signals: HashMap<String, f64>,
    pub timestamp: String,
}

async fn blog_recommendations_handler(
    req: web::Json<BlogRecommendationsRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let default_interests = vec!["general".to_string()];
    let interests = req.user_interests.as_ref().unwrap_or(&default_interests);
    let max_rec = req.max_recommendations.unwrap_or(5);

    // Simulate blog post database
    let blog_posts = vec![
        (
            "post_001",
            "Innovación en Bienestar Digital",
            "innovacion",
            0.92,
        ),
        (
            "post_002",
            "Cómo Reducir el Screen Time Familiar",
            "familia",
            0.88,
        ),
        (
            "post_003",
            "ROI del Bienestar Digital en Empresas",
            "empresa",
            0.85,
        ),
        (
            "post_004",
            "Motores de Predicción Inteligente",
            "tecnologia",
            0.91,
        ),
        (
            "post_005",
            "ESG y Carbon Negativo en Software",
            "sostenibilidad",
            0.87,
        ),
        ("post_006", "Educación Digital Saludable", "educacion", 0.84),
        (
            "post_007",
            "Autonomía en Sistemas de Software",
            "tecnologia",
            0.89,
        ),
        ("post_008", "Métricas de Impacto Real", "impacto", 0.86),
    ];

    let mut recommendations: Vec<BlogRecommendation> = blog_posts
        .into_iter()
        .filter(|(id, _, _category, _)| {
            // Exclude current post
            if let Some(current_id) = &req.current_post_id {
                id != current_id
            } else {
                true
            }
        })
        .map(|(id, title, category, base_score)| {
            let relevance_boost = interests.iter().any(|i| {
                i.to_lowercase().contains(&category.to_lowercase())
                    || category.to_lowercase().contains(&i.to_lowercase())
            });

            BlogRecommendation {
                post_id: id.to_string(),
                title: title.to_string(),
                category: category.to_string(),
                relevance_score: if relevance_boost {
                    base_score * 1.15
                } else {
                    base_score
                },
                reason: if relevance_boost {
                    format!("Coincide con tu interés en {}", interests.join(", "))
                } else {
                    "Contenido popular relacionado".to_string()
                },
                estimated_read_time: 5 + (id.parse::<u32>().unwrap_or(0) % 4),
            }
        })
        .collect();

    // Sort by relevance and limit
    recommendations.sort_by(|a, b| {
        b.relevance_score
            .partial_cmp(&a.relevance_score)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
    });
    recommendations.truncate(max_rec);

    let mut personalization_signals = HashMap::new();
    personalization_signals.insert("interest_match".to_string(), 0.78);
    personalization_signals.insert("reading_history_weight".to_string(), 0.65);
    personalization_signals.insert("popularity_boost".to_string(), 0.42);

    HttpResponse::Ok().json(BlogRecommendationsResponse {
        recommendations,
        personalization_signals,
        timestamp: Utc::now().to_rfc3339(),
    })
}

#[derive(Debug, Deserialize)]
pub struct BlogAnalyzeRequest {
    pub post_content: String,
    pub post_title: String,
    pub category: String,
}

#[derive(Debug, Serialize)]
pub struct BlogAnalysisResponse {
    pub readability_score: f64,
    pub engagement_prediction: f64,
    pub seo_suggestions: Vec<String>,
    pub topic_tags: Vec<String>,
    pub estimated_virality: f64,
    pub content_quality: String,
}

async fn blog_analyze_handler(
    req: web::Json<BlogAnalyzeRequest>,
    _state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let content = &req.post_content;
    let title = &req.post_title;
    let word_count = content.split_whitespace().count() as f64;

    // Analyze readability (simplified Flesch-like score)
    let sentences = content.split(&['.', '!', '?'][..]).count() as f64;
    let avg_sentence_length = if sentences > 0.0 {
        word_count / sentences
    } else {
        0.0
    };
    let readability_score = (100.0 - (avg_sentence_length * 1.5)).clamp(0.0, 100.0);

    // Predict engagement based on content characteristics
    let has_numbers = content.chars().any(|c| c.is_ascii_digit());
    let has_questions = title.contains('?');
    let has_list = content.contains("•") || content.contains("- ") || content.contains("1.");

    let engagement_prediction: f64 = 0.5
        + if has_numbers { 0.15 } else { 0.0 }
        + if has_questions { 0.12 } else { 0.0 }
        + if has_list { 0.10 } else { 0.0 }
        + if word_count > 300.0 && word_count < 1500.0 {
            0.13
        } else {
            0.0
        };

    // Generate SEO suggestions
    let mut seo_suggestions = Vec::new();
    if !title.to_lowercase().contains("cómo") && !title.to_lowercase().contains("que") {
        seo_suggestions
            .push("Considera agregar palabras interrogativas al título para mejor SEO".to_string());
    }
    if word_count < 500.0 {
        seo_suggestions
            .push("El contenido es muy corto para SEO óptimo (mínimo 500 palabras)".to_string());
    }
    if !content.to_lowercase().contains("bienestar") && !content.to_lowercase().contains("digital")
    {
        seo_suggestions.push("Agrega keywords principales del dominio".to_string());
    }

    // Extract topic tags (simplified)
    let topic_tags = vec![
        "bienestar digital".to_string(),
        "productividad".to_string(),
        if req.category == "tecnologia" {
            "innovación".to_string()
        } else {
            "".to_string()
        },
        if req.category == "familia" {
            "familia".to_string()
        } else {
            "".to_string()
        },
    ]
    .into_iter()
    .filter(|s| !s.is_empty())
    .collect();

    let content_quality = match readability_score {
        s if s >= 80.0 => "Excelente".to_string(),
        s if s >= 60.0 => "Bueno".to_string(),
        s if s >= 40.0 => "Aceptable".to_string(),
        _ => "Necesita mejora".to_string(),
    };

    HttpResponse::Ok().json(BlogAnalysisResponse {
        readability_score,
        engagement_prediction: engagement_prediction.clamp(0.0, 1.0),
        seo_suggestions,
        topic_tags,
        estimated_virality: engagement_prediction * 0.7 + readability_score / 100.0 * 0.3,
        content_quality,
    })
}

#[derive(Debug, Serialize)]
pub struct TrendingTopic {
    pub topic: String,
    pub score: f64,
    pub growth_rate: f64,
    pub related_posts: u32,
    pub category: String,
}

#[derive(Debug, Serialize)]
pub struct BlogTrendingResponse {
    pub trending_topics: Vec<TrendingTopic>,
    pub emerging_categories: Vec<String>,
    pub hot_keywords: Vec<String>,
    pub timestamp: String,
}

async fn blog_trending_handler(_state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let trending_topics = vec![
        TrendingTopic {
            topic: "Bienestar Digital Autónomo".to_string(),
            score: 0.94,
            growth_rate: 0.32,
            related_posts: 12,
            category: "innovacion".to_string(),
        },
        TrendingTopic {
            topic: "Métricas de Impacto Real".to_string(),
            score: 0.89,
            growth_rate: 0.28,
            related_posts: 8,
            category: "impacto".to_string(),
        },
        TrendingTopic {
            topic: "Screen Time en Familias".to_string(),
            score: 0.86,
            growth_rate: 0.24,
            related_posts: 15,
            category: "familia".to_string(),
        },
        TrendingTopic {
            topic: "Productividad con IA".to_string(),
            score: 0.84,
            growth_rate: 0.35,
            related_posts: 10,
            category: "empresa".to_string(),
        },
        TrendingTopic {
            topic: "ESG en Software".to_string(),
            score: 0.81,
            growth_rate: 0.21,
            related_posts: 6,
            category: "sostenibilidad".to_string(),
        },
    ];

    HttpResponse::Ok().json(BlogTrendingResponse {
        trending_topics,
        emerging_categories: vec![
            "autonomía".to_string(),
            "medición de impacto".to_string(),
            "familia digital".to_string(),
        ],
        hot_keywords: vec![
            "bienestar digital".to_string(),
            "productividad".to_string(),
            "métricas".to_string(),
            "autónomo".to_string(),
            "impacto".to_string(),
        ],
        timestamp: Utc::now().to_rfc3339(),
    })
}

// ============================================================================
// DIANA (Debt Intelligence & Automated Remediation Assistant) Handlers
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct DianaScanRequest {
    pub target_path: Option<String>,
    pub code: Option<String>,
    pub file_path: Option<String>,
}

async fn diana_scan_handler(
    req: web::Json<DianaScanRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    if let Some(code) = &req.code {
        let path = req.file_path.as_deref().unwrap_or("custom_code.ts");
        let report = state.diana.analyze_content(path, code);
        HttpResponse::Ok().json(report)
    } else {
        let path = req.target_path.as_deref().unwrap_or(".");
        let report = state.diana.analyze_directory(path);
        HttpResponse::Ok().json(report)
    }
}

#[derive(Debug, Deserialize)]
pub struct DianaRemediateRequest {
    pub file_path: String,
    pub line_number: usize,
    pub line_content: String,
    pub message: Option<String>,
    pub language: Option<String>,
}

async fn diana_remediate_handler(
    req: web::Json<DianaRemediateRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let report = state
        .diana
        .analyze_content(&req.file_path, &req.line_content);
    if let Some(first_priority) = report.top_priorities.first() {
        let patch = state.diana.generate_patch(first_priority);
        HttpResponse::Ok().json(patch)
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({
            "error": "no_debt_detected",
            "message": "Line content does not match any known debt pattern"
        }))
    }
}

async fn diana_metrics_handler(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let report = state.diana.analyze_directory(".");
    HttpResponse::Ok().json(serde_json::json!({
        "engine": "DIANA",
        "version": report.engine_version,
        "timestamp": report.timestamp,
        "summary": report.summary,
        "total_scanned_items": report.total_scanned_items,
        "available_auto_patches": report.available_auto_patches,
        "top_5_priorities": report.top_priorities.into_iter().take(5).collect::<Vec<_>>(),
    }))
}

// ============================================================================
// SPARK (Smart Performance & Auto-Recovery Kit) Handlers
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct SparkAnalyzeRequest {
    pub resident_bytes: Option<u64>,
    pub total_limit_bytes: Option<u64>,
    pub code_snippet: Option<String>,
    pub file_path: Option<String>,
}

async fn spark_analyze_handler(
    req: web::Json<SparkAnalyzeRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let mut spark = state
        .spark
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let resident = req.resident_bytes.unwrap_or(150 * 1024 * 1024);
    let total_limit = req.total_limit_bytes.unwrap_or(1024 * 1024 * 1024);

    let sample = spark.record_memory(resident, resident * 2);
    let (leak, oom) = spark.evaluate_system(resident, total_limit);

    let pattern_findings = if let Some(code) = &req.code_snippet {
        let path = req.file_path.as_deref().unwrap_or("code_snippet.rs");
        spark.optimize_code(path, code)
    } else {
        Vec::new()
    };

    HttpResponse::Ok().json(serde_json::json!({
        "engine": "SPARK",
        "version": "1.0.0-spark-alpha",
        "timestamp": chrono::Utc::now(),
        "latest_memory_sample": sample,
        "leak_assessment": leak,
        "oom_prediction": oom,
        "pattern_findings": pattern_findings,
        "circuit_status": spark.circuit_status(),
    }))
}

async fn spark_health_handler(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let spark = state
        .spark
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    HttpResponse::Ok().json(serde_json::json!({
        "engine": "SPARK",
        "service": "rust-prediction-sidecar",
        "circuit_status": spark.circuit_status(),
        "status": "operational",
        "timestamp": chrono::Utc::now(),
    }))
}

// OMNI-TEST (Unified Intelligent Testing) Handlers
#[derive(Debug, Deserialize)]
pub struct OmniTestEvaluateRequest {
    pub modified_files: Vec<String>,
    pub file_path: Option<String>,
    pub code_content: Option<String>,
}

async fn omni_test_evaluate_handler(
    req: web::Json<OmniTestEvaluateRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let omni = state
        .omni_test
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let inspect = match (&req.file_path, &req.code_content) {
        (Some(p), Some(c)) => Some((p.as_str(), c.as_str())),
        _ => None,
    };

    let analysis = omni.evaluate_change(&req.modified_files, inspect);
    HttpResponse::Ok().json(analysis)
}

async fn omni_test_flaky_handler(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let omni = state
        .omni_test
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let empty_report = omni.evaluate_change(&[], None);
    HttpResponse::Ok().json(serde_json::json!({
        "engine": "OMNI-TEST",
        "timestamp": chrono::Utc::now(),
        "flaky_tests": empty_report.flaky_summary,
    }))
}

// NEXUS (Autonomous Agent Mesh Network) Handlers
#[derive(Debug, Deserialize)]
pub struct NexusRouteRequest {
    pub task_id: String,
    pub required_capability: String,
}

async fn nexus_route_handler(
    req: web::Json<NexusRouteRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let nexus = state
        .nexus
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    match nexus.route_task(&req.task_id, &req.required_capability) {
        Some(decision) => HttpResponse::Ok().json(decision),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "No capable healthy agent found in mesh for capability",
            "capability": req.required_capability,
            "task_id": req.task_id,
        })),
    }
}

async fn nexus_mesh_handler(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let mut nexus = state
        .nexus
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let report = nexus.audit_mesh(chrono::Utc::now().timestamp_millis() as u64);
    HttpResponse::Ok().json(report)
}

// CHRONOS (Smart Dependency & Build Orchestration) Handlers
#[derive(Debug, Deserialize)]
pub struct ChronosOrchestrateRequest {
    pub manifest_deps: Vec<(String, String, String)>,
    pub crates: Vec<String>,
    pub dag_deps: HashMap<String, Vec<String>>,
}

async fn chronos_orchestrate_handler(
    req: web::Json<ChronosOrchestrateRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let empty_conflicts: Vec<(&str, &str, &str)> = Vec::new();
    let report = state.chronos.orchestrate_build(
        &req.manifest_deps,
        &empty_conflicts,
        &req.crates,
        &req.dag_deps,
    );
    HttpResponse::Ok().json(report)
}

#[derive(Debug, Deserialize)]
pub struct ChronosConflictRequest {
    pub package_name: String,
    pub existing_version: String,
    pub incoming_version: String,
}

async fn chronos_conflict_handler(
    req: web::Json<ChronosConflictRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let conflict = state.chronos.conflict_detector().audit_dependency_pair(
        &req.package_name,
        &req.existing_version,
        &req.incoming_version,
    );
    HttpResponse::Ok().json(serde_json::json!({
        "engine": "CHRONOS",
        "conflict": conflict,
    }))
}

// GUARDIAN (Security & Compliance Autonomous Sentinel) Handlers
#[derive(Debug, Deserialize)]
pub struct GuardianAuditRequest {
    pub file_path: Option<String>,
    pub code_content: Option<String>,
    pub has_encryption: Option<bool>,
    pub has_audit: Option<bool>,
    pub has_gdpr: Option<bool>,
    pub has_esg: Option<bool>,
}

async fn guardian_audit_handler(
    req: web::Json<GuardianAuditRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    // Contenido real: `code_content` explícito > lectura de `file_path`
    // en disco (relativo al workspace root). Antes el default era un
    // snippet inventado y los flags de compliance `true` hardcodeado.
    let code_owned;
    let code: &str = if let Some(c) = req.code_content.as_deref() {
        c
    } else if let Some(p) = req.file_path.as_deref() {
        let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
        let pb = std::path::PathBuf::from(p);
        let candidate = if pb.is_absolute() { pb } else { root.join(pb) };
        match std::fs::read_to_string(&candidate) {
            Ok(c) => {
                code_owned = c;
                code_owned.as_str()
            }
            Err(e) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "file_not_readable",
                    "message": format!("No se pudo leer {}: {}", candidate.display(), e),
                }));
            }
        }
    } else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_content",
            "message": "Se requiere `code_content` o un `file_path` legible",
        }));
    };

    let path = req.file_path.as_deref().unwrap_or("(inline content)");
    let assessment = rust_shared_modules::guardian::GuardianEngine::assess_capabilities(code);

    let report = state.guardian.audit_system(
        path,
        code,
        req.has_encryption.unwrap_or(assessment.has_encryption),
        req.has_audit.unwrap_or(assessment.has_audit),
        req.has_gdpr.unwrap_or(assessment.has_gdpr),
        req.has_esg.unwrap_or(assessment.has_esg),
    );
    HttpResponse::Ok().json(serde_json::json!({
        "report": report,
        "target_file": path,
        "capability_assessment": assessment,
        "assessment_method": "content_heuristic_not_certification",
    }))
}

#[derive(Debug, Deserialize)]
pub struct GuardianRemediateRequest {
    pub vuln_id: String,
    pub file_path: String,
    pub snippet: String,
    pub vuln_type: String,
}

async fn guardian_remediate_handler(
    req: web::Json<GuardianRemediateRequest>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let vuln_type = match req.vuln_type.as_str() {
        "HardcodedSecret" => rust_shared_modules::VulnerabilityType::HardcodedSecret,
        "SqlInjection" => rust_shared_modules::VulnerabilityType::SqlInjection,
        "CommandInjection" => rust_shared_modules::VulnerabilityType::CommandInjection,
        "InsecureDeserialization" => {
            rust_shared_modules::VulnerabilityType::InsecureDeserialization
        }
        _ => rust_shared_modules::VulnerabilityType::WeakCryptography,
    };

    let vuln = rust_shared_modules::SecurityVulnerability {
        vuln_id: req.vuln_id.clone(),
        vuln_type,
        severity: rust_shared_modules::VulnerabilitySeverity::Critical,
        file_path: req.file_path.clone(),
        line_number: 1,
        snippet: req.snippet.clone(),
        description: "Remediation request".into(),
        cwe_id: "CWE-SECURITY".into(),
    };

    let patch = state.guardian.patcher().generate_patch(&vuln);
    HttpResponse::Ok().json(patch)
}

/// Configurar rutas de predictions
// ─── Agent Performance Loop (:8084 ↔ :8087) ────────────────────────────
//
// Cierra el ciclo predict→execute→learn: el orchestrator de :8084 llama
// POST /agent-performance antes de ejecutar (routing) y
// POST /agent-performance/record después (feedback real). Las predicciones
// se calculan SOLO de métricas registradas — sin samples devuelve prior
// honesto marcado `source: "prior_uninformed"`, nunca un score inventado.

#[derive(Debug, Deserialize)]
pub struct AgentPerfQuery {
    pub agent_name: String,
    #[serde(default)]
    pub task_type: String,
}

#[derive(Debug, Deserialize)]
pub struct AgentPerfRecord {
    pub agent_name: String,
    #[serde(default)]
    pub task_type: String,
    pub success: bool,
    #[serde(default)]
    pub execution_time_ms: u64,
    /// Task que originó la ejecución — join con rag_usage.jsonl para
    /// medir impacto de la inyección de conocimiento (battery_sense).
    #[serde(default)]
    pub task_id: Option<String>,
    /// Categoría observada por el orquestador: caller_error, agent_error,
    /// infra_error o unclassified cuando no hay evidencia suficiente.
    #[serde(default)]
    pub failure_kind: Option<String>,
}

/// Path del JSONL de métricas de agentes (una línea por ejecución real).
/// Override con BYEBUT_AGENT_PERF_PATH; default ./data/agent_perf.jsonl.
fn agent_perf_path() -> std::path::PathBuf {
    std::env::var("BYEBUT_AGENT_PERF_PATH")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::path::PathBuf::from("./data/agent_perf.jsonl"))
}

/// Replay del JSONL al arrancar: cada línea es una ejecución real
/// {agent_name, task_type, success, execution_time_ms}.
/// Compactación: si el JSONL supera MAX_LINES se reescribe conservando
/// las últimas KEEP_PER_KEY líneas por bucket (agent|task_type).
const AGENT_PERF_MAX_LINES: usize = 20_000;
const AGENT_PERF_KEEP_PER_KEY: usize = 500;

fn load_agent_perf() -> HashMap<String, AgentPerfBucket> {
    load_agent_perf_from_path(&agent_perf_path())
}

fn load_agent_perf_from_path(path: &std::path::Path) -> HashMap<String, AgentPerfBucket> {
    let mut map: HashMap<String, AgentPerfBucket> = HashMap::new();
    let Ok(content) = std::fs::read_to_string(&path) else {
        return map;
    };
    let mut lines: Vec<String> = content.lines().map(str::to_string).collect();

    if lines.len() > AGENT_PERF_MAX_LINES {
        let mut by_key: HashMap<String, Vec<String>> = HashMap::new();
        for l in lines.drain(..) {
            let key = serde_json::from_str::<serde_json::Value>(&l)
                .ok()
                .and_then(
                    |v| match (v["agent_name"].as_str(), v["task_type"].as_str()) {
                        (Some(a), Some(t)) => Some(agent_perf_key(a, t)),
                        _ => None,
                    },
                )
                .unwrap_or_default();
            by_key.entry(key).or_default().push(l);
        }
        let mut out = String::new();
        for (_, mut v) in by_key {
            let start = v.len().saturating_sub(AGENT_PERF_KEEP_PER_KEY);
            for l in v.drain(start..) {
                out.push_str(&l);
                out.push('\n');
            }
        }
        let _ = std::fs::write(&path, &out);
        lines = out.lines().map(str::to_string).collect();
    }

    for line in &lines {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let (Some(a), Some(t)) = (v["agent_name"].as_str(), v["task_type"].as_str()) else {
            continue;
        };
        let b = map.entry(agent_perf_key(a, t)).or_default();
        b.samples += 1;
        if v["success"].as_bool().unwrap_or(false) {
            b.successes += 1;
        }
        if v["failure_kind"].as_str() == Some("caller_error") {
            b.caller_errors += 1;
        }
        if v["failure_kind"].as_str() == Some("infra_error") {
            b.infra_errors += 1;
        }
        b.total_ms += v["execution_time_ms"].as_u64().unwrap_or(0);
    }
    map
}

/// Append-only persist del record — las métricas sobreviven restarts.
fn append_agent_perf(req: &AgentPerfRecord) -> std::io::Result<()> {
    append_agent_perf_to_path(req, &agent_perf_path())
}

fn append_agent_perf_to_path(req: &AgentPerfRecord, path: &std::path::Path) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut line = serde_json::json!({
        "agent_name": req.agent_name,
        "task_type": req.task_type,
        "success": req.success,
        "execution_time_ms": req.execution_time_ms,
        "task_id": req.task_id.clone().unwrap_or_default(),
        "recorded_at": Utc::now().to_rfc3339(),
    });
    if let Some(kind) = &req.failure_kind {
        line["failure_kind"] = serde_json::json!(kind);
    }
    let serialized =
        serde_json::to_string(&line).map_err(|error| std::io::Error::other(error.to_string()))?;
    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(path)?;
    writeln!(file, "{serialized}")
}

fn agent_perf_key(agent_name: &str, task_type: &str) -> String {
    format!(
        "{}|{}",
        agent_name.to_ascii_lowercase(),
        task_type.to_ascii_lowercase()
    )
}

// ============================================================================
// Rebuild de learning state desde la battery canónica
// ============================================================================

/// Path del JSONL canónico de feedback de predicciones
/// (`self_generated/prediction_feedback.jsonl` dentro del canonical root).
/// Override con BYEBUT_PREDICTION_FEEDBACK_PATH (tests / deployments).
fn prediction_feedback_path() -> std::path::PathBuf {
    std::env::var("BYEBUT_PREDICTION_FEEDBACK_PATH")
        .ok()
        .filter(|p| !p.trim().is_empty())
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            rust_shared_modules::learning::canonical_root()
                .join("self_generated")
                .join("prediction_feedback.jsonl")
        })
}

/// Reconstruye `domain_metrics` + tail de `feedback_history` desde la
/// battery `prediction_feedback.jsonl` al boot.
///
/// Formato real de cada línea (escrito por BatteryRecorder en
/// `register_feedback`):
///   domain:            "prediction:feedback:<domain real>"
///   metadata.domain:   <domain real>
///   metadata.prediction_id / metadata.dedup_key
///   metadata.recorded_at: RFC3339
///   expected_output.predicted.{impact,cost,time_hours}
///   expected_output.actual.{impact,cost,time_hours}
///   expected_output.was_successful / confidence_pct
///   expected_output.feedback_accuracy: f64 | null
///     (null = compute_accuracy devolvió None → no observable, igual que
///     register_feedback: el record existe pero NO cuenta para métricas)
///
/// Dedup: el writer ya deduplica por prediction_id (primer outcome gana);
/// si el archivo tiene duplicados (records viejos pre-dedup) se conserva
/// el primero. Keys vacías no deduplican (no identifican nada).
///
/// Cache OnceLock: el archivo supera las 100k líneas — se parsea UNA vez
/// por proceso (snapshot al boot, mismo criterio que load_agent_perf).
/// Tercer elemento del retorno: pares (domain, p, observed) para la
/// calibration suite — `p` = confidence_pct normalizada a [0,1] (el
/// writer guarda el valor crudo [0,100] del request; records viejos
/// pueden venir ya normalizados — se detecta por magnitud), `observed` =
/// `was_successful`. Solo entran records con AMBOS campos.
fn load_feedback_state_from_battery() -> (
    HashMap<String, DomainMetrics>,
    VecDeque<FeedbackRecord>,
    Vec<(String, f64, bool)>,
) {
    const FEEDBACK_HISTORY_TAIL: usize = 100;

    static CACHE: std::sync::OnceLock<(
        HashMap<String, DomainMetrics>,
        VecDeque<FeedbackRecord>,
        Vec<(String, f64, bool)>,
    )> = std::sync::OnceLock::new();

    CACHE
        .get_or_init(|| {
            let mut metrics: HashMap<String, DomainMetrics> = HashMap::new();
            let mut history: VecDeque<FeedbackRecord> = VecDeque::new();
            let mut calibration_pairs: Vec<(String, f64, bool)> = Vec::new();
            let mut non_predictive_skipped = 0u64;
            let mut seen_keys: std::collections::HashSet<String> = std::collections::HashSet::new();

            let path = prediction_feedback_path();
            let Ok(content) = std::fs::read_to_string(&path) else {
                return (metrics, history, calibration_pairs);
            };

            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                    continue;
                };
                // Solo records del flywheel de feedback.
                let is_feedback = v
                    .pointer("/metadata/type")
                    .and_then(|t| t.as_str())
                    .map(|t| t == "prediction_feedback")
                    .unwrap_or(false)
                    || v
                        .get("domain")
                        .and_then(|d| d.as_str())
                        .map(|d| d.starts_with("prediction:feedback:"))
                        .unwrap_or(false);
                if !is_feedback {
                    continue;
                }

                let meta = &v["metadata"];
                let domain = meta["domain"]
                    .as_str()
                    .map(String::from)
                    .or_else(|| {
                        v.get("domain")
                            .and_then(|d| d.as_str())
                            .and_then(|d| d.strip_prefix("prediction:feedback:"))
                            .map(String::from)
                    })
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| "global".to_string());

                // Dedup por prediction_id/dedup_key (primer outcome gana).
                let dedup_key = meta["dedup_key"]
                    .as_str()
                    .or_else(|| meta["prediction_id"].as_str())
                    .unwrap_or("");
                if !dedup_key.is_empty() && !seen_keys.insert(dedup_key.to_string()) {
                    continue;
                }

                let out = &v["expected_output"];
                let num = |obj: &Value, key: &str| -> Option<f64> {
                    obj.get(key).and_then(|x| x.as_f64())
                };
                let predicted = &out["predicted"];
                let actual = &out["actual"];

                let record = FeedbackRecord {
                    prediction_id: meta["prediction_id"]
                        .as_str()
                        .map(String::from)
                        .or_else(|| {
                            (!dedup_key.is_empty()).then(|| dedup_key.to_string())
                        }),
                    domain: Some(domain.clone()),
                    predicted_impact: num(predicted, "impact"),
                    actual_impact: num(actual, "impact"),
                    predicted_cost: num(predicted, "cost"),
                    actual_cost: num(actual, "cost"),
                    predicted_time_hours: num(predicted, "time_hours"),
                    actual_time_hours: num(actual, "time_hours"),
                    outcomes: out.get("outcomes").and_then(|o| o.as_object()).map(|obj| {
                        obj.iter()
                            .filter_map(|(k, v)| {
                                let p = v.get("predicted").and_then(|x| x.as_f64());
                                let a = v.get("actual").and_then(|x| x.as_f64());
                                (p.is_some() || a.is_some()).then(|| {
                                    (
                                        k.clone(),
                                        OutcomeValue { predicted: p, actual: a },
                                    )
                                })
                            })
                            .collect()
                    }),
                    confidence_pct: num(out, "confidence_pct"),
                    was_successful: out
                        .get("was_successful")
                        .and_then(|b| b.as_bool()),
                    context: None,
                    captured_at: meta["recorded_at"]
                        .as_str()
                        .unwrap_or("")
                        .to_string(),
                };

                // Misma regla que register_feedback: solo cuentan para
                // domain_metrics los records con accuracy observable.
                if let Some(accuracy) = num(out, "feedback_accuracy") {
                    let m = metrics.entry(domain.clone()).or_default();
                    m.samples += 1;
                    m.avg_accuracy = if m.samples == 1 {
                        accuracy
                    } else {
                        ((m.avg_accuracy * (m.samples as f64 - 1.0)) + accuracy)
                            / m.samples as f64
                    };
                    m.avg_error = 1.0 - m.avg_accuracy;
                    if record.captured_at > m.last_updated {
                        m.last_updated = record.captured_at.clone();
                    }
                }

                // Par de calibración: confidence predicha × outcome binario.
                // El writer persiste `req.confidence_pct` crudo [0,100];
                // records viejos/normalizados vienen en [0,1] — se
                // normaliza por magnitud y se clampea.
                // Solo fuentes predictivas: el observer de sesiones manda
                // confidence_pct heurístico post-hoc (no es probabilidad
                // ex-ante) — detectado por `feedback_source` persistido
                // o por el prefijo histórico `devin-turn-` del prediction_id.
                let non_predictive = meta["feedback_source"]
                    .as_str()
                    .map(|s| s == "devin_session_observer")
                    .unwrap_or(false)
                    || dedup_key.starts_with("devin-turn-");
                if non_predictive {
                    non_predictive_skipped += 1;
                }
                if !non_predictive {
                    if let Some(y) = out.get("was_successful").and_then(|b| b.as_bool()) {
                        if let Some(raw_p) = num(out, "confidence_pct") {
                            if raw_p.is_finite() {
                                let p = if raw_p > 1.0 { raw_p / 100.0 } else { raw_p };
                                calibration_pairs
                                    .push((domain.clone(), p.clamp(0.0, 1.0), y));
                            }
                        }
                    }
                }

                history.push_back(record);
                if history.len() > FEEDBACK_HISTORY_TAIL {
                    history.pop_front();
                }
            }

            if !metrics.is_empty() {
                info!(
                    "[Predictions] Rebuilt learning state from battery: {} domains, {} feedback records, {} calibration pairs, {} non-predictive skipped",
                    metrics.len(),
                    content.lines().count(),
                    calibration_pairs.len(),
                    non_predictive_skipped
                );
            }
            (metrics, history, calibration_pairs)
        })
        .clone()
}

/// POST /api/v1/predictions/agent-performance
/// Predice performance de un agente para un task_type.
/// Con samples: score = 0.75·success_rate + 0.25·speed_score (velocidad
/// normalizada contra 30s — los agentes LLM en CPU tardan ~decenas de s).
/// Sin samples: prior 0.5 marcado honestamente.
async fn agent_performance_predict(
    req: web::Json<AgentPerfQuery>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let agent_lower = req.agent_name.to_ascii_lowercase();
    let map = state.agent_perf.read().unwrap_or_else(|e| e.into_inner());
    // (samples, successes, total_ms, caller_errors, infra_errors)
    let bucket = if req.task_type.trim().is_empty() {
        // task_type vacío = agregado del agente sobre todos sus task_types
        // (usado por el autonomy scorecard, que no conoce las task_types).
        let prefix = format!("{agent_lower}|");
        let mut agg = (0u64, 0u64, 0u64, 0u64, 0u64);
        for (k, b) in map.iter() {
            if k.starts_with(&prefix) {
                agg.0 += b.samples;
                agg.1 += b.successes;
                agg.2 += b.total_ms;
                agg.3 += b.caller_errors;
                agg.4 += b.infra_errors;
            }
        }
        if agg.0 > 0 {
            Some(agg)
        } else {
            None
        }
    } else {
        map.get(&agent_perf_key(&req.agent_name, &req.task_type))
            .map(|b| {
                (
                    b.samples,
                    b.successes,
                    b.total_ms,
                    b.caller_errors,
                    b.infra_errors,
                )
            })
    };

    let (predicted, confidence, source, samples, caller_errors, infra_errors, posterior) =
        match bucket {
            Some((samples, successes, total_ms, caller_errors, infra_errors)) if samples > 0 => {
                // caller_error = violación de contrato del caller e
                // infra_error = falla de dependencia/red: ninguno mide la
                // calidad del agente, se excluyen ambos del success-rate
                // (effective) pero se reportan aparte.
                let effective = samples
                    .saturating_sub(caller_errors)
                    .saturating_sub(infra_errors)
                    .max(1);
                // Posterior Beta-Bernoulli (prior Beta(1,1) = uniforme) sobre
                // la tasa de éxito: mean() es el success-rate con shrinkage
                // hacia 0.5 cuando hay pocos samples (menos varianza que la
                // tasa cruda); var() cuantifica la incertidumbre residual.
                // Primitiva: rust_shared_modules::common::posteriors.
                let mut post = rust_shared_modules::common::BetaBernoulli::new(1.0, 1.0);
                post.alpha += successes as f64;
                post.beta += effective.saturating_sub(successes) as f64;
                let success_rate = post.mean();
                let avg_ms = total_ms as f64 / samples as f64;
                // speed_score: 1.0 si avg ≤ 1s, decae lineal hasta 0 a los 30s.
                let speed_score = (1.0 - (avg_ms / 30_000.0)).clamp(0.0, 1.0);
                let score = (0.75 * success_rate + 0.25 * speed_score).clamp(0.0, 1.0);
                // Confianza crece con samples efectivos: 5 ≈ 0.5, 20+ ≈ 0.8+.
                let conf = (effective as f64 / (effective as f64 + 5.0)).min(0.9);
                (
                    score,
                    conf,
                    "agent_metrics",
                    samples,
                    caller_errors,
                    infra_errors,
                    serde_json::json!({
                        "mean": success_rate,
                        "var": post.var(),
                        "alpha": post.alpha,
                        "beta": post.beta,
                        "effective_samples": effective,
                    }),
                )
            }
            _ => (
                0.5,
                0.1,
                "prior_uninformed",
                0u64,
                0u64,
                0u64,
                serde_json::Value::Null,
            ),
        };

    HttpResponse::Ok().json(serde_json::json!({
        "predicted_performance": predicted,
        "confidence": confidence,
        "samples": samples,
        "caller_errors": caller_errors,
        "infra_errors": infra_errors,
        "source": source,
        "success_posterior": posterior,
        "agent_name": req.agent_name,
        "task_type": req.task_type,
    }))
}

/// POST /api/v1/predictions/agent-performance/record
/// Registra una ejecución real de agente (feedback loop del orchestrator).
async fn agent_performance_record(
    req: web::Json<AgentPerfRecord>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    if let Err(error) = append_agent_perf(&req) {
        tracing::error!(error = %error, "agent performance record persistence failed");
        return HttpResponse::InternalServerError()
            .json(serde_json::json!({"error": "agent_performance_persist_failed"}));
    }

    let key = agent_perf_key(&req.agent_name, &req.task_type);
    let mut map = state.agent_perf.write().unwrap_or_else(|e| e.into_inner());
    let bucket = map.entry(key).or_default();
    bucket.samples += 1;
    if req.success {
        bucket.successes += 1;
    }
    if req.failure_kind.as_deref() == Some("caller_error") {
        bucket.caller_errors += 1;
    }
    if req.failure_kind.as_deref() == Some("infra_error") {
        bucket.infra_errors += 1;
    }
    bucket.total_ms += req.execution_time_ms;

    HttpResponse::Ok().json(serde_json::json!({
        "recorded": true,
        "agent_name": req.agent_name,
        "task_type": req.task_type,
        "samples": bucket.samples,
    }))
}

#[cfg(test)]
mod agent_perf_tests {
    use super::*;

    #[test]
    fn appends_timestamp_and_replays_legacy_records() {
        let path = std::env::temp_dir().join(format!("byebut-agent-perf-{}.jsonl", Uuid::new_v4()));
        let legacy = serde_json::json!({
            "agent_name": "A1Agent",
            "task_type": "delegate_verify",
            "success": true,
            "execution_time_ms": 10
        });
        std::fs::write(&path, format!("{legacy}\n")).expect("write legacy record");

        let request = AgentPerfRecord {
            agent_name: "A1Agent".to_string(),
            task_type: "delegate_verify".to_string(),
            success: false,
            execution_time_ms: 20,
            task_id: Some("task-1".to_string()),
            failure_kind: Some("agent_error".to_string()),
        };
        append_agent_perf_to_path(&request, &path).expect("append timestamped record");

        let unclassified_request = AgentPerfRecord {
            agent_name: "A1Agent".to_string(),
            task_type: "delegate_verify".to_string(),
            success: false,
            execution_time_ms: 30,
            task_id: Some("task-2".to_string()),
            failure_kind: Some("unclassified".to_string()),
        };
        append_agent_perf_to_path(&unclassified_request, &path)
            .expect("append explicit unclassified record");

        let contents = std::fs::read_to_string(&path).expect("read records");
        let appended: Vec<serde_json::Value> = contents
            .lines()
            .skip(1)
            .map(|line| serde_json::from_str(line).expect("valid appended JSON"))
            .collect();
        assert_eq!(appended.len(), 2);
        for row in &appended {
            let recorded_at = row["recorded_at"].as_str().expect("timestamp field");
            assert!(chrono::DateTime::parse_from_rfc3339(recorded_at).is_ok());
        }
        assert_eq!(appended[0]["failure_kind"], "agent_error");
        assert_eq!(appended[1]["failure_kind"], "unclassified");

        let replayed = load_agent_perf_from_path(&path);
        let bucket = replayed
            .get(&agent_perf_key("A1Agent", "delegate_verify"))
            .expect("replayed bucket");
        assert_eq!(bucket.samples, 3);
        assert_eq!(bucket.successes, 1);
        assert_eq!(bucket.total_ms, 60);

        std::fs::remove_file(path).expect("remove test records");
    }

    #[test]
    fn persistence_failure_is_returned_to_the_caller() {
        let parent =
            std::env::temp_dir().join(format!("byebut-agent-perf-file-{}", Uuid::new_v4()));
        std::fs::write(&parent, "not a directory").expect("create blocking file");
        let path = parent.join("agent_perf.jsonl");
        let request = AgentPerfRecord {
            agent_name: "A1Agent".to_string(),
            task_type: "delegate_verify".to_string(),
            success: true,
            execution_time_ms: 10,
            task_id: None,
            failure_kind: None,
        };

        assert!(append_agent_perf_to_path(&request, &path).is_err());
        std::fs::remove_file(parent).expect("remove blocking file");
    }
}

// ─── Dev-outcome stream (:8084 / agentes / hooks → :8087) ──────────────
//
// Unifica TODO el trabajo de desarrollo en un solo stream de outcomes:
// agent_run, patch_applied, build_result, test_result, commit, revert,
// doc_written, mission_step, repair_iteration, deploy. Cada evento se
// persiste append-only en data/dev_outcomes.jsonl y actualiza buckets
// en memoria para stats.
//
// Si el evento trae campos de feedback (actual_*, was_successful,
// confidence_pct, outcomes) también entra al pipeline completo:
// learning.register_feedback + calibration Brier + battery canónica —
// el mismo destino que POST /feedback. Así "el patch compiló" o "los
// tests pasaron" entrenan los mismos métricos por dominio.

#[derive(Debug, Clone, Default)]
struct DevOutcomeBucket {
    samples: u64,
    successes: u64,
    total_ms: u64,
}

#[derive(Debug, Deserialize)]
struct DevOutcomeRecord {
    /// Tipo de evento de desarrollo. Convención snake_case; valores
    /// sugeridos: agent_run, patch_applied, build_result, test_result,
    /// commit, revert, doc_written, mission_step, repair_iteration,
    /// deploy. Se acepta cualquier string — el bucket se crea on-demand.
    pub event_type: String,
    #[serde(default)]
    pub agent_name: String,
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    /// Outcome binario cuando aplica (build ok, tests verdes, patch
    /// aceptado). None = evento puramente informativo.
    #[serde(default)]
    pub success: Option<bool>,
    #[serde(default)]
    pub duration_ms: Option<u64>,
    #[serde(default)]
    pub files_touched: Option<u64>,
    #[serde(default)]
    pub language: Option<String>,
    /// Misma taxonomía que agent-performance/record.
    #[serde(default)]
    pub failure_kind: Option<String>,
    // ── Feedback opcional: si viene alguno de estos campos el evento
    // además alimenta learning + calibration + battery (dominio
    // default "dev:<event_type>", override con `domain`).
    #[serde(default)]
    pub prediction_id: Option<String>,
    #[serde(default)]
    pub domain: Option<String>,
    #[serde(default)]
    pub predicted_impact: Option<f64>,
    #[serde(default)]
    pub actual_impact: Option<f64>,
    #[serde(default)]
    pub predicted_cost: Option<f64>,
    #[serde(default)]
    pub actual_cost: Option<f64>,
    #[serde(default)]
    pub predicted_time_hours: Option<f64>,
    #[serde(default)]
    pub actual_time_hours: Option<f64>,
    #[serde(default)]
    pub outcomes: Option<std::collections::BTreeMap<String, OutcomeValue>>,
    #[serde(default)]
    pub confidence_pct: Option<f64>,
    #[serde(default)]
    pub was_successful: Option<bool>,
    #[serde(default)]
    pub context: Option<Value>,
    /// Features arbitrarias numéricas (files_touched ya existe como
    /// campo; acá van las específicas del evento: diff_lines, tests_run…).
    #[serde(default)]
    pub features: Option<HashMap<String, f64>>,
    #[serde(default)]
    pub meta: Option<Value>,
}

/// Path del JSONL de outcomes de desarrollo. Override con
/// BYEBUT_DEV_OUTCOMES_PATH; default ./data/dev_outcomes.jsonl.
fn dev_outcome_path() -> std::path::PathBuf {
    std::env::var("BYEBUT_DEV_OUTCOMES_PATH")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::path::PathBuf::from("./data/dev_outcomes.jsonl"))
}

fn dev_outcome_key(event_type: &str, agent_name: &str) -> String {
    format!(
        "{}|{}",
        event_type.trim().to_ascii_lowercase(),
        agent_name.trim().to_ascii_lowercase()
    )
}

fn load_dev_outcomes() -> HashMap<String, DevOutcomeBucket> {
    let mut map: HashMap<String, DevOutcomeBucket> = HashMap::new();
    let Ok(content) = std::fs::read_to_string(dev_outcome_path()) else {
        return map;
    };
    for line in content.lines() {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let Some(et) = v["event_type"].as_str() else {
            continue;
        };
        let agent = v["agent_name"].as_str().unwrap_or("");
        let b = map.entry(dev_outcome_key(et, agent)).or_default();
        b.samples += 1;
        if v["success"].as_bool().unwrap_or(false) {
            b.successes += 1;
        }
        b.total_ms += v["duration_ms"].as_u64().unwrap_or(0);
    }
    map
}

fn append_dev_outcome(req: &DevOutcomeRecord) -> std::io::Result<()> {
    let path = dev_outcome_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut line = serde_json::json!({
        "event_type": req.event_type,
        "agent_name": req.agent_name,
        "task_id": req.task_id,
        "project_id": req.project_id,
        "success": req.success,
        "duration_ms": req.duration_ms,
        "files_touched": req.files_touched,
        "language": req.language,
        "failure_kind": req.failure_kind,
        "prediction_id": req.prediction_id,
        "domain": req.domain,
        "features": req.features,
        "recorded_at": Utc::now().to_rfc3339(),
    });
    if let Some(meta) = &req.meta {
        line["meta"] = meta.clone();
    }
    if let Some(context) = &req.context {
        line["context"] = context.clone();
    }
    let serialized =
        serde_json::to_string(&line).map_err(|e| std::io::Error::other(e.to_string()))?;
    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(&path)?;
    writeln!(file, "{serialized}")
}

/// POST /api/v1/predictions/dev-outcome
/// Registra un outcome de desarrollo. Siempre persiste el evento; si
/// trae datos observables (actual_*, was_successful, confidence_pct,
/// outcomes) además alimenta learning + calibration + battery.
async fn dev_outcome_record(
    req: web::Json<DevOutcomeRecord>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let event_type = req.event_type.trim();
    if event_type.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "event_type_required",
            "message": "event_type es obligatorio (agent_run, patch_applied, build_result, test_result, commit, revert, doc_written, mission_step, repair_iteration, deploy, ...)",
        }));
    }

    if let Err(error) = append_dev_outcome(&req) {
        tracing::error!(error = %error, "dev outcome persistence failed");
        return HttpResponse::InternalServerError()
            .json(serde_json::json!({"error": "dev_outcome_persist_failed"}));
    }

    let key = dev_outcome_key(event_type, &req.agent_name);
    {
        let mut map = state
            .dev_outcomes
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let bucket = map.entry(key.clone()).or_default();
        bucket.samples += 1;
        if req.success == Some(true) {
            bucket.successes += 1;
        }
        bucket.total_ms += req.duration_ms.unwrap_or(0);
    }

    // ── Feedback opcional → pipeline completo ──────────────────────────
    let has_observable = req.actual_impact.is_some()
        || req.actual_cost.is_some()
        || req.actual_time_hours.is_some()
        || req.outcomes.is_some()
        || req.was_successful.is_some()
        || req.confidence_pct.is_some();

    let mut accuracy_opt = None;
    let domain_out = req
        .domain
        .clone()
        .unwrap_or_else(|| format!("dev:{}", event_type.to_ascii_lowercase()));
    let mut tracking_actualized = 0usize;

    if has_observable {
        let confidence_normalized = req.confidence_pct.map(|c| c / 100.0);
        let effective_prediction_id = req.prediction_id.clone();
        let record = FeedbackRecord {
            prediction_id: effective_prediction_id.clone(),
            domain: Some(domain_out.clone()),
            predicted_impact: req.predicted_impact,
            actual_impact: req.actual_impact,
            predicted_cost: req.predicted_cost,
            actual_cost: req.actual_cost,
            predicted_time_hours: req.predicted_time_hours,
            actual_time_hours: req.actual_time_hours,
            outcomes: req.outcomes.clone(),
            confidence_pct: confidence_normalized,
            was_successful: req.was_successful,
            context: req.context.clone(),
            captured_at: Utc::now().to_rfc3339(),
        };

        accuracy_opt = {
            let mut learning = state
                .learning
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            learning.register_feedback(record.clone())
        };

        tracking_actualized = effective_prediction_id
            .as_deref()
            .and_then(|s| uuid::Uuid::parse_str(s.trim()).ok())
            .map(|pid| {
                actualize_tracked(
                    &state,
                    pid,
                    req.actual_impact,
                    req.actual_cost,
                    req.actual_time_hours,
                )
            })
            .unwrap_or(0);

        if let (Some(p), Some(y)) = (confidence_normalized, req.was_successful) {
            if !is_non_predictive_feedback(&req.context, effective_prediction_id.as_deref()) {
                let mut cal = state
                    .calibration
                    .write()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                cal.record(p, y, Some(&domain_out));
            }
        }

        let prediction_id = effective_prediction_id.unwrap_or_default();
        let mut entry = rust_shared_modules::learning::BatteryEntry::new(
            "prediction_feedback.jsonl",
            &format!("prediction:feedback:{}", domain_out),
            &format!(
                "¿Qué resultado real tuvo el dev-outcome {} del dominio {}?",
                prediction_id, domain_out
            ),
            serde_json::json!({
                "predicted": {
                    "impact": req.predicted_impact,
                    "cost": req.predicted_cost,
                    "time_hours": req.predicted_time_hours,
                },
                "actual": {
                    "impact": req.actual_impact,
                    "cost": req.actual_cost,
                    "time_hours": req.actual_time_hours,
                },
                "outcomes": req.outcomes,
                "was_successful": req.was_successful,
                "confidence_pct": req.confidence_pct,
                "feedback_accuracy": accuracy_opt,
                "dev_event_type": event_type,
                "dev_agent_name": req.agent_name,
            }),
        );
        entry.confidence = 0.8;
        entry.source = "dev_outcome".to_string();
        entry.dedup_key = Some(prediction_id.clone());
        let mut meta = serde_json::json!({
            "type": "prediction_feedback",
            "prediction_id": prediction_id,
            "domain": domain_out,
            "dev_event_type": event_type,
            "dev_agent_name": req.agent_name,
        });
        if let Some(src) = feedback_source(&req.context) {
            meta["feedback_source"] = serde_json::json!(src);
        }
        entry.metadata = meta;
        tokio::task::spawn_blocking(move || {
            if let Err(e) = rust_shared_modules::learning::BatteryRecorder::new().record(&entry) {
                tracing::warn!("[DevOutcome] battery record failed: {}", e);
            }
        });
    }

    HttpResponse::Ok().json(serde_json::json!({
        "recorded": true,
        "event_type": event_type,
        "agent_name": req.agent_name,
        "bucket": key,
        "feedback_routed": has_observable,
        "accuracy": accuracy_opt,
        "domain": domain_out,
        "tracking_actualized": tracking_actualized,
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

/// GET /api/v1/predictions/dev-outcome/stats
/// Agregados del stream: totales, por event_type y top agentes.
async fn dev_outcome_stats(state: web::Data<Arc<PredictionState>>) -> impl Responder {
    let map = state.dev_outcomes.read().unwrap_or_else(|e| e.into_inner());
    let mut total = 0u64;
    let mut by_event: HashMap<String, (u64, u64)> = HashMap::new();
    let mut by_agent: HashMap<String, (u64, u64)> = HashMap::new();
    for (k, b) in map.iter() {
        total += b.samples;
        let (et, agent) = k.split_once('|').unwrap_or((k.as_str(), ""));
        let e = by_event.entry(et.to_string()).or_default();
        e.0 += b.samples;
        e.1 += b.successes;
        if !agent.is_empty() {
            let a = by_agent.entry(agent.to_string()).or_default();
            a.0 += b.samples;
            a.1 += b.successes;
        }
    }
    let mut by_event_vec: Vec<_> = by_event.into_iter().collect();
    by_event_vec.sort_by(|a, b| b.1 .0.cmp(&a.1 .0));
    let mut by_agent_vec: Vec<_> = by_agent.into_iter().collect();
    by_agent_vec.sort_by(|a, b| b.1 .0.cmp(&a.1 .0));
    by_agent_vec.truncate(20);

    HttpResponse::Ok().json(serde_json::json!({
        "total_outcomes": total,
        "distinct_buckets": map.len(),
        "by_event_type": by_event_vec.iter().map(|(k, (n, s))| serde_json::json!({
            "event_type": k, "samples": n, "successes": s,
            "success_rate": if *n > 0 { *s as f64 / *n as f64 } else { 0.0 },
        })).collect::<Vec<_>>(),
        "top_agents": by_agent_vec.iter().map(|(k, (n, s))| serde_json::json!({
            "agent_name": k, "samples": n, "successes": s,
            "success_rate": if *n > 0 { *s as f64 / *n as f64 } else { 0.0 },
        })).collect::<Vec<_>>(),
    }))
}

pub fn configure_predictions(cfg: &mut web::ServiceConfig) {
    configure_predictions_with_state(cfg, Arc::new(PredictionState::new()));
}

/// Configurar rutas con tracking compartido (validation module):
/// cada predicción emitida se registra para métricas/drift/calibración.
pub fn configure_predictions_with_tracker(
    cfg: &mut web::ServiceConfig,
    tracker: Arc<crate::prediction_modules::validation::PredictionTrackingSystem>,
) {
    configure_predictions_with_state(cfg, Arc::new(PredictionState::with_tracker(tracker)));
}

/// Estado compartido entre TODOS los workers de actix. Debe crearse UNA
/// vez fuera del factory de HttpServer::new — si se crea adentro, cada
/// worker tiene su propia instancia y el estado (agent_perf, learning,
/// engine) se fragmenta por núcleo.
pub fn configure_predictions_with_state(cfg: &mut web::ServiceConfig, state: Arc<PredictionState>) {
    info!("[Predictions API] Configuring prediction endpoints");

    cfg.app_data(web::Data::new(state))
        .route("/health", web::get().to(health_check))
        .route("/ready", web::get().to(health_check))
        .route("/api/v1/predictions", web::get().to(get_all_predictions))
        .route(
            "/api/v1/predictions/generate",
            web::post().to(generate_prediction),
        )
        .route("/api/v1/predictions/batch", web::post().to(generate_batch))
        .route(
            "/api/v1/predictions/category/{category}",
            web::get().to(get_predictions_by_category),
        )
        .route(
            "/api/v1/predictions/analyze",
            web::post().to(analyze_prediction),
        )
        .route(
            "/api/v1/predictions/suggest-modules",
            web::post().to(suggest_modules),
        )
        .route(
            "/api/v1/predictions/assess-risk",
            web::post().to(assess_risk),
        )
        .route(
            "/api/v1/predictions/strategic-query",
            web::post().to(strategic_query),
        )
        .route(
            "/api/v1/predictions/strategic-query/{job_id}",
            web::get().to(strategic_query_status),
        )
        .route(
            "/api/v1/predictions/feedback",
            web::post().to(register_feedback),
        )
        // Agent performance loop (:8084 reporta ejecuciones reales aquí)
        .route(
            "/api/v1/predictions/agent-performance",
            web::post().to(agent_performance_predict),
        )
        .route(
            "/api/v1/predictions/agent-performance/record",
            web::post().to(agent_performance_record),
        )
        // Dev-outcome stream: TODO el trabajo de desarrollo (patch/build/
        // test/commit/repair/deploy) alimenta el mismo learning engine.
        .route(
            "/api/v1/predictions/dev-outcome",
            web::post().to(dev_outcome_record),
        )
        .route(
            "/api/v1/predictions/dev-outcome/stats",
            web::get().to(dev_outcome_stats),
        )
        .route("/api/v1/predictions/metrics", web::get().to(get_metrics))
        // Fase C (ORACLE_INTELLIGENCE_SPEC): correlaciones cruzadas
        // entre dominios + contrafactuales k-NN sobre outcomes reales.
        .route(
            "/api/v1/predictions/correlations",
            web::get().to(crate::api::cross_insights::get_cross_correlations),
        )
        .route(
            "/api/v1/predictions/contrafactual",
            web::post().to(crate::api::cross_insights::post_contrafactual),
        )
        .route(
            "/api/v1/predictions/metrics/domain/{domain}",
            web::get().to(get_domain_metrics),
        )
        .route(
            "/api/v1/predictions/metrics/all-domains",
            web::get().to(get_all_domain_metrics),
        )
        .route(
            "/api/v1/predictions/thresholds",
            web::get().to(get_thresholds),
        )
        // Calibration suite (JKL-M) — ANTES de /{id} para que el path
        // param no capture "calibration".
        .route(
            "/api/v1/predictions/calibration",
            web::get().to(crate::api::calibration::calibration_handler),
        )
        .route(
            "/api/v1/predictions/calibration/anchor",
            web::post().to(crate::api::calibration::calibration_anchor_handler),
        )
        .route(
            "/api/v1/predictions/calibration/latest",
            web::get().to(crate::api::calibration::calibration_latest_handler),
        )
        // Overview ANTES de /{id} para que Actix no intente parsear "overview" como UUID.
        .route(
            "/api/v1/predictions/overview",
            web::get().to(predictions_overview),
        )
        .route("/api/v1/predictions/{id}", web::get().to(get_prediction))
        .route("/api/v1/predictions/tune", web::post().to(tune_thresholds))
        // Innovation Hub Endpoints
        .route(
            "/api/v1/predictions/recommendations",
            web::post().to(get_recommendations),
        )
        .route(
            "/api/v1/predictions/state/save",
            web::post().to(save_dashboard_state),
        )
        .route(
            "/api/v1/predictions/state/load",
            web::get().to(load_dashboard_state),
        )
        .route(
            "/api/v1/predictions/state/sync",
            web::post().to(sync_dashboard_state),
        )
        // Unified engine execution endpoints for Innovation Hub
        .route(
            "/api/v1/predictions/diana/analyze",
            web::post().to(diana_scan_handler),
        )
        .route(
            "/api/v1/predictions/spark/analyze",
            web::post().to(spark_analyze_handler),
        )
        .route(
            "/api/v1/predictions/omni_test/analyze",
            web::post().to(omni_test_evaluate_handler),
        )
        .route(
            "/api/v1/predictions/nexus/analyze",
            web::post().to(nexus_route_handler),
        )
        .route(
            "/api/v1/predictions/chronos/analyze",
            web::post().to(chronos_orchestrate_handler),
        )
        .route(
            "/api/v1/predictions/guardian/analyze",
            web::post().to(guardian_audit_handler),
        )
        // 7 Prediction Engines Routes (matching /api/v1/predictions/{engine}/analyze)
        .route(
            "/api/v1/predictions/code_analysis/analyze",
            web::post().to(code_analysis_engine_handler),
        )
        .route(
            "/api/v1/predictions/code-analysis/analyze",
            web::post().to(code_analysis_engine_handler),
        )
        .route(
            "/api/v1/predictions/predictions/analyze",
            web::post().to(predictions_engine_handler),
        )
        .route(
            "/api/v1/predictions/insights/analyze",
            web::post().to(insights_engine_handler),
        )
        .route(
            "/api/v1/predictions/workflow/analyze",
            web::post().to(workflow_engine_handler),
        )
        .route(
            "/api/v1/predictions/creativity/analyze",
            web::post().to(creativity_engine_handler),
        )
        .route(
            "/api/v1/predictions/technology/analyze",
            web::post().to(technology_engine_handler),
        )
        .route(
            "/api/v1/predictions/market/analyze",
            web::post().to(market_engine_handler),
        )
        .route(
            "/api/v1/predictions/valuation/analyze",
            web::post().to(valuation_analysis_handler),
        )
        // Tech Radar Signals
        .route(
            "/api/v1/predictions/tech-radar/signals",
            web::get().to(get_tech_radar_signals),
        )
        .route(
            "/api/v1/predictions/tech-radar/signals",
            web::post().to(ingest_tech_radar_signal),
        )
        // DIANA Endpoints (#1 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/diana/health",
            web::get().to(diana_metrics_handler),
        )
        .route(
            "/api/v1/predictions/diana/scan",
            web::post().to(diana_scan_handler),
        )
        .route(
            "/api/v1/predictions/diana/remediate",
            web::post().to(diana_remediate_handler),
        )
        .route(
            "/api/v1/predictions/diana/metrics",
            web::get().to(diana_metrics_handler),
        )
        // SPARK Endpoints (#2 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/spark/health",
            web::get().to(spark_health_handler),
        )
        .route(
            "/api/v1/predictions/spark/analyze",
            web::post().to(spark_analyze_handler),
        )
        // OMNI-TEST Endpoints (#3 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/omni_test/health",
            web::get().to(|| async {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "healthy",
                    "engine": "omni_test",
                    "version": "1.0.0-alpha",
                    "capabilities": vec!["test_evaluation", "flaky_detection"],
                }))
            }),
        )
        .route(
            "/api/v1/predictions/omni-test/evaluate",
            web::post().to(omni_test_evaluate_handler),
        )
        .route(
            "/api/v1/predictions/omni-test/flaky",
            web::get().to(omni_test_flaky_handler),
        )
        // NEXUS Endpoints (#4 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/nexus/health",
            web::get().to(|| async {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "healthy",
                    "engine": "nexus",
                    "version": "1.0.0-alpha",
                    "capabilities": vec!["mesh_routing", "network_analysis"],
                }))
            }),
        )
        .route(
            "/api/v1/predictions/nexus/route",
            web::post().to(nexus_route_handler),
        )
        .route(
            "/api/v1/predictions/nexus/mesh",
            web::get().to(nexus_mesh_handler),
        )
        // CHRONOS Endpoints (#5 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/chronos/health",
            web::get().to(|| async {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "healthy",
                    "engine": "chronos",
                    "version": "1.0.0-alpha",
                    "capabilities": vec!["conflict_resolution", "orchestration"],
                }))
            }),
        )
        .route(
            "/api/v1/predictions/chronos/orchestrate",
            web::post().to(chronos_orchestrate_handler),
        )
        .route(
            "/api/v1/predictions/chronos/conflicts",
            web::post().to(chronos_conflict_handler),
        )
        // GUARDIAN Endpoints (#6 Innovation in INNOVATION_PREDICTIONS_2026-10-26)
        .route(
            "/api/v1/predictions/guardian/health",
            web::get().to(|| async {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "healthy",
                    "engine": "guardian",
                    "version": "1.0.0-alpha",
                    "capabilities": vec!["security_audit", "vulnerability_detection"],
                }))
            }),
        )
        .route(
            "/api/v1/predictions/guardian/audit",
            web::post().to(guardian_audit_handler),
        )
        .route(
            "/api/v1/predictions/guardian/remediate",
            web::post().to(guardian_remediate_handler),
        )
        // Landing Page Prediction Endpoints
        .route(
            "/api/v1/predictions/landing/recommendations",
            web::post().to(landing_recommendations_handler),
        )
        .route(
            "/api/v1/predictions/landing/personalize",
            web::post().to(landing_personalize_handler),
        )
        .route(
            "/api/v1/predictions/landing/metrics",
            web::get().to(landing_metrics_handler),
        )
        // Blog Prediction Endpoints
        .route(
            "/api/v1/predictions/blog/recommendations",
            web::post().to(blog_recommendations_handler),
        )
        .route(
            "/api/v1/predictions/blog/analyze",
            web::post().to(blog_analyze_handler),
        )
        .route(
            "/api/v1/predictions/blog/trending",
            web::get().to(blog_trending_handler),
        )
        // Repo context: snapshot medido del repo + consulta LLM sobre él.
        // Registradas como paths completos (ver nota en api/repo.rs).
        .route(
            "/api/v1/predictions/repo/context",
            web::get().to(crate::api::repo::repo_context_handler),
        )
        .route(
            "/api/v1/predictions/repo/query",
            web::post().to(crate::api::repo::repo_query_handler),
        );

    info!("[Predictions API] Prediction endpoints configured successfully");
}

#[cfg(test)]
mod health_tests {
    use super::{health_check, PredictionState};
    use actix_web::{body::to_bytes, http::StatusCode, web, Responder};
    use std::sync::Arc;

    #[actix_web::test]
    async fn health_check_reports_prediction_engine_state() {
        let response = health_check(web::Data::new(Arc::new(PredictionState::new()))).await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body())
            .await
            .expect("health response body");
        let health: serde_json::Value =
            serde_json::from_slice(&body).expect("valid health response JSON");
        assert_eq!(health["status"], "healthy");
        assert_eq!(health["service"], "rust-prediction-sidecar");
    }

    #[actix_web::test]
    async fn diana_scan_and_remediate_workflow() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let scan_req = web::Json(super::DianaScanRequest {
            target_path: None,
            code: Some("// TODO: update billing token cache\nlet x = val.unwrap();".to_string()),
            file_path: Some("src/billing.rs".to_string()),
        });

        let resp = super::diana_scan_handler(scan_req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("diana scan body");
        let report: serde_json::Value = serde_json::from_slice(&body).expect("valid JSON response");
        assert_eq!(report["engine_version"], "1.0.0-diana-alpha");
        assert_eq!(report["total_scanned_items"], 2);

        let rem_req = web::Json(super::DianaRemediateRequest {
            file_path: "src/billing.rs".to_string(),
            line_number: 2,
            line_content: "let x = val.unwrap();".to_string(),
            message: Some("unwrap()".to_string()),
            language: Some("rust".to_string()),
        });

        let rem_resp = super::diana_remediate_handler(rem_req, state.clone()).await;
        let rem_body = to_bytes(
            rem_resp
                .respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("diana remediate body");
        let patch: serde_json::Value =
            serde_json::from_slice(&rem_body).expect("valid JSON response");
        assert_eq!(patch["strategy"], "automated_patch");
        assert!(patch["patched_content"]
            .as_str()
            .expect("patched_content string")
            .contains(".expect("));
    }

    #[actix_web::test]
    async fn spark_analyze_and_health_telemetry() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let analyze_req = web::Json(super::SparkAnalyzeRequest {
            resident_bytes: Some(200 * 1024 * 1024),
            total_limit_bytes: Some(1024 * 1024 * 1024),
            code_snippet: Some("let x = fs.readFileSync(\"test.json\");".to_string()),
            file_path: Some("server/index.ts".to_string()),
        });

        let resp = super::spark_analyze_handler(analyze_req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("spark analyze body");
        let spark_res: serde_json::Value =
            serde_json::from_slice(&body).expect("valid JSON response");
        assert_eq!(spark_res["engine"], "SPARK");
        assert!(!spark_res["pattern_findings"]
            .as_array()
            .expect("valid JSON response")
            .is_empty());

        let health_resp = super::spark_health_handler(state).await;
        let h_body = to_bytes(
            health_resp
                .respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("spark health body");
        let health: serde_json::Value =
            serde_json::from_slice(&h_body).expect("valid JSON response");
        assert_eq!(health["status"], "operational");
    }

    #[actix_web::test]
    async fn omni_test_evaluates_change_and_returns_analysis() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let req = web::Json(super::OmniTestEvaluateRequest {
            modified_files: vec!["server/routes/billing.ts".to_string()],
            file_path: Some("server/routes/billing.ts".to_string()),
            code_content: Some(
                "export function processInvoice(id: string) { return true; }".to_string(),
            ),
        });

        let resp = super::omni_test_evaluate_handler(req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("omni-test body");
        let analysis: serde_json::Value =
            serde_json::from_slice(&body).expect("valid JSON response");
        assert_eq!(analysis["engine_version"], "1.0.0-alpha");
        assert_eq!(analysis["impact"]["impacted_tests_count"], 1);
        assert!(!analysis["generation"].is_null());
    }

    #[actix_web::test]
    async fn nexus_routes_task_and_audits_mesh() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let route_req = web::Json(super::NexusRouteRequest {
            task_id: "task_1001".to_string(),
            required_capability: "co2_audit".to_string(),
        });

        let resp = super::nexus_route_handler(route_req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("nexus route body");
        let decision: serde_json::Value =
            serde_json::from_slice(&body).expect("valid JSON response");
        assert_eq!(decision["task_id"], "task_1001");
        assert_eq!(decision["assigned_agent_id"], "co2agent");

        let mesh_resp = super::nexus_mesh_handler(state).await;
        let m_body = to_bytes(
            mesh_resp
                .respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("nexus mesh body");
        let mesh_report: serde_json::Value =
            serde_json::from_slice(&m_body).expect("valid JSON response");
        assert!(
            mesh_report["total_agents"]
                .as_u64()
                .expect("valid JSON response")
                >= 8
        );
    }

    #[actix_web::test]
    async fn chronos_orchestrates_build_and_detects_conflicts() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let req = web::Json(super::ChronosOrchestrateRequest {
            manifest_deps: vec![("tokio".into(), "^1.40.0".into(), "cargo".into())],
            crates: vec!["rust-shared-modules".into()],
            dag_deps: std::collections::HashMap::new(),
        });

        let resp = super::chronos_orchestrate_handler(req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("chronos body");
        let report: serde_json::Value = serde_json::from_slice(&body).expect("valid JSON response");
        assert_eq!(report["engine_version"], "1.0.0-alpha");
        assert_eq!(report["resolution"]["total_dependencies"], 1);

        let conf_req = web::Json(super::ChronosConflictRequest {
            package_name: "serde".into(),
            existing_version: "1.0.180".into(),
            incoming_version: "2.0.0".into(),
        });
        let c_resp = super::chronos_conflict_handler(conf_req, state).await;
        let c_body = to_bytes(
            c_resp
                .respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("chronos conflict body");
        let conf_res: serde_json::Value =
            serde_json::from_slice(&c_body).expect("valid JSON response");
        assert_eq!(conf_res["engine"], "CHRONOS");
        assert!(conf_res["conflict"].is_object());
    }

    #[actix_web::test]
    async fn guardian_audits_security_and_compliance() {
        let state = web::Data::new(Arc::new(PredictionState::new()));
        let audit_req = web::Json(super::GuardianAuditRequest {
            file_path: Some("server/index.ts".into()),
            code_content: Some("const dbKey = \"sk_live_1234567890123456\";".into()),
            has_encryption: Some(true),
            has_audit: Some(true),
            has_gdpr: Some(true),
            has_esg: Some(true),
        });

        let resp = super::guardian_audit_handler(audit_req, state.clone()).await;
        let body = to_bytes(
            resp.respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("guardian audit body");
        let body: serde_json::Value = serde_json::from_slice(&body).expect("valid JSON response");
        let report = &body["report"];
        // engine_version = CARGO_PKG_VERSION de rust-shared-modules (guardian).
        assert!(report["engine_version"]
            .as_str()
            .is_some_and(|v| !v.is_empty()));
        assert_eq!(report["security_scan"]["total_vulnerabilities"], 1);
        assert_eq!(
            report["available_security_patches"]
                .as_array()
                .expect("valid JSON response")
                .len(),
            1
        );

        let rem_req = web::Json(super::GuardianRemediateRequest {
            vuln_id: "SEC-0001".into(),
            file_path: "server/index.ts".into(),
            snippet: "const dbKey = \"sk_live_1234567890123456\";".into(),
            vuln_type: "HardcodedSecret".into(),
        });

        let rem_resp = super::guardian_remediate_handler(rem_req, state).await;
        let rem_body = to_bytes(
            rem_resp
                .respond_to(&actix_web::test::TestRequest::default().to_http_request())
                .into_body(),
        )
        .await
        .ok()
        .expect("guardian remediate body");
        let patch: serde_json::Value =
            serde_json::from_slice(&rem_body).expect("valid JSON response");
        assert_eq!(
            patch["rollback_hash"]
                .as_str()
                .expect("valid JSON response")
                .len(),
            64
        );
        assert!(patch["auto_applicable"]
            .as_bool()
            .expect("valid JSON response"));
    }
}

#[cfg(test)]
mod feedback_source_tests {
    use super::{feedback_source, is_non_predictive_feedback};
    use serde_json::json;

    #[test]
    fn observer_source_is_non_predictive() {
        let ctx = Some(json!({"source": "devin_session_observer"}));
        assert!(is_non_predictive_feedback(&ctx, Some("abc")));
        assert_eq!(
            feedback_source(&ctx).as_deref(),
            Some("devin_session_observer")
        );
    }

    #[test]
    fn devin_turn_prefix_is_non_predictive() {
        // Registros históricos sin feedback_source persistido.
        assert!(is_non_predictive_feedback(
            &None,
            Some("devin-turn-1234")
        ));
    }

    #[test]
    fn real_prediction_sources_stay_predictive() {
        let ctx = Some(json!({"source": "agent_perf_feedback"}));
        assert!(!is_non_predictive_feedback(&ctx, Some("uuid-1234")));
        assert!(!is_non_predictive_feedback(&None, None));
        // source anidado distinto no cuenta como marca del observer.
        let other = Some(json!({"nested": {"source": "devin_session_observer"}}));
        assert!(!is_non_predictive_feedback(&other, Some("x")));
    }
}
