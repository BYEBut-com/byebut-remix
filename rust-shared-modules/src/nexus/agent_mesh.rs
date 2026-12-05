//! NEXUS - P2P Agent Mesh Network
//!
//! Provides decentralized discovery, capability indexing, and peer-to-peer
//! communication between autonomous subagents in the ByeBut ecosystem.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AgentStatus {
    Healthy,
    Busy,
    Degraded,
    Offline,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentNode {
    pub agent_id: String,
    pub name: String,
    pub capabilities: Vec<String>,
    pub status: AgentStatus,
    pub current_load_pct: f64,
    pub avg_latency_ms: u64,
    pub last_heartbeat_epoch_ms: u64,
}

pub struct AgentMesh {
    nodes: HashMap<String, SubagentNode>,
}

impl Default for AgentMesh {
    fn default() -> Self {
        Self::new()
    }
}

impl AgentMesh {
    pub fn new() -> Self {
        Self {
            nodes: HashMap::new(),
        }
    }

    /// Register or update an agent node in the mesh
    pub fn register_node(&mut self, node: SubagentNode) {
        self.nodes.insert(node.agent_id.clone(), node);
    }

    /// Retrieve an agent by ID
    pub fn get_node(&self, agent_id: &str) -> Option<&SubagentNode> {
        self.nodes.get(agent_id)
    }

    /// Find healthy agents matching a required capability
    pub fn find_capable_agents(&self, capability: &str) -> Vec<&SubagentNode> {
        self.nodes
            .values()
            .filter(|n| {
                (n.status == AgentStatus::Healthy || n.status == AgentStatus::Busy)
                    && n.capabilities.iter().any(|c| c == capability)
            })
            .collect()
    }

    /// Return count of active agents
    pub fn total_nodes(&self) -> usize {
        self.nodes.len()
    }

    /// List all nodes
    pub fn list_nodes(&self) -> Vec<SubagentNode> {
        self.nodes.values().cloned().collect()
    }

    /// Update agent heartbeat and metrics
    pub fn update_heartbeat(
        &mut self,
        agent_id: &str,
        load_pct: f64,
        latency_ms: u64,
    ) -> Result<(), String> {
        if let Some(node) = self.nodes.get_mut(agent_id) {
            node.current_load_pct = load_pct;
            node.avg_latency_ms = latency_ms;
            node.last_heartbeat_epoch_ms = chrono::Utc::now().timestamp_millis() as u64;
            Ok(())
        } else {
            Err(format!("Agent not found: {}", agent_id))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registers_and_locates_capable_subagents() {
        let mut mesh = AgentMesh::new();

        mesh.register_node(SubagentNode {
            agent_id: "agent_co2_merkle".into(),
            name: "CO2 Tracker Agent".into(),
            capabilities: vec!["co2_audit".into(), "merkle_cert".into()],
            status: AgentStatus::Healthy,
            current_load_pct: 15.0,
            avg_latency_ms: 12,
            last_heartbeat_epoch_ms: 1000,
        });

        mesh.register_node(SubagentNode {
            agent_id: "agent_crypto_zk".into(),
            name: "ZK Envelope Agent".into(),
            capabilities: vec!["zk_proof".into(), "aes_gcm".into()],
            status: AgentStatus::Healthy,
            current_load_pct: 35.0,
            avg_latency_ms: 25,
            last_heartbeat_epoch_ms: 1000,
        });

        let co2_agents = mesh.find_capable_agents("co2_audit");
        assert_eq!(co2_agents.len(), 1);
        assert_eq!(co2_agents[0].agent_id, "agent_co2_merkle");

        let zk_agents = mesh.find_capable_agents("zk_proof");
        assert_eq!(zk_agents.len(), 1);
        assert_eq!(zk_agents[0].agent_id, "agent_crypto_zk");
    }
}
