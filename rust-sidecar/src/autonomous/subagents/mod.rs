//! Sistema de Subagentes - Foundation para orquestación de agentes especializados
//!
//! Este módulo implementa la base del sistema de subagentes:
//! - Trait `Subagent` para definir agentes especializados
//! - Task queue para gestión de tareas asíncronas
//! - Registry de subagents con capacidades dinámicas
//! - Orquestador con control de concurrencia
//! - Métricas de ejecución y monitoreo
//!
//! # Módulos
//!
//! - `mod.rs`: Foundation (Subagent trait, SubagentOrchestrator, Task, SubagentResult)
//! - `generator.rs`: Fase 2 - Subagents especializados para Generator
//! - `predictions.rs`: Fase 3 - Subagents de predicción para PredictionsPanel
//! - `testing.rs`: Fase 4 - Subagents de validación y testing
//! - `investigation.rs`: Fase 5 - Subagents de investigación y diagnóstico
//!
//! # Arquitectura
//!
//! El sistema está diseñado para permitir:
//! - Registro dinámico de subagentes especializados
//! - Ejecución paralela con control de concurrencia
//! - Priorización de tareas basada en capacidades
//! - Monitoreo de métricas en tiempo real
//!
//! # Ejemplo de uso
//!
//! ```rust
//! use byebut_sidecar::autonomous::subagents::{SubagentOrchestrator, Task, SubagentResult};
//!
//! #[tokio::main]
//! async fn main() {
//!     let orchestrator = SubagentOrchestrator::new(4);
//!     orchestrator.register_subagent(Box::new(MySubagent::new())).await;
//!
//!     let task = Task::new("Mi tarea", serde_json::json!({}), 1);
//!     orchestrator.submit_task(task).await;
//!
//!     orchestrator.start().await;
//! }
//! ```

// Módulos especializados por fase
pub mod autodiscovery; // Auto-Discovery subagent (2026-10-04)
pub mod dataviz; // Data Visualization subagent (FASE 4 - 2026-10-20)
pub mod debt_tracker;
pub mod example;
pub mod generator;
pub mod investigation;
pub mod predictions;
pub mod review; // Semantic Review subagents (2026-10-02)
pub mod terminal_prediction_agent; // Terminal Command Prediction Agent (IDE-specific - 2026-10-25)
pub mod testing; // Technical Debt Tracker subagent (2026-10-04)

// ========== AUTOMATION SUBAGENTS (2026-10-06) ==========
pub mod cicd_prediction_agent; // CI/CD prediction automation subagent
pub mod code_quality_agent; // Code quality automation subagent
pub mod concurrency;
pub mod documentation_agent; // Documentation automation subagent
pub mod security_agent; // Security automation subagent
mod source_snapshot;
#[macro_use]
pub mod streaming_subagent;
pub mod auto_format_agent;
pub mod auto_repair_agent;
pub mod cancellation;
pub mod code_generation_agent;
pub mod compiler_fix_agent;
pub mod dependency_fix_agent;
pub mod document_writer_agent;
pub mod migration_validator_agent;
pub mod shared_result;
pub mod state_inspector;
pub mod test_execution_agent;
pub mod warning_cleaner_agent;

// ========== SISTEMA EXTRAORDINARIO DE SUBAGENTES RUST (22+ AGENTES) ==========
pub mod agent_evolution;
pub mod agent_mesh;
pub mod agent_registry;
pub mod continuous_feedback_loop;
pub mod cross_agent_learning_layer;
pub mod performance_monitor;
pub mod roadmap_orchestration;
pub mod task_router;

// ========== FASE 1: CODE EXECUTION BRIDGE + GIT SANDBOX ==========
pub mod code_execution_bridge;
// ========== FASE 2: SUBAGENT EXECUTOR ENGINE ==========
pub mod executor_engine;

