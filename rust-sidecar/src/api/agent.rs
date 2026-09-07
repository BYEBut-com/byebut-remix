//! Agent API - Endpoints for interacting with the autonomous AI agent
//! 
//! This module provides REST endpoints for:
//! - Sending commands to the agent
//! - Getting insights from the intelligence core
//! - Managing agent state and configuration
//! - Retrieving agent analysis and recommendations

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use crate::agent_interface::{AgentCommandProcessor, ChatInterface, CodeInspector, InspectionRequest, SecuritySentry, KillSwitchRequest};
use crate::extraordinary::IntelligenceCore;

/// Agent chat request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentChatRequest {
    pub message: String,
    pub session_id: Option<String>,
    pub user_tier: Option<String>,
    pub audio_seconds: Option<f64>,
}

/// Agent command request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCommandRequest {
    pub command_type: String,
    pub parameters: serde_json::Value,
    pub context: Option<serde_json::Value>,
}

/// Agent command response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCommandResponse {
    pub success: bool,
    pub result: Option<serde_json::Value>,
    pub confidence: f64,
    pub reasoning: Option<String>,
    pub auto_executed: bool,
    pub error: Option<String>,
}

/// Insight request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InsightRequest {
    pub insight_type: String,
    pub context: serde_json::Value,
    pub urgency: Option<String>,
}

/// Insight response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InsightResponse {
    pub insight_id: String,
    pub insight_type: String,
    pub title: String,
    pub description: String,
    pub actionable_items: Vec<ActionableItem>,
    pub confidence: f64,
    pub priority: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionableItem {
    pub id: String,
    pub description: String,
    pub impact: String,
    pub effort: String,
    pub priority: String,
}

/// Agent status response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentStatusResponse {
    pub agent_active: bool,
    pub engines_active: Vec<String>,
    pub recent_commands: usize,
    pub total_insights: usize,
    pub uptime_seconds: u64,
    pub version: String,
}

/// Execute agent command
pub async fn execute_command(
    agent_processor: web::Data<Arc<Mutex<AgentCommandProcessor>>>,
    req: web::Json<AgentCommandRequest>,
) -> impl Responder {
    let mut processor = agent_processor.lock().await;
    
    // Parse command from string
    let command_str = format!("{} {:?}", req.command_type, req.parameters);
    let command = match processor.parse_command(&command_str) {
        Ok(cmd) => cmd,
        Err(e) => {
            return HttpResponse::BadRequest().json(AgentCommandResponse {
                success: false,
                result: None,
                confidence: 0.0,
                reasoning: None,
                auto_executed: false,
                error: Some(format!("Failed to parse command: {}", e)),
            });
        }
    };
    
    // Process the command
    match processor.process_command(command).await {
        Ok(response) => {
            let message = response.message.clone();
            HttpResponse::Ok().json(AgentCommandResponse {
                success: response.success,
                result: response.data,
                confidence: response.confidence,
                reasoning: Some(message.clone()),
                auto_executed: response.auto_executed,
                error: if response.success { None } else { Some(message) },
            })
        }
        Err(e) => {
            HttpResponse::BadRequest().json(AgentCommandResponse {
                success: false,
                result: None,
                confidence: 0.0,
                reasoning: None,
                auto_executed: false,
                error: Some(e.to_string()),
            })
        }
    }
}

