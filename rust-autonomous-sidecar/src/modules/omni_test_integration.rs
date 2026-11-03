//! OMNI-TEST Integration Module
//!
//! Este módulo proporciona integración con OMNI-TEST de rust-shared-modules
//! para análisis de impacto de tests, generación inteligente y detección flaky.

use rust_shared_modules::omni_test::{OmniTestAnalysis, OmniTestEngine};
use std::sync::Mutex;

pub struct OmniTestIntegration {
    engine: Mutex<OmniTestEngine>,
}

impl OmniTestIntegration {
    pub fn new() -> Self {
        Self {
            engine: Mutex::new(OmniTestEngine::new(100, 4)),
        }
    }

    pub fn evaluate_change(
        &self,
        modified_files: &[String],
        inspect_file_content: Option<(&str, &str)>,
    ) -> OmniTestAnalysis {
        let engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("OmniTestIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.evaluate_change(modified_files, inspect_file_content)
    }

    pub fn record_test_run(&self, test_name: &str, passed: bool, duration_ms: u64, epoch_sec: u64) {
        let mut engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("OmniTestIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.flaky_detector_mut().record_run(test_name, passed, duration_ms, epoch_sec);
    }
}

impl Default for OmniTestIntegration {
    fn default() -> Self {
        Self::new()
    }
}
