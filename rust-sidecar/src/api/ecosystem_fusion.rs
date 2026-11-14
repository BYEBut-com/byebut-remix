//! Ecosystem Fusion API - Endpoints optimizados para el motor de fusión
//!
//! This module provides REST API endpoints for the Ecosystem Fusion Engine,
//! which unifies Digital Wellbeing, Energy Savings, Carbon Marketplace, and $BYE Token.
//!
//! Endpoints:
//! - POST /api/v1/ecosystem/fusion/action - Procesar acción sostenible (principal)
//! - POST /api/v1/ecosystem/fusion/batch - Procesar batch de acciones
//! - GET /api/v1/ecosystem/fusion/result/:id - Obtener resultado de fusión
//! - GET /api/v1/ecosystem/fusion/impact/:user_id - Obtener impacto total usuario (con DB real)
//! - POST /api/v1/ecosystem/fusion/price - Actualizar precio $BYE (admin)
//! - GET /api/v1/ecosystem/fusion/price - Obtener precio actual $BYE
//! - GET /api/v1/ecosystem/fusion/metrics - Métricas de accuracy del predictor
//! - POST /api/v1/ecosystem/fusion/tune - Auto-tune thresholds (usar predictor)

use crate::modules::co2_tracker::DeviceType;
use crate::modules::ecosystem_fusion_engine::{
    EcosystemFusionEngine, FusionResult, SustainableAction, UserEcosystemImpact,
};
use crate::modules::unified_prediction_engine::{
    LearnedThresholds, PredictionFeedbackLoop, PredictionLearningEngine, PredictionTuner,
};
use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tracing::{debug, error, info, warn};
use uuid::Uuid;

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

/// Request para procesar una acción sostenible
#[derive(Debug, Deserialize)]
pub struct ProcessActionRequest {
    pub action_type: String, // "screen_time_reduction", "energy_efficiency", "carbon_offset", "wellness_achievement"
    pub user_id: String,

    // Screen time reduction specific
    pub device_type: Option<String>, // "Smartphone", "Tablet", "Laptop", "Desktop", "SmartTv", "Server"
    pub minutes_reduced: Option<f64>,

    // Energy efficiency specific
    pub kwh_saved: Option<f64>,

    // Carbon offset specific
    pub co2_offset_kg: Option<f64>,

    // Wellness achievement specific
    pub achievement_type: Option<String>,

    pub timestamp: Option<DateTime<Utc>>,
}

/// Request para procesar batch de acciones
#[derive(Debug, Deserialize)]
pub struct ProcessBatchRequest {
    pub actions: Vec<ProcessActionRequest>,
}

/// Request para actualizar precio $BYE (admin)
#[derive(Debug, Deserialize)]
pub struct UpdatePriceRequest {
    pub new_price_usd: f64,
    pub admin_key: String, // Simple admin authentication
}

/// Response para obtener resultado de fusión
#[derive(Debug, Serialize)]
pub struct FusionResultResponse {
    pub success: bool,
    pub result: Option<FusionResult>,
    pub message: String,
}

/// Response para impacto de usuario
#[derive(Debug, Serialize)]
pub struct UserImpactResponse {
    pub success: bool,
    pub impact: Option<UserEcosystemImpact>,
    pub message: String,
}

/// Response para precio $BYE
#[derive(Debug, Serialize)]
pub struct PriceResponse {
    pub success: bool,
    pub price_usd: f64,
    pub updated_at: DateTime<Utc>,
}

/// Response para métricas del predictor
#[derive(Debug, Serialize)]
pub struct FusionMetricsResponse {
    pub success: bool,
    pub total_actions_processed: u64,
    pub total_co2_saved_kg: f64,
    pub total_bye_tokens_earned: u64,
    pub average_accuracy_pct: f64,
    pub prediction_domain_metrics: HashMap<String, f64>,
}

/// Response para auto-tune
#[derive(Debug, Serialize)]
pub struct AutoTuneResponse {
    pub success: bool,
    pub message: String,
    pub thresholds_updated: bool,
    pub thresholds: Option<LearnedThresholds>,
}

// ============================================================================
// SHARED STATE
// ============================================================================

/// Estado compartido del Ecosystem Fusion Engine
pub struct EcosystemFusionState {
    fusion_engine: Arc<Mutex<EcosystemFusionEngine>>,
    results_cache: Arc<Mutex<HashMap<Uuid, FusionResult>>>,
    prediction_engine: Arc<PredictionLearningEngine>,
    prediction_tuner: Arc<PredictionTuner>,
    pool: Option<Arc<PgPool>>,
    admin_key: String,
}

