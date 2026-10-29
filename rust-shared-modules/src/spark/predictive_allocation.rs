//! SPARK Predictive Allocation & OOM Prevention Engine
//!
//! Models process memory trajectories and predicts OOM events before occurrence,
//! triggering preventive cache eviction or concurrency throttling.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OomRiskLevel {
    Safe,
    Moderate,
    High,
    Critical,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreventiveAction {
    NormalOperation,
    TrimVolatileCaches,
    ThrottleNewTasks,
    InitiateGracefulWorkerRestart,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OomPrediction {
    pub risk_level: OomRiskLevel,
    pub used_memory_mb: f64,
    pub available_memory_mb: f64,
    pub memory_utilization_pct: f64,
    pub estimated_seconds_to_oom: Option<f64>,
    pub recommended_action: PreventiveAction,
    pub details: String,
}

pub struct PredictiveAllocationEngine {
    warning_threshold_pct: f64,
    critical_threshold_pct: f64,
}

impl PredictiveAllocationEngine {
    pub fn new(warning_threshold_pct: f64, critical_threshold_pct: f64) -> Self {
        Self {
            warning_threshold_pct: warning_threshold_pct.clamp(0.5, 0.95),
            critical_threshold_pct: critical_threshold_pct.clamp(0.7, 0.99),
        }
    }

    /// Predict OOM risk given current usage and allocation rate
    pub fn evaluate(
        &self,
        current_used_bytes: u64,
        total_limit_bytes: u64,
        growth_rate_bytes_sec: f64,
    ) -> OomPrediction {
        if total_limit_bytes == 0 {
            return OomPrediction {
                risk_level: OomRiskLevel::Safe,
                used_memory_mb: 0.0,
                available_memory_mb: 0.0,
                memory_utilization_pct: 0.0,
                estimated_seconds_to_oom: None,
                recommended_action: PreventiveAction::NormalOperation,
                details: "No memory limits defined".to_string(),
            };
        }

        let used_mb = current_used_bytes as f64 / (1024.0 * 1024.0);
        let limit_mb = total_limit_bytes as f64 / (1024.0 * 1024.0);
        let avail_mb = (limit_mb - used_mb).max(0.0);
        let util_pct = (used_mb / limit_mb).clamp(0.0, 1.0);

        let seconds_to_oom = if growth_rate_bytes_sec > 0.0 && avail_mb > 0.0 {
            let remaining_bytes = total_limit_bytes.saturating_sub(current_used_bytes);
            Some(remaining_bytes as f64 / growth_rate_bytes_sec)
        } else {
            None
        };

        let (risk_level, recommended_action, details) = if util_pct >= self.critical_threshold_pct
            || seconds_to_oom.map(|s| s < 60.0).unwrap_or(false)
        {
            (
                OomRiskLevel::Critical,
                PreventiveAction::InitiateGracefulWorkerRestart,
                format!(
                    "Memory utilization at {:.1}% (CRITICAL) with {:.1}MB remaining. Rapid OOM imminent.",
                    util_pct * 100.0,
                    avail_mb
                ),
            )
        } else if util_pct >= self.warning_threshold_pct
            || seconds_to_oom.map(|s| s < 300.0).unwrap_or(false)
        {
            (
                OomRiskLevel::High,
                PreventiveAction::ThrottleNewTasks,
                format!(
                    "Memory utilization at {:.1}% (HIGH). Throttling execution queue.",
                    util_pct * 100.0
                ),
            )
        } else if util_pct >= 0.70 {
            (
                OomRiskLevel::Moderate,
                PreventiveAction::TrimVolatileCaches,
                format!(
                    "Moderate memory utilization ({:.1}%). Recommending volatile cache pruning.",
                    util_pct * 100.0
                ),
            )
        } else {
            (
                OomRiskLevel::Safe,
                PreventiveAction::NormalOperation,
                format!(
                    "Memory utilization normal at {:.1}% ({:.1}MB / {:.1}MB).",
                    util_pct * 100.0,
                    used_mb,
                    limit_mb
                ),
            )
        };

        OomPrediction {
            risk_level,
            used_memory_mb: used_mb,
            available_memory_mb: avail_mb,
            memory_utilization_pct: util_pct * 100.0,
            estimated_seconds_to_oom: seconds_to_oom,
            recommended_action,
            details,
        }
    }
}

impl Default for PredictiveAllocationEngine {
    fn default() -> Self {
        Self::new(0.80, 0.92)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn predicts_critical_oom_when_threshold_exceeded() {
        let engine = PredictiveAllocationEngine::default();
        let total = 1000 * 1024 * 1024; // 1000MB
        let used = 950 * 1024 * 1024; // 950MB (95%)
        let prediction = engine.evaluate(used, total, 1024.0 * 1024.0);

        assert_eq!(prediction.risk_level, OomRiskLevel::Critical);
        assert_eq!(
            prediction.recommended_action,
            PreventiveAction::InitiateGracefulWorkerRestart
        );
    }
}
