//! Learning Agent – Conservative Threshold Adjuster with Contextual Learning
//!
//! # ADR: Learning Agent Design
//!
//! The LearningAgent observes the outcomes of decisions made by other swarm agents
//! (whether they were accepted/rejected by users) and conservatively adjusts the
//! numeric thresholds those agents use.
//!
//! ## Contextual Learning
//! The agent now learns from contextual signals:
//! - Time of day: morning (6-12), afternoon (12-18), evening (18-22), night (22-6)
//! - Day type: weekday vs weekend
//! - Device type: device_id
//! - Decision type: action_proposed
//!
//! When enough observations are available for a specific context (≥10), the agent
//! uses contextual thresholds. Otherwise, it falls back to global thresholds.
//!
//! ## Safety Constraints
//! - Maximum adjustment per cycle: ±5% of the current threshold value.
//! - Minimum observations required before any adjustment: 10.
//! - Safety net: if average confidence drops >10% after an adjustment, it is
//!   automatically reverted in the next reflection cycle.
//! - All changes are logged in the `adjustment_history` with timestamps.
//!
//! ## Privacy
//! - Thresholds are stored locally (via `SwarmPersistenceStore`).
//! - No learning data ever leaves the device without explicit user opt-in.
//!
//! ## Threshold Ownership
//! Default thresholds (fallback when no learned value exists):
//! - Sentiment burnout: 0.75 (75/100)
//! - Curfew sensitivity: 0.80
//! - CO2 alert: 1.0 kg/day
//! - Security anomaly: severity "high" mapped to sensitivity 0.85

use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, LearnedThresholds, SwarmMessage,
    SwarmMessagePayload,
};
use chrono::{DateTime, Datelike, Timelike, Utc, Weekday};
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

