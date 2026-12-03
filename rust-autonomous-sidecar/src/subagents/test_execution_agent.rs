//! Test Execution Agent - Integración con OMNI-TEST
//!
//! Este módulo implementa el agente de ejecución y análisis de tests,
//! conectando con OMNI-TEST de rust-shared-modules:
//! - Análisis de impacto de cambios
//! - Generación inteligente de tests
//! - Detección de flaky tests
//! - Planificación de ejecución concurrente

use super::testing::{detect_test_command, parse_test_summary, run_test_command};
use super::{Subagent, SubagentResult, Task};
use crate::modules::omni_test_integration::OmniTestIntegration;
use async_trait::async_trait;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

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

        // Ejecución REAL de tests cuando se provee `target_path`:
        // detecta ecosistema (cargo/npm/pytest/go) y corre el test runner
        // con timeout. Sin target_path solo devuelve el análisis OMNI-TEST
        // (heurístico de impacto/planificación, no ejecución).
        let real_run = match task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
        {
            Some(target) => {
                // Multi-root: paths absolutos deben vivir dentro de un
                // root registrado (WorkspaceRegistry) — antes cualquier
                // path absoluto del disco era ejecutable. Relativos se
                // resuelven contra el root primario.
                let registry = crate::subagents::workspace_registry::WorkspaceRegistry::shared();
                let test_filter = task
                    .parameters
                    .get("test_filter")
                    .and_then(|v| v.as_str());
                let timeout_secs = task
                    .parameters
                    .get("timeout_secs")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(300)
                    .clamp(10, 900);
                let dir = {
                    let p = PathBuf::from(target);
                    let p = if p.is_absolute() {
                        p
                    } else {
                        registry.primary().join(&p)
                    };
                    p.canonicalize().unwrap_or(p)
                };
                if !registry.roots_containing(&dir).unwrap_or(false) {
                    serde_json::json!({
                        "simulated": false,
                        "error": format!(
                            "target_path '{}' queda fuera de los workspaces registrados",
                            target
                        ),
                    })
                } else {
                    match detect_test_command(&dir, test_filter) {
                        Some((prog, args)) => {
                            let command_display = format!("{} {}", prog, args.join(" "));
                            match run_test_command(&dir, &prog, &args, Duration::from_secs(timeout_secs)) {
                                Ok(run) => serde_json::json!({
                                    "simulated": false,
                                    "ecosystem_command": command_display,
                                    "working_dir": dir.display().to_string(),
                                    "exit_code": run.exit_code,
                                    "timed_out": run.timed_out,
                                    "passed": run.exit_code == Some(0) && !run.timed_out,
                                    "duration_ms": run.duration_ms,
                                    "summary": parse_test_summary(&run.combined_tail),
                                    "output_tail": run.combined_tail,
                                }),
                                Err(e) => serde_json::json!({
                                    "simulated": false,
                                    "error": e,
                                }),
                            }
                        }
                        None => serde_json::json!({
                            "simulated": false,
                            "error": format!("No se detectó ecosistema de tests en {}", dir.display()),
                        }),
                    }
                }
            }
            None => serde_json::Value::Null,
        };

        let result = serde_json::json!({
            "testing_framework": "omni_test_integrated",
            "analysis": analysis,
            "real_test_run": real_run,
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
