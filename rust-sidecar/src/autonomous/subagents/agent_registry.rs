//! Registro y descubrimiento de subagentes con categorización y tracking de capacidades

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Identificador de un subagente
pub type AgentId = String;

/// Categorías de subagentes del sistema
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AgentCategory {
    Generator,
    Prediction,
    Testing,
    Investigation,
    Learning,
}

/// Estado de disponibilidad del agente
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AvailabilityStatus {
    Available,
    Busy,
    Degraded,
    Offline,
}

impl Default for AvailabilityStatus {
    fn default() -> Self {
        Self::Available
    }
}

/// Métrica de rendimiento por agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub total_executions: u64,
    pub successful_executions: u64,
    pub avg_duration_ms: f64,
    pub quality_score: f64,       // 0.0 - 1.0
    pub resource_efficiency: f64, // 0.0 - 1.0
    pub last_updated: DateTime<Utc>,
}

impl Default for PerformanceMetrics {
    fn default() -> Self {
        Self {
            total_executions: 0,
            successful_executions: 0,
            avg_duration_ms: 0.0,
            quality_score: 1.0,
            resource_efficiency: 1.0,
            last_updated: Utc::now(),
        }
    }
}

impl PerformanceMetrics {
    pub fn update(&mut self, success: bool, duration_ms: u64, quality: f64) {
        self.total_executions += 1;
        if success {
            self.successful_executions += 1;
        }

        let total_time = self.avg_duration_ms * (self.total_executions - 1) as f64;
        self.avg_duration_ms = (total_time + duration_ms as f64) / self.total_executions as f64;

        // Exponential moving average for quality
        self.quality_score = (self.quality_score * 0.8) + (quality.clamp(0.0, 1.0) * 0.2);
        self.last_updated = Utc::now();
    }

    pub fn success_rate(&self) -> f64 {
        if self.total_executions == 0 {
            1.0
        } else {
            self.successful_executions as f64 / self.total_executions as f64
        }
    }
}

/// Metadatos completos de un subagente registrado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentMetadata {
    pub id: AgentId,
    pub name: String,
    pub category: AgentCategory,
    pub capabilities: Vec<String>,
    pub last_active: DateTime<Utc>,
    pub current_load: f64, // 0.0 - 1.0
    pub availability: AvailabilityStatus,
}

/// Registro unificado de subagentes y sus capacidades
#[derive(Debug, Default)]
pub struct AgentRegistry {
    agents: Arc<RwLock<HashMap<AgentId, AgentMetadata>>>,
    capabilities_index: Arc<RwLock<HashMap<String, Vec<AgentId>>>>,
    performance_index: Arc<RwLock<HashMap<AgentId, PerformanceMetrics>>>,
}

impl AgentRegistry {
    pub fn new() -> Self {
        let registry = Self {
            agents: Arc::new(RwLock::new(HashMap::new())),
            capabilities_index: Arc::new(RwLock::new(HashMap::new())),
            performance_index: Arc::new(RwLock::new(HashMap::new())),
        };
        registry.register_initial_22_subagents();
        registry
    }

