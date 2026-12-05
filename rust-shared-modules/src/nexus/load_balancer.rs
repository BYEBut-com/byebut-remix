//! NEXUS - Autonomous Mesh Load Balancer
//!
//! Dynamically evaluates agent capacities, queue lengths, and network latencies
//! to route tasks to the optimal node and balance utilization across the mesh.

use super::agent_mesh::{AgentMesh, AgentStatus, SubagentNode};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskRoutingDecision {
    pub task_id: String,
    pub assigned_agent_id: String,
    pub candidate_score: f64,
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshLoadSummary {
    pub active_nodes: usize,
    pub average_load_pct: f64,
    pub max_load_pct: f64,
    pub is_rebalance_recommended: bool,
}

pub struct MeshLoadBalancer;

impl Default for MeshLoadBalancer {
    fn default() -> Self {
        Self::new()
    }
}

impl MeshLoadBalancer {
    pub fn new() -> Self {
        Self
    }

    /// Select optimal agent for a task
    pub fn route_task(
        &self,
        mesh: &AgentMesh,
        task_id: &str,
        required_capability: &str,
    ) -> Option<TaskRoutingDecision> {
        let candidates = mesh.find_capable_agents(required_capability);
        if candidates.is_empty() {
            return None;
        }

        // Score = (100 - load) * 0.70 + (1000.0 / (latency_ms + 10)) * 0.30
        let mut scored: Vec<(&SubagentNode, f64)> = candidates
            .into_iter()
            .map(|node| {
                let load_score = (100.0 - node.current_load_pct).max(0.0);
                let latency_score = (1000.0 / (node.avg_latency_ms as f64 + 10.0)).min(100.0);
                let total_score = (load_score * 0.70) + (latency_score * 0.30);
                (node, total_score)
            })
            .collect();

        scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        let best = scored.first()?;
        Some(TaskRoutingDecision {
            task_id: task_id.to_string(),
            assigned_agent_id: best.0.agent_id.clone(),
            candidate_score: best.1,
            rationale: format!(
                "Node {} selected: load={:.1}%, latency={}ms, score={:.2}",
                best.0.name, best.0.current_load_pct, best.0.avg_latency_ms, best.1
            ),
        })
    }

    /// Calculate aggregate load metrics across the mesh
    pub fn summarize_load(&self, mesh: &AgentMesh) -> MeshLoadSummary {
        let nodes = mesh.list_nodes();
        if nodes.is_empty() {
            return MeshLoadSummary {
                active_nodes: 0,
                average_load_pct: 0.0,
                max_load_pct: 0.0,
                is_rebalance_recommended: false,
            };
        }

        let active: Vec<&SubagentNode> = nodes
            .iter()
            .filter(|n| n.status != AgentStatus::Offline)
            .collect();

        let total_load: f64 = active.iter().map(|n| n.current_load_pct).sum();
        let avg_load = if !active.is_empty() {
            total_load / active.len() as f64
        } else {
            0.0
        };

        let max_load = active
            .iter()
            .map(|n| n.current_load_pct)
            .fold(0.0f64, f64::max);

        // Rebalance if max load is > 80% and disparity from avg is > 35%
        let is_rebalance = max_load > 80.0 && (max_load - avg_load) > 35.0;

        MeshLoadSummary {
            active_nodes: active.len(),
            average_load_pct: avg_load,
            max_load_pct: max_load,
            is_rebalance_recommended: is_rebalance,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes_to_least_loaded_and_lowest_latency_node() {
        let mut mesh = AgentMesh::new();
        let balancer = MeshLoadBalancer::new();

        mesh.register_node(SubagentNode {
            agent_id: "node_heavy".into(),
            name: "Busy NLP Agent".into(),
            capabilities: vec!["nlp".into()],
            status: AgentStatus::Busy,
            current_load_pct: 88.0,
            avg_latency_ms: 50,
            last_heartbeat_epoch_ms: 1000,
        });

        mesh.register_node(SubagentNode {
            agent_id: "node_free".into(),
            name: "Idle NLP Agent".into(),
            capabilities: vec!["nlp".into()],
            status: AgentStatus::Healthy,
            current_load_pct: 12.0,
            avg_latency_ms: 15,
            last_heartbeat_epoch_ms: 1000,
        });

        let decision = balancer
            .route_task(&mesh, "task_analyze_text", "nlp")
            .expect("routed");
        assert_eq!(decision.assigned_agent_id, "node_free");
    }
}
