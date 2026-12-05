//! OMNI-TEST - Impact-based Test Prioritizer
//!
//! Maps modified source files to affected test suites and calculates
//! optimal execution order to maximize early failure discovery and minimize CI time.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum TestImpactLevel {
    Critical,
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactedTest {
    pub test_target: String,
    pub source_trigger: String,
    pub impact_level: TestImpactLevel,
    pub estimated_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactAnalysisReport {
    pub total_suite_tests: usize,
    pub impacted_tests_count: usize,
    pub skipped_tests_count: usize,
    pub execution_time_reduction_pct: f64,
    pub scheduled_tests: Vec<ImpactedTest>,
}

pub struct ImpactPrioritizer {
    total_known_tests: usize,
    avg_test_duration_ms: u64,
}

impl ImpactPrioritizer {
    pub fn new(total_known_tests: usize) -> Self {
        Self {
            total_known_tests: total_known_tests.max(10),
            avg_test_duration_ms: 150,
        }
    }

    /// Analyze changed files and return impacted tests prioritized by risk
    pub fn prioritize_impact(&self, modified_files: &[String]) -> ImpactAnalysisReport {
        let mut impacted = Vec::new();

        for file in modified_files {
            let lower = file.to_lowercase();
            let (target, impact) = if lower.contains("billing")
                || lower.contains("ledger")
                || lower.contains("wallet")
            {
                (
                    format!("test_{}_financial", sanitize_name(file)),
                    TestImpactLevel::Critical,
                )
            } else if lower.contains("crypto")
                || lower.contains("auth")
                || lower.contains("security")
            {
                (
                    format!("test_{}_security", sanitize_name(file)),
                    TestImpactLevel::Critical,
                )
            } else if lower.contains("core")
                || lower.contains("sidecar")
                || lower.contains("shared")
            {
                (
                    format!("test_{}_integration", sanitize_name(file)),
                    TestImpactLevel::High,
                )
            } else if lower.contains("routes") || lower.contains("api") || lower.contains("server")
            {
                (
                    format!("test_{}_api", sanitize_name(file)),
                    TestImpactLevel::Medium,
                )
            } else {
                (
                    format!("test_{}_ui", sanitize_name(file)),
                    TestImpactLevel::Low,
                )
            };

            impacted.push(ImpactedTest {
                test_target: target,
                source_trigger: file.clone(),
                impact_level: impact,
                estimated_duration_ms: self.avg_test_duration_ms,
            });
        }

        // Sort by impact level: Critical -> High -> Medium -> Low
        impacted.sort_by_key(|t| match t.impact_level {
            TestImpactLevel::Critical => 0,
            TestImpactLevel::High => 1,
            TestImpactLevel::Medium => 2,
            TestImpactLevel::Low => 3,
        });

        let impacted_count = impacted.len();
        let skipped_count = self.total_known_tests.saturating_sub(impacted_count);
        let reduction_pct = if self.total_known_tests > 0 {
            (skipped_count as f64 / self.total_known_tests as f64) * 100.0
        } else {
            0.0
        };

        ImpactAnalysisReport {
            total_suite_tests: self.total_known_tests,
            impacted_tests_count: impacted_count,
            skipped_tests_count: skipped_count,
            execution_time_reduction_pct: reduction_pct,
            scheduled_tests: impacted,
        }
    }
}

fn sanitize_name(path: &str) -> String {
    path.replace(['/', '\\', '.'], "_")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prioritizes_critical_security_and_billing_over_ui() {
        let prioritizer = ImpactPrioritizer::new(100);
        let files = vec![
            "src/components/ide/Button.tsx".to_string(),
            "server/routes/billing.ts".to_string(),
            "rust-sidecar/src/crypto_envelope.rs".to_string(),
        ];

        let report = prioritizer.prioritize_impact(&files);
        assert_eq!(report.impacted_tests_count, 3);
        assert_eq!(report.skipped_tests_count, 97);
        assert_eq!(report.execution_time_reduction_pct, 97.0);

        // Billing and Crypto should come first
        assert_eq!(
            report.scheduled_tests[0].impact_level,
            TestImpactLevel::Critical
        );
        assert_eq!(
            report.scheduled_tests[1].impact_level,
            TestImpactLevel::Critical
        );
        assert_eq!(report.scheduled_tests[2].impact_level, TestImpactLevel::Low);
    }
}
