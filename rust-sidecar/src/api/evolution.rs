//! Evolution API
//!
//! REST API endpoints for auto-evolution engine:
//! - Scan for evolution opportunities
//! - Execute evolution opportunities
//! - Get evolution statistics
//! - Configure auto-evolution settings

use crate::evolution::{
    AutoEvolutionEngine, EvolutionOpportunity, EvolutionResult, EvolutionStatistics,
};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Request to scan for evolution opportunities
#[derive(Debug, Deserialize)]
pub struct ScanOpportunitiesRequest {
    pub force_refresh: Option<bool>,
}

/// Response with evolution opportunities
#[derive(Debug, Serialize)]
pub struct ScanOpportunitiesResponse {
    pub success: bool,
    pub opportunities: Vec<EvolutionOpportunity>,
    pub total_count: usize,
    pub scan_duration_ms: u64,
}

/// Request to execute evolution
#[derive(Debug, Deserialize)]
pub struct ExecuteEvolutionRequest {
    pub opportunity_id: String,
    pub auto_approve: Option<bool>,
}

/// Response with evolution result
#[derive(Debug, Serialize)]
pub struct ExecuteEvolutionResponse {
    pub success: bool,
    pub result: Option<EvolutionResult>,
    pub message: String,
}

/// Request to configure auto-evolution
#[derive(Debug, Deserialize)]
pub struct ConfigureEvolutionRequest {
    pub auto_evolution_enabled: bool,
    pub confidence_threshold: Option<f64>,
}

/// Response with evolution statistics
#[derive(Debug, Serialize)]
pub struct EvolutionStatisticsResponse {
    pub success: bool,
    pub statistics: EvolutionStatistics,
}

/// Evolution API handler
pub struct EvolutionApiHandler {
    evolution_engine: Arc<RwLock<Option<Arc<AutoEvolutionEngine>>>>,
}

impl EvolutionApiHandler {
    pub fn new(evolution_engine: Arc<RwLock<Option<Arc<AutoEvolutionEngine>>>>) -> Self {
        Self { evolution_engine }
    }

    /// Check if evolution engine is available
    async fn check_engine_available(&self) -> Option<Arc<AutoEvolutionEngine>> {
        let engine_guard = self.evolution_engine.read().await;
        engine_guard.as_ref().cloned()
    }
}

/// Scan for evolution opportunities
pub async fn scan_opportunities(
    handler: web::Data<EvolutionApiHandler>,
    _req: web::Json<ScanOpportunitiesRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let start = std::time::Instant::now();
    let opportunities = engine.scan_opportunities().await.unwrap_or_default();
    let duration = start.elapsed().as_millis() as u64;
    let total_count = opportunities.len();

    Ok(HttpResponse::Ok().json(ScanOpportunitiesResponse {
        success: true,
        opportunities,
        total_count,
        scan_duration_ms: duration,
    }))
}

/// Execute evolution opportunity
pub async fn execute_evolution(
    handler: web::Data<EvolutionApiHandler>,
    req: web::Json<ExecuteEvolutionRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let result = engine.execute_evolution(req.opportunity_id.clone()).await;

    match result {
        Ok(result) => {
            let success = result.success;
            let message = if success {
                "Evolution executed successfully".to_string()
            } else {
                "Evolution execution failed".to_string()
            };
            Ok(HttpResponse::Ok().json(ExecuteEvolutionResponse {
                success,
                result: Some(result),
                message,
            }))
        }
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(ExecuteEvolutionResponse {
                success: false,
                result: None,
                message: format!("Evolution execution error: {}", e),
            }),
        ),
    }
}

/// Get evolution statistics
pub async fn get_statistics(
    handler: web::Data<EvolutionApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let statistics = engine.get_statistics().await;

    Ok(HttpResponse::Ok().json(EvolutionStatisticsResponse {
        success: true,
        statistics,
    }))
}

/// Configure auto-evolution
pub async fn configure_evolution(
    handler: web::Data<EvolutionApiHandler>,
    req: web::Json<ConfigureEvolutionRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    engine.set_auto_evolution(req.auto_evolution_enabled).await;

    if let Some(threshold) = req.confidence_threshold {
        engine.set_confidence_threshold(threshold).await;
    }

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Evolution configuration updated",
        "auto_evolution_enabled": req.auto_evolution_enabled,
        "confidence_threshold": req.confidence_threshold,
    })))
}

/// Get evolution history
pub async fn get_history(
    handler: web::Data<EvolutionApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let history = engine.get_history().await;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "history": history,
        "total_count": history.len(),
    })))
}

/// Clear evolution history
pub async fn clear_history(
    handler: web::Data<EvolutionApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let engine = match handler.check_engine_available().await {
        Some(e) => e,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Evolution engine not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    engine.clear_history().await;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Evolution history cleared",
    })))
}

/// Configure evolution API routes
pub fn evolution_routes() -> actix_web::Scope {
    web::scope("/evolution")
        .route("/scan", web::post().to(scan_opportunities))
        .route("/execute", web::post().to(execute_evolution))
        .route("/statistics", web::get().to(get_statistics))
        .route("/configure", web::post().to(configure_evolution))
        .route("/history", web::get().to(get_history))
        .route("/history/clear", web::post().to(clear_history))
}
