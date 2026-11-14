//! Collaboration API
//!
//! REST API endpoints for multi-user collaboration:
//! - Create collaboration sessions
//! - Join/leave sessions
//! - Send messages to sessions
//! - Manage shared tasks
//! - Get collaboration statistics

use crate::collaboration::multi_user::{MessageType, TaskStatus};
use crate::collaboration::{
    CollaborationSession, CollaborationStatistics, MultiUserCollaborationManager,
};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Request to create collaboration session
#[derive(Debug, Deserialize)]
pub struct CreateSessionRequest {
    pub user_id: String,
    pub username: String,
    pub project_focus: String,
}

/// Response with session ID
#[derive(Debug, Serialize)]
pub struct CreateSessionResponse {
    pub success: bool,
    pub session_id: Option<String>,
    pub message: String,
}

/// Request to join session
#[derive(Debug, Deserialize)]
pub struct JoinSessionRequest {
    pub user_id: String,
    pub username: String,
}

/// Response for join operation
#[derive(Debug, Serialize)]
pub struct JoinSessionResponse {
    pub success: bool,
    pub message: String,
}

/// Request to send message
#[derive(Debug, Deserialize)]
pub struct SendMessageRequest {
    pub user_id: String,
    pub content: String,
    pub message_type: String, // "Text", "BrainResponse", etc.
}

/// Response with message
#[derive(Debug, Serialize)]
pub struct SendMessageResponse {
    pub success: bool,
    pub message: Option<serde_json::Value>,
    pub response_message: Option<serde_json::Value>,
}

/// Request to add reaction
#[derive(Debug, Deserialize)]
pub struct AddReactionRequest {
    pub user_id: String,
    pub emoji: String,
}

/// Response for reaction
#[derive(Debug, Serialize)]
pub struct AddReactionResponse {
    pub success: bool,
    pub message: String,
}

/// Request to create task
#[derive(Debug, Deserialize)]
pub struct CreateTaskRequest {
    pub user_id: String,
    pub title: String,
    pub description: String,
    pub assigned_to: Vec<String>,
    pub due_date: Option<String>,
}

/// Response with task ID
#[derive(Debug, Serialize)]
pub struct CreateTaskResponse {
    pub success: bool,
    pub task_id: Option<String>,
    pub message: String,
}

/// Request to update task status
#[derive(Debug, Deserialize)]
pub struct UpdateTaskStatusRequest {
    pub user_id: String,
    pub status: String, // "Pending", "InProgress", "Completed", etc.
}

/// Response for task update
#[derive(Debug, Serialize)]
pub struct UpdateTaskStatusResponse {
    pub success: bool,
    pub message: String,
}

/// Response with session details
#[derive(Debug, Serialize)]
pub struct GetSessionResponse {
    pub success: bool,
    pub session: Option<CollaborationSession>,
    pub message: String,
}

/// Response with user sessions
#[derive(Debug, Serialize)]
pub struct GetUserSessionsResponse {
    pub success: bool,
    pub sessions: Vec<CollaborationSession>,
    pub total_count: usize,
}

/// Response with collaboration statistics
#[derive(Debug, Serialize)]
pub struct CollaborationStatisticsResponse {
    pub success: bool,
    pub statistics: CollaborationStatistics,
}

/// Collaboration API handler
pub struct CollaborationApiHandler {
    collaboration_manager: Arc<RwLock<Option<Arc<MultiUserCollaborationManager>>>>,
}

impl CollaborationApiHandler {
    pub fn new(
        collaboration_manager: Arc<RwLock<Option<Arc<MultiUserCollaborationManager>>>>,
    ) -> Self {
        Self {
            collaboration_manager,
        }
    }

    /// Check if collaboration manager is available
    async fn check_manager_available(&self) -> Option<Arc<MultiUserCollaborationManager>> {
        let manager_guard = self.collaboration_manager.read().await;
        manager_guard.as_ref().cloned()
    }
}

/// Create collaboration session
pub async fn create_session(
    handler: web::Data<CollaborationApiHandler>,
    req: web::Json<CreateSessionRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };

    let result = manager
        .create_session(
            req.user_id.clone(),
            req.username.clone(),
            req.project_focus.clone(),
        )
        .await;

    match result {
        Ok(session_id) => Ok(HttpResponse::Ok().json(CreateSessionResponse {
            success: true,
            session_id: Some(session_id),
            message: "Collaboration session created successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(CreateSessionResponse {
                success: false,
                session_id: None,
                message: format!("Session creation error: {}", e),
            }),
        ),
    }
}

/// Join collaboration session
pub async fn join_session(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<String>,
    req: web::Json<JoinSessionRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let session_id = path.into_inner();

    let result = manager
        .join_session(
            session_id.clone(),
            req.user_id.clone(),
            req.username.clone(),
        )
        .await;

    match result {
        Ok(_) => Ok(HttpResponse::Ok().json(JoinSessionResponse {
            success: true,
            message: "Joined session successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(JoinSessionResponse {
                success: false,
                message: format!("Join session error: {}", e),
            }),
        ),
    }
}

