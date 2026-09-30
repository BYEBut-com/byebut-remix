//! Anomaly Detector - Statistical Outlier Detection for Executions
//!
//! Detects anomalies using Z-score method:
//! - Z = (x - mean) / σ
//! - Flag if |Z| > 2 (95% confidence, ~5% false positive rate)
//! - Per-step and full-execution anomaly detection
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 5

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyDetection {
    pub execution_id: String,
    pub is_anomaly: bool,
    pub z_score: f64,
    pub severity: AnomalySeverity,
    pub anomalous_steps: Vec<StepAnomaly>,
    pub recommendation: String,
    pub timestamp: u64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum AnomalySeverity {
    #[serde(rename = "low")]
    Low,      // 1.5 < |Z| < 2.0
    #[serde(rename = "medium")]
    Medium,   // 2.0 < |Z| < 3.0
    #[serde(rename = "high")]
    High,     // |Z| >= 3.0
    #[serde(rename = "normal")]
    Normal,   // |Z| < 1.5
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepAnomaly {
    pub step_name: String,
    pub observed_ms: u64,
    pub expected_ms: u64,
    pub z_score: f64,
    pub deviation_percent: i64,  // negative = faster, positive = slower
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyStats {
    pub total_executions_checked: u64,
    pub total_anomalies_detected: u64,
    pub anomaly_rate: f64,  // percentage
    pub high_severity_count: u64,
    pub recent_anomalies: Vec<AnomalyDetection>,
}

// ============================================================================
// ANOMALY DETECTOR
// ============================================================================

pub struct AnomalyDetector {
    step_stats: Arc<tokio::sync::Mutex<HashMap<String, (f64, f64)>>>,  // (mean, stddev)
    anomaly_history: Arc<tokio::sync::Mutex<Vec<AnomalyDetection>>>,
    total_checked: Arc<std::sync::atomic::AtomicU64>,
    total_anomalies: Arc<std::sync::atomic::AtomicU64>,
    max_history: usize,
    z_score_threshold: f64,  // Default: 2.0 (95% confidence)
}

impl AnomalyDetector {
    pub fn new(max_history: usize) -> Self {
        AnomalyDetector {
            step_stats: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            anomaly_history: Arc::new(tokio::sync::Mutex::new(Vec::new())),
            total_checked: Arc::new(std::sync::atomic::AtomicU64::new(0)),
            total_anomalies: Arc::new(std::sync::atomic::AtomicU64::new(0)),
            max_history,
            z_score_threshold: 2.0,
        }
    }

    /// Update baseline statistics from step timings
    pub async fn update_baseline(
        &self,
        step_name: String,
        mean_ms: u64,
        stddev_ms: u64,
    ) {
        let mut stats = self.step_stats.lock().await;
        stats.insert(step_name.clone(), (mean_ms as f64, stddev_ms as f64));
        tracing::debug!(
            "[AnomalyDetector] Updated baseline: {} = {:.0}±{:.0}ms",
            step_name,
            mean_ms,
            stddev_ms
        );
    }

    /// Detect anomaly in execution (full duration)
    pub async fn detect_execution_anomaly(
        &self,
        execution_id: String,
        observed_duration_ms: u64,
        step_timings: Vec<(String, u64)>,
    ) -> AnomalyDetection {
        let stats = self.step_stats.lock().await;

        // Calculate execution Z-score
        let mut total_expected = 0.0;
        let mut total_variance = 0.0;

        for (step_name, _) in &step_timings {
            if let Some((mean, stddev)) = stats.get(step_name) {
                total_expected += mean;
                total_variance += stddev.powi(2);
            }
        }

        let execution_stddev = total_variance.sqrt();
        let execution_z_score = if execution_stddev > 0.0 {
            (observed_duration_ms as f64 - total_expected) / execution_stddev
        } else {
            0.0
        };

        // Detect per-step anomalies
        let mut anomalous_steps = Vec::new();

        for (step_name, observed_ms) in step_timings {
            if let Some((mean, stddev)) = stats.get(&step_name) {
                let z = if *stddev > 0.0 {
                    (observed_ms as f64 - mean) / stddev
                } else {
                    0.0
                };

                if z.abs() > self.z_score_threshold {
                    let deviation_percent =
                        ((observed_ms as f64 - mean) / mean * 100.0) as i64;
                    anomalous_steps.push(StepAnomaly {
                        step_name,
                        observed_ms,
                        expected_ms: *mean as u64,
                        z_score: z,
                        deviation_percent,
                    });
                }
            }
        }

        let severity = self.classify_severity(execution_z_score);
        let is_anomaly = execution_z_score.abs() > self.z_score_threshold;

        let recommendation = self.generate_recommendation(&anomalous_steps, severity);

        let detection = AnomalyDetection {
            execution_id: execution_id.clone(),
            is_anomaly,
            z_score: execution_z_score,
            severity,
            anomalous_steps,
            recommendation,
            timestamp: crate::modules::performance_metrics::now_ms(),
        };

        // Update history
        let mut history = self.anomaly_history.lock().await;
        if history.len() >= self.max_history {
            history.remove(0);
        }
        history.push(detection.clone());

        // Update counters
        self.total_checked.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        if is_anomaly {
            self.total_anomalies
                .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        }

        tracing::info!(
            "[AnomalyDetector] Execution {}: Z-score={:.2}, severity={:?}, is_anomaly={}",
            execution_id,
            execution_z_score,
            severity,
            is_anomaly
        );

        detection
    }

    /// Classify severity based on Z-score
    fn classify_severity(&self, z_score: f64) -> AnomalySeverity {
        let abs_z = z_score.abs();
        if abs_z >= 3.0 {
            AnomalySeverity::High
        } else if abs_z >= 2.0 {
            AnomalySeverity::Medium
        } else if abs_z >= 1.5 {
            AnomalySeverity::Low
        } else {
            AnomalySeverity::Normal
        }
    }

    /// Generate actionable recommendation
    fn generate_recommendation(&self, anomalies: &[StepAnomaly], severity: AnomalySeverity) -> String {
        if anomalies.is_empty() {
            return "Execution within normal parameters".to_string();
        }

        let mut slowest_step = &anomalies[0];
        for anomaly in anomalies {
            if anomaly.z_score.abs() > slowest_step.z_score.abs() {
                slowest_step = anomaly;
            }
        }

        let base = match severity {
            AnomalySeverity::High => "CRITICAL: ",
            AnomalySeverity::Medium => "WARNING: ",
            AnomalySeverity::Low => "NOTICE: ",
            AnomalySeverity::Normal => "",
        };

        format!(
            "{}Step '{}' took {}% longer than expected ({}ms vs {}ms expected). {}",
            base,
            slowest_step.step_name,
            slowest_step.deviation_percent.abs(),
            slowest_step.observed_ms,
            slowest_step.expected_ms,
            if severity == AnomalySeverity::High {
                "Recommend inspection and possible retry."
            } else {
                "Monitor for patterns."
            }
        )
    }

    /// Get anomaly statistics
    pub async fn get_stats(&self) -> AnomalyStats {
        let history = self.anomaly_history.lock().await;
        let total_checked = self.total_checked.load(std::sync::atomic::Ordering::Relaxed);
        let total_anomalies = self.total_anomalies.load(std::sync::atomic::Ordering::Relaxed);

        let high_severity_count = history
            .iter()
            .filter(|a| a.severity == AnomalySeverity::High)
            .count() as u64;

        let anomaly_rate = if total_checked > 0 {
            (total_anomalies as f64 / total_checked as f64) * 100.0
        } else {
            0.0
        };

        let recent_anomalies = history
            .iter()
            .filter(|a| a.is_anomaly)
            .rev()
            .take(10)
            .cloned()
            .collect();

        AnomalyStats {
            total_executions_checked: total_checked,
            total_anomalies_detected: total_anomalies,
            anomaly_rate,
            high_severity_count,
            recent_anomalies,
        }
    }

    /// Get recent anomalies (last N)
    pub async fn get_recent_anomalies(&self, limit: usize) -> Vec<AnomalyDetection> {
        let history = self.anomaly_history.lock().await;
        history
            .iter()
            .filter(|a| a.is_anomaly)
            .rev()
            .take(limit)
            .cloned()
            .collect()
    }

    /// Clear history (for testing)
    pub async fn clear(&self) {
        let mut history = self.anomaly_history.lock().await;
        history.clear();
        self.total_checked.store(0, std::sync::atomic::Ordering::Relaxed);
        self.total_anomalies.store(0, std::sync::atomic::Ordering::Relaxed);
        tracing::info!("[AnomalyDetector] Cleared all history");
    }
}

impl Default for AnomalyDetector {
    fn default() -> Self {
        Self::new(1000)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_update_baseline() {
        let detector = AnomalyDetector::new(100);
        detector
            .update_baseline("Understand".to_string(), 150, 10)
            .await;

        // Verify via detection (baseline set)
        detector
            .update_baseline("Plan".to_string(), 200, 20)
            .await;
        detector
            .update_baseline("Execute".to_string(), 500, 50)
            .await;

        let detection = detector
            .detect_execution_anomaly(
                "test-1".to_string(),
                850,
                vec![
                    ("Understand".to_string(), 150),
                    ("Plan".to_string(), 200),
                    ("Execute".to_string(), 500),
                ],
            )
            .await;

        assert_eq!(detection.severity, AnomalySeverity::Normal);
    }

    #[tokio::test]
    async fn test_detect_high_anomaly() {
        let detector = AnomalyDetector::new(100);
        detector
            .update_baseline("Understand".to_string(), 100, 5)
            .await;

        let detection = detector
            .detect_execution_anomaly(
                "test-2".to_string(),
                500,  // Way too slow
                vec![("Understand".to_string(), 500)],
            )
            .await;

        assert!(detection.is_anomaly);
        assert!(detection.severity == AnomalySeverity::High || detection.severity == AnomalySeverity::Medium);
    }

    #[tokio::test]
    async fn test_severity_classification() {
        let detector = AnomalyDetector::default();

        assert_eq!(detector.classify_severity(0.5), AnomalySeverity::Normal);
        assert_eq!(detector.classify_severity(1.8), AnomalySeverity::Low);
        assert_eq!(detector.classify_severity(2.5), AnomalySeverity::Medium);
        assert_eq!(detector.classify_severity(3.5), AnomalySeverity::High);
    }

    #[tokio::test]
    async fn test_get_stats() {
        let detector = AnomalyDetector::new(100);
        detector
            .update_baseline("Test".to_string(), 100, 10)
            .await;

        detector
            .detect_execution_anomaly(
                "exec-1".to_string(),
                100,
                vec![("Test".to_string(), 100)],
            )
            .await;

        let stats = detector.get_stats().await;
        assert_eq!(stats.total_executions_checked, 1);
        assert!(stats.anomaly_rate >= 0.0);
    }

    #[tokio::test]
    async fn test_clear() {
        let detector = AnomalyDetector::new(100);
        detector
            .update_baseline("Test".to_string(), 100, 10)
            .await;
        detector
            .detect_execution_anomaly(
                "exec-1".to_string(),
                100,
                vec![("Test".to_string(), 100)],
            )
            .await;

        detector.clear().await;
        let stats = detector.get_stats().await;
        assert_eq!(stats.total_executions_checked, 0);
    }
}
