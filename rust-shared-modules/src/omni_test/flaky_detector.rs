//! OMNI-TEST - Flaky Test Detector
//!
//! Tracks test execution histories, analyzes pass/fail flips and runtime jitter,
//! and identifies non-deterministic tests with automated quarantine recommendations.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum FlakyStatus {
    Deterministic,
    SuspectedFlaky,
    QuarantineRequired,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestRunRecord {
    pub passed: bool,
    pub duration_ms: u64,
    pub timestamp_epoch_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlakyAnalysis {
    pub test_name: String,
    pub total_runs: usize,
    pub failure_rate: f64,
    pub flip_rate: f64,
    pub duration_variance_ms: f64,
    pub flakiness_score: f64,
    pub status: FlakyStatus,
    pub recommendation: String,
}

pub struct FlakyDetector {
    history: HashMap<String, Vec<TestRunRecord>>,
}

impl Default for FlakyDetector {
    fn default() -> Self {
        Self::new()
    }
}

impl FlakyDetector {
    pub fn new() -> Self {
        Self {
            history: HashMap::new(),
        }
    }

    /// Record a test execution outcome
    pub fn record_run(&mut self, test_name: &str, passed: bool, duration_ms: u64, timestamp: u64) {
        let entry = self.history.entry(test_name.to_string()).or_default();
        entry.push(TestRunRecord {
            passed,
            duration_ms,
            timestamp_epoch_ms: timestamp,
        });
        if entry.len() > 50 {
            entry.remove(0);
        }
    }

    /// Analyze a specific test for non-determinism
    pub fn analyze_test(&self, test_name: &str) -> Option<FlakyAnalysis> {
        let runs = self.history.get(test_name)?;
        if runs.len() < 3 {
            return None;
        }

        let total_runs = runs.len();
        let failures = runs.iter().filter(|r| !r.passed).count();
        let failure_rate = failures as f64 / total_runs as f64;

        // Count state flips (e.g. pass -> fail or fail -> pass)
        let mut flips = 0;
        for i in 1..total_runs {
            if runs[i].passed != runs[i - 1].passed {
                flips += 1;
            }
        }
        let flip_rate = flips as f64 / (total_runs - 1) as f64;

        // Calculate duration variance
        let avg_dur: f64 =
            runs.iter().map(|r| r.duration_ms as f64).sum::<f64>() / total_runs as f64;
        let var_sum: f64 = runs
            .iter()
            .map(|r| {
                let diff = r.duration_ms as f64 - avg_dur;
                diff * diff
            })
            .sum();
        let duration_variance = var_sum / total_runs as f64;

        // Composite flakiness score: 70% state flips + 30% failure rate when not 100% failure
        let flakiness_score = if failure_rate > 0.0 && failure_rate < 1.0 {
            (flip_rate * 0.70) + (failure_rate * 0.30)
        } else {
            0.0
        };

        let (status, recommendation) = if flakiness_score >= 0.40 {
            (
                FlakyStatus::QuarantineRequired,
                "Quarantine immediately. Isolate from CI gating and refactor race conditions or external mocks.".into(),
            )
        } else if flakiness_score >= 0.15 {
            (
                FlakyStatus::SuspectedFlaky,
                "Suspected flaky test. Monitor jitter and add deterministic timeout gates.".into(),
            )
        } else {
            (
                FlakyStatus::Deterministic,
                "Stable test with deterministic execution history.".into(),
            )
        };

        Some(FlakyAnalysis {
            test_name: test_name.to_string(),
            total_runs,
            failure_rate,
            flip_rate,
            duration_variance_ms: duration_variance,
            flakiness_score,
            status,
            recommendation,
        })
    }

    /// Analyze all tracked tests
    pub fn analyze_all(&self) -> Vec<FlakyAnalysis> {
        let mut results = Vec::new();
        for name in self.history.keys() {
            if let Some(analysis) = self.analyze_test(name) {
                results.push(analysis);
            }
        }
        results.sort_by(|a, b| {
            b.flakiness_score
                .partial_cmp(&a.flakiness_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_intermittent_flip_flop_as_quarantine() {
        let mut detector = FlakyDetector::new();
        let test_name = "test_subagent_mesh_sync";

        // Alternating pass/fail
        for i in 0..10 {
            let passed = i % 2 == 0;
            detector.record_run(test_name, passed, 100 + (i * 10), 1000 + i);
        }

        let analysis = detector.analyze_test(test_name).expect("analysis");
        assert_eq!(analysis.status, FlakyStatus::QuarantineRequired);
        assert!(analysis.flakiness_score > 0.50);
    }

    #[test]
    fn stable_test_is_deterministic() {
        let mut detector = FlakyDetector::new();
        let test_name = "test_math_add";

        for i in 0..10 {
            detector.record_run(test_name, true, 20, 1000 + i);
        }

        let analysis = detector.analyze_test(test_name).expect("analysis");
        assert_eq!(analysis.status, FlakyStatus::Deterministic);
        assert_eq!(analysis.flakiness_score, 0.0);
    }
}
