//! OMNI-TEST - Unified Intelligent Testing Framework
//!
//! Provides automated unit test synthesis, impact-based execution prioritization,
//! non-deterministic (flaky) test diagnosis, and parallel test scheduling.

pub mod flaky_detector;
pub mod impact_prioritizer;
pub mod parallel_runner;
pub mod test_generator;

pub use flaky_detector::{FlakyAnalysis, FlakyDetector, FlakyStatus, TestRunRecord};
pub use impact_prioritizer::{
    ImpactAnalysisReport, ImpactPrioritizer, ImpactedTest, TestImpactLevel,
};
pub use parallel_runner::{ParallelRunner, TestSuiteExecutionPlan};
pub use test_generator::{GeneratedTestCase, GenerationReport, TestGenerator};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OmniTestAnalysis {
    pub engine_version: String,
    pub timestamp: String,
    pub generation: Option<GenerationReport>,
    pub impact: ImpactAnalysisReport,
    pub flaky_summary: Vec<FlakyAnalysis>,
    pub execution_plan: TestSuiteExecutionPlan,
}

pub struct OmniTestEngine {
    generator: TestGenerator,
    prioritizer: ImpactPrioritizer,
    flaky_detector: FlakyDetector,
    runner: ParallelRunner,
}

impl OmniTestEngine {
    pub fn new(total_known_tests: usize, concurrency_limit: usize) -> Self {
        Self {
            generator: TestGenerator::new(),
            prioritizer: ImpactPrioritizer::new(total_known_tests),
            flaky_detector: FlakyDetector::new(),
            runner: ParallelRunner::new(concurrency_limit),
        }
    }

    pub fn generator(&self) -> &TestGenerator {
        &self.generator
    }

    pub fn prioritizer(&self) -> &ImpactPrioritizer {
        &self.prioritizer
    }

    pub fn flaky_detector_mut(&mut self) -> &mut FlakyDetector {
        &mut self.flaky_detector
    }

    pub fn runner(&self) -> &ParallelRunner {
        &self.runner
    }

    /// Run complete impact analysis, generation, and schedule plan
    pub fn evaluate_change(
        &self,
        modified_files: &[String],
        inspect_file_content: Option<(&str, &str)>,
    ) -> OmniTestAnalysis {
        let generation = inspect_file_content
            .map(|(path, content)| self.generator.generate_tests(path, content));

        let impact = self.prioritizer.prioritize_impact(modified_files);

        let durations: Vec<u64> = impact
            .scheduled_tests
            .iter()
            .map(|t| t.estimated_duration_ms)
            .collect();

        let execution_plan = self.runner.plan_execution(&durations);
        let flaky_summary = self.flaky_detector.analyze_all();

        OmniTestAnalysis {
            engine_version: "1.0.0-alpha".to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            generation,
            impact,
            flaky_summary,
            execution_plan,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_omni_test_workflow_evaluates_change() {
        let mut engine = OmniTestEngine::new(50, 4);

        // Record some test history
        engine
            .flaky_detector_mut()
            .record_run("test_network_sync", true, 80, 1000);
        engine
            .flaky_detector_mut()
            .record_run("test_network_sync", false, 95, 1001);
        engine
            .flaky_detector_mut()
            .record_run("test_network_sync", true, 85, 1002);

        let modified_files = vec![
            "rust-sidecar/src/crypto_envelope.rs".to_string(),
            "server/routes/billing.ts".to_string(),
        ];

        let rust_code = r#"
            pub fn seal_envelope(data: &[u8]) -> Vec<u8> {
                data.to_vec()
            }
        "#;

        let analysis = engine.evaluate_change(
            &modified_files,
            Some(("rust-sidecar/src/crypto_envelope.rs", rust_code)),
        );

        assert_eq!(analysis.impact.impacted_tests_count, 2);
        assert!(analysis.impact.execution_time_reduction_pct > 90.0);
        assert!(analysis.generation.is_some());
        assert_eq!(analysis.generation.unwrap().detected_functions, 1);
        assert!(!analysis.flaky_summary.is_empty());
        assert!(analysis.execution_plan.speedup_factor >= 1.0);
    }
}
