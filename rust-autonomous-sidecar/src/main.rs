// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - Main entry point
//!
//! This service advertises 41 subagent registry entries; execution is not integrated:
//! - Code generation, testing, security, predictions
//! - Agent registry and mesh networking
//! - Task routing and orchestration
//!
//! Now includes Autonomous Learning Engine for continuous improvement

use actix_cors::Cors;
use actix_web::{middleware, web, App, HttpResponse, HttpServer};
use serde::{Deserialize, Serialize};
use std::env;
use std::sync::Arc;
use uuid::Uuid;

use rust_autonomous_sidecar::subagents::{SubagentOrchestrator, Task};
use rust_autonomous_sidecar::carbon::CarbonEngine;
use rust_autonomous_sidecar::learning::{AutonomousLearningEngine, PredictionBridge};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator; // Wave 4 Task 6.3: Meta-Orchestrator integration

// Constants
const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8084;
// ─── Health Check Handler ─────────────────────────────────────────────

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    service: String,
    version: String,
    timestamp: String,
    subagents_count: usize,
}

// ─── Performance Metrics Handler (Fase 3) ─────────────────────────────

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;

static TOTAL_REQUESTS: AtomicU64 = AtomicU64::new(0);
static TOTAL_EXECUTION_TIME_MS: AtomicU64 = AtomicU64::new(0);
static CACHE_HITS: AtomicU64 = AtomicU64::new(0);
static CACHE_MISSES: AtomicU64 = AtomicU64::new(0);
static START_TIME: OnceLock<i64> = OnceLock::new();

#[derive(Serialize)]
struct PerformanceMetrics {
    total_requests: u64,
    total_execution_time_ms: u64,
    avg_execution_time_ms: f64,
    cache_hits: u64,
    cache_misses: u64,
    cache_hit_rate: f64,
    uptime_seconds: u64,
    worker_threads: usize,
    blocking_threads: usize,
}

async fn get_metrics() -> HttpResponse {
    let total_requests = TOTAL_REQUESTS.load(Ordering::Relaxed);
    let total_execution_time_ms = TOTAL_EXECUTION_TIME_MS.load(Ordering::Relaxed);
    let cache_hits = CACHE_HITS.load(Ordering::Relaxed);
    let cache_misses = CACHE_MISSES.load(Ordering::Relaxed);
    
    let avg_execution_time_ms = if total_requests > 0 {
        total_execution_time_ms as f64 / total_requests as f64
    } else {
        0.0
    };
    
    let total_cache_ops = cache_hits + cache_misses;
    let cache_hit_rate = if total_cache_ops > 0 {
        cache_hits as f64 / total_cache_ops as f64
    } else {
        0.0
    };
    
    // Calcular uptime aproximado desde el inicio del proceso
    let start_time = *START_TIME.get_or_init(|| chrono::Utc::now().timestamp());
    let uptime_seconds = chrono::Utc::now().timestamp() - start_time;
    
    let worker_threads = std::env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| num_cpus::get());
    
    let blocking_threads = std::env::var("TOKIO_BLOCKING_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| worker_threads * 4);

    HttpResponse::Ok().json(PerformanceMetrics {
        total_requests,
        total_execution_time_ms,
        avg_execution_time_ms,
        cache_hits,
        cache_misses,
        cache_hit_rate,
        uptime_seconds: uptime_seconds as u64,
        worker_threads,
        blocking_threads,
    })
}

