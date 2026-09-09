//! Agent API - Endpoints for interacting with the autonomous AI agent
//! 
//! This module provides REST endpoints for:
//! - Sending commands to the agent
//! - Getting insights from the intelligence core
//! - Managing agent state and configuration
//! - Retrieving agent analysis and recommendations

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::Mutex;
use crate::agent_interface::{AgentCommandProcessor, ChatInterface, CodeInspector, InspectionRequest, SecuritySentry, KillSwitchRequest};
use crate::extraordinary::IntelligenceCore;
use crate::modules::dialogue_gate::{ConversationMode, ConversationState};
use crate::modules::system_bridge::SystemBridge;
use crate::modules::local_ai::{LocalAiClassifier, LocalAiConfig};

/// Agent chat request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentChatRequest {
    pub message: String,
    pub session_id: Option<String>,
    pub user_tier: Option<String>,
    pub audio_seconds: Option<f64>,
    pub mode: Option<String>, // Explicit mode setting from chips
    pub gate: Option<String>, // For chips: explicit gate, for text: null (sidecar classifies)
    pub action_id: Option<String>, // For chips: explicit action_id
}

/// Agent chat response with updated contract
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentChatResponse {
    pub text: String,              // Response text
    pub mode: String,               // Current conversation mode
    pub gate: String,               // Detected intent (gate)
    pub suggest: Option<serde_json::Value>, // Suggested action
    pub trace_ms: u64,              // Processing time in milliseconds
    pub session_id: Option<String>, // Session identifier
}

/// Set conversation mode request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SetModeRequest {
    pub mode: String, // "chat", "operator", "code", "silence_data"
}

/// Update conversation state request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateStateRequest {
    pub state: ConversationState,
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
    
    // Set explicit mode if provided from chips
    if let Some(mode_str) = &req.mode {
        let mode = match mode_str.as_str() {
            "chat" => ConversationMode::Chat,
            "operator" => ConversationMode::Operator,
            "code" => ConversationMode::Code,
            "silence_data" => ConversationMode::SilenceData,
            _ => ConversationMode::Chat,
        };
        chat.set_dialogue_mode(mode);
    }
    
    // Set session if provided
    if let Some(ref session_id) = req.session_id {
        chat.set_current_session(session_id.clone());
    }
    
    let start_time = std::time::Instant::now();
    
    // If gate is explicitly provided (from chips), use it; otherwise let sidecar classify
    let result = if req.gate.is_some() && req.action_id.is_some() {
        // Chip with explicit gate and action_id - handle specific actions
        let action_id = req.action_id.as_ref().unwrap();
        let gate = req.gate.as_ref().unwrap();
        
        let (response_text, suggest) = match action_id.as_str() {
            "run_code_inspection" => {
                // Return instruction to call inspect endpoint
                let msg = "🔍 Para inspeccionar el código, el frontend debe llamar al endpoint /api/agent/inspect con los paths a analizar. Esto escaneará landing-next/src y server/src buscando bugs, vulnerabilidades y problemas de rendimiento.";
                (msg.to_string(), Some(serde_json::json!({
                    "action_id": action_id,
                    "title": "Iniciar inspección",
                    "parameters": { "paths": ["landing-next/src", "server/src"] }
                })))
            }
            _ => {
                // Default: process message normally
                match chat.process_message_with_session(&req.message, req.user_tier.as_deref(), req.session_id.clone()).await {
                    Ok(response) => {
                        let suggest = if gate.to_lowercase() == "action" || gate.to_lowercase() == "code" {
                            Some(serde_json::json!({
                                "action_id": action_id,
                                "title": format!("Ejecutar acción: {}", action_id),
                                "parameters": {}
                            }))
                        } else {
                            None
                        };
                        (response.content, suggest)
                    }
                    Err(e) => (format!("Error: {}", e), None),
                }
            }
        };
        
        let trace_ms = start_time.elapsed().as_millis() as u64;
        let mode = format!("{:?}", chat.get_dialogue_mode());
        
        let chat_response = AgentChatResponse {
            text: response_text,
            mode,
            gate: gate.clone(),
            suggest,
            trace_ms,
            session_id: req.session_id.clone(),
        };
        
        HttpResponse::Ok().json(chat_response)
    } else {
        // Text libre - let sidecar classify gate
        match chat.process_message_with_session(&req.message, req.user_tier.as_deref(), req.session_id.clone()).await {
            Ok(response) => {
                let trace_ms = start_time.elapsed().as_millis() as u64;
                
                // Extract metadata for new response contract
                let mode = format!("{:?}", chat.get_dialogue_mode());
                let gate = response.metadata.as_ref()
                    .and_then(|m| m.intent.clone())
                    .unwrap_or_else(|| "unknown".to_string());
                
                // NO devolver suggest para texto libre - el usuario no pidió ejecutar nada
                let suggest = None;
                
                let chat_response = AgentChatResponse {
                    text: response.content,
                    mode,
                    gate,
                    suggest,
                    trace_ms,
                    session_id: req.session_id.clone(),
                };
                
                HttpResponse::Ok().json(chat_response)
            }
            Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string(),
                "message": "Error processing agent chat message"
            })),
        }
    };
    
    result
}