impl EcosystemFusionState {
    pub fn new(
        fusion_engine: EcosystemFusionEngine,
        prediction_engine: Arc<PredictionLearningEngine>,
        admin_key: String,
    ) -> Self {
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(prediction_engine.clone()));
        Self {
            fusion_engine: Arc::new(Mutex::new(fusion_engine)),
            results_cache: Arc::new(Mutex::new(HashMap::new())),
            prediction_engine,
            prediction_tuner: Arc::new(PredictionTuner::new()),
            pool: None,
            admin_key,
        }
    }

    pub fn with_database(
        fusion_engine: EcosystemFusionEngine,
        prediction_engine: Arc<PredictionLearningEngine>,
        pool: Arc<PgPool>,
        admin_key: String,
    ) -> Self {
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(prediction_engine.clone()));
        Self {
            fusion_engine: Arc::new(Mutex::new(fusion_engine)),
            results_cache: Arc::new(Mutex::new(HashMap::new())),
            prediction_engine,
            prediction_tuner: Arc::new(PredictionTuner::new()),
            pool: Some(pool),
            admin_key,
        }
    }
}

// ============================================================================
// VALIDATION HELPERS
// ============================================================================

fn validate_action_request(req: &ProcessActionRequest) -> Vec<String> {
    let mut errors = Vec::new();

    match req.action_type.as_str() {
        "screen_time_reduction" => {
            if req.device_type.is_none() {
                errors.push("device_type is required for screen_time_reduction".to_string());
            }
            if req.minutes_reduced.is_none() || req.minutes_reduced.unwrap() <= 0.0 {
                errors
                    .push("minutes_reduced must be positive for screen_time_reduction".to_string());
            }
        }
        "energy_efficiency" => {
            if req.kwh_saved.is_none() || req.kwh_saved.unwrap() <= 0.0 {
                errors.push("kwh_saved must be positive for energy_efficiency".to_string());
            }
        }
        "carbon_offset" => {
            if req.co2_offset_kg.is_none() || req.co2_offset_kg.unwrap() <= 0.0 {
                errors.push("co2_offset_kg must be positive for carbon_offset".to_string());
            }
        }
        "wellness_achievement" => {
            if req.achievement_type.is_none() || req.achievement_type.as_ref().unwrap().is_empty() {
                errors.push("achievement_type is required for wellness_achievement".to_string());
            }
        }
        _ => {
            errors.push(format!("Invalid action_type: {}", req.action_type));
        }
    }

    if Uuid::parse_str(&req.user_id).is_err() {
        errors.push("Invalid user_id format".to_string());
    }

    errors
}

fn detect_action_anomaly(req: &ProcessActionRequest) -> Option<String> {
    match req.action_type.as_str() {
        "screen_time_reduction" => {
            if let Some(minutes) = req.minutes_reduced {
                if minutes > 1440.0 {
                    // More than 24 hours
                    return Some(
                        "Screen time reduction exceeds 24 hours - possible anomaly".to_string(),
                    );
                }
            }
        }
        "energy_efficiency" => {
            if let Some(kwh) = req.kwh_saved {
                if kwh > 1000.0 {
                    return Some("Energy savings exceed 1000 kWh - possible anomaly".to_string());
                }
            }
        }
        "carbon_offset" => {
            if let Some(co2) = req.co2_offset_kg {
                if co2 > 10000.0 {
                    return Some("Carbon offset exceeds 10,000 kg - possible anomaly".to_string());
                }
            }
        }
        _ => {}
    }
    None
}

// ============================================================================
// ENDPOINT HANDLERS
// ============================================================================

