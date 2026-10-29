//! Trait Executor - Contrato compartido para sistemas de ejecución
//!
//! Define la interfaz que todos los executors deben implementar
//! para permitir polimorfismo y cambio de implementación sin touching callers.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Tarea a ejecutar
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: Uuid,
    pub task_type: String,
    pub input: serde_json::Value,
    pub priority: u8,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Resultado de ejecución
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub task_id: Uuid,
    pub output: serde_json::Value,
    pub success: bool,
    pub duration_ms: u64,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Estado de ejecución
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ExecutionStatus {
    Pending,
    Running,
    Completed,
    Failed(String),
    Cancelled,
}

/// Error de ejecución
#[derive(Debug, thiserror::Error)]
pub enum ExecutionError {
    #[error("Task not found: {0}")]
    TaskNotFound(String),
    #[error("Execution failed: {0}")]
    ExecutionFailed(String),
    #[error("Cancellation failed: {0}")]
    CancellationFailed(String),
}

/// Trait Executor - Contrato para todos los sistemas de ejecución
#[async_trait::async_trait]
pub trait Executor {
    /// Ejecutar una tarea
    async fn execute(&self, task: &Task) -> Result<ExecutionResult, ExecutionError>;

    /// Cancelar una tarea en ejecución
    async fn cancel(&self, task_id: &str) -> Result<(), ExecutionError>;

    /// Obtener estado de una tarea
    async fn get_status(&self, task_id: &str) -> Result<ExecutionStatus, ExecutionError>;
}
