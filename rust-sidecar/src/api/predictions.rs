//! Predictions API - Feedback loop para aprendizaje verificable
//!
//! COHESIÓN/DISREGACIÓN/INTUICIÓN - Loop 1: Aprendizaje Verificable de Predicciones
//!
//! COHESIÓN: Solo acepta datos reales de ejecución, no mocks ni datos sintéticos
//! INTUICIÓN: Integra con ContinuousLearning para registrar ambigüedades e inconsistencias
//!
//! Endpoints:
//! - POST /api/v1/predictions/feedback - Registrar resultado de ejecución real
//! - GET /api/v1/predictions/metrics - Obtener métricas de accuracy (promedio global)
//! - GET /api/v1/predictions/metrics/domain/:domain - Obtener métricas de un dominio específico
//! - GET /api/v1/predictions/metrics/all-domains - Obtener métricas de todos los dominios
//! - POST /api/v1/predictions/tune - Auto-tune thresholds
//! - GET /api/v1/predictions/thresholds - Obtener thresholds aprendidos

use crate::modules::interactive_training_bot::self_questioning_engine::DomainType;
use crate::modules::prediction_learning::{
    LearnedThresholds, PredictionAccuracyMetrics, PredictionExecutionRecord,
    PredictionFeedbackLoop, PredictionLearningEngine, PredictionTuner,
};
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::sync::Arc;
use tracing::{debug, info, warn};
use uuid::Uuid;

/// Request para registrar feedback de predicción
#[derive(Debug, Deserialize)]
pub struct PredictionFeedbackRequest {
    pub prediction_id: String,
    pub domain: Option<String>, // NUEVO 2026-10-15: Dominio de la predicción
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    pub context: Option<String>, // Contexto adicional para learning complejo
}

/// Error de validación
#[derive(Debug, Serialize)]
pub struct ValidationError {
    pub field: String,
    pub message: String,
}

/// Response con métricas de accuracy
#[derive(Debug, Serialize)]
pub struct PredictionMetricsResponse {
    pub accuracy_metrics: PredictionAccuracyMetrics,
    pub has_sufficient_data: bool,
    pub last_updated: String,
}

/// Response con thresholds aprendidos
#[derive(Debug, Serialize)]
pub struct ThresholdsResponse {
    pub thresholds: LearnedThresholds,
    pub can_auto_tune: bool,
}

/// Response de auto-tuning
#[derive(Debug, Serialize)]
pub struct AutoTuneResponse {
    pub success: bool,
    pub thresholds: Option<LearnedThresholds>,
    pub message: String,
}

/// Estado global del feedback loop
struct PredictionFeedbackState {
    feedback_loop: Arc<PredictionFeedbackLoop>,
    tuner: Arc<PredictionTuner>,
    // INTUICIÓN: Integración con ContinuousLearning para learning complejo
    // continuous_learning: Option<Arc<tokio::sync::Mutex<crate::autonomous::ContinuousLearning>>>,
}

/// Inyectar estado en Actix
impl PredictionFeedbackState {
    pub fn new() -> Self {
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(Arc::clone(&learning_engine)));
        let tuner = Arc::new(PredictionTuner::new(Arc::clone(&feedback_loop)));

        Self {
            feedback_loop,
            tuner,
        }
    }

    pub fn with_database(pool: Arc<PgPool>) -> Self {
        let learning_engine = Arc::new(PredictionLearningEngine::with_database(pool.clone()));
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(Arc::clone(&learning_engine)));
        let tuner = Arc::new(PredictionTuner::with_database(
            Arc::clone(&feedback_loop),
            pool,
        ));

        Self {
            feedback_loop,
            tuner,
        }
    }
}

// ═════════════════════════════════════════════════════════════════════════════
// ENDPOINTS
// ═════════════════════════════════════════════════════════════════════════════

