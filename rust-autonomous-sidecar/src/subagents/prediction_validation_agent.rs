//! Prediction Validation Agent - Agente de Validación de Predictores
//!
//! Este agente implementa la capa de validación de predictores siguiendo la política
//! de NO ESPECULACIÓN - solo datos reales, física, matemática validada.
//!
//! Referencias:
//! - docs/PREDICTOR_SYSTEM_VALIDATION_POLICY_2026-11-06.md
//! - docs/PREDICTOR_VALIDATION_IMPLEMENTATION_PLAN_2026-11-06.md
//! - rust-sidecar/src/modules/prediction_validation_layer.rs

use crate::subagents::{Subagent, Task, SubagentResult};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub predictor_name: String,
    pub validation_status: String,
    pub changes_made: Vec<String>,
    pub compilation_result: Option<String>,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionValidationTask {
    pub predictor_files: Vec<String>,
    pub policy_path: String,
    pub plan_path: String,
    pub validation_layer_path: String,
}

pub struct PredictionValidationAgent;

impl PredictionValidationAgent {
    pub fn new() -> Self {
        Self
    }

    /// Lee un archivo del sistema de archivos
    fn read_file(&self, path: &str) -> Result<String, anyhow::Error> {
        fs::read_to_string(path)
            .map_err(|e| anyhow::anyhow!("Failed to read file {}: {}", path, e))
    }

    /// Escribe contenido a un archivo
    #[allow(dead_code)]
    fn write_file(&self, path: &str, content: &str) -> Result<(), anyhow::Error> {
        fs::write(path, content)
            .map_err(|e| anyhow::anyhow!("Failed to write file {}: {}", path, e))
    }

    /// Integra la capa de validación en un predictor específico
    fn integrate_validation_layer(
        &self,
        predictor_path: &str,
        predictor_name: &str,
    ) -> Result<Vec<String>, anyhow::Error> {
        let mut changes = vec![];

        // Leer el predictor
        let predictor_content = self.read_file(predictor_path)?;

        // Verificar si ya tiene la importación de validation layer
        // (el módulo real es crate::prediction_modules::validation —
        // "prediction_validation_layer" nunca matcheaba: falso positivo)
        if !predictor_content.contains("prediction_modules::validation") {
            changes.push(format!(
                "{}: Import validation_layer",
                predictor_name
            ));
        }

        // Verificar si tiene campos de validación
        if !predictor_content.contains("validation_result") {
            changes.push(format!(
                "{}: Add validation_result field",
                predictor_name
            ));
        }

        if !predictor_content.contains("data_sources") {
            changes.push(format!(
                "{}: Add data_sources field",
                predictor_name
            ));
        }

        if !predictor_content.contains("methodology") {
            changes.push(format!(
                "{}: Add methodology field",
                predictor_name
            ));
        }

        if !predictor_content.contains("confidence_interval") {
            changes.push(format!(
                "{}: Add confidence_interval field",
                predictor_name
            ));
        }

        // error_margin puede aparecer como tipo ErrorMargin (PascalCase)
        // o como campo error_margin (snake_case) — aceptar ambos.
        if !predictor_content.contains("error_margin")
            && !predictor_content.contains("ErrorMargin")
        {
            changes.push(format!(
                "{}: Add error_margin field",
                predictor_name
            ));
        }

        // Verificar si usa PredictionValidator
        if !predictor_content.contains("PredictionValidator") {
            changes.push(format!(
                "{}: Add PredictionValidator usage",
                predictor_name
            ));
        }

        Ok(changes)
    }