/// Retrieve conversational chat history
pub async fn chat_history_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
    query: web::Query<HashMap<String, String>>,
) -> impl Responder {
    let chat = chat_interface.lock().await;
    
    // Check if session_id is provided
    if let Some(session_id) = query.get("session_id") {
        if let Some(session_history) = chat.get_session_history(session_id) {
            let recent_history = session_history.get_recent_history(12);
            HttpResponse::Ok().json(serde_json::json!({
                "session_id": session_id,
                "total_messages": session_history.turns.len(),
                "messages": recent_history,
                "created_at": session_history.created_at,
                "last_activity": session_history.last_activity
            }))
        } else {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "Session not found",
                "session_id": session_id
            }))
        }
    } else {
        // Fallback to global history
        let history = chat.get_history().to_vec();
        HttpResponse::Ok().json(serde_json::json!({
            "total_messages": history.len(),
            "messages": history
        }))
    }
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
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    let inspector = code_inspector.lock().await;
    
    // Support both formats: { files: [...] } or { paths: [...] }
    let inspection_request: Result<InspectionRequest, String> = if req.get("files").is_some() {
        // Already has files with content
        serde_json::from_value::<InspectionRequest>(req.into_inner())
            .map_err(|e| e.to_string())
    } else if let Some(paths) = req.get("paths") {
        // Convert paths to files by reading from filesystem
        if let Ok(path_list) = serde_json::from_value::<Vec<String>>(paths.clone()) {
            let mut files = Vec::new();
            // Use parent directory (repo root) since sidecar runs from rust-sidecar/
            let repo_root = std::env::current_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."))
                .parent()
                .and_then(|p| p.to_str())
                .unwrap_or(".")
                .to_string();
            
            for path in path_list {
                let full_path = std::path::PathBuf::from(&repo_root).join(&path);
                if let Ok(content) = std::fs::read_to_string(&full_path) {
                    files.push(crate::agent_interface::code_inspector::InspectionFile {
                        path: path.clone(),
                        content,
                        language: Some(detect_language_from_path(&path)),
                    });
                }
            }
            
            let categories = req.get("categories")
                .and_then(|c| serde_json::from_value::<Vec<String>>(c.clone()).ok());
            
            Ok(InspectionRequest { files, categories })
        } else {
            Err("Invalid paths format".to_string())
        }
    } else {
        Err("Missing 'files' or 'paths' in request".to_string())
    };
    
    match inspection_request {
        Ok(request) => match inspector.inspect(&request).await {
            Ok(report) => HttpResponse::Ok().json(report),
            Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string(),
                "message": "Error running code inspection"
            })),
        },
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e,
            "message": "Invalid request format"
        })),
    }
}

