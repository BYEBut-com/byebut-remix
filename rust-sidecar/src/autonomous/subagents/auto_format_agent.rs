//! Auto Format Agent - Formateo Automático de Código
//!
//! Este módulo implementa un agente que formatea código automáticamente
//! usando rustfmt, prettier, black, gofmt, etc.

use super::{Subagent, SubagentResult, Task};
use crate::modules::error_pattern_database::Language;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::process::Command;
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoFormatRequest {
    pub file_path: String,
    pub language: Language,
    pub workspace_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoFormatResult {
    pub success: bool,
    pub formatter_used: String,
    pub output: String,
    pub duration_ms: u64,
}

pub struct AutoFormatAgent {
    workspace_path: String,
}

impl AutoFormatAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    fn format_file(&self, request: &AutoFormatRequest) -> Result<AutoFormatResult, String> {
        let start = std::time::Instant::now();

        let (formatter, cmd, args): (&str, &str, Vec<String>) = match request.language {
            Language::Rust => ("rustfmt", "rustfmt", vec![request.file_path.clone()]),
            Language::Python => ("black", "black", vec![request.file_path.clone()]),
            Language::JavaScript | Language::TypeScript => (
                "prettier",
                "prettier",
                vec!["--write".to_string(), request.file_path.clone()],
            ),
            Language::Go => (
                "gofmt",
                "gofmt",
                vec!["-w".to_string(), request.file_path.clone()],
            ),
            Language::Java => (
                "google-java-format",
                "google-java-format",
                vec!["-i".to_string(), request.file_path.clone()],
            ),
            _ => return Err("Lenguaje no soportado para formateo".to_string()),
        };

        let output = Command::new(cmd)
            .args(args)
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando {}: {}", formatter, e))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        Ok(AutoFormatResult {
            success: output.status.success(),
            formatter_used: formatter.to_string(),
            output: format!("{}\n{}", stdout, stderr),
            duration_ms: start.elapsed().as_millis() as u64,
        })
    }
}

#[async_trait]
impl Subagent for AutoFormatAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<AutoFormatRequest>(task.parameters.clone()) {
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

        info!("Formateando archivo: {}", request.file_path);

        let result = match self.format_file(&request) {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let result_json = serde_json::to_value(&result).unwrap_or(serde_json::json!({}));

        if result.success {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "Formateo falló".to_string(),
                elapsed_ms,
            )
        }
    }

    fn name(&self) -> String {
        "AutoFormatAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "rustfmt".to_string(),
            "black".to_string(),
            "prettier".to_string(),
            "gofmt".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}
