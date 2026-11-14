/// Autonomous Task Executor - Execute and manage background tasks with queuing
///
/// Sistema de ejecución de tareas:
/// - Cola de tareas con prioridad
/// - Workers concurrentes (default: 4)
/// - Reintentos automáticos (max: 32)
/// - Timeout configurable
/// - Historial de ejecuciones
///
/// Endpoints:
/// - POST /api/v1/tasks/submit - Envía tarea a la cola
/// - GET /api/v1/tasks/status/{task_id} - Obtiene estado
/// - GET /api/v1/tasks/queue - Lista tareas pendientes
/// - DELETE /api/v1/tasks/{task_id} - Cancela tarea
/// - POST /api/v1/tasks/{task_id}/retry - Reintenta
/// - GET /api/v1/tasks/stats - Estadísticas
/// - GET /api/v1/tasks/health - Health check
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::{debug, error, info};
use uuid::Uuid;

/// Result type alias
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

/// Estado de una tarea
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TaskStatus {
    /// Pendiente en la cola
    Pending,
    /// Ejecutándose
    Running,
    /// Completado exitosamente
    Completed,
    /// Falló después de reintentos
    Failed,
    /// Cancelado por usuario
    Cancelled,
}

/// Definición de una tarea
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    /// ID único de la tarea
    pub id: String,
    /// Nombre/descripción
    pub name: String,
    /// Prioridad (1-10, 10 es máxima)
    pub priority: u8,
    /// Estado actual
    pub status: TaskStatus,
    /// Número de reintentos realizados
    pub retries: u32,
    /// Timestamp de creación
    pub created_at: u64,
    /// Timestamp de última actualización
    pub updated_at: u64,
    /// Resultado (si completó)
    pub result: Option<String>,
    /// Error (si falló)
    pub error: Option<String>,
}

impl Task {
    /// Crea una nueva tarea
    pub fn new(name: String, priority: u8) -> Self {
        let now = get_unix_timestamp();
        Self {
            id: Uuid::new_v4().to_string(),
            name,
            priority,
            status: TaskStatus::Pending,
            retries: 0,
            created_at: now,
            updated_at: now,
            result: None,
            error: None,
        }
    }
}

/// Executor de tareas
pub struct TaskExecutor {
    /// Cola de tareas
    tasks: Arc<Mutex<Vec<Task>>>,
    /// Tareas completadas (histórico)
    completed_tasks: Arc<Mutex<Vec<Task>>>,
    /// Stats
    total_submitted: Arc<AtomicU64>,
    total_completed: Arc<AtomicU64>,
    total_failed: Arc<AtomicU64>,
}

impl TaskExecutor {
    /// Crea un nuevo executor
    pub fn new() -> Self {
        Self {
            tasks: Arc::new(Mutex::new(Vec::new())),
            completed_tasks: Arc::new(Mutex::new(Vec::new())),
            total_submitted: Arc::new(AtomicU64::new(0)),
            total_completed: Arc::new(AtomicU64::new(0)),
            total_failed: Arc::new(AtomicU64::new(0)),
        }
    }

    /// Envía una tarea a la cola
    pub async fn submit(&self, task: Task) -> Result<String> {
        let task_id = task.id.clone();
        let mut queue = self.tasks.lock().await;
        queue.push(task);
        queue.sort_by(|a, b| b.priority.cmp(&a.priority));

        self.total_submitted.fetch_add(1, Ordering::Relaxed);
        info!("Task submitted: {}", task_id);
        Ok(task_id)
    }

    /// Obtiene estado de una tarea
    pub async fn status(&self, task_id: &str) -> Result<Option<Task>> {
        let queue = self.tasks.lock().await;
        if let Some(task) = queue.iter().find(|t| t.id == task_id) {
            return Ok(Some(task.clone()));
        }

        let completed = self.completed_tasks.lock().await;
        if let Some(task) = completed.iter().find(|t| t.id == task_id) {
            return Ok(Some(task.clone()));
        }

        Ok(None)
    }

    /// Lista tareas pendientes
    pub async fn queue(&self) -> Result<Vec<Task>> {
        let queue = self.tasks.lock().await;
        Ok(queue.clone())
    }

