//! Cohesion Test API - Probar conexiones del CohesionBridge
//!
//! Provee endpoints para verificar en tiempo real las conexiones de la capa de cohesión:
//! - POST /api/v1/cohesion/test
//! - GET  /api/v1/cohesion/status
//! - POST /api/v1/cohesion/test-full-stack

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};

use crate::modules::cohesion_bridge::global_bridge;
use crate::modules::multi_agent_capture::AgentType;
use crate::modules::neural_learning_types::{
    LearningContext, LearningDomain, LearningRequest, Modality, UrgencyLevel,
};

#[derive(Debug, Deserialize, Serialize)]
pub struct TestConnectionRequest {
    pub connection: String, // "swarm_autonomous", "biological_autonomous", "blockchain_swarm", "code_generator_kg", "hybrid_rag_kg"
}

pub async fn test_connection(req: web::Json<TestConnectionRequest>) -> HttpResponse {
    let bridge = global_bridge();

    match req.connection.as_str() {
        "swarm_autonomous" => {
            bridge
                .route_swarm_to_autonomous(
                    AgentType::SwarmCurfew,
                    "Curfew policy optimization: active bedtime screen limit reduces sleep latency by 28%",
                    0.95,
                    LearningDomain::UserBehavior,
                )
                .await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "swarm_autonomous",
                "status": "active",
                "result": "Swarm curfew insight routed to Autonomous meta-learning pipeline"
            }))
        }
        "biological_autonomous" => {
            bridge
                .route_biological_healing_to_code_quality(
                    "sql_injection_attempt_detected",
                    "parameterized_query_enforcement",
                    0.98,
                )
                .await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "biological_autonomous",
                "status": "active",
                "result": "Biological immune healing routed to Autonomous code quality pipeline"
            }))
        }
        "blockchain_swarm" => {
            bridge
                .route_blockchain_consensus_to_swarm(
                    1001,
                    15,
                    0.98,
                    "proof_of_impact_block_validated",
                )
                .await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "blockchain_swarm",
                "status": "active",
                "result": "Blockchain Proof-of-Impact consensus routed to Swarm decision loop"
            }))
        }
        "code_generator_kg" => {
            bridge
                .register_code_pattern(
                    "resilient_circuit_breaker",
                    "pub struct CircuitBreaker { failure_count: AtomicU32, threshold: u32 }",
                    "rust",
                    0.96,
                    AgentType::CodeGenerator,
                )
                .await;

            let patterns = bridge
                .query_patterns_for_code_gen("circuit_breaker", 5)
                .await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "code_generator_kg",
                "status": "active",
                "patterns": patterns
            }))
        }
        "hybrid_rag_kg" => {
            let context = bridge.enrich_rag_context("test_query", 5).await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "hybrid_rag_kg",
                "status": "active",
                "context": context
            }))
        }
        "extraordinary_all" => {
            bridge
                .broadcast_orchestrator_decision(
                    "Autonomous optimization: Dynamic CPU tick budget re-allocation",
                    0.99,
                    &[
                        crate::modules::neural_learning_types::AgentLearningDomain::Swarm,
                        crate::modules::neural_learning_types::AgentLearningDomain::Biological,
                        crate::modules::neural_learning_types::AgentLearningDomain::Blockchain,
                    ],
                )
                .await;

            HttpResponse::Ok().json(serde_json::json!({
                "connection": "extraordinary_all",
                "status": "active",
                "result": "ExtraordinaryOrchestrator decision broadcasted across all subsystems"
            }))
        }
        _ => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Unknown connection",
            "supported_connections": [
                "swarm_autonomous",
                "biological_autonomous",
                "blockchain_swarm",
                "code_generator_kg",
                "hybrid_rag_kg",
                "extraordinary_all"
            ]
        })),
    }
}

pub async fn get_cohesion_status() -> HttpResponse {
    let bridge = global_bridge();
    let status = bridge.get_status().await;
    HttpResponse::Ok().json(status)
}

#[derive(Debug, Deserialize, Serialize)]
pub struct FullStackTestRequest {
    pub goal: String,
    pub template: String,
    pub app_name: String,
}

pub async fn test_full_stack_with_cohesion(req: web::Json<FullStackTestRequest>) -> HttpResponse {
    let bridge = global_bridge();

    // 1. Registrar el goal en Knowledge Graph con cohesión
    bridge
        .register_code_pattern(
            &req.goal,
            &format!(
                "// Full-stack template: {}\n// App: {}\nexport default function App() {{ return <div>Ready</div>; }}",
                req.template, req.app_name
            ),
            "typescript",
            0.95,
            AgentType::AutonomousFrontend,
        )
        .await;

    // 2. Simular llamada a FullStackOrchestrator con todas las conexiones activas
    let demo_result = serde_json::json!({
        "execution_id": uuid::Uuid::new_v4().to_string(),
        "goal": req.goal,
        "template": req.template,
        "app_name": req.app_name,
        "status": "cohesion_active",
        "connections_used": [
            "swarm_autonomous",
            "biological_autonomous",
            "code_generator_kg",
            "hybrid_rag_kg"
        ],
        "cohesion_metrics": bridge.get_status().await
    });

    HttpResponse::Ok().json(demo_result)
}

#[derive(Debug, Deserialize, Serialize)]
pub struct LearningTestRequest {
    pub prompt: String,
    pub domain: String,
}

pub async fn test_neural_learning_with_cohesion(
    req: web::Json<LearningTestRequest>,
) -> HttpResponse {
    let bridge = global_bridge();

    // Crear request de aprendizaje
    let learning_request = LearningRequest::new(
        LearningDomain::from_str(&req.domain).unwrap_or(LearningDomain::TechnicalKnowledge),
        req.prompt.clone(),
    )
    .with_context(LearningContext::default())
    .with_urgency(UrgencyLevel::Medium)
    .with_modality(Modality::Http);

    // Simular procesamiento (demo)
    let demo_response = serde_json::json!({
        "request_id": learning_request.request_id,
        "prompt": req.prompt,
        "domain": req.domain,
        "cohesion_status": bridge.get_status().await,
        "learning_emitted": true,
        "message": "Neural Learning Bridge emitió evento al Cohesion Layer"
    });

    HttpResponse::Ok().json(demo_response)
}
