//! Cross-Agent Learning — Aprendizaje cruzado entre TODOS los agentes
//!
//! Este módulo conecta los loops de aprendizaje de TODOS los sistemas:
//! - Swarm LearningAgent ↔ MetaLearning (autonomous)
//! - Biological immune patterns ↔ Self-Healing (autonomous)
//! - Knowledge Graph insights ↔ Prediction Engine
//! - Code Generator patterns ↔ Pattern Repository
//! - Blockchain consensus ↔ Biological swarm consensus
//!
//! COHESIÓN: Punto único de transferencia de aprendizaje.
//! DISREGACIÓN: Cada transferencia es independiente y tolerante a fallos.
//! INTUICIÓN: Busca patrones cross-domain que un solo agente no detectaría.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

use crate::modules::multi_agent_capture::{AgentType, CapturedEvent, CapturedEventKind};
use crate::modules::universal_knowledge_graph::{
    KnowledgeCategory, KnowledgeNode, UniversalKnowledgeGraph,
};

// ============================================================================
// TIPOS DE TRANSFERENCIA
// ============================================================================

/// Tipo de transferencia de aprendizaje
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransferType {
    /// Swarm threshold → Autonomous strategy
    SwarmToAutonomous,
    /// Autonomous pattern → Swarm decision
    AutonomousToSwarm,
    /// Biological healing → Code quality
    BiologicalToCodeQuality,
    /// Code quality metrics → Biological thresholds
    CodeQualityToBiological,
    /// Prediction accuracy → Learning strategy
    PredictionToLearning,
    /// Knowledge Graph → Code generation
    KnowledgeToCodeGen,
    /// Blockchain consensus → Decision confidence
    BlockchainToDecision,
    /// Any → Knowledge Graph (universal sink)
    AnyToKnowledgeGraph,
}

/// Registro de transferencia completada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferRecord {
    pub transfer_id: String,
    pub transfer_type: TransferType,
    pub from_agent: AgentType,
    pub to_agent: AgentType,
    pub insight_transferred: String,
    pub confidence: f64,
    pub was_applied: bool,
    pub improvement_delta: Option<f64>,
    pub transferred_at: DateTime<Utc>,
}

/// Insight extraído de un agente para transferir a otro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossAgentInsight {
    pub source_agent: AgentType,
    pub insight_type: InsightType,
    pub content: String,
    pub confidence: f64,
    pub applicable_to: Vec<AgentType>,
    pub tags: Vec<String>,
    pub metrics: HashMap<String, f64>,
}

/// Tipo de insight
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InsightType {
    /// Threshold ajustado exitosamente
    ThresholdAdjustment {
        parameter: String,
        old_value: f64,
        new_value: f64,
    },
    /// Patrón de éxito descubierto
    SuccessPattern { domain: String, pattern: String },
    /// Error resuelto
    ErrorResolution {
        error_type: String,
        resolution: String,
    },
    /// Anomalía detectada
    AnomalyPattern {
        anomaly_type: String,
        frequency: f64,
    },
    /// Predicción verificada
    PredictionVerified {
        predicted: f64,
        actual: f64,
        accuracy: f64,
    },
    /// Consenso alcanzado
    ConsensusOutcome {
        participants: u32,
        agreement_ratio: f64,
    },
}

/// Métricas de aprendizaje cruzado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossLearningMetrics {
    pub total_transfers: u64,
    pub successful_transfers: u64,
    pub avg_improvement_delta: f64,
    pub transfers_by_type: HashMap<String, u64>,
    pub most_valuable_source: Option<AgentType>,
    pub most_valuable_target: Option<AgentType>,
    pub last_transfer_at: Option<DateTime<Utc>>,
}

// ============================================================================
// CROSS-AGENT LEARNING ENGINE
// ============================================================================

/// Motor de aprendizaje cruzado entre agentes
///
/// Observa eventos de MultiAgentCapture, extrae insights,
/// y los transfiere entre agentes del sistema.
pub struct CrossAgentLearning {
    /// Knowledge Graph compartido
    knowledge_graph: Arc<UniversalKnowledgeGraph>,
    /// Historial de transferencias
    transfer_history: Arc<RwLock<Vec<TransferRecord>>>,
    /// Insights pendientes de aplicar
    pending_insights: Arc<RwLock<Vec<CrossAgentInsight>>>,
    /// Métricas
    metrics: Arc<RwLock<CrossLearningMetrics>>,
    /// Máximo de transferencias en historial
    max_history: usize,
}

