//! SPARK Integration Module
//!
//! Este módulo proporciona una capa de integración con SPARK engine
//! desde rust-shared-modules para optimizaciones, detección de leaks y prevención OOM.

use rust_shared_modules::spark::{
    CircuitBreakerStatus, LeakAssessment, OomPrediction, OptimizationFinding, SparkEngine,
};
use std::sync::Mutex;

pub struct SparkIntegration {
    engine: Mutex<SparkEngine>,
}

impl SparkIntegration {
    pub fn new() -> Self {
        Self {
            engine: Mutex::new(SparkEngine::new("rust-autonomous-sidecar")),
        }
    }

    pub fn evaluate_system(
        &self,
        current_used_bytes: u64,
        total_limit_bytes: u64,
    ) -> (LeakAssessment, OomPrediction) {
        let engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("SparkIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.evaluate_system(current_used_bytes, total_limit_bytes)
    }

    pub fn optimize_code(&self, file_path: &str, content: &str) -> Vec<OptimizationFinding> {
        let engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("SparkIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.optimize_code(file_path, content)
    }

    pub fn circuit_status(&self) -> CircuitBreakerStatus {
        let engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("SparkIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.circuit_status()
    }
}

impl Default for SparkIntegration {
    fn default() -> Self {
        Self::new()
    }
}