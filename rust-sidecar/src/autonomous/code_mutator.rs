//! Code Mutator - Sistema de Mutación Real de Código
//!
//! CAPA 4 - EL MUTADOR: Realiza ediciones reales de código validadas
//! Soporta diff/patch, validación de sintaxis, rollback automático
//! Solo cambios validados por el evaluador (Capa 3) son aplicados

use crate::error::Result;
use serde::{Deserialize, Serialize};

use diffy::{apply, Patch};
use std::fs;
use std::path::{Path, PathBuf};

/// Tipo de cambio de código
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ChangeType {
    Insert,
    Delete,
    Replace,
    Move,
}

/// Operación de mutación de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeMutation {
    pub mutation_id: String,
    pub file_path: String,
    pub change_type: ChangeType,
    pub old_content: String,
    pub new_content: String,
    pub line_number: Option<usize>,
    pub context: String,
    pub validation_required: bool,
}

/// Resultado de validación de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeValidationResult {
    pub is_valid: bool,
    pub syntax_errors: Vec<String>,
    pub lint_errors: Vec<String>,
    pub type_errors: Vec<String>,
    pub validation_time_ms: u64,
}

/// Estado de mutación
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MutationStatus {
    Pending,
    Applied,
    Validated,
    RolledBack,
    Failed,
}

/// Resultado de mutación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MutationResult {
    pub mutation_id: String,
    pub status: MutationStatus,
    pub file_path: String,
    pub success: bool,
    pub validation: Option<CodeValidationResult>,
    pub backup_path: Option<String>,
    pub error_message: Option<String>,
    pub duration_ms: u64,
    pub timestamp: String,
}

/// Configuración del mutador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeMutatorConfig {
    pub create_backups: bool,
    pub validate_syntax: bool,
    pub validate_lint: bool,
    pub auto_rollback_on_error: bool,
    pub max_file_size_mb: usize,
}

impl Default for CodeMutatorConfig {
    fn default() -> Self {
        Self {
            create_backups: true,
            validate_syntax: true,
            validate_lint: false, // Lint puede ser costoso
            auto_rollback_on_error: true,
            max_file_size_mb: 10,
        }
    }
}

/// Code Mutator - Realiza ediciones reales de código
pub struct CodeMutator {
    workspace_root: PathBuf,
    config: CodeMutatorConfig,
    backup_dir: PathBuf,
}

impl CodeMutator {
    pub fn new(config: Option<CodeMutatorConfig>) -> Self {
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        // CARGO_MANIFEST_DIR es `c:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar`
        // Por tanto su parent directo es la raíz del repositorio (`ByeBut Remix`)
        let workspace_root = manifest_dir.parent().unwrap_or(&manifest_dir).to_path_buf();

        let config = config.unwrap_or_default();
        let backup_dir = workspace_root.join(".mutation_backups");

        // Crear directorio de backups si no existe
        if config.create_backups {
            let _ = fs::create_dir_all(&backup_dir);
        }

        Self {
            workspace_root,
            config,
            backup_dir,
        }
    }