/// POST /api/v1/ecosystem/fusion/action - Procesar acción sostenible (principal)
async fn process_action(
    req: web::Json<ProcessActionRequest>,
    state: web::Data<Arc<EcosystemFusionState>>,
) -> impl Responder {
    // Validación de parámetros
    let validation_errors = validate_action_request(&req);
    if !validation_errors.is_empty() {
        warn!(
            "[Ecosystem Fusion] Invalid action request: {:?}",
            validation_errors
        );
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "errors": validation_errors,
        }));
    }

    // Detección de anomalías
    if let Some(anomaly) = detect_action_anomaly(&req) {
        info!("[Ecosystem Fusion] Anomaly detected: {}", anomaly);
        // Continue processing but log the anomaly
    }

    let user_id = match Uuid::parse_str(&req.user_id) {
        Ok(id) => id,
        Err(e) => {
            error!("[Ecosystem Fusion] Invalid user_id: {}", e);
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "message": "Invalid user_id format",
            }));
        }
    };

    let timestamp = req.timestamp.unwrap_or_else(Utc::now);

    // Convertir request a SustainableAction
    let action = match req.action_type.as_str() {
        "screen_time_reduction" => {
            let device_type = match req.device_type.as_deref() {
                Some("Smartphone") => DeviceType::Smartphone,
                Some("Tablet") => DeviceType::Tablet,
                Some("Laptop") => DeviceType::Laptop,
                Some("Desktop") => DeviceType::Desktop,
                Some("SmartTv") => DeviceType::SmartTv,
                Some("Server") => DeviceType::Server,
                _ => {
                    return HttpResponse::BadRequest().json(serde_json::json!({
                        "success": false,
                        "message": "Invalid device_type",
                    }));
                }
            };
            SustainableAction::ScreenTimeReduction {
                user_id,
                device_type,
                minutes_reduced: req.minutes_reduced.unwrap_or(0.0),
                timestamp,
            }
        }
        "energy_efficiency" => SustainableAction::EnergyEfficiency {
            user_id,
            kwh_saved: req.kwh_saved.unwrap_or(0.0),
            timestamp,
        },
        "carbon_offset" => SustainableAction::CarbonOffset {
            user_id,
            co2_offset_kg: req.co2_offset_kg.unwrap_or(0.0),
            timestamp,
        },
        "wellness_achievement" => SustainableAction::WellnessAchievement {
            user_id,
            achievement_type: req.achievement_type.clone().unwrap_or_default(),
            timestamp,
        },
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "message": "Invalid action_type",
            }));
        }
    };

    // Procesar acción con el engine
    let fusion_engine = state
        .fusion_engine
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    match fusion_engine.process_action(action).await {
        Ok(result) => {
            // Cachear resultado
            let action_id = result.action_id;
            {
                let mut cache = state
                    .results_cache
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                cache.insert(action_id, result.clone());
            }

            // Registrar feedback al predictor (simulado para Fase 3)
            // TODO: Integrar con PredictionLearningEngine real
            debug!(
                "[Ecosystem Fusion] Action processed successfully: {}",
                action_id
            );

            HttpResponse::Ok().json(FusionResultResponse {
                success: true,
                result: Some(result),
                message: "Action processed successfully".to_string(),
            })
        }
        Err(e) => {
            error!("[Ecosystem Fusion] Failed to process action: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "success": false,
                "message": format!("Failed to process action: {}", e),
            }))
        }
    }
}

