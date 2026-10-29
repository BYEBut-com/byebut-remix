// BYEBUT PROPRIETARY - TRADE SECRET
// Unit Tests for Auto-Healing

use rust_shared_modules::nexus::{AgentMesh, AgentStatus, SubagentNode, MeshAutoHealing};

#[test]
fn test_auto_healing_marks_offline() {
    let mut mesh = AgentMesh::new();
    let healer = MeshAutoHealing::new(5000); // 5 second timeout

    let node = SubagentNode {
        agent_id: "test_agent".to_string(),
        name: "Test Agent".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: 1000,
    };

    mesh.register_node(node);

    // Current time is 12000 (elapsed = 11000 > 10000 -> 2x timeout)
    let events = healer.audit_and_heal(&mut mesh, 12000);
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].new_status, AgentStatus::Offline);
}