pub use agent_evolution::{
    AgentABTesting, AgentConfiguration, CapabilityExpansion, GeneticEvolution, MaturityLevel,
    SelfAssessment,
};
pub use agent_mesh::{AgentMesh, AgentMessage};
pub use agent_registry::{
    AgentCategory, AgentId, AgentMetadata, AgentRegistry, AvailabilityStatus, PerformanceMetrics,
};
pub use auto_format_agent::{AutoFormatAgent, AutoFormatRequest, AutoFormatResult};
pub use auto_repair_agent::{AutoRepairAgent, AutoRepairRequest, AutoRepairResult};
pub use cancellation::{
    cancel_task, register_token, remove_token, CancellationToken, ACTIVE_TOKENS,
};
pub use code_execution_bridge::{
    CodeExecutionBridge, CodeExecutionRequest, GitSandboxManager, SandboxConfig,
    SubagentCodeExecutionResult,
};
pub use code_generation_agent::{
    parse_generated_files, AllowedCodeFile, CodeGenerationAgent, CodeGenerationRequest,
    GeneratedCodeFile,
};
pub use compiler_fix_agent::{
    CompilerFixAgent, CompilerFixRequest, CompilerFixResult, RustCompilerError, RustErrorType,
};
pub use concurrency::ConcurrencyLimiter;
pub use continuous_feedback_loop::{
    ExecutionFeedback, FeedbackCollector, ImprovementTrigger, ModelUpdater, TriggerType,
};
pub use cross_agent_learning_layer::{
    ExecutionRecord, FailureAnalysis, FailureRecord, KnowledgeGraph, KnowledgeNode, KnowledgeType,
    PatternMiningEngine, PracticesPropagation,
};
pub use dependency_fix_agent::{
    DependencyAction, DependencyFixAgent, DependencyFixRequest, DependencyFixResult,
    DependencyManager,
};
pub use document_writer_agent::{
    DocumentWriteResult, DocumentWriteTask, DocumentWriterAgent, WorkspaceWriterAgent, WriteMode,
    WriteStatus,
};
pub use executor_engine::{
    ExecutorEngineMetrics, SubagentExecutorEngine, TaskExecutionRecord, TaskExecutionStatus,
};
pub use migration_validator_agent::{
    DatabaseType, MigrationValidationRequest, MigrationValidationResult, MigrationValidatorAgent,
};
pub use performance_monitor::{PerformanceMonitor, SubagentEcosystemMetrics};
pub use roadmap_orchestration::{
    RoadmapDecomposer, RoadmapName, RoadmapParallelExecutor, RoadmapProgress, RoadmapTask,
    RoadmapTracker,
};
pub use shared_result::{share, SharedResult};
pub use state_inspector::{
    record_task_finished, record_task_submitted, take_snapshot, SubagentSystemState,
    TaskHistoryEntry,
};
pub use streaming_subagent::{HubSnapshot, LogEntry, SharedStreamingHub, StreamingHub, GLOBAL_HUB};
pub use task_router::{DelegationRequest, DelegationResult, TaskRouter};
pub use test_execution_agent::{TestExecutionAgent, TestExecutionConfig, TestFramework};
pub use warning_cleaner_agent::{WarningCleanRequest, WarningCleanResult, WarningCleanerAgent};

pub use autodiscovery::AutoDiscoveryAgent;
pub use cicd_prediction_agent::CICDPredictionAgent;
pub use code_quality_agent::CodeQualityAgent;
pub use dataviz::DataVizAgent;
pub use debt_tracker::DebtTrackerAgent;
pub use documentation_agent::AutomationDocumentationAgent;
pub use review::{ReviewLocalStateAgent, ReviewSecondContractAgent};
pub use security_agent::SecurityAgent;
pub use terminal_prediction_agent::TerminalCommandPredictionAgent;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use tokio::sync::{Mutex, Notify, RwLock, Semaphore};
use tracing::{debug, info, instrument};
use uuid::Uuid;

const RESULT_HISTORY_CAPACITY: usize = 100;

/// Prioridad de tarea para el orquestador
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum TaskPriority {
    Low = 0,
    Normal = 1,
    High = 2,
    Critical = 3,
}

impl Default for TaskPriority {
    fn default() -> Self {
        Self::Normal
    }
}

/// Estado de una tarea
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TaskStatus {
    Pending,
    Running,
    Completed,
    Failed(String),
    Cancelled,
}

