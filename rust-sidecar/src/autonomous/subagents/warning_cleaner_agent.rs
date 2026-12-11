//! Warning Cleaner Agent - Eliminación Automática de Warnings
//!
//! Este módulo implementa un agente que elimina warnings automáticamente
//! usando rustfmt, clippy --fix, y otras herramientas.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanRequest {
    pub file_path: String,
    pub workspace_path: String,
    pub run_rustfmt: bool,
    pub run_clippy_fix: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanResult {
    pub success: bool,
    pub rustfmt_output: Option<String>,
    pub clippy_output: Option<String>,
    pub warnings_fixed: usize,
    pub duration_ms: u64,
}

pub struct WarningCleanerAgent {
    workspace_path: String,
}

impl WarningCleanerAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    fn run_rustfmt(&self, file_path: &str) -> Result<String, String> {
        let output = crate::hidden_command::hidden_command("rustfmt")
            .arg(file_path)
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando rustfmt: {}", e))?;

        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    }

    fn run_clippy_fix(&self) -> Result<String, String> {
        let output = crate::hidden_command::hidden_command("cargo")
            .args(["clippy", "--fix", "--allow-dirty", "--allow-staged"])
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando clippy --fix: {}", e))?;

        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    }
}

#[async_trait]
impl Subagent for WarningCleanerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<WarningCleanRequest>(task.parameters.clone()) {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Parámetros inválidos: {}", e),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        info!("Limpiando warnings en: {}", request.file_path);

        let mut rustfmt_output = None;
        let mut clippy_output = None;
        let mut warnings_fixed = 0;

        if request.run_rustfmt {
            match self.run_rustfmt(&request.file_path) {
                Ok(output) => {
                    rustfmt_output = Some(output);
                    warnings_fixed += 1;
                }
                Err(e) => tracing::warn!("rustfmt falló: {}", e),
            }
        }

        if request.run_clippy_fix {
            match self.run_clippy_fix() {
                Ok(output) => {
                    clippy_output = Some(output);
                    warnings_fixed += 1;
                }
                Err(e) => tracing::warn!("clippy --fix falló: {}", e),
            }
        }

        let result = WarningCleanResult {
            success: true,
            rustfmt_output,
            clippy_output,
            warnings_fixed,
            duration_ms: start.elapsed().as_millis() as u64,
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let result_json = serde_json::to_value(result).unwrap_or(serde_json::json!({}));

        SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
    }

    fn name(&self) -> String {
        "WarningCleanerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["rustfmt".to_string(), "clippy_fix".to_string()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}
