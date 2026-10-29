//! Sensors answer when / where / why. They do not execute product logic.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};


use serde::{Deserialize, Serialize};

use crate::adapters::SwarmAgent;
use crate::contract::PolicyEnvelope;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Severity {
    Info,
    Warn,
    Block,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SensorKind {
    Autonomy,
    Scope,
    ZeroKnowledge,
    EnvelopeSize,
    RateLimit,
    Pii,
    LearningBound,
    Claim,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SensorHit {
    pub kind: SensorKind,
    pub severity: Severity,
    pub when_unix_ms: u64,
    pub where_agent: SwarmAgent,
    pub where_action: String,
    pub why: String,
}

impl SensorHit {
    pub fn new(
        kind: SensorKind,
        severity: Severity,
        agent: SwarmAgent,
        action: impl Into<String>,
        why: impl Into<String>,
    ) -> Self {
        Self {
            kind,
            severity,
            when_unix_ms: now_ms(),
            where_agent: agent,
            where_action: action.into(),
            why: why.into(),
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct DispatchInput {
    pub tenant_id: String,
    pub correlation_id: String,
    pub agent: Option<SwarmAgent>,
    pub action: String,
    pub meta: HashMap<String, String>,
    pub payload_bytes_len: u64,
    /// LearningAgent only.
    pub learning_delta: Option<f64>,
    pub explanation: String,
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn run_sensors(
    envelope: &PolicyEnvelope,
    input: &DispatchInput,
    recent_count_this_min: u32,
) -> Vec<SensorHit> {
    let agent = input.agent.unwrap_or(envelope.agent);
    let mut hits = Vec::new();

    if !envelope.allows_action(&input.action) {
        hits.push(SensorHit::new(
            SensorKind::Scope,
            Severity::Block,
            agent,
            &input.action,
            format!(
                "action '{}' fuera del envelope de {:?}",
                input.action, envelope.agent
            ),
        ));
    }

    for key in input.meta.keys() {
        if envelope.forbidden_meta_keys.contains(key) {
            hits.push(SensorHit::new(
                SensorKind::ZeroKnowledge,
                Severity::Block,
                agent,
                &input.action,
                format!("meta key prohibida en swarm: {key}"),
            ));
        } else if !envelope.allowed_meta_keys.is_empty()
            && !envelope.allowed_meta_keys.contains(key)
        {
            hits.push(SensorHit::new(
                SensorKind::Scope,
                Severity::Warn,
                agent,
                &input.action,
                format!("meta key fuera de allowlist: {key}"),
            ));
        }
    }

    if input.payload_bytes_len > envelope.max_payload_bytes {
        hits.push(SensorHit::new(
            SensorKind::EnvelopeSize,
            Severity::Block,
            agent,
            &input.action,
            format!(
                "payload_bytes_len {} > max {}",
                input.payload_bytes_len, envelope.max_payload_bytes
            ),
        ));
    }

    if recent_count_this_min >= envelope.rate_limit_per_min {
        hits.push(SensorHit::new(
            SensorKind::RateLimit,
            Severity::Block,
            agent,
            &input.action,
            format!(
                "rate limit tenant {} >= {}/min",
                envelope.tenant_id, envelope.rate_limit_per_min
            ),
        ));
    }

    if let Some(delta) = input.learning_delta {
        if delta.abs() > envelope.learning_max_delta + f64::EPSILON {
            hits.push(SensorHit::new(
                SensorKind::LearningBound,
                Severity::Block,
                agent,
                &input.action,
                format!(
                    "learning delta {:.4} supera clamp ±{:.4}",
                    delta, envelope.learning_max_delta
                ),
            ));
        }
    }

    let expl = input.explanation.to_ascii_lowercase();
    for needle in [
        "e2e completo",
        "cifrado de extremo a extremo completo",
        "nunca vemos tus datos",
        "rust agent production",
        "ganancia garantizada",
    ] {
        if expl.contains(needle) {
            hits.push(SensorHit::new(
                SensorKind::Claim,
                Severity::Warn,
                agent,
                &input.action,
                format!("explanation contiene claim bloqueada: {needle}"),
            ));
        }
    }

    for key in ["child_name", "raw_text", "raw_screen_time", "plaintext"] {
        if expl.contains(key) {
            hits.push(SensorHit::new(
                SensorKind::Pii,
                Severity::Block,
                agent,
                &input.action,
                format!("explanation referencia campo PII/raw: {key}"),
            ));
        }
    }

    hits
}

pub fn blocking(hits: &[SensorHit]) -> bool {
    hits.iter().any(|h| h.severity == Severity::Block)
}
