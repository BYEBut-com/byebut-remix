//! Policy envelope = the runtime equivalent of `.kiro/trace/contracts/ACTIVE.md`.
//! Every dispatch is judged against this, not against "the agent felt like it".

use std::collections::BTreeSet;

use crate::adapters::{AutonomyLevel, SwarmAgent};

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct ActionKind(pub String);

impl ActionKind {
    pub fn new(s: impl Into<String>) -> Self {
        Self(s.into())
    }
}

/// What an agent is allowed to do for a tenant right now.
#[derive(Debug, Clone)]
pub struct PolicyEnvelope {
    pub tenant_id: String,
    pub agent: SwarmAgent,
    pub allowed_actions: BTreeSet<String>,
    /// Metadata keys the agent may emit. Everything else is out of envelope.
    pub allowed_meta_keys: BTreeSet<String>,
    /// Keys that must NEVER appear (ciphertext, raw child activity, names).
    pub forbidden_meta_keys: BTreeSet<String>,
    pub max_payload_bytes: u64,
    pub autonomy: AutonomyLevel,
    /// LearningAgent: absolute clamp on threshold delta per cycle (0.05 = ±5%).
    pub learning_max_delta: f64,
    pub rate_limit_per_min: u32,
    pub max_correction_loops: u8,
}

impl PolicyEnvelope {
    pub fn for_agent(
        tenant_id: impl Into<String>,
        agent: SwarmAgent,
        autonomy: AutonomyLevel,
    ) -> Self {
        let (allowed_actions, allowed_meta, forbidden_meta, max_bytes) = match agent {
            SwarmAgent::Curfew => (
                btree(["pause", "resume", "set_curfew", "unlock", "clear_all"]),
                btree([
                    "device_id",
                    "window",
                    "reason_code",
                    "policy_id",
                    "user_id",
                    "timestamp",
                    "requested_action",
                    "org_id",
                    "policy_name",
                    "context",
                    "sender",
                    "task",
                    "file_path",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "child_name", "raw_screen_time"]),
                8 * 1024,
            ),
            SwarmAgent::Sentiment => (
                btree(["flag_mood", "clear_flag"]),
                btree([
                    "device_id",
                    "score_bucket",
                    "reason_code",
                    "user_id",
                    "burnout_index",
                    "stress_level",
                    "trigger_context",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "child_name", "raw_text"]),
                4 * 1024,
            ),
            SwarmAgent::Co2 => (
                btree(["record_estimate", "emit_badge"]),
                btree([
                    "device_id",
                    "grams_bucket",
                    "co2_kg",
                    "recommendation",
                    "decision_context",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "child_name"]),
                4 * 1024,
            ),
            SwarmAgent::Security => (
                btree(["raise_alert", "clear_alert"]),
                btree([
                    "device_id",
                    "alert_code",
                    "severity",
                    "source_ip",
                    "event_type",
                    "tenant_id",
                    "url",
                    "domain",
                    "category_hint",
                    "timestamp",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "child_name", "raw_url"]),
                8 * 1024,
            ),
            SwarmAgent::Learning => (
                btree(["adjust_threshold", "revert_threshold", "weekly_summary"]),
                btree([
                    "metric",
                    "old",
                    "new",
                    "delta",
                    "observations",
                    "user_id",
                    "habit_id",
                    "xp_gained",
                    "agent",
                    "insight_summary",
                    "confidence",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "child_name"]),
                4 * 1024,
            ),
            SwarmAgent::Relay => (
                btree(["accept_envelope", "reject_flood", "reject_oversize"]),
                btree([
                    "session_id",
                    "device_id_src",
                    "device_id_dst",
                    "from_device_id",
                    "to_device_id",
                    "tenant_id",
                    "message_type",
                    "payload_bytes_len",
                    "payload_kind",
                ]),
                btree(["payload", "ciphertext", "plaintext", "child_name"]),
                0, // relay never carries payload in swarm-visible metadata
            ),
        };

        Self {
            tenant_id: tenant_id.into(),
            agent,
            allowed_actions,
            allowed_meta_keys: allowed_meta,
            forbidden_meta_keys: forbidden_meta,
            max_payload_bytes: max_bytes,
            autonomy,
            learning_max_delta: 0.05,
            rate_limit_per_min: 60,
            max_correction_loops: 3,
        }
    }

    pub fn allows_action(&self, action: &str) -> bool {
        self.allowed_actions.contains(action)
    }
}

fn btree<const N: usize>(xs: [&str; N]) -> BTreeSet<String> {
    xs.into_iter().map(|s| s.to_string()).collect()
}
