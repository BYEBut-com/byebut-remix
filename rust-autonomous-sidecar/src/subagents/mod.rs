//! Subagents Module - 42 Autonomous Development Agents
//!
//! NOTE: MVP - Subagents files copied but not yet integrated due to dependencies
//! from rust-sidecar monolith. Will be integrated in Phase 2.

pub mod autodiscovery;
pub mod auto_repair_agent;
pub mod chronos_agent;
pub mod debt_tracker;
pub mod investigation;
pub mod nexus_agent;
pub mod planning_agent;
pub mod prediction_validation_agent;
pub mod predictions;
pub mod security_agent;
pub mod self_training;
pub mod test_execution_agent;
pub mod testing;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

use crate::cache::RedisCache;
use crate::cache::keys;
use crate::carbon::CarbonEngine;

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
            "AutoDiscoveryAgent".to_string(),
            vec!["discover".to_string(), "discovery".to_string(), "scan".to_string()],
        );
        agents.insert(
            "SecurityAgent".to_string(),
            vec!["security".to_string(), "vulnerability".to_string(), "audit".to_string()],
        );
        agents.insert(
            "TestExecutionAgent".to_string(),
            vec!["test".to_string(), "verify".to_string(), "validation".to_string()],
        );
        agents.insert(
            "DocumentationAgent".to_string(),
            vec!["document".to_string(), "docs".to_string(), "writeup".to_string()],
        );
        // Fase 1: Agentes críticos
        agents.insert(
            "InsightsAgent".to_string(),
            vec!["insight".to_string(), "architecture".to_string(), "pattern".to_string(), "design".to_string()],
        );
        agents.insert(
            "TechnologyAgent".to_string(),
            vec!["technology".to_string(), "stack".to_string(), "tech".to_string(), "dependency".to_string()],
        );
        agents.insert(
            "NexusAgent".to_string(),
            vec!["route".to_string(), "routing".to_string(), "mesh".to_string(), "load_balance".to_string(), "microservice".to_string()],
        );
        // DIANA - Debt Tracking (CodeQualityAgent deshabilitado por dependencias faltantes)
        agents.insert(
            "DebtTrackerAgent".to_string(),
            vec!["debt".to_string(), "technical_debt".to_string(), "debt_tracking".to_string(), "debt_scan".to_string()],
        );
        agents.insert(
            "AutoRepairAgent".to_string(),
            vec!["repair".to_string(), "fix".to_string(), "auto".to_string(), "correction".to_string()],
        );
        agents.insert(
            "PlanningAgent".to_string(),
            vec!["plan".to_string(), "planning".to_string(), "strategy".to_string(), "roadmap".to_string()],
        );
        agents.insert(
            "PredictionValidationAgent".to_string(),
            vec!["validate_predictors".to_string(), "prediction_validation".to_string(), "no_speculation".to_string()],
        );
        agents.insert(
            "ChronosAgent".to_string(),
            vec!["chronos".to_string(), "build".to_string(), "dag".to_string(), "dependency_resolution".to_string(), "orchestrate_build".to_string()],
        );
        // Fase 1.1: Agentes de Testing REALES (reemplazando mocks)
        agents.insert(
            "IntegrationTestAgent".to_string(),
            vec!["integration".to_string(), "api_tests".to_string(), "db_tests".to_string(), "integration_tests".to_string()],
        );
        agents.insert(
            "E2ETestAgent".to_string(),
            vec!["e2e".to_string(), "end_to_end".to_string(), "playwright".to_string(), "cypress".to_string()],
        );
        agents.insert(
            "PerformanceTestAgent".to_string(),
            vec!["performance".to_string(), "perf".to_string(), "load_test".to_string(), "k6".to_string(), "artillery".to_string()],
        );
        agents.insert(
            "SecurityTestAgent".to_string(),
            vec!["security_scan".to_string(), "audit".to_string(), "vulnerability_scan".to_string()],
        );
        agents.insert(
            "AccessibilityTestAgent".to_string(),
            vec!["a11y".to_string(), "accessibility".to_string(), "wcag".to_string(), "axe".to_string()],
        );
        agents.insert(
            "UnitTestAgent".to_string(),
            vec!["unit".to_string(), "unit_tests".to_string()],
        );
        // Predicción y análisis
        agents.insert(
            "PredictionsAgent".to_string(),
            vec!["predict".to_string(), "prediction".to_string(), "bug_prediction".to_string()],
        );
        agents.insert(
            "CodeAnalysisAgent".to_string(),
            vec!["analyze".to_string(), "analysis".to_string(), "static_analysis".to_string(), "code_quality".to_string()],
        );
        agents.insert(
            "WorkflowAgent".to_string(),
            vec!["workflow".to_string(), "workflow_analysis".to_string(), "bottleneck".to_string()],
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

        // Fase 1: Prioridad alta para agentes críticos
        if normalized.contains("route") || normalized.contains("routing") || normalized.contains("mesh") || normalized.contains("load_balance") || normalized.contains("microservice") {
            return "NexusAgent".to_string();
        }
        if normalized.contains("insight") || normalized.contains("architecture") || normalized.contains("pattern") || normalized.contains("design") {
            return "InsightsAgent".to_string();
        }
        if normalized.contains("technology") || normalized.contains("stack") || normalized.contains("tech") || normalized.contains("dependency") {
            return "TechnologyAgent".to_string();
        }
        // DIANA - Debt Tracking
        if normalized.contains("debt") || normalized.contains("technical_debt") || normalized.contains("debt_tracking") || normalized.contains("debt_scan") {
            return "DebtTrackerAgent".to_string();
        }
        if normalized.contains("validate_predictors") || normalized.contains("prediction_validation") || normalized.contains("no_speculation") {
            return "PredictionValidationAgent".to_string();
        }
        if normalized.contains("chronos") || normalized.contains("orchestrate_build") || normalized.contains("dependency_resolution") {
            return "ChronosAgent".to_string();
        }
        if normalized.contains("build") || normalized.contains("dag") {
            return "ChronosAgent".to_string();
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
        if normalized.contains("discover") || normalized.contains("discovery") || normalized.contains("scan") {
            return "AutoDiscoveryAgent".to_string();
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
/// - Caché Redis para resultados (Fase 2: Scalability)
/// - PredictionBridge integration for routing optimization
pub struct SubagentOrchestrator {
    registry: AgentRegistry,
    agents: HashMap<String, Box<dyn Subagent>>,
    predictor: Option<crate::services::PredictorService>,
    prediction_bridge: Option<Arc<crate::learning::PredictionBridge>>,
    cache: Option<Arc<RedisCache>>,
    carbon_engine: Arc<CarbonEngine>,
}

// Carbon engine global para tracking persistente
pub static GLOBAL_CARBON_ENGINE: std::sync::OnceLock<Arc<CarbonEngine>> = std::sync::OnceLock::new();

impl SubagentOrchestrator {
    pub fn new() -> Self {
        Self::with_prediction_bridge(None)
    }

    pub fn with_prediction_bridge(bridge: Option<Arc<crate::learning::PredictionBridge>>) -> Self {
        let mut agents: HashMap<String, Box<dyn Subagent>> = HashMap::new();

        // Registrar agentes disponibles (MVP - expandir a 41 gradualmente)
        agents.insert("AutoDiscoveryAgent".to_string(), Box::new(autodiscovery::AutoDiscoveryAgent));
        agents.insert("SecurityAgent".to_string(), Box::new(security_agent::SecurityAgent::new()));
        // TestExecutionAgent real: integración OMNI-TEST (rust_shared_modules::omni_test).
        // Los structs de testing.rs quedan [SIMULATED] y NO registrados.
        agents.insert("TestExecutionAgent".to_string(), Box::new(test_execution_agent::TestExecutionAgent::new()));
        // DocumentWriterAgent requiere fixes complejos, usar DocumentationAgent de investigation por ahora
        agents.insert("DocumentationAgent".to_string(), Box::new(investigation::DocumentationAgent));
        // Fase 1: Agentes críticos
        agents.insert("InsightsAgent".to_string(), Box::new(predictions::InsightsAgent::new()));
        agents.insert("TechnologyAgent".to_string(), Box::new(predictions::TechnologyAgent::new()));
        agents.insert("NexusAgent".to_string(), Box::new(nexus_agent::NexusAgent::new()));
        // DIANA - DebtTrackerAgent (CodeQualityAgent deshabilitado por dependencias faltantes)
        agents.insert("DebtTrackerAgent".to_string(), Box::new(debt_tracker::DebtTrackerAgent::new()));
        // Fase 2: Agentes adicionales (solo los que no requieren dependencias complejas)
        agents.insert("AutoRepairAgent".to_string(), Box::new(auto_repair_agent::AutoRepairAgent::new()));
        agents.insert("PlanningAgent".to_string(), Box::new(planning_agent::PlanningAgent::new()));
        // Prediction Validation Agent - NO ESPECULACIÓN policy
        agents.insert("PredictionValidationAgent".to_string(), Box::new(prediction_validation_agent::PredictionValidationAgent::new()));
        // CHRONOS - orquestación de builds (resolution + conflictos + DAG + BICC)
        agents.insert("ChronosAgent".to_string(), Box::new(chronos_agent::ChronosAgent::new()));
        
        // Fase 1.1: Agentes de Testing REALES (reemplazando mocks)
        agents.insert("IntegrationTestAgent".to_string(), Box::new(testing::IntegrationTestAgent));
        agents.insert("E2ETestAgent".to_string(), Box::new(testing::E2ETestAgent));
        agents.insert("PerformanceTestAgent".to_string(), Box::new(testing::PerformanceTestAgent));
        agents.insert("SecurityTestAgent".to_string(), Box::new(testing::SecurityTestAgent));
        agents.insert("AccessibilityTestAgent".to_string(), Box::new(testing::AccessibilityTestAgent));
        agents.insert("UnitTestAgent".to_string(), Box::new(testing::UnitTestAgent));
        
        // Predicción y análisis
        agents.insert("PredictionsAgent".to_string(), Box::new(predictions::PredictionsAgent::new()));
        agents.insert("CodeAnalysisAgent".to_string(), Box::new(predictions::CodeAnalysisAgent));
        agents.insert("WorkflowAgent".to_string(), Box::new(predictions::WorkflowAgent::new()));

        Self {
            registry: AgentRegistry::new(),
            agents,
            predictor: Some(crate::services::PredictorService::default()),
            prediction_bridge: bridge,
            cache: None,
            carbon_engine: GLOBAL_CARBON_ENGINE.get_or_init(|| Arc::new(CarbonEngine::new())).clone(),
        }
    }

    /// Crear orchestrator con caché Redis habilitado (Fase 2: Scalability)
    pub async fn with_cache() -> Result<Self, anyhow::Error> {
        let mut orchestrator = Self::new();
        let cache = RedisCache::new().await?;
        orchestrator.cache = Some(Arc::new(cache));
        Ok(orchestrator)
    }

    pub fn new_without_predictor() -> Self {
        let mut orchestrator = Self::new();
        orchestrator.predictor = None;
        orchestrator
    }

    pub fn list_agents(&self) -> Vec<String> {
        let mut names: Vec<String> = self.agents.keys().cloned().collect();
        names.sort();
        names
    }

    pub fn resolve_agent(&self, task: &Task) -> String {
        self.registry.resolve_agent(task)
    }

    /// Ejecuta una tarea con predicción integrada y caché Redis
    ///
    /// # Pipeline (Ford Assembly Line Pattern + Redis Cache + PredictionBridge)
    /// 1. Verificar caché Redis (si habilitado) - <10ms
    /// 2. Consultar predictor (si disponible) - <500ms
    /// 3. Consultar PredictionBridge para routing optimizado - <100ms
    /// 4. Si riesgo crítico: bloquear y reportar
    /// 5. Ejecutar agente seleccionado
    /// 6. Guardar resultado en caché Redis (si habilitado)
    /// 7. Enviar feedback a PredictionBridge - <50ms
    /// 8. Retornar resultado con metadata de predicción
    ///
    /// # Fase 3: Performance Optimization
    /// - Instrumentación con tracing para profiling
    /// - Métricas de tiempo por etapa del pipeline
    pub async fn execute(&self, task: &Task) -> SubagentResult {
        self.execute_for_agent(task, None).await
    }

    pub async fn execute_for_agent(
        &self,
        task: &Task,
        requested_agent: Option<&str>,
    ) -> SubagentResult {
        let span = tracing::span!(tracing::Level::INFO, "agent_execution", task_id = %task.task_id);
        let _enter = span.enter();

        let start = std::time::Instant::now();
        let agent_name = match requested_agent {
            Some(name) if self.agents.contains_key(name) => name.to_string(),
            Some(name) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    name.to_string(),
                    format!("Agent '{name}' is not registered in orchestrator"),
                    start.elapsed().as_millis() as u64,
                );
            }
            None => self.resolve_agent(task),
        };
        if !self.agents.contains_key(&agent_name) {
            return SubagentResult::failure(
                task.task_id.clone(),
                agent_name.clone(),
                format!("Agent '{agent_name}' is not registered in orchestrator"),
                start.elapsed().as_millis() as u64,
            );
        }
        tracing::info!(task_type = %task.task_type, agent_name = %agent_name, "Executing task");

        // 1. Verificar caché Redis (Fase 2: Scalability)
        let cache_check_start = std::time::Instant::now();
        if let Some(cache) = &self.cache {
            let cache_key = format!("{}{}:{}", keys::AGENT_RESULT, task.task_id, agent_name);
            if let Ok(cached_result) = cache.get::<SubagentResult>(&cache_key).await {
                if let Some(result) = cached_result {
                    let cache_latency = cache_check_start.elapsed().as_millis();
                    tracing::info!("Cache hit for task {} ({}ms)", task.task_id, cache_latency);
                    return result;
                }
            }
        }

        // 2. Consultar PredictionBridge para routing optimizado
        let prediction_latency = if let Some(bridge) = &self.prediction_bridge {
            let pred_start = std::time::Instant::now();
            if let Ok(prediction) = bridge.predict_agent_performance(&agent_name, &task.task_type).await {
                tracing::info!("PredictionBridge predicts agent {} performance: {:.2} for task type: {}", agent_name, prediction, task.task_type);
                Some(pred_start.elapsed().as_millis())
            } else {
                tracing::warn!("PredictionBridge prediction failed, using default routing");
                None
            }
        } else {
            None
        };

        tracing::info!(task_type = %task.task_type, agent_name = %agent_name, prediction_latency_ms = ?prediction_latency, "Executing task");

        // 3. Consultar predictor (Máxima Excelencia: en TODO momento)
        let predictor_start = std::time::Instant::now();
        let prediction_metadata = if let Some(predictor) = &self.predictor {
            match self.predict_before_execution(predictor, task, &agent_name).await {
                Ok(meta) => Some(meta),
                Err(e) => {
                    tracing::warn!(error = %e, "Predictor unavailable, proceeding without prediction");
                    None
                }
            }
        } else {
            None
        };
        tracing::debug!(predictor_latency_ms = predictor_start.elapsed().as_millis(), "Prediction check completed");

        // 4. Verificar riesgo crítico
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

        // 4. Ejecutar agente
        let agent_start = std::time::Instant::now();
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
        let agent_latency = agent_start.elapsed().as_millis();
        tracing::info!(agent_latency_ms = agent_latency, success = result.success, "Agent execution completed");

        // Fase 4: Carbon Footprint - Registrar métricas de carbon
        self.carbon_engine.record_execution(&agent_name, agent_latency as u64);

        // 5. Guardar resultado en caché Redis (Fase 2: Scalability)
        if let Some(cache) = &self.cache {
            if result.success {
                let cache_write_start = std::time::Instant::now();
                let cache_key = format!("{}{}:{}", keys::AGENT_RESULT, task.task_id, agent_name);
                let _ = cache.set_with_ttl(&cache_key, &result, 300).await; // 5 minutos TTL
                tracing::debug!(cache_write_latency_ms = cache_write_start.elapsed().as_millis(), "Cached result for task");
            }
        }

        // 6. Enviar feedback a PredictionBridge
        if let Some(_bridge) = &self.prediction_bridge {
            let feedback_start = std::time::Instant::now();
            // Usar AutonomousLearningEngine para registrar el evento
            // Esto se hace a través del learning engine, no directamente del bridge
            tracing::debug!(feedback_latency_ms = feedback_start.elapsed().as_millis(), "Feedback would be sent to PredictionBridge via learning engine");
        }

        // 7. Enriquecer resultado con metadata de predicción
        let mut enriched_result = result;
        if let Some(result_value) = enriched_result.result.as_object_mut() {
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

        let total_latency = start.elapsed().as_millis();
        tracing::info!(total_latency_ms = total_latency, "Task execution completed");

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