/// POST /api/v1/ecosystem/fusion/batch - Procesar batch de acciones
async fn process_batch(
    req: web::Json<ProcessBatchRequest>,
    state: web::Data<Arc<EcosystemFusionState>>,
) -> impl Responder {
    if req.actions.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "message": "Batch cannot be empty",
        }));
    }

    if req.actions.len() > 100 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "message": "Batch size exceeds maximum of 100 actions",
        }));
    }

    let mut results = Vec::new();
    let mut success_count = 0;
    let mut failure_count = 0;

    for action_req in &req.actions {
        // Convertir ProcessActionRequest a SustainableAction
        let user_id = match Uuid::parse_str(&action_req.user_id) {
            Ok(id) => id,
            Err(_) => {
                failure_count += 1;
                results.push(serde_json::json!({
                    "success": false,
                    "message": "Invalid user_id",
                }));
                continue;
            }
        };

        let timestamp = action_req.timestamp.unwrap_or_else(Utc::now);

        let action = match action_req.action_type.as_str() {
            "screen_time_reduction" => {
                let device_type = match action_req.device_type.as_deref() {
                    Some("Smartphone") => DeviceType::Smartphone,
                    Some("Tablet") => DeviceType::Tablet,
                    Some("Laptop") => DeviceType::Laptop,
                    Some("Desktop") => DeviceType::Desktop,
                    Some("SmartTv") => DeviceType::SmartTv,
                    Some("Server") => DeviceType::Server,
                    _ => {
                        failure_count += 1;
                        results.push(serde_json::json!({
                            "success": false,
                            "message": "Invalid device_type",
                        }));
                        continue;
                    }
                };
                SustainableAction::ScreenTimeReduction {
                    user_id,
                    device_type,
                    minutes_reduced: action_req.minutes_reduced.unwrap_or(0.0),
                    timestamp,
                }
            }
            "energy_efficiency" => SustainableAction::EnergyEfficiency {
                user_id,
                kwh_saved: action_req.kwh_saved.unwrap_or(0.0),
                timestamp,
            },
            "carbon_offset" => SustainableAction::CarbonOffset {
                user_id,
                co2_offset_kg: action_req.co2_offset_kg.unwrap_or(0.0),
                timestamp,
            },
            "wellness_achievement" => SustainableAction::WellnessAchievement {
                user_id,
                achievement_type: action_req.achievement_type.clone().unwrap_or_default(),
                timestamp,
            },
            _ => {
                failure_count += 1;
                results.push(serde_json::json!({
                    "success": false,
                    "message": "Invalid action_type",
                }));
                continue;
            }
        };

        let fusion_engine = state
            .fusion_engine
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        match fusion_engine.process_action(action).await {
            Ok(result) => {
                let action_id = result.action_id;
                {
                    let mut cache = state
                        .results_cache
                        .lock()
                        .unwrap_or_else(|e| e.into_inner());
                    cache.insert(action_id, result.clone());
                }
                success_count += 1;
                results.push(serde_json::json!({
                    "success": true,
                    "action_id": result.action_id,
                    "bye_tokens_earned": result.bye_tokens_earned,
                }));
            }
            Err(e) => {
                failure_count += 1;
                results.push(serde_json::json!({
                    "success": false,
                    "message": format!("{}", e),
                }));
            }
        }
    }

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "total_actions": req.actions.len(),
        "success_count": success_count,
        "failure_count": failure_count,
        "results": results,
    }))
}

/// GET /api/v1/ecosystem/fusion/result/:id - Obtener resultado de fusión
async fn get_result(
    path: web::Path<String>,
    state: web::Data<Arc<EcosystemFusionState>>,
) -> impl Responder {
    let action_id = match Uuid::parse_str(&path.into_inner()) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "message": "Invalid action_id format",
            }));
        }
    };

    // Buscar en caché primero
    {
        let cache = state
            .results_cache
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if let Some(result) = cache.get(&action_id) {
            return HttpResponse::Ok().json(FusionResultResponse {
                success: true,
                result: Some(result.clone()),
                message: "Result found in cache".to_string(),
            });
        }
    }

    // Si no está en caché, buscar en DB (si está disponible)
    if let Some(pool) = &state.pool {
        // TODO: Implementar consulta a DB real
        // Por ahora retornar 404
        return HttpResponse::NotFound().json(serde_json::json!({
            "success": false,
            "message": "Result not found",
        }));
    }

    HttpResponse::NotFound().json(serde_json::json!({
        "success": false,
        "message": "Result not found",
    }))
}

/// GET /api/v1/ecosystem/fusion/impact/:user_id - Obtener impacto total usuario (con DB real)
async fn get_user_impact(
    path: web::Path<String>,
    state: web::Data<Arc<EcosystemFusionState>>,
) -> impl Responder {
    let user_id = match Uuid::parse_str(&path.into_inner()) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false,
                "message": "Invalid user_id format",
            }));
        }
    };

    let fusion_engine = state
        .fusion_engine
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    match fusion_engine.get_user_impact(user_id).await {
        Ok(impact) => HttpResponse::Ok().json(UserImpactResponse {
            success: true,
            impact: Some(impact),
            message: "User impact retrieved successfully".to_string(),
        }),
        Err(e) => {
            error!("[Ecosystem Fusion] Failed to get user impact: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "success": false,
                "message": format!("Failed to get user impact: {}", e),
            }))
        }
    }
}

/// POST /api/v1/ecosystem/fusion/price - Actualizar precio $BYE (admin)
async fn update_price(
    req: web::Json<UpdatePriceRequest>,
    state: web::Data<Arc<EcosystemFusionState>>,
) -> impl Responder {
    // Validar admin key
    if req.admin_key != state.admin_key {
        warn!("[Ecosystem Fusion] Invalid admin key attempt");
        return HttpResponse::Unauthorized().json(serde_json::json!({
            "success": false,
            "message": "Invalid admin key",
        }));
    }

    // Validar precio
    if req.new_price_usd <= 0.0 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "message": "Price must be positive",
        }));
    }

    if req.new_price_usd > 1000.0 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "success": false,
            "message": "Price exceeds maximum allowed value",
        }));
    }

    // Actualizar precio en el engine
    {
        let mut fusion_engine = state
            .fusion_engine
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        fusion_engine.update_price(req.new_price_usd);
    }

    info!(
        "[Ecosystem Fusion] $BYE price updated to ${:.6} USD",
        req.new_price_usd
    );

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "price_usd": req.new_price_usd,
        "updated_at": Utc::now(),
    }))
}