impl CrossAgentLearning {
    pub fn new(knowledge_graph: Arc<UniversalKnowledgeGraph>) -> Self {
        Self {
            knowledge_graph,
            transfer_history: Arc::new(RwLock::new(Vec::new())),
            pending_insights: Arc::new(RwLock::new(Vec::new())),
            metrics: Arc::new(RwLock::new(CrossLearningMetrics {
                total_transfers: 0,
                successful_transfers: 0,
                avg_improvement_delta: 0.0,
                transfers_by_type: HashMap::new(),
                most_valuable_source: None,
                most_valuable_target: None,
                last_transfer_at: None,
            })),
            max_history: 10_000,
        }
    }

    // ── Procesamiento de eventos ───────────────────────────────────────────

    /// Procesar un evento capturado y extraer insights cross-agent
    pub async fn process_captured_event(&self, event: &CapturedEvent) {
        match event.event_kind {
            CapturedEventKind::Decision => {
                self.extract_decision_insight(event).await;
            }
            CapturedEventKind::HealingExecuted => {
                self.extract_healing_insight(event).await;
            }
            CapturedEventKind::ConsensusReached => {
                self.extract_consensus_insight(event).await;
            }
            CapturedEventKind::PatternRecorded => {
                self.extract_pattern_insight(event).await;
            }
            CapturedEventKind::AnomalyDetected => {
                self.extract_anomaly_insight(event).await;
            }
            CapturedEventKind::PredictionMade => {
                self.extract_prediction_insight(event).await;
            }
            _ => {
                // Captura genérica para el Knowledge Graph
                self.store_generic_knowledge(event).await;
            }
        }
    }

    /// Procesar batch de eventos
    pub async fn process_event_batch(&self, events: &[CapturedEvent]) {
        for event in events {
            self.process_captured_event(event).await;
        }
        info!(
            "[CrossAgentLearning] Processed batch of {} events",
            events.len()
        );
    }

    // ── Extracción de insights ─────────────────────────────────────────────

    async fn extract_decision_insight(&self, event: &CapturedEvent) {
        let confidence = event
            .payload
            .get("confidence")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);

