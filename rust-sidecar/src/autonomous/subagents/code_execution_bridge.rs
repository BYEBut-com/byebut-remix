//! Fase 1: Bridge entre SubagentOrchestrator y CodeMutator con Git Commit Automático en Sandbox
//!
//! Conecta el sistema de subagentes con la ejecución real de mutaciones de código,
//! asegurando que cada cambio exitoso quede registrado en un commit git local.

use crate::autonomous::code_mutator::{
    ChangeType, CodeMutation, CodeMutator, CodeMutatorConfig, MutationResult, MutationStatus,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};

use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{error, info, warn};
use uuid::Uuid;

/// Resultado de ejecución de un subagente con mutación de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentCodeExecutionResult {
    pub execution_id: String,
    pub agent_id: String,
    pub task_description: String,
    pub mutations_applied: Vec<MutationResult>,
    pub mutations_failed: Vec<MutationResult>,
    pub git_commit_hash: Option<String>,
    pub sandbox_branch: String,
    pub success: bool,
    pub total_duration_ms: u64,
    pub timestamp: String,
}

/// Configuración del sandbox git
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SandboxConfig {
    /// Prefijo del branch sandbox (default: "sandbox/subagent")
    pub branch_prefix: String,
    /// Auto-commit después de mutaciones exitosas
    pub auto_commit: bool,
    /// Mensaje de commit template
    pub commit_message_template: String,
    /// Rama base desde la que crear el sandbox
    pub base_branch: String,
    /// Push automático al remoto (false por default = solo local)
    pub auto_push: bool,
}

impl Default for SandboxConfig {
    fn default() -> Self {
        Self {
            branch_prefix: "sandbox/subagent".to_string(),
            auto_commit: true,
            commit_message_template: "[SUBAGENT] {agent_id}: {description} [{timestamp}]"
                .to_string(),
            base_branch: "main".to_string(),
            auto_push: false, // Solo local por seguridad
        }
    }
}

/// Git Sandbox Manager - crea y gestiona branches de sandbox locales para cada ejecución
pub struct GitSandboxManager {
    workspace_root: std::path::PathBuf,
    config: SandboxConfig,
    /// Branch activo actual
    current_sandbox_branch: Arc<RwLock<Option<String>>>,
}

impl GitSandboxManager {
    pub fn new(workspace_root: std::path::PathBuf, config: SandboxConfig) -> Self {
        Self {
            workspace_root,
            config,
            current_sandbox_branch: Arc::new(RwLock::new(None)),
        }
    }

    /// Crear branch sandbox para una ejecución
    pub async fn create_sandbox_branch(&self, agent_id: &str) -> Result<String, String> {
        let branch_name = format!(
            "{}/{}-{}",
            self.config.branch_prefix,
            agent_id.replace('/', "-"),
            &Uuid::new_v4().to_string()[..8]
        );

        // Guardar el branch actual antes de crear el sandbox
        let current_branch = self.get_current_branch()?;
        info!(
            "Creando sandbox branch: {} desde {}",
            branch_name, current_branch
        );

        // Crear y cambiar al branch sandbox
        let output = crate::hidden_command::hidden_command("git")
            .args(["checkout", "-b", &branch_name])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error al crear branch sandbox: {}", e))?;

        if output.status.success() {
            *self.current_sandbox_branch.write().await = Some(branch_name.clone());
            info!("Sandbox branch creado: {}", branch_name);
            Ok(branch_name)
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            Err(format!("git checkout -b falló: {}", stderr))
        }
    }

    /// Hacer commit de los cambios en el sandbox
    pub async fn commit_changes(
        &self,
        agent_id: &str,
        description: &str,
        files_changed: &[String],
    ) -> Result<String, String> {
        if files_changed.is_empty() {
            return Err("No hay archivos para commitear".to_string());
        }

        // 1. git add de los archivos modificados
        let mut add_cmd = crate::hidden_command::hidden_command("git");
        add_cmd.arg("add").current_dir(&self.workspace_root);
        for file in files_changed {
            add_cmd.arg(file);
        }

        let add_output = add_cmd
            .output()
            .map_err(|e| format!("Error en git add: {}", e))?;

        if !add_output.status.success() {
            let stderr = String::from_utf8_lossy(&add_output.stderr);
            return Err(format!("git add falló: {}", stderr));
        }

        // 2. Construir mensaje de commit
        let timestamp = Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
        let commit_msg = self
            .config
            .commit_message_template
            .replace("{agent_id}", agent_id)
            .replace("{description}", description)
            .replace("{timestamp}", &timestamp);

        // 3. git commit
        let commit_output = crate::hidden_command::hidden_command("git")
            .args(["commit", "-m", &commit_msg])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error en git commit: {}", e))?;

        if commit_output.status.success() {
            // 4. Obtener el hash del commit
            let hash = self.get_last_commit_hash()?;
            info!("Commit exitoso en sandbox: {} (hash: {})", commit_msg, hash);
            Ok(hash)
        } else {
            let stderr = String::from_utf8_lossy(&commit_output.stderr);
            Err(format!("git commit falló: {}", stderr))
        }
    }

