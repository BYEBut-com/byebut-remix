//! Test Execution Agent - Integración con OMNI-TEST
//!
//! Este módulo implementa el agente de ejecución y análisis de tests,
//! conectando con OMNI-TEST de rust-shared-modules:
//! - Análisis de impacto de cambios
//! - Generación inteligente de tests
//! - Detección de flaky tests
//! - Planificación de ejecución concurrente

use super::{Subagent, SubagentResult, Task};
use crate::modules::omni_test_integration::OmniTestIntegration;
use async_trait::async_trait;
use std::sync::Arc;

pub struct TestExecutionAgent {
    omni_test: Arc<OmniTestIntegration>,
}

impl std::fmt::Debug for TestExecutionAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("TestExecutionAgent").finish()
    }
}

impl Clone for TestExecutionAgent {
    fn clone(&self) -> Self {
        Self {
            omni_test: Arc::clone(&self.omni_test),
        }
    }
}

impl TestExecutionAgent {
    pub fn new() -> Self {
        Self {
            omni_test: Arc::new(OmniTestIntegration::new()),
        }
    }
}

impl Default for TestExecutionAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for TestExecutionAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let modified_files: Vec<String> = task
            .parameters
            .get("modified_files")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_else(|| vec!["rust-autonomous-sidecar/src/lib.rs".to_string()]);

        let sample_file = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str());

        let sample_content = task
            .parameters
            .get("content")
            .and_then(|v| v.as_str());

        let inspect_pair = match (sample_file, sample_content) {
            (Some(f), Some(c)) => Some((f, c)),
            _ => None,
        };

        let analysis = self.omni_test.evaluate_change(&modified_files, inspect_pair);

        let result = serde_json::json!({
            "testing_framework": "omni_test_integrated",
            "analysis": analysis,
            "modified_files": modified_files,
            "success": true,
            "executed_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "TestExecutionAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "test".to_string(),
            "verify".to_string(),
            "validation".to_string(),
            "omni_test".to_string(),
            "flaky_detection".to_string(),
            "test_generation".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}
