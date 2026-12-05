//! NEXUS - Autonomous Agent Mesh & Orchestration Network
//!
//! Provides P2P mesh discovery, dynamic load balancing, automated deadlock resolution,
//! CRDT shared state, and self-healing for the 42 ByeBut subagents.

pub mod agent_coordinator;
pub mod agent_mesh;
pub mod auto_healing;
pub mod crdt_state;
pub mod deadlock_resolver;
pub mod feedback_loop;
pub mod heartbeat_client;
pub mod load_balancer;
pub mod task_executor;

pub use agent_coordinator::{
    AgentConflict, AgentCoordinator, ConflictType, CoordinatorStats, QueuedTask,
    ResolutionStrategy, TaskPriority,
};
pub use agent_mesh::{AgentMesh, AgentStatus, SubagentNode};
pub use auto_healing::{HealingEvent, MeshAutoHealing};
pub use crdt_state::{LWWRegister, PNCounter};
pub use deadlock_resolver::{DeadlockResolution, DeadlockResolver};
pub use feedback_loop::{
    AgentPerformanceMetrics, DecisionRecord, ExecutionFeedback, FeedbackLoop, FeedbackLoopStats,
    LearningLoopConfig,
};
pub use heartbeat_client::{HeartbeatClient, HeartbeatResponse, HeartbeatUpdate};
pub use load_balancer::{MeshLoadBalancer, MeshLoadSummary, TaskRoutingDecision};
pub use task_executor::{AssignedTask, TaskExecutor, TaskHandler, TaskResult, TaskStatus};

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NexusMeshReport {
    pub engine_version: String,
    pub timestamp: String,
    pub total_agents: usize,
    pub load_summary: MeshLoadSummary,
    pub active_nodes: Vec<SubagentNode>,
    pub recent_healing_events: Vec<HealingEvent>,
    pub deadlocks_resolved: Vec<DeadlockResolution>,
    pub feedback_stats: FeedbackLoopStats,
    pub coordinator_stats: CoordinatorStats,
}

pub struct NexusEngine {
    mesh: AgentMesh,
    balancer: MeshLoadBalancer,
    deadlock_resolver: DeadlockResolver,
    auto_healing: MeshAutoHealing,
    feedback_loop: FeedbackLoop,
    coordinator: AgentCoordinator,
}

impl Default for NexusEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl NexusEngine {
    pub fn new() -> Self {
        let mut mesh = AgentMesh::new();

        // Pre-register canonical ByeBut subagents
        let canonical_agents = vec![
            (
                "CurfewAgent",
                "Digital curfew enforcement",
                vec!["curfew", "screentime"],
            ),
            (
                "Co2Agent",
                "CO2 tracking & Merkle verification",
                vec!["co2_audit", "merkle_cert"],
            ),
            (
                "SecurityAgent",
                "Zero-Knowledge killswitch sentry",
                vec!["zk_proof", "security_sentry"],
            ),
            (
                "RelayAgent",
                "P2P relay & mesh bridging",
                vec!["relay", "mesh_sync"],
            ),
            (
                "PredictionAgent",
                "Unified domain prediction engine",
                vec!["prediction", "ml_tuning"],
            ),
            (
                "DianaAgent",
                "Debt intelligence & remediation",
                vec!["debt_scan", "remediation"],
            ),
            (
                "SparkAgent",
                "Performance & auto-recovery",
                vec!["perf_profile", "oom_prevention"],
            ),
            (
                "OmniTestAgent",
                "Intelligent test generation",
                vec!["test_gen", "impact_testing"],
            ),
        ];

        for (id, name, caps) in canonical_agents {
            mesh.register_node(SubagentNode {
                agent_id: id.to_lowercase(),
                name: name.to_string(),
                capabilities: caps.into_iter().map(String::from).collect(),
                status: AgentStatus::Healthy,
                current_load_pct: 18.0,
                avg_latency_ms: 12,
                last_heartbeat_epoch_ms: 1_700_000_000_000,
            });
        }

        Self {
            mesh,
            balancer: MeshLoadBalancer::new(),
            deadlock_resolver: DeadlockResolver::new(),
            auto_healing: MeshAutoHealing::new(15_000),
            feedback_loop: FeedbackLoop::new(),
            coordinator: AgentCoordinator::new(),
        }
    }

    pub fn mesh(&self) -> &AgentMesh {
        &self.mesh
    }

    pub fn mesh_mut(&mut self) -> &mut AgentMesh {
        &mut self.mesh
    }