/// Tarea a ser ejecutada por un subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    /// ID único de la tarea
    pub task_id: String,
    /// Descripción de la tarea
    pub description: String,
    /// Parámetros de la tarea (JSON serializable)
    pub parameters: serde_json::Value,
    /// Prioridad de la tarea
    pub priority: TaskPriority,
    /// Estado actual de la tarea
    pub status: TaskStatus,
    /// Timestamp de creación
    pub created_at: chrono::DateTime<chrono::Utc>,
    /// Timestamp de inicio (opcional)
    pub started_at: Option<chrono::DateTime<chrono::Utc>>,
    /// Timestamp de finalización (opcional)
    pub completed_at: Option<chrono::DateTime<chrono::Utc>>,
    /// Capacidad requerida para ejecutar esta tarea
    pub required_capability: Option<String>,
}

impl Task {
    /// Crea una nueva tarea
    pub fn new(
        description: impl Into<String>,
        parameters: serde_json::Value,
        priority: i32,
    ) -> Self {
        let priority = match priority {
            0 => TaskPriority::Low,
            1 => TaskPriority::Normal,
            2 => TaskPriority::High,
            3 => TaskPriority::Critical,
            _ => TaskPriority::Normal,
        };

        Self {
            task_id: Uuid::new_v4().to_string(),
            description: description.into(),
            parameters,
            priority,
            status: TaskStatus::Pending,
            created_at: chrono::Utc::now(),
            started_at: None,
            completed_at: None,
            required_capability: None,
        }
    }

    /// Marca la tarea como iniciada
    pub fn mark_started(&mut self) {
        self.status = TaskStatus::Running;
        self.started_at = Some(chrono::Utc::now());
    }

    /// Marca la tarea como completada
    pub fn mark_completed(&mut self) {
        self.status = TaskStatus::Completed;
        self.completed_at = Some(chrono::Utc::now());
    }

    /// Marca la tarea como fallida
    pub fn mark_failed(&mut self, error: impl Into<String>) {
        self.status = TaskStatus::Failed(error.into());
        self.completed_at = Some(chrono::Utc::now());
    }

    /// Marca la tarea como cancelada
    pub fn mark_cancelled(&mut self) {
        self.status = TaskStatus::Cancelled;
        self.completed_at = Some(chrono::Utc::now());
    }

    /// Retorna la duración de la tarea si está completada
    pub fn duration(&self) -> Option<chrono::Duration> {
        match (self.started_at, self.completed_at) {
            (Some(start), Some(end)) => Some(end.signed_duration_since(start)),
            _ => None,
        }
    }
}

/// Resultado de ejecución de un subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentResult {
    /// ID de la tarea ejecutada
    pub task_id: String,
    /// Nombre del subagente que ejecutó la tarea
    pub subagent_name: String,
    /// Indica si la ejecución fue exitosa
    pub success: bool,
    /// Resultado de la ejecución (JSON serializable)
    pub result: serde_json::Value,
    /// Error si la ejecución falló
    pub error: Option<String>,
    /// Tiempo de ejecución en milisegundos
    pub execution_time_ms: u64,
    /// Timestamp de finalización
    pub completed_at: chrono::DateTime<chrono::Utc>,
    /// Métricas adicionales
    pub metrics: SubagentExecutionMetrics,
}

/// Métricas de ejecución de subagente
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SubagentExecutionMetrics {
    /// Memoria utilizada en MB (estimada)
    pub memory_used_mb: usize,
    /// CPU time en milisegundos
    pub cpu_time_ms: u64,
    /// Número de operaciones realizadas
    pub operations_count: usize,
}

impl SubagentResult {
    /// Crea un resultado exitoso
    pub fn success(
        task_id: String,
        subagent_name: String,
        result: serde_json::Value,
        execution_time_ms: u64,
    ) -> Self {
        Self {
            task_id,
            subagent_name,
            success: true,
            result,
            error: None,
            execution_time_ms,
            completed_at: chrono::Utc::now(),
            metrics: SubagentExecutionMetrics::default(),
        }
    }

    /// Crea un resultado fallido
    pub fn failure(
        task_id: String,
        subagent_name: String,
        error: impl Into<String>,
        execution_time_ms: u64,
    ) -> Self {
        Self {
            task_id,
            subagent_name,
            success: false,
            result: serde_json::Value::Null,
            error: Some(error.into()),
            execution_time_ms,
            completed_at: chrono::Utc::now(),
            metrics: SubagentExecutionMetrics::default(),
        }
    }
}

