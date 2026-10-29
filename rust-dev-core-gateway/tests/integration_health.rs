// BYEBUT PROPRIETARY - TRADE SECRET
// Unit Tests for Health Checks

use rust_shared_modules::nexus::{AgentMesh, AgentStatus, SubagentNode};

#[test]
fn test_health_check_agent_status() {
    let mut mesh = AgentMesh::new();

    let node = SubagentNode {
        agent_id: "health_agent".to_string(),
        name: "Health Test Agent".to_string(),
        capabilities: vec!["health".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node);

    let nodes = mesh.list_nodes();
    assert_eq!(nodes.len(), 1);
    assert_eq!(nodes[0].status, AgentStatus::Healthy);
}
