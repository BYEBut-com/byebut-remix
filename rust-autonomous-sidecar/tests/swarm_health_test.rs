use super::swarm_health::{HealthReport, check};
use std::collections::HashMap;

#[test]
fn test_check_with_empty_report() {
    let report = HealthReport {
        nodes: HashMap::new(),
    };
    let result = check(&report);
    assert_eq!(result, false);
}

#[test]
fn test_check_with_single_node_unhealthy() {
    let mut nodes = HashMap::new();
    nodes.insert("node1".to_string(), false);
    let report = HealthReport {
        nodes,
    };
    let result = check(&report);
    assert_eq!(result, false);
}

#[test]
fn test_check_with_all_nodes_healthy() {
    let mut nodes = HashMap::new();
    nodes.insert("node1".to_string(), true);
    nodes.insert("node2".to_string(), true);
    let report = HealthReport {
        nodes,
    };
    let result = check(&report);
    assert_eq!(result, true);
}