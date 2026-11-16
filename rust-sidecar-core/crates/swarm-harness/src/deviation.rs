//! Deviation + correction. Generation ≠ evaluation also applies at runtime:
//! a blocked action is not retried as-is.


use crate::adapters::SwarmAgent;
use crate::sensor::{now_ms, SensorHit};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DeviationKind {
    Autonomy,
    Scope,
    ZeroKnowledge,
    RateLimit,
    LearningBound,
    EnvelopeSize,
    Pii,
    Claim,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Correction {
    /// Do not execute. Record only.
    Drop,
    /// Assisted: park for human approval.
    ParkForApproval,
    /// LearningAgent: roll back last delta.
    RevertLearning,
    /// Relay: reject envelope / flood.
    RejectEnvelope,
    /// Ask human. Loop exhausted.
    StopAskHuman,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Deviation {
    pub id: String,
    pub tenant_id: String,
    pub correlation_id: String,
    pub agent: SwarmAgent,
    pub action: String,
    pub kind: DeviationKind,
    pub when_unix_ms: u64,
    pub where_detail: String,
    pub why: String,
    pub loop_n: u8,
    pub correction: Correction,
    pub sensor_hits: Vec<SensorHit>,
}

impl Deviation {
    pub fn from_hits(
        tenant_id: &str,
        correlation_id: &str,
        agent: SwarmAgent,
        action: &str,
        hits: Vec<SensorHit>,
        loop_n: u8,
        max_loops: u8,
    ) -> Self {
        let primary = hits
            .iter()
            .find(|h| h.severity == crate::sensor::Severity::Block)
            .or_else(|| hits.first());
        let kind = primary
            .map(|h| kind_from_sensor(h.kind))
            .unwrap_or(DeviationKind::Unknown);
        let why = primary
            .map(|h| h.why.clone())
            .unwrap_or_else(|| "unspecified".into());
        let correction = if loop_n >= max_loops {
            Correction::StopAskHuman
        } else {
            correction_for(kind, agent)
        };
        Self {
            id: format!("dev-{correlation_id}-{loop_n}"),
            tenant_id: tenant_id.into(),
            correlation_id: correlation_id.into(),
            agent,
            action: action.into(),
            kind,
            when_unix_ms: now_ms(),
            where_detail: format!("{:?}.{}", agent, action),
            why,
            loop_n,
            correction,
            sensor_hits: hits,
        }
    }
}

fn kind_from_sensor(k: crate::sensor::SensorKind) -> DeviationKind {
    use crate::sensor::SensorKind::*;
    match k {
        Autonomy => DeviationKind::Autonomy,
        Scope => DeviationKind::Scope,
        ZeroKnowledge => DeviationKind::ZeroKnowledge,
        EnvelopeSize => DeviationKind::EnvelopeSize,
        RateLimit => DeviationKind::RateLimit,
        Pii => DeviationKind::Pii,
        LearningBound => DeviationKind::LearningBound,
        Claim => DeviationKind::Claim,
    }
}

fn correction_for(kind: DeviationKind, agent: SwarmAgent) -> Correction {
    match (kind, agent) {
        (DeviationKind::LearningBound, SwarmAgent::Learning) => Correction::RevertLearning,
        (DeviationKind::ZeroKnowledge, SwarmAgent::Relay) => Correction::RejectEnvelope,
        (DeviationKind::EnvelopeSize, SwarmAgent::Relay) => Correction::RejectEnvelope,
        _ => Correction::Drop,
    }
}
