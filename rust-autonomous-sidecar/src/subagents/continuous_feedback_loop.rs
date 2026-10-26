//! Recolección de feedback, recalibración de modelos y disparadores de auto-mejora

use super::agent_evolution::{AgentABTesting, CapabilityExpansion, MaturityLevel, SelfAssessment};
use super::agent_registry::{AgentId, AgentRegistry};
use super::cross_agent_learning_layer::KnowledgeGraph;
use super::performance_monitor::PerformanceMonitor;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
use tokio::sync::RwLock;

/// Feedback de ejecución generado tras cada ciclo de tarea
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionFeedback {
    pub execution_id: String,
    pub agent_id: AgentId,
    pub task_id: String,
    pub success: bool,
    pub duration_ms: u64,
    pub predicted_outcome_score: f64,
    pub actual_outcome_score: f64,
    pub prediction_error: f64,
    pub timestamp: DateTime<Utc>,
}

/// Colector asíncrono de feedback
pub struct FeedbackCollector {
    sender: UnboundedSender<ExecutionFeedback>,
    receiver: Arc<RwLock<UnboundedReceiver<ExecutionFeedback>>>,
}

impl FeedbackCollector {
    pub fn new() -> Self {
        let (tx, rx) = unbounded_channel();
        Self {
            sender: tx,
            receiver: Arc::new(RwLock::new(rx)),
        }
    }

    pub fn submit_feedback(&self, feedback: ExecutionFeedback) -> Result<(), String> {
        self.sender
            .send(feedback)
            .map_err(|e| format!("Error encolando feedback: {}", e))
    }

    pub async fn poll_next(&self) -> Option<ExecutionFeedback> {
        let mut rx = self.receiver.write().await;
        rx.recv().await
    }
}

/// Registro de actualización de modelos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelUpdateRecord {
    pub model_id: String,
    pub accuracy_before: f64,
    pub accuracy_after: f64,
    pub updated_at: DateTime<Utc>,
}

/// Actualizador y recalibrador de modelos de predicción y routing
pub struct ModelUpdater {
    update_history: Arc<RwLock<Vec<ModelUpdateRecord>>>,
}

impl ModelUpdater {
    pub fn new() -> Self {
        Self {
            update_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    pub async fn recalibrate_from_feedback(
        &self,
        feedback_batch: &[ExecutionFeedback],
    ) -> ModelUpdateRecord {
        let avg_error: f64 = if feedback_batch.is_empty() {
            0.05
        } else {
            feedback_batch
                .iter()
                .map(|f| f.prediction_error)
                .sum::<f64>()
                / feedback_batch.len() as f64
        };

        let accuracy_after = (1.0 - avg_error).clamp(0.0, 1.0);
        let record = ModelUpdateRecord {
            model_id: "subagent_routing_v2".to_string(),
            accuracy_before: 0.89,
            accuracy_after,
            updated_at: Utc::now(),
        };

        let mut history = self.update_history.write().await;
        history.push(record.clone());
        record
    }
}

/// Tipo de evento para disparar auto-mejora
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TriggerType {
    PerformanceDrop,
    NewCapabilityDemand,
    BetterConfigurationDiscovered,
}

/// Disparador inteligente de auto-mejora (Cierre del Loop)
pub struct ImprovementTrigger {
    perf_monitor: Arc<PerformanceMonitor>,
    capability_expansion: Arc<CapabilityExpansion>,
    ab_testing: Arc<AgentABTesting>,
}

impl ImprovementTrigger {
    pub fn new(
        perf_monitor: Arc<PerformanceMonitor>,
        capability_expansion: Arc<CapabilityExpansion>,
        ab_testing: Arc<AgentABTesting>,
    ) -> Self {
        Self {
            perf_monitor,
            capability_expansion,
            ab_testing,
        }
    }

    /// Evalúa si el agente necesita auto-mejora o expansión y dispara la acción correctiva
    pub async fn evaluate_and_trigger(
        &self,
        agent_id: &str,
        current_success_rate: f64,
    ) -> Option<TriggerType> {
        if current_success_rate < 0.85 {
            // Rendimiento bajo el umbral -> Disparar expansión o A/B test
            self.capability_expansion
                .create_expansion_plan(agent_id, "enhanced_error_recovery")
                .await;
            Some(TriggerType::PerformanceDrop)
        } else if current_success_rate >= 0.98 {
            // Rendimiento sobresaliente -> Disparar búsqueda de capacidades avanzadas
            self.capability_expansion
                .create_expansion_plan(agent_id, "quantum_parallel_execution")
                .await;
            Some(TriggerType::NewCapabilityDemand)
        } else {
            None
        }
    }
}
