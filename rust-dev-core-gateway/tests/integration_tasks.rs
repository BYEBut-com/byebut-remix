// BYEBUT PROPRIETARY - TRADE SECRET
// Unit Tests for Task Routing

use rust_shared_modules::nexus::{AgentStatus, NexusEngine, SubagentNode};

#[test]
fn test_task_routing_with_capable_agent() {
    let mut nexus = NexusEngine::new();

    let node = SubagentNode {
        agent_id: "dianaagent".to_string(),
        name: "DIANA Agent".to_string(),
        capabilities: vec!["debt_scan".to_string(), "remediation".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    nexus.mesh_mut().register_node(node);

    let routing = nexus.route_task("task_001", "debt_scan");
    assert!(routing.is_some());
    assert_eq!(routing.unwrap().assigned_agent_id, "dianaagent");
}

#[test]
fn test_task_routing_no_capable_agent() {
    let nexus = NexusEngine::new();

    let routing = nexus.route_task("task_001", "nonexistent_capability");
    assert!(routing.is_none());
}
