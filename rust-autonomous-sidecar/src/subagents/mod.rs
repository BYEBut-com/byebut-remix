//! Subagents Module - 42 Autonomous Development Agents
//!
//! NOTE: MVP - Subagents files copied but not yet integrated due to dependencies
//! from rust-sidecar monolith. Will be integrated in Phase 2.

pub mod autodiscovery;
pub mod investigation;
pub mod security_agent;
pub mod testing;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Task for subagent execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub task_id: String,
    pub task_type: String,
    pub parameters: HashMap<String, serde_json::Value>,
    pub context: Option<HashMap<String, serde_json::Value>>,
}

/// Result from subagent execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentResult {
    pub task_id: String,
    pub agent_name: String,
    pub success: bool,
    pub result: serde_json::Value,
    pub execution_time_ms: u64,
    pub error: Option<String>,
}

impl SubagentResult {
    pub fn success(task_id: String, agent_name: String, result: serde_json::Value, execution_time_ms: u64) -> Self {
        Self {
            task_id,
            agent_name,
            success: true,
            result,
            execution_time_ms,
            error: None,
        }
    }

    pub fn failure(task_id: String, agent_name: String, error: String, execution_time_ms: u64) -> Self {
        Self {
            task_id,
            agent_name,
            success: false,
            result: serde_json::Value::Null,
            execution_time_ms,
            error: Some(error),
        }
    }
}

/// Simple registry used by the autonomous sidecar.
///
/// The production architecture is broader, but this registry gives the service a
/// real, testable execution path without requiring the full monolithic dependency
/// graph to be re-integrated at once.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AgentRegistry {
    agents: HashMap<String, Vec<String>>,
}

impl AgentRegistry {
    pub fn new() -> Self {
        let mut agents = HashMap::new();
        agents.insert(
            "CodeGenerationAgent".to_string(),
            vec!["code".to_string(), "build".to_string(), "implement".to_string()],
        );
        agents.insert(
            "SecurityAgent".to_string(),
            vec!["security".to_string(), "vulnerability".to_string(), "audit".to_string()],
        );
        agents.insert(
            "PredictionsAgent".to_string(),
            vec!["predict".to_string(), "forecast".to_string(), "analysis".to_string()],
        );
        agents.insert(
            "TestExecutionAgent".to_string(),
            vec!["test".to_string(), "verify".to_string(), "validation".to_string()],
        );
        agents.insert(
            "DocumentationAgent".to_string(),
            vec!["document".to_string(), "docs".to_string(), "writeup".to_string()],
        );
        agents.insert(
            "WorkflowAgent".to_string(),
            vec!["workflow".to_string(), "orchestrate".to_string(), "general".to_string()],
        );
        Self { agents }
    }

    pub fn list_agents(&self) -> Vec<String> {
        let mut names: Vec<String> = self.agents.keys().cloned().collect();
        names.sort();
        names
    }

    pub fn resolve_agent(&self, task: &Task) -> String {
        let normalized = task.task_type.to_ascii_lowercase();

        if task.task_type.is_empty() {
            return "WorkflowAgent".to_string();
        }

        if normalized.contains("predict") || normalized.contains("forecast") || normalized.contains("analysis") {
            return "PredictionsAgent".to_string();
        }
        if normalized.contains("security") || normalized.contains("vulnerability") || normalized.contains("audit") {
            return "SecurityAgent".to_string();
        }
        if normalized.contains("test") || normalized.contains("verify") || normalized.contains("validation") {
            return "TestExecutionAgent".to_string();
        }
        if normalized.contains("document") || normalized.contains("readme") || normalized.contains("docs") {
            return "DocumentationAgent".to_string();
        }
        if normalized.contains("code") || normalized.contains("implement") || normalized.contains("build") {
            return "CodeGenerationAgent".to_string();
        }

        self.agents
            .keys()
            .find(|name| {
                let key = name.to_ascii_lowercase();
                key.contains(&normalized) || normalized.contains(&key)
            })
            .cloned()
            .unwrap_or_else(|| "WorkflowAgent".to_string())
    }
}

/// Execution orchestrator for dispatching a task to the correct agent.
///
/// # Excellence Level
/// - Consulta predictor antes de cada ejecución (<500ms)
/// - Si predictor indica riesgo crítico: bloquea y reporta
/// - Ejecución secuencial en pipeline (Ford assembly line pattern)
pub struct SubagentOrchestrator {
    registry: AgentRegistry,
    agents: HashMap<String, Box<dyn Subagent>>,
    predictor: Option<crate::services::PredictorService>,
}

impl SubagentOrchestrator {
    pub fn new() -> Self {
        let mut agents: HashMap<String, Box<dyn Subagent>> = HashMap::new();

        // Registrar agentes disponibles (MVP - expandir a 41 gradualmente)
        agents.insert("AutoDiscoveryAgent".to_string(), Box::new(autodiscovery::AutoDiscoveryAgent));
        agents.insert("SecurityAgent".to_string(), Box::new(security_agent::SecurityAgent::new()));
        agents.insert("TestExecutionAgent".to_string(), Box::new(testing::UnitTestAgent));
        // DocumentWriterAgent requiere fixes complejos, usar DocumentationAgent de investigation por ahora
        agents.insert("DocumentationAgent".to_string(), Box::new(investigation::DocumentationAgent));

        Self {
            registry: AgentRegistry::new(),
            agents,
            predictor: Some(crate::services::PredictorService::default()),
        }
    }

    pub fn new_without_predictor() -> Self {
        let mut orchestrator = Self::new();
        orchestrator.predictor = None;
        orchestrator
    }

    pub fn list_agents(&self) -> Vec<String> {
        self.registry.list_agents()
    }