/// Get insights from intelligence core
pub async fn get_insights(
    intel_core: web::Data<Arc<Mutex<IntelligenceCore>>>,
    req: web::Json<InsightRequest>,
) -> impl Responder {
    let core = intel_core.lock().await;
    
    // Convert context to string
    let context_str = serde_json::to_string(&req.context).unwrap_or_default();
    
    match core.generate_insights(&context_str).await {
        Ok(insights) => {
            let responses: Vec<InsightResponse> = insights.into_iter().map(|insight| {
                InsightResponse {
                    insight_id: insight.insight_id,
                    insight_type: format!("{:?}", insight.insight_type),
                    title: insight.title,
                    description: insight.description,
                    actionable_items: insight.actionable_items.into_iter().map(|item| ActionableItem {
                        id: item.item_id,
                        description: item.description,
                        impact: item.expected_benefit,
                        effort: item.effort,
                        priority: format!("{:?}", insight.urgency),
                    }).collect(),
                    confidence: insight.confidence,
                    priority: format!("{:?}", insight.urgency),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                }
            }).collect();
            
            HttpResponse::Ok().json(responses)
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

/// Get agent status
pub async fn get_agent_status(
    agent_processor: web::Data<Arc<Mutex<AgentCommandProcessor>>>,
    intel_core: web::Data<Arc<Mutex<IntelligenceCore>>>,
) -> impl Responder {
    let _processor = agent_processor.lock().await;
    let core = intel_core.lock().await;
    
    let status = core.get_intelligence_status().await;
    
    HttpResponse::Ok().json(AgentStatusResponse {
        agent_active: true,
        engines_active: status.active_engines,
        recent_commands: 0, // Would need to add this to AgentCommandProcessor
        total_insights: status.learning_insights.total_learned_interactions as usize, // Using learning_insights as proxy
        uptime_seconds: 3600, // Placeholder
        version: crate::VERSION.to_string(),
    })
}

/// Execute conversational chat with token metering
pub async fn chat_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
    req: web::Json<AgentChatRequest>,
) -> impl Responder {
    let mut chat = chat_interface.lock().await;
    match chat.process_message_with_tier(&req.message, req.user_tier.as_deref()).await {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
            "message": "Error processing agent chat message"
        })),
    }
}

/// Retrieve conversational chat history
pub async fn chat_history_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
) -> impl Responder {
    let chat = chat_interface.lock().await;
    let history = chat.get_history().to_vec();
    HttpResponse::Ok().json(serde_json::json!({
        "total_messages": history.len(),
        "messages": history
    }))
}

/// Retrieve monetization and token savings ledger
pub async fn monetization_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
) -> impl Responder {
    let chat = chat_interface.lock().await;
    let ledger = chat.get_ledger();
    HttpResponse::Ok().json(ledger)
}

/// Execute proactive code inspection using the code_evolution engines
pub async fn inspect_handler(
    code_inspector: web::Data<Arc<Mutex<CodeInspector>>>,
    req: web::Json<InspectionRequest>,
) -> impl Responder {
    let inspector = code_inspector.lock().await;
    match inspector.inspect(&req.into_inner()).await {
        Ok(report) => HttpResponse::Ok().json(report),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
            "message": "Error running code inspection"
        })),
    }
}

/// Retrieve Security Sentry status and Kill-Switch state
pub async fn sentry_status_handler(
    security_sentry: web::Data<Arc<SecuritySentry>>,
) -> impl Responder {
    let status = security_sentry.get_status().await;
    HttpResponse::Ok().json(status)
}

/// Toggle the Kill-Switch or update security parameters
pub async fn sentry_kill_switch_handler(
    security_sentry: web::Data<Arc<SecuritySentry>>,
    req: web::Json<KillSwitchRequest>,
) -> impl Responder {
    security_sentry.set_armed(req.arm);
    let status = security_sentry.get_status().await;
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "action": if req.arm { "ARMED" } else { "KILLED_FROZEN" },
        "status": status
    }))
}

/// Validate if a prospective file path is allowed to be modified
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidateWriteRequest {
    pub file_path: String,
}

pub async fn sentry_validate_write_handler(
    security_sentry: web::Data<Arc<SecuritySentry>>,
    req: web::Json<ValidateWriteRequest>,
) -> impl Responder {
    match security_sentry.validate_write_permission(&req.file_path).await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "allowed": true,
            "file_path": req.file_path,
        })),
        Err(reason) => HttpResponse::Forbidden().json(serde_json::json!({
            "allowed": false,
            "file_path": req.file_path,
            "reason": reason,
        })),
    }
}

/// Agent routes
pub fn agent_routes() -> actix_web::Scope {
    web::scope("/agent")
        .route("/chat", web::post().to(chat_handler))
        .route("/chat/history", web::get().to(chat_history_handler))
        .route("/monetization", web::get().to(monetization_handler))
        .route("/command", web::post().to(execute_command))
        .route("/insights", web::post().to(get_insights))
        .route("/status", web::get().to(get_agent_status))
        .route("/inspect", web::post().to(inspect_handler))
        .route("/sentry/status", web::get().to(sentry_status_handler))
        .route("/sentry/kill-switch", web::post().to(sentry_kill_switch_handler))
        .route("/sentry/validate-write", web::post().to(sentry_validate_write_handler))
}
