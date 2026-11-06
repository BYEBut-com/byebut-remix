//! NEXUS Feedback Loop - Learning System for Agent Mesh
//!
//! Implements:
//! - Feedback Collector: Receives execution results from all agents
//! - Decision History: Stores decision history with outcomes
//! - Learning Loop: Updates routing thresholds based on success/failure rates
//! - Performance Tracking: Tracks agent performance over time

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Resultado de ejecución de una tarea por un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionFeedback {
    pub task_id: String,
    pub agent_id: String,
    pub capability: String,
    pub success: bool,
    pub execution_time_ms: u64,
    pub error_message: Option<String>,
    pub timestamp_ms: u64,
}

/// Registro de historial de decisiones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionRecord {
    pub decision_id: String,
    pub task_id: String,
    pub agent_id: String,
    pub capability: String,
    pub routing_score: f64,
    pub execution_feedback: Option<ExecutionFeedback>,
    pub timestamp_ms: u64,
}

/// Métricas de desempeño de un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPerformanceMetrics {
    pub agent_id: String,
    pub total_tasks: u64,
    pub successful_tasks: u64,
    pub failed_tasks: u64,
    pub avg_execution_time_ms: f64,
    pub success_rate: f64,
    pub last_updated_ms: u64,
}

/// Configuración del learning loop
#[derive(Debug, Clone)]
pub struct LearningLoopConfig {
    pub min_samples_for_learning: u64,
    pub success_rate_threshold: f64,
    pub performance_window_ms: u64,
}

impl Default for LearningLoopConfig {
    fn default() -> Self {
        Self {
            min_samples_for_learning: 10,
            success_rate_threshold: 0.80,
            performance_window_ms: 3_600_000, // 1 hora
        }
    }
}

/// Sistema de feedback loop y aprendizaje
pub struct FeedbackLoop {
    feedback_history: Vec<ExecutionFeedback>,
    decision_history: Vec<DecisionRecord>,
    agent_metrics: HashMap<String, AgentPerformanceMetrics>,
    config: LearningLoopConfig,
}

impl FeedbackLoop {
    pub fn new() -> Self {
        Self {
            feedback_history: Vec::new(),
            decision_history: Vec::new(),
            agent_metrics: HashMap::new(),
            config: LearningLoopConfig::default(),
        }
    }

    pub fn with_config(config: LearningLoopConfig) -> Self {
        Self {
            feedback_history: Vec::new(),
            decision_history: Vec::new(),
            agent_metrics: HashMap::new(),
            config,
        }
    }

    /// Registrar feedback de ejecución
    pub fn record_feedback(&mut self, feedback: ExecutionFeedback) {
        // Actualizar métricas del agente
        let metrics = self
            .agent_metrics
            .entry(feedback.agent_id.clone())
            .or_insert_with(|| AgentPerformanceMetrics {
                agent_id: feedback.agent_id.clone(),
                total_tasks: 0,
                successful_tasks: 0,
                failed_tasks: 0,
                avg_execution_time_ms: 0.0,
                success_rate: 0.0,
                last_updated_ms: feedback.timestamp_ms,
            });

        metrics.total_tasks += 1;
        if feedback.success {
            metrics.successful_tasks += 1;
        } else {
            metrics.failed_tasks += 1;
        }

        // Calcular promedio de tiempo de ejecución
        let total_time = metrics.avg_execution_time_ms * (metrics.total_tasks - 1) as f64;
        metrics.avg_execution_time_ms = (total_time + feedback.execution_time_ms as f64)
            / metrics.total_tasks as f64;

        metrics.success_rate = metrics.successful_tasks as f64 / metrics.total_tasks as f64;
        metrics.last_updated_ms = feedback.timestamp_ms;

        // Almacenar feedback
        self.feedback_history.push(feedback);

        // Limitar historial a últimos 1000 registros
        if self.feedback_history.len() > 1000 {
            self.feedback_history.remove(0);
        }
    }

    /// Registrar decisión de routing
    pub fn record_decision(&mut self, decision: DecisionRecord) {
        self.decision_history.push(decision);

        // Limitar historial a últimos 1000 registros
        if self.decision_history.len() > 1000 {
            self.decision_history.remove(0);
        }
    }