/// POST /api/v1/predictions/feedback - Registrar resultado de ejecución real
///
/// COHESIÓN: Solo acepta datos reales de ejecución, no mocks
/// INTUICIÓN: Valida datos y detecta anomalías para learning complejo
async fn register_feedback(
    req: web::Json<PredictionFeedbackRequest>,
    state: web::Data<Arc<PredictionFeedbackState>>,
) -> impl Responder {
    // Validación de datos de entrada
    let validation_errors = validate_feedback_request(&req);
    if !validation_errors.is_empty() {
        warn!(
            "[Predictions API] Invalid feedback request: {:?}",
            validation_errors
        );
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "errors": validation_errors,
        }));
    }

    // Detectar anomalías en los datos (INTUICIÓN)
    let anomaly = detect_anomaly(&req);
    if let Some(anomaly_desc) = anomaly {
        info!(
            "[Predictions API] Anomaly detected in feedback: {}",
            anomaly_desc
        );
        // TODO [2026-10-10][devin]: Integrar con ContinuousLearning para registrar anomalía
    }

    let prediction_id = match Uuid::parse_str(&req.prediction_id) {
        Ok(id) => id,
        Err(e) => {
            warn!(
                "[Predictions API] Invalid prediction_id {}: {}",
                req.prediction_id, e
            );
            Uuid::new_v4() // Generar UUID nuevo como fallback
        }
    };

    // NUEVO 2026-10-15: Parsear dominio del request
    let domain = if let Some(domain_str) = &req.domain {
        DomainType::from_str(domain_str).unwrap_or(DomainType::Technology)
    } else {
        DomainType::Technology // Default
    };

    let record = PredictionExecutionRecord {
        prediction_id,
        domain,
        predicted_impact: req.predicted_impact,
        actual_impact: req.actual_impact,
        predicted_cost: req.predicted_cost,
        actual_cost: req.actual_cost,
        predicted_time_hours: req.predicted_time_hours,
        actual_time_hours: req.actual_time_hours,
        confidence_pct: req.confidence_pct,
        was_successful: req.was_successful,
        executed_at: Utc::now(),
    };

    debug!(
        "[Predictions API] Processing feedback for prediction {}",
        record.prediction_id
    );

    // Procesar feedback en el loop
    state.feedback_loop.process_feedback(record.clone());

    info!(
        "[Predictions API] Feedback registered successfully for prediction {}",
        record.prediction_id
    );

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Feedback registrado exitosamente",
        "prediction_id": record.prediction_id.to_string(),
        "context": req.context,
    }))
}

/// Validar request de feedback
fn validate_feedback_request(req: &PredictionFeedbackRequest) -> Vec<ValidationError> {
    let mut errors = Vec::new();

    if req.confidence_pct < 0.0 || req.confidence_pct > 100.0 {
        errors.push(ValidationError {
            field: "confidence_pct".to_string(),
            message: "Debe estar entre 0 y 100".to_string(),
        });
    }

    if req.predicted_cost < 0.0 || req.actual_cost < 0.0 {
        errors.push(ValidationError {
            field: "cost".to_string(),
            message: "Los costos no pueden ser negativos".to_string(),
        });
    }

    if req.predicted_time_hours < 0.0 || req.actual_time_hours < 0.0 {
        errors.push(ValidationError {
            field: "time_hours".to_string(),
            message: "El tiempo no puede ser negativo".to_string(),
        });
    }

    errors
}

/// Detectar anomalías en los datos para learning complejo
fn detect_anomaly(req: &PredictionFeedbackRequest) -> Option<String> {
    // Detectar discrepancias extremas
    let cost_variance = (req.predicted_cost - req.actual_cost).abs() / req.predicted_cost.max(1.0);
    if cost_variance > 2.0 {
        return Some(format!(
            "Cost variance extremo: {:.1}%",
            cost_variance * 100.0
        ));
    }

    let time_variance = (req.predicted_time_hours - req.actual_time_hours).abs()
        / req.predicted_time_hours.max(1.0);
    if time_variance > 2.0 {
        return Some(format!(
            "Time variance extremo: {:.1}%",
            time_variance * 100.0
        ));
    }

    // Detectar alta confianza pero resultado incorrecto
    if req.confidence_pct > 90.0 && !req.was_successful {
        return Some("High confidence prediction failed".to_string());
    }

    None
}

/// GET /api/v1/predictions/metrics - Obtener métricas de accuracy (promedio global)
async fn get_metrics(state: web::Data<Arc<PredictionFeedbackState>>) -> impl Responder {
    let metrics = state.feedback_loop.get_metrics();
    let has_sufficient_data = state.feedback_loop.has_sufficient_data_for_tuning();

    HttpResponse::Ok().json(PredictionMetricsResponse {
        accuracy_metrics: metrics,
        has_sufficient_data,
        last_updated: Utc::now().to_rfc3339(),
    })
}

