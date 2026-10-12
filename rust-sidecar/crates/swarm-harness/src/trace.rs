//! Append-only traces. This is the swarm's `.kiro/trace/`.

use crate::adapters::{AutonomyLevel, SwarmAgent};
use crate::deviation::Deviation;
use crate::gate::GateDecision;
use crate::sensor::{now_ms, DispatchInput, SensorEvent, SensorHit};

#[derive(Debug, Clone)]
pub struct DecisionTrace {
    pub ts_unix_ms: u64,
    pub tenant_id: String,
    pub correlation_id: String,
    pub agent: SwarmAgent,
    pub action: String,
    pub autonomy: AutonomyLevel,
    pub gate: String,
    pub was_executed: bool,
    pub pending_approval: bool,
    pub hits: Vec<SensorHit>,
    pub events: Vec<SensorEvent>,
    pub deviation_id: Option<String>,
    pub why: String,
}

pub struct TraceContext<'a> {
    pub tenant_id: &'a str,
    pub correlation_id: &'a str,
    pub agent: SwarmAgent,
    pub action: &'a str,
    pub autonomy: AutonomyLevel,
    pub gate: &'a GateDecision,
}

pub trait TraceSink {
    fn record_decision(&mut self, t: DecisionTrace);
    fn record_deviation(&mut self, d: Deviation);
}

/// In-memory sink, tenant-partitioned. Swap for the sidecar encrypted store.
#[derive(Debug, Default)]
pub struct MemorySink {
    pub decisions: Vec<DecisionTrace>,
    pub deviations: Vec<Deviation>,
}

impl TraceSink for MemorySink {
    fn record_decision(&mut self, t: DecisionTrace) {
        self.decisions.push(t);
    }
    fn record_deviation(&mut self, d: Deviation) {
        self.deviations.push(d);
    }
}

impl MemorySink {
    pub fn for_tenant(&self, tenant_id: &str) -> Vec<&DecisionTrace> {
        self.decisions
            .iter()
            .filter(|d| d.tenant_id == tenant_id)
            .collect()
    }
}

pub fn build_trace(
    context: TraceContext<'_>,
    hits: Vec<SensorHit>,
    deviation_id: Option<String>,
    why: impl Into<String>,
) -> DecisionTrace {
    let TraceContext {
        tenant_id,
        correlation_id,
        agent,
        action,
        autonomy,
        gate,
    } = context;
    let (was_executed, pending_approval, gate_s) = match gate {
        GateDecision::Observe => (false, false, "observe"),
        GateDecision::RecordOnly => (false, false, "record_only"),
        GateDecision::NeedsApproval => (false, true, "needs_approval"),
        GateDecision::Execute => (true, false, "execute"),
        GateDecision::Block { .. } => (false, false, "block"),
    };
    let input = DispatchInput {
        tenant_id: tenant_id.to_string(),
        correlation_id: correlation_id.to_string(),
        agent: Some(agent),
        action: action.to_string(),
        ..DispatchInput::default()
    };
    let events = hits
        .iter()
        .map(|hit| SensorEvent::from_hit(format!("{:?}", hit.kind), &input, hit))
        .collect();
    DecisionTrace {
        ts_unix_ms: now_ms(),
        tenant_id: tenant_id.into(),
        correlation_id: correlation_id.into(),
        agent,
        action: action.into(),
        autonomy,
        gate: gate_s.into(),
        was_executed,
        pending_approval,
        hits,
        events,
        deviation_id,
        why: why.into(),
    }
}
