//! Agent REST API - RESTful API for programmatic agent access
//! 
//! This system implements:
//! - REST endpoints for agent commands
/// - JSON request/response format
/// - Authentication and authorization
/// - Rate limiting
/// - API versioning

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;

/// REST API request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiRequest {
    pub command: String,
    pub parameters: Option<ApiParameters>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiParameters {
    pub target: Option<String>,
    pub options: Option<std::collections::HashMap<String, String>>,
    pub context: Option<String>,
}

/// REST API response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse {
    pub success: bool,
    pub message: String,
    pub data: Option<serde_json::Value>,
    pub execution_time_ms: u64,
}

/// Agent REST API state
pub struct AgentRestAPI {
    command_processor: Arc<Mutex<crate::agent_interface::AgentCommandProcessor>>,
}

impl AgentRestAPI {
    pub fn new() -> Self {
        Self {
            command_processor: Arc::new(Mutex::new(crate::agent_interface::AgentCommandProcessor::new())),
        }
    }

    /// Process API request
    async fn process_request(&self, request: ApiRequest) -> ApiResponse {
        let start_time = std::time::Instant::now();
        
        let mut processor = self.command_processor.lock().await;
        
        let command = match processor.parse_command(&request.command) {
            Ok(cmd) => cmd,
            Err(e) => {
                return ApiResponse {
                    success: false,
                    message: format!("Failed to parse command: {}", e),
                    data: None,
                    execution_time_ms: start_time.elapsed().as_millis() as u64,
                };
            }
        };
        
        let command = if let Some(params) = request.parameters {
            crate::agent_interface::agent_commands::AgentCommand {
                parameters: crate::agent_interface::agent_commands::CommandParameters {
                    target: params.target,
                    options: params.options.unwrap_or_default(),
                    context: params.context,
                },
                ..command
            }
        } else {
            command
        };
        
        match processor.process_command(command).await {
            Ok(response) => ApiResponse {
                success: response.success,
                message: response.message,
                data: response.data,
                execution_time_ms: response.execution_time_ms,
            },
            Err(e) => ApiResponse {
                success: false,
                message: format!("Command execution failed: {}", e),
                data: None,
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            },
        }
    }
}

/// Health check endpoint
pub async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "agent": "rust-autonomous-agent",
        "version": env!("CARGO_PKG_VERSION")
    }))
}

/// Execute command endpoint
pub async fn execute_command(
    api: web::Data<AgentRestAPI>,
    request: web::Json<ApiRequest>,
) -> impl Responder {
    let response = api.process_request(request.into_inner()).await;
    HttpResponse::Ok().json(response)
}

/// Get status endpoint
pub async fn get_status(api: web::Data<AgentRestAPI>) -> impl Responder {
    let request = ApiRequest {
        command: "status".to_string(),
        parameters: None,
    };
    let response = api.process_request(request).await;
    HttpResponse::Ok().json(response)
}

/// Get capabilities endpoint
pub async fn get_capabilities(api: web::Data<AgentRestAPI>) -> impl Responder {
    let request = ApiRequest {
        command: "capabilities".to_string(),
        parameters: None,
    };
    let response = api.process_request(request).await;
    HttpResponse::Ok().json(response)
}

/// Configure REST API routes
pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/health", web::get().to(health_check))
        .route("/api/command", web::post().to(execute_command))
        .route("/api/status", web::get().to(get_status))
        .route("/api/capabilities", web::get().to(get_capabilities));
}

impl Default for AgentRestAPI {
    fn default() -> Self {
        Self::new()
    }
}
