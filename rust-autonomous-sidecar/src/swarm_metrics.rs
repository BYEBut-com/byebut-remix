use serde::{Serialize, Deserialize};
use std::collections::HashMap;

#[derive(Serialize, Deserialize, Debug)]
pub struct StepMetric {
    pub step_name: String,
    pub duration_ms: u64,
    pub success: bool,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct SwarmMetrics {
    pub total_steps: u64,
    pub successful_steps: u64,
    pub failed_steps: u64,
    pub step_metrics: HashMap<String, StepMetric>,
}

impl Default for SwarmMetrics {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmMetrics {
    pub fn new() -> Self {
        SwarmMetrics {
            total_steps: 0,
            successful_steps: 0,
            failed_steps: 0,
            step_metrics: HashMap::new(),
        }
    }

    pub fn record_step(&mut self, step_name: String, duration_ms: u64, success: bool) {
        self.total_steps += 1;
        if success {
            self.successful_steps += 1;
        } else {
            self.failed_steps += 1;
        }
        self.step_metrics.insert(step_name.clone(), StepMetric { step_name, duration_ms, success });
    }

    pub fn summary_json(&self) -> String {
        serde_json::to_string_pretty(self).expect("metrics serialization failed")
    }
}