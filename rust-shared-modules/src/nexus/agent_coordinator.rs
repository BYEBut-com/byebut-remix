//! NEXUS Agent Coordinator - Multi-Agent Orchestration
//!
//! Implements:
//! - Priority Queue: Orders tasks by priority and urgency
//! - Conflict Resolution: Detects conflicts between multi-agent decisions
//! - Cross-Agent Communication: Coordinates between AI, Extraordinary, and Swarm orchestrators
//! - Approval Integration: Integrates with approval queue for semi-autonomous decisions

use super::feedback_loop::{ExecutionFeedback, FeedbackLoop};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;

/// Prioridad de tarea
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum TaskPriority {
    Low = 0,
    Medium = 1,
    High = 2,
    Critical = 3,
}

impl TaskPriority {
    pub fn from_u8(value: u8) -> Self {
        match value {
            0 => TaskPriority::Low,
            1 => TaskPriority::Medium,
            2 => TaskPriority::High,
            3 => TaskPriority::Critical,
            _ => TaskPriority::Medium,
        }
    }
}

/// Tarea en cola de prioridad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueuedTask {
    pub task_id: String,
    pub capability: String,
    pub priority: TaskPriority,
    pub urgency_score: f64, // 0.0 - 1.0, donde 1.0 es más urgente
    pub requires_approval: bool,
    pub created_at_ms: u64,
    pub metadata: Option<serde_json::Value>,
}

/// Conflicto detectado entre decisiones de agentes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentConflict {
    pub conflict_id: String,
    pub conflicting_decisions: Vec<String>, // IDs de decisiones en conflicto
    pub conflict_type: ConflictType,
    pub detected_at_ms: u64,
    pub resolution_strategy: Option<ResolutionStrategy>,
}

/// Tipo de conflicto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ConflictType {
    ResourceConflict(String), // Conflicto por recurso específico
    DecisionConflict,         // Decisiones contradictorias
    TimingConflict,           // Conflictos de timing
    CapabilityConflict,       // Conflictos de capacidad
}

/// Estrategia de resolución
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ResolutionStrategy {
    PrioritizeByAgent(String), // Priorizar un agente específico
    PrioritizeByPriority,      // Priorizar por prioridad de tarea
    MergeAndExecute,           // Fusionar y ejecutar
    RequestApproval,           // Solicitar aprobación humana
    RollbackAll,               // Revertir todas las decisiones
}

/// Coordinador de agentes
pub struct AgentCoordinator {
    priority_queue: VecDeque<QueuedTask>,
    active_conflicts: Vec<AgentConflict>,
    feedback_loop: Mutex<FeedbackLoop>,
    pending_approvals: HashMap<String, QueuedTask>,
}

impl AgentCoordinator {
    pub fn new() -> Self {
        Self {
            priority_queue: VecDeque::new(),
            active_conflicts: Vec::new(),
            feedback_loop: Mutex::new(FeedbackLoop::new()),
            pending_approvals: HashMap::new(),
        }
    }

    /// Agregar tarea a la cola de prioridad
    pub fn enqueue_task(&mut self, task: QueuedTask) {
        // Insertar en posición ordenada por prioridad y urgencia
        let mut inserted = false;
        for (i, existing) in self.priority_queue.iter().enumerate() {
            if task.priority > existing.priority
                || (task.priority == existing.priority
                    && task.urgency_score > existing.urgency_score)
            {
                self.priority_queue.insert(i, task.clone());
                inserted = true;
                break;
            }
        }

        if !inserted {
            self.priority_queue.push_back(task);
        }
    }

    /// Obtener la siguiente tarea de mayor prioridad
    pub fn dequeue_task(&mut self) -> Option<QueuedTask> {
        self.priority_queue.pop_front()
    }

    /// Obtener todas las tareas en cola
    pub fn get_queued_tasks(&self) -> Vec<QueuedTask> {
        self.priority_queue.iter().cloned().collect()
    }

    /// Detectar conflictos entre decisiones
    pub fn detect_conflicts(&mut self, decisions: &[String]) -> Vec<AgentConflict> {
        let mut conflicts = Vec::new();

        // Detección simple: si hay múltiples decisiones para el mismo recurso
        let mut resource_decisions: HashMap<String, Vec<String>> = HashMap::new();

        for decision_id in decisions {
            // En una implementación real, extraeríamos el recurso de la decisión
            // Por ahora, usamos el decision_id como proxy
            let resource = decision_id.split(':').next().unwrap_or("unknown");
            resource_decisions
                .entry(resource.to_string())
                .or_default()
                .push(decision_id.clone());
        }

        for (resource, decision_ids) in resource_decisions {
            if decision_ids.len() > 1 {
                let conflict = AgentConflict {
                    conflict_id: format!("conflict_{}", uuid::Uuid::new_v4()),
                    conflicting_decisions: decision_ids,
                    conflict_type: ConflictType::ResourceConflict(resource),
                    detected_at_ms: chrono::Utc::now().timestamp_millis() as u64,
                    resolution_strategy: None,
                };
                conflicts.push(conflict);
            }
        }

        self.active_conflicts.extend(conflicts.clone());
        conflicts
    }