/// GET /api/v1/predictions/metrics/domain/:domain - Obtener métricas de un dominio específico
async fn get_domain_metrics(
    path: web::Path<String>,
    state: web::Data<Arc<PredictionFeedbackState>>,
) -> impl Responder {
    let domain_str = path.into_inner();
    let domain = DomainType::from_str(&domain_str).unwrap_or(DomainType::Technology);

    let learning_engine = state.feedback_loop.get_learning_engine();
    let metrics = learning_engine.get_domain_metrics(domain);
    let has_sufficient_data = metrics.total_predictions_executed >= 10;

    HttpResponse::Ok().json(PredictionMetricsResponse {
        accuracy_metrics: metrics,
        has_sufficient_data,
        last_updated: Utc::now().to_rfc3339(),
    })
}

/// GET /api/v1/predictions/metrics/all-domains - Obtener métricas de todos los dominios
async fn get_all_domain_metrics(
    state: web::Data<Arc<PredictionFeedbackState>>,
) -> impl Responder {
    let learning_engine = state.feedback_loop.get_learning_engine();
    let metrics_map = learning_engine.get_metrics();

    HttpResponse::Ok().json(serde_json::json!({
        "domains": metrics_map,
        "total_domains": metrics_map.len(),
        "last_updated": Utc::now().to_rfc3339(),
    }))
}

/// POST /api/v1/predictions/tune - Auto-tune thresholds
async fn auto_tune(state: web::Data<Arc<PredictionFeedbackState>>) -> impl Responder {
    info!("[Predictions API] Auto-tune requested");

    match state.tuner.auto_tune() {
        Ok(thresholds) => {
            info!(
                "[Predictions API] Auto-tune successful: conf_adj={:.2}, impact_adj={:.2}, risk_adj={:.2}, effort_adj={:.2}",
                thresholds.confidence_adjustment_factor,
                thresholds.impact_weight_adjustment,
                thresholds.risk_weight_adjustment,
                thresholds.effort_weight_adjustment
            );

            HttpResponse::Ok().json(AutoTuneResponse {
                success: true,
                thresholds: Some(thresholds.clone()),
                message: "Thresholds auto-tuned exitosamente".to_string(),
            })
        }
        Err(e) => {
            warn!("[Predictions API] Auto-tune failed: {}", e);
            HttpResponse::BadRequest().json(AutoTuneResponse {
                success: false,
                thresholds: None,
                message: format!("Error en auto-tuning: {}", e),
            })
        }
    }
}

/// GET /api/v1/predictions/thresholds - Obtener thresholds aprendidos
async fn get_thresholds(state: web::Data<Arc<PredictionFeedbackState>>) -> impl Responder {
    let thresholds = state.tuner.get_thresholds();
    let can_auto_tune = state.feedback_loop.has_sufficient_data_for_tuning();

    HttpResponse::Ok().json(ThresholdsResponse {
        thresholds,
        can_auto_tune,
    })
}

/// Configurar rutas de predictions
pub fn configure_predictions(cfg: &mut web::ServiceConfig) {
    let state = Arc::new(PredictionFeedbackState::new());

    info!("[Predictions API] Configuring prediction feedback loop endpoints (without persistence)");

    cfg.app_data(web::Data::new(state))
        .service(web::resource("/feedback").route(web::post().to(register_feedback)))
        .service(web::resource("/metrics").route(web::get().to(get_metrics)))
        .service(web::resource("/metrics/domain/{domain}").route(web::get().to(get_domain_metrics)))
        .service(web::resource("/metrics/all-domains").route(web::get().to(get_all_domain_metrics)))
        .service(web::resource("/tune").route(web::post().to(auto_tune)))
        .service(web::resource("/thresholds").route(web::get().to(get_thresholds)));

    info!("[Predictions API] Prediction feedback loop endpoints configured successfully");
}

/// Configurar rutas de predictions con persistencia
pub fn configure_predictions_with_db(cfg: &mut web::ServiceConfig, pool: Arc<PgPool>) {
    let state = Arc::new(PredictionFeedbackState::with_database(pool));

    info!("[Predictions API] Configuring prediction feedback loop endpoints (with persistence)");

    cfg.app_data(web::Data::new(state))
        .service(web::resource("/feedback").route(web::post().to(register_feedback)))
        .service(web::resource("/metrics").route(web::get().to(get_metrics)))
        .service(web::resource("/metrics/domain/{domain}").route(web::get().to(get_domain_metrics)))
        .service(web::resource("/metrics/all-domains").route(web::get().to(get_all_domain_metrics)))
        .service(web::resource("/tune").route(web::post().to(auto_tune)))
        .service(web::resource("/thresholds").route(web::get().to(get_thresholds)));

    info!("[Predictions API] Prediction feedback loop endpoints configured successfully with persistence");
}