/// Trait que define un subagente
///
/// Los subagentes son agentes especializados que pueden ejecutar tareas específicas.
/// Cada subagente debe implementar este trait para ser registrado en el orquestador.
#[async_trait]
pub trait Subagent: Send + Sync {
    /// Ejecuta una tarea y retorna el resultado
    async fn execute(&self, task: &Task) -> SubagentResult;

    /// Retorna el nombre del subagente
    fn name(&self) -> String;

    /// Retorna las capacidades del subagente
    fn capabilities(&self) -> Vec<String>;

    /// Retorna la prioridad del subagente (mayor = más prioritario)
    fn priority(&self) -> u32 {
        1
    }

    /// Indica si el subagente puede ejecutar una tarea específica
    fn can_execute(&self, task: &Task) -> bool {
        if let Some(required) = &task.required_capability {
            self.capabilities().contains(required)
        } else {
            true
        }
    }

    /// Retorna una copia del subagente como Box<dyn Subagent>
    fn clone_box(&self) -> Box<dyn Subagent>;
}

/// Métricas del orquestador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestratorMetrics {
    /// Número de subagentes registrados
    pub registered_subagents: usize,
    /// Profundidad actual de la cola de tareas
    pub queue_depth: usize,
    /// Total de tareas procesadas
    pub total_tasks_processed: usize,
    /// Total de tareas exitosas
    pub successful_tasks: usize,
    /// Total de tareas fallidas
    pub failed_tasks: usize,
    /// Tasa de éxito (0.0 - 1.0)
    pub success_rate: f64,
    /// Latencia promedio de ejecución en milisegundos
    pub average_latency_ms: f64,
    /// Latencia por subagente
    pub latency_by_subagent: HashMap<String, f64>,
}

impl Default for OrchestratorMetrics {
    fn default() -> Self {
        Self {
            registered_subagents: 0,
            queue_depth: 0,
            total_tasks_processed: 0,
            successful_tasks: 0,
            failed_tasks: 0,
            success_rate: 0.0,
            average_latency_ms: 0.0,
            latency_by_subagent: HashMap::new(),
        }
    }
}

/// Orquestador de subagentes
///
/// El orquestador gestiona la ejecución de tareas a través de subagentes especializados.
/// Controla la concurrencia, prioriza tareas y recolecta métricas.
pub struct SubagentOrchestrator {
    /// Cola de tareas pendientes
    task_queue: Arc<Mutex<VecDeque<Task>>>,
    /// Registro de subagentes por nombre
    subagent_registry: Arc<RwLock<HashMap<String, Box<dyn Subagent>>>>,
    /// Bounded recent outcomes available to learning and diagnostics consumers.
    result_history: Arc<Mutex<VecDeque<SubagentResult>>>,
    /// Semaphore para control de concurrencia
    concurrency_semaphore: Arc<Semaphore>,
    /// Número máximo de tareas concurrentes
    max_concurrent_tasks: usize,
    /// Métricas internas
    metrics: Arc<RwLock<OrchestratorMetrics>>,
    /// Flag para indicar si el orquestador está corriendo
    is_running: Arc<Mutex<bool>>,
    /// Wake the worker when work is queued or shutdown is requested.
    task_notify: Arc<Notify>,
}

impl SubagentOrchestrator {
    /// Crea un nuevo orquestador de subagentes
    ///
    /// # Parámetros
    /// - `max_concurrent_tasks`: Número máximo de tareas a ejecutar en paralelo
    ///
    /// # Ejemplo
    ///
    /// ```rust
    /// let orchestrator = SubagentOrchestrator::new(4);
    /// ```
    pub fn new(max_concurrent_tasks: usize) -> Self {
        Self {
            task_queue: Arc::new(Mutex::new(VecDeque::new())),
            subagent_registry: Arc::new(RwLock::new(HashMap::new())),
            result_history: Arc::new(Mutex::new(VecDeque::with_capacity(RESULT_HISTORY_CAPACITY))),
            concurrency_semaphore: Arc::new(Semaphore::new(max_concurrent_tasks)),
            max_concurrent_tasks,
            metrics: Arc::new(RwLock::new(OrchestratorMetrics::default())),
            is_running: Arc::new(Mutex::new(false)),
            task_notify: Arc::new(Notify::new()),
        }
    }

