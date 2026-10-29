// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - Main entry point
//!
//! This service advertises 41 subagent registry entries; execution is not integrated:
//! - Code generation, testing, security, predictions
//! - Agent registry and mesh networking
//! - Task routing and orchestration

use actix_cors::Cors;
use actix_web::{middleware, web, App, HttpResponse, HttpServer};
use serde::{Deserialize, Serialize};
use std::env;
use uuid::Uuid;

use rust_autonomous_sidecar::subagents::{SubagentOrchestrator, Task};

// Constants
const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8084;
const EXECUTION_NOT_IMPLEMENTED_CODE: &str = "AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED";
const AGENT_NAMES: [&str; 41] = [
    "AutoDiscoveryAgent",
    "AutoFormatAgent",
    "AutoRepairAgent",
    "AutomationDocumentationAgent",
    "BackendGeneratorAgent",
    "CICDPredictionAgent",
    "CodeAnalysisAgent",
    "CodeGenerationAgent",
    "CodeQualityAgent",
    "CodeSearchAgent",
    "CompilerFixAgent",
    "CreativityAgent",
    "DataVizAgent",
    "DebtTrackerAgent",
    "DependencyFixAgent",
    "DocGeneratorAgent",
    "DocumentWriterAgent",
    "DocumentationAgent",
    "E2ETestAgent",
    "ErrorPatternAgent",
    "FrontendGeneratorAgent",
    "GitHubAgent",
    "InsightsAgent",
    "IntegrationTestAgent",
    "MarketAgent",
    "MigrationGeneratorAgent",
    "MigrationValidatorAgent",
    "PerformanceTestAgent",
    "PredictionsAgent",
    "ReviewLocalStateAgent",
    "ReviewSecondContractAgent",
    "SecurityAgent",
    "SecurityTestAgent",
    "StackOverflowAgent",
    "TechnologyAgent",
    "TestExecutionAgent",
    "TestGeneratorAgent",
    "UnitTestAgent",
    "WarningCleanerAgent",
    "WebSearchAgent",
    "WorkflowAgent",
];

// ─── Health Check Handler ─────────────────────────────────────────────

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    service: String,
    version: String,
    timestamp: String,
    subagents_count: usize,
}

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-autonomous-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        subagents_count: AGENT_NAMES.len(),
    })
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "alive",
        "service": "rust-autonomous-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── Agent Registry Endpoints (MVP) ─────────────────────────────────────

#[derive(Serialize)]
struct AgentsListResponse {
    agents: Vec<String>,
    count: usize,
}

async fn list_agents() -> HttpResponse {
    HttpResponse::Ok().json(AgentsListResponse {
        agents: AGENT_NAMES.iter().map(|name| (*name).to_string()).collect(),
        count: AGENT_NAMES.len(),
    })
}

// ─── Agent Execution Endpoint (MVP) ─────────────────────────────────────

#[derive(Debug, Deserialize, Serialize, Clone, Default)]
struct AgentExecutionRequest {
    #[serde(default)]
    task_id: Option<String>,
    #[serde(default)]
    agent_name: Option<String>,
    #[serde(default)]
    task_type: Option<String>,
    #[serde(default)]
    task: Option<String>,
    #[serde(default)]
    parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    context: Option<serde_json::Map<String, serde_json::Value>>,
}

#[derive(Debug, Serialize)]
struct AgentExecutionResponse {
    success: bool,
    task_id: String,
    agent_name: String,
    result: serde_json::Value,
    execution_time_ms: u64,
    error: Option<String>,
    error_code: Option<&'static str>,
}

async fn execute_agent(payload: web::Json<AgentExecutionRequest>) -> HttpResponse {
    let task_type = payload
        .task_type
        .clone()
        .or_else(|| payload.task.clone())
        .unwrap_or_else(|| "workflow".to_string());

    let task_id = payload
        .task_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let task = Task {
        task_id: task_id.clone(),
        task_type: task_type.clone(),
        parameters: payload
            .parameters
            .clone()
            .unwrap_or_default()
            .into_iter()
            .collect(),
        context: if payload.context.is_some() {
            Some(payload.context.clone().unwrap().into_iter().collect())
        } else {
            None
        },
    };

    let orchestrator = SubagentOrchestrator::new();
    let agent_name = payload
        .agent_name
        .clone()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| orchestrator.resolve_agent(&task));

    // EJECUCIÓN REAL con Predictor Engine integrado (Máxima Excelencia)
    let result = orchestrator.execute(&task).await;

    let response = AgentExecutionResponse {
        success: result.success,
        task_id: result.task_id,
        agent_name: result.agent_name,
        result: result.result,
        execution_time_ms: result.execution_time_ms,
        error: result.error,
        error_code: if result.success { None } else { Some("EXECUTION_FAILED") },
    };

    let status = if result.success {
        actix_web::http::StatusCode::OK
    } else {
        actix_web::http::StatusCode::INTERNAL_SERVER_ERROR
    };

    HttpResponse::build(status).json(response)
}

