//! Runtime harness for ByeBut Swarm (Rust sidecar) and sibling agents.
//!
//! Same contract as the Kiro coding harness, different surface:
//! coding agents get hooks + files; product agents get a gate in the dispatch loop.
//!
//! ```text
//! event → CONTRACT (envelope) → SENSORS → GATE
//!           → Observe | RecordOnly | NeedsApproval | Execute | Block(deviation)
//!           → TRACE (when / where / why)
//!           → if Block: DEVIATION + correct (no silent retry of a blocked action)
//! ```

pub mod adapters;
pub mod bench;
pub mod contract;
pub mod deviation;
pub mod gate;
pub mod sensor;
pub mod trace;
pub mod zkp_gate;

pub use adapters::{AgentDecisionView, AutonomyLevel, SwarmAgent};
pub use contract::{ActionKind, PolicyEnvelope};
pub use deviation::{Correction, Deviation, DeviationKind};
pub use gate::{GateDecision, SwarmHarness};
pub use sensor::{DispatchInput, SensorHit, SensorKind, Severity};
pub use trace::{DecisionTrace, MemorySink, TraceSink};
pub use zkp_gate::{ZkpGate, ZkpProof, ZkpRegistry};

pub const HARNESS_VERSION: &str = "0.1.0";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invariants_all_pass() {
        let rs = bench::run_invariants();
        for r in &rs {
            assert!(r.passed, "{} failed: {}", r.name, r.detail);
        }
    }

    #[test]
    fn full_pause_executes() {
        let mut h = SwarmHarness::new();
        h.set_autonomy("fam", AutonomyLevel::Full);
        let mut sink = MemorySink::default();
        let g = h.before_dispatch(
            DispatchInput {
                tenant_id: "fam".into(),
                correlation_id: "c1".into(),
                agent: Some(SwarmAgent::Curfew),
                action: "pause".into(),
                ..DispatchInput::default()
            },
            &mut sink,
        );
        assert!(g.allows_side_effect());
        assert_eq!(sink.decisions.len(), 1);
        assert!(sink.decisions[0].was_executed);
    }

    #[test]
    fn max_loops_stop_ask_human() {
        let mut h = SwarmHarness::new();
        h.set_autonomy("fam", AutonomyLevel::Full);
        let mut sink = MemorySink::default();
        let input = DispatchInput {
            tenant_id: "fam".into(),
            correlation_id: "loop-me".into(),
            agent: Some(SwarmAgent::Curfew),
            action: "not_a_real_action".into(),
            ..DispatchInput::default()
        };
        let mut last = None;
        for _ in 0..3 {
            last = Some(h.before_dispatch(input.clone(), &mut sink));
        }
        match last
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
        {
            GateDecision::Block { deviation } => {
                assert_eq!(deviation.loop_n, 3);
                assert_eq!(deviation.correction, Correction::StopAskHuman);
            }
            other => panic!("expected block, got {other:?}"),
        }
    }
}