    /// Registra un subagente en el orquestador
    ///
    /// # Parámetros
    /// - `subagent`: El subagente a registrar (Box<dyn Subagent>)
    ///
    /// # Ejemplo
    ///
    /// ```rust
    /// orchestrator.register_subagent(Box::new(MySubagent::new())).await;
    /// ```
    #[instrument(skip(self, subagent))]
    pub async fn register_subagent(&self, subagent: Box<dyn Subagent>) {
        let name = subagent.name();
        let capabilities = subagent.capabilities();

        let mut registry = self.subagent_registry.write().await;
        registry.insert(name.clone(), subagent);

        // Actualizar métricas
        let mut metrics = self.metrics.write().await;
        metrics.registered_subagents = registry.len();

        info!(
            subagent_name = %name,
            capabilities = ?capabilities,
            "Subagente registrado exitosamente"
        );
    }

    /// Envía una tarea a la cola de ejecución
    ///
    /// # Parámetros
    /// - `task`: La tarea a ejecutar
    ///
    /// # Ejemplo
    ///
    /// ```rust
    /// let task = Task::new("Mi tarea", serde_json::json!({}), 1);
    /// orchestrator.submit_task(task).await;
    /// ```
    #[instrument(skip(self, task))]
    pub async fn submit_task(&self, task: Task) {
        let (task_id, description, queue_depth) = {
            let mut queue = self.task_queue.lock().await;
            queue.push_back(task);
            let task = queue.back().expect("task was just inserted");
            (task.task_id.clone(), task.description.clone(), queue.len())
        };

        // Actualizar métricas
        {
            let mut metrics = self.metrics.write().await;
            metrics.queue_depth = queue_depth;
        }

        debug!(
            task_id = %task_id,
            description = %description,
            queue_depth,
            "Tarea enviada a la cola"
        );
        self.task_notify.notify_one();
    }

    /// Inicia el orquestador para procesar tareas
    ///
    /// Este método inicia un loop que procesa tareas de la cola
    /// hasta que se detenga explícitamente.
    ///
    /// # Ejemplo
    ///
    /// ```rust
    /// orchestrator.start().await;
    /// ```
    #[instrument(skip(self))]
    pub async fn start(&self) {
        // Marcar como corriendo
        {
            let mut running = self.is_running.lock().await;
            *running = true;
        }

        info!(
            max_concurrent_tasks = self.max_concurrent_tasks,
            "Orquestador de subagentes iniciado"
        );

        // Loop principal de procesamiento
        loop {
            // Register the notification before checking the queue to avoid a lost wakeup.
            let notified = self.task_notify.notified();
            tokio::pin!(notified);

            // Verificar si debe seguir corriendo
            {
                let running = self.is_running.lock().await;
                if !*running {
                    info!("Orquestador detenido");
                    break;
                }
            }

            // Obtener la siguiente tarea
            let task = {
                let mut queue = self.task_queue.lock().await;
                queue.pop_front()
            };

            let Some(mut task) = task else {
                notified.await;
                continue;
            };

            {
                // Actualizar métricas de cola
                let queue_len = self.task_queue.lock().await.len();
                let mut metrics = self.metrics.write().await;
                metrics.queue_depth = queue_len;
            }

            // Marcar tarea como iniciada
            task.mark_started();

            // Adquirir permiso del semáforo (control de concurrencia)
            let permit = self
                .concurrency_semaphore
                .clone()
                .acquire_owned()
                .await
                .expect("semaphore closed");

            // Clonar referencias necesarias para la tarea async
            let registry = self.subagent_registry.clone();
            let metrics = self.metrics.clone();
            let result_history = self.result_history.clone();
            let task_clone = task.clone();

            // Ejecutar tarea en un task separado
            let task_id = task.task_id.clone();
            tokio::spawn(async move {
                let result = match Self::execute_task(&registry, task_clone).await {
                    Some(r) => r,
                    None => {
                        let error = "No se encontró subagente para la tarea".to_string();
                        SubagentResult::failure(task_id.clone(), "none".to_string(), error, 0)
                    }
                };

                // Actualizar métricas
                {
                    let mut metrics_guard = metrics.write().await;
                    metrics_guard.total_tasks_processed += 1;

                    if result.success {
                        metrics_guard.successful_tasks += 1;
                    } else {
                        metrics_guard.failed_tasks += 1;
                    }

                    // Calcular tasa de éxito
                    metrics_guard.success_rate = metrics_guard.successful_tasks as f64
                        / metrics_guard.total_tasks_processed as f64;

                    // Calcular latencia promedio
                    let total_latency = metrics_guard.average_latency_ms
                        * (metrics_guard.total_tasks_processed - 1) as f64;
                    metrics_guard.average_latency_ms = (total_latency
                        + result.execution_time_ms as f64)
                        / metrics_guard.total_tasks_processed as f64;

                    // Latencia por subagente
                    let subagent_latency = metrics_guard
                        .latency_by_subagent
                        .entry(result.subagent_name.clone())
                        .or_insert(0.0);
                    *subagent_latency =
                        (*subagent_latency * 0.9) + (result.execution_time_ms as f64 * 0.1);
                }

                // Keep a bounded outcome history so downstream feedback can inspect results.
                let mut history = result_history.lock().await;
                if history.len() == RESULT_HISTORY_CAPACITY {
                    history.pop_front();
                }
                history.push_back(result);

                // Liberar permiso del semáforo
                drop(permit);
            });
        }
    }

