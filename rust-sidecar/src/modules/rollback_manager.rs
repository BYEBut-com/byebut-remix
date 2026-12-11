//! Rollback Manager - Gestión Automática de Rollbacks
//!
//! Este módulo implementa un sistema de rollback automático cuando los fixes
//! fallan. Trabaja en conjunto con CodeMutator y GitSandboxManager.
//!
//! # Características
//!
//! - Rollback automático cuando fixes fallan
//! - Snapshot de estado antes de cada fix
//! - Múltiples estrategias de rollback (git, backup file, AST reversal)
//! - Historial de rollbacks con timestamps
//! - Límite de rollbacks antes de abortar
//! - Notificación de rollback al usuario

use crate::autonomous::code_mutator::{MutationResult, MutationStatus};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tracing::{error, info, warn};

/// Estrategia de rollback
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RollbackStrategy {
    /// Usar backup file del CodeMutator
    BackupFile,
    /// Usar git checkout
    GitCheckout,
    /// Usar git reset --hard
    GitResetHard,
    /// Restaurar desde snapshot del sistema de archivos
    FileSystemSnapshot,
    /// No hacer rollback (manual)
    None,
}

/// Registro de rollback
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackRecord {
    /// ID único del rollback
    pub rollback_id: String,
    /// ID de la mutación asociada
    pub mutation_id: String,
    /// Archivo afectado
    pub file_path: String,
    /// Estrategia usada
    pub strategy: RollbackStrategy,
    /// Si el rollback fue exitoso
    pub success: bool,
    /// Mensaje de error si falló
    pub error_message: Option<String>,
    /// Timestamp del rollback
    pub timestamp: String,
    /// Duración en milisegundos
    pub duration_ms: u64,
}

/// Configuración del RollbackManager
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackManagerConfig {
    /// Estrategia preferida de rollback
    pub preferred_strategy: RollbackStrategy,
    /// Máximo número de rollbacks permitidos antes de abortar
    pub max_rollbacks: usize,
    /// Habilitar snapshots del sistema de archivos
    pub enable_fs_snapshots: bool,
    /// Directorio para snapshots
    pub snapshot_dir: String,
    /// Auto-rollback cuando CodeMutator falla
    pub auto_rollback_on_failure: bool,
}

impl Default for RollbackManagerConfig {
    fn default() -> Self {
        Self {
            preferred_strategy: RollbackStrategy::GitCheckout,
            max_rollbacks: 10,
            enable_fs_snapshots: false,
            snapshot_dir: ".rollback_snapshots".to_string(),
            auto_rollback_on_failure: true,
        }
    }
}

/// Gestor de rollbacks automáticos
pub struct RollbackManager {
    workspace_root: PathBuf,
    config: RollbackManagerConfig,
    /// Historial de rollbacks
    rollback_history: Arc<RwLock<Vec<RollbackRecord>>>,
    /// Contador de rollbacks
    rollback_count: Arc<RwLock<usize>>,
    /// Snapshot del estado actual (antes de mutations)
    current_snapshot: Arc<RwLock<HashMap<String, String>>>,
}

