// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Automation API - Real-time metrics for autonomous development system
//!
//! Endpoints:
//! - GET /api/v1/automation/metrics - Get current automation metrics
//! - GET /api/v1/automation/thresholds - Get current learning thresholds
//! - POST /api/v1/automation/optimize - Trigger threshold optimization
//! - GET /api/v1/automation/healing/history - Get self-healing history
//! - GET /api/v1/automation/lessons - Get lessons learned
//! - GET /api/v1/automation/alerts - Get console alerts
//! - GET /api/v1/automation/statistics - Get comprehensive statistics
//! - GET /api/v1/automation/monetary-value - Get monetary value analysis

use crate::autonomous::continuous_learning::ContinuousLearning;
use crate::autonomous::self_healing_orchestrator::SelfHealingOrchestrator;
use crate::modules::console_alert_system::ConsoleAlertSystem;
use crate::modules::imperial_intelligence_engine::ImperialIntelligenceEngine;
use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

/// Automation metrics response
#[derive(Debug, Serialize)]
struct AutomationMetrics {
    prediction_accuracy: f64,
    healing_success_rate: f64,
    total_predictions: usize,
    total_healings: usize,
    lessons_learned_count: usize,
}

/// Request for threshold optimization
#[derive(Debug, Deserialize)]
struct OptimizeThresholdsRequest {
    _force: Option<bool>, // Reserved for future use
}

/// Handler: Get automation metrics
async fn get_automation_metrics(
    continuous_learning: web::Data<Arc<Mutex<ContinuousLearning>>>,
) -> Result<HttpResponse> {
    let learning = continuous_learning
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let prediction_stats = learning.get_prediction_accuracy();
    let healing_stats = learning.get_healing_success_rate();
    let lessons = learning.get_all_lessons();

    let metrics = AutomationMetrics {
        prediction_accuracy: prediction_stats.accuracy,
        healing_success_rate: healing_stats.success_rate,
        total_predictions: prediction_stats.total_predictions,
        total_healings: healing_stats.total_healings,
        lessons_learned_count: lessons.len(),
    };

    Ok(HttpResponse::Ok().json(metrics))
}

/// Handler: Get current thresholds
async fn get_current_thresholds(
    continuous_learning: web::Data<Arc<Mutex<ContinuousLearning>>>,
) -> Result<HttpResponse> {
    let learning = continuous_learning
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let thresholds = learning.get_current_thresholds();
    Ok(HttpResponse::Ok().json(thresholds))
}

/// Handler: Optimize thresholds
async fn optimize_thresholds(
    continuous_learning: web::Data<Arc<Mutex<ContinuousLearning>>>,
    _req: web::Json<OptimizeThresholdsRequest>,
) -> Result<HttpResponse> {
    let mut learning = continuous_learning
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let result = learning.optimize_thresholds();
    Ok(HttpResponse::Ok().json(result))
}

/// Handler: Get healing history
async fn get_healing_history(
    self_healing: web::Data<Arc<Mutex<SelfHealingOrchestrator>>>,
) -> Result<HttpResponse> {
    let healing = self_healing.lock().unwrap_or_else(|e| e.into_inner());
    let stats = healing.get_statistics();
    Ok(HttpResponse::Ok().json(stats))
}

/// Handler: Get lessons learned
async fn get_lessons_learned(
    continuous_learning: web::Data<Arc<Mutex<ContinuousLearning>>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> Result<HttpResponse> {
    let learning = continuous_learning
        .lock()
        .unwrap_or_else(|e| e.into_inner());

    if let Some(failure_type) = query.get("failure_type") {
        let lessons = learning.get_lessons_by_type(failure_type);
        Ok(HttpResponse::Ok().json(lessons))
    } else {
        let lessons = learning.get_all_lessons();
        Ok(HttpResponse::Ok().json(lessons))
    }
}

/// Handler: Get console alerts
async fn get_console_alerts(
    console_alerts: web::Data<Arc<ConsoleAlertSystem>>,
) -> Result<HttpResponse> {
    let alerts = console_alerts.get_alerts();
    Ok(HttpResponse::Ok().json(alerts))
}

/// Handler: Get comprehensive statistics
async fn get_statistics(
    continuous_learning: web::Data<Arc<Mutex<ContinuousLearning>>>,
    self_healing: web::Data<Arc<Mutex<SelfHealingOrchestrator>>>,
    console_alerts: web::Data<Arc<ConsoleAlertSystem>>,
) -> Result<HttpResponse> {
    let learning = continuous_learning
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let _healing = self_healing.lock().unwrap_or_else(|e| e.into_inner());
    let alerts = console_alerts.get_alerts();

    let prediction_stats = learning.get_prediction_accuracy();
    let healing_stats = learning.get_healing_success_rate();
    let lessons = learning.get_all_lessons();
    let thresholds = learning.get_current_thresholds();

    let statistics = serde_json::json!({
        "prediction": prediction_stats,
        "healing": healing_stats,
        "lessons": lessons,
        "thresholds": thresholds,
        "alerts": alerts,
        "timestamp": chrono::Utc::now().to_rfc3339()
    });

    Ok(HttpResponse::Ok().json(statistics))
}

/// Handler: Get monetary value analysis
async fn get_monetary_value(
    _intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
) -> Result<HttpResponse> {
    let engine = ImperialIntelligenceEngine::new();
    match engine.analyze_monetary_value() {
        Ok(analysis) => Ok(HttpResponse::Ok().json(analysis)),
        Err(e) => Ok(HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        }))),
    }
}

/// Configure automation routes
pub fn configure_automation_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/metrics", web::get().to(get_automation_metrics))
        .route("/thresholds", web::get().to(get_current_thresholds))
        .route("/optimize", web::post().to(optimize_thresholds))
        .route("/healing/history", web::get().to(get_healing_history))
        .route("/lessons", web::get().to(get_lessons_learned))
        .route("/alerts", web::get().to(get_console_alerts))
        .route("/statistics", web::get().to(get_statistics))
        .route("/monetary-value", web::get().to(get_monetary_value));
}
