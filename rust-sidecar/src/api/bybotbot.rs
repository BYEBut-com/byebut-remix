//! ByBotBot API Routes
//!
//! Endpoints para controlar el agente autónomo ByBotBot:
//! - POST /api/v1/bybotbot/activate - Activar agente
//! - POST /api/v1/bybotbot/deactivate - Desactivar agente
//! - GET /api/v1/bybotbot/status - Estado del agente
//! - POST /api/v1/bybotbot/tasks - Crear tarea
//! - GET /api/v1/bybotbot/tasks - Listar tareas
//! - GET /api/v1/bybotbot/tasks/:id - Obtener tarea
//! - POST /api/v1/bybotbot/tasks/:id/approve - Aprobar tarea
//! - POST /api/v1/bybotbot/tasks/:id/reject - Rechazar tarea
//! - POST /api/v1/bybotbot/tasks/:id/cancel - Cancelar tarea
//! - GET /api/v1/bybotbot/memory - Memoria reciente
//! - GET /api/v1/bybotbot/memory/search - Buscar en memoria
//! - GET /api/v1/bybotbot/stats - Estadísticas del agente

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use crate::autonomous::bybotbot::{
    ByBotBotRuntime, ByBotBotConfig,
};
use crate::autonomous::bybotbot::task_orchestrator::{TaskConfig, TaskType, TaskPriority};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivateRequest {
    #[serde(default)]
    pub config: Option<ByBotBotConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskRequest {
    pub task_type: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub priority: String, // "low", "medium", "high", "critical"
    #[serde(default)]
    pub config: serde_json::Value,
    #[serde(default)]
    pub scheduled_at: Option<String>, // ISO 8601 datetime
    #[serde(default)]
    pub requires_approval: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApproveTaskRequest {
    pub approved: bool,
    #[serde(default)]
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemorySearchRequest {
    pub query: String,
    #[serde(default)]
    pub limit: Option<usize>,
}

// ============================================================================
// HANDLERS
// ============================================================================

/// POST /api/v1/bybotbot/activate
/// Activar el agente ByBotBot
pub async fn activate_handler(
    req: web::Json<ActivateRequest>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    tracing::info!("[ByBotBot API] Solicitud de activación");

    let _config = req.config.clone().unwrap_or_default();

    // Nota: El runtime ya debería estar inicializado en main.rs
    // Aquí solo activamos el estado

    match runtime.activate().await {
        Ok(_) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "message": "Agent activated",
                "agent_status": "active"
            }))
        }
        Err(e) => {
            tracing::error!("[ByBotBot API] Error activando agente: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// POST /api/v1/bybotbot/deactivate
/// Desactivar el agente ByBotBot
pub async fn deactivate_handler(
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    tracing::info!("[ByBotBot API] Solicitud de desactivación");

    match runtime.deactivate().await {
        Ok(_) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "message": "Agent deactivated",
                "agent_status": "inactive"
            }))
        }
        Err(e) => {
            tracing::error!("[ByBotBot API] Error desactivando agente: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// GET /api/v1/bybotbot/status
/// Obtener estado del agente
pub async fn status_handler(
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let status = runtime.get_status().await;
    let state = runtime.get_state().await;

    HttpResponse::Ok().json(serde_json::json!({
        "agent_status": format!("{:?}", status),
        "uptime_seconds": state.uptime_seconds,
        "tasks_completed": state.tasks_completed,
        "tasks_failed": state.tasks_failed,
        "last_activity": state.last_activity.to_rfc3339(),
        "started_at": state.started_at.to_rfc3339(),
    }))
}

/// POST /api/v1/bybotbot/tasks
/// Crear una nueva tarea
pub async fn create_task_handler(
    req: web::Json<TaskRequest>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    tracing::info!("[ByBotBot API] Creando tarea: {}", req.title);

    // Parsear task_type
    let task_type = match req.task_type.as_str() {
        "github_investigation" => TaskType::GithubInvestigation,
        "notion_update" => TaskType::NotionUpdate,
        "gmail_outreach" => TaskType::GmailOutreach,
        "twitter_research" => TaskType::TwitterResearch,
        "slack_notification" => TaskType::SlackNotification,
        "schedule_execution" => TaskType::ScheduleExecution,
        "autonomous_agent_coordination" => TaskType::AutonomousAgentCoordination,
        _ => TaskType::Generic,
    };

    // Parsear priority
    let priority = match req.priority.as_str() {
        "low" => TaskPriority::Low,
        "medium" => TaskPriority::Medium,
        "high" => TaskPriority::High,
        "critical" => TaskPriority::Critical,
        _ => TaskPriority::Medium,
    };

    // Parsear scheduled_at si existe
    let scheduled_at = req.scheduled_at.as_ref().and_then(|s| {
        chrono::DateTime::parse_from_rfc3339(s)
            .ok()
            .map(|dt| dt.with_timezone(&chrono::Utc))
    });

    let config = TaskConfig {
        task_type,
        title: req.title.clone(),
        description: req.description.clone(),
        priority,
        config: req.config.clone(),
        scheduled_at,
        requires_approval: req.requires_approval,
    };

    match runtime.create_task(config).await {
        Ok(task_id) => {
            HttpResponse::Created().json(serde_json::json!({
                "status": "success",
                "task_id": task_id,
                "message": "Task created"
            }))
        }
        Err(e) => {
            tracing::error!("[ByBotBot API] Error creando tarea: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// GET /api/v1/bybotbot/tasks
/// Listar todas las tareas
pub async fn list_tasks_handler(
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let tasks = runtime.list_tasks().await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "tasks": tasks,
        "count": tasks.len()
    }))
}

/// GET /api/v1/bybotbot/tasks/:id
/// Obtener una tarea específica
pub async fn get_task_handler(
    path: web::Path<String>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let task_id = path.into_inner();

    match runtime.get_task(&task_id).await {
        Some(task) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "task": task
            }))
        }
        None => {
            HttpResponse::NotFound().json(serde_json::json!({
                "status": "error",
                "message": "Task not found"
            }))
        }
    }
}

