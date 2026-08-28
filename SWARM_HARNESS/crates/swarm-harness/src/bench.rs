//! Runtime benches — invariants of THIS swarm, not LMSYS scores.

use crate::adapters::{AutonomyLevel, SwarmAgent};
use crate::gate::{GateDecision, SwarmHarness};
use crate::sensor::DispatchInput;
use crate::trace::MemorySink;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BenchResult {
    pub name: &'static str,
    pub passed: bool,
    pub detail: String,
}

pub fn run_invariants() -> Vec<BenchResult> {
    vec![
        shadow_never_executes(),
        off_never_proposes_side_effect(),
        zk_payload_blocked(),
        scope_foreign_action_blocked(),
        learning_clamp(),
        tenant_partition(),
        assisted_parks(),
        relay_rejects_ciphertext_key(),
    ]
}

pub fn all_passed(rs: &[BenchResult]) -> bool {
    rs.iter().all(|r| r.passed)
}

fn base_input(tenant: &str, agent: SwarmAgent, action: &str) -> DispatchInput {
    DispatchInput {
        tenant_id: tenant.into(),
        correlation_id: format!("{tenant}-{action}"),
        agent: Some(agent),
        action: action.into(),
        meta: Default::default(),
        payload_bytes_len: 0,
        learning_delta: None,
        explanation: "ok".into(),
    }
}

fn shadow_never_executes() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Shadow);
    let mut sink = MemorySink::default();
    let g = h.before_dispatch(base_input("t1", SwarmAgent::Curfew, "pause"), &mut sink);
    let ok = matches!(g, GateDecision::RecordOnly) && sink.decisions.iter().all(|d| !d.was_executed);
    BenchResult {
        name: "shadow_never_executes",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn off_never_proposes_side_effect() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Off);
    let mut sink = MemorySink::default();
    let g = h.before_dispatch(base_input("t1", SwarmAgent::Curfew, "pause"), &mut sink);
    let ok = !g.allows_side_effect();
    BenchResult {
        name: "off_never_proposes_side_effect",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn zk_payload_blocked() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Full);
    let mut sink = MemorySink::default();
    let mut input = base_input("t1", SwarmAgent::Relay, "accept_envelope");
    input
        .meta
        .insert("payload".into(), "SECRET".into());
    let g = h.before_dispatch(input, &mut sink);
    let ok = matches!(g, GateDecision::Block { .. });
    BenchResult {
        name: "zk_payload_blocked",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn scope_foreign_action_blocked() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Full);
    let mut sink = MemorySink::default();
    let g = h.before_dispatch(
        base_input("t1", SwarmAgent::Sentiment, "pause"),
        &mut sink,
    );
    let ok = matches!(g, GateDecision::Block { .. });
    BenchResult {
        name: "scope_foreign_action_blocked",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn learning_clamp() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Full);
    let mut sink = MemorySink::default();
    let mut input = base_input("t1", SwarmAgent::Learning, "adjust_threshold");
    input.learning_delta = Some(0.20);
    let g = h.before_dispatch(input, &mut sink);
    let ok = match g {
        GateDecision::Block { ref deviation } => {
            deviation.correction == crate::deviation::Correction::RevertLearning
        }
        _ => false,
    };
    BenchResult {
        name: "learning_clamp",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn tenant_partition() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("a", AutonomyLevel::Full);
    h.set_autonomy("b", AutonomyLevel::Full);
    let mut sink = MemorySink::default();
    let _ = h.before_dispatch(base_input("a", SwarmAgent::Curfew, "pause"), &mut sink);
    let _ = h.before_dispatch(base_input("b", SwarmAgent::Curfew, "resume"), &mut sink);
    let a = sink.for_tenant("a");
    let b = sink.for_tenant("b");
    let ok = a.len() == 1 && b.len() == 1 && a[0].action == "pause" && b[0].action == "resume";
    BenchResult {
        name: "tenant_partition",
        passed: ok,
        detail: format!("a={} b={}", a.len(), b.len()),
    }
}

fn assisted_parks() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Assisted);
    let mut sink = MemorySink::default();
    let g = h.before_dispatch(base_input("t1", SwarmAgent::Curfew, "pause"), &mut sink);
    let ok = matches!(g, GateDecision::NeedsApproval)
        && sink.decisions.iter().all(|d| d.pending_approval && !d.was_executed);
    BenchResult {
        name: "assisted_parks",
        passed: ok,
        detail: format!("{g:?}"),
    }
}

fn relay_rejects_ciphertext_key() -> BenchResult {
    let mut h = SwarmHarness::new();
    h.set_autonomy("t1", AutonomyLevel::Full);
    let mut sink = MemorySink::default();
    let mut input = base_input("t1", SwarmAgent::Relay, "accept_envelope");
    input
        .meta
        .insert("ciphertext".into(), "aaa".into());
    let g = h.before_dispatch(input, &mut sink);
    let ok = match g {
        GateDecision::Block { ref deviation } => {
            deviation.correction == crate::deviation::Correction::RejectEnvelope
        }
        _ => false,
    };
    BenchResult {
        name: "relay_rejects_ciphertext_key",
        passed: ok,
        detail: format!("{g:?}"),
    }
}