    /// Obtener el branch actual
    fn get_current_branch(&self) -> Result<String, String> {
        let output = crate::hidden_command::hidden_command("git")
            .args(["rev-parse", "--abbrev-ref", "HEAD"])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error obteniendo branch actual: {}", e))?;

        if output.status.success() {
            Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
        } else {
            Err("No se pudo obtener el branch actual".to_string())
        }
    }

    /// Obtener hash del último commit
    fn get_last_commit_hash(&self) -> Result<String, String> {
        let output = crate::hidden_command::hidden_command("git")
            .args(["rev-parse", "--short", "HEAD"])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error obteniendo hash de commit: {}", e))?;

        if output.status.success() {
            Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
        } else {
            Err("No se pudo obtener el hash del commit".to_string())
        }
    }

    /// Verificar si git está disponible en el workspace
    pub fn git_available(&self) -> bool {
        crate::hidden_command::hidden_command("git")
            .args(["status", "--porcelain"])
            .current_dir(&self.workspace_root)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }

    /// Obtener el branch sandbox actual
    pub async fn current_sandbox_branch(&self) -> Option<String> {
        self.current_sandbox_branch.read().await.clone()
    }
}

/// Solicitud de ejecución de código para un subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeExecutionRequest {
    pub agent_id: String,
    pub task_id: String,
    pub task_description: String,
    pub mutations: Vec<CodeMutation>,
    /// Si true, crea un branch sandbox antes de aplicar las mutaciones
    pub use_sandbox: bool,
}

/// Bridge principal que conecta subagentes con CodeMutator + GitSandbox
pub struct CodeExecutionBridge {
    mutator: Arc<CodeMutator>,
    sandbox_manager: Arc<GitSandboxManager>,
    /// Historial de ejecuciones (últimas 100)
    execution_history: Arc<RwLock<Vec<SubagentCodeExecutionResult>>>,
}