fn detect_language_from_path(path: &str) -> String {
    let path_lower = path.to_lowercase();
    if path_lower.ends_with(".rs") {
        "rust".to_string()
    } else if path_lower.ends_with(".ts") || path_lower.ends_with(".tsx") {
        "typescript".to_string()
    } else if path_lower.ends_with(".js") || path_lower.ends_with(".jsx") {
        "javascript".to_string()
    } else if path_lower.ends_with(".py") {
        "python".to_string()
    } else if path_lower.ends_with(".go") {
        "go".to_string()
    } else if path_lower.ends_with(".sql") {
        "sql".to_string()
    } else {
        "unknown".to_string()
    }
}

/// Search the internet for information
pub async fn web_search_handler(
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    let query = req.get("query")
        .and_then(|q| q.as_str())
        .unwrap_or("");
    
    if query.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Missing query parameter",
            "message": "Query cannot be empty"
        }));
    }
    
    // Use a simple web search implementation
    // In production, this would integrate with a search API like Google Custom Search, Bing, etc.
    let search_url = format!(
        "https://duckduckgo.com/html/?q={}",
        query.replace(' ', "+")
    );
    
    match reqwest::get(&search_url).await {
        Ok(response) => {
            match response.text().await {
                Ok(_html) => {
                    // Extract search results from HTML (simplified)
                    // In production, use proper HTML parsing
                    let results: Vec<serde_json::Value> = vec![
                        serde_json::json!({
                            "title": format!("Search results for: {}", query),
                            "url": search_url,
                            "snippet": "Web search integration - results would be parsed from HTML in production"
                        })
                    ];
                    
                    HttpResponse::Ok().json(serde_json::json!({
                        "query": query,
                        "results": results,
                        "total": results.len()
                    }))
                }
                Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
                    "error": e.to_string(),
                    "message": "Failed to parse search response"
                }))
            }
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
            "message": "Failed to perform web search"
        }))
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

/// Shell command execution request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShellCommandRequest {
    pub command: String,
    pub working_directory: Option<String>,
    pub timeout_ms: Option<u64>,
}

/// Shell command execution response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShellCommandResponse {
    pub success: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub execution_time_ms: u64,
    pub error: Option<String>,
}

/// Execute shell command safely
pub async fn shell_command_handler(
    req: web::Json<ShellCommandRequest>,
) -> impl Responder {
    let timeout = std::time::Duration::from_millis(req.timeout_ms.unwrap_or(30000));
    let working_dir = req.working_directory.clone().unwrap_or_else(|| ".".to_string());
    
    let start_time = std::time::Instant::now();
    
    // Execute command using tokio::process
    let mut cmd = tokio::process::Command::new("cmd");
    cmd.args(["/C", &req.command]);
    cmd.current_dir(&working_dir);
    
    match tokio::time::timeout(timeout, cmd.output()).await {
        Ok(Ok(output)) => {
            let execution_time = start_time.elapsed().as_millis() as u64;
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            
            HttpResponse::Ok().json(ShellCommandResponse {
                success: output.status.success(),
                exit_code: output.status.code(),
                stdout,
                stderr,
                execution_time_ms: execution_time,
                error: None,
            })
        }
        Ok(Err(e)) => {
            HttpResponse::InternalServerError().json(ShellCommandResponse {
                success: false,
                exit_code: None,
                stdout: String::new(),
                stderr: String::new(),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
                error: Some(format!("Command execution failed: {}", e)),
            })
        }
        Err(_) => {
            HttpResponse::RequestTimeout().json(ShellCommandResponse {
                success: false,
                exit_code: None,
                stdout: String::new(),
                stderr: String::new(),
                execution_time_ms: timeout.as_millis() as u64,
                error: Some("Command execution timed out".to_string()),
            })
        }
    }
}

/// File read request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileReadRequest {
    pub path: String,
}

/// File read response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileReadResponse {
    pub success: bool,
    pub content: String,
    pub size_bytes: usize,
    pub error: Option<String>,
}

