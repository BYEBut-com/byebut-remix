//! GUARDIAN - Behavioral Anomaly Detection Engine
//!
//! Evaluates runtime agent behavior, token expenditure velocities, and access patterns
//! to detect intrusion attempts, privilege escalations, and automated abuse.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum AnomalySeverity {
    Benign,
    Warning,
    CriticalBreach,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalySignal {
    pub signal_id: String,
    pub source_entity: String,
    pub metric_name: String,
    pub observed_value: f64,
    pub baseline_threshold: f64,
    pub severity: AnomalySeverity,
    pub recommended_action: String,
}

pub struct BehavioralAnomalyDetector {
    token_velocity_limit_per_min: f64,
    failed_auth_limit_per_min: u32,
}

impl Default for BehavioralAnomalyDetector {
    fn default() -> Self {
        Self::new()
    }
}

impl BehavioralAnomalyDetector {
    pub fn new() -> Self {
        Self {
            token_velocity_limit_per_min: 50_000.0,
            failed_auth_limit_per_min: 10,
        }
    }

    /// Audit runtime behavior telemetry
    pub fn evaluate_telemetry(
        &self,
        entity_id: &str,
        tokens_consumed_last_min: f64,
        failed_auth_attempts: u32,
        is_admin_escalation_attempted: bool,
    ) -> Vec<AnomalySignal> {
        let mut signals = Vec::new();

        if is_admin_escalation_attempted {
            signals.push(AnomalySignal {
                signal_id: format!("ANOM-{:04}", signals.len() + 1),
                source_entity: entity_id.to_string(),
                metric_name: "privilege_escalation".into(),
                observed_value: 1.0,
                baseline_threshold: 0.0,
                severity: AnomalySeverity::CriticalBreach,
                recommended_action:
                    "Trigger immediate Security Sentry KillSwitch and revoke auth token.".into(),
            });
        }

        if tokens_consumed_last_min > self.token_velocity_limit_per_min {
            signals.push(AnomalySignal {
                signal_id: format!("ANOM-{:04}", signals.len() + 1),
                source_entity: entity_id.to_string(),
                metric_name: "token_burn_velocity".into(),
                observed_value: tokens_consumed_last_min,
                baseline_threshold: self.token_velocity_limit_per_min,
                severity: AnomalySeverity::Warning,
                recommended_action: "Throttle LLM generation quota and alert workspace admin."
                    .into(),
            });
        }

        if failed_auth_attempts > self.failed_auth_limit_per_min {
            signals.push(AnomalySignal {
                signal_id: format!("ANOM-{:04}", signals.len() + 1),
                source_entity: entity_id.to_string(),
                metric_name: "failed_auth_rate".into(),
                observed_value: failed_auth_attempts as f64,
                baseline_threshold: self.failed_auth_limit_per_min as f64,
                severity: AnomalySeverity::CriticalBreach,
                recommended_action:
                    "Block IP origin and challenge session with multi-factor proof.".into(),
            });
        }

        signals
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_privilege_escalation_as_critical_breach() {
        let detector = BehavioralAnomalyDetector::new();
        let signals = detector.evaluate_telemetry("subagent_untrusted", 1000.0, 0, true);

        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].severity, AnomalySeverity::CriticalBreach);
        assert!(signals[0].recommended_action.contains("KillSwitch"));
    }

    #[test]
    fn normal_activity_triggers_zero_anomalies() {
        let detector = BehavioralAnomalyDetector::new();
        let signals = detector.evaluate_telemetry("subagent_normal", 5000.0, 1, false);
        assert!(signals.is_empty());
    }
}