    /// Inicializa los 23 subagentes especializados documentados en la arquitectura
    /// (22 originales + 1 adicional para IDE: TerminalCommandPredictionAgent)
    fn register_initial_22_subagents(&self) {
        let initial_agents = vec![
            // 5 Generator Subagents
            (
                "CodeGenerator",
                AgentCategory::Generator,
                vec!["code_generation", "rust_codegen", "typescript_codegen"],
            ),
            (
                "AppGenerator",
                AgentCategory::Generator,
                vec!["app_scaffolding", "full_stack_create", "repo_init"],
            ),
            (
                "ComponentGenerator",
                AgentCategory::Generator,
                vec!["ui_components", "react_templates", "design_tokens"],
            ),
            (
                "DataVizAgent",
                AgentCategory::Generator,
                vec!["data_visualization", "charts", "metrics_dashboard"],
            ),
            (
                "MediaGenerator",
                AgentCategory::Generator,
                vec!["neural_media", "asset_generation", "media_templates"],
            ),
            // 7 Prediction Subagents
            (
                "TechnologyPredictor",
                AgentCategory::Prediction,
                vec!["tech_radar", "stack_selection", "radar_signals"],
            ),
            (
                "ArchitecturePredictor",
                AgentCategory::Prediction,
                vec!["arch_evaluation", "drift_detection", "pattern_analysis"],
            ),
            (
                "PerformancePredictor",
                AgentCategory::Prediction,
                vec!["latency_prediction", "resource_forecast", "profiling"],
            ),
            (
                "SecurityPredictor",
                AgentCategory::Prediction,
                vec![
                    "vulnerability_prediction",
                    "zero_day_defense",
                    "threat_modeling",
                ],
            ),
            (
                "CompliancePredictor",
                AgentCategory::Prediction,
                vec!["esg_compliance", "gdpr_audit", "legal_risk"],
            ),
            (
                "BusinessPredictor",
                AgentCategory::Prediction,
                vec!["revenue_impact", "roi_forecast", "market_fit"],
            ),
            (
                "InnovationPredictor",
                AgentCategory::Prediction,
                vec!["emerging_tech", "novelty_score", "patent_landscape"],
            ),
            // 4 Testing Subagents
            (
                "UnitTestAgent",
                AgentCategory::Testing,
                vec!["unit_test", "mocking", "coverage"],
            ),
            (
                "IntegrationTestAgent",
                AgentCategory::Testing,
                vec!["integration_test", "api_test", "db_test"],
            ),
            (
                "E2ETestAgent",
                AgentCategory::Testing,
                vec!["e2e_test", "browser_simulation", "user_flows"],
            ),
            (
                "SecurityTestAgent",
                AgentCategory::Testing,
                vec!["security_audit", "penetration_test", "dependency_check"],
            ),
            // 3 Investigation Subagents
            (
                "CodeAnalysisAgent",
                AgentCategory::Investigation,
                vec![
                    "static_analysis",
                    "ast_traversal",
                    "complexity",
                    "code_analysis", // IDE hook compatibility
                ],
            ),
            (
                "DependencyAnalysisAgent",
                AgentCategory::Investigation,
                vec!["dependency_graph", "vulnerability_scan", "license_audit"],
            ),
            (
                "ArchitectureAnalysisAgent",
                AgentCategory::Investigation,
                vec!["system_boundary", "coupling_analysis", "dead_code"],
            ),
            // 3 Learning Subagents
            (
                "CrossAgentLearning",
                AgentCategory::Learning,
                vec![
                    "cross_agent_sync",
                    "pattern_propagation",
                    "knowledge_transfer",
                    "meta_learning",       // IDE hook compatibility
                    "feedback_collection", // IDE hook compatibility
                ],
            ),
            (
                "PatternMiningAgent",
                AgentCategory::Learning,
                vec![
                    "pattern_mining",
                    "clustering",
                    "anomaly_mining",
                    "pattern_detection", // IDE hook compatibility
                ],
            ),
            (
                "EvolutionAgent",
                AgentCategory::Learning,
                vec![
                    "genetic_evolution",
                    "self_assessment",
                    "capability_expansion",
                ],
            ),
            // IDE-specific subagent for terminal command prediction
            (
                "TerminalCommandPredictionAgent",
                AgentCategory::Prediction,
                vec![
                    "terminal_command_prediction", // IDE hook compatibility
                    "command_suggestion",
                    "shell_completion",
                ],
            ),
        ];

        let mut agents_guard = futures::executor::block_on(self.agents.write());
        let mut caps_guard = futures::executor::block_on(self.capabilities_index.write());
        let mut perf_guard = futures::executor::block_on(self.performance_index.write());

        for (name, category, caps) in initial_agents {
            let id = name.to_string();
            let caps_vec: Vec<String> = caps.into_iter().map(|s| s.to_string()).collect();

            for cap in &caps_vec {
                caps_guard
                    .entry(cap.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }

            agents_guard.insert(
                id.clone(),
                AgentMetadata {
                    id: id.clone(),
                    name: name.to_string(),
                    category,
                    capabilities: caps_vec,
                    last_active: Utc::now(),
                    current_load: 0.0,
                    availability: AvailabilityStatus::Available,
                },
            );

            perf_guard.insert(id, PerformanceMetrics::default());
        }
    }

    pub async fn register_agent(&self, metadata: AgentMetadata) {
        let mut agents = self.agents.write().await;
        let mut caps = self.capabilities_index.write().await;
        let mut perf = self.performance_index.write().await;

        for cap in &metadata.capabilities {
            caps.entry(cap.clone())
                .or_insert_with(Vec::new)
                .push(metadata.id.clone());
        }

        perf.entry(metadata.id.clone())
            .or_insert_with(PerformanceMetrics::default);

        agents.insert(metadata.id.clone(), metadata);
    }

    pub async fn get_agent(&self, id: &str) -> Option<AgentMetadata> {
        self.agents.read().await.get(id).cloned()
    }

    pub async fn list_agents(&self) -> Vec<AgentMetadata> {
        self.agents.read().await.values().cloned().collect()
    }

    pub async fn get_agents_by_capability(&self, capability: &str) -> Vec<AgentId> {
        self.capabilities_index
            .read()
            .await
            .get(capability)
            .cloned()
            .unwrap_or_default()
    }

    pub async fn get_performance(&self, id: &str) -> PerformanceMetrics {
        self.performance_index
            .read()
            .await
            .get(id)
            .cloned()
            .unwrap_or_default()
    }

    pub async fn update_performance(
        &self,
        id: &str,
        success: bool,
        duration_ms: u64,
        quality: f64,
    ) {
        let mut perf = self.performance_index.write().await;
        let metrics = perf.entry(id.to_string()).or_default();
        metrics.update(success, duration_ms, quality);
    }

    pub async fn update_load(&self, id: &str, load: f64) {
        let mut agents = self.agents.write().await;
        if let Some(agent) = agents.get_mut(id) {
            agent.current_load = load.clamp(0.0, 1.0);
            agent.last_active = Utc::now();
            agent.availability = if agent.current_load >= 0.95 {
                AvailabilityStatus::Busy
            } else {
                AvailabilityStatus::Available
            };
        }
    }

    pub async fn total_agents_count(&self) -> usize {
        self.agents.read().await.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_agent_registry_initialization_23_subagents() {
        let registry = AgentRegistry::new();
        assert_eq!(registry.total_agents_count().await, 23);

        let code_gen = registry.get_agent("CodeGenerator").await;
        assert!(code_gen.is_some());
        assert_eq!(code_gen.unwrap().category, AgentCategory::Generator);

        let security_pred = registry.get_agent("SecurityPredictor").await;
        assert!(security_pred.is_some());
        assert_eq!(security_pred.unwrap().category, AgentCategory::Prediction);

        // Verify IDE-specific capabilities are registered
        let code_analysis_agents = registry.get_agents_by_capability("code_analysis").await;
        assert!(
            !code_analysis_agents.is_empty(),
            "code_analysis capability should exist"
        );

        let meta_learning_agents = registry.get_agents_by_capability("meta_learning").await;
        assert!(
            !meta_learning_agents.is_empty(),
            "meta_learning capability should exist"
        );

        let pattern_detection_agents = registry.get_agents_by_capability("pattern_detection").await;
        assert!(
            !pattern_detection_agents.is_empty(),
            "pattern_detection capability should exist"
        );

        let feedback_collection_agents = registry
            .get_agents_by_capability("feedback_collection")
            .await;
        assert!(
            !feedback_collection_agents.is_empty(),
            "feedback_collection capability should exist"
        );

        let terminal_cmd_agents = registry
            .get_agents_by_capability("terminal_command_prediction")
            .await;
        assert!(
            !terminal_cmd_agents.is_empty(),
            "terminal_command_prediction capability should exist"
        );
    }

    #[tokio::test]
    async fn test_capability_index_lookup() {
        let registry = AgentRegistry::new();
        let codegen_agents = registry.get_agents_by_capability("code_generation").await;
        assert!(codegen_agents.contains(&"CodeGenerator".to_string()));

        let audit_agents = registry.get_agents_by_capability("security_audit").await;
        assert!(audit_agents.contains(&"SecurityTestAgent".to_string()));

        // Test IDE-specific capabilities
        let code_analysis_agents = registry.get_agents_by_capability("code_analysis").await;
        assert!(code_analysis_agents.contains(&"CodeAnalysisAgent".to_string()));

        let meta_learning_agents = registry.get_agents_by_capability("meta_learning").await;
        assert!(meta_learning_agents.contains(&"CrossAgentLearning".to_string()));

        let pattern_detection_agents = registry.get_agents_by_capability("pattern_detection").await;
        assert!(pattern_detection_agents.contains(&"PatternMiningAgent".to_string()));

        let feedback_collection_agents = registry
            .get_agents_by_capability("feedback_collection")
            .await;
        assert!(feedback_collection_agents.contains(&"CrossAgentLearning".to_string()));

        let terminal_cmd_agents = registry
            .get_agents_by_capability("terminal_command_prediction")
            .await;
        assert!(terminal_cmd_agents.contains(&"TerminalCommandPredictionAgent".to_string()));
    }

    #[tokio::test]
    async fn test_performance_update() {
        let registry = AgentRegistry::new();
        registry
            .update_performance("CodeGenerator", true, 150, 0.95)
            .await;
        let perf = registry.get_performance("CodeGenerator").await;

        assert_eq!(perf.total_executions, 1);
        assert_eq!(perf.successful_executions, 1);
        assert_eq!(perf.avg_duration_ms, 150.0);
    }
}