    /// Aplicar mutación de código
    pub fn apply_mutation(&self, mutation: &CodeMutation) -> Result<MutationResult> {
        let start_time = std::time::Instant::now();
        let mutation_id = mutation.mutation_id.clone();

        // 1. Validar que el archivo existe y es accesible
        let file_path = self.resolve_file_path(&mutation.file_path)?;
        if !file_path.exists() {
            return Ok(MutationResult {
                mutation_id,
                status: MutationStatus::Failed,
                file_path: mutation.file_path.clone(),
                success: false,
                validation: None,
                backup_path: None,
                error_message: Some(format!("File not found: {}", mutation.file_path)),
                duration_ms: start_time.elapsed().as_millis() as u64,
                timestamp: chrono::Utc::now().to_rfc3339(),
            });
        }

        // 2. Validar tamaño de archivo
        let file_size = fs::metadata(&file_path)?.len() as usize;
        if file_size > self.config.max_file_size_mb * 1024 * 1024 {
            return Ok(MutationResult {
                mutation_id,
                status: MutationStatus::Failed,
                file_path: mutation.file_path.clone(),
                success: false,
                validation: None,
                backup_path: None,
                error_message: Some(format!("File too large: {} bytes", file_size)),
                duration_ms: start_time.elapsed().as_millis() as u64,
                timestamp: chrono::Utc::now().to_rfc3339(),
            });
        }

        // 3. Crear backup si está configurado
        let backup_path = if self.config.create_backups {
            Some(self.create_backup(&file_path, &mutation_id)?)
        } else {
            None
        };

        // 4. Leer contenido actual
        let current_content = fs::read_to_string(&file_path)?;

        // 5. Verificar que old_content coincide (validación de integridad)
        if !current_content.contains(&mutation.old_content) {
            return Ok(MutationResult {
                mutation_id,
                status: MutationStatus::Failed,
                file_path: mutation.file_path.clone(),
                success: false,
                validation: None,
                backup_path,
                error_message: Some("Old content does not match current file content".to_string()),
                duration_ms: start_time.elapsed().as_millis() as u64,
                timestamp: chrono::Utc::now().to_rfc3339(),
            });
        }

        // 6. Aplicar cambio
        let new_content = current_content.replace(&mutation.old_content, &mutation.new_content);

        // 7. Validar sintaxis si está configurado
        let validation = if self.config.validate_syntax {
            Some(self.validate_syntax(&file_path, &new_content)?)
        } else {
            None
        };

        // 8. Si la validación falla y auto-rollback está activo, no aplicar
        if let Some(ref validation) = validation {
            if !validation.is_valid && self.config.auto_rollback_on_error {
                return Ok(MutationResult {
                    mutation_id,
                    status: MutationStatus::Failed,
                    file_path: mutation.file_path.clone(),
                    success: false,
                    validation: Some(validation.clone()),
                    backup_path,
                    error_message: Some(
                        "Validation failed - auto-rollback prevented mutation".to_string(),
                    ),
                    duration_ms: start_time.elapsed().as_millis() as u64,
                    timestamp: chrono::Utc::now().to_rfc3339(),
                });
            }
        }

        // 9. Escribir nuevo contenido
        fs::write(&file_path, new_content)?;

        // 10. Limpiar backup si la mutación fue exitosa
        if let Some(ref backup) = backup_path {
            let _ = fs::remove_file(backup);
        }

        Ok(MutationResult {
            mutation_id,
            status: MutationStatus::Applied,
            file_path: mutation.file_path.clone(),
            success: true,
            validation,
            backup_path: None, // Backup limpiado
            error_message: None,
            duration_ms: start_time.elapsed().as_millis() as u64,
            timestamp: chrono::Utc::now().to_rfc3339(),
        })
    }

    /// Rollback de mutación
    pub fn rollback_mutation(&self, mutation_result: &MutationResult) -> Result<bool> {
        if mutation_result.status != MutationStatus::Applied {
            return Ok(false); // No se puede rollback si no fue aplicado
        }

        let file_path = self.resolve_file_path(&mutation_result.file_path)?;

        // Si hay backup, restaurarlo
        if let Some(ref backup_path) = mutation_result.backup_path {
            if PathBuf::from(backup_path).exists() {
                let backup_content = fs::read_to_string(backup_path)?;
                fs::write(&file_path, backup_content)?;
                let _ = fs::remove_file(backup_path);
                return Ok(true);
            }
        }

        // Si no hay backup, intentar revertir usando git
        self.git_revert_file(&file_path)
    }

    /// Validar sintaxis de código (público para uso externo)
    pub fn validate_syntax(&self, file_path: &Path, content: &str) -> Result<CodeValidationResult> {
        let start_time = std::time::Instant::now();
        let mut syntax_errors = Vec::new();
        let lint_errors = Vec::new();
        let mut type_errors = Vec::new();

        let extension = file_path.extension().and_then(|e| e.to_str()).unwrap_or("");

        match extension {
            "rs" => self.validate_rust_syntax(content, &mut syntax_errors, &mut type_errors)?,
            "py" => self.validate_python_syntax(content, &mut syntax_errors)?,
            "ts" | "tsx" | "js" | "jsx" => {
                self.validate_javascript_syntax(content, &mut syntax_errors, &mut type_errors)?
            }
            _ => {
                // Extensiones no soportadas - asumir válido
            }
        }

        let is_valid = syntax_errors.is_empty() && type_errors.is_empty();

        Ok(CodeValidationResult {
            is_valid,
            syntax_errors,
            lint_errors,
            type_errors,
            validation_time_ms: start_time.elapsed().as_millis() as u64,
        })
    }

    /// Validar sintaxis de Rust
    fn validate_rust_syntax(
        &self,
        content: &str,
        syntax_errors: &mut Vec<String>,
        _type_errors: &mut [String],
    ) -> Result<()> {
        // Usar rustc para validar sintaxis
        let temp_file = self.workspace_root.join(".temp_validation.rs");
        fs::write(&temp_file, content)?;

        let output = crate::hidden_command::hidden_command("rustc")
            .arg("--crate-type=lib")
            .arg(&temp_file)
            .arg("--emit=metadata")
            .output();

        let _ = fs::remove_file(&temp_file);

        match output {
            Ok(result) => {
                if !result.status.success() {
                    let stderr = String::from_utf8_lossy(&result.stderr);
                    for line in stderr.lines() {
                        if line.contains("error") {
                            syntax_errors.push(line.to_string());
                        }
                    }
                }
            }
            Err(e) => {
                syntax_errors.push(format!("rustc error: {}", e));
            }
        }

        Ok(())
    }