    /// Compila rust-prediction-sidecar para verificar que los predictores compilen.
    /// Workspace root derivado de CARGO_MANIFEST_DIR (sin paths hardcodeados).
    fn compile_rust_sidecar(&self) -> Result<String, anyhow::Error> {
        let workspace_root = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));

        // Intentar compilar rust-prediction-sidecar (miembro activo del workspace Cargo)
        let result = crate::hidden_command::hidden_command("cargo")
            .args(["check", "-p", "rust-prediction-sidecar"])
            .current_dir(workspace_root)
            .output();

        match result {
            Ok(output) => {
                let stdout = String::from_utf8_lossy(&output.stdout).to_string();
                let stderr = String::from_utf8_lossy(&output.stderr).to_string();

                if output.status.success() {
                    Ok("Compilation successful".to_string())
                } else {
                    Err(anyhow::anyhow!(
                        "Compilation failed:\nSTDOUT:\n{}\nSTDERR:\n{}",
                        stdout, stderr
                    ))
                }
            }
            Err(e) => Err(anyhow::anyhow!(
                "Failed to run cargo check: {}",
                e
            )),
        }
    }

    /// Ejecuta la validación completa de predictores
    pub fn validate_predictors(&self, task: PredictionValidationTask) -> Vec<ValidationResult> {
        let mut results = vec![];

        // Leer política y plan
        let _policy = match self.read_file(&task.policy_path) {
            Ok(content) => {
                tracing::info!("✅ Policy document loaded: {} bytes", content.len());
                content
            }
            Err(e) => {
                tracing::error!("❌ Failed to load policy: {}", e);
                results.push(ValidationResult {
                    predictor_name: "Policy Load".to_string(),
                    validation_status: "FAILED".to_string(),
                    changes_made: vec![],
                    compilation_result: None,
                    errors: vec![e.to_string()],
                });
                return results;
            }
        };

        let _plan = match self.read_file(&task.plan_path) {
            Ok(content) => {
                tracing::info!("✅ Implementation plan loaded: {} bytes", content.len());
                content
            }
            Err(e) => {
                tracing::error!("❌ Failed to load plan: {}", e);
                results.push(ValidationResult {
                    predictor_name: "Plan Load".to_string(),
                    validation_status: "FAILED".to_string(),
                    changes_made: vec![],
                    compilation_result: None,
                    errors: vec![e.to_string()],
                });
                return results;
            }
        };

        let _validation_layer = match self.read_file(&task.validation_layer_path) {
            Ok(content) => {
                tracing::info!("✅ Validation layer loaded: {} bytes", content.len());
                content
            }
            Err(e) => {
                tracing::error!("❌ Failed to load validation layer: {}", e);
                results.push(ValidationResult {
                    predictor_name: "Validation Layer Load".to_string(),
                    validation_status: "FAILED".to_string(),
                    changes_made: vec![],
                    compilation_result: None,
                    errors: vec![e.to_string()],
                });
                return results;
            }
        };

        // Procesar cada predictor
        for predictor_file in &task.predictor_files {
            let predictor_name = Path::new(predictor_file)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("unknown");

            tracing::info!("🔍 Validating predictor: {}", predictor_name);

            match self.integrate_validation_layer(predictor_file, predictor_name) {
                Ok(changes) => {
                    results.push(ValidationResult {
                        predictor_name: predictor_name.to_string(),
                        validation_status: if changes.is_empty() {
                            "ALREADY_VALIDATED".to_string()
                        } else {
                            "CHANGES_NEEDED".to_string()
                        },
                        changes_made: changes,
                        compilation_result: None,
                        errors: vec![],
                    });
                }
                Err(e) => {
                    results.push(ValidationResult {
                        predictor_name: predictor_name.to_string(),
                        validation_status: "FAILED".to_string(),
                        changes_made: vec![],
                        compilation_result: None,
                        errors: vec![e.to_string()],
                    });
                }
            }
        }

        // Intentar compilar rust-sidecar
        tracing::info!("🔨 Compiling rust-sidecar...");
        match self.compile_rust_sidecar() {
            Ok(result) => {
                tracing::info!("✅ Compilation result: {}", result);
                for res in &mut results {
                    res.compilation_result = Some(result.clone());
                }
            }
            Err(e) => {
                tracing::warn!("⚠️ Compilation failed (expected due to workspace issue): {}", e);
                for res in &mut results {
                    res.compilation_result = Some(format!("FAILED (workspace issue): {}", e));
                }
            }
        }

        results
    }
}

