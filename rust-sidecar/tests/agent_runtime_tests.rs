use byebut_sidecar::autonomous::AutonomousAgent;

#[test]
fn autonomous_agent_reports_real_runtime_status() {
    let mut agent = AutonomousAgent::new("bye-but-rust-agent");
    agent.add_memory(
        "Observed new auth flow and verified runtime evidence",
        "Connect learning memory to execution path",
        "Learning needs verifiable steps, not only docs",
    );

    let status = agent.status();
    assert_eq!(status.identity, "bye-but-rust-agent");
    assert!(status.tool_count >= 4);
    assert!(!status.active_tools.is_empty());
    assert!(!status.memory.lessons.is_empty());
    assert!(!status.product_metrics.is_empty());

    let insight = agent.generate_insight("autonomy");
    assert!(insight.confidence > 0.0);
    assert!(!insight.actions.is_empty());

    let plan = agent.build_plan(
        "learning",
        "Persist runtime evidence and score the safest next action",
    );
    assert!(!plan.plan_id.is_empty());
    assert!(!plan.actions.is_empty());
    assert!(plan.confidence > 0.0);
}
