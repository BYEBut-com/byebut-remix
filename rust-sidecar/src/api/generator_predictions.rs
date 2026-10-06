//! Generator Predictions API - Exposes 7 prediction engines for app generation
//!
//! Endpoints:
//! - POST /api/v1/predictions/code_analysis/analyze - CodeAnalysisAgent
//! - POST /api/v1/predictions/predictions/analyze - PredictionsAgent
//! - POST /api/v1/predictions/insights/analyze - InsightsAgent
//! - POST /api/v1/predictions/workflow/analyze - WorkflowAgent
//! - POST /api/v1/predictions/creativity/analyze - CreativityAgent
//! - POST /api/v1/predictions/technology/analyze - TechnologyAgent
//! - POST /api/v1/predictions/market/analyze - MarketAgent

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use crate::autonomous::subagents::{SubagentOrchestrator, Task};

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct PredictionRequest {
    pub app_id: String,
    pub blueprint: serde_json::Value,
    pub generated_files: HashMap<String, String>,
}

#[derive(Debug, Serialize)]
pub struct PredictionResult {
    pub engine: String,
    pub confidence: f64,
    pub insights: Vec<String>,
    pub suggestions: Vec<String>,
    pub warnings: Vec<String>,
    pub metrics: HashMap<String, f64>,
}

// ============================================================================
// HANDLERS FOR EACH ENGINE
// ============================================================================

/// POST /api/v1/predictions/code_analysis/analyze
/// CodeAnalysisAgent: Analyzes code quality, complexity, and patterns
pub async fn code_analysis_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Code analysis request for app: {}", req.app_id);

    let mut task = Task::new(
        "Analyze code quality and patterns".to_string(),
        serde_json::json!({
            "target_path": ".",
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        4, // High priority
    );
    task.required_capability = Some("static_analysis".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "code_analysis");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/predictions/analyze
/// PredictionsAgent: Predicts performance and bottlenecks
pub async fn predictions_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Predictions request for app: {}", req.app_id);

    let mut task = Task::new(
        "Predict performance and bottlenecks".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        4,
    );
    task.required_capability = Some("performance_prediction".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "predictions");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/insights/analyze
/// InsightsAgent: Provides architectural insights
pub async fn insights_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Insights request for app: {}", req.app_id);

    let mut task = Task::new(
        "Provide architectural insights".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        3,
    );
    task.required_capability = Some("architecture_insights".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "insights");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/workflow/analyze
/// WorkflowAgent: Optimizes development workflow
pub async fn workflow_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Workflow request for app: {}", req.app_id);

    let mut task = Task::new(
        "Optimize development workflow".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        3,
    );
    task.required_capability = Some("workflow_analysis".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "workflow");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/creativity/analyze
/// CreativityAgent: Suggests creative improvements
pub async fn creativity_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Creativity request for app: {}", req.app_id);

    let mut task = Task::new(
        "Suggest creative improvements".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        2,
    );
    task.required_capability = Some("creative_refactor".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "creativity");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/technology/analyze
/// TechnologyAgent: Recommends technology choices
pub async fn technology_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Technology request for app: {}", req.app_id);

    let mut task = Task::new(
        "Recommend technology choices".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        3,
    );
    task.required_capability = Some("stack_recommendation".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "technology");
    HttpResponse::Ok().json(prediction_result)
}

/// POST /api/v1/predictions/market/analyze
/// MarketAgent: Analyzes market fit and trends
pub async fn market_handler(
    req: web::Json<PredictionRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    tracing::info!("[Predictions] Market request for app: {}", req.app_id);

    let mut task = Task::new(
        "Analyze market fit and trends".to_string(),
        serde_json::json!({
            "files": req.generated_files,
            "blueprint": req.blueprint,
        }),
        2,
    );
    task.required_capability = Some("market_analysis".to_string());

    let result = orchestrator.execute_direct(task).await;
    let prediction_result = parse_prediction_result(result, "market");
    HttpResponse::Ok().json(prediction_result)
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/// Parse subagent result into standardized PredictionResult
fn parse_prediction_result(result: crate::autonomous::subagents::SubagentResult, engine_name: &str) -> PredictionResult {
    let insights = extract_string_array(&result.result, "insights");
    let suggestions = extract_string_array(&result.result, "suggestions");
    let warnings = extract_string_array(&result.result, "warnings");
    let metrics = extract_metrics(&result.result);
    let confidence = extract_f64(&result.result, "confidence").unwrap_or(0.5);

    PredictionResult {
        engine: engine_name.to_string(),
        confidence,
        insights,
        suggestions,
        warnings,
        metrics,
    }
}

/// Extract string array from JSON value
fn extract_string_array(value: &serde_json::Value, key: &str) -> Vec<String> {
    value
        .get(key)
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str())
                .map(|s| s.to_string())
                .collect()
        })
        .unwrap_or_default()
}

/// Extract metrics from JSON value
fn extract_metrics(value: &serde_json::Value) -> HashMap<String, f64> {
    value
        .get("metrics")
        .and_then(|v| v.as_object())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_f64().map(|f| (k.clone(), f)))
                .collect()
        })
        .unwrap_or_default()
}

/// Extract f64 from JSON value
fn extract_f64(value: &serde_json::Value, key: &str) -> Option<f64> {
    value.get(key).and_then(|v| v.as_f64())
}

// ============================================================================
// ROUTE CONFIGURATION
// ============================================================================

pub fn configure_predictions_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/code_analysis/analyze", web::post().to(code_analysis_handler))
        .route("/predictions/analyze", web::post().to(predictions_handler))
        .route("/insights/analyze", web::post().to(insights_handler))
        .route("/workflow/analyze", web::post().to(workflow_handler))
        .route("/creativity/analyze", web::post().to(creativity_handler))
        .route("/technology/analyze", web::post().to(technology_handler))
        .route("/market/analyze", web::post().to(market_handler));
}
