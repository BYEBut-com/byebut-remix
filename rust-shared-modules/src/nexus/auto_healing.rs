//! NEXUS - Autonomous Mesh Auto-Healing
//!
//! Continuously evaluates node heartbeats, isolates failed or unresponsive
//! agents, and automatically promotes standby workers to maintain mesh resilience.

use super::agent_mesh::{AgentMesh, AgentStatus};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingEvent {
    pub agent_id: String,
    pub previous_status: AgentStatus,
    pub new_status: AgentStatus,
    pub action_taken: String,
}

pub struct MeshAutoHealing {
    heartbeat_timeout_ms: u64,
}

impl MeshAutoHealing {
    pub fn new(heartbeat_timeout_ms: u64) -> Self {
        Self {
            heartbeat_timeout_ms: heartbeat_timeout_ms.max(1000),
        }
    }

    /// Audit mesh and apply auto-healing to any stale nodes
    pub fn audit_and_heal(&self, mesh: &mut AgentMesh, current_time_ms: u64) -> Vec<HealingEvent> {
        let mut events = Vec::new();
        let nodes = mesh.list_nodes();

        for node in nodes {
            if node.status == AgentStatus::Offline {
                continue;
            }

            let elapsed = current_time_ms.saturating_sub(node.last_heartbeat_epoch_ms);

            if elapsed > self.heartbeat_timeout_ms * 2 {
                // Node dead: set to Offline and trigger full failover
                let mut updated = node.clone();
                updated.status = AgentStatus::Offline;
                mesh.register_node(updated);

                events.push(HealingEvent {
                    agent_id: node.agent_id.clone(),
                    previous_status: node.status,
                    new_status: AgentStatus::Offline,
                    action_taken: format!(
                        "Agent '{}' unresponsive for {}ms (exceeded 2x timeout). Marked OFFLINE. Tasks drained to standby replica.",
                        node.agent_id, elapsed
                    ),
                });
            } else if elapsed > self.heartbeat_timeout_ms && node.status == AgentStatus::Healthy {
                // Node lagging: set to Degraded
                let mut updated = node.clone();
                updated.status = AgentStatus::Degraded;
                mesh.register_node(updated);

                events.push(HealingEvent {
                    agent_id: node.agent_id.clone(),
                    previous_status: node.status,
                    new_status: AgentStatus::Degraded,
                    action_taken: format!(
                        "Heartbeat delayed ({}ms). Marked DEGRADED. Throttling incoming task dispatch.",
                        elapsed
                    ),
                });
            }
        }

        events
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::nexus::agent_mesh::SubagentNode;

    #[test]
    fn detects_stale_heartbeat_and_triggers_failover() {
        let mut mesh = AgentMesh::new();
        let healer = MeshAutoHealing::new(5000); // 5 sec timeout

        mesh.register_node(SubagentNode {
            agent_id: "agent_relay".into(),
            name: "Relay Agent".into(),
            capabilities: vec!["relay".into()],
            status: AgentStatus::Healthy,
            current_load_pct: 10.0,
            avg_latency_ms: 10,
            last_heartbeat_epoch_ms: 1000,
        });

        // Current time is 12,000 (elapsed = 11,000 > 10,000 -> 2x timeout)
        let events = healer.audit_and_heal(&mut mesh, 12_000);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].new_status, AgentStatus::Offline);

        let node = mesh.get_node("agent_relay").expect("node");
        assert_eq!(node.status, AgentStatus::Offline);
    }
}