    pub fn balancer(&self) -> &MeshLoadBalancer {
        &self.balancer
    }

    pub fn deadlock_resolver_mut(&mut self) -> &mut DeadlockResolver {
        &mut self.deadlock_resolver
    }

    pub fn auto_healing(&self) -> &MeshAutoHealing {
        &self.auto_healing
    }

    pub fn feedback_loop(&self) -> &FeedbackLoop {
        &self.feedback_loop
    }

    pub fn feedback_loop_mut(&mut self) -> &mut FeedbackLoop {
        &mut self.feedback_loop
    }

    pub fn coordinator(&self) -> &AgentCoordinator {
        &self.coordinator
    }

    pub fn coordinator_mut(&mut self) -> &mut AgentCoordinator {
        &mut self.coordinator
    }

    /// Route a task autonomously across the mesh
    pub fn route_task(
        &self,
        task_id: &str,
        required_capability: &str,
    ) -> Option<TaskRoutingDecision> {
        self.balancer
            .route_task(&self.mesh, task_id, required_capability)
    }

    /// Audit the entire mesh: auto-heal dead nodes, detect deadlocks, and generate report
    pub fn audit_mesh(&mut self, current_time_ms: u64) -> NexusMeshReport {
        let recent_healing_events = self
            .auto_healing
            .audit_and_heal(&mut self.mesh, current_time_ms);
        let mut deadlocks_resolved = Vec::new();

        if let Some(res) = self.deadlock_resolver.detect_and_resolve() {
            deadlocks_resolved.push(res);
        }

        let load_summary = self.balancer.summarize_load(&self.mesh);
        let active_nodes = self.mesh.list_nodes();

        // Limpiar datos antiguos del feedback loop
        self.feedback_loop.cleanup_old_data(current_time_ms);

        let feedback_stats = self.feedback_loop.get_global_stats();
        let coordinator_stats = self.coordinator.get_coordinator_stats();

        NexusMeshReport {
            engine_version: "1.1.0-alpha".to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            total_agents: active_nodes.len(),
            load_summary,
            active_nodes,
            recent_healing_events,
            deadlocks_resolved,
            feedback_stats,
            coordinator_stats,
        }
    }

    /// Record execution feedback from an agent
    pub fn record_feedback(&mut self, feedback: ExecutionFeedback) {
        self.feedback_loop.record_feedback(feedback);
    }

    /// Apply learning loop and get routing adjustments
    pub fn apply_learning(&mut self) -> HashMap<String, f64> {
        self.feedback_loop.apply_learning()
    }

    /// Enqueue a task with priority
    pub fn enqueue_task(&mut self, task: QueuedTask) {
        self.coordinator.enqueue_task(task);
    }

    /// Dequeue next high-priority task
    pub fn dequeue_task(&mut self) -> Option<QueuedTask> {
        self.coordinator.dequeue_task()
    }

    /// Request approval for a task
    pub fn request_approval(&mut self, task: QueuedTask) -> String {
        self.coordinator.request_approval(task)
    }

    /// Approve a pending task
    pub fn approve_task(&mut self, approval_id: &str) -> Result<QueuedTask, String> {
        self.coordinator.approve_task(approval_id)
    }

    /// Get pending approvals
    pub fn get_pending_approvals(&self) -> HashMap<String, QueuedTask> {
        self.coordinator.get_pending_approvals()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_nexus_engine_initializes_canonical_agents_and_routes() {
        let mut engine = NexusEngine::new();
        assert!(engine.mesh().total_nodes() >= 8);

        // Test task routing
        let route = engine.route_task("task_verify_co2", "co2_audit");
        assert!(route.is_some());
        assert_eq!(route.unwrap().assigned_agent_id, "co2agent");

        // Test audit
        let report = engine.audit_mesh(1_700_000_000_000);
        assert_eq!(report.total_agents, 8);
        assert_eq!(report.load_summary.is_rebalance_recommended, false);

        // Test feedback loop
        let feedback = ExecutionFeedback {
            task_id: "task_1".to_string(),
            agent_id: "co2agent".to_string(),
            capability: "co2_audit".to_string(),
            success: true,
            execution_time_ms: 100,
            error_message: None,
            timestamp_ms: 1_700_000_000_000,
        };
        engine.record_feedback(feedback);

        let metrics = engine.feedback_loop().get_agent_metrics("co2agent");
        assert!(metrics.is_some());
        assert_eq!(metrics.unwrap().total_tasks, 1);
    }
}