async fn get_carbon_metrics() -> HttpResponse {
    let carbon_engine = rust_autonomous_sidecar::subagents::GLOBAL_CARBON_ENGINE
        .get_or_init(|| Arc::new(CarbonEngine::new()));
    let metrics = carbon_engine.get_all_metrics();
    let (total_energy, total_co2) = carbon_engine.get_total_footprint();

    HttpResponse::Ok().json(serde_json::json!({
        "agent_metrics": metrics,
        "total_energy_joules": total_energy,
        "total_co2_grams": total_co2,
        "carbon_negative_offset_kg": total_co2 / 1000.0,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_learning_metrics(engine: web::Data<Arc<AutonomousLearningEngine>>) -> HttpResponse {
    let metrics = engine.get_all_metrics().await;
    HttpResponse::Ok().json(serde_json::json!({
        "metrics": metrics,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_execution_patterns(engine: web::Data<Arc<AutonomousLearningEngine>>) -> HttpResponse {
    let patterns = engine.get_execution_patterns().await;
    HttpResponse::Ok().json(serde_json::json!({
        "patterns": patterns,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

#[derive(Deserialize)]
struct BestAgentRequest {
    task_type: String,
}

async fn get_best_agent(
    req: web::Json<BestAgentRequest>,
    engine: web::Data<Arc<AutonomousLearningEngine>>,
) -> HttpResponse {
    let best_agent = engine.get_best_agent_for_task(&req.task_type).await;
    HttpResponse::Ok().json(serde_json::json!({
        "task_type": req.task_type,
        "best_agent": best_agent,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-autonomous-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        subagents_count: SubagentOrchestrator::new().list_agents().len(),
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
    let agents = SubagentOrchestrator::new().list_agents();
    HttpResponse::Ok().json(AgentsListResponse {
        count: agents.len(),
        agents,
    })
}

#[derive(Serialize)]
struct CapabilitiesResponse {
    capabilities: serde_json::Value,
}

async fn get_capabilities() -> HttpResponse {
    let agents = SubagentOrchestrator::new().list_agents();
    HttpResponse::Ok().json(CapabilitiesResponse {
        capabilities: serde_json::json!({
            "autonomous": agents,
        }),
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

async fn execute_agent(
    payload: web::Json<AgentExecutionRequest>,
    bridge: web::Data<Arc<rust_autonomous_sidecar::learning::PredictionBridge>>,
) -> HttpResponse {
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
        context: payload
            .context
            .as_ref()
            .map(|ctx| ctx.clone().into_iter().collect()),
    };

    // Fase 2: Scalability - Habilitar caché Redis si REDIS_URL está configurado
    let orchestrator = if env::var("REDIS_URL").is_ok() {
        match SubagentOrchestrator::with_cache().await {
            Ok(orch) => {
                tracing::info!("Redis cache enabled for autonomous sidecar");
                orch
            }
            Err(e) => {
                tracing::warn!("Failed to initialize Redis cache, proceeding without cache: {}", e);
                SubagentOrchestrator::with_prediction_bridge(Some(bridge.get_ref().clone()))
            }
        }
    } else {
        SubagentOrchestrator::with_prediction_bridge(Some(bridge.get_ref().clone()))
    };

    let requested_agent = payload
        .agent_name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty());

    let result = orchestrator.execute_for_agent(&task, requested_agent).await;
    let agent_not_registered = result
        .error
        .as_deref()
        .is_some_and(|error| error.contains("is not registered in orchestrator"));

    // Fase 3: Performance - Actualizar métricas
    TOTAL_REQUESTS.fetch_add(1, Ordering::Relaxed);
    TOTAL_EXECUTION_TIME_MS.fetch_add(result.execution_time_ms, Ordering::Relaxed);

    let response = AgentExecutionResponse {
        success: result.success,
        task_id: result.task_id,
        agent_name: result.agent_name,
        result: result.result,
        execution_time_ms: result.execution_time_ms,
        error: result.error,
        error_code: if result.success {
            None
        } else if agent_not_registered {
            Some("AGENT_NOT_REGISTERED")
        } else {
            Some("EXECUTION_FAILED")
        },
    };

    let status = if result.success {
        actix_web::http::StatusCode::OK
    } else if agent_not_registered {
        actix_web::http::StatusCode::NOT_FOUND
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
    dotenvy::dotenv().ok();

    let host = env::var("HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = match env::var("RUST_AUTONOMOUS_SIDECAR_PORT") {
        Ok(port) => port.parse::<u16>().map_err(std::io::Error::other)?,
        Err(env::VarError::NotPresent) => DEFAULT_PORT,
        Err(error) => return Err(std::io::Error::other(error)),
    };
    let bind_address = format!("{}:{}", host, port);

    // Fase 2: Scalability - Optimizar Tokio runtime
    let threads = env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| num_cpus::get()); // Usar todos los cores por defecto

    // Fase 3: Performance - Configurar blocking threads mejor
    let blocking_threads = env::var("TOKIO_BLOCKING_THREADS")
        .ok()
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or_else(|| threads * 4); // 4x blocking threads por defecto

    tracing::info!("Starting rust-autonomous-sidecar on {} with {} worker threads and {} blocking threads", bind_address, threads, blocking_threads);

    // Initialize Autonomous Learning Engine
    let autonomous_learning_engine = Arc::new(AutonomousLearningEngine::new());
    let prediction_bridge = Arc::new(PredictionBridge::new());

    tracing::info!("🧠 Autonomous Learning Engine initialized");
    tracing::info!("🔮 PredictionBridge initialized - connecting to rust-prediction-sidecar");

    // Wave 4 Task 6.3: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            tracing::info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            Arc::new(orchestrator)
        }
        Err(e) => {
            tracing::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.3
    HttpServer::new(move || {
        let cors = Cors::permissive();
        let engine = autonomous_learning_engine.clone();
        let bridge = prediction_bridge.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.3

        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .app_data(web::Data::new(engine))
            .app_data(web::Data::new(bridge))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.3: Meta-Orchestrator registration
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            // Rutas canónicas v1
            .route("/api/v1/autonomous/agents", web::get().to(list_agents))
            .route("/api/v1/autonomous/execute", web::post().to(execute_agent))
            .route("/api/v1/autonomous/capabilities", web::get().to(get_capabilities))
            // Alias de subagentes para Gateway proxy (/api/v1/subagents/*)
            .route("/api/v1/subagents/agents", web::get().to(list_agents))
            .route("/api/v1/subagents/execute", web::post().to(execute_agent))
            .route("/api/v1/subagents/capabilities", web::get().to(get_capabilities))
            // Compatibilidad legacy
            .route("/api/agent/capabilities", web::get().to(get_capabilities))
            .route("/metrics", web::get().to(get_metrics)) // Fase 3: Performance metrics
            .route("/carbon", web::get().to(get_carbon_metrics)) // Fase 4: Carbon footprint
            // Learning endpoints
            .route("/api/v1/autonomous/learning/metrics", web::get().to(get_learning_metrics))
            .route("/api/v1/autonomous/learning/patterns", web::get().to(get_execution_patterns))
            .route("/api/v1/autonomous/learning/best-agent", web::post().to(get_best_agent))
    })
    .workers(threads) // Fase 2: Scalability - Configurar workers de Actix
    .worker_max_blocking_threads(blocking_threads) // Fase 3: Performance - Configurar blocking threads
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
    async fn health_and_agent_registry_report_only_executable_agents() {
        let health = health_check().await;
        let health_body = to_bytes(health.into_body()).await.expect("Failed to get health response body");
        let health_json: serde_json::Value = serde_json::from_slice(&health_body).expect("Failed to parse health response JSON");

        let agents = list_agents().await;
        let agents_body = to_bytes(agents.into_body()).await.expect("Failed to get agents response body");
        let agents_json: serde_json::Value = serde_json::from_slice(&agents_body).expect("Failed to parse agents response JSON");
        let registered_agents = agents_json["agents"].as_array().expect("Failed to get agents array from JSON");

        let capabilities = get_capabilities().await;
        let capabilities_body = to_bytes(capabilities.into_body()).await.expect("Failed to get capabilities response body");
        let capabilities_json: serde_json::Value =
            serde_json::from_slice(&capabilities_body).expect("Failed to parse capabilities response JSON");

        assert_eq!(health_json["subagents_count"], registered_agents.len());
        assert_eq!(agents_json["count"], registered_agents.len());
        assert_eq!(
            capabilities_json["capabilities"]["autonomous"],
            agents_json["agents"]
        );
        assert!(capabilities_json["capabilities"].get("meta_learning").is_none());
        assert!(capabilities_json["capabilities"].get("prediction").is_none());
        assert_eq!(registered_agents.len(), 10);
        assert!(registered_agents.iter().any(|name| name == "AutoDiscoveryAgent"));
        assert!(!registered_agents.iter().any(|name| name == "WorkflowAgent"));
    }

    #[actix_web::test]
    async fn liveness_reports_only_process_availability() {
        let response = liveness_check().await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("Failed to get liveness response body");
        let liveness: serde_json::Value = serde_json::from_slice(&body).expect("Failed to parse liveness response JSON");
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
    async fn execute_runs_supported_agents_and_rejects_unregistered_agents() {
        let bridge = Arc::new(PredictionBridge::new());
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(bridge))
                .route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "known-task",
                    "task_type": "security audit",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("Failed to get response body");
        let json: serde_json::Value = serde_json::from_slice(&body).expect("Failed to parse response JSON");
        assert_eq!(json["success"], true);
        assert_eq!(json["task_id"], "known-task");
        assert_eq!(json["agent_name"], "SecurityAgent");
        assert_eq!(json["result"]["security_type"], "guardian_sentinel_audit");
        assert!(json["result"]["report"].is_object());

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "unknown-task",
                    "task_type": "unmatched task type",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = to_bytes(response.into_body()).await.expect("Failed to get response body");
        let json: serde_json::Value = serde_json::from_slice(&body).expect("Failed to parse response JSON");
        assert_eq!(json["success"], false);
        assert_eq!(json["task_id"], "unknown-task");
        assert_eq!(json["agent_name"], "WorkflowAgent");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
        assert!(json["error"]
            .as_str()
            .expect("Failed to get error string from JSON")
            .contains("not registered in orchestrator"));
    }

    #[actix_web::test]
    async fn execute_honors_an_explicit_registered_agent() {
        let bridge = Arc::new(PredictionBridge::new());
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(bridge))
                .route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "explicit-agent-task",
                    "task_type": "unmatched task type",
                    "agent_name": "SecurityAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);

        let body = to_bytes(response.into_body()).await.expect("Failed to get response body");
        let json: serde_json::Value = serde_json::from_slice(&body).expect("Failed to parse response JSON");
        assert_eq!(json["agent_name"], "SecurityAgent");
        assert_eq!(json["success"], true);
    }

    #[actix_web::test]
    async fn execute_rejects_an_explicit_unregistered_agent() {
        let bridge = Arc::new(PredictionBridge::new());
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(bridge))
                .route("/api/v1/autonomous/execute", web::post().to(execute_agent)),
        )
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/autonomous/execute")
                .set_json(serde_json::json!({
                    "task_id": "unsupported-agent-task",
                    "task_type": "security audit",
                    "agent_name": "WorkflowAgent",
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = to_bytes(response.into_body()).await.expect("Failed to get response body");
        let json: serde_json::Value = serde_json::from_slice(&body).expect("Failed to parse response JSON");
        assert_eq!(json["agent_name"], "WorkflowAgent");
        assert_eq!(json["error_code"], "AGENT_NOT_REGISTERED");
    }
}
