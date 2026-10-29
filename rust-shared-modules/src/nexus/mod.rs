//! NEXUS - Autonomous Agent Mesh & Orchestration Network
//!
//! Provides P2P mesh discovery, dynamic load balancing, automated deadlock resolution,
//! CRDT shared state, and self-healing for the 42 ByeBut subagents.

pub mod agent_mesh;
pub mod load_balancer;
pub mod deadlock_resolver;
pub mod crdt_state;
pub mod auto_healing;
pub mod heartbeat_client;
pub mod task_executor;

pub use agent_mesh::{AgentMesh, AgentStatus, SubagentNode};
pub use load_balancer::{MeshLoadBalancer, MeshLoadSummary, TaskRoutingDecision};
pub use deadlock_resolver::{DeadlockResolution, DeadlockResolver};
pub use crdt_state::{LWWRegister, PNCounter};
pub use auto_healing::{HealingEvent, MeshAutoHealing};
pub use heartbeat_client::{HeartbeatClient, HeartbeatUpdate, HeartbeatResponse};
pub use task_executor::{TaskExecutor, AssignedTask, TaskResult, TaskStatus, TaskHandler};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NexusMeshReport {
    pub engine_version: String,
    pub timestamp: String,
    pub total_agents: usize,
    pub load_summary: MeshLoadSummary,
    pub active_nodes: Vec<SubagentNode>,
    pub recent_healing_events: Vec<HealingEvent>,
    pub deadlocks_resolved: Vec<DeadlockResolution>,
}

pub struct NexusEngine {
    mesh: AgentMesh,
    balancer: MeshLoadBalancer,
    deadlock_resolver: DeadlockResolver,
    auto_healing: MeshAutoHealing,
}

impl NexusEngine {
    pub fn new() -> Self {
        let mut mesh = AgentMesh::new();

        // Pre-register canonical ByeBut subagents
        let canonical_agents = vec![
            ("CurfewAgent", "Digital curfew enforcement", vec!["curfew", "screentime"]),
            ("Co2Agent", "CO2 tracking & Merkle verification", vec!["co2_audit", "merkle_cert"]),
            ("SecurityAgent", "Zero-Knowledge killswitch sentry", vec!["zk_proof", "security_sentry"]),
            ("RelayAgent", "P2P relay & mesh bridging", vec!["relay", "mesh_sync"]),
            ("PredictionAgent", "Unified domain prediction engine", vec!["prediction", "ml_tuning"]),
            ("DianaAgent", "Debt intelligence & remediation", vec!["debt_scan", "remediation"]),
            ("SparkAgent", "Performance & auto-recovery", vec!["perf_profile", "oom_prevention"]),
            ("OmniTestAgent", "Intelligent test generation", vec!["test_gen", "impact_testing"]),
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

    /// Route a task autonomously across the mesh
    pub fn route_task(&self, task_id: &str, required_capability: &str) -> Option<TaskRoutingDecision> {
        self.balancer.route_task(&self.mesh, task_id, required_capability)
    }

    /// Audit the entire mesh: auto-heal dead nodes, detect deadlocks, and generate report
    pub fn audit_mesh(&mut self, current_time_ms: u64) -> NexusMeshReport {
        let recent_healing_events = self.auto_healing.audit_and_heal(&mut self.mesh, current_time_ms);
        let mut deadlocks_resolved = Vec::new();

        if let Some(res) = self.deadlock_resolver.detect_and_resolve() {
            deadlocks_resolved.push(res);
        }

        let load_summary = self.balancer.summarize_load(&self.mesh);
        let active_nodes = self.mesh.list_nodes();

        NexusMeshReport {
            engine_version: "1.0.0-alpha".to_string(),
            timestamp: "2026-10-26T08:19:00Z".to_string(),
            total_agents: active_nodes.len(),
            load_summary,
            active_nodes,
            recent_healing_events,
            deadlocks_resolved,
        }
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
    }
}