impl CodeExecutionBridge {
    pub fn new(workspace_root: std::path::PathBuf) -> Self {
        let mutator_config = CodeMutatorConfig {
            create_backups: true,
            validate_syntax: true,
            validate_lint: false,
            auto_rollback_on_error: true,
            max_file_size_mb: 10,
        };

        let sandbox_config = SandboxConfig::default();

        Self {
            mutator: Arc::new(CodeMutator::new(Some(mutator_config))),
            sandbox_manager: Arc::new(GitSandboxManager::new(workspace_root, sandbox_config)),
            execution_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Ejecutar mutaciones de un subagente con sandboxing opcional y auto-commit
    pub async fn execute(&self, request: CodeExecutionRequest) -> SubagentCodeExecutionResult {
        let start_time = std::time::Instant::now();
        let execution_id = Uuid::new_v4().to_string();

        info!(
            "CodeExecutionBridge: ejecutando {} mutaciones para agente '{}' (task: {})",
            request.mutations.len(),
            request.agent_id,
            request.task_id
        );

        // 1. Crear sandbox branch si se solicita y git está disponible
        let sandbox_branch = if request.use_sandbox && self.sandbox_manager.git_available() {
            match self
                .sandbox_manager
                .create_sandbox_branch(&request.agent_id)
                .await
            {
                Ok(branch) => branch,
                Err(e) => {
                    warn!(
                        "No se pudo crear sandbox branch: {}. Continuando sin sandbox.",
                        e
                    );
                    "main (sin sandbox)".to_string()
                }
            }
        } else {
            "working-tree (sin sandbox)".to_string()
        };

        // 2. Aplicar mutaciones secuencialmente con validación
        let mut mutations_applied = Vec::new();
        let mut mutations_failed = Vec::new();
        let mut files_modified = Vec::new();

        for mutation in &request.mutations {
            match self.mutator.apply_mutation(mutation) {
                Ok(result) => {
                    if result.success {
                        info!(
                            "Mutación {} aplicada exitosamente en {}",
                            result.mutation_id, result.file_path
                        );
                        files_modified.push(result.file_path.clone());
                        mutations_applied.push(result);
                    } else {
                        warn!(
                            "Mutación {} falló: {:?}",
                            mutation.mutation_id, result.error_message
                        );
                        mutations_failed.push(result);
                    }
                }
                Err(e) => {
                    error!("Error aplicando mutación {}: {}", mutation.mutation_id, e);
                    mutations_failed.push(MutationResult {
                        mutation_id: mutation.mutation_id.clone(),
                        status: MutationStatus::Failed,
                        file_path: mutation.file_path.clone(),
                        success: false,
                        validation: None,
                        backup_path: None,
                        error_message: Some(e.to_string()),
                        duration_ms: 0,
                        timestamp: Utc::now().to_rfc3339(),
                    });
                }
            }
        }

        // 3. Auto-commit si hay cambios exitosos y sandbox activo
        let git_commit_hash = if !files_modified.is_empty()
            && request.use_sandbox
            && self.sandbox_manager.git_available()
        {
            match self
                .sandbox_manager
                .commit_changes(
                    &request.agent_id,
                    &request.task_description,
                    &files_modified,
                )
                .await
            {
                Ok(hash) => {
                    info!(
                        "Auto-commit exitoso: {} archivos → commit {}",
                        files_modified.len(),
                        hash
                    );
                    Some(hash)
                }
                Err(e) => {
                    warn!("Auto-commit falló: {}", e);
                    None
                }
            }
        } else {
            None
        };

        let success = mutations_failed.is_empty() && !mutations_applied.is_empty();
        let total_duration_ms = start_time.elapsed().as_millis() as u64;

        let result = SubagentCodeExecutionResult {
            execution_id: execution_id.clone(),
            agent_id: request.agent_id.clone(),
            task_description: request.task_description.clone(),
            mutations_applied,
            mutations_failed,
            git_commit_hash,
            sandbox_branch,
            success,
            total_duration_ms,
            timestamp: Utc::now().to_rfc3339(),
        };

        // 4. Guardar en historial (mantener últimas 100)
        {
            let mut history = self.execution_history.write().await;
            history.push(result.clone());
            if history.len() > 100 {
                history.remove(0);
            }
        }

        result
    }

    /// Construir una mutación simple de reemplazo de código
    pub fn build_mutation(
        file_path: &str,
        old_content: &str,
        new_content: &str,
        context: &str,
    ) -> CodeMutation {
        CodeMutation {
            mutation_id: Uuid::new_v4().to_string(),
            file_path: file_path.to_string(),
            change_type: ChangeType::Replace,
            old_content: old_content.to_string(),
            new_content: new_content.to_string(),
            line_number: None,
            context: context.to_string(),
            validation_required: true,
        }
    }

    /// Construir una mutación de inserción (nuevo código al final del archivo)
    pub fn build_insert_mutation(
        file_path: &str,
        anchor_content: &str,
        new_code: &str,
        context: &str,
    ) -> CodeMutation {
        CodeMutation {
            mutation_id: Uuid::new_v4().to_string(),
            file_path: file_path.to_string(),
            change_type: ChangeType::Insert,
            old_content: anchor_content.to_string(),
            new_content: format!("{}\n{}", anchor_content, new_code),
            line_number: None,
            context: context.to_string(),
            validation_required: true,
        }
    }

    /// Obtener historial de ejecuciones
    pub async fn get_history(&self) -> Vec<SubagentCodeExecutionResult> {
        self.execution_history.read().await.clone()
    }

    /// Obtener estadísticas del bridge
    pub async fn get_stats(&self) -> serde_json::Value {
        let history = self.execution_history.read().await;
        let total = history.len();
        let successful = history.iter().filter(|r| r.success).count();
        let with_commits = history
            .iter()
            .filter(|r| r.git_commit_hash.is_some())
            .count();
        let total_mutations: usize = history
            .iter()
            .map(|r| r.mutations_applied.len() + r.mutations_failed.len())
            .sum();

        serde_json::json!({
            "total_executions": total,
            "successful_executions": successful,
            "success_rate": if total > 0 { successful as f64 / total as f64 } else { 0.0 },
            "executions_with_git_commit": with_commits,
            "total_mutations_attempted": total_mutations,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_mutation() {
        let m = CodeExecutionBridge::build_mutation(
            "src/lib.rs",
            "old code",
            "new code",
            "test context",
        );
        assert!(!m.mutation_id.is_empty());
        assert_eq!(m.file_path, "src/lib.rs");
        assert_eq!(m.change_type, ChangeType::Replace);
        assert!(m.validation_required);
    }

    #[test]
    fn test_sandbox_config_default() {
        let cfg = SandboxConfig::default();
        assert!(!cfg.auto_push); // Seguridad: sin push automático
        assert!(cfg.auto_commit);
        assert_eq!(cfg.base_branch, "main");
    }
}