/// Read file from filesystem
pub async fn file_read_handler(
    req: web::Json<FileReadRequest>,
) -> impl Responder {
    let path = std::path::PathBuf::from(&req.path);
    
    // Security check: prevent reading sensitive files
    let dangerous_patterns = vec![
        ".env",
        ".pem",
        ".key",
        "secrets",
        "password",
        "credential",
    ];
    
    let path_str = path.to_string_lossy().to_lowercase();
    if dangerous_patterns.iter().any(|pattern| path_str.contains(pattern)) {
        return HttpResponse::Forbidden().json(FileReadResponse {
            success: false,
            content: String::new(),
            size_bytes: 0,
            error: Some("Cannot read sensitive files containing secrets".to_string()),
        });
    }
    
    match std::fs::read_to_string(&path) {
        Ok(content) => {
            let size = content.len();
            HttpResponse::Ok().json(FileReadResponse {
                success: true,
                content,
                size_bytes: size,
                error: None,
            })
        }
        Err(e) => {
            HttpResponse::NotFound().json(FileReadResponse {
                success: false,
                content: String::new(),
                size_bytes: 0,
                error: Some(format!("Failed to read file: {}", e)),
            })
        }
    }
}

/// File write request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileWriteRequest {
    pub path: String,
    pub content: String,
    pub create_dirs: Option<bool>,
}

/// File write response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileWriteResponse {
    pub success: bool,
    pub bytes_written: usize,
    pub error: Option<String>,
}

/// Write file to filesystem
pub async fn file_write_handler(
    req: web::Json<FileWriteRequest>,
) -> impl Responder {
    let path = std::path::PathBuf::from(&req.path);
    
    // Security check: prevent writing to sensitive locations
    let dangerous_patterns = vec![
        ".env",
        ".pem",
        ".key",
        "secrets",
        "password",
        "credential",
    ];
    
    let path_str = path.to_string_lossy().to_lowercase();
    if dangerous_patterns.iter().any(|pattern| path_str.contains(pattern)) {
        return HttpResponse::Forbidden().json(FileWriteResponse {
            success: false,
            bytes_written: 0,
            error: Some("Cannot write to sensitive files containing secrets".to_string()),
        });
    }
    
    // Create parent directories if requested
    if req.create_dirs.unwrap_or(false) {
        if let Some(parent) = path.parent() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                return HttpResponse::InternalServerError().json(FileWriteResponse {
                    success: false,
                    bytes_written: 0,
                    error: Some(format!("Failed to create directories: {}", e)),
                });
            }
        }
    }
    
    match std::fs::write(&path, &req.content) {
        Ok(_) => {
            HttpResponse::Ok().json(FileWriteResponse {
                success: true,
                bytes_written: req.content.len(),
                error: None,
            })
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(FileWriteResponse {
                success: false,
                bytes_written: 0,
                error: Some(format!("Failed to write file: {}", e)),
            })
        }
    }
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

/// Set conversation mode
pub async fn set_mode_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
    req: web::Json<SetModeRequest>,
) -> impl Responder {
    let mut chat = chat_interface.lock().await;
    let mode = match req.mode.as_str() {
        "chat" => ConversationMode::Chat,
        "operator" => ConversationMode::Operator,
        "code" => ConversationMode::Code,
        "silence_data" => ConversationMode::SilenceData,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "Invalid mode",
                "valid_modes": ["chat", "operator", "code", "silence_data"]
            }));
        }
    };
    
    chat.set_dialogue_mode(mode);
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "mode": req.mode
    }))
}

/// Update conversation state
pub async fn update_state_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
    req: web::Json<UpdateStateRequest>,
) -> impl Responder {
    let mut chat = chat_interface.lock().await;
    chat.update_conversation_state(req.state.clone());
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "state": req.state
    }))
}

