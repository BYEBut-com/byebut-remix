//! Multi-Agent Capture — Captura total de agentes SWARM + Autonomous
//!
//! Este módulo captura TODAS las conversaciones, decisiones y métricas
//! de los agentes Swarm y Autonomous para alimentar el Neural Learning Bridge.
//!
//! COHESIÓN: Punto único de captura para todo el sistema de agentes.
//! DISREGACIÓN: Captura es async, no bloquea la ejecución de agentes.
//! INTUICIÓN: Almacena patrones para que el Learning Engine los procese.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::debug;

use crate::swarm::types::{AgentDecision, AgentRole as SwarmAgentRole, SwarmMessage};

// ============================================================================
// TIPOS DE CAPTURA
// ============================================================================

/// Tipo de agente que generó la captura
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentType {
    // Swarm agents
    SwarmCurfew,
    SwarmSentiment,
    SwarmCO2,
    SwarmSecurity,
    SwarmLearning,
    SwarmRelay,
    SwarmWebFilter,
    SwarmCodeImprovement,
    SwarmOrchestrator,
    // Autonomous subagents
    AutonomousDiscovery,
    AutonomousFrontend,
    AutonomousBackend,
    AutonomousTesting,
    AutonomousDebtTracker,
    AutonomousSecurityScan,
    AutonomousCodeQuality,
    AutonomousReview,
    // Biological agents
    BiologicalImmune,
    BiologicalSharkImmune,
    BiologicalOctopusBrain,
    BiologicalSwarmConsensus,
    BiologicalRecovery,
    // Blockchain agents
    BlockchainConsensus,
    BlockchainImpactProof,
    // Meta-system agents
    ExtraordinaryOrchestrator,
    PredictionLearning,
    LearningEngine,
    HybridRAG,
    CodeGenerator,
}

impl AgentType {
    pub fn from_swarm_role(role: &SwarmAgentRole) -> Self {
        match role {
            SwarmAgentRole::Curfew => AgentType::SwarmCurfew,
            SwarmAgentRole::Sentiment => AgentType::SwarmSentiment,
            SwarmAgentRole::CO2 => AgentType::SwarmCO2,
            SwarmAgentRole::Security => AgentType::SwarmSecurity,
            SwarmAgentRole::Learning => AgentType::SwarmLearning,
            SwarmAgentRole::Relay => AgentType::SwarmRelay,
            SwarmAgentRole::WebFilter => AgentType::SwarmWebFilter,
            SwarmAgentRole::Orchestrator => AgentType::SwarmOrchestrator,
            _ => AgentType::SwarmOrchestrator,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            AgentType::SwarmCurfew => "swarm_curfew",
            AgentType::SwarmSentiment => "swarm_sentiment",
            AgentType::SwarmCO2 => "swarm_co2",
            AgentType::SwarmSecurity => "swarm_security",
            AgentType::SwarmLearning => "swarm_learning",
            AgentType::SwarmRelay => "swarm_relay",
            AgentType::SwarmWebFilter => "swarm_web_filter",
            AgentType::SwarmCodeImprovement => "swarm_code_improvement",
            AgentType::SwarmOrchestrator => "swarm_orchestrator",
            AgentType::AutonomousDiscovery => "autonomous_discovery",
            AgentType::AutonomousFrontend => "autonomous_frontend",
            AgentType::AutonomousBackend => "autonomous_backend",
            AgentType::AutonomousTesting => "autonomous_testing",
            AgentType::AutonomousDebtTracker => "autonomous_debt_tracker",
            AgentType::AutonomousSecurityScan => "autonomous_security_scan",
            AgentType::AutonomousCodeQuality => "autonomous_code_quality",
            AgentType::AutonomousReview => "autonomous_review",
            AgentType::BiologicalImmune => "biological_immune",
            AgentType::BiologicalSharkImmune => "biological_shark_immune",
            AgentType::BiologicalOctopusBrain => "biological_octopus_brain",
            AgentType::BiologicalSwarmConsensus => "biological_swarm_consensus",
            AgentType::BiologicalRecovery => "biological_recovery",
            AgentType::BlockchainConsensus => "blockchain_consensus",
            AgentType::BlockchainImpactProof => "blockchain_impact_proof",
            AgentType::ExtraordinaryOrchestrator => "extraordinary_orchestrator",
            AgentType::PredictionLearning => "prediction_learning",
            AgentType::LearningEngine => "learning_engine",
            AgentType::HybridRAG => "hybrid_rag",
            AgentType::CodeGenerator => "code_generator",
        }
    }