    /// Obtener métricas de un agente
    pub fn get_agent_metrics(&self, agent_id: &str) -> Option<AgentPerformanceMetrics> {
        self.agent_metrics.get(agent_id).cloned()
    }

    /// Obtener todas las métricas de agentes
    pub fn get_all_metrics(&self) -> Vec<AgentPerformanceMetrics> {
        self.agent_metrics.values().cloned().collect()
    }

    /// Aplicar learning loop y ajustar thresholds
    pub fn apply_learning(&mut self) -> HashMap<String, f64> {
        let mut adjustments = HashMap::new();

        for (agent_id, metrics) in &self.agent_metrics {
            if metrics.total_tasks < self.config.min_samples_for_learning {
                continue;
            }

            // Si success rate es bajo, reducir score de routing
            if metrics.success_rate < self.config.success_rate_threshold {
                let penalty = (self.config.success_rate_threshold - metrics.success_rate) * 10.0;
                adjustments.insert(agent_id.clone(), -penalty);
            }
            // Si success rate es alto y tiempo de ejecución es bajo, aumentar score
            else if metrics.success_rate > 0.95 && metrics.avg_execution_time_ms < 100.0 {
                let bonus = 5.0;
                adjustments.insert(agent_id.clone(), bonus);
            }
        }

        adjustments
    }

    /// Obtener historial de feedback reciente
    pub fn get_recent_feedback(&self, limit: usize) -> Vec<ExecutionFeedback> {
        let len = self.feedback_history.len();
        if len <= limit {
            self.feedback_history.clone()
        } else {
            self.feedback_history[len - limit..].to_vec()
        }
    }

    /// Obtener historial de decisiones reciente
    pub fn get_recent_decisions(&self, limit: usize) -> Vec<DecisionRecord> {
        let len = self.decision_history.len();
        if len <= limit {
            self.decision_history.clone()
        } else {
            self.decision_history[len - limit..].to_vec()
        }
    }

    /// Limpiar datos antiguos fuera de la ventana de tiempo
    pub fn cleanup_old_data(&mut self, current_time_ms: u64) {
        let cutoff = current_time_ms - self.config.performance_window_ms;

        self.feedback_history
            .retain(|f| f.timestamp_ms > cutoff);
        self.decision_history
            .retain(|d| d.timestamp_ms > cutoff);
    }

    /// Obtener estadísticas globales
    pub fn get_global_stats(&self) -> FeedbackLoopStats {
        let total_feedback = self.feedback_history.len();
        let successful_feedback = self.feedback_history.iter().filter(|f| f.success).count();
        let total_decisions = self.decision_history.len();

        FeedbackLoopStats {
            total_feedback,
            successful_feedback,
            total_decisions,
            active_agents: self.agent_metrics.len(),
        }
    }
}

/// Estadísticas globales del feedback loop
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackLoopStats {
    pub total_feedback: usize,
    pub successful_feedback: usize,
    pub total_decisions: usize,
    pub active_agents: usize,
}

impl Default for FeedbackLoop {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_feedback_loop_records_and_tracks() {
        let mut loop_system = FeedbackLoop::new();

        let feedback = ExecutionFeedback {
            task_id: "task_1".to_string(),
            agent_id: "agent_1".to_string(),
            capability: "test".to_string(),
            success: true,
            execution_time_ms: 100,
            error_message: None,
            timestamp_ms: 1_700_000_000_000,
        };

        loop_system.record_feedback(feedback.clone());

        let metrics = loop_system.get_agent_metrics("agent_1");
        assert!(metrics.is_some());
        assert_eq!(metrics.unwrap().total_tasks, 1);
    }

    #[test]
    fn test_learning_loop_adjusts_scores() {
        let mut loop_system = FeedbackLoop::new();

        // Simular éxito bajo
        for i in 0..15 {
            let feedback = ExecutionFeedback {
                task_id: format!("task_{}", i),
                agent_id: "agent_1".to_string(),
                capability: "test".to_string(),
                success: i < 8, // 50% success rate
                execution_time_ms: 100,
                error_message: None,
                timestamp_ms: 1_700_000_000_000 + i as u64 * 1000,
            };
            loop_system.record_feedback(feedback);
        }

        let adjustments = loop_system.apply_learning();
        assert!(adjustments.contains_key("agent_1"));
        assert!(adjustments.get("agent_1").unwrap() < &0.0); // Debe ser negativo (penalty)
    }
}