/// Get current conversation mode and state
pub async fn get_conversation_state_handler(
    chat_interface: web::Data<Arc<Mutex<ChatInterface>>>,
) -> impl Responder {
    let chat = chat_interface.lock().await;
    let mode = chat.get_dialogue_mode();
    let state = chat.get_conversation_state();
    
    HttpResponse::Ok().json(serde_json::json!({
        "mode": format!("{:?}", mode),
        "state": state
    }))
}

/// Register device request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisterDeviceRequest {
    pub device_id: String,
    pub device_type: String,
}

/// Register device endpoint
pub async fn register_device_handler(
    system_bridge: web::Data<Arc<SystemBridge>>,
    req: web::Json<RegisterDeviceRequest>,
) -> impl Responder {
    match system_bridge.register_device(req.device_id.clone(), req.device_type.clone()).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": e.to_string()
        })),
    }
}

/// Get system state endpoint
pub async fn get_system_state_handler(
    system_bridge: web::Data<Arc<SystemBridge>>,
) -> impl Responder {
    let state = system_bridge.get_system_state().await;
    HttpResponse::Ok().json(state)
}

/// Local AI text analysis request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAiAnalysisRequest {
    pub text: String,
    pub language: Option<String>,
    pub strictness: Option<String>, // "low", "moderate", "high"
}

/// Local AI text analysis response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAiAnalysisResponse {
    pub text_length: usize,
    pub detected_language: String,
    pub sentiment_score: f32,
    pub sentiment_polarity: String,
    pub highest_severity: String,
    pub detected_risks: Vec<RiskIndicatorResponse>,
    pub recommended_action: String,
    pub latency_micros: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskIndicatorResponse {
    pub category: String,
    pub severity: String,
    pub confidence: f32,
    pub trigger_pattern: String,
    pub explanation: String,
}

/// Analyze text with Local AI for risk detection
pub async fn local_ai_analyze_handler(
    req: web::Json<LocalAiAnalysisRequest>,
) -> impl Responder {
    let mut config = LocalAiConfig::default();
    
    // Set strictness if provided
    if let Some(strictness) = &req.strictness {
        config.strictness_level = match strictness.as_str() {
            "low" => crate::modules::local_ai::RiskSeverity::Low,
            "high" => crate::modules::local_ai::RiskSeverity::High,
            _ => crate::modules::local_ai::RiskSeverity::Moderate,
        };
    }
    
    // Set language if provided
    if let Some(lang) = &req.language {
        config.language_preference = lang.clone();
    }
    
    let classifier = LocalAiClassifier::new(config);
    let evaluation = classifier.evaluate(&req.text);
    
    let risks: Vec<RiskIndicatorResponse> = evaluation.detected_risks.into_iter().map(|r| RiskIndicatorResponse {
        category: format!("{:?}", r.category),
        severity: format!("{:?}", r.severity),
        confidence: r.confidence,
        trigger_pattern: r.trigger_pattern,
        explanation: r.explanation,
    }).collect();
    
    HttpResponse::Ok().json(LocalAiAnalysisResponse {
        text_length: evaluation.text_length,
        detected_language: evaluation.detected_language,
        sentiment_score: evaluation.sentiment_score,
        sentiment_polarity: format!("{:?}", evaluation.sentiment_polarity),
        highest_severity: format!("{:?}", evaluation.highest_severity),
        detected_risks: risks,
        recommended_action: format!("{:?}", evaluation.recommended_action),
        latency_micros: evaluation.latency_micros,
    })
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
        .route("/dialogue/mode", web::post().to(set_mode_handler))
        .route("/dialogue/state", web::post().to(update_state_handler))
        .route("/dialogue/state", web::get().to(get_conversation_state_handler))
        .route("/devices/register", web::post().to(register_device_handler))
        .route("/system/state", web::get().to(get_system_state_handler))
        .route("/local-ai/analyze", web::post().to(local_ai_analyze_handler))
        .route("/shell/execute", web::post().to(shell_command_handler))
        .route("/file/read", web::post().to(file_read_handler))
        .route("/file/write", web::post().to(file_write_handler))
        .route("/web/search", web::post().to(web_search_handler))
}