#[async_trait]
impl Subagent for PredictionValidationAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let task_type = task.task_type.as_str();

        match task_type {
            "validate_predictors" => {
                // Defaults derivados del workspace real — los predictores viven
                // en rust-prediction-sidecar/src/prediction_modules/ (rust-sidecar/
                // fue eliminado; los paths absolutos hardcodeados se eliminaron
                // el 2026-11-11).
                let ws = Path::new(env!("CARGO_MANIFEST_DIR"))
                    .parent()
                    .map(|p| p.to_path_buf())
                    .unwrap_or_else(|| PathBuf::from("."));
                let modules_dir = ws.join("rust-prediction-sidecar/src/prediction_modules");
                let predictor_files = task.parameters.get("predictor_files")
                    .and_then(|v| v.as_array())
                    .and_then(|arr| serde_json::from_value::<Vec<String>>(serde_json::Value::Array(arr.clone())).ok())
                    .unwrap_or_else(|| {
                        [
                            "unified_engine.rs",
                            "timing.rs",
                            "fatigue.rs",
                            "biological_engine.rs",
                            "market_research_engine.rs",
                            "learning_engine.rs",
                        ]
                        .iter()
                        .map(|f| modules_dir.join(f).to_string_lossy().to_string())
                        .collect()
                    });

                let policy_path = task.parameters.get("policy_path")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| {
                        ws.join("docs/PREDICTOR_SYSTEM_VALIDATION_POLICY_2026-11-06.md")
                            .to_string_lossy()
                            .to_string()
                    });

                let plan_path = task.parameters.get("plan_path")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| {
                        ws.join("docs/PREDICTOR_VALIDATION_IMPLEMENTATION_PLAN_2026-11-06.md")
                            .to_string_lossy()
                            .to_string()
                    });

                let validation_layer_path = task.parameters.get("validation_layer_path")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| {
                        ws.join("rust-prediction-sidecar/src/prediction_modules/validation/mod.rs")
                            .to_string_lossy()
                            .to_string()
                    });

                let validation_task = PredictionValidationTask {
                    predictor_files,
                    policy_path,
                    plan_path,
                    validation_layer_path,
                };

                let results = self.validate_predictors(validation_task);

                // Self-training: persistir resultados de validación REALES como
                // ejemplos SFT (politica NO ESPECULACION — solo estados verificados
                // del filesystem, nunca FAILED por I/O). Dedup por query para no
                // duplicar en re-runs. Opt-out: parameters.feed_dataset = false.
                let feed_dataset = task
                    .parameters
                    .get("feed_dataset")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let mut dataset_ingested = 0usize;
                if feed_dataset {
                    let mut seen = super::self_training::existing_queries();
                    for res in &results {
                        let verified = res.errors.is_empty()
                            && matches!(
                                res.validation_status.as_str(),
                                "ALREADY_VALIDATED" | "CHANGES_NEEDED"
                            );
                        if !verified {
                            continue;
                        }
                        let query = format!(
                            "Estado de validación del predictor {}: qué cambios requiere según la política NO ESPECULACIÓN?",
                            res.predictor_name
                        );
                        if seen.contains(&query) {
                            continue;
                        }
                        let output = serde_json::json!({
                            "predictor": res.predictor_name,
                            "validation_status": res.validation_status,
                            "changes_needed": res.changes_made,
                            "compilation_ok": res
                                .compilation_result
                                .as_deref()
                                .map(|c| c.contains("successful"))
                                .unwrap_or(false),
                        });
                        let req = super::self_training::NewExampleRequest {
                            query,
                            output,
                            domain: Some("repo:predictor_validation".to_string()),
                            source_agent: Some("PredictionValidationAgent".to_string()),
                            repo: Some(crate::repo_scope::resolved_repo(task)),
                        };
                        if super::self_training::append_example(&req).is_ok() {
                            dataset_ingested += 1;
                            seen.insert(req.query.clone());
                        }
                    }
                }

                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    serde_json::json!({
                        "validation_results": results,
                        "dataset_examples_ingested": dataset_ingested,
                        "feed_dataset": feed_dataset,
                        "simulated": false,
                    }),
                    start.elapsed().as_millis() as u64,
                )
            }
            _ => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Task type '{}' not supported by PredictionValidationAgent", task_type),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "PredictionValidationAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "validate_predictors".to_string(),
            "integrate_validation_layer".to_string(),
            "compile_rust_sidecar".to_string(),
            "check_policy_compliance".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        90 // Alta prioridad - política crítica de NO ESPECULACIÓN
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PredictionValidationAgent::new())
    }
}

impl Default for PredictionValidationAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_agent_name() {
        let agent = PredictionValidationAgent::new();
        assert_eq!(agent.name(), "PredictionValidationAgent");
    }

    #[test]
    fn test_agent_capabilities() {
        let agent = PredictionValidationAgent::new();
        let capabilities = agent.capabilities();
        assert!(capabilities.contains(&"validate_predictors".to_string()));
        assert!(capabilities.contains(&"integrate_validation_layer".to_string()));
    }

    #[test]
    fn test_agent_priority() {
        let agent = PredictionValidationAgent::new();
        assert_eq!(agent.priority(), 90);
    }

    #[test]
    fn test_read_file_success() {
        let agent = PredictionValidationAgent::new();
        // Path derivado del workspace — sin absolutos hardcodeados.
        let ws = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        let policy = ws.join("docs/PREDICTOR_SYSTEM_VALIDATION_POLICY_2026-11-06.md");
        let result = agent.read_file(&policy.to_string_lossy());
        assert!(result.is_ok());
        let content = result.unwrap();
        assert!(content.contains("NO SPECULATION"));
    }

    #[test]
    fn test_read_file_failure() {
        let agent = PredictionValidationAgent::new();
        let result = agent.read_file("nonexistent_file.txt");
        assert!(result.is_err());
    }

    #[test]
    fn test_integrate_validation_layer() {
        let agent = PredictionValidationAgent::new();
        let ws = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        let predictor_path = ws
            .join("rust-prediction-sidecar/src/prediction_modules/unified_engine.rs")
            .to_string_lossy()
            .to_string();

        // Este test asume que el archivo existe — si no existe, skip
        if std::path::Path::new(&predictor_path).exists() {
            let result = agent.integrate_validation_layer(&predictor_path, "unified_prediction_engine");
            assert!(result.is_ok());

            let changes = result.unwrap();
            // El resultado debe indicar qué cambios son necesarios
            println!("Changes needed: {:?}", changes);
        } else {
            // File doesn't exist in this test environment, skip test
            eprintln!("Skipping test: predictor file not found at {}", predictor_path);
        }
    }
}