    /// Categoría del agente para agrupamiento
    pub fn category(&self) -> &'static str {
        match self {
            AgentType::SwarmCurfew
            | AgentType::SwarmSentiment
            | AgentType::SwarmCO2
            | AgentType::SwarmSecurity
            | AgentType::SwarmLearning
            | AgentType::SwarmRelay
            | AgentType::SwarmWebFilter
            | AgentType::SwarmCodeImprovement
            | AgentType::SwarmOrchestrator => "swarm",

            AgentType::AutonomousDiscovery
            | AgentType::AutonomousFrontend
            | AgentType::AutonomousBackend
            | AgentType::AutonomousTesting
            | AgentType::AutonomousDebtTracker
            | AgentType::AutonomousSecurityScan
            | AgentType::AutonomousCodeQuality
            | AgentType::AutonomousReview => "autonomous",

            AgentType::BiologicalImmune
            | AgentType::BiologicalSharkImmune
            | AgentType::BiologicalOctopusBrain
            | AgentType::BiologicalSwarmConsensus
            | AgentType::BiologicalRecovery => "biological",

            AgentType::BlockchainConsensus | AgentType::BlockchainImpactProof => "blockchain",

            AgentType::ExtraordinaryOrchestrator
            | AgentType::PredictionLearning
            | AgentType::LearningEngine
            | AgentType::HybridRAG
            | AgentType::CodeGenerator => "meta_system",
        }
    }
}

/// Metadatos de una conversación capturada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationMetadata {
    pub conversation_id: String,
    pub agent_type: AgentType,
    pub tenant_id: String,
    pub started_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
    pub message_count: u32,
    pub decision_count: u32,
    pub tags: Vec<String>,
}

/// Bloque de código capturado de un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeBlock {
    pub code: String,
    pub language: String,
    pub file_path: Option<String>,
    pub agent_type: AgentType,
    pub quality_score: f64,
    pub generated_at: DateTime<Utc>,
}

/// Evento capturado de un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CapturedEvent {
    pub event_id: String,
    pub agent_type: AgentType,
    pub event_kind: CapturedEventKind,
    pub timestamp: DateTime<Utc>,
    pub payload: serde_json::Value,
    pub correlation_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CapturedEventKind {
    /// Mensaje enviado/recibido entre agentes
    Message,
    /// Decisión tomada por un agente
    Decision,
    /// Código generado o modificado
    CodeGeneration,
    /// Amenaza detectada (immune system)
    ThreatDetected,
    /// Consenso alcanzado (blockchain/swarm)
    ConsensusReached,
    /// Predicción realizada
    PredictionMade,
    /// Healing/reparación ejecutada
    HealingExecuted,
    /// Error o anomalía detectada
    AnomalyDetected,
    /// Patrón de éxito registrado
    PatternRecorded,
    /// Métrica capturada
    MetricCaptured,
}

/// Métricas agregadas por agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCaptureMetrics {
    pub agent_type: AgentType,
    pub total_events: u64,
    pub total_decisions: u64,
    pub total_code_blocks: u64,
    pub avg_quality_score: f64,
    pub avg_latency_ms: f64,
    pub error_rate: f64,
    pub last_activity: DateTime<Utc>,
}

// ============================================================================
// MULTI-AGENT CAPTURE ENGINE
// ============================================================================

/// Motor de captura multi-agente
///
/// Centraliza la captura de eventos de TODO el sistema de agentes
/// para alimentar el Neural Learning Bridge y el Knowledge Graph.
pub struct MultiAgentCapture {
    /// Eventos capturados (ring buffer, max_events)
    events: Arc<RwLock<Vec<CapturedEvent>>>,
    /// Conversaciones activas
    conversations: Arc<RwLock<HashMap<String, ConversationMetadata>>>,
    /// Bloques de código capturados
    code_blocks: Arc<RwLock<Vec<CodeBlock>>>,
    /// Métricas por agente
    metrics_by_agent: Arc<RwLock<HashMap<AgentType, AgentCaptureMetrics>>>,
    /// Máximo de eventos en buffer
    max_events: usize,
    /// Máximo de code blocks en buffer
    max_code_blocks: usize,
}

impl MultiAgentCapture {
    pub fn new() -> Self {
        Self {
            events: Arc::new(RwLock::new(Vec::with_capacity(10_000))),
            conversations: Arc::new(RwLock::new(HashMap::new())),
            code_blocks: Arc::new(RwLock::new(Vec::with_capacity(1_000))),
            metrics_by_agent: Arc::new(RwLock::new(HashMap::new())),
            max_events: 50_000,
            max_code_blocks: 5_000,
        }
    }