    /// Detiene el orquestador
    pub async fn stop(&self) {
        let mut running = self.is_running.lock().await;
        *running = false;
        drop(running);
        self.task_notify.notify_one();
        info!("Solicitud de detención del orquestador enviada");
    }

    /// Ejecuta una tarea específica
    #[instrument(skip(registry, task))]
    async fn execute_task(
        registry: &Arc<RwLock<HashMap<String, Box<dyn Subagent>>>>,
        task: Task,
    ) -> Option<SubagentResult> {
        let start = std::time::Instant::now();
        let task_id = task.task_id.clone();

        debug!(
            task_id = %task_id,
            description = %task.description,
            required_capability = ?task.required_capability,
            "Buscando subagente para ejecutar tarea"
        );

        // Buscar subagente adecuado
        let (name, subagent) = {
            let registry_guard = registry.read().await;
            Self::find_suitable_subagent(&registry_guard, &task)?
        };

        debug!(
            task_id = %task_id,
            subagent_name = %name,
            "Subagente encontrado, ejecutando tarea"
        );

        let result = subagent.execute(&task).await;
        let execution_time = start.elapsed().as_millis() as u64;

        info!(
            task_id = %task_id,
            subagent_name = %name,
            success = result.success,
            execution_time_ms = execution_time,
            "Tarea ejecutada"
        );

        Some(result)
    }

    /// Busca un subagente adecuado para una tarea
    fn find_suitable_subagent(
        registry: &HashMap<String, Box<dyn Subagent>>,
        task: &Task,
    ) -> Option<(String, Box<dyn Subagent>)> {
        let mut candidates: Vec<_> = registry
            .iter()
            .filter(|(_, subagent)| subagent.can_execute(task))
            .collect();

        if candidates.is_empty() {
            return None;
        }

        // Ordenar por prioridad (mayor primero)
        candidates.sort_by(|a, b| {
            let priority_a = a.1.priority();
            let priority_b = b.1.priority();
            priority_b.cmp(&priority_a)
        });

        // Tomar el de mayor prioridad y clonar
        let (name, subagent) = candidates.into_iter().next()?;
        Some((name.clone(), subagent.clone_box()))
    }

    /// Retorna las métricas actuales del orquestador
    pub async fn get_metrics(&self) -> OrchestratorMetrics {
        let metrics = self.metrics.read().await;
        metrics.clone()
    }

    /// Retorna el número de tareas en cola
    pub async fn queue_depth(&self) -> usize {
        let queue = self.task_queue.lock().await;
        queue.len()
    }

    /// Returns the newest queued-task outcomes, newest first.
    pub async fn get_recent_results(&self, limit: usize) -> Vec<SubagentResult> {
        let history = self.result_history.lock().await;
        history
            .iter()
            .rev()
            .take(limit.min(RESULT_HISTORY_CAPACITY))
            .cloned()
            .collect()
    }

    /// Retorna el número de subagentes registrados
    pub async fn registered_subagents_count(&self) -> usize {
        let registry = self.subagent_registry.read().await;
        registry.len()
    }