    /// Resolver un conflicto específico
    pub fn resolve_conflict(
        &mut self,
        conflict_id: &str,
        strategy: ResolutionStrategy,
    ) -> Result<(), String> {
        if let Some(conflict) = self
            .active_conflicts
            .iter_mut()
            .find(|c| c.conflict_id == conflict_id)
        {
            conflict.resolution_strategy = Some(strategy);
            Ok(())
        } else {
            Err(format!("Conflict not found: {}", conflict_id))
        }
    }

    /// Obtener conflictos activos
    pub fn get_active_conflicts(&self) -> Vec<AgentConflict> {
        self.active_conflicts.clone()
    }

    /// Integrar con feedback loop
    pub fn record_feedback(&self, feedback: ExecutionFeedback) {
        let mut loop_system = self.feedback_loop.lock().unwrap_or_else(|e| e.into_inner());
        loop_system.record_feedback(feedback);
    }

    /// Obtener métricas del feedback loop
    pub fn get_feedback_metrics(&self) -> Vec<super::feedback_loop::AgentPerformanceMetrics> {
        let loop_system = self.feedback_loop.lock().unwrap_or_else(|e| e.into_inner());
        loop_system.get_all_metrics()
    }

    /// Aplicar learning loop
    pub fn apply_learning(&self) -> HashMap<String, f64> {
        let mut loop_system = self.feedback_loop.lock().unwrap_or_else(|e| e.into_inner());
        loop_system.apply_learning()
    }

    /// Mover tarea a aprobación pendiente
    pub fn request_approval(&mut self, task: QueuedTask) -> String {
        let approval_id = format!("approval_{}", uuid::Uuid::new_v4());
        self.pending_approvals.insert(approval_id.clone(), task);
        approval_id
    }

    /// Aprobar tarea pendiente
    pub fn approve_task(&mut self, approval_id: &str) -> Result<QueuedTask, String> {
        self.pending_approvals
            .remove(approval_id)
            .ok_or_else(|| format!("Approval not found: {}", approval_id))
    }

    /// Rechazar tarea pendiente
    pub fn reject_task(&mut self, approval_id: &str) -> Result<(), String> {
        self.pending_approvals
            .remove(approval_id)
            .map(|_| ())
            .ok_or_else(|| format!("Approval not found: {}", approval_id))
    }

    /// Obtener tareas pendientes de aprobación
    pub fn get_pending_approvals(&self) -> HashMap<String, QueuedTask> {
        self.pending_approvals.clone()
    }

    /// Obtener estadísticas del coordinador
    pub fn get_coordinator_stats(&self) -> CoordinatorStats {
        let loop_system = self.feedback_loop.lock().unwrap_or_else(|e| e.into_inner());
        let feedback_stats = loop_system.get_global_stats();

        CoordinatorStats {
            queued_tasks: self.priority_queue.len(),
            active_conflicts: self.active_conflicts.len(),
            pending_approvals: self.pending_approvals.len(),
            total_feedback: feedback_stats.total_feedback,
            successful_feedback: feedback_stats.successful_feedback,
            active_agents: feedback_stats.active_agents,
        }
    }
}

/// Estadísticas del coordinador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoordinatorStats {
    pub queued_tasks: usize,
    pub active_conflicts: usize,
    pub pending_approvals: usize,
    pub total_feedback: usize,
    pub successful_feedback: usize,
    pub active_agents: usize,
}

impl Default for AgentCoordinator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_priority_queue_orders_correctly() {
        let mut coordinator = AgentCoordinator::new();

        let low_priority = QueuedTask {
            task_id: "task_1".to_string(),
            capability: "test".to_string(),
            priority: TaskPriority::Low,
            urgency_score: 0.5,
            requires_approval: false,
            created_at_ms: 1_700_000_000_000,
            metadata: None,
        };

        let high_priority = QueuedTask {
            task_id: "task_2".to_string(),
            capability: "test".to_string(),
            priority: TaskPriority::High,
            urgency_score: 0.8,
            requires_approval: false,
            created_at_ms: 1_700_000_000_001,
            metadata: None,
        };

        coordinator.enqueue_task(low_priority);
        coordinator.enqueue_task(high_priority);

        let next = coordinator.dequeue_task();
        assert!(next.is_some());
        assert_eq!(next.unwrap().priority, TaskPriority::High);
    }

    #[test]
    fn test_conflict_detection() {
        let mut coordinator = AgentCoordinator::new();

        let decisions = vec![
            "resource_1:decision_1".to_string(),
            "resource_1:decision_2".to_string(),
        ];

        let conflicts = coordinator.detect_conflicts(&decisions);
        assert_eq!(conflicts.len(), 1);
    }

    #[test]
    fn test_approval_workflow() {
        let mut coordinator = AgentCoordinator::new();

        let task = QueuedTask {
            task_id: "task_1".to_string(),
            capability: "test".to_string(),
            priority: TaskPriority::High,
            urgency_score: 0.9,
            requires_approval: true,
            created_at_ms: 1_700_000_000_000,
            metadata: None,
        };

        let approval_id = coordinator.request_approval(task.clone());
        let pending = coordinator.get_pending_approvals();
        assert!(pending.contains_key(&approval_id));

        let approved = coordinator.approve_task(&approval_id);
        assert!(approved.is_ok());
        assert_eq!(approved.unwrap().task_id, "task_1");
    }
}