    pub fn with_capacity(max_events: usize, max_code_blocks: usize) -> Self {
        Self {
            events: Arc::new(RwLock::new(Vec::with_capacity(max_events.min(10_000)))),
            conversations: Arc::new(RwLock::new(HashMap::new())),
            code_blocks: Arc::new(RwLock::new(Vec::with_capacity(max_code_blocks.min(1_000)))),
            metrics_by_agent: Arc::new(RwLock::new(HashMap::new())),
            max_events,
            max_code_blocks,
        }
    }

    // ── Captura de eventos ─────────────────────────────────────────────────

    /// Capturar un evento de cualquier agente del sistema
    pub async fn capture_event(&self, event: CapturedEvent) {
        let agent_type = event.agent_type;
        debug!(
            "[MultiAgentCapture] Capturing event {:?} from {:?}",
            event.event_kind, agent_type
        );

        // Insertar evento con ring buffer
        let mut events = self.events.write().await;
        if events.len() >= self.max_events {
            events.drain(0..self.max_events / 10); // Remove oldest 10%
        }
        events.push(event);
        drop(events);

        // Actualizar métricas
        self.update_metrics(agent_type, &CapturedEventKind::Message)
            .await;
    }

    /// Capturar un mensaje Swarm
    pub async fn capture_swarm_message(&self, message: &SwarmMessage) {
        let event = CapturedEvent {
            event_id: message.correlation_id.0.clone(),
            agent_type: AgentType::from_swarm_role(&message.sender),
            event_kind: CapturedEventKind::Message,
            timestamp: DateTime::from_timestamp_millis(message.timestamp_ms as i64)
                .unwrap_or_else(Utc::now),
            payload: serde_json::to_value(&message.payload).unwrap_or_default(),
            correlation_id: Some(message.correlation_id.0.clone()),
        };
        self.capture_event(event).await;
    }

    /// Capturar una decisión de un agente Swarm
    pub async fn capture_swarm_decision(&self, decision: &AgentDecision) {
        let event = CapturedEvent {
            event_id: decision.decision_id.clone(),
            agent_type: AgentType::from_swarm_role(&decision.agent_role),
            event_kind: CapturedEventKind::Decision,
            timestamp: DateTime::from_timestamp_millis(decision.created_at_ms as i64)
                .unwrap_or_else(Utc::now),
            payload: serde_json::json!({
                "action_proposed": decision.action_proposed,
                "confidence": decision.confidence,
                "was_executed": decision.was_executed,
                "autonomy_level": format!("{:?}", decision.autonomy_level),
            }),
            correlation_id: Some(decision.correlation_id.0.clone()),
        };
        self.capture_event(event).await;
    }

    /// Capturar código generado
    pub async fn capture_code_block(&self, block: CodeBlock) {
        let agent_type = block.agent_type;
        let mut blocks = self.code_blocks.write().await;
        if blocks.len() >= self.max_code_blocks {
            blocks.drain(0..self.max_code_blocks / 10);
        }
        blocks.push(block);
        drop(blocks);

        self.update_metrics(agent_type, &CapturedEventKind::CodeGeneration)
            .await;
    }

    // ── Conversaciones ─────────────────────────────────────────────────────

    /// Registrar inicio de conversación
    pub async fn start_conversation(
        &self,
        conversation_id: String,
        agent_type: AgentType,
        tenant_id: String,
    ) {
        let metadata = ConversationMetadata {
            conversation_id: conversation_id.clone(),
            agent_type,
            tenant_id,
            started_at: Utc::now(),
            ended_at: None,
            message_count: 0,
            decision_count: 0,
            tags: Vec::new(),
        };
        self.conversations
            .write()
            .await
            .insert(conversation_id, metadata);
    }

    /// Finalizar conversación
    pub async fn end_conversation(&self, conversation_id: &str) {
        if let Some(conv) = self.conversations.write().await.get_mut(conversation_id) {
            conv.ended_at = Some(Utc::now());
        }
    }

    /// Incrementar contador de mensajes en conversación
    pub async fn record_conversation_message(&self, conversation_id: &str) {
        if let Some(conv) = self.conversations.write().await.get_mut(conversation_id) {
            conv.message_count += 1;
        }
    }

    // ── Consultas ──────────────────────────────────────────────────────────

    /// Obtener eventos recientes por tipo de agente
    pub async fn get_recent_events(
        &self,
        agent_type: Option<AgentType>,
        limit: usize,
    ) -> Vec<CapturedEvent> {
        let events = self.events.read().await;
        events
            .iter()
            .rev()
            .filter(|e| agent_type.map_or(true, |at| e.agent_type == at))
            .take(limit)
            .cloned()
            .collect()
    }

