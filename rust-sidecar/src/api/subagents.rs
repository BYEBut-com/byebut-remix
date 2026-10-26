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
mod cancel;
mod logs_ws;
mod state;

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
    _auth: AgentAuth,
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
    _auth: AgentAuth,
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

/// POST /api/v1/subagents/route
pub async fn route_task_handler(
    req: web::Json<crate::autonomous::subagents::DelegationRequest>,
) -> HttpResponse {
    let registry = Arc::new(crate::autonomous::subagents::AgentRegistry::new());
    let router = crate::autonomous::subagents::TaskRouter::new(registry);
    match router.route_task(&req).await {
        Some(res) => HttpResponse::Ok().json(res),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "No se encontró ningún agente adecuado"
        })),
    }
}

/// GET /api/v1/subagents/ecosystem-metrics
pub async fn ecosystem_metrics_handler() -> HttpResponse {
    let registry = Arc::new(crate::autonomous::subagents::AgentRegistry::new());
    let monitor = crate::autonomous::subagents::PerformanceMonitor::new(registry);
    let metrics = monitor.snapshot_metrics().await;
    HttpResponse::Ok().json(metrics)
}

/// GET /api/v1/subagents/roadmaps/progress
pub async fn roadmaps_progress_handler() -> HttpResponse {
    let tracker = crate::autonomous::subagents::RoadmapTracker::new();
    let progress = tracker.get_all_progress().await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": progress.len(),
        "roadmaps": progress,
    }))
}

/// POST /api/v1/subagents/roadmaps/execute-batch
pub async fn roadmaps_execute_batch_handler() -> HttpResponse {
    let registry = Arc::new(crate::autonomous::subagents::AgentRegistry::new());
    let router = Arc::new(crate::autonomous::subagents::TaskRouter::new(registry));
    let tracker = Arc::new(crate::autonomous::subagents::RoadmapTracker::new());
    let executor = crate::autonomous::subagents::RoadmapParallelExecutor::new(router, tracker);

    let tasks = crate::autonomous::subagents::RoadmapDecomposer::decompose_active_roadmaps();
    let executed = executor.execute_ready_batch(tasks).await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "batch_executed",
        "executed_count": executed.len(),
        "results": executed
    }))
}

/// POST /api/v1/subagents/executor/run-all-roadmaps
/// Ejecuta todos los roadmaps en paralelo usando SubagentExecutorEngine con sandbox git
pub async fn executor_run_all_roadmaps_handler() -> HttpResponse {
    use crate::autonomous::subagents::executor_engine::SubagentExecutorEngine;
    let workspace_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or(&std::path::PathBuf::from("."))
        .to_path_buf();
    let engine = SubagentExecutorEngine::new(workspace_root);
    let records = engine.execute_all_roadmaps().await;
    let metrics = engine.get_metrics().await;
    HttpResponse::Ok().json(serde_json::json!({
        "status": "roadmaps_executed",
        "tasks_processed": records.len(),
        "metrics": metrics,
        "records": records
    }))
}

/// GET /api/v1/subagents/executor/metrics
/// Métricas del SubagentExecutorEngine (sin ejecutar)
pub async fn executor_metrics_handler() -> HttpResponse {
    use crate::autonomous::subagents::executor_engine::SubagentExecutorEngine;
    let workspace_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or(&std::path::PathBuf::from("."))
        .to_path_buf();
    let engine = SubagentExecutorEngine::new(workspace_root);
    let metrics = engine.get_metrics().await;
    HttpResponse::Ok().json(metrics)
}