        if confidence > 0.8 {
            let insight = CrossAgentInsight {
                source_agent: event.agent_type,
                insight_type: InsightType::SuccessPattern {
                    domain: event.agent_type.category().to_string(),
                    pattern: event
                        .payload
                        .get("action_proposed")
                        .and_then(|v| v.as_str())
                        .unwrap_or("unknown")
                        .to_string(),
                },
                content: format!(
                    "High-confidence decision from {:?}: {}",
                    event.agent_type,
                    event
                        .payload
                        .get("action_proposed")
                        .and_then(|v| v.as_str())
                        .unwrap_or("N/A")
                ),
                confidence,
                applicable_to: self.find_applicable_agents(event.agent_type),
                tags: vec!["decision".to_string(), "high_confidence".to_string()],
                metrics: HashMap::from([("confidence".to_string(), confidence)]),
            };
            self.pending_insights.write().await.push(insight);
        }
    }

    async fn extract_healing_insight(&self, event: &CapturedEvent) {
        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::ErrorResolution {
                error_type: event
                    .payload
                    .get("failure_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
                resolution: event
                    .payload
                    .get("fix_applied")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
            },
            content: format!("Healing insight from {:?}", event.agent_type),
            confidence: 0.85,
            applicable_to: vec![
                AgentType::AutonomousCodeQuality,
                AgentType::BiologicalImmune,
                AgentType::SwarmCodeImprovement,
            ],
            tags: vec!["healing".to_string(), "auto_repair".to_string()],
            metrics: HashMap::new(),
        };

        // Almacenar en Knowledge Graph
        let kg_node = KnowledgeNode {
            node_id: format!("healing-{}", event.event_id),
            category: KnowledgeCategory::ErrorResolution,
            title: format!("Healing: {:?}", event.agent_type),
            content: insight.content.clone(),
            source_agent: event.agent_type,
            confidence: insight.confidence,
            tags: insight.tags.clone(),
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_consensus_insight(&self, event: &CapturedEvent) {
        let participants = event
            .payload
            .get("participants")
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as u32;
        let agreement = event
            .payload
            .get("agreement_ratio")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);

        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::ConsensusOutcome {
                participants,
                agreement_ratio: agreement,
            },
            content: format!(
                "Consensus from {:?}: {} participants, {:.1}% agreement",
                event.agent_type,
                participants,
                agreement * 100.0
            ),
            confidence: agreement,
            applicable_to: vec![
                AgentType::BlockchainConsensus,
                AgentType::BiologicalSwarmConsensus,
                AgentType::SwarmOrchestrator,
            ],
            tags: vec!["consensus".to_string()],
            metrics: HashMap::from([
                ("participants".to_string(), participants as f64),
                ("agreement".to_string(), agreement),
            ]),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_pattern_insight(&self, event: &CapturedEvent) {
        let kg_node = KnowledgeNode {
            node_id: format!("pattern-{}", event.event_id),
            category: KnowledgeCategory::CodePattern,
            title: event
                .payload
                .get("pattern_name")
                .and_then(|v| v.as_str())
                .unwrap_or("Unknown Pattern")
                .to_string(),
            content: serde_json::to_string(&event.payload).unwrap_or_default(),
            source_agent: event.agent_type,
            confidence: 0.8,
            tags: vec![
                "pattern".to_string(),
                event.agent_type.category().to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
    }

    async fn extract_anomaly_insight(&self, event: &CapturedEvent) {
        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::AnomalyPattern {
                anomaly_type: event
                    .payload
                    .get("anomaly_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
                frequency: event
                    .payload
                    .get("frequency")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0),
            },
            content: format!("Anomaly from {:?}", event.agent_type),
            confidence: 0.7,
            applicable_to: vec![
                AgentType::LearningEngine,
                AgentType::PredictionLearning,
                AgentType::BiologicalImmune,
            ],
            tags: vec!["anomaly".to_string()],
            metrics: HashMap::new(),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_prediction_insight(&self, event: &CapturedEvent) {
        let predicted = event
            .payload
            .get("predicted")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let actual = event
            .payload
            .get("actual")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let accuracy = if predicted > 0.0 {
            1.0 - ((predicted - actual).abs() / predicted).min(1.0)
        } else {
            0.0
        };

        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::PredictionVerified {
                predicted,
                actual,
                accuracy,
            },
            content: format!(
                "Prediction verified: predicted={:.2}, actual={:.2}, accuracy={:.1}%",
                predicted,
                actual,
                accuracy * 100.0
            ),
            confidence: accuracy,
            applicable_to: vec![AgentType::PredictionLearning, AgentType::LearningEngine],
            tags: vec!["prediction".to_string(), "verification".to_string()],
            metrics: HashMap::from([
                ("predicted".to_string(), predicted),
                ("actual".to_string(), actual),
                ("accuracy".to_string(), accuracy),
            ]),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn store_generic_knowledge(&self, event: &CapturedEvent) {
        let kg_node = KnowledgeNode {
            node_id: format!("event-{}", event.event_id),
            category: KnowledgeCategory::DomainKnowledge,
            title: format!("{:?} from {:?}", event.event_kind, event.agent_type),
            content: serde_json::to_string(&event.payload).unwrap_or_default(),
            source_agent: event.agent_type,
            confidence: 0.5,
            tags: vec![event.agent_type.category().to_string()],
            related_files: Vec::new(),
            created_at: event.timestamp,
            last_accessed: event.timestamp,
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
    }

    // ── Aplicación de insights ─────────────────────────────────────────────

    /// Obtener insights pendientes para un agente específico
    pub async fn get_pending_insights_for(&self, agent_type: AgentType) -> Vec<CrossAgentInsight> {
        let insights = self.pending_insights.read().await;
        insights
            .iter()
            .filter(|i| i.applicable_to.contains(&agent_type))
            .cloned()
            .collect()
    }

    /// Registrar que un insight fue aplicado
    pub async fn record_transfer(
        &self,
        from_agent: AgentType,
        to_agent: AgentType,
        insight: &str,
        confidence: f64,
        improvement_delta: Option<f64>,
    ) {
        let record = TransferRecord {
            transfer_id: uuid::Uuid::new_v4().to_string(),
            transfer_type: self.infer_transfer_type(from_agent, to_agent),
            from_agent,
            to_agent,
            insight_transferred: insight.to_string(),
            confidence,
            was_applied: true,
            improvement_delta,
            transferred_at: Utc::now(),
        };

        let mut history = self.transfer_history.write().await;
        if history.len() >= self.max_history {
            history.drain(0..self.max_history / 10);
        }
        history.push(record);
        drop(history);

        // Actualizar métricas
        let mut metrics = self.metrics.write().await;
        metrics.total_transfers += 1;
        metrics.successful_transfers += 1;
        metrics.last_transfer_at = Some(Utc::now());

        let type_key = format!("{:?}", self.infer_transfer_type(from_agent, to_agent));
        *metrics.transfers_by_type.entry(type_key).or_default() += 1;

        if let Some(delta) = improvement_delta {
            let n = metrics.successful_transfers as f64;
            metrics.avg_improvement_delta = (metrics.avg_improvement_delta * (n - 1.0) + delta) / n;
        }

        info!(
            "[CrossAgentLearning] Transfer recorded: {:?} → {:?} (confidence: {:.2})",
            from_agent, to_agent, confidence
        );
    }

    // ── Consultas ──────────────────────────────────────────────────────────

    /// Obtener métricas de aprendizaje cruzado
    pub async fn get_metrics(&self) -> CrossLearningMetrics {
        self.metrics.read().await.clone()
    }

    /// Obtener historial de transferencias recientes
    pub async fn get_recent_transfers(&self, limit: usize) -> Vec<TransferRecord> {
        let history = self.transfer_history.read().await;
        history.iter().rev().take(limit).cloned().collect()
    }

    // ── Helpers ────────────────────────────────────────────────────────────

    /// Determinar qué agentes se beneficiarían del insight de este agente
    fn find_applicable_agents(&self, source: AgentType) -> Vec<AgentType> {
        match source.category() {
            "swarm" => vec![
                AgentType::LearningEngine,
                AgentType::PredictionLearning,
                AgentType::ExtraordinaryOrchestrator,
            ],
            "autonomous" => vec![
                AgentType::SwarmLearning,
                AgentType::PredictionLearning,
                AgentType::CodeGenerator,
            ],
            "biological" => vec![
                AgentType::AutonomousCodeQuality,
                AgentType::SwarmSecurity,
                AgentType::LearningEngine,
            ],
            "blockchain" => vec![
                AgentType::BiologicalSwarmConsensus,
                AgentType::SwarmOrchestrator,
                AgentType::PredictionLearning,
            ],
            "meta_system" => vec![
                AgentType::SwarmLearning,
                AgentType::AutonomousCodeQuality,
                AgentType::BiologicalImmune,
            ],
            _ => vec![AgentType::LearningEngine],
        }
    }

    /// Inferir tipo de transferencia desde source → target
    fn infer_transfer_type(&self, from: AgentType, to: AgentType) -> TransferType {
        match (from.category(), to.category()) {
            ("swarm", "autonomous") => TransferType::SwarmToAutonomous,
            ("autonomous", "swarm") => TransferType::AutonomousToSwarm,
            ("biological", "autonomous") | ("biological", "meta_system") => {
                TransferType::BiologicalToCodeQuality
            }
            ("autonomous", "biological") | ("meta_system", "biological") => {
                TransferType::CodeQualityToBiological
            }
            ("meta_system", "meta_system") => TransferType::PredictionToLearning,
            ("blockchain", _) => TransferType::BlockchainToDecision,
            _ => TransferType::AnyToKnowledgeGraph,
        }
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_process_decision_event() {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let learning = CrossAgentLearning::new(kg);

        let event = CapturedEvent {
            event_id: "test-1".to_string(),
            agent_type: AgentType::SwarmCurfew,
            event_kind: CapturedEventKind::Decision,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "action_proposed": "block_access",
                "confidence": 0.95,
                "was_executed": true,
            }),
            correlation_id: None,
        };

        learning.process_captured_event(&event).await;

        let insights = learning
            .get_pending_insights_for(AgentType::LearningEngine)
            .await;
        assert!(!insights.is_empty());
    }

    #[tokio::test]
    async fn test_record_transfer() {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let learning = CrossAgentLearning::new(kg);

        learning
            .record_transfer(
                AgentType::SwarmLearning,
                AgentType::PredictionLearning,
                "threshold adjustment for curfew",
                0.9,
                Some(0.05),
            )
            .await;

        let metrics = learning.get_metrics().await;
        assert_eq!(metrics.total_transfers, 1);
        assert_eq!(metrics.successful_transfers, 1);
    }
}