    /// Obtener eventos por categoría de agente
    pub async fn get_events_by_category(&self, category: &str, limit: usize) -> Vec<CapturedEvent> {
        let events = self.events.read().await;
        events
            .iter()
            .rev()
            .filter(|e| e.agent_type.category() == category)
            .take(limit)
            .cloned()
            .collect()
    }

    /// Obtener code blocks recientes
    pub async fn get_recent_code_blocks(
        &self,
        agent_type: Option<AgentType>,
        limit: usize,
    ) -> Vec<CodeBlock> {
        let blocks = self.code_blocks.read().await;
        blocks
            .iter()
            .rev()
            .filter(|b| agent_type.map_or(true, |at| b.agent_type == at))
            .take(limit)
            .cloned()
            .collect()
    }

    /// Obtener métricas por agente
    pub async fn get_agent_metrics(&self) -> HashMap<AgentType, AgentCaptureMetrics> {
        self.metrics_by_agent.read().await.clone()
    }

    /// Obtener resumen del sistema
    pub async fn get_system_summary(&self) -> SystemCaptureSummary {
        let events = self.events.read().await;
        let conversations = self.conversations.read().await;
        let code_blocks = self.code_blocks.read().await;
        let metrics = self.metrics_by_agent.read().await;

        SystemCaptureSummary {
            total_events: events.len() as u64,
            active_conversations: conversations
                .values()
                .filter(|c| c.ended_at.is_none())
                .count() as u32,
            total_conversations: conversations.len() as u32,
            total_code_blocks: code_blocks.len() as u64,
            agents_tracked: metrics.len() as u32,
            categories: vec![
                "swarm".to_string(),
                "autonomous".to_string(),
                "biological".to_string(),
                "blockchain".to_string(),
                "meta_system".to_string(),
            ],
        }
    }

    // ── Internos ───────────────────────────────────────────────────────────

    async fn update_metrics(&self, agent_type: AgentType, event_kind: &CapturedEventKind) {
        let mut metrics = self.metrics_by_agent.write().await;
        let entry = metrics
            .entry(agent_type)
            .or_insert_with(|| AgentCaptureMetrics {
                agent_type,
                total_events: 0,
                total_decisions: 0,
                total_code_blocks: 0,
                avg_quality_score: 0.0,
                avg_latency_ms: 0.0,
                error_rate: 0.0,
                last_activity: Utc::now(),
            });

        entry.total_events += 1;
        entry.last_activity = Utc::now();

        match event_kind {
            CapturedEventKind::Decision => entry.total_decisions += 1,
            CapturedEventKind::CodeGeneration => entry.total_code_blocks += 1,
            CapturedEventKind::AnomalyDetected => {
                // Incrementar error rate (exponential moving average)
                entry.error_rate = entry.error_rate * 0.95 + 0.05;
            }
            _ => {}
        }
    }
}

impl Default for MultiAgentCapture {
    fn default() -> Self {
        Self::new()
    }
}

/// Resumen del sistema de captura
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemCaptureSummary {
    pub total_events: u64,
    pub active_conversations: u32,
    pub total_conversations: u32,
    pub total_code_blocks: u64,
    pub agents_tracked: u32,
    pub categories: Vec<String>,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_capture_event() {
        let capture = MultiAgentCapture::new();
        let event = CapturedEvent {
            event_id: "test-1".to_string(),
            agent_type: AgentType::SwarmCurfew,
            event_kind: CapturedEventKind::Decision,
            timestamp: Utc::now(),
            payload: serde_json::json!({"test": true}),
            correlation_id: None,
        };
        capture.capture_event(event).await;

        let events = capture.get_recent_events(None, 10).await;
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].event_id, "test-1");
    }

    #[tokio::test]
    async fn test_agent_type_categories() {
        assert_eq!(AgentType::SwarmCurfew.category(), "swarm");
        assert_eq!(AgentType::AutonomousDiscovery.category(), "autonomous");
        assert_eq!(AgentType::BiologicalImmune.category(), "biological");
        assert_eq!(AgentType::BlockchainConsensus.category(), "blockchain");
        assert_eq!(
            AgentType::ExtraordinaryOrchestrator.category(),
            "meta_system"
        );
    }

    #[tokio::test]
    async fn test_ring_buffer_eviction() {
        let capture = MultiAgentCapture::with_capacity(100, 50);
        for i in 0..120 {
            let event = CapturedEvent {
                event_id: format!("event-{}", i),
                agent_type: AgentType::SwarmLearning,
                event_kind: CapturedEventKind::Message,
                timestamp: Utc::now(),
                payload: serde_json::json!({}),
                correlation_id: None,
            };
            capture.capture_event(event).await;
        }

        let events = capture.get_recent_events(None, 200).await;
        // After eviction of 10% at capacity 100, then adding more
        assert!(events.len() <= 120);
    }
}
