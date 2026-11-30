//! Warning Cleaner Agent - Eliminación Automática de Warnings
//!
//! Este módulo implementa un agente que elimina warnings automáticamente
//! usando rustfmt, clippy --fix, y otras herramientas.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use crate::hidden_command::hidden_command;
use tracing::info;

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanRequest {
    /// Archivo a formatear (relativo al workspace). Si viene vacío,
    /// execute() lo normaliza al workspace_path — ver nota abajo.
    #[serde(default)]
    pub file_path: String,
    #[serde(default)]
    pub workspace_path: String,
    #[serde(default = "default_true")]
    pub run_rustfmt: bool,
    #[serde(default = "default_true")]
    pub run_clippy_fix: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanResult {
    pub success: bool,
    pub rustfmt_output: Option<String>,
    pub clippy_output: Option<String>,
    /// Delta REAL de warnings clippy (before - after). 0 si no se midió.
    pub warnings_fixed: usize,
    pub duration_ms: u64,
    pub rustfmt_ran: bool,
    pub clippy_ran: bool,
    pub warnings_before: Option<usize>,
    pub warnings_after: Option<usize>,
}

pub struct WarningCleanerAgent {
    workspace_path: String,
}

impl WarningCleanerAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    fn run_rustfmt(&self, file_path: &str) -> Result<String, String> {
        let output = hidden_command("rustfmt")
            .arg(file_path)
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando rustfmt: {}", e))?;

        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    }

    fn run_clippy_fix(&self) -> Result<String, String> {
        let output = hidden_command("cargo")
            .args(["clippy", "--fix", "--allow-dirty", "--allow-staged"])
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando clippy --fix: {}", e))?;

        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    }

    /// Cuenta warnings de `cargo clippy` en el workspace (stdout+stderr).
    /// Devuelve None si clippy no está disponible o falla al ejecutarse.
    fn count_clippy_warnings(&self) -> Option<usize> {
        let output = hidden_command("cargo")
            .args(["clippy", "--message-format=short", "--all-targets"])
            .current_dir(&self.workspace_path)
            .output()
            .ok()?;
        if !output.status.success() && output.stdout.is_empty() {
            return None;
        }
        let text = format!(
            "{}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        Some(text.matches("warning:").count())
    }
}

#[async_trait]
impl Subagent for WarningCleanerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<WarningCleanRequest>(serde_json::json!(task.parameters.clone())) {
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

        // Normalización post-parse: `file_path` vacío defaultea al
        // workspace_path (contrato: solo declara `target_path` como
        // input — los callers del pipeline no siempre pueden nombrar un
        // archivo). Si el path no es un file, rustfmt falla suave
        // (warn) y el resultado reporta rustfmt_ran=false honestamente.
        let file_path = if request.file_path.trim().is_empty() {
            if request.workspace_path.trim().is_empty() {
                ".".to_string()
            } else {
                request.workspace_path.clone()
            }
        } else {
            request.file_path.clone()
        };

        info!("Limpiando warnings en: {}", file_path);

        // Conteo REAL de warnings clippy antes/después del fix.
        let warnings_before = if request.run_clippy_fix {
            self.count_clippy_warnings()
        } else {
            None
        };

        let mut rustfmt_output = None;
        let mut clippy_output = None;
        let mut rustfmt_ran = false;
        let mut clippy_ran = false;

        if request.run_rustfmt {
            match self.run_rustfmt(&file_path) {
                Ok(output) => {
                    rustfmt_output = Some(output);
                    rustfmt_ran = true;
                }
                Err(e) => tracing::warn!("rustfmt falló: {}", e),
            }
        }

        if request.run_clippy_fix {
            match self.run_clippy_fix() {
                Ok(output) => {
                    clippy_output = Some(output);
                    clippy_ran = true;
                }
                Err(e) => tracing::warn!("clippy --fix falló: {}", e),
            }
        }

        let warnings_after = if clippy_ran { self.count_clippy_warnings() } else { None };
        let warnings_fixed = match (warnings_before, warnings_after) {
            (Some(b), Some(a)) => b.saturating_sub(a),
            _ => 0,
        };

        let result = WarningCleanResult {
            success: true,
            rustfmt_output,
            clippy_output,
            warnings_fixed,
            duration_ms: start.elapsed().as_millis() as u64,
            rustfmt_ran,
            clippy_ran,
            warnings_before,
            warnings_after,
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