// ─────────────────────────────────────────────────────────────────────────────
// Context Types
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum TimeBucket {
    Morning,   // 6:00 - 12:00
    Afternoon, // 12:00 - 18:00
    Evening,   // 18:00 - 22:00
    Night,     // 22:00 - 6:00
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DayType {
    Weekday,
    Weekend,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct DecisionContext {
    pub time_bucket: TimeBucket,
    pub day_type: DayType,
    pub device_id: String,
    pub decision_type: String,
}

impl DecisionContext {
    fn from_timestamp_and_device(timestamp_ms: u64, device_id: &str, decision_type: &str) -> Self {
        let dt =
            DateTime::<Utc>::from_timestamp_millis(timestamp_ms as i64).unwrap_or_else(Utc::now);

        let hour = dt.hour();
        let time_bucket = if (6..12).contains(&hour) {
            TimeBucket::Morning
        } else if (12..18).contains(&hour) {
            TimeBucket::Afternoon
        } else if (18..22).contains(&hour) {
            TimeBucket::Evening
        } else {
            TimeBucket::Night
        };

        let day_type = match dt.weekday() {
            Weekday::Sat | Weekday::Sun => DayType::Weekend,
            _ => DayType::Weekday,
        };

        Self {
            time_bucket,
            day_type,
            device_id: device_id.to_string(),
            decision_type: decision_type.to_string(),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Default thresholds
// ─────────────────────────────────────────────────────────────────────────────

fn default_thresholds() -> HashMap<AgentRole, f64> {
    let mut m = HashMap::new();
    m.insert(AgentRole::Sentiment, 0.75);
    m.insert(AgentRole::Curfew, 0.80);
    m.insert(AgentRole::CO2, 1.0);
    m.insert(AgentRole::Security, 0.85);
    m
}

// ─────────────────────────────────────────────────────────────────────────────
// Observation record
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone)]
struct DecisionOutcome {
    _decision_id: String,
    agent_role: AgentRole,
    was_accepted: bool,
    confidence: f64,
    _timestamp_ms: u64,
    context: DecisionContext,
}

// ─────────────────────────────────────────────────────────────────────────────
// LearningAgent
// ─────────────────────────────────────────────────────────────────────────────

pub struct LearningAgent {
    /// Current global thresholds (may be adjusted from defaults).
    pub thresholds: Arc<RwLock<HashMap<AgentRole, f64>>>,
    /// Contextual thresholds: (agent_role, context) -> threshold value
    contextual_thresholds: Arc<RwLock<HashMap<(AgentRole, DecisionContext), f64>>>,
    /// Ring buffer of observed decision outcomes.
    observations: Arc<RwLock<Vec<DecisionOutcome>>>,
    /// History of threshold adjustments (for explainability + safety net).
    adjustment_history: Arc<RwLock<Vec<ThresholdAdjustment>>>,
    /// Previous snapshot of thresholds (for safety-net revert).
    previous_thresholds: Arc<RwLock<HashMap<AgentRole, f64>>>,
    /// Previous snapshot of contextual thresholds (for safety-net revert).
    previous_contextual_thresholds: Arc<RwLock<HashMap<(AgentRole, DecisionContext), f64>>>,
    /// Confidence averages before the last adjustment (safety net baseline).
    pre_adjustment_confidence: Arc<RwLock<HashMap<AgentRole, f64>>>,
    /// Contextual confidence averages before the last adjustment.
    pre_adjustment_contextual_confidence: Arc<RwLock<HashMap<(AgentRole, DecisionContext), f64>>>,
    processed_count: Arc<AtomicU64>,
    _decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
}

#[derive(Debug, Clone)]
struct ThresholdAdjustment {
    agent_role: AgentRole,
    context: Option<DecisionContext>,
    old_value: f64,
    new_value: f64,
    delta_pct: f64,
    reason: String,
    timestamp_ms: u64,
}

impl LearningAgent {
    pub fn new() -> Self {
        Self {
            thresholds: Arc::new(RwLock::new(default_thresholds())),
            contextual_thresholds: Arc::new(RwLock::new(HashMap::new())),
            observations: Arc::new(RwLock::new(Vec::new())),
            adjustment_history: Arc::new(RwLock::new(Vec::new())),
            previous_thresholds: Arc::new(RwLock::new(default_thresholds())),
            previous_contextual_thresholds: Arc::new(RwLock::new(HashMap::new())),
            pre_adjustment_confidence: Arc::new(RwLock::new(HashMap::new())),
            pre_adjustment_contextual_confidence: Arc::new(RwLock::new(HashMap::new())),
            processed_count: Arc::new(AtomicU64::new(0)),
            _decision_count: Arc::new(AtomicU64::new(0)),
            last_active: Arc::new(AtomicU64::new(0)),
        }
    }

    /// Seed the agent with thresholds recovered from persistent storage.
    pub async fn restore_thresholds(&self, learned: &LearnedThresholds) {
        if learned.thresholds.is_empty() {
            return;
        }
        let mut thresholds = self.thresholds.write().await;
        for role in [
            AgentRole::Sentiment,
            AgentRole::Curfew,
            AgentRole::CO2,
            AgentRole::Security,
        ] {
            if let Some(v) = learned.get(&role) {
                thresholds.insert(role, v);
                info!("LearningAgent: Restored threshold {:?} = {:.4}", role, v);
            }
        }
    }

    /// Record that a decision was accepted or rejected by the user.
    ///
    /// Call this from the Orchestrator when a user approves/rejects a decision.
    pub async fn observe_outcome(
        &self,
        decision_id: &str,
        agent_role: AgentRole,
        was_accepted: bool,
        confidence: f64,
        device_id: &str,
        decision_type: &str,
    ) {
        let now_ms = now_ms();
        let context = DecisionContext::from_timestamp_and_device(now_ms, device_id, decision_type);

        let mut obs = self.observations.write().await;
        obs.push(DecisionOutcome {
            _decision_id: decision_id.to_string(),
            agent_role,
            was_accepted,
            confidence,
            _timestamp_ms: now_ms,
            context: context.clone(),
        });
        // Keep at most 500 observations (ring buffer).
        // Pre-compute the drain count to avoid simultaneous mutable+immutable borrows.
        let overflow = obs.len().saturating_sub(500);
        if overflow > 0 {
            obs.drain(0..overflow);
        }
        info!(
            "LearningAgent: Recorded outcome for {} (accepted={}, confidence={:.2}, context={:?})",
            decision_id, was_accepted, confidence, context
        );
    }

    /// Record explicit user feedback (1 to 5 star rating or implicit behavioral signal)
    pub async fn observe_explicit_feedback(
        &self,
        feedback: &crate::swarm::types::UserFeedback,
        device_id: &str,
        decision_type: &str,
    ) {
        use crate::swarm::types::FeedbackType;
        let (was_accepted, confidence) = match &feedback.feedback {
            FeedbackType::ExplicitRating(stars) => {
                let accepted = *stars >= 4;
                let conf = (*stars as f64 / 5.0).clamp(0.2, 1.0);
                (accepted, conf)
            }
            FeedbackType::ImplicitBehavior(signal) => {
                let accepted = signal != "dismissed" && signal != "rejected";
                (accepted, 0.70)
            }
        };

        info!(
            "LearningAgent: Received explicit feedback for decision {} (agent={:?}, rating_accepted={}, conf={:.2})",
            feedback.decision_id, feedback.agent_role, was_accepted, confidence
        );

        self.observe_outcome(
            &feedback.decision_id,
            feedback.agent_role,
            was_accepted,
            confidence,
            device_id,
            decision_type,
        )
        .await;
    }

    /// Get the current threshold for a specific agent role (global threshold).
    pub async fn threshold_for(&self, role: AgentRole) -> f64 {
        let thresholds = self.thresholds.read().await;
        thresholds.get(&role).copied().unwrap_or(0.75)
    }

    /// Get the threshold for a specific agent role with context.
    /// Returns contextual threshold if enough observations exist (≥10), otherwise global threshold.
    pub async fn threshold_for_with_context(
        &self,
        role: AgentRole,
        device_id: &str,
        decision_type: &str,
    ) -> f64 {
        let now_ms = now_ms();
        let context = DecisionContext::from_timestamp_and_device(now_ms, device_id, decision_type);

        // Check if we have enough observations for this context
        let obs = self.observations.read().await;
        let context_obs_count = obs
            .iter()
            .filter(|o| o.agent_role == role && o.context == context)
            .count();

        drop(obs);

        if context_obs_count >= 10 {
            let contextual_thresholds = self.contextual_thresholds.read().await;
            if let Some(&threshold) = contextual_thresholds.get(&(role, context.clone())) {
                info!(
                    "LearningAgent: Using contextual threshold for {:?} (context={:?}, value={:.4})",
                    role, context, threshold
                );
                return threshold;
            }
        }

        // Fallback to global threshold
        let thresholds = self.thresholds.read().await;
        let global_threshold = thresholds.get(&role).copied().unwrap_or(0.75);
        info!(
            "LearningAgent: Using global threshold for {:?} (context={:?}, obs_count={}, value={:.4})",
            role, context, context_obs_count, global_threshold
        );
        global_threshold
    }

    /// Export current thresholds as a `LearnedThresholds` struct for persistence.
    pub async fn export_thresholds(&self) -> LearnedThresholds {
        let thresholds = self.thresholds.read().await;
        let obs = self.observations.read().await;
        let mut result = LearnedThresholds::default();
        for (role, &value) in thresholds.iter() {
            result.set(*role, value);
        }
        result.total_observations = obs.len() as u64;
        result.last_adjusted_at = self
            .adjustment_history
            .read()
            .await
            .last()
            .map(|a| ms_to_iso(a.timestamp_ms));
        result.weekly_summary = Some(self.build_weekly_summary(&thresholds, obs.len()).await);
        result
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Core learning logic
    // ─────────────────────────────────────────────────────────────────────────

    async fn run_adjustment_cycle(&self) {
        let obs = self.observations.read().await;

        // Require at least 10 observations before adjusting anything.
        if obs.len() < 10 {
            info!(
                "LearningAgent: Only {} observations — minimum 10 required. Skipping adjustment.",
                obs.len()
            );
            return;
        }

        // ── Global threshold adjustment (original logic) ─────────────────────
        // Compute per-agent acceptance rate and average confidence.
        let mut accepted: HashMap<AgentRole, u32> = HashMap::new();
        let mut total: HashMap<AgentRole, u32> = HashMap::new();
        let mut confidence_sum: HashMap<AgentRole, f64> = HashMap::new();

        for o in obs.iter() {
            *total.entry(o.agent_role).or_insert(0) += 1;
            *confidence_sum.entry(o.agent_role).or_insert(0.0) += o.confidence;
            if o.was_accepted {
                *accepted.entry(o.agent_role).or_insert(0) += 1;
            }
        }

        drop(obs); // Release read lock before acquiring write lock.

        // ── Safety net: check if last adjustment degraded confidence ──────
        {
            let pre = self.pre_adjustment_confidence.read().await;
            let mut thresholds = self.thresholds.write().await;
            let mut history = self.adjustment_history.write().await;
            let prev = self.previous_thresholds.read().await;

            for (role, &pre_conf) in pre.iter() {
                let current_conf = confidence_sum
                    .get(role)
                    .copied()
                    .map(|s| s / (*total.get(role).unwrap_or(&1) as f64))
                    .unwrap_or(pre_conf);

                // Revert if confidence dropped > 10%.
                if pre_conf > 0.0 && (pre_conf - current_conf) / pre_conf > 0.10 {
                    if let Some(&prev_val) = prev.get(role) {
                        let current = thresholds.get(role).copied().unwrap_or(prev_val);
                        warn!(
                            "LearningAgent: Safety net triggered for {:?}. Confidence dropped \
                             {:.1}% → reverting threshold from {:.4} to {:.4}",
                            role,
                            (pre_conf - current_conf) / pre_conf * 100.0,
                            current,
                            prev_val
                        );
                        thresholds.insert(*role, prev_val);
                        history.push(ThresholdAdjustment {
                            agent_role: *role,
                            context: None,
                            old_value: current,
                            new_value: prev_val,
                            delta_pct: (prev_val - current) / current * 100.0,
                            reason: "Safety net revert: confidence degraded >10%".to_string(),
                            timestamp_ms: now_ms(),
                        });
                    }
                }
            }
        }

        // ── Compute new global adjustments ───────────────────────────────────
        let mut thresholds = self.thresholds.write().await;
        let mut prev_snap = self.previous_thresholds.write().await;
        let mut pre_conf_snap = self.pre_adjustment_confidence.write().await;
        let mut history = self.adjustment_history.write().await;

        for (role, &tot) in &total {
            let acc = accepted.get(role).copied().unwrap_or(0);
            let acceptance_rate = acc as f64 / tot as f64;
            let avg_conf = confidence_sum.get(role).copied().unwrap_or(0.0) / tot as f64;

            let current = thresholds.entry(*role).or_insert(0.75);
            let old = *current;

            // ADR: Adjustment logic
            // - Acceptance rate > 80%: threshold is calibrated or too strict → relax slightly.
            // - Acceptance rate < 40%: too many false positives → tighten.
            // - 40–80%: optimal range, no change.
            let delta = if acceptance_rate > 0.80 {
                // Slightly raise threshold (less sensitive = fewer decisions).
                old * 0.02 // +2% → capped below at ±5%
            } else if acceptance_rate < 0.40 {
                // Lower threshold (more sensitive = decisions fire earlier).
                -old * 0.03 // -3%
            } else {
                0.0
            };

            // Cap adjustment at ±5%.
            let capped_delta = delta.clamp(-old * 0.05, old * 0.05);

            if capped_delta.abs() > 0.001 {
                let new_val = (old + capped_delta).clamp(0.10, 0.99);
                *current = new_val;

                // Save snapshot for safety net.
                prev_snap.insert(*role, old);
                pre_conf_snap.insert(*role, avg_conf);

                let delta_pct = capped_delta / old * 100.0;
                info!(
                    "LearningAgent: Adjusted global {:?} threshold {:.4} → {:.4} ({:+.1}%, \
                     acceptance_rate={:.0}%, n={})",
                    role,
                    old,
                    new_val,
                    delta_pct,
                    acceptance_rate * 100.0,
                    tot
                );

                history.push(ThresholdAdjustment {
                    agent_role: *role,
                    context: None,
                    old_value: old,
                    new_value: new_val,
                    delta_pct,
                    reason: format!(
                        "Global: Acceptance rate {:.0}% over {} observations",
                        acceptance_rate * 100.0,
                        tot
                    ),
                    timestamp_ms: now_ms(),
                });
            }
        }

        // ── Contextual threshold adjustment ───────────────────────────────────
        // Now adjust thresholds for specific contexts if enough observations exist
        let obs = self.observations.read().await;

        // Group observations by (agent_role, context)
        let mut context_groups: HashMap<(AgentRole, DecisionContext), Vec<&DecisionOutcome>> =
            HashMap::new();
        for o in obs.iter() {
            context_groups
                .entry((o.agent_role, o.context.clone()))
                .or_default()
                .push(o);
        }

        let mut contextual_thresholds = self.contextual_thresholds.write().await;
        let mut prev_contextual_snap = self.previous_contextual_thresholds.write().await;
        let mut pre_contextual_conf_snap = self.pre_adjustment_contextual_confidence.write().await;

        for ((role, context), context_obs) in context_groups {
            // Only adjust if we have at least 10 observations for this context
            if context_obs.len() < 10 {
                continue;
            }

            let tot = context_obs.len() as u32;
            let acc = context_obs.iter().filter(|o| o.was_accepted).count() as u32;
            let acceptance_rate = acc as f64 / tot as f64;
            let avg_conf = context_obs.iter().map(|o| o.confidence).sum::<f64>() / tot as f64;

            // Get the global threshold as baseline
            let global_threshold = thresholds.get(&role).copied().unwrap_or(0.75);

            // Get or create contextual threshold (start with global threshold)
            let current = contextual_thresholds
                .entry((role, context.clone()))
                .or_insert(global_threshold);
            let old = *current;

            // Same adjustment logic as global
            let delta = if acceptance_rate > 0.80 {
                old * 0.02 // +2%
            } else if acceptance_rate < 0.40 {
                -old * 0.03 // -3%
            } else {
                0.0
            };

            let capped_delta = delta.clamp(-old * 0.05, old * 0.05);

            if capped_delta.abs() > 0.001 {
                let new_val = (old + capped_delta).clamp(0.10, 0.99);
                *current = new_val;

                // Save snapshot for safety net
                prev_contextual_snap.insert((role, context.clone()), old);
                pre_contextual_conf_snap.insert((role, context.clone()), avg_conf);

                let delta_pct = capped_delta / old * 100.0;
                let context_desc = format_context_description(&context);

                info!(
                    "LearningAgent: Adjusted contextual {:?} threshold for {} {:.4} → {:.4} ({:+.1}%, \
                     acceptance_rate={:.0}%, n={})",
                    role, context_desc, old, new_val, delta_pct, acceptance_rate * 100.0, tot
                );

                history.push(ThresholdAdjustment {
                    agent_role: role,
                    context: Some(context),
                    old_value: old,
                    new_value: new_val,
                    delta_pct,
                    reason: format!(
                        "Contextual ({}): Acceptance rate {:.0}% over {} observations",
                        context_desc,
                        acceptance_rate * 100.0,
                        tot
                    ),
                    timestamp_ms: now_ms(),
                });
            }
        }
    }

    async fn build_weekly_summary(
        &self,
        _thresholds: &HashMap<AgentRole, f64>,
        obs_count: usize,
    ) -> String {
        let history = self.adjustment_history.read().await;
        if history.is_empty() {
            return format!(
                "Esta semana no se realizaron ajustes de umbrales. \
                 Se registraron {} observaciones. \
                 Los umbrales se mantienen en sus valores por defecto.",
                obs_count
            );
        }

        // Separate global and contextual adjustments
        let mut global_adjustments = Vec::new();
        let mut contextual_adjustments = Vec::new();

        for a in history.iter() {
            if a.context.is_some() {
                contextual_adjustments.push(a);
            } else {
                global_adjustments.push(a);
            }
        }

        let mut summary_parts = Vec::new();

        // Add global adjustments summary
        if !global_adjustments.is_empty() {
            let global_str: Vec<String> = global_adjustments
                .iter()
                .rev()
                .take(3)
                .map(|a| {
                    format!(
                        "  • {:?}: {:.2} → {:.2} ({:+.1}%) — {}",
                        a.agent_role, a.old_value, a.new_value, a.delta_pct, a.reason
                    )
                })
                .collect();
            summary_parts.push(format!(
                "Ajustes globales ({}):\n{}",
                global_adjustments.len(),
                global_str.join("\n")
            ));
        }

        // Add contextual adjustments summary
        if !contextual_adjustments.is_empty() {
            let contextual_str: Vec<String> = contextual_adjustments
                .iter()
                .rev()
                .take(5)
                .map(|a| {
                    let context_desc = a
                        .context
                        .as_ref()
                        .map(format_context_description)
                        .unwrap_or_else(|| "desconocido".to_string());
                    format!(
                        "  • {:?} ({}): {:.2} → {:.2} ({:+.1}%) — {}",
                        a.agent_role, context_desc, a.old_value, a.new_value, a.delta_pct, a.reason
                    )
                })
                .collect();
            summary_parts.push(format!(
                "Ajustes contextuales ({}):\n{}",
                contextual_adjustments.len(),
                contextual_str.join("\n")
            ));
        }

        format!(
            "Resumen de aprendizaje semanal ({} observaciones, {} ajustes totales):\n{}",
            obs_count,
            history.len(),
            summary_parts.join("\n")
        )
    }
}

impl Default for LearningAgent {
    fn default() -> Self {
        Self::new()
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// SwarmAgent implementation
// ─────────────────────────────────────────────────────────────────────────────

impl SwarmAgent for LearningAgent {
    fn role(&self) -> AgentRole {
        AgentRole::Learning
    }

    fn handle_message<'a>(
        &'a self,
        msg: &'a SwarmMessage,
    ) -> Pin<Box<dyn Future<Output = Option<AgentDecision>> + Send + 'a>> {
        Box::pin(async move {
            self.processed_count.fetch_add(1, Ordering::Relaxed);
            self.last_active.store(now_ms(), Ordering::Relaxed);

            match &msg.payload {
                SwarmMessagePayload::InsightGenerated {
                    agent,
                    insight_summary,
                    confidence,
                } => {
                    info!(
                        "LearningAgent: Observed insight from {:?} (confidence={:.2}): {}",
                        agent, confidence, insight_summary
                    );
                    let accepted = *confidence >= 0.5;
                    // For now, use default context values when message doesn't contain device/decision info
                    self.observe_outcome(
                        &msg.correlation_id.0,
                        *agent,
                        accepted,
                        *confidence,
                        "unknown",          // default device_id
                        "unknown_decision", // default decision_type
                    )
                    .await;
                }
                SwarmMessagePayload::UserFeedbackReceived(feedback) => {
                    // Use device_id and decision_type from feedback if available, otherwise defaults
                    let device_id = feedback.device_id.as_deref().unwrap_or("unknown");
                    let decision_type = feedback
                        .decision_type
                        .as_deref()
                        .unwrap_or("unknown_decision");
                    self.observe_explicit_feedback(feedback, device_id, decision_type)
                        .await;
                }
                _ => {}
            }

            None // LearningAgent does not generate direct decisions
        })
    }

    fn reflect<'a>(&'a self) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            self.run_adjustment_cycle().await;
            info!("LearningAgent: Reflection cycle complete.");
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            let obs_len = self.observations.read().await.len() as u64;
            AgentStatusInfo {
                role: AgentRole::Learning,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: obs_len, // observations serve as the "decision" count here
                avg_latency_ms: 0.5,
                confidence_avg: 0.0,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }

    fn autonomy_level_changed<'a>(
        &'a self,
        new_level: AutonomyLevel,
    ) -> Pin<Box<dyn Future<Output = ()> + Send + 'a>> {
        Box::pin(async move {
            info!("LearningAgent: Autonomy level changed to {:?}", new_level);
        })
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn ms_to_iso(ms: u64) -> String {
    use std::time::{Duration, UNIX_EPOCH};
    let t = UNIX_EPOCH + Duration::from_millis(ms);
    chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339()
}

pub fn format_context_description(context: &DecisionContext) -> String {
    let time_str = match context.time_bucket {
        TimeBucket::Morning => "mañana",
        TimeBucket::Afternoon => "tarde",
        TimeBucket::Evening => "noche",
        TimeBucket::Night => "madrugada",
    };

    let day_str = match context.day_type {
        DayType::Weekday => "día laboral",
        DayType::Weekend => "fin de semana",
    };

    // Truncate device_id for privacy in logs
    let device_short = if context.device_id.len() > 8 {
        &context.device_id[..8]
    } else {
        &context.device_id
    };

    // Truncate decision_type for readability
    let decision_short = if context.decision_type.len() > 20 {
        &context.decision_type[..20]
    } else {
        &context.decision_type
    };

    format!(
        "{} {}, dispositivo: {}, acción: {}",
        time_str, day_str, device_short, decision_short
    )
}
