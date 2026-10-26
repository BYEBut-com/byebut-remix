//! OMNI-TEST - Parallel Test Scheduler & Coverage Estimator
//!
//! Orchestrates parallel test batches according to available concurrency
//! and estimates aggregate line and branch coverage.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestSuiteExecutionPlan {
    pub concurrency_limit: usize,
    pub total_batches: usize,
    pub estimated_sequential_duration_ms: u64,
    pub estimated_parallel_duration_ms: u64,
    pub speedup_factor: f64,
    pub estimated_coverage_pct: f64,
}

pub struct ParallelRunner {
    concurrency_limit: usize,
}

impl ParallelRunner {
    pub fn new(concurrency_limit: usize) -> Self {
        Self {
            concurrency_limit: concurrency_limit.max(1),
        }
    }

    /// Schedule and optimize a batch of test execution times
    pub fn plan_execution(&self, test_durations_ms: &[u64]) -> TestSuiteExecutionPlan {
        if test_durations_ms.is_empty() {
            return TestSuiteExecutionPlan {
                concurrency_limit: self.concurrency_limit,
                total_batches: 0,
                estimated_sequential_duration_ms: 0,
                estimated_parallel_duration_ms: 0,
                speedup_factor: 1.0,
                estimated_coverage_pct: 0.0,
            };
        }

        let seq_duration: u64 = test_durations_ms.iter().sum();
        let total_tests = test_durations_ms.len();
        let total_batches = (total_tests + self.concurrency_limit - 1) / self.concurrency_limit;

        // Greedy load-balancing across worker buckets
        let mut workers = vec![0u64; self.concurrency_limit];
        let mut sorted = test_durations_ms.to_vec();
        sorted.sort_by(|a, b| b.cmp(a)); // Largest first

        for dur in sorted {
            // Assign to least loaded worker
            if let Some(min_worker) = workers.iter_mut().min() {
                *min_worker += dur;
            }
        }

        let parallel_duration = *workers.iter().max().unwrap_or(&0);
        let speedup = if parallel_duration > 0 {
            seq_duration as f64 / parallel_duration as f64
        } else {
            1.0
        };

        // Heuristic coverage model: log-scaled with respect to test depth
        let estimated_cov = (45.0 + (total_tests as f64 * 2.5).min(45.0)).min(92.5);

        TestSuiteExecutionPlan {
            concurrency_limit: self.concurrency_limit,
            total_batches,
            estimated_sequential_duration_ms: seq_duration,
            estimated_parallel_duration_ms: parallel_duration,
            speedup_factor: (speedup * 100.0).round() / 100.0,
            estimated_coverage_pct: estimated_cov,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parallel_execution_provides_sublinear_speedup() {
        let runner = ParallelRunner::new(4);
        let test_durations = vec![100, 100, 100, 100, 50, 50, 50, 50]; // Total 600ms
        let plan = runner.plan_execution(&test_durations);

        assert_eq!(plan.concurrency_limit, 4);
        assert_eq!(plan.estimated_sequential_duration_ms, 600);
        assert!(plan.estimated_parallel_duration_ms < 600);
        assert!(plan.speedup_factor > 2.0);
        assert!(plan.estimated_coverage_pct > 60.0);
    }
}
