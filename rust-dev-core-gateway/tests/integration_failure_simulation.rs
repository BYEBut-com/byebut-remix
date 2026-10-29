// BYEBUT PROPRIETARY - TRADE SECRET
// Integration Tests for Agent Failure Simulation

use rust_shared_modules::nexus::{AgentMesh, AgentStatus, SubagentNode, MeshAutoHealing};

#[test]
fn test_agent_failure_detection() {
    let mut mesh = AgentMesh::new();
    let healer = MeshAutoHealing::new(5000);

    let node = SubagentNode {
        agent_id: "test_agent".to_string(),
        name: "Test Agent".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node);

    // Simulate agent failure by setting old heartbeat
    let current_time = chrono::Utc::now().timestamp_millis() as u64 + 20000; // 20 seconds in future

    let events = healer.audit_and_heal(&mut mesh, current_time);

    assert_eq!(events.len(), 1);
    assert_eq!(events[0].new_status, AgentStatus::Offline);
    assert_eq!(events[0].agent_id, "test_agent");
}

#[test]
fn test_task_rerouting_after_failure() {
    use rust_shared_modules::nexus::{NexusEngine};

    let mut nexus = NexusEngine::new();

    // Register two agents with same capability
    let node1 = SubagentNode {
        agent_id: "agent_1".to_string(),
        name: "Agent 1".to_string(),
        capabilities: vec!["test_capability".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    let node2 = SubagentNode {
        agent_id: "agent_2".to_string(),
        name: "Agent 2".to_string(),
        capabilities: vec!["test_capability".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    nexus.mesh_mut().register_node(node1);
    nexus.mesh_mut().register_node(node2);

    // First routing should succeed
    let routing1 = nexus.route_task("task_001", "test_capability");
    assert!(routing1.is_some());

    // Simulate agent_1 failure by re-registering with offline status
    let failed_node = SubagentNode {
        agent_id: "agent_1".to_string(),
        name: "Agent 1".to_string(),
        capabilities: vec!["test_capability".to_string()],
        status: AgentStatus::Offline,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: 1000,
    };
    nexus.mesh_mut().register_node(failed_node);

    // Second routing should still succeed with agent_2
    let routing2 = nexus.route_task("task_002", "test_capability");
    assert!(routing2.is_some());
    assert_eq!(routing2.unwrap().assigned_agent_id, "agent_2");
}

#[test]
fn test_cascading_failure() {
    let mut mesh = AgentMesh::new();
    let healer = MeshAutoHealing::new(5000);

    // Register multiple agents
    for i in 1..=5 {
        let node = SubagentNode {
            agent_id: format!("agent_{}", i),
            name: format!("Agent {}", i),
            capabilities: vec!["test".to_string()],
            status: AgentStatus::Healthy,
            current_load_pct: 0.0,
            avg_latency_ms: 0,
            last_heartbeat_epoch_ms: 1000 + (i as u64 * 1000),
        };

        mesh.register_node(node);
    }

    // Simulate cascading failure (all agents stop heartbeat)
    let current_time = 20000;

    let events = healer.audit_and_heal(&mut mesh, current_time);

    // All agents should be marked offline
    assert_eq!(events.len(), 5);

    for event in &events {
        assert_eq!(event.new_status, AgentStatus::Offline);
    }
}

#[test]
fn test_partial_failure_recovery() {
    let mut mesh = AgentMesh::new();
    let healer = MeshAutoHealing::new(5000);

    // Register two agents
    let node1 = SubagentNode {
        agent_id: "agent_1".to_string(),
        name: "Agent 1".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: 1000,
    };

    let node2 = SubagentNode {
        agent_id: "agent_2".to_string(),
        name: "Agent 2".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node1);
    mesh.register_node(node2);

    // agent_1 fails
    let current_time = 20000;
    let events = healer.audit_and_heal(&mut mesh, current_time);

    assert_eq!(events.len(), 1);
    assert_eq!(events[0].agent_id, "agent_1");

    // agent_1 recovers by re-registering with healthy status
    let recovered_node = SubagentNode {
        agent_id: "agent_1".to_string(),
        name: "Agent 1".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(recovered_node);

    let recovered = mesh.get_node("agent_1").unwrap();
    assert_eq!(recovered.status, AgentStatus::Healthy);
}

#[test]
fn test_failure_with_active_tasks() {
    let mut mesh = AgentMesh::new();
    let healer = MeshAutoHealing::new(5000);

    let node = SubagentNode {
        agent_id: "busy_agent".to_string(),
        name: "Busy Agent".to_string(),
        capabilities: vec!["test".to_string()],
        status: AgentStatus::Busy,
        current_load_pct: 75.0,
        avg_latency_ms: 50,
        last_heartbeat_epoch_ms: 1000,
    };

    mesh.register_node(node);

    // Agent fails while busy
    let current_time = 20000;
    let events = healer.audit_and_heal(&mut mesh, current_time);

    assert_eq!(events.len(), 1);
    assert_eq!(events[0].previous_status, AgentStatus::Busy);
    assert_eq!(events[0].new_status, AgentStatus::Offline);
}
