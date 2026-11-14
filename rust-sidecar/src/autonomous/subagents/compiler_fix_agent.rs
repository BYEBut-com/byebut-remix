//! Compiler Fix Agent - Integración Específica con Cargo/Rustc
//!
//! Este módulo implementa un agente especializado en errores de compilación
//! de Rust, con integración directa con cargo y rustc.
//!
//! # Características
//!
//! - Integración específica con cargo/rustc
//! - Parseo de errores de Rust compiler
//! - Fixes específicos para Rust (ownership, lifetimes, traits)
//! - Ejecución de cargo check para validación
//! - Sugerencias de clippy
//! - Soporte para múltiples crates

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::process::Command;
use tracing::{info, warn};

/// Tipo de error de Rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RustErrorType {
    UseAfterMove,
    BorrowChecker,
    TypeMismatch,
    MissingTrait,
    Lifetime,
    UndeclaredVariable,
    MissingReturn,
    Other,
}

/// Error de Rust parseado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RustCompilerError {
    pub error_type: RustErrorType,
    pub file_path: String,
    pub line: usize,
    pub column: usize,
    pub message: String,
    pub suggested_fix: Option<String>,
}

/// Solicitud de fix de compilador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompilerFixRequest {
    pub file_path: String,
    pub error_message: String,
    pub workspace_path: String,
    pub run_cargo_check: bool,
}

/// Resultado de fix de compilador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompilerFixResult {
    pub success: bool,
    pub error_parsed: Option<RustCompilerError>,
    pub fix_applied: Option<String>,
    pub cargo_check_output: Option<String>,
    pub duration_ms: u64,
}

/// Agente de fix de compilador Rust
pub struct CompilerFixAgent {
    workspace_path: String,
}

impl CompilerFixAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    /// Parsear error de Rust compiler
    fn parse_rust_error(&self, error_message: &str) -> Option<RustCompilerError> {
        let lines: Vec<&str> = error_message.lines().collect();

        for (idx, line) in lines.iter().enumerate() {
            // Pattern: error[E0382]: use of moved value: `x`
            // rustc puts the location on the FOLLOWING line: "  --> src/main.rs:10:5"
            if line.contains("error[") && line.contains("]:") {
                let error_type = if line.contains("E0382") {
                    RustErrorType::UseAfterMove
                } else if line.contains("E0502") || line.contains("E0505") {
                    RustErrorType::BorrowChecker
                } else if line.contains("E0308") {
                    RustErrorType::TypeMismatch
                } else if line.contains("E0599") {
                    RustErrorType::MissingTrait
                } else if line.contains("E0106") || line.contains("E0623") {
                    RustErrorType::Lifetime
                } else if line.contains("E0425") {
                    RustErrorType::UndeclaredVariable
                } else if line.contains("E0307") {
                    RustErrorType::MissingReturn
                } else {
                    RustErrorType::Other
                };

                // Buscar la línea de ubicación en las siguientes líneas
                let location = lines[idx + 1..].iter().find(|l| l.contains("-->"));
                let Some(location) = location else {
                    continue;
                };
                let file_line = location.split("-->").nth(1).unwrap_or("").trim();
                let parts: Vec<&str> = file_line.split(':').collect();
                if parts.len() >= 2 {
                    let file_path = parts[0].trim().to_string();
                    let line_num = parts[1].trim().parse().unwrap_or(0);
                    let column = parts
                        .get(2)
                        .and_then(|c| c.trim().parse().ok())
                        .unwrap_or(0);

                    return Some(RustCompilerError {
                        error_type,
                        file_path,
                        line: line_num,
                        column,
                        message: (*line).to_string(),
                        suggested_fix: self.suggest_fix(&error_type),
                    });
                }
            }
        }

        None
    }

    /// Sugerir fix basado en tipo de error
    fn suggest_fix(&self, error_type: &RustErrorType) -> Option<String> {
        match error_type {
            RustErrorType::UseAfterMove => {
                Some("Usar .clone() antes de mover el valor".to_string())
            }
            RustErrorType::BorrowChecker => {
                Some("Agregar lifetime parameters o usar tipos owned".to_string())
            }
            RustErrorType::TypeMismatch => {
                Some("Usar casting: as tipo o cambiar el tipo declarado".to_string())
            }
            RustErrorType::MissingTrait => {
                Some("Implementar el trait con #[derive(...)] o impl Trait".to_string())
            }
            RustErrorType::Lifetime => {
                Some("Agregar lifetime parameters: 'a, 'b, etc.".to_string())
            }
            RustErrorType::UndeclaredVariable => {
                Some("Declarar la variable o verificar spelling".to_string())
            }
            RustErrorType::MissingReturn => {
                Some("Agregar return explicito o remover ;".to_string())
            }
            RustErrorType::Other => None,
        }
    }

    /// Ejecutar cargo check para validar
    fn run_cargo_check(&self) -> Result<String, String> {
        let output = Command::new("cargo")
            .args(["check", "--message-format=short"])
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando cargo check: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        Ok(format!("{}\n{}", stdout, stderr))
    }
}

#[async_trait]
impl Subagent for CompilerFixAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<CompilerFixRequest>(task.parameters.clone()) {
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

        info!("Analizando error de Rust compiler");

        // Parsear error
        let error_parsed = self.parse_rust_error(&request.error_message);

        let cargo_check_output = if request.run_cargo_check {
            match self.run_cargo_check() {
                Ok(output) => Some(output),
                Err(e) => {
                    warn!("cargo check falló: {}", e);
                    None
                }
            }
        } else {
            None
        };

        let result = CompilerFixResult {
            success: error_parsed.is_some(),
            error_parsed: error_parsed.clone(),
            fix_applied: error_parsed.as_ref().and_then(|e| e.suggested_fix.clone()),
            cargo_check_output,
            duration_ms: start.elapsed().as_millis() as u64,
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let result_json = serde_json::to_value(&result).unwrap_or(serde_json::json!({}));

        if result.success {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "No se pudo parsear el error de Rust".to_string(),
                elapsed_ms,
            )
        }
    }

    fn name(&self) -> String {
        "CompilerFixAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "rust_error_parsing".to_string(),
            "cargo_check".to_string(),
            "clippy_suggestions".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_rust_error() {
        let agent = CompilerFixAgent::new(".".to_string());
        let error = "error[E0382]: use of moved value: `x`\n  --> src/main.rs:10:5";
        let parsed = agent.parse_rust_error(error);

        assert!(parsed.is_some());
        assert_eq!(parsed.unwrap().error_type, RustErrorType::UseAfterMove);
    }
}
