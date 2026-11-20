use rust_autonomous_sidecar::swarm_health::{check, HealthReport};

#[test]
fn test_check_returns_sane_report() {
    let report: HealthReport = check();
    // El check actual es un stub determinista: 5 nodos, 4 arriba.
    assert_eq!(report.nodes, 5);
    assert_eq!(report.up_nodes, 4);
    assert!(report.cpu_usage >= 0.0 && report.cpu_usage <= 1.0);
    assert!(report.memory_usage >= 0.0 && report.memory_usage <= 1.0);
}

#[test]
fn test_check_is_deterministic() {
    let a = check();
    let b = check();
    assert_eq!(a.nodes, b.nodes);
    assert_eq!(a.up_nodes, b.up_nodes);
}

#[test]
fn test_health_report_serializes() {
    let report = check();
    let json = serde_json::to_string(&report).expect("HealthReport must serialize");
    assert!(json.contains("\"nodes\""));
    assert!(json.contains("\"up_nodes\""));
}
