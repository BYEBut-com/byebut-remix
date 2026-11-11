//! Grafo de conocimiento compartido inter-agente y minería de patrones

use crate::autonomous::subagents::agent_registry::{AgentCategory, AgentId, AgentRegistry};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

/// Identificador de nodo de conocimiento
pub type KnowledgeId = String;

/// Tipos de conocimiento
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum KnowledgeType {
    CodePattern,
    ArchitecturePattern,
    AntiPattern,
    BestPractice,
    SolutionTemplate,
    FailureCase,
}

/// Nodo en el grafo de conocimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeNode {
    pub id: KnowledgeId,
    pub knowledge_type: KnowledgeType,
    pub domain: String,
    pub title: String,
    pub content: serde_json::Value,
    pub contributors: Vec<AgentId>,
    pub usage_count: u64,
    pub success_rate: f64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Conexión entre nodos de conocimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEdge {
    pub source: KnowledgeId,
    pub target: KnowledgeId,
    pub relation: String,
    pub weight: f64,
}

/// Grafo de Conocimiento Inter-Agente
#[derive(Debug, Default)]
pub struct KnowledgeGraph {
    nodes: Arc<RwLock<HashMap<KnowledgeId, KnowledgeNode>>>,
    edges: Arc<RwLock<Vec<KnowledgeEdge>>>,
    agent_contributions: Arc<RwLock<HashMap<AgentId, Vec<KnowledgeId>>>>,
}

impl KnowledgeGraph {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn add_node(
        &self,
        knowledge_type: KnowledgeType,
        domain: &str,
        title: &str,
        content: serde_json::Value,
        contributor: AgentId,
    ) -> KnowledgeId {
        let id = Uuid::new_v4().to_string();
        let node = KnowledgeNode {
            id: id.clone(),
            knowledge_type,
            domain: domain.to_string(),
            title: title.to_string(),
            content,
            contributors: vec![contributor.clone()],
            usage_count: 1,
            success_rate: 1.0,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let mut nodes = self.nodes.write().await;
        nodes.insert(id.clone(), node);

        let mut contribs = self.agent_contributions.write().await;
        contribs
            .entry(contributor)
            .or_insert_with(Vec::new)
            .push(id.clone());

        id
    }

    pub async fn add_edge(
        &self,
        source: KnowledgeId,
        target: KnowledgeId,
        relation: &str,
        weight: f64,
    ) {
        let edge = KnowledgeEdge {
            source,
            target,
            relation: relation.to_string(),
            weight,
        };
        let mut edges = self.edges.write().await;
        edges.push(edge);
    }

    pub async fn query_by_domain(&self, domain: &str) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;
        nodes
            .values()
            .filter(|n| n.domain == domain || n.domain == "all")
            .cloned()
            .collect()
    }

    pub async fn record_usage(&self, id: &str, success: bool) {
        let mut nodes = self.nodes.write().await;
        if let Some(node) = nodes.get_mut(id) {
            node.usage_count += 1;
            let success_val = if success { 1.0 } else { 0.0 };
            node.success_rate = (node.success_rate * 0.8) + (success_val * 0.2);
            node.updated_at = Utc::now();
        }
    }

    pub async fn total_nodes_count(&self) -> usize {
        self.nodes.read().await.len()
    }
}

/// Registro de ejecución para minería de patrones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionRecord {
    pub agent_id: AgentId,
    pub task_id: String,
    pub domain: String,
    pub success: bool,
    pub result: serde_json::Value,
    pub timestamp: DateTime<Utc>,
}

/// Motor de Minería de Patrones
pub struct PatternMiningEngine {
    execution_history: Arc<RwLock<Vec<ExecutionRecord>>>,
    knowledge_graph: Arc<KnowledgeGraph>,
}

impl PatternMiningEngine {
    pub fn new(knowledge_graph: Arc<KnowledgeGraph>) -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(Vec::new())),
            knowledge_graph,
        }
    }

    pub async fn record_execution(&self, record: ExecutionRecord) {
        let mut history = self.execution_history.write().await;
        history.push(record);
        if history.len() > 1000 {
            history.remove(0);
        }
    }

    /// Analiza repeticiones exitosas y extrae patrones de solución reutilizables
    pub async fn mine_success_patterns(&self) -> Vec<KnowledgeId> {
        let history = self.execution_history.read().await;
        let mut domain_successes: HashMap<String, usize> = HashMap::new();

        for rec in history.iter().filter(|r| r.success) {
            *domain_successes.entry(rec.domain.clone()).or_insert(0) += 1;
        }

        let mut new_pattern_ids = Vec::new();
        for (domain, count) in domain_successes {
            if count >= 3 {
                // Minar nuevo patrón recurrente
                let pattern_id = self
                    .knowledge_graph
                    .add_node(
                        KnowledgeType::SolutionTemplate,
                        &domain,
                        &format!("Patrón frecuente descubierto en {}", domain),
                        serde_json::json!({
                            "occurrences": count,
                            "mined_at": Utc::now()
                        }),
                        "PatternMiningAgent".to_string(),
                    )
                    .await;
                new_pattern_ids.push(pattern_id);
            }
        }

        new_pattern_ids
    }
}

/// Propagación de mejores prácticas entre subagentes
pub struct PracticesPropagation {
    knowledge_graph: Arc<KnowledgeGraph>,
    agent_registry: Arc<AgentRegistry>,
}

impl PracticesPropagation {
    pub fn new(knowledge_graph: Arc<KnowledgeGraph>, agent_registry: Arc<AgentRegistry>) -> Self {
        Self {
            knowledge_graph,
            agent_registry,
        }
    }

    pub async fn propagate_best_practice(
        &self,
        origin_agent: &str,
        category: AgentCategory,
        title: &str,
        content: serde_json::Value,
    ) -> usize {
        let node_id = self
            .knowledge_graph
            .add_node(
                KnowledgeType::BestPractice,
                "cross_cutting",
                title,
                content,
                origin_agent.to_string(),
            )
            .await;

        let all_agents = self.agent_registry.list_agents().await;
        let target_agents: Vec<_> = all_agents
            .into_iter()
            .filter(|a| a.category == category && a.id != origin_agent)
            .collect();

        target_agents.len()
    }
}

/// Registro de fallo para clustering y diagnóstico conjunto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailureRecord {
    pub agent_id: AgentId,
    pub task_id: String,
    pub error: String,
    pub context: serde_json::Value,
    pub timestamp: DateTime<Utc>,
    pub resolution: Option<String>,
}

/// Análisis de Fallos Cross-Agent
pub struct FailureAnalysis {
    failure_log: Arc<RwLock<Vec<FailureRecord>>>,
    knowledge_graph: Arc<KnowledgeGraph>,
}

impl FailureAnalysis {
    pub fn new(knowledge_graph: Arc<KnowledgeGraph>) -> Self {
        Self {
            failure_log: Arc::new(RwLock::new(Vec::new())),
            knowledge_graph,
        }
    }

    pub async fn record_failure(&self, record: FailureRecord) {
        let mut log = self.failure_log.write().await;
        log.push(record);
        if log.len() > 500 {
            log.remove(0);
        }
    }

    pub async fn cluster_failures(&self) -> HashMap<String, usize> {
        let log = self.failure_log.read().await;
        let mut clusters: HashMap<String, usize> = HashMap::new();
        for fail in log.iter() {
            let key = fail.error.chars().take(40).collect::<String>();
            *clusters.entry(key).or_insert(0) += 1;
        }
        clusters
    }
}
