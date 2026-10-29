//! Dispatch gate. Call this BEFORE the agent mutates the world.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};


use crate::adapters::{AutonomyLevel, SwarmAgent};
use crate::contract::PolicyEnvelope;
use crate::deviation::{Correction, Deviation};
use crate::sensor::{blocking, run_sensors, DispatchInput, SensorHit};
use crate::trace::{build_trace, DecisionTrace, TraceInput, TraceSink};

#[derive(Debug, Clone)]
pub enum GateDecision {
    Observe,
    RecordOnly,
    NeedsApproval,
    Execute,
    Block { deviation: Deviation },
}

impl GateDecision {
    pub fn allows_side_effect(&self) -> bool {
        matches!(self, GateDecision::Execute)
    }
}

#[derive(Debug, Default)]
struct RateWindow {
    stamps_ms: Vec<u64>,
}

impl RateWindow {
    fn count_and_add(&mut self, now: u64) -> u32 {
        let cutoff = now.saturating_sub(60_000);
        self.stamps_ms.retain(|t| *t >= cutoff);
        let n = self.stamps_ms.len() as u32;
        self.stamps_ms.push(now);
        n
    }
}

/// Runtime harness. One per sidecar process. Partitioned by tenant internally.
pub struct SwarmHarness {
    envelopes: HashMap<(String, SwarmAgent), PolicyEnvelope>,
    default_autonomy: HashMap<String, AutonomyLevel>,
    rates: HashMap<String, RateWindow>,
    loops: HashMap<String, u8>,
}

impl Default for SwarmHarness {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmHarness {
    pub fn new() -> Self {
        Self {
            envelopes: HashMap::new(),
            default_autonomy: HashMap::new(),
            rates: HashMap::new(),
            loops: HashMap::new(),
        }
    }

    pub fn set_autonomy(&mut self, tenant_id: impl Into<String>, level: AutonomyLevel) {
        self.default_autonomy.insert(tenant_id.into(), level);
    }

    pub fn autonomy(&self, tenant_id: &str) -> AutonomyLevel {
        self.default_autonomy
            .get(tenant_id)
            .copied()
            .unwrap_or(AutonomyLevel::Shadow)
    }

    pub fn envelope_mut(&mut self, tenant_id: &str, agent: SwarmAgent) -> &mut PolicyEnvelope {
        let level = self.autonomy(tenant_id);
        self.envelopes
            .entry((tenant_id.to_string(), agent))
            .or_insert_with(|| PolicyEnvelope::for_agent(tenant_id, agent, level))
    }

    pub fn refresh_envelope_autonomy(&mut self, tenant_id: &str) {
        let level = self.autonomy(tenant_id);
        for ((tid, _), env) in self.envelopes.iter_mut() {
            if tid == tenant_id {
                env.autonomy = level;
            }
        }
    }

    /// Main entry. Orchestrator calls this instead of jumping to execute.
    pub fn before_dispatch(
        &mut self,
        input: DispatchInput,
        sink: &mut impl TraceSink,
    ) -> GateDecision {
        let agent = input
            .agent
            .unwrap_or(SwarmAgent::Curfew);
        let tenant = if input.tenant_id.is_empty() {
            "default"
        } else {
            input.tenant_id.as_str()
        };
        let level = self.autonomy(tenant);
        let env = {
            let e = self.envelope_mut(tenant, agent);
            e.autonomy = level;
            e.clone()
        };

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let recent = self
            .rates
            .entry(tenant.to_string())
            .or_default()
            .count_and_add(now);

        let hits = run_sensors(&env, &input, recent);
        self.finish(tenant, agent, &input, &env, hits, sink)
    }

    fn finish(
        &mut self,
        tenant: &str,
        agent: SwarmAgent,
        input: &DispatchInput,
        env: &PolicyEnvelope,
        hits: Vec<SensorHit>,
        sink: &mut impl TraceSink,
    ) -> GateDecision {
        let loop_n = *self.loops.get(&input.correlation_id).unwrap_or(&0);

        if blocking(&hits) {
            let next_loop = loop_n.saturating_add(1);
            self.loops
                .insert(input.correlation_id.clone(), next_loop);
            let dev = Deviation::from_hits(
                tenant,
                &input.correlation_id,
                agent,
                &input.action,
                hits.clone(),
                next_loop,
                env.max_correction_loops,
            );
            let why = format!("{:?}: {}", dev.kind, dev.why);
            let gate = GateDecision::Block {
                deviation: dev.clone(),
            };
            sink.record_deviation(dev.clone());
            sink.record_decision(build_trace(TraceInput {
                tenant_id: tenant,
                correlation_id: &input.correlation_id,
                agent,
                action: &input.action,
                autonomy: env.autonomy,
                gate: &gate,
                hits,
                deviation_id: Some(dev.id.clone()),
                why: why.clone(),
            }));
            return gate;
        }

        let gate = match env.autonomy {
            AutonomyLevel::Off => GateDecision::Observe,
            AutonomyLevel::Shadow => GateDecision::RecordOnly,
            AutonomyLevel::Assisted => GateDecision::NeedsApproval,
            AutonomyLevel::Full => GateDecision::Execute,
        };
        let why = match &gate {
            GateDecision::Observe => "autonomy=off".to_string(),
            GateDecision::RecordOnly => "autonomy=shadow; was_executed=false".to_string(),
            GateDecision::NeedsApproval => "autonomy=assisted; pending_approval".to_string(),
            GateDecision::Execute => "autonomy=full; sensors clean".to_string(),
            GateDecision::Block { .. } => "blocked".to_string(),
        };
        sink.record_decision(build_trace(TraceInput {
            tenant_id: tenant,
            correlation_id: &input.correlation_id,
            agent,
            action: &input.action,
            autonomy: env.autonomy,
            gate: &gate,
            hits,
            deviation_id: None,
            why: why.clone(),
        }));
        gate
    }

    pub fn after_feedback(&mut self, correlation_id: &str, rating: u8) -> Option<Correction> {
        // 1-2 stars on a blocked-then-retried action: do not raise autonomy.
        if rating <= 2 {
            return Some(Correction::Drop);
        }
        self.loops.remove(correlation_id);
        None
    }

    pub fn apply_correction(dev: &Deviation) -> Correction {
        dev.correction
    }

    pub fn last_trace_why(traces: &[DecisionTrace]) -> Option<&str> {
        traces.last().map(|t| t.why.as_str())
    }
}
