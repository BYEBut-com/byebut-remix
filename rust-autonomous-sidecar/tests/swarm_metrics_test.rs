use rust_autonomous_sidecar::swarm_metrics::*;
use serde_json;

#[test]
fn test_record_step() {
    let mut metrics = SwarmMetrics::new();
    metrics.record_step("step1".to_string(), 100, true);
    metrics.record_step("step2".to_string(), 200, false);

    assert_eq!(metrics.total_steps, 2);
    assert_eq!(metrics.successful_steps, 1);
    assert_eq!(metrics.failed_steps, 1);
    assert_eq!(metrics.step_metrics.len(), 2);
}

#[test]
fn test_summary_json() {
    let mut metrics = SwarmMetrics::new();
    metrics.record_step("step1".to_string(), 100, true);
    metrics.record_step("step2".to_string(), 200, false);

    let json = metrics.summary_json();
    let parsed: SwarmMetrics = serde_json::from_str(&json).unwrap();

    assert_eq!(parsed.total_steps, 2);
    assert_eq!(parsed.successful_steps, 1);
    assert_eq!(parsed.failed_steps, 1);
    assert_eq!(parsed.step_metrics.len(), 2);
}