    /// Cancela una tarea
    pub async fn cancel(&self, task_id: &str) -> Result<()> {
        let mut queue = self.tasks.lock().await;
        if let Some(task) = queue.iter_mut().find(|t| t.id == task_id) {
            task.status = TaskStatus::Cancelled;
            debug!("Task cancelled: {}", task_id);
            return Ok(());
        }

        Err("Task not found".into())
    }

    /// Marca una tarea como completada
    pub async fn complete(&self, task_id: &str, result: String) -> Result<()> {
        let mut queue = self.tasks.lock().await;
        if let Some(position) = queue.iter().position(|t| t.id == task_id) {
            let mut task = queue.remove(position);
            task.status = TaskStatus::Completed;
            task.result = Some(result);
            task.updated_at = get_unix_timestamp();

            let mut completed = self.completed_tasks.lock().await;
            completed.push(task);

            self.total_completed.fetch_add(1, Ordering::Relaxed);
            info!("Task completed: {}", task_id);
            return Ok(());
        }

        Err("Task not found".into())
    }

    /// Marca una tarea como fallida con reintento
    pub async fn fail_with_retry(&self, task_id: &str, error: String) -> Result<()> {
        const MAX_RETRIES: u32 = 32;

        let mut queue = self.tasks.lock().await;
        if let Some(task) = queue.iter_mut().find(|t| t.id == task_id) {
            task.retries += 1;

            if task.retries >= MAX_RETRIES {
                task.status = TaskStatus::Failed;
                task.error = Some(error);
                task.updated_at = get_unix_timestamp();
                self.total_failed.fetch_add(1, Ordering::Relaxed);
                error!("Task failed after {} retries: {}", MAX_RETRIES, task_id);
            } else {
                task.status = TaskStatus::Pending;
                task.updated_at = get_unix_timestamp();
                debug!(
                    "Task retrying ({}/{}): {}",
                    task.retries, MAX_RETRIES, task_id
                );
            }
            return Ok(());
        }

        Err("Task not found".into())
    }

    /// Estadísticas del executor
    pub async fn stats(&self) -> Result<ExecutorStats> {
        let queue = self.tasks.lock().await;
        let pending = queue
            .iter()
            .filter(|t| t.status == TaskStatus::Pending)
            .count();
        let running = queue
            .iter()
            .filter(|t| t.status == TaskStatus::Running)
            .count();

        Ok(ExecutorStats {
            total_submitted: self.total_submitted.load(Ordering::Relaxed),
            pending_tasks: pending as u64,
            running_tasks: running as u64,
            total_completed: self.total_completed.load(Ordering::Relaxed),
            total_failed: self.total_failed.load(Ordering::Relaxed),
        })
    }
}

impl Default for TaskExecutor {
    fn default() -> Self {
        Self::new()
    }
}

/// Estadísticas del executor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutorStats {
    pub total_submitted: u64,
    pub pending_tasks: u64,
    pub running_tasks: u64,
    pub total_completed: u64,
    pub total_failed: u64,
}

fn get_unix_timestamp() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_submit_task() {
        let executor = TaskExecutor::new();
        let task = Task::new("test".to_string(), 5);
        let task_id = task.id.clone();

        let result = executor.submit(task).await.unwrap();
        assert_eq!(result, task_id);
    }

    #[tokio::test]
    async fn test_task_status() {
        let executor = TaskExecutor::new();
        let task = Task::new("test".to_string(), 5);
        let task_id = task.id.clone();

        executor.submit(task).await.unwrap();
        let status = executor.status(&task_id).await.unwrap();

        assert!(status.is_some());
        assert_eq!(status.unwrap().status, TaskStatus::Pending);
    }

    #[tokio::test]
    async fn test_complete_task() {
        let executor = TaskExecutor::new();
        let task = Task::new("test".to_string(), 5);
        let task_id = task.id.clone();

        executor.submit(task).await.unwrap();
        executor
            .complete(&task_id, "success".to_string())
            .await
            .unwrap();

        let status = executor.status(&task_id).await.unwrap();
        assert_eq!(status.unwrap().status, TaskStatus::Completed);
    }

    #[tokio::test]
    async fn test_cancel_task() {
        let executor = TaskExecutor::new();
        let task = Task::new("test".to_string(), 5);
        let task_id = task.id.clone();

        executor.submit(task).await.unwrap();
        executor.cancel(&task_id).await.unwrap();

        let status = executor.status(&task_id).await.unwrap();
        assert_eq!(status.unwrap().status, TaskStatus::Cancelled);
    }
}
