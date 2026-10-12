//! ByBotBot Runtime - Core runtime del agente autónomo
//!
//! Sistema que:
//! - Coordina TaskOrchestrator y AgentMemory
//! - Gestiona el estado del agente (active/inactive)
//! - Proporciona API para control del agente
//! - Integra con los 7 motores de predicción (Fase 2)
//! - Se ejecuta en background como servicio

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::{error, info};

use super::memory::{AgentMemory, MemoryItem, MemoryType};
use super::task_orchestrator::{TaskConfig, TaskOrchestrator};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AgentStatus {
    Inactive,
    Active,
    Paused,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ByBotBotConfig {
    pub max_concurrent_tasks: usize,
    pub memory_db_path: String,
    pub task_timeout_seconds: u64,
    pub auto_cleanup_days: i64,
}

impl Default for ByBotBotConfig {
    fn default() -> Self {
        Self {
            max_concurrent_tasks: 5,
            memory_db_path: "./data/bybotbot_memory.db".to_string(),
            task_timeout_seconds: 3600,
            auto_cleanup_days: 7,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentState {
    pub status: AgentStatus,
    pub uptime_seconds: u64,
    pub tasks_completed: usize,
    pub tasks_failed: usize,
    pub last_activity: DateTime<Utc>,
    pub started_at: DateTime<Utc>,
}

pub struct ByBotBotRuntime {
    config: ByBotBotConfig,
    status: Arc<Mutex<AgentStatus>>,
    task_orchestrator: Arc<TaskOrchestrator>,
    memory: Arc<AgentMemory>,
    state: Arc<Mutex<AgentState>>,
}

impl ByBotBotRuntime {
    /// Crear nuevo runtime de ByBotBot
    pub async fn new(config: ByBotBotConfig) -> Result<Self, String> {
        info!("[ByBotBot] Inicializando runtime...");

        // Inicializar memoria
        let memory = Arc::new(
            AgentMemory::new(&config.memory_db_path)
                .await
                .map_err(|e| format!("Failed to initialize memory: {}", e))?,
        );

        // Inicializar orquestador de tareas
        let task_orchestrator = Arc::new(TaskOrchestrator::new(config.max_concurrent_tasks));

        // Estado inicial
        let state = AgentState {
            status: AgentStatus::Inactive,
            uptime_seconds: 0,
            tasks_completed: 0,
            tasks_failed: 0,
            last_activity: Utc::now(),
            started_at: Utc::now(),
        };

        info!("[ByBotBot] Runtime inicializado exitosamente");

        Ok(Self {
            config,
            status: Arc::new(Mutex::new(AgentStatus::Inactive)),
            task_orchestrator,
            memory,
            state: Arc::new(Mutex::new(state)),
        })
    }

    /// Activar el agente
    pub async fn activate(&self) -> Result<(), String> {
        let mut status = self.status.lock().await;
        *status = AgentStatus::Active;

        let mut state = self.state.lock().await;
        state.status = AgentStatus::Active;
        state.started_at = Utc::now();

        // Agregar a memoria
        let _ = self
            .memory
            .add(MemoryItem {
                id: uuid::Uuid::new_v4().to_string(),
                memory_type: MemoryType::Observation,
                content: "Agent activated".to_string(),
                timestamp: Utc::now(),
                metadata: serde_json::json!({}),
                source: "bybotbot_runtime".to_string(),
            })
            .await;

        info!("[ByBotBot] Agente activado");
        Ok(())
    }

    /// Desactivar el agente
    pub async fn deactivate(&self) -> Result<(), String> {
        let mut status = self.status.lock().await;
        *status = AgentStatus::Inactive;

        let mut state = self.state.lock().await;
        state.status = AgentStatus::Inactive;

        // Agregar a memoria
        let _ = self
            .memory
            .add(MemoryItem {
                id: uuid::Uuid::new_v4().to_string(),
                memory_type: MemoryType::Observation,
                content: "Agent deactivated".to_string(),
                timestamp: Utc::now(),
                metadata: serde_json::json!({}),
                source: "bybotbot_runtime".to_string(),
            })
            .await;

        info!("[ByBotBot] Agente desactivado");
        Ok(())
    }

    /// Pausar el agente
    pub async fn pause(&self) -> Result<(), String> {
        let mut status = self.status.lock().await;
        *status = AgentStatus::Paused;

        let mut state = self.state.lock().await;
        state.status = AgentStatus::Paused;

        info!("[ByBotBot] Agente pausado");
        Ok(())
    }

    /// Obtener estado actual del agente
    pub async fn get_status(&self) -> AgentStatus {
        let status = self.status.lock().await;
        status.clone()
    }

    /// Obtener estado completo del agente
    pub async fn get_state(&self) -> AgentState {
        let state = self.state.lock().await;
        state.clone()
    }

    /// Crear una nueva tarea
    pub async fn create_task(&self, config: TaskConfig) -> Result<String, String> {
        // Verificar que el agente esté activo
        let status = self.get_status().await;
        if status != AgentStatus::Active {
            return Err(format!(
                "Agent is not active (current status: {:?})",
                status
            ));
        }

        let task = self.task_orchestrator.create_task(config).await?;

        // Agregar a memoria
        let _ = self.memory.add(MemoryItem {
            id: uuid::Uuid::new_v4().to_string(),
            memory_type: MemoryType::Decision,
            content: format!("Task created: {} ({})", task.id, task.title),
            timestamp: Utc::now(),
            metadata: serde_json::json!({"task_id": task.id, "task_type": format!("{:?}", task.task_type)}),
            source: "bybotbot_runtime".to_string(),
        }).await;

        Ok(task.id)
    }

    /// Obtener una tarea por ID
    pub async fn get_task(&self, task_id: &str) -> Option<serde_json::Value> {
        self.task_orchestrator
            .get_task(task_id)
            .await
            .map(|t| serde_json::to_value(t).unwrap_or(serde_json::Value::Null))
    }

    /// Listar todas las tareas
    pub async fn list_tasks(&self) -> Vec<serde_json::Value> {
        self.task_orchestrator
            .list_tasks()
            .await
            .into_iter()
            .map(|t| serde_json::to_value(t).unwrap_or(serde_json::Value::Null))
            .collect()
    }

    /// Aprobar una tarea (semi-autónomo)
    pub async fn approve_task(&self, task_id: &str) -> Result<(), String> {
        self.task_orchestrator.approve_task(task_id).await?;

        // Agregar a memoria
        let _ = self
            .memory
            .add(MemoryItem {
                id: uuid::Uuid::new_v4().to_string(),
                memory_type: MemoryType::Decision,
                content: format!("Task approved: {}", task_id),
                timestamp: Utc::now(),
                metadata: serde_json::json!({"task_id": task_id}),
                source: "bybotbot_runtime".to_string(),
            })
            .await;

        Ok(())
    }

    /// Rechazar una tarea (semi-autónomo)
    pub async fn reject_task(&self, task_id: &str, reason: String) -> Result<(), String> {
        self.task_orchestrator
            .reject_task(task_id, reason.clone())
            .await?;

        // Agregar a memoria
        let _ = self
            .memory
            .add(MemoryItem {
                id: uuid::Uuid::new_v4().to_string(),
                memory_type: MemoryType::Decision,
                content: format!("Task rejected: {} - {}", task_id, reason),
                timestamp: Utc::now(),
                metadata: serde_json::json!({"task_id": task_id, "reason": reason}),
                source: "bybotbot_runtime".to_string(),
            })
            .await;

        Ok(())
    }

    /// Cancelar una tarea
    pub async fn cancel_task(&self, task_id: &str) -> Result<(), String> {
        self.task_orchestrator.cancel_task(task_id).await?;

        // Agregar a memoria
        let _ = self
            .memory
            .add(MemoryItem {
                id: uuid::Uuid::new_v4().to_string(),
                memory_type: MemoryType::Decision,
                content: format!("Task cancelled: {}", task_id),
                timestamp: Utc::now(),
                metadata: serde_json::json!({"task_id": task_id}),
                source: "bybotbot_runtime".to_string(),
            })
            .await;

        Ok(())
    }

    /// Ejecutar siguiente tarea pendiente
    pub async fn execute_next_task(&self) -> Result<Option<String>, String> {
        let status = self.get_status().await;
        if status != AgentStatus::Active {
            return Err("Agent is not active".to_string());
        }

        let next_task = self.task_orchestrator.get_next_task().await;
        if let Some(task) = next_task {
            let task_id = task.id.clone();
            info!("[ByBotBot] Ejecutando tarea: {}", task_id);

            let result = self.task_orchestrator.execute_task(&task_id).await;

            match result {
                Ok(_) => {
                    // Actualizar estadísticas
                    let mut state = self.state.lock().await;
                    state.tasks_completed += 1;
                    state.last_activity = Utc::now();

                    // Agregar a memoria
                    let _ = self
                        .memory
                        .add(MemoryItem {
                            id: uuid::Uuid::new_v4().to_string(),
                            memory_type: MemoryType::TaskResult,
                            content: format!("Task completed: {}", task_id),
                            timestamp: Utc::now(),
                            metadata: serde_json::json!({"task_id": task_id, "result": "success"}),
                            source: "bybotbot_runtime".to_string(),
                        })
                        .await;

                    Ok(Some(task_id))
                }
                Err(e) => {
                    // Actualizar estadísticas
                    let mut state = self.state.lock().await;
                    state.tasks_failed += 1;
                    state.last_activity = Utc::now();

                    // Agregar a memoria
                    let _ = self
                        .memory
                        .add(MemoryItem {
                            id: uuid::Uuid::new_v4().to_string(),
                            memory_type: MemoryType::TaskResult,
                            content: format!("Task failed: {} - {}", task_id, e),
                            timestamp: Utc::now(),
                            metadata: serde_json::json!({"task_id": task_id, "error": e}),
                            source: "bybotbot_runtime".to_string(),
                        })
                        .await;

                    Err(e)
                }
            }
        } else {
            Ok(None)
        }
    }

    /// Obtener memoria reciente
    pub async fn get_recent_memory(&self, limit: usize) -> Result<Vec<MemoryItem>, String> {
        self.memory
            .get_recent(limit)
            .await
            .map_err(|e| format!("Failed to get memory: {}", e))
    }

    /// Buscar en memoria
    pub async fn search_memory(
        &self,
        query: &str,
        limit: usize,
    ) -> Result<Vec<MemoryItem>, String> {
        self.memory
            .search(query, limit)
            .await
            .map_err(|e| format!("Failed to search memory: {}", e))
    }

    /// Obtener estadísticas de memoria
    pub async fn get_memory_stats(&self) -> Result<serde_json::Value, String> {
        let stats = self
            .memory
            .get_stats()
            .await
            .map_err(|e| format!("Failed to get memory stats: {}", e))?;

        Ok(serde_json::to_value(stats).unwrap_or(serde_json::Value::Null))
    }

    /// Obtener estadísticas de tareas
    pub async fn get_task_stats(&self) -> serde_json::Value {
        let stats = self.task_orchestrator.get_stats().await;
        serde_json::to_value(stats).unwrap_or(serde_json::Value::Null)
    }

    /// Cleanup de tareas y memoria antiguas
    pub async fn cleanup(&self) -> Result<CleanupResult, String> {
        let tasks_cleaned = self
            .task_orchestrator
            .cleanup_old_tasks(self.config.auto_cleanup_days)
            .await;

        // TODO: Implementar cleanup de memoria cuando se agregue timestamp a MemoryItem

        info!(
            "[ByBotBot] Cleanup completado: {} tareas limpiadas",
            tasks_cleaned
        );

        Ok(CleanupResult {
            tasks_cleaned,
            memory_items_cleaned: 0, // TODO
        })
    }

    /// Loop principal del agente (para ejecución en background)
    pub async fn run_loop(&self, interval_seconds: u64) {
        info!(
            "[ByBotBot] Iniciando loop principal (intervalo: {}s)",
            interval_seconds
        );

        let mut interval =
            tokio::time::interval(tokio::time::Duration::from_secs(interval_seconds));

        loop {
            interval.tick().await;

            // Verificar estado
            let status = self.get_status().await;
            if status != AgentStatus::Active {
                continue;
            }

            // Actualizar uptime
            let mut state = self.state.lock().await;
            state.uptime_seconds += interval_seconds;

            // Cleanup periódico (cada hora)
            let should_cleanup = state.uptime_seconds % 3600 == 0;
            drop(state);

            // Ejecutar siguiente tarea
            match self.execute_next_task().await {
                Ok(Some(task_id)) => {
                    info!("[ByBotBot] Tarea ejecutada: {}", task_id);
                }
                Ok(None) => {
                    // No hay tareas pendientes
                }
                Err(e) => {
                    error!("[ByBotBot] Error ejecutando tarea: {}", e);
                }
            }

            if should_cleanup {
                let _ = self.cleanup().await;
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanupResult {
    pub tasks_cleaned: usize,
    pub memory_items_cleaned: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::autonomous::bybotbot::task_orchestrator::{TaskPriority, TaskType};

    #[tokio::test]
    async fn test_runtime_creation() {
        let db_path = ":memory:";

        let config = ByBotBotConfig {
            memory_db_path: db_path.to_string(),
            ..Default::default()
        };

        let runtime = ByBotBotRuntime::new(config).await.unwrap();
        assert_eq!(runtime.get_status().await, AgentStatus::Inactive);
    }

    #[tokio::test]
    async fn test_activation() {
        let config = ByBotBotConfig {
            memory_db_path: ":memory:".to_string(),
            ..Default::default()
        };

        let runtime = ByBotBotRuntime::new(config).await.unwrap();
        runtime.activate().await.unwrap();

        assert_eq!(runtime.get_status().await, AgentStatus::Active);
    }

    #[tokio::test]
    async fn test_task_creation() {
        let config = ByBotBotConfig {
            memory_db_path: ":memory:".to_string(),
            ..Default::default()
        };

        let runtime = ByBotBotRuntime::new(config).await.unwrap();
        runtime.activate().await.unwrap();

        let task_config = TaskConfig {
            task_type: TaskType::Generic,
            title: "Test task".to_string(),
            description: "".to_string(),
            priority: TaskPriority::Medium,
            config: serde_json::json!({}),
            scheduled_at: None,
            requires_approval: false,
        };

        let task_id = runtime.create_task(task_config).await.unwrap();
        assert!(!task_id.is_empty());

        let task = runtime.get_task(&task_id).await;
        assert!(task.is_some());
    }
}
