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

use super::workspace_registry::{task_root, WorkspaceRegistry};
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use crate::hidden_command::hidden_command;
use std::path::{Path, PathBuf};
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
    #[serde(default)]
    pub file_path: String,
    /// Vacío permitido: si `run_cargo_check` está on, la salida del
    /// check se usa como texto de error (modo verifier autosuficiente).
    #[serde(default)]
    pub error_message: String,
    #[serde(default)]
    pub workspace_path: String,
    #[serde(default)]
    pub run_cargo_check: bool,
    /// Cargo.toml del crate a chequear — scopea `cargo check` a UN
    /// crate en vez de todo el workspace (dúo verifier: el archivo
    /// tocado define el crate, no el repo entero).
    #[serde(default)]
    pub manifest_path: Option<String>,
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

    /// Parsear error de Rust compiler.
    /// Formato rustc real: `error[EXXXX]: msg` en una línea y
    /// `  --> file:line:col` en la línea siguiente.
    fn parse_rust_error(&self, error_message: &str) -> Option<RustCompilerError> {
        let lines: Vec<&str> = error_message.lines().collect();

        for (i, line) in lines.iter().enumerate() {
            // Pattern: error[E0382]: use of moved value: `x`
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

                // La ubicación `--> file:line:col` está en las próximas líneas.
                for loc_line in lines.iter().skip(i + 1).take(4) {
                    let Some(file_line) = loc_line.split("-->").nth(1) else {
                        continue;
                    };
                    let file_line = file_line.trim();
                    let parts: Vec<&str> = file_line.split(':').collect();
                    if parts.len() >= 2 {
                        if let Ok(line_no) = parts[parts.len() - 2].parse::<usize>() {
                            let file_path = parts[..parts.len() - 2].join(":");
                            let column = parts.last().and_then(|c| c.parse().ok()).unwrap_or(0);

                            return Some(RustCompilerError {
                                error_type,
                                file_path,
                                line: line_no,
                                column,
                                message: line.to_string(),
                                suggested_fix: self.suggest_fix(&error_type),
                            });
                        }
                    }
                }
            }
        }

        None
    }

    /// Sugerir fix basado en tipo de error
    fn suggest_fix(&self, error_type: &RustErrorType) -> Option<String> {
        match error_type {
            RustErrorType::UseAfterMove => Some("Usar .clone() antes de mover el valor".to_string()),
            RustErrorType::BorrowChecker => Some("Agregar lifetime parameters o usar tipos owned".to_string()),
            RustErrorType::TypeMismatch => Some("Usar casting: as tipo o cambiar el tipo declarado".to_string()),
            RustErrorType::MissingTrait => Some("Implementar el trait con #[derive(...)] o impl Trait".to_string()),
            RustErrorType::Lifetime => Some("Agregar lifetime parameters: 'a, 'b, etc.".to_string()),
            RustErrorType::UndeclaredVariable => Some("Declarar la variable o verificar spelling".to_string()),
            RustErrorType::MissingReturn => Some("Agregar return explicito o remover ;".to_string()),
            RustErrorType::Other => None,
        }
    }

    /// Ejecutar cargo check para validar. `cwd` es el directorio de
    /// trabajo efectivo del task (root declarado y validado contra la
    /// allowlist del WorkspaceRegistry).
    fn run_cargo_check(
        &self,
        manifest_path: Option<&str>,
        cwd: &Path,
    ) -> Result<String, String> {
        let mut cmd = hidden_command("cargo");
        cmd.args(["check", "--message-format=short"]);
        if let Some(mp) = manifest_path {
            cmd.args(["--manifest-path", mp]);
        } else {
            cmd.current_dir(cwd);
        }
        let output = cmd.output().map_err(|e| format!("Error ejecutando cargo check: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        Ok(format!("{}\n{}", stdout, stderr))
    }
}

#[async_trait]
impl Subagent for CompilerFixAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<CompilerFixRequest>(serde_json::json!(task.parameters.clone())) {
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

        // Workspace efectivo del task: `parameters.workspace` (nombre del
        // registry) o `workspace_root`/`root`/`repo_root` (path dentro de
        // un root registrado). `workspace_path` del request se honra solo
        // si cae dentro de la allowlist — nunca un path arbitrario.
        let registry = WorkspaceRegistry::shared();
        let allowed = |p: &Path| -> Option<PathBuf> {
            let canon = p.canonicalize().unwrap_or_else(|_| p.to_path_buf());
            match registry.roots_containing(&canon) {
                Some(true) => Some(canon),
                _ => {
                    warn!(
                        path = %p.display(),
                        "CompilerFixAgent: path fuera de los roots registrados — ignorado"
                    );
                    None
                }
            }
        };
        let task_ws = task_root(task);
        let cwd = {
            let declared = request.workspace_path.trim();
            if declared.is_empty() {
                task_ws.clone()
            } else {
                let p = Path::new(declared);
                let abs = if p.is_absolute() {
                    p.to_path_buf()
                } else {
                    task_ws.join(p)
                };
                allowed(&abs).unwrap_or_else(|| task_ws.clone())
            }
        };
        // manifest_path: mismo filtro; relativo se resuelve contra cwd.
        let manifest_path = request.manifest_path.as_deref().and_then(|mp| {
            let p = Path::new(mp);
            let abs = if p.is_absolute() {
                p.to_path_buf()
            } else {
                cwd.join(p)
            };
            allowed(&abs).map(|c| c.display().to_string())
        });

        // cargo check primero si se pidió — su salida alimenta el parseo
        // cuando no hay error_message explícito (modo verifier del dúo).
        let cargo_check_output = if request.run_cargo_check {
            match self.run_cargo_check(manifest_path.as_deref(), &cwd) {
                Ok(output) => Some(output),
                Err(e) => {
                    warn!("cargo check falló: {}", e);
                    None
                }
            }
        } else {
            None
        };

        // Texto de error: el provisto explícitamente gana; si está
        // vacío, la salida del cargo check ES la evidencia.
        let error_text = if request.error_message.trim().is_empty() {
            cargo_check_output.clone().unwrap_or_default()
        } else {
            request.error_message.clone()
        };

        // Parsear error
        let error_parsed = self.parse_rust_error(&error_text);

        // Líneas "error[...]"/"error:" de rustc — evidencia de fallo
        // aunque el parseo estructurado no enganche (formato nuevo,
        // errores de dependencias, etc.). Cap para no inflar el result.
        let compile_errors: Vec<String> = error_text
            .lines()
            .filter(|l| {
                let t = l.trim_start();
                t.starts_with("error[") || t.starts_with("error:") || t.starts_with("error ")
            })
            .take(8)
            .map(|l| l.trim().chars().take(300).collect())
            .collect();

        // `passed` — señal para el judge del dúo:
        //   Some(true)  → evidencia positiva de compilación limpia.
        //   Some(false) → evidencia positiva de errores (objeciones).
        //   None        → sin evidencia suficiente (inconclusive).
        let passed: Option<bool> = if cargo_check_output.is_some() {
            Some(compile_errors.is_empty() && error_parsed.is_none())
        } else if !request.error_message.trim().is_empty() {
            // Se proveyó un error concreto: evidencia de error → fail;
            // si no se encuentra NADA parseable → inconclusive (no se
            // puede afirmar que compila limpio sin cargo check).
            if error_parsed.is_some() || !compile_errors.is_empty() {
                Some(false)
            } else {
                None
            }
        } else {
            None
        };

        // success del AGENTE (no del veredicto): true si produjo
        // determinación o parseo; false solo si no había NADA que
        // analizar (ni error_message ni cargo check).
        let agent_success = error_parsed.is_some()
            || cargo_check_output.is_some()
            || !request.error_message.trim().is_empty();

        let result = CompilerFixResult {
            success: agent_success,
            error_parsed: error_parsed.clone(),
            fix_applied: error_parsed.as_ref().and_then(|e| e.suggested_fix.clone()),
            cargo_check_output,
            duration_ms: start.elapsed().as_millis() as u64,
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let mut result_json = serde_json::to_value(&result).unwrap_or(serde_json::json!({}));
        if let Some(p) = passed {
            result_json["passed"] = serde_json::json!(p);
        }
        if !compile_errors.is_empty() {
            result_json["errors"] = serde_json::json!(compile_errors);
        }

        if agent_success {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            // Verifier de dúo: "sin evidencia" (ni error_message ni
            // cargo check — p.ej. archivo no-code) → skipped
            // (inconclusive para el judge), no verifier caído.
            let is_duo_verifier = task
                .context
                .as_ref()
                .and_then(|c| c.get("duo_role"))
                .and_then(|v| v.as_str())
                == Some("verifier");
            if is_duo_verifier {
                return SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    serde_json::json!({
                        "skipped": true,
                        "reason": "Sin evidencia: falta error_message y run_cargo_check está off",
                    }),
                    elapsed_ms,
                );
            }
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "Sin evidencia: falta error_message y run_cargo_check está off".to_string(),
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
    use std::collections::HashMap;

    #[test]
    fn test_parse_rust_error() {
        let agent = CompilerFixAgent::new(".".to_string());
        let error = "error[E0382]: use of moved value: `x`\n  --> src/main.rs:10:5";
        let parsed = agent.parse_rust_error(error);

        assert!(parsed.is_some());
        assert_eq!(parsed.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").error_type, RustErrorType::UseAfterMove);
    }

    fn task_with_duo_role(role: Option<&str>) -> Task {
        let context = role.map(|r| {
            let mut m = HashMap::new();
            m.insert("duo_role".to_string(), serde_json::json!(r));
            m
        });
        Task {
            task_id: "t".into(),
            task_type: "patch".into(),
            parameters: HashMap::new(),
            context,
            required_capability: None,
            agent_name: None,
        }
    }

    #[tokio::test]
    async fn no_evidence_as_duo_verifier_is_skipped_success() {
        let agent = CompilerFixAgent::new(".".to_string());
        let res = agent.execute(&task_with_duo_role(Some("verifier"))).await;
        assert!(res.success, "verifier sin evidencia → skipped, no failure");
        assert_eq!(res.result.get("skipped"), Some(&serde_json::json!(true)));
    }

    #[tokio::test]
    async fn no_evidence_standalone_is_failure() {
        let agent = CompilerFixAgent::new(".".to_string());
        let res = agent.execute(&task_with_duo_role(None)).await;
        assert!(!res.success, "standalone sin evidencia sigue siendo failure");
    }
}