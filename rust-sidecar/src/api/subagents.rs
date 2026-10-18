//! Subagents API REST endpoints
//!
//! Provides endpoints to:
//! - POST /api/v1/subagents/task: Enqueue task for async execution
//! - POST /api/v1/subagents/execute: Synchronously execute task with specialized subagent
//! - GET /api/v1/subagents/metrics: Get orchestrator execution metrics
//! - GET /api/v1/subagents/list: List all registered subagents and their capabilities
//! - GET /api/v1/subagents/health: Subagent subsystem health status
//! - GET /api/v1/subagents/results: Get recent task outcomes (loopback only)

use crate::api::agent::AgentAuth;
use crate::autonomous::subagents::{SubagentOrchestrator, Task};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmitTaskRequest {
    pub description: String,
    #[serde(default)]
    pub parameters: serde_json::Value,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub required_capability: Option<String>,
}

fn default_priority() -> i32 {
    1 // Normal
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteTaskDirectRequest {
    pub description: String,
    #[serde(default)]
    pub parameters: serde_json::Value,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub required_capability: Option<String>,
}

/// POST /api/v1/subagents/task
pub async fn submit_task_handler(
    req: web::Json<SubmitTaskRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> HttpResponse {
    let mut task = Task::new(
        req.description.clone(),
        req.parameters.clone(),
        req.priority,
    );
    task.required_capability = req.required_capability.clone();

    let task_id = task.task_id.clone();
    orchestrator.submit_task(task).await;
    let queue_depth = orchestrator.queue_depth().await;

    HttpResponse::Accepted().json(serde_json::json!({
        "status": "queued",
        "task_id": task_id,
        "queue_depth": queue_depth,
        "message": "Task queued for autonomous subagent processing"
    }))
}

/// POST /api/v1/subagents/execute
pub async fn execute_direct_handler(
    req: web::Json<ExecuteTaskDirectRequest>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> HttpResponse {
    let mut task = Task::new(
        req.description.clone(),
        req.parameters.clone(),
        req.priority,
    );
    task.required_capability = req.required_capability.clone();

    let result = orchestrator.execute_direct(task).await;
    HttpResponse::Ok().json(result)
}

/// GET /api/v1/subagents/metrics
pub async fn get_metrics_handler(
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> HttpResponse {
    let metrics = orchestrator.get_metrics().await;
    HttpResponse::Ok().json(metrics)
}

/// GET /api/v1/subagents/list
pub async fn list_subagents_handler(
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> HttpResponse {
    let subagents = orchestrator.get_registered_subagents_info().await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": subagents.len(),
        "subagents": subagents
    }))
}

/// GET /api/v1/subagents/health
pub async fn health_handler(orchestrator: web::Data<Arc<SubagentOrchestrator>>) -> HttpResponse {
    let count = orchestrator.registered_subagents_count().await;
    let queue = orchestrator.queue_depth().await;
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "subsystem": "subagent_orchestrator",
        "registered_subagents": count,
        "queue_depth": queue
    }))
}

/// GET /api/v1/subagents/results?limit=20
/// Results are restricted to the loopback agent interface and capped by the orchestrator.
pub async fn get_recent_results_handler(
    _auth: AgentAuth,
    query: web::Query<RecentResultsQuery>,
    orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> HttpResponse {
    let results = orchestrator
        .get_recent_results(query.limit.unwrap_or(20))
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": results.len(),
        "results": results,
    }))
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecentResultsQuery {
    pub limit: Option<usize>,
}

/// Configura las rutas del endpoint de subagentes
pub fn configure_subagents_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/task", web::post().to(submit_task_handler))
        .route("/execute", web::post().to(execute_direct_handler))
        .route("/metrics", web::get().to(get_metrics_handler))
        .route("/list", web::get().to(list_subagents_handler))
        .route("/results", web::get().to(get_recent_results_handler))
        .route("/health", web::get().to(health_handler));
}