/// Send message to session
pub async fn send_message(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<String>,
    req: web::Json<SendMessageRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let session_id = path.into_inner();

    // Parse message type
    let message_type = match req.message_type.as_str() {
        "Text" => MessageType::Text,
        "BrainResponse" => MessageType::BrainResponse,
        "TaskAssignment" => MessageType::TaskAssignment,
        "ValidationRequest" => MessageType::ValidationRequest,
        "SystemNotification" => MessageType::SystemNotification,
        _ => MessageType::Text,
    };

    let result = manager
        .send_message(
            session_id.clone(),
            req.user_id.clone(),
            req.content.clone(),
            message_type,
        )
        .await;

    match result {
        Ok(message) => Ok(HttpResponse::Ok().json(SendMessageResponse {
            success: true,
            message: Some(serde_json::to_value(&message).unwrap_or_default()),
            response_message: None,
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(SendMessageResponse {
                success: false,
                message: None,
                response_message: None,
            }),
        ),
    }
}

/// Add reaction to message
pub async fn add_reaction(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<(String, String)>, // (session_id, message_id)
    req: web::Json<AddReactionRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let (session_id, message_id) = path.into_inner();

    let result = manager
        .add_reaction(
            session_id.clone(),
            message_id.clone(),
            req.user_id.clone(),
            req.emoji.clone(),
        )
        .await;

    match result {
        Ok(_) => Ok(HttpResponse::Ok().json(AddReactionResponse {
            success: true,
            message: "Reaction added successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(AddReactionResponse {
                success: false,
                message: format!("Add reaction error: {}", e),
            }),
        ),
    }
}

/// Create shared task
pub async fn create_task(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<String>,
    req: web::Json<CreateTaskRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let session_id = path.into_inner();

    let result = manager
        .create_task(
            session_id.clone(),
            req.user_id.clone(),
            req.title.clone(),
            req.description.clone(),
            req.assigned_to.clone(),
            req.due_date.clone(),
        )
        .await;

    match result {
        Ok(task_id) => Ok(HttpResponse::Ok().json(CreateTaskResponse {
            success: true,
            task_id: Some(task_id),
            message: "Task created successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(CreateTaskResponse {
                success: false,
                task_id: None,
                message: format!("Task creation error: {}", e),
            }),
        ),
    }
}

/// Update task status
pub async fn update_task_status(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<(String, String)>, // (session_id, task_id)
    req: web::Json<UpdateTaskStatusRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let (session_id, task_id) = path.into_inner();

    // Parse status
    let status = match req.status.as_str() {
        "Pending" => TaskStatus::Pending,
        "InProgress" => TaskStatus::InProgress,
        "Completed" => TaskStatus::Completed,
        "Blocked" => TaskStatus::Blocked,
        "Cancelled" => TaskStatus::Cancelled,
        _ => TaskStatus::Pending,
    };

    let result = manager
        .update_task_status(
            session_id.clone(),
            task_id.clone(),
            req.user_id.clone(),
            status,
        )
        .await;

    match result {
        Ok(_) => Ok(HttpResponse::Ok().json(UpdateTaskStatusResponse {
            success: true,
            message: "Task status updated successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(UpdateTaskStatusResponse {
                success: false,
                message: format!("Task status update error: {}", e),
            }),
        ),
    }
}

/// Get session details
pub async fn get_session(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<String>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let session_id = path.into_inner();

    let session = manager.get_session(session_id.clone()).await;

    if let Some(session) = session {
        Ok(HttpResponse::Ok().json(GetSessionResponse {
            success: true,
            session: Some(session),
            message: "Session retrieved successfully".to_string(),
        }))
    } else {
        Ok(HttpResponse::NotFound().json(GetSessionResponse {
            success: false,
            session: None,
            message: "Session not found".to_string(),
        }))
    }
}

/// Get user's sessions
pub async fn get_user_sessions(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<String>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let user_id = path.into_inner();

    let sessions = manager.get_user_sessions(user_id.clone()).await;
    let total_count = sessions.len();

    Ok(HttpResponse::Ok().json(GetUserSessionsResponse {
        success: true,
        sessions,
        total_count,
    }))
}

/// Leave session
pub async fn leave_session(
    handler: web::Data<CollaborationApiHandler>,
    path: web::Path<(String, String)>, // (session_id, user_id)
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };
    let (session_id, user_id) = path.into_inner();

    let result = manager
        .leave_session(session_id.clone(), user_id.clone())
        .await;

    match result {
        Ok(_) => Ok(HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "message": "Left session successfully",
        }))),
        Err(e) => Ok(HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "message": format!("Leave session error: {}", e),
        }))),
    }
}

/// Get collaboration statistics
pub async fn get_statistics(
    handler: web::Data<CollaborationApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let manager =
        match handler.check_manager_available().await {
            Some(m) => m,
            None => return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Collaboration manager not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            }))),
        };

    let statistics = manager.get_statistics().await;

    Ok(HttpResponse::Ok().json(CollaborationStatisticsResponse {
        success: true,
        statistics,
    }))
}

/// Configure collaboration API routes
pub fn collaboration_routes() -> actix_web::Scope {
    web::scope("/collaboration")
        .route("/session/create", web::post().to(create_session))
        .route("/session/{session_id}/join", web::post().to(join_session))
        .route(
            "/session/{session_id}/message",
            web::post().to(send_message),
        )
        .route(
            "/session/{session_id}/message/{message_id}/reaction",
            web::post().to(add_reaction),
        )
        .route("/session/{session_id}/task", web::post().to(create_task))
        .route(
            "/session/{session_id}/task/{task_id}/status",
            web::post().to(update_task_status),
        )
        .route("/session/{session_id}", web::get().to(get_session))
        .route("/user/{user_id}/sessions", web::get().to(get_user_sessions))
        .route(
            "/session/{session_id}/leave/{user_id}",
            web::post().to(leave_session),
        )
        .route("/statistics", web::get().to(get_statistics))
}