    /// Limpia la cola de tareas
    pub async fn clear_queue(&self) {
        let mut queue = self.task_queue.lock().await;
        queue.clear();

        let mut metrics = self.metrics.write().await;
        metrics.queue_depth = 0;

        info!("Cola de tareas limpiada");
    }

    /// Retorna la información de los subagentes registrados
    pub async fn get_registered_subagents_info(&self) -> Vec<serde_json::Value> {
        let registry = self.subagent_registry.read().await;
        registry
            .iter()
            .map(|(name, agent)| {
                serde_json::json!({
                    "name": name,
                    "capabilities": agent.capabilities(),
                    "priority": agent.priority()
                })
            })
            .collect()
    }

    /// Ejecuta una tarea directamente de forma síncrona/inmediata emitiendo en tiempo real
    pub async fn execute_direct(&self, task: Task) -> SubagentResult {
        let registry = self.subagent_registry.clone();
        let task_id = task.task_id.clone();
        let desc = task.description.clone();

        log_progress!(
            streaming_subagent::GLOBAL_HUB.clone(),
            "orchestrator",
            &format!("Ejecutando tarea: {}", desc),
            Some(10)
        );

        let res = match Self::execute_task(&registry, task).await {
            Some(r) => {
                log_progress!(
                    streaming_subagent::GLOBAL_HUB.clone(),
                    &r.subagent_name,
                    &format!("Completada con éxito: {}", desc),
                    Some(100)
                );
                r
            }
            None => {
                log_progress!(
                    streaming_subagent::GLOBAL_HUB.clone(),
                    "orchestrator",
                    &format!("Fallo: no hay subagente disponible para {}", desc),
                    Some(0)
                );
                SubagentResult::failure(
                    task_id,
                    "none".to_string(),
                    "No se encontró subagente con la capacidad requerida".to_string(),
                    0,
                )
            }
        };
        res
    }
}

// Re-exports de subagents especializados
pub use generator::{
    BackendGeneratorAgent, DocGeneratorAgent, FrontendGeneratorAgent, MigrationGeneratorAgent,
    TestGeneratorAgent,
};
pub use investigation::{
    CodeSearchAgent, DocumentationAgent, ErrorPatternAgent, GitHubAgent, StackOverflowAgent,
    WebSearchAgent,
};
pub use predictions::{
    CodeAnalysisAgent, CreativityAgent, InsightsAgent, MarketAgent, PredictionsAgent,
    TechnologyAgent, WorkflowAgent,
};
pub use testing::{
    AccessibilityTestAgent, E2ETestAgent, IntegrationTestAgent, PerformanceTestAgent,
    SecurityTestAgent, UnitTestAgent,
};

#[cfg(test)]
mod tests {
    use super::*;

    /// Subagente de prueba para testing
    #[derive(Clone)]
    struct TestSubagent {
        name: String,
        capabilities: Vec<String>,
        priority: u32,
    }

    #[async_trait]
    impl Subagent for TestSubagent {
        async fn execute(&self, task: &Task) -> SubagentResult {
            // Simular ejecución exitosa
            tokio::time::sleep(tokio::time::Duration::from_millis(10)).await;

            SubagentResult::success(
                task.task_id.clone(),
                self.name.clone(),
                serde_json::json!({"status": "completed"}),
                10,
            )
        }

        fn name(&self) -> String {
            self.name.clone()
        }

        fn capabilities(&self) -> Vec<String> {
            self.capabilities.clone()
        }

