// BYEBUT PROPRIETARY - TRADE SECRET
// Unit Tests for NEXUS Mesh (direct module testing)

use rust_shared_modules::nexus::{AgentMesh, AgentStatus, SubagentNode};

#[test]
fn test_agent_registration() {
    let mut mesh = AgentMesh::new();

    let node = SubagentNode {
        agent_id: "test_agent".to_string(),
        name: "Test Agent".to_string(),
        capabilities: vec!["test_capability".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node);

    let retrieved = mesh.get_node("test_agent");
    assert!(retrieved.is_some());
    assert_eq!(retrieved.unwrap().agent_id, "test_agent");
}

#[test]
fn test_multiple_agent_registration() {
    let mut mesh = AgentMesh::new();

    let agents = vec![
        ("agent_1", "Agent 1", vec!["cap1"]),
        ("agent_2", "Agent 2", vec!["cap2"]),
        ("agent_3", "Agent 3", vec!["cap3"]),
    ];

    for (id, name, caps) in agents {
        let node = SubagentNode {
            agent_id: id.to_string(),
            name: name.to_string(),
            capabilities: caps.iter().map(|c| c.to_string()).collect(),
            status: AgentStatus::Healthy,
            current_load_pct: 0.0,
            avg_latency_ms: 0,
            last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
        };
        mesh.register_node(node);
    }

    assert_eq!(mesh.total_nodes(), 3);
}

#[test]
fn test_heartbeat_update() {
    let mut mesh = AgentMesh::new();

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

    let result = mesh.update_heartbeat("test_agent", 45.5, 23);
    assert!(result.is_ok());

    let updated = mesh.get_node("test_agent").unwrap();
    assert_eq!(updated.current_load_pct, 45.5);
    assert_eq!(updated.avg_latency_ms, 23);
    assert!(updated.last_heartbeat_epoch_ms > 1000);
}

#[test]
fn test_capable_agent_finding() {
    let mut mesh = AgentMesh::new();

    let node = SubagentNode {
        agent_id: "debt_agent".to_string(),
        name: "DIANA Agent".to_string(),
        capabilities: vec!["debt_scan".to_string(), "remediation".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node);

    let capable = mesh.find_capable_agents("debt_scan");
    assert_eq!(capable.len(), 1);
    assert_eq!(capable[0].agent_id, "debt_agent");

    let not_capable = mesh.find_capable_agents("nonexistent");
    assert_eq!(not_capable.len(), 0);
}