/// Configura las rutas del endpoint de subagentes
pub fn configure_subagents_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/task", web::post().to(submit_task_handler))
        .route("/execute", web::post().to(execute_direct_handler))
        .route("/metrics", web::get().to(get_metrics_handler))
        .route("/list", web::get().to(list_subagents_handler))
        .route("/results", web::get().to(get_recent_results_handler))
        .route("/health", web::get().to(health_handler))
        .route("/route", web::post().to(route_task_handler))
        .route(
            "/ecosystem-metrics",
            web::get().to(ecosystem_metrics_handler),
        )
        .route(
            "/roadmaps/progress",
            web::get().to(roadmaps_progress_handler),
        )
        .route(
            "/roadmaps/execute-batch",
            web::post().to(roadmaps_execute_batch_handler),
        )
        // ========== FASE 2: SubagentExecutorEngine con CodeMutator + GitSandbox ==========
        .route(
            "/executor/run-all-roadmaps",
            web::post().to(executor_run_all_roadmaps_handler),
        )
        .route("/executor/metrics", web::get().to(executor_metrics_handler))
        .route("/logs/ws", web::get().to(logs_ws::logs_ws_handler))
        // ========== FASE 1: Capacidades avanzadas de orquestación ==========
        // 1️⃣ Streaming real-time: ws arriba
        // 2️⃣ Visibilidad estado interno
        .route("/state", web::get().to(state_handler))
        // 3️⃣ Cancelación granular
        .route("/{task_id}/cancel", web::post().to(cancel_task_handler));
}

/// GET /api/v1/subagents/state — Snapshot del estado interno del sistema.
async fn state_handler() -> HttpResponse {
    let snapshot = crate::autonomous::subagents::state_inspector::take_snapshot().await;
    HttpResponse::Ok().json(snapshot)
}

/// POST /api/v1/subagents/{task_id}/cancel — Cancela una tarea en ejecución.
async fn cancel_task_handler(path: web::Path<String>) -> HttpResponse {
    let task_id = path.into_inner();
    let cancelled = crate::autonomous::subagents::cancellation::cancel_task(&task_id);
    HttpResponse::Ok().json(serde_json::json!({
        "task_id": task_id,
        "cancelled": cancelled,
        "message": if cancelled {
            "Cancellation signal sent."
        } else {
            "Task not found or already finished."
        }
    }))
}

#[cfg(test)]
mod tests {
    use super::configure_subagents_routes;
    use crate::autonomous::subagents::{
        Subagent, SubagentOrchestrator, SubagentResult, Task,
    };
    use actix_web::{http::StatusCode, test, web, App};
    use async_trait::async_trait;
    use serde_json::json;
    use std::sync::Arc;

    struct ReadOnlyTestAgent;

    #[async_trait]
    impl Subagent for ReadOnlyTestAgent {
        async fn execute(&self, task: &Task) -> SubagentResult {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({"status": "verified"}),
                0,
            )
        }

        fn name(&self) -> String {
            "ReadOnlyTestAgent".to_string()
        }

        fn capabilities(&self) -> Vec<String> {
            vec!["safe-analysis".to_string()]
        }

        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(Self)
        }
    }

    #[actix_web::test]
    async fn execute_route_runs_only_the_registered_safe_test_agent() {
        let orchestrator = Arc::new(SubagentOrchestrator::new(1));
        orchestrator
            .register_subagent(Box::new(ReadOnlyTestAgent))
            .await;
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(orchestrator))
                .service(
                    web::scope("/api/v1/subagents").configure(configure_subagents_routes),
                ),
        )
        .await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/subagents/execute")
                .peer_addr("127.0.0.1:3001".parse().unwrap())
                .set_json(json!({
                    "description": "Run the read-only route integration test",
                    "parameters": {},
                    "required_capability": "safe-analysis"
                }))
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: serde_json::Value = test::read_body_json(response).await;
        assert_eq!(body["success"], json!(true));
        assert_eq!(body["subagent_name"], json!("ReadOnlyTestAgent"));
        assert_eq!(body["result"]["status"], json!("verified"));
    }

    #[actix_web::test]
    async fn execute_route_rejects_non_loopback_clients() {
        let orchestrator = Arc::new(SubagentOrchestrator::new(1));
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(orchestrator))
                .service(
                    web::scope("/api/v1/subagents").configure(configure_subagents_routes),
                ),
        )
        .await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/subagents/execute")
                .peer_addr("192.0.2.10:3001".parse().unwrap())
                .set_json(json!({
                    "description": "This request must be rejected",
                    "required_capability": "safe-analysis"
                }))
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}
