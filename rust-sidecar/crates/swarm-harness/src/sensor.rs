//! Sensors answer when / where / why. They do not execute product logic.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::adapters::SwarmAgent;
use crate::contract::PolicyEnvelope;
use serde::{Deserialize, Serialize};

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

/// Normalized signal emitted by a sensor. It proposes context, never execution.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SensorEvent {
    pub event_id: String,
    pub sensor_id: String,
    pub kind: SensorKind,
    pub severity: Severity,
    pub agent: SwarmAgent,
    pub confidence: f32,
    pub tenant_id: String,
    pub correlation_id: String,
    pub source: String,
    pub target: String,
    pub evidence: Vec<String>,
    pub when_unix_ms: u64,
}

impl SensorEvent {
    pub fn from_hit(sensor_id: impl Into<String>, input: &DispatchInput, hit: &SensorHit) -> Self {
        let sensor_id = sensor_id.into();
        let source = format!("sensor:{sensor_id}");
        let event_id = format!(
            "{}:{}:{}:{}",
            input.tenant_id, input.correlation_id, sensor_id, hit.when_unix_ms
        );
        Self {
            event_id,
            sensor_id,
            kind: hit.kind,
            severity: hit.severity,
            agent: hit.where_agent,
            confidence: match hit.severity {
                Severity::Info => 0.60,
                Severity::Warn => 0.85,
                Severity::Block => 0.99,
            },
            tenant_id: input.tenant_id.clone(),
            correlation_id: input.correlation_id.clone(),
            source,
            target: hit.where_action.clone(),
            evidence: vec![hit.why.clone()],
            when_unix_ms: hit.when_unix_ms,
        }
    }

    pub fn dedup_key(&self) -> String {
        format!(
            "{}:{}:{}:{}",
            self.tenant_id, self.correlation_id, self.sensor_id, self.target
        )
    }

    pub fn has_minimum_evidence(&self) -> bool {
        !self.evidence.is_empty() && self.evidence.iter().all(|item| !item.trim().is_empty())
    }
}

/// Bounded event buffer. It removes duplicate signals before they reach the gate.
#[derive(Debug, Default)]
pub struct SensorEventBuffer {
    events: Vec<SensorEvent>,
    seen: std::collections::HashSet<String>,
    max_events: usize,
}

impl SensorEventBuffer {
    pub fn new(max_events: usize) -> Self {
        Self {
            events: Vec::new(),
            seen: std::collections::HashSet::new(),
            max_events,
        }
    }

    pub fn push(&mut self, event: SensorEvent) -> bool {
        if self.max_events == 0
            || !event.has_minimum_evidence()
            || !self.seen.insert(event.dedup_key())
        {
            return false;
        }
        if self.events.len() == self.max_events {
            let removed = self.events.remove(0);
            self.seen.remove(&removed.dedup_key());
        }
        self.events.push(event);
        true
    }

    pub fn events(&self) -> &[SensorEvent] {
        &self.events
    }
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

#[cfg(test)]
mod tests {
    use super::*;

    fn input() -> DispatchInput {
        DispatchInput {
            tenant_id: "tenant-a".into(),
            correlation_id: "run-1".into(),
            action: "pause".into(),
            ..DispatchInput::default()
        }
    }

    #[test]
    fn normalizes_hit_with_context_and_evidence() {
        let input = input();
        let hit = SensorHit::new(
            SensorKind::Scope,
            Severity::Block,
            SwarmAgent::Curfew,
            "pause",
            "action outside envelope",
        );
        let event = SensorEvent::from_hit("scope-sensor", &input, &hit);

        assert_eq!(event.tenant_id, "tenant-a");
        assert_eq!(event.correlation_id, "run-1");
        assert_eq!(event.confidence, 0.99);
        assert!(event.has_minimum_evidence());
    }

    #[test]
    fn buffer_deduplicates_and_bounds_events() {
        let input = input();
        let hit = SensorHit::new(
            SensorKind::Scope,
            Severity::Warn,
            SwarmAgent::Curfew,
            "pause",
            "review scope",
        );
        let event = SensorEvent::from_hit("scope-sensor", &input, &hit);
        let mut buffer = SensorEventBuffer::new(1);

        assert!(buffer.push(event.clone()));
        assert!(!buffer.push(event));
        assert_eq!(buffer.events().len(), 1);
    }

    #[test]
    fn buffer_rejects_signal_without_evidence() {
        let input = input();
        let hit = SensorHit::new(
            SensorKind::Autonomy,
            Severity::Info,
            SwarmAgent::Curfew,
            "pause",
            "",
        );
        let event = SensorEvent::from_hit("autonomy-sensor", &input, &hit);
        let mut buffer = SensorEventBuffer::new(4);

        assert!(!buffer.push(event));
        assert!(buffer.events().is_empty());
    }
}
