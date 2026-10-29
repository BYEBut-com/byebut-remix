//! SPARK - Smart Performance & Auto-Recovery Kit
//!
//! SPARK is an autonomous performance intelligence and auto-recovery system.
//! Features:
//! 1. Real-time Heap & Memory Leak Detector
//! 2. Predictive Allocation & OOM Prevention Engine
//! 3. Pattern-Based Performance Optimizer
//! 4. Circuit Breaker & Auto-Recovery State Watchdog

pub mod auto_recovery;
pub mod leak_detector;
pub mod pattern_optimizer;
pub mod predictive_allocation;

pub use auto_recovery::{CircuitBreaker, CircuitBreakerStatus, CircuitState};
pub use leak_detector::{LeakAssessment, LeakDetector, MemorySample};
pub use pattern_optimizer::{OptimizationFinding, PatternOptimizer};
pub use predictive_allocation::{
    OomPrediction, OomRiskLevel, PredictiveAllocationEngine, PreventiveAction,
};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SparkReport {
    pub engine_version: String,
    pub timestamp: DateTime<Utc>,
    pub leak_assessment: LeakAssessment,
    pub oom_prediction: OomPrediction,
    pub pattern_findings: Vec<OptimizationFinding>,
    pub circuit_status: CircuitBreakerStatus,
}

pub struct SparkEngine {
    leak_detector: LeakDetector,
    allocation_engine: PredictiveAllocationEngine,
    pattern_optimizer: PatternOptimizer,
    circuit_breaker: CircuitBreaker,
}

impl SparkEngine {
    pub fn new(service_name: &str) -> Self {
        Self {
            leak_detector: LeakDetector::default(),
            allocation_engine: PredictiveAllocationEngine::default(),
            pattern_optimizer: PatternOptimizer::default(),
            circuit_breaker: CircuitBreaker::new(service_name, 5, 30),
        }
    }

    pub fn record_memory(&mut self, resident_bytes: u64, virtual_bytes: u64) -> MemorySample {
        self.leak_detector
            .record_sample(resident_bytes, virtual_bytes)
    }

    pub fn evaluate_system(
        &self,
        current_used_bytes: u64,
        total_limit_bytes: u64,
    ) -> (LeakAssessment, OomPrediction) {
        let leak = self.leak_detector.assess_leak(total_limit_bytes);
        let growth_bytes_sec = (leak.growth_rate_mb_per_min * 1024.0 * 1024.0) / 60.0;
        let oom = self.allocation_engine.evaluate(
            current_used_bytes,
            total_limit_bytes,
            growth_bytes_sec,
        );
        (leak, oom)
    }

    pub fn optimize_code(&self, file_path: &str, content: &str) -> Vec<OptimizationFinding> {
        self.pattern_optimizer.analyze_source(file_path, content)
    }

    pub fn circuit_breaker_mut(&mut self) -> &mut CircuitBreaker {
        &mut self.circuit_breaker
    }

    pub fn circuit_status(&self) -> CircuitBreakerStatus {
        self.circuit_breaker.status()
    }
}
