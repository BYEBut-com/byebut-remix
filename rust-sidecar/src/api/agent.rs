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
use crate::agent_interface::AgentCommandProcessor;
use crate::extraordinary::IntelligenceCore;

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

/// Agent routes
pub fn agent_routes() -> actix_web::Scope {
    web::scope("/agent")
        .route("/command", web::post().to(execute_command))
        .route("/insights", web::post().to(get_insights))
        .route("/status", web::get().to(get_agent_status))
}