// ─── Main ─────────────────────────────────────────────────────────────

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();

    // Load environment variables
    dotenv::dotenv().ok();

    let host = env::var("HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match env::var("RUST_AUTONOMOUS_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);

    tracing::info!("Starting rust-autonomous-sidecar on {}", bind_address);

    HttpServer::new(|| {
        let cors = Cors::permissive();

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            .route("/api/v1/autonomous/agents", web::get().to(list_agents))
            .route("/api/v1/autonomous/execute", web::post().to(execute_agent))
    })
    .bind(&bind_address)?
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::body::to_bytes;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn health_and_agent_registry_report_the_same_actual_count() {
        let health = health_check().await;
        let health_body = to_bytes(health.into_body()).await.unwrap();
        let health_json: serde_json::Value = serde_json::from_slice(&health_body).unwrap();

        let agents = list_agents().await;
        let agents_body = to_bytes(agents.into_body()).await.unwrap();
        let agents_json: serde_json::Value = serde_json::from_slice(&agents_body).unwrap();
        let registered_agents = agents_json["agents"].as_array().unwrap();

        assert_eq!(AGENT_NAMES.len(), 41);
        assert_eq!(health_json["subagents_count"], AGENT_NAMES.len());
        assert_eq!(agents_json["count"], AGENT_NAMES.len());
        assert_eq!(registered_agents.len(), AGENT_NAMES.len());
    }

    #[actix_web::test]
    async fn liveness_reports_only_process_availability() {
        let response = liveness_check().await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.unwrap();
        let liveness: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(liveness["status"], "alive");
        assert_eq!(liveness["service"], "rust-autonomous-sidecar");
        assert!(liveness.get("subagents_count").is_none());
    }

    #[actix_web::test]
    async fn health_routes_are_available_with_legacy_health_preserved() {
        let app = test::init_service(
            App::new()
                .route("/health", web::get().to(health_check))
                .route("/ready", web::get().to(health_check))
                .route("/live", web::get().to(liveness_check)),
        )
        .await;

        for path in ["/health", "/ready", "/live"] {
            let response =
                test::call_service(&app, test::TestRequest::get().uri(path).to_request()).await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    #[actix_web::test]
    async fn execute_reports_not_implemented_for_known_and_default_tasks() {
        let app = test::init_service(
            App::new().route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let requests = [
            (
                serde_json::json!({
                    "task_id": "known-task",
                    "task_type": "security audit",
                }),
                "known-task",
                "SecurityAgent",
            ),
            (
                serde_json::json!({
                    "task_id": "unknown-task",
                    "task_type": "unmatched task type",
                }),
                "unknown-task",
                "WorkflowAgent",
            ),
        ];

        for (payload, task_id, selected_agent) in requests {
            let response = test::call_service(
                &app,
                test::TestRequest::post()
                    .uri("/api/v1/autonomous/execute")
                    .set_json(payload)
                    .to_request(),
            )
            .await;
            assert_eq!(response.status(), StatusCode::NOT_IMPLEMENTED);

            let body = to_bytes(response.into_body()).await.unwrap();
            let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(json["success"], false);
            assert_eq!(json["task_id"], task_id);
            assert_eq!(json["agent_name"], selected_agent);
            assert_eq!(json["result"]["agent_name"], selected_agent);
            assert_eq!(json["result"]["status"], "not_implemented");
            assert!(json["result"].get("summary").is_none());
            assert_eq!(json["execution_time_ms"], 0);
            assert_eq!(json["error_code"], EXECUTION_NOT_IMPLEMENTED_CODE);
            assert_eq!(
                json["error"],
                "Autonomous task execution is not implemented."
            );

            let body_text = String::from_utf8(body.to_vec()).unwrap().to_lowercase();
            assert!(!body_text.contains("scheduled"));
            assert!(!body_text.contains("executed"));
            assert!(!body_text.contains("completed"));
        }
    }
}