        fn priority(&self) -> u32 {
            self.priority
        }

        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(self.clone())
        }
    }

    impl TestSubagent {
        fn new(name: impl Into<String>, capabilities: Vec<String>, priority: u32) -> Self {
            Self {
                name: name.into(),
                capabilities,
                priority,
            }
        }
    }

    #[tokio::test]
    async fn test_task_creation() {
        let task = Task::new("Test task", serde_json::json!({"key": "value"}), 1);

        assert_eq!(task.status, TaskStatus::Pending);
        assert_eq!(task.priority, TaskPriority::Normal);
        assert!(task.started_at.is_none());
        assert!(task.completed_at.is_none());
    }

    #[tokio::test]
    async fn test_task_status_transitions() {
        let mut task = Task::new("Test task", serde_json::json!({}), 1);

        task.mark_started();
        assert_eq!(task.status, TaskStatus::Running);
        assert!(task.started_at.is_some());

        task.mark_completed();
        assert_eq!(task.status, TaskStatus::Completed);
        assert!(task.completed_at.is_some());

        assert!(task.duration().is_some());
    }

    #[tokio::test]
    async fn test_orchestrator_creation() {
        let orchestrator = SubagentOrchestrator::new(4);

        assert_eq!(orchestrator.queue_depth().await, 0);
        assert_eq!(orchestrator.registered_subagents_count().await, 0);
    }

    #[tokio::test]
    async fn test_subagent_registration() {
        let orchestrator = SubagentOrchestrator::new(4);

        let subagent = TestSubagent::new("test_agent", vec!["test_capability".to_string()], 1);
        orchestrator.register_subagent(Box::new(subagent)).await;

        assert_eq!(orchestrator.registered_subagents_count().await, 1);
    }

    #[tokio::test]
    async fn test_task_submission() {
        let orchestrator = SubagentOrchestrator::new(4);

        let task = Task::new("Test task", serde_json::json!({}), 1);
        orchestrator.submit_task(task).await;

        assert_eq!(orchestrator.queue_depth().await, 1);
    }

    #[tokio::test]
    async fn test_worker_processes_notified_task_and_retains_result() {
        let orchestrator = Arc::new(SubagentOrchestrator::new(1));
        orchestrator
            .register_subagent(Box::new(TestSubagent::new(
                "test_agent",
                vec!["test_capability".to_string()],
                1,
            )))
            .await;

        let worker = Arc::clone(&orchestrator);
        let worker_handle = tokio::spawn(async move {
            worker.start().await;
        });

        let task = Task::new("Wake worker", serde_json::json!({}), 1);
        let task_id = task.task_id.clone();
        orchestrator.submit_task(task).await;

        let result = tokio::time::timeout(std::time::Duration::from_secs(2), async {
            loop {
                let recent_results = orchestrator.get_recent_results(1).await;
                if let Some(result) = recent_results.first() {
                    break result.clone();
                }
                tokio::task::yield_now().await;
            }
        })
        .await
        .expect("worker should process the notified task");

        assert_eq!(result.task_id, task_id);
        assert!(result.success);
        assert_eq!(result.subagent_name, "test_agent");

        orchestrator.stop().await;
        tokio::time::timeout(std::time::Duration::from_secs(2), worker_handle)
            .await
            .expect("stop should wake the idle worker")
            .expect("worker task should join successfully");
    }

    #[tokio::test]
    async fn test_queue_clear() {
        let orchestrator = SubagentOrchestrator::new(4);

        for i in 0..5 {
            let task = Task::new(format!("Task {}", i), serde_json::json!({}), 1);
            orchestrator.submit_task(task).await;
        }

        assert_eq!(orchestrator.queue_depth().await, 5);

        orchestrator.clear_queue().await;
        assert_eq!(orchestrator.queue_depth().await, 0);
    }

    #[tokio::test]
    async fn test_metrics_initialization() {
        let orchestrator = SubagentOrchestrator::new(4);
        let metrics = orchestrator.get_metrics().await;

        assert_eq!(metrics.registered_subagents, 0);
        assert_eq!(metrics.queue_depth, 0);
        assert_eq!(metrics.total_tasks_processed, 0);
        assert_eq!(metrics.success_rate, 0.0);
    }

    #[test]
    fn test_task_priority_ordering() {
        assert!(TaskPriority::Critical > TaskPriority::High);
        assert!(TaskPriority::High > TaskPriority::Normal);
        assert!(TaskPriority::Normal > TaskPriority::Low);
    }

    #[test]
    fn test_subagent_result_creation() {
        let success_result = SubagentResult::success(
            "task_1".to_string(),
            "agent_1".to_string(),
            serde_json::json!({"result": "ok"}),
            100,
        );

        assert!(success_result.success);
        assert!(success_result.error.is_none());
        assert_eq!(success_result.execution_time_ms, 100);

        let failure_result = SubagentResult::failure(
            "task_2".to_string(),
            "agent_2".to_string(),
            "Test error",
            50,
        );

        assert!(!failure_result.success);
        assert!(failure_result.error.is_some());
        assert_eq!(failure_result.execution_time_ms, 50);
    }
}