    pub fn resolve_agent(&self, task: &Task) -> String {
        self.registry.resolve_agent(task)
    }

    /// Ejecuta una tarea con predicción integrada
    ///
    /// # Pipeline (Ford Assembly Line Pattern)
    /// 1. Consultar predictor (si disponible) - <500ms
    /// 2. Si riesgo crítico: bloquear y reportar
    /// 3. Ejecutar agente seleccionado
    /// 4. Retornar resultado con metadata de predicción
    pub async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let agent_name = self.resolve_agent(task);

        // 1. Consultar predictor (Máxima Excelencia: en TODO momento)
        let prediction_metadata = if let Some(predictor) = &self.predictor {
            match self.predict_before_execution(predictor, task, &agent_name).await {
                Ok(meta) => Some(meta),
                Err(e) => {
                    tracing::warn!("Predictor unavailable, proceeding without prediction: {}", e);
                    None
                }
            }
        } else {
            None
        };

        // 2. Verificar riesgo crítico
        if let Some(predictor) = &self.predictor {
            if let Some(meta) = &prediction_metadata {
                if predictor.is_critical_risk(meta) {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        agent_name,
                        format!(
                            "CRITICAL RISK DETECTED: {}. Execution blocked.",
                            predictor.format_recommendation(meta)
                        ),
                        start.elapsed().as_millis() as u64,
                    );
                }
            }
        }

        // 3. Ejecutar agente
        let result = if let Some(agent) = self.agents.get(&agent_name) {
            agent.execute(task).await
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                agent_name.clone(),
                format!("Agent '{}' not registered in orchestrator", agent_name),
                start.elapsed().as_millis() as u64,
            )
        };

        // 4. Enriquecer resultado con metadata de predicción
        let mut enriched_result = result;
        if let Some(mut result_value) = enriched_result.result.as_object_mut() {
            if let Some(meta) = prediction_metadata {
                result_value.insert(
                    "prediction_metadata".to_string(),
                    serde_json::json!({
                        "confidence": meta.confidence,
                        "risk_level": meta.risk_level,
                        "suggested_action": meta.suggested_action,
                        "technical_debt_score": meta.technical_debt_score,
                    }),
                );
            }
        }

        enriched_result
    }

    /// Consulta al predictor antes de ejecutar
    async fn predict_before_execution(
        &self,
        predictor: &crate::services::PredictorService,
        task: &Task,
        agent_name: &str,
    ) -> Result<crate::services::PredictionResponse, anyhow::Error> {
        let code_context = serde_json::to_string(task).unwrap_or_default();

        let request = crate::services::PredictionRequest {
            code_context,
            task_type: task.task_type.clone(),
            agent_context: agent_name.to_string(),
            domain: "autonomous_execution".to_string(),
        };

        predictor.predict_before_execution(request).await
    }

    /// Ejecuta un pipeline secuencial de tareas (Ford Assembly Line)
    ///
    /// # Pattern
    /// - Task 1 → completa → Task 2 → completa → Task 3 → ...
    /// - Cada paso espera al anterior (no paralelo)
    /// - Si un paso falla: reporta error pero NO detiene pipeline completo
    pub async fn execute_pipeline(&self, pipeline: Vec<Task>) -> Vec<SubagentResult> {
        let mut results = Vec::new();

        for (index, task) in pipeline.iter().enumerate() {
            tracing::info!("Executing pipeline step {}/{}", index + 1, pipeline.len());

            let result = self.execute(task).await;
            results.push(result);

            // Si falla, log pero continuar con siguiente paso (resilience)
            if !results.last().map(|r| r.success).unwrap_or(true) {
                tracing::warn!("Pipeline step {} failed, continuing with next step", index + 1);
            }
        }

        results
    }
}

impl Default for SubagentOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

/// Subagent trait - base for all autonomous agents
#[async_trait]
pub trait Subagent: Send + Sync {
    /// Execute the subagent task
    async fn execute(&self, task: &Task) -> SubagentResult;

    /// Get the agent name
    fn name(&self) -> String;

    /// Get the agent capabilities
    fn capabilities(&self) -> Vec<String>;

    /// Get the agent priority (higher = more important)
    fn priority(&self) -> u32;

    /// Clone the agent as a boxed trait object
    fn clone_box(&self) -> Box<dyn Subagent>;
}

// Subagents will be integrated in Phase 2 when dependencies are resolved
// pub mod agent_evolution;
// pub mod agent_mesh;
// pub mod agent_registry;
// pub mod auto_format_agent;
// pub mod auto_repair_agent;
// pub mod autodiscovery;
// pub mod cicd_prediction_agent;
// pub mod code_generation_agent;
// pub mod code_quality_agent;
// pub mod compiler_fix_agent;
// pub mod dataviz;
// pub mod debt_tracker;
// pub mod dependency_fix_agent;
// pub mod document_writer_agent;
// pub mod documentation_agent;
// pub mod generator;
// pub mod investigation; // Depends on web_search_client - needs migration
// pub mod migration_validator_agent;
pub mod predictions; // Re-enabled with rust-shared-modules
// pub mod review;
// pub mod security_agent;
// pub mod test_execution_agent;
// pub mod testing;
// pub mod warning_cleaner_agent;

// Additional modules (infrastructure)
// pub mod cancellation;
// pub mod code_execution_bridge;
// pub mod concurrency;
// pub mod continuous_feedback_loop;
// pub mod cross_agent_learning_layer;
// pub mod executor_engine;
// pub mod performance_monitor;
// pub mod roadmap_orchestration;
// pub mod shared_result;
// pub mod source_snapshot;
// pub mod state_inspector;
// pub mod streaming_subagent;
// pub mod task_router;
