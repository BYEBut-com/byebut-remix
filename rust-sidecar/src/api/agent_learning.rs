//! Agent Learning API - Endpoints for agent to output suggestions and insights
//!
//! This module provides HTTP endpoints for the autonomous agent to
//! communicate its learning, suggestions, and detected issues.

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;

use crate::autonomous::AutonomousAgent;

#[derive(Debug, Deserialize)]
pub struct SuggestionRequest {
    pub category: String,
    pub severity: String,
    pub message: String,
    pub suggested_fix: Option<String>,
    pub file_path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SuggestionResponse {
    pub success: bool,
    pub message: String,
    pub suggestion_id: String,
}

#[derive(Debug, Serialize)]
pub struct AgentLearningStatus {
    pub observations_count: usize,
    pub decisions_count: usize,
    pub lessons_count: usize,
    pub last_updated: String,
    pub recent_observations: Vec<String>,
}

/// POST /api/agent/suggestions - Submit a suggestion from the agent
pub async fn submit_suggestion(
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    req: web::Json<SuggestionRequest>,
) -> impl Responder {
    let suggestion_id = uuid::Uuid::new_v4().to_string();
    let timestamp = Utc::now().format("%Y-%m-%d %H:%M:%S UTC").to_string();

    // Log to agent memory
    let mut agent = agent.lock().await;
    let observation = format!("Agent suggestion [{}]: {}", req.category, req.message);
    let decision = format!("Record suggestion with severity: {}", req.severity);
    let lesson = format!("Track {} suggestions for pattern analysis", req.category);

    agent.add_memory(&observation, &decision, &lesson);

    // Write to suggestions file
    let suggestions_path =
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("agent_suggestions.md");

    let entry = format!(
        "\n## [{}] Agent Suggestion #{}\n- **Category**: {}\n- **Severity**: {}\n- **Message**: {}\n- **File**: {:?}\n- **Suggested Fix**: {}\n",
        timestamp,
        suggestion_id,
        req.category,
        req.severity,
        req.message,
        req.file_path,
        req.suggested_fix.as_deref().unwrap_or("None provided")
    );

    if let Ok(mut content) = std::fs::read_to_string(&suggestions_path) {
        content.push_str(&entry);
        let _ = std::fs::write(&suggestions_path, content);
    } else {
        let header = "# Agent Suggestions & Activity Log\n\nThis file contains real-time observations and suggestions from the Rust agent.\n";
        let initial_content = format!("{}{}", header, entry);
        let _ = std::fs::write(&suggestions_path, initial_content);
    }

    HttpResponse::Ok().json(SuggestionResponse {
        success: true,
        message: "Suggestion recorded successfully".to_string(),
        suggestion_id,
    })
}

/// GET /api/agent/learning-status - Get current learning status
pub async fn get_learning_status(agent: web::Data<Arc<Mutex<AutonomousAgent>>>) -> impl Responder {
    let agent = agent.lock().await;
    let status = agent.status();

    let learning_status = AgentLearningStatus {
        observations_count: status.memory.observations.len(),
        decisions_count: status.memory.decisions.len(),
        lessons_count: status.memory.lessons.len(),
        last_updated: Utc::now().to_rfc3339(),
        recent_observations: status
            .memory
            .observations
            .iter()
            .rev()
            .take(5)
            .cloned()
            .collect(),
    };

    HttpResponse::Ok().json(learning_status)
}

/// POST /api/agent/log-decision - Log a development decision
pub async fn log_decision(
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    let context = req
        .get("context")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let decision = req
        .get("decision")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let rationale = req
        .get("rationale")
        .and_then(|v| v.as_str())
        .unwrap_or("none");

    let mut agent = agent.lock().await;
    let observation = format!("Decision made: {}", decision);
    let agent_decision = format!("Context: {}, Rationale: {}", context, rationale);
    let lesson = format!("Track decisions in {} context", context);

    agent.add_memory(&observation, &agent_decision, &lesson);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Decision logged successfully"
    }))
}

#[derive(Debug, Deserialize, Serialize)]
pub struct LearningMetricsPayload {
    pub latency: f64,
    pub confidence: f64,
    pub domain: String,
    pub modality: String,
    pub success: bool,
}

/// POST /api/v1/learning/metrics - Recibir métricas del Neural Learning Bridge / Express
pub async fn receive_learning_metrics(
    metrics: web::Json<LearningMetricsPayload>,
) -> impl Responder {
    tracing::info!(
        "[AgentLearning API] Metrics received: domain={}, modality={}, latency={}ms, confidence={:.2}, success={}",
        metrics.domain, metrics.modality, metrics.latency, metrics.confidence, metrics.success
    );

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "recorded": true,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

pub fn agent_learning_routes() -> actix_web::Scope {
    web::scope("/agent/learning")
        .route("/suggestions", web::post().to(submit_suggestion))
        .route("/status", web::get().to(get_learning_status))
        .route("/log-decision", web::post().to(log_decision))
        .route("/metrics", web::post().to(receive_learning_metrics))
}