impl RollbackManager {
    /// Crear nuevo RollbackManager
    pub fn new(workspace_root: PathBuf, config: RollbackManagerConfig) -> Self {
        let snapshot_dir = workspace_root.join(&config.snapshot_dir);

        if config.enable_fs_snapshots {
            let _ = fs::create_dir_all(&snapshot_dir);
        }

        Self {
            workspace_root,
            config,
            rollback_history: Arc::new(RwLock::new(Vec::new())),
            rollback_count: Arc::new(RwLock::new(0)),
            current_snapshot: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Crear con configuración por defecto
    pub fn default(workspace_root: PathBuf) -> Self {
        Self::new(workspace_root, RollbackManagerConfig::default())
    }

    /// Crear snapshot del estado actual de un archivo
    pub fn create_snapshot(&self, file_path: &str) -> Result<(), String> {
        let full_path = self.workspace_root.join(file_path);

        if !full_path.exists() {
            return Err(format!("Archivo no existe: {}", file_path));
        }

        let content =
            fs::read_to_string(&full_path).map_err(|e| format!("Error leyendo archivo: {}", e))?;

        let mut snapshot = self
            .current_snapshot
            .write()
            .unwrap_or_else(|e| e.into_inner());
        snapshot.insert(file_path.to_string(), content.clone());

        if self.config.enable_fs_snapshots {
            let snapshot_path = self
                .workspace_root
                .join(&self.config.snapshot_dir)
                .join(format!(
                    "{}_{}",
                    Utc::now().timestamp(),
                    file_path.replace("/", "_")
                ));

            fs::write(&snapshot_path, &content)
                .map_err(|e| format!("Error escribiendo snapshot: {}", e))?;
        }

        info!("Snapshot creado para: {}", file_path);
        Ok(())
    }

    /// Ejecutar rollback de una mutación fallida
    pub fn rollback_mutation(
        &self,
        mutation_result: &MutationResult,
    ) -> Result<RollbackRecord, String> {
        let start = std::time::Instant::now();
        let rollback_id = uuid::Uuid::new_v4().to_string();

        // Verificar límite de rollbacks
        {
            let count = self
                .rollback_count
                .read()
                .unwrap_or_else(|e| e.into_inner());
            if *count >= self.config.max_rollbacks {
                return Err(format!(
                    "Límite de rollbacks alcanzado: {}/{}",
                    count, self.config.max_rollbacks
                ));
            }
        }

        info!(
            "Iniciando rollback para mutación {} en {}",
            mutation_result.mutation_id, mutation_result.file_path
        );

        // Intentar rollback con la estrategia preferida
        let strategy = self.config.preferred_strategy;
        let success = match strategy {
            RollbackStrategy::BackupFile => self.rollback_via_backup(mutation_result),
            RollbackStrategy::GitCheckout => self.rollback_via_git_checkout(mutation_result),
            RollbackStrategy::GitResetHard => self.rollback_via_git_reset(mutation_result),
            RollbackStrategy::FileSystemSnapshot => self.rollback_via_snapshot(mutation_result),
            RollbackStrategy::None => {
                warn!("Rollback deshabilitado (estrategia None)");
                return Err("Rollback deshabilitado".to_string());
            }
        };

        let duration_ms = start.elapsed().as_millis() as u64;

        let record = RollbackRecord {
            rollback_id: rollback_id.clone(),
            mutation_id: mutation_result.mutation_id.clone(),
            file_path: mutation_result.file_path.clone(),
            strategy,
            success: success.is_ok(),
            error_message: success.as_ref().err().map(|e| e.to_string()),
            timestamp: Utc::now().to_rfc3339(),
            duration_ms,
        };

        // Registrar en historial
        {
            let mut history = self
                .rollback_history
                .write()
                .unwrap_or_else(|e| e.into_inner());
            history.push(record.clone());

            // Mantener solo últimos 100 registros
            if history.len() > 100 {
                history.remove(0);
            }
        }

        // Actualizar contador si fue exitoso
        if success.is_ok() {
            let mut count = self
                .rollback_count
                .write()
                .unwrap_or_else(|e| e.into_inner());
            *count += 1;
        }

        if success.is_ok() {
            info!("Rollback exitoso: {}", rollback_id);
        } else {
            error!("Rollback falló: {}", rollback_id);
        }

        Ok(record)
    }

    /// Rollback usando backup file del CodeMutator
    fn rollback_via_backup(&self, mutation_result: &MutationResult) -> Result<(), String> {
        if let Some(ref backup_path) = mutation_result.backup_path {
            if PathBuf::from(backup_path).exists() {
                let backup_content = fs::read_to_string(backup_path)
                    .map_err(|e| format!("Error leyendo backup: {}", e))?;

                let file_path = self.workspace_root.join(&mutation_result.file_path);
                fs::write(&file_path, backup_content)
                    .map_err(|e| format!("Error restaurando archivo: {}", e))?;

                // Limpiar backup
                let _ = fs::remove_file(backup_path);

                return Ok(());
            }
        }

        Err("No hay backup disponible".to_string())
    }

    /// Rollback usando git checkout
    fn rollback_via_git_checkout(&self, mutation_result: &MutationResult) -> Result<(), String> {
        let file_path = &mutation_result.file_path;

        let output = crate::hidden_command::hidden_command("git")
            .args(["checkout", "--", file_path])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error ejecutando git checkout: {}", e))?;

        if output.status.success() {
            Ok(())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            Err(format!("git checkout falló: {}", stderr))
        }
    }

    /// Rollback usando git reset --hard
    fn rollback_via_git_reset(&self, mutation_result: &MutationResult) -> Result<(), String> {
        let file_path = &mutation_result.file_path;

        let output = crate::hidden_command::hidden_command("git")
            .args(["reset", "--hard", "HEAD", "--", file_path])
            .current_dir(&self.workspace_root)
            .output()
            .map_err(|e| format!("Error ejecutando git reset: {}", e))?;

        if output.status.success() {
            Ok(())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            Err(format!("git reset falló: {}", stderr))
        }
    }

    /// Rollback usando snapshot del sistema de archivos
    fn rollback_via_snapshot(&self, mutation_result: &MutationResult) -> Result<(), String> {
        let snapshot = self
            .current_snapshot
            .read()
            .unwrap_or_else(|e| e.into_inner());

        if let Some(content) = snapshot.get(&mutation_result.file_path) {
            let file_path = self.workspace_root.join(&mutation_result.file_path);
            fs::write(&file_path, content)
                .map_err(|e| format!("Error restaurando desde snapshot: {}", e))?;
            Ok(())
        } else {
            Err("No hay snapshot disponible para este archivo".to_string())
        }
    }

    /// Auto-rollback si la mutación falló
    pub fn auto_rollback_if_needed(&self, mutation_result: &MutationResult) -> bool {
        if !self.config.auto_rollback_on_failure {
            return false;
        }

        if mutation_result.status == MutationStatus::Failed {
            info!("Auto-rollback activado para mutación fallida");
            match self.rollback_mutation(mutation_result) {
                Ok(record) => record.success,
                Err(e) => {
                    error!("Auto-rollback falló: {}", e);
                    false
                }
            }
        } else {
            false
        }
    }

    /// Resetear contador de rollbacks (ej. después de éxito)
    pub fn reset_rollback_count(&self) {
        let mut count = self
            .rollback_count
            .write()
            .unwrap_or_else(|e| e.into_inner());
        *count = 0;
        info!("Contador de rollbacks reseteado");
    }

    /// Obtener historial de rollbacks
    pub fn get_history(&self) -> Vec<RollbackRecord> {
        self.rollback_history
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Obtener estadísticas
    pub fn get_stats(&self) -> serde_json::Value {
        let history = self
            .rollback_history
            .read()
            .unwrap_or_else(|e| e.into_inner());
        let count = self
            .rollback_count
            .read()
            .unwrap_or_else(|e| e.into_inner());

        let total = history.len();
        let successful = history.iter().filter(|r| r.success).count();
        let failed = total - successful;

        let avg_duration_ms = if total > 0 {
            let total_duration: u64 = history.iter().map(|r| r.duration_ms).sum();
            total_duration / total as u64
        } else {
            0
        };

        serde_json::json!({
            "total_rollbacks": total,
            "successful_rollbacks": successful,
            "failed_rollbacks": failed,
            "success_rate": if total > 0 { successful as f64 / total as f64 } else { 0.0 },
            "current_rollback_count": *count,
            "max_rollbacks": self.config.max_rollbacks,
            "avg_duration_ms": avg_duration_ms,
        })
    }

    /// Limpiar historial (opcional)
    pub fn clear_history(&self) {
        let mut history = self
            .rollback_history
            .write()
            .unwrap_or_else(|e| e.into_inner());
        history.clear();
        info!("Historial de rollbacks limpiado");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rollback_manager_initialization() {
        let temp_dir = std::env::temp_dir();
        let manager = RollbackManager::default(temp_dir);

        let stats = manager.get_stats();
        assert_eq!(stats["total_rollbacks"].as_u64().unwrap(), 0);
    }

    #[test]
    fn test_snapshot_creation() {
        let temp_dir = std::env::temp_dir();
        let test_file = temp_dir.join("test_file.txt");
        fs::write(&test_file, "test content").unwrap();

        let manager = RollbackManager::default(temp_dir);
        let result = manager.create_snapshot("test_file.txt");

        assert!(result.is_ok());
        let _ = fs::remove_file(&test_file);
    }

    #[test]
    fn test_rollback_limit() {
        let temp_dir = std::env::temp_dir();
        let config = RollbackManagerConfig {
            max_rollbacks: 2,
            ..Default::default()
        };
        let manager = RollbackManager::new(temp_dir, config);

        // Simular 2 rollbacks exitosos
        *manager
            .rollback_count
            .write()
            .unwrap_or_else(|e| e.into_inner()) = 2;

        // El tercero debería fallar
        let mutation_result = MutationResult {
            mutation_id: "test".to_string(),
            status: MutationStatus::Failed,
            file_path: "test.rs".to_string(),
            success: false,
            validation: None,
            backup_path: None,
            error_message: None,
            duration_ms: 0,
            timestamp: Utc::now().to_rfc3339(),
        };

        let result = manager.rollback_mutation(&mutation_result);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Límite de rollbacks"));
    }
}