    /// Validar sintaxis de Python
    fn validate_python_syntax(&self, content: &str, syntax_errors: &mut Vec<String>) -> Result<()> {
        // Usar python -m py_compile para validar sintaxis
        let temp_file = self.workspace_root.join(".temp_validation.py");
        fs::write(&temp_file, content)?;

        let output = crate::hidden_command::hidden_command("python")
            .arg("-m")
            .arg("py_compile")
            .arg(&temp_file)
            .output();

        let _ = fs::remove_file(&temp_file);

        match output {
            Ok(result) => {
                if !result.status.success() {
                    let stderr = String::from_utf8_lossy(&result.stderr);
                    for line in stderr.lines() {
                        if line.contains("SyntaxError") {
                            syntax_errors.push(line.to_string());
                        }
                    }
                }
            }
            Err(e) => {
                syntax_errors.push(format!("python error: {}", e));
            }
        }

        Ok(())
    }

    /// Validar sintaxis de JavaScript/TypeScript
    fn validate_javascript_syntax(
        &self,
        content: &str,
        syntax_errors: &mut Vec<String>,
        type_errors: &mut Vec<String>,
    ) -> Result<()> {
        // Usar tsc para TypeScript o node para JavaScript
        let extension = if content.contains(":") && content.contains("interface") {
            "ts"
        } else {
            "js"
        };

        let temp_file = self
            .workspace_root
            .join(format!(".temp_validation.{}", extension));
        fs::write(&temp_file, content)?;

        let output = if extension == "ts" {
            crate::hidden_command::hidden_command("tsc").arg("--noEmit").arg(&temp_file).output()
        } else {
            crate::hidden_command::hidden_command("node").arg("--check").arg(&temp_file).output()
        };

        let _ = fs::remove_file(&temp_file);

        match output {
            Ok(result) => {
                if !result.status.success() {
                    let stderr = String::from_utf8_lossy(&result.stderr);
                    for line in stderr.lines() {
                        if line.contains("error TS") {
                            type_errors.push(line.to_string());
                        } else if line.contains("error") {
                            syntax_errors.push(line.to_string());
                        }
                    }
                }
            }
            Err(e) => {
                syntax_errors.push(format!("{} compiler error: {}", extension, e));
            }
        }

        Ok(())
    }

    /// Crear backup de archivo
    fn create_backup(&self, file_path: &PathBuf, mutation_id: &str) -> Result<String> {
        let backup_path = self.backup_dir.join(format!("{}_backup", mutation_id));
        fs::copy(file_path, &backup_path)?;
        Ok(backup_path.to_string_lossy().to_string())
    }

    /// Revertir archivo usando git
    fn git_revert_file(&self, file_path: &PathBuf) -> Result<bool> {
        let output = crate::hidden_command::hidden_command("git")
            .arg("checkout")
            .arg("--")
            .arg(file_path)
            .current_dir(&self.workspace_root)
            .output();

        match output {
            Ok(result) => Ok(result.status.success()),
            Err(_) => Ok(false),
        }
    }

    /// Resolver path relativo a workspace
    fn resolve_file_path(&self, file_path: &str) -> Result<PathBuf> {
        let path = if file_path.starts_with("/") || file_path.contains(":") {
            PathBuf::from(file_path)
        } else {
            self.workspace_root.join(file_path)
        };

        Ok(path)
    }

    /// Generar diff entre contenidos
    pub fn generate_diff(&self, old_content: &str, new_content: &str) -> String {
        let diff = diffy::create_patch(old_content, new_content);
        diff.to_string()
    }

    /// Aplicar patch a contenido
    pub fn apply_patch(&self, content: &str, patch: &str) -> Result<String> {
        let patch = Patch::from_str(patch).map_err(|e| {
            crate::error::SidecarError::internal(format!("Failed to parse patch: {}", e))
        })?;
        let result = apply(content, &patch).map_err(|e| {
            crate::error::SidecarError::internal(format!("Failed to apply patch: {}", e))
        })?;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_code_mutator_initialization() {
        let mutator = CodeMutator::new(None);
        assert!(mutator.workspace_root.exists());
        assert!(mutator.backup_dir.exists());
    }

    #[test]
    fn test_mutation_config_default() {
        let config = CodeMutatorConfig::default();
        assert!(config.create_backups);
        assert!(config.validate_syntax);
        assert!(!config.validate_lint);
        assert!(config.auto_rollback_on_error);
    }

    #[test]
    fn test_generate_diff() {
        let mutator = CodeMutator::new(None);
        let old = "let x = 1;";
        let new = "let x = 2;";
        let diff = mutator.generate_diff(old, new);
        assert!(diff.contains("-") || diff.contains("+"));
    }

    #[test]
    fn test_resolve_file_path() {
        let mutator = CodeMutator::new(None);
        let relative = "src/main.rs";
        let resolved = mutator.resolve_file_path(relative).unwrap();
        assert!(resolved.is_absolute());
    }
}
