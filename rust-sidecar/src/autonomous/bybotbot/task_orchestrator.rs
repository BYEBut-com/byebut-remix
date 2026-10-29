//! Task Orchestrator - Orquestador de tareas autónomas
//!
//! Sistema que:
//! - Gestiona una cola de tareas para el agente
//! - Permite priorización de tareas
//! - Ejecuta tareas de forma concurrente con límites
//! - Mantiene estado de cada tarea
//! - Integra con los 7 motores de predicción para priorización

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{Mutex, Semaphore};
use tracing::{error, info};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TaskStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
    AwaitingApproval, // Para modo semi-autónomo
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum TaskPriority {
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TaskType {
    GithubInvestigation,
    NotionUpdate,
    GmailOutreach,
    TwitterResearch,
    SlackNotification,
    ScheduleExecution,
    AutonomousAgentCoordination,
    Generic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub task_type: TaskType,
    pub title: String,
    pub description: String,
    pub status: TaskStatus,
    pub priority: TaskPriority,
    pub config: serde_json::Value,
    pub result: Option<serde_json::Value>,
    pub error_message: Option<String>,
    pub created_at: DateTime<Utc>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub scheduled_at: Option<DateTime<Utc>>,
    pub prediction_id: Option<String>, // ID de predicción asociada
    pub requires_approval: bool,       // Para modo semi-autónomo
    pub approved: bool,                // Usuario aprobó la tarea
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskConfig {
    pub task_type: TaskType,
    pub title: String,
    pub description: String,
    pub priority: TaskPriority,
    pub config: serde_json::Value,
    pub scheduled_at: Option<DateTime<Utc>>,
    pub requires_approval: bool,
}

pub struct TaskOrchestrator {
    tasks: Arc<Mutex<HashMap<String, Task>>>,
    semaphore: Arc<Semaphore>,
}

impl TaskOrchestrator {
    /// Crear nuevo orquestador de tareas
    pub fn new(max_concurrent: usize) -> Self {
        Self {
            tasks: Arc::new(Mutex::new(HashMap::new())),
            semaphore: Arc::new(Semaphore::new(max_concurrent)),
        }
    }

    /// Crear una nueva tarea
    pub async fn create_task(&self, config: TaskConfig) -> Result<Task, String> {
        let task = Task {
            id: Uuid::new_v4().to_string(),
            task_type: config.task_type,
            title: config.title,
            description: config.description,
            status: if config.requires_approval {
                TaskStatus::AwaitingApproval
            } else {
                TaskStatus::Pending
            },
            priority: config.priority,
            config: config.config,
            result: None,
            error_message: None,
            created_at: Utc::now(),
            started_at: None,
            completed_at: None,
            scheduled_at: config.scheduled_at,
            prediction_id: None,
            requires_approval: config.requires_approval,
            approved: !config.requires_approval, // Si no requiere aprobación, se asume aprobada
        };

        let mut tasks = self.tasks.lock().await;
        tasks.insert(task.id.clone(), task.clone());

        info!(
            "[TaskOrchestrator] Tarea creada: {} ({})",
            task.id, task.title
        );
        Ok(task)
    }

    /// Obtener una tarea por ID
    pub async fn get_task(&self, task_id: &str) -> Option<Task> {
        let tasks = self.tasks.lock().await;
        tasks.get(task_id).cloned()
    }

    /// Listar todas las tareas
    pub async fn list_tasks(&self) -> Vec<Task> {
        let tasks = self.tasks.lock().await;
        tasks.values().cloned().collect()
    }

    /// Listar tareas por estado
    pub async fn list_tasks_by_status(&self, status: TaskStatus) -> Vec<Task> {
        let tasks = self.tasks.lock().await;
        tasks
            .values()
            .filter(|t| t.status == status)
            .cloned()
            .collect()
    }

    /// Listar tareas pendientes ordenadas por prioridad
    pub async fn list_pending_tasks(&self) -> Vec<Task> {
        let tasks = self.tasks.lock().await;
        let mut pending: Vec<Task> = tasks
            .values()
            .filter(|t| t.status == TaskStatus::Pending || t.status == TaskStatus::AwaitingApproval)
            .cloned()
            .collect();

        // Ordenar por prioridad (descendente) y luego por fecha de creación
        pending.sort_by(|a, b| {
            b.priority
                .cmp(&a.priority)
                .then_with(|| a.created_at.cmp(&b.created_at))
        });

        pending
    }

    /// Aprobar una tarea (para modo semi-autónomo)
    pub async fn approve_task(&self, task_id: &str) -> Result<(), String> {
        let mut tasks = self.tasks.lock().await;
        if let Some(task) = tasks.get_mut(task_id) {
            if task.requires_approval {
                task.approved = true;
                task.status = TaskStatus::Pending;
                info!("[TaskOrchestrator] Tarea aprobada: {}", task_id);
                Ok(())
            } else {
                Err("Task does not require approval".to_string())
            }
        } else {
            Err("Task not found".to_string())
        }
    }

    /// Rechazar una tarea (para modo semi-autónomo)
    pub async fn reject_task(&self, task_id: &str, reason: String) -> Result<(), String> {
        let mut tasks = self.tasks.lock().await;
        if let Some(task) = tasks.get_mut(task_id) {
            if task.requires_approval {
                task.status = TaskStatus::Cancelled;
                task.error_message = Some(reason.clone());
                task.completed_at = Some(Utc::now());
                info!(
                    "[TaskOrchestrator] Tarea rechazada: {} - {}",
                    task_id, reason
                );
                Ok(())
            } else {
                Err("Task does not require approval".to_string())
            }
        } else {
            Err("Task not found".to_string())
        }
    }

    /// Cancelar una tarea
    pub async fn cancel_task(&self, task_id: &str) -> Result<(), String> {
        let mut tasks = self.tasks.lock().await;
        if let Some(task) = tasks.get_mut(task_id) {
            if task.status == TaskStatus::Pending || task.status == TaskStatus::AwaitingApproval {
                task.status = TaskStatus::Cancelled;
                task.completed_at = Some(Utc::now());
                info!("[TaskOrchestrator] Tarea cancelada: {}", task_id);
                Ok(())
            } else {
                Err(format!("Cannot cancel task in status: {:?}", task.status))
            }
        } else {
            Err("Task not found".to_string())
        }
    }

    /// Actualizar estado de tarea
    pub async fn update_task_status(
        &self,
        task_id: &str,
        status: TaskStatus,
        result: Option<serde_json::Value>,
        error_message: Option<String>,
    ) -> Result<(), String> {
        let mut tasks = self.tasks.lock().await;
        if let Some(task) = tasks.get_mut(task_id) {
            task.status = status.clone();
            task.result = result;

            if status == TaskStatus::Failed {
                task.error_message = error_message;
                task.completed_at = Some(Utc::now());
            } else if status == TaskStatus::Completed {
                task.completed_at = Some(Utc::now());
            } else if status == TaskStatus::Running && task.started_at.is_none() {
                task.started_at = Some(Utc::now());
            }

            info!(
                "[TaskOrchestrator] Tarea actualizada: {} -> {:?}",
                task_id, status
            );
            Ok(())
        } else {
            Err("Task not found".to_string())
        }
    }

    /// Asociar predicción a tarea
    pub async fn associate_prediction(
        &self,
        task_id: &str,
        prediction_id: String,
    ) -> Result<(), String> {
        let mut tasks = self.tasks.lock().await;
        if let Some(task) = tasks.get_mut(task_id) {
            task.prediction_id = Some(prediction_id);
            Ok(())
        } else {
            Err("Task not found".to_string())
        }
    }

    /// Obtener siguiente tarea a ejecutar (basado en prioridad y aprobación)
    pub async fn get_next_task(&self) -> Option<Task> {
        let pending = self.list_pending_tasks().await;
        pending
            .into_iter()
            .find(|t| t.approved || !t.requires_approval)
    }

    /// Ejecutar una tarea (placeholder - implementación real vendrá en Fase 7)
    pub async fn execute_task(&self, task_id: &str) -> Result<serde_json::Value, String> {
        // Adquirir permiso del semáforo
        let _permit = self.semaphore.acquire().await.map_err(|e| {
            error!("[TaskOrchestrator] Failed to acquire semaphore: {}", e);
            "Failed to acquire execution permit".to_string()
        })?;

        let task = self.get_task(task_id).await.ok_or("Task not found")?;

        // Actualizar estado a running
        self.update_task_status(task_id, TaskStatus::Running, None, None)
            .await?;

        info!(
            "[TaskOrchestrator] Ejecutando tarea: {} ({})",
            task_id, task.title
        );

        // TODO: Implementación real de ejecución según TaskType
        // Por ahora, simulamos ejecución exitosa
        tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;

        let result = serde_json::json!({
            "status": "success",
            "message": "Task executed (placeholder)",
            "task_id": task_id
        });

        // Actualizar estado a completed
        self.update_task_status(task_id, TaskStatus::Completed, Some(result.clone()), None)
            .await?;

        Ok(result)
    }

    /// Limpiar tareas completadas antiguas
    pub async fn cleanup_old_tasks(&self, older_than_days: i64) -> usize {
        let cutoff = Utc::now() - chrono::Duration::days(older_than_days);
        let mut tasks = self.tasks.lock().await;

        let to_remove: Vec<String> = tasks
            .iter()
            .filter(|(_, t)| t.status == TaskStatus::Completed || t.status == TaskStatus::Cancelled)
            .filter(|(_, t)| t.completed_at.map(|dt| dt < cutoff).unwrap_or(false))
            .map(|(id, _)| id.clone())
            .collect();

        for id in &to_remove {
            tasks.remove(id);
        }

        let count = to_remove.len();
        if count > 0 {
            info!("[TaskOrchestrator] Limpiadas {} tareas antiguas", count);
        }

        count
    }

    /// Obtener estadísticas de tareas
    pub async fn get_stats(&self) -> TaskStats {
        let tasks = self.tasks.lock().await;
        let total = tasks.len();

        let pending = tasks
            .values()
            .filter(|t| t.status == TaskStatus::Pending)
            .count();
        let running = tasks
            .values()
            .filter(|t| t.status == TaskStatus::Running)
            .count();
        let completed = tasks
            .values()
            .filter(|t| t.status == TaskStatus::Completed)
            .count();
        let failed = tasks
            .values()
            .filter(|t| t.status == TaskStatus::Failed)
            .count();
        let awaiting_approval = tasks
            .values()
            .filter(|t| t.status == TaskStatus::AwaitingApproval)
            .count();

        TaskStats {
            total,
            pending,
            running,
            completed,
            failed,
            awaiting_approval,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskStats {
    pub total: usize,
    pub pending: usize,
    pub running: usize,
    pub completed: usize,
    pub failed: usize,
    pub awaiting_approval: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_task_creation() {
        let orchestrator = TaskOrchestrator::new(5);

        let config = TaskConfig {
            task_type: TaskType::Generic,
            title: "Test task".to_string(),
            description: "Test description".to_string(),
            priority: TaskPriority::Medium,
            config: serde_json::json!({}),
            scheduled_at: None,
            requires_approval: false,
        };

        let task = orchestrator.create_task(config).await.unwrap();
        assert_eq!(task.status, TaskStatus::Pending);
        assert!(!task.requires_approval);
    }

    #[tokio::test]
    async fn test_task_approval() {
        let orchestrator = TaskOrchestrator::new(5);

        let config = TaskConfig {
            task_type: TaskType::Generic,
            title: "Test task".to_string(),
            description: "Test description".to_string(),
            priority: TaskPriority::Medium,
            config: serde_json::json!({}),
            scheduled_at: None,
            requires_approval: true,
        };

        let task = orchestrator.create_task(config).await.unwrap();
        assert_eq!(task.status, TaskStatus::AwaitingApproval);
        assert!(!task.approved);

        orchestrator.approve_task(&task.id).await.unwrap();

        let updated = orchestrator.get_task(&task.id).await.unwrap();
        assert_eq!(updated.status, TaskStatus::Pending);
        assert!(updated.approved);
    }

    #[tokio::test]
    async fn test_task_priority_ordering() {
        let orchestrator = TaskOrchestrator::new(5);

        // Crear tareas con diferentes prioridades
        let _ = orchestrator
            .create_task(TaskConfig {
                task_type: TaskType::Generic,
                title: "Low priority".to_string(),
                description: "".to_string(),
                priority: TaskPriority::Low,
                config: serde_json::json!({}),
                scheduled_at: None,
                requires_approval: false,
            })
            .await;

        let _ = orchestrator
            .create_task(TaskConfig {
                task_type: TaskType::Generic,
                title: "High priority".to_string(),
                description: "".to_string(),
                priority: TaskPriority::High,
                config: serde_json::json!({}),
                scheduled_at: None,
                requires_approval: false,
            })
            .await;

        let pending = orchestrator.list_pending_tasks().await;
        assert_eq!(pending[0].priority, TaskPriority::High);
        assert_eq!(pending[1].priority, TaskPriority::Low);
    }
}
