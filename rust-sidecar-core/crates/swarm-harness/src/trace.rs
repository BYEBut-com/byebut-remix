//! Append-only traces. This is the swarm's `.kiro/trace/`.


use crate::adapters::{AutonomyLevel, SwarmAgent};
use serde::{Deserialize, Serialize};
use crate::deviation::Deviation;
use crate::gate::GateDecision;
use crate::sensor::{now_ms, SensorHit};

#[derive(Debug, Clone, Serialize, Deserialize)]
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
    pub deviation_id: Option<String>,
    pub why: String,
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

#[derive(Debug)]
pub struct TraceInput<'a> {
    pub tenant_id: &'a str,
    pub correlation_id: &'a str,
    pub agent: SwarmAgent,
    pub action: &'a str,
    pub autonomy: AutonomyLevel,
    pub gate: &'a GateDecision,
    pub hits: Vec<SensorHit>,
    pub deviation_id: Option<String>,
    pub why: String,
}

pub fn build_trace(input: TraceInput) -> DecisionTrace {
    let (was_executed, pending_approval, gate_s) = match input.gate {
        GateDecision::Observe => (false, false, "observe"),
        GateDecision::RecordOnly => (false, false, "record_only"),
        GateDecision::NeedsApproval => (false, true, "needs_approval"),
        GateDecision::Execute => (true, false, "execute"),
        GateDecision::Block { .. } => (false, false, "block"),
    };
    DecisionTrace {
        ts_unix_ms: now_ms(),
        tenant_id: input.tenant_id.into(),
        correlation_id: input.correlation_id.into(),
        agent: input.agent,
        action: input.action.into(),
        autonomy: input.autonomy,
        gate: gate_s.into(),
        was_executed,
        pending_approval,
        hits: input.hits,
        deviation_id: input.deviation_id,
        why: input.why,
    }
}