/// GET /api/v1/ecosystem/fusion/price - Obtener precio actual $BYE
async fn get_price(state: web::Data<Arc<EcosystemFusionState>>) -> impl Responder {
    let fusion_engine = state
        .fusion_engine
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    // Nota: Necesitamos exponer el precio actual del engine
    // Por ahora retornamos un valor placeholder
    // TODO: Agregar método get_price() a EcosystemFusionEngine

    HttpResponse::Ok().json(PriceResponse {
        success: true,
        price_usd: 0.000001, // Placeholder - debe obtenerse del engine
        updated_at: Utc::now(),
    })
}

/// GET /api/v1/ecosystem/fusion/metrics - Métricas de accuracy del predictor
async fn get_metrics(state: web::Data<Arc<EcosystemFusionState>>) -> impl Responder {
    let cache = state
        .results_cache
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let total_actions = cache.len() as u64;

    let total_co2_saved: f64 = cache.values().map(|r| r.co2_saved_kg).sum();
    let total_tokens_earned: u64 = cache.values().map(|r| r.bye_tokens_earned).sum();

    let domain_metrics = state.prediction_engine.get_all_domain_metrics();
    let average_accuracy = if domain_metrics.is_empty() {
        0.0
    } else {
        domain_metrics
            .values()
            .map(|metrics| metrics.prediction_accuracy_pct)
            .sum::<f64>()
            / domain_metrics.len() as f64
    };
    let prediction_domain_metrics = domain_metrics
        .into_iter()
        .map(|(domain, metrics)| (format!("{domain:?}"), metrics.prediction_accuracy_pct))
        .collect();

    HttpResponse::Ok().json(FusionMetricsResponse {
        success: true,
        total_actions_processed: total_actions,
        total_co2_saved_kg: total_co2_saved,
        total_bye_tokens_earned: total_tokens_earned,
        average_accuracy_pct: average_accuracy,
        prediction_domain_metrics,
    })
}

/// POST /api/v1/ecosystem/fusion/tune - Auto-tune thresholds from recorded feedback
async fn auto_tune(state: web::Data<Arc<EcosystemFusionState>>) -> impl Responder {
    // Auto-tuning requires enough recorded prediction outcomes to be meaningful.
    let history = state.prediction_engine.get_execution_history();
    if history.len() < 10 {
        warn!(
            "[Ecosystem Fusion] Auto-tune unavailable: {}/10 prediction outcomes recorded",
            history.len()
        );
        return HttpResponse::Conflict().json(AutoTuneResponse {
            success: false,
            message: "Auto-tune requires at least 10 recorded prediction outcomes.".to_string(),
            thresholds_updated: false,
            thresholds: None,
        });
    }

    // Derive thresholds from the recorded feedback instead of static defaults.
    let metrics = state.prediction_engine.get_metrics();
    let success_rate =
        history.iter().filter(|r| r.was_successful).count() as f64 / history.len() as f64;
    let impact_accuracy = (metrics.impact_estimate_accuracy_pct / 100.0).clamp(0.0, 1.0);

    let thresholds = LearnedThresholds {
        confidence_adjustment_factor: success_rate,
        impact_weight_adjustment: impact_accuracy,
        risk_weight_adjustment: state.prediction_tuner.risk_tolerance / 100.0,
        effort_weight_adjustment: 1.0,
        last_updated: Utc::now(),
    };

    info!(
        "[Ecosystem Fusion] Prediction thresholds tuned from {} recorded outcomes",
        history.len()
    );
    HttpResponse::Ok().json(AutoTuneResponse {
        success: true,
        message: "Thresholds tuned from recorded feedback in process memory; changes are not persisted or automatically applied to other engines.".to_string(),
        thresholds_updated: true,
        thresholds: Some(thresholds),
    })
}

// ============================================================================
// ROUTE CONFIGURATION
// ============================================================================

