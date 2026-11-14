//! Dialogue API - Internal endpoints for brain agent interaction
//!
//! INTERNAL: These endpoints provide REST API for the interactive dialogue system.
//! Only accessible when ENABLE_ADVANCED_SYSTEMS=true

use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

use crate::integration::biological_defense::MetaOrchestrator;
use crate::interactive::DialogueManager;
use crate::knowledge::UnifiedKnowledgeBase;

/// Start dialogue session
#[derive(Deserialize)]
pub struct StartSessionRequest {
    pub user_id: Option<String>,
}

/// Start session response
#[derive(Serialize)]
pub struct StartSessionResponse {
    pub session_id: String,
    pub started_at: String,
}

/// Send message request
#[derive(Deserialize)]
pub struct SendMessageRequest {
    pub session_id: String,
    pub content: String,
}

/// Send message response
#[derive(Serialize)]
pub struct SendMessageResponse {
    pub response_id: String,
    pub content: String,
    pub confidence: f64,
    pub suggested_actions: Vec<SuggestedActionResponse>,
    pub requires_validation: bool,
    pub reasoning: String,
}

/// Suggested action response
#[derive(Serialize)]
pub struct SuggestedActionResponse {
    pub action_id: String,
    pub description: String,
    pub agent_type: String,
    pub estimated_impact: String,
    pub risk_level: String,
    pub requires_approval: bool,
}

/// Validate action request
#[derive(Deserialize)]
pub struct ValidateActionRequest {
    pub session_id: String,
    pub action_id: String,
    pub approved: bool,
    pub comment: String,
}

/// Validate action response
#[derive(Serialize)]
pub struct ValidateActionResponse {
    pub decision_id: String,
    pub result: String,
}

/// Start a new dialogue session
pub async fn start_session(
    dialogue_manager: web::Data<Option<Arc<DialogueManager>>>,
    req: web::Json<StartSessionRequest>,
) -> Result<HttpResponse> {
    let manager = dialogue_manager.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let session_id = manager
        .start_session()
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    Ok(HttpResponse::Ok().json(StartSessionResponse {
        session_id,
        started_at: chrono::Utc::now().to_rfc3339(),
    }))
}

/// Send message to brain agent
pub async fn send_message(
    dialogue_manager: web::Data<Option<Arc<DialogueManager>>>,
    req: web::Json<SendMessageRequest>,
) -> Result<HttpResponse> {
    let manager = dialogue_manager.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let response = manager
        .send_message(req.content.clone())
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let suggested_actions: Vec<SuggestedActionResponse> = response
        .suggested_actions
        .into_iter()
        .map(|action| SuggestedActionResponse {
            action_id: action.action_id,
            description: action.description,
            agent_type: format!("{:?}", action.agent_type),
            estimated_impact: action.estimated_impact,
            risk_level: format!("{:?}", action.risk_level),
            requires_approval: action.requires_approval,
        })
        .collect();

    Ok(HttpResponse::Ok().json(SendMessageResponse {
        response_id: response.response_id,
        content: response.content,
        confidence: response.confidence,
        suggested_actions,
        requires_validation: response.requires_validation,
        reasoning: response.reasoning,
    }))
}

/// Validate and approve/reject action
pub async fn validate_action(
    dialogue_manager: web::Data<Option<Arc<DialogueManager>>>,
    req: web::Json<ValidateActionRequest>,
) -> Result<HttpResponse> {
    let manager = dialogue_manager.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let result = manager
        .human_validate(req.action_id.clone(), req.approved, req.comment.clone())
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    Ok(HttpResponse::Ok().json(ValidateActionResponse {
        decision_id: format!("decision-{}", uuid::Uuid::new_v4()),
        result,
    }))
}

/// Get system status
pub async fn get_system_status(
    meta_orchestrator: web::Data<Option<Arc<MetaOrchestrator>>>,
    knowledge_base: web::Data<Option<Arc<RwLock<UnifiedKnowledgeBase>>>>,
) -> Result<HttpResponse> {
    let meta = meta_orchestrator.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let kb = knowledge_base.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let defense_stats = meta.get_defense_statistics().await;
    let defense_status = meta.get_defense_status().await;
    let kb_status = kb.read().await.get_status().await.unwrap_or_else(|_| {
        crate::knowledge::unified_knowledge_base::UnifiedKnowledgeStatus {
            total_documents: 0,
            total_code_modules: 0,
            total_commits: 0,
            total_runtime_experiences: 0,
            last_updated: chrono::Utc::now().to_rfc3339(),
        }
    });

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "defense_status": format!("{:?}", defense_status),
        "system_health": defense_stats.system_health_score,
        "threats_detected": defense_stats.total_threats_detected,
        "threats_mitigated": defense_stats.threats_mitigated,
        "agents_quarantined": defense_stats.agents_quarantined,
        "knowledge_base": {
            "total_documents": kb_status.total_documents,
            "total_code_modules": kb_status.total_code_modules,
            "total_commits": kb_status.total_commits,
            "total_runtime_experiences": kb_status.total_runtime_experiences,
        }
    })))
}

/// Get active alerts
pub async fn get_alerts(
    meta_orchestrator: web::Data<Option<Arc<MetaOrchestrator>>>,
) -> Result<HttpResponse> {
    let meta = meta_orchestrator.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let alerts = meta.get_active_alerts().await;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "alerts": alerts,
        "total": alerts.len()
    })))
}

/// Get session history
pub async fn get_session_history(
    dialogue_manager: web::Data<Option<Arc<DialogueManager>>>,
    path: web::Path<String>,
) -> Result<HttpResponse> {
    let manager = dialogue_manager.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    let session_id = path.into_inner();
    let history = manager.get_session_history(&session_id).await;

    match history {
        Some(session) => Ok(HttpResponse::Ok().json(session)),
        None => Ok(HttpResponse::NotFound().json(serde_json::json!({
            "error": "Session not found"
        }))),
    }
}

/// End dialogue session
pub async fn end_session(
    dialogue_manager: web::Data<Option<Arc<DialogueManager>>>,
) -> Result<HttpResponse> {
    let manager = dialogue_manager.get_ref().as_ref().ok_or_else(|| {
        actix_web::error::ErrorInternalServerError("Advanced systems not enabled")
    })?;

    manager
        .end_session()
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "message": "Session ended"
    })))
}

/// Configure dialogue routes
pub fn dialogue_routes() -> actix_web::Scope {
    actix_web::web::scope("/internal/dialogue")
        .route("/session/start", web::post().to(start_session))
        .route("/message", web::post().to(send_message))
        .route("/validate", web::post().to(validate_action))
        .route("/status", web::get().to(get_system_status))
        .route("/alerts", web::get().to(get_alerts))
        .route("/session/{id}/history", web::get().to(get_session_history))
        .route("/session/end", web::post().to(end_session))
}