/// POST /api/v1/bybotbot/tasks/:id/approve
/// Aprobar una tarea (semi-autónomo)
pub async fn approve_task_handler(
    path: web::Path<String>,
    req: web::Json<ApproveTaskRequest>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let task_id = path.into_inner();

    if req.approved {
        match runtime.approve_task(&task_id).await {
            Ok(_) => {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "success",
                    "message": "Task approved",
                    "task_id": task_id
                }))
            }
            Err(e) => {
                HttpResponse::BadRequest().json(serde_json::json!({
                    "status": "error",
                    "message": e
                }))
            }
        }
    } else {
        let reason = req.reason.clone().unwrap_or_else(|| "User rejected".to_string());
        match runtime.reject_task(&task_id, reason).await {
            Ok(_) => {
                HttpResponse::Ok().json(serde_json::json!({
                    "status": "success",
                    "message": "Task rejected",
                    "task_id": task_id
                }))
            }
            Err(e) => {
                HttpResponse::BadRequest().json(serde_json::json!({
                    "status": "error",
                    "message": e
                }))
            }
        }
    }
}

/// POST /api/v1/bybotbot/tasks/:id/cancel
/// Cancelar una tarea
pub async fn cancel_task_handler(
    path: web::Path<String>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let task_id = path.into_inner();

    match runtime.cancel_task(&task_id).await {
        Ok(_) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "message": "Task cancelled",
                "task_id": task_id
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// GET /api/v1/bybotbot/memory
/// Obtener memoria reciente
pub async fn get_memory_handler(
    query: web::Query<std::collections::HashMap<String, String>>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let limit: usize = query.get("limit")
        .and_then(|s| s.parse().ok())
        .unwrap_or(50);

    match runtime.get_recent_memory(limit).await {
        Ok(memory) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "memory": memory,
                "count": memory.len()
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// GET /api/v1/bybotbot/memory/search
/// Buscar en memoria
pub async fn search_memory_handler(
    query: web::Query<MemorySearchRequest>,
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let limit = query.limit.unwrap_or(50);

    match runtime.search_memory(&query.query, limit).await {
        Ok(memory) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "memory": memory,
                "count": memory.len(),
                "query": query.query
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// GET /api/v1/bybotbot/stats
/// Obtener estadísticas del agente
pub async fn stats_handler(
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    let task_stats = runtime.get_task_stats().await;

    let memory_stats = match runtime.get_memory_stats().await {
        Ok(stats) => stats,
        Err(e) => {
            tracing::error!("[ByBotBot API] Error obteniendo stats de memoria: {}", e);
            serde_json::json!({"error": e})
        }
    };

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "task_stats": task_stats,
        "memory_stats": memory_stats
    }))
}

/// POST /api/v1/bybotbot/execute-next
/// Ejecutar la siguiente tarea pendiente (manual trigger)
pub async fn execute_next_handler(
    runtime: web::Data<Arc<ByBotBotRuntime>>,
) -> HttpResponse {
    tracing::info!("[ByBotBot API] Ejecutando siguiente tarea");

    match runtime.execute_next_task().await {
        Ok(Some(task_id)) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "message": "Task executed",
                "task_id": task_id
            }))
        }
        Ok(None) => {
            HttpResponse::Ok().json(serde_json::json!({
                "status": "success",
                "message": "No pending tasks"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "message": e
            }))
        }
    }
}

/// Configure ByBotBot routes
pub fn configure_bybotbot_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/activate", web::post().to(activate_handler))
        .route("/deactivate", web::post().to(deactivate_handler))
        .route("/status", web::get().to(status_handler))
        .route("/tasks", web::post().to(create_task_handler))
        .route("/tasks", web::get().to(list_tasks_handler))
        .route("/tasks/{id}", web::get().to(get_task_handler))
        .route("/tasks/{id}/approve", web::post().to(approve_task_handler))
        .route("/tasks/{id}/reject", web::post().to(approve_task_handler))
        .route("/tasks/{id}/cancel", web::post().to(cancel_task_handler))
        .route("/memory", web::get().to(get_memory_handler))
        .route("/memory/search", web::get().to(search_memory_handler))
        .route("/stats", web::get().to(stats_handler))
        .route("/execute-next", web::post().to(execute_next_handler));
}