pub fn ecosystem_fusion_routes() -> actix_web::Scope {
    web::scope("/api/v1/ecosystem/fusion")
        .route("/action", web::post().to(process_action))
        .route("/batch", web::post().to(process_batch))
        .route("/result/{id}", web::get().to(get_result))
        .route("/impact/{user_id}", web::get().to(get_user_impact))
        .route("/price", web::post().to(update_price))
        .route("/price", web::get().to(get_price))
        .route("/metrics", web::get().to(get_metrics))
        .route("/tune", web::post().to(auto_tune))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::co2_tracker::Co2Tracker;
    use crate::modules::esg_reporting_engine::EsgReportingEngine;
    use crate::modules::interactive_training_bot::self_questioning_engine::DomainType;
    use crate::modules::unified_prediction_engine::PredictionExecutionRecord;
    use actix_web::{http::StatusCode, test, App};
    use sqlx::postgres::PgPoolOptions;

    fn build_test_state(
        prediction_engine: Arc<PredictionLearningEngine>,
    ) -> Arc<EcosystemFusionState> {
        let pool = Arc::new(
            PgPoolOptions::new()
                .connect_lazy("postgres://localhost/byebut_test")
                .expect("valid lazy database URL"),
        );
        let fusion_engine = EcosystemFusionEngine::new_with_supabase(
            Arc::new(Co2Tracker::new()),
            Arc::new(EsgReportingEngine::new()),
            prediction_engine.clone(),
            pool.clone(),
            1.0,
        );

        Arc::new(EcosystemFusionState::with_database(
            fusion_engine,
            prediction_engine,
            pool,
            "test-admin-key".to_string(),
        ))
    }

    fn record_prediction(prediction_engine: &PredictionLearningEngine) {
        prediction_engine.record_execution(PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 10.0,
            actual_impact: 10.0,
            predicted_cost: 10.0,
            actual_cost: 10.0,
            predicted_time_hours: 1.0,
            actual_time_hours: 1.0,
            confidence_pct: 90.0,
            was_successful: true,
            executed_at: Utc::now(),
        });
    }

    #[actix_web::test]
    async fn metrics_route_uses_recorded_prediction_accuracy() {
        let prediction_engine = Arc::new(PredictionLearningEngine::new());
        record_prediction(&prediction_engine);
        let state = build_test_state(prediction_engine);
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(state))
                .service(ecosystem_fusion_routes()),
        )
        .await;

        let request = test::TestRequest::get()
            .uri("/api/v1/ecosystem/fusion/metrics")
            .to_request();
        let response = test::call_service(&app, request).await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: serde_json::Value = test::read_body_json(response).await;
        assert_eq!(
            body["average_accuracy_pct"],
            body["prediction_domain_metrics"]["Technology"]
        );
        assert!(body["average_accuracy_pct"]
            .as_f64()
            .is_some_and(|accuracy| accuracy > 0.0));
    }

    #[actix_web::test]
    async fn auto_tune_requires_sufficient_prediction_feedback() {
        let state = build_test_state(Arc::new(PredictionLearningEngine::new()));
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(state))
                .service(ecosystem_fusion_routes()),
        )
        .await;

        let request = test::TestRequest::post()
            .uri("/api/v1/ecosystem/fusion/tune")
            .to_request();
        let response = test::call_service(&app, request).await;

        assert_eq!(response.status(), StatusCode::CONFLICT);
        let body: serde_json::Value = test::read_body_json(response).await;
        assert_eq!(body["success"], false);
        assert_eq!(body["thresholds_updated"], false);
        assert!(body["thresholds"].is_null());
    }

    #[actix_web::test]
    async fn auto_tune_returns_thresholds_from_prediction_feedback() {
        let prediction_engine = Arc::new(PredictionLearningEngine::new());
        for _ in 0..10 {
            record_prediction(&prediction_engine);
        }
        let state = build_test_state(prediction_engine);
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(state))
                .service(ecosystem_fusion_routes()),
        )
        .await;

        let request = test::TestRequest::post()
            .uri("/api/v1/ecosystem/fusion/tune")
            .to_request();
        let response = test::call_service(&app, request).await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: serde_json::Value = test::read_body_json(response).await;
        assert_eq!(body["success"], true);
        assert_eq!(body["thresholds_updated"], true);
        assert_eq!(body["thresholds"]["confidence_adjustment_factor"], 1.0);
    }
}
