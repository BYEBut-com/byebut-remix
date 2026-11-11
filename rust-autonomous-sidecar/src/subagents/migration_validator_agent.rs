//! Migration Validator Agent - Validación de Migraciones
//!
//! Este módulo implementa un agente que valida migraciones de base de datos
//! antes de aplicarlas, detectando errores de sintaxis y problemas de diseño.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationValidationRequest {
    pub migration_file: String,
    pub db_type: DatabaseType,
    pub dry_run: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DatabaseType {
    Postgres,
    Sqlite,
    MySQL,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MigrationValidationResult {
    pub valid: bool,
    pub syntax_errors: Vec<String>,
    pub warnings: Vec<String>,
    pub estimated_duration_ms: u64,
    pub can_rollback: bool,
}

pub struct MigrationValidatorAgent {
    workspace_path: String,
}

impl MigrationValidatorAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    fn validate_migration(&self, request: &MigrationValidationRequest) -> Result<MigrationValidationResult, String> {
        let migration_path = Path::new(&self.workspace_path).join(&request.migration_file);

        if !migration_path.exists() {
            return Err(format!("Archivo de migración no existe: {}", request.migration_file));
        }

        let content = std::fs::read_to_string(&migration_path)
            .map_err(|e| format!("Error leyendo migración: {}", e))?;

        let mut syntax_errors = Vec::new();
        let mut warnings = Vec::new();

        // Validaciones básicas de SQL
        if content.contains("DROP TABLE") && !content.contains("IF EXISTS") {
            warnings.push("DROP TABLE sin IF EXISTS puede fallar si la tabla no existe".to_string());
        }

        if content.contains("ALTER TABLE") && !content.contains("ADD COLUMN") && !content.contains("DROP COLUMN") {
            warnings.push("ALTER TABLE sin especificar acción (ADD/DROP COLUMN)".to_string());
        }

        if content.contains("CREATE TABLE") && !content.contains("PRIMARY KEY") {
            warnings.push("CREATE TABLE sin PRIMARY KEY".to_string());
        }

        // Validaciones específicas por tipo de DB
        match request.db_type {
            DatabaseType::Postgres => {
                if content.contains("AUTO_INCREMENT") {
                    syntax_errors.push("AUTO_INCREMENT no es válido en PostgreSQL, usa SERIAL o BIGSERIAL".to_string());
                }
            }
            DatabaseType::MySQL => {
                if content.contains("SERIAL") {
                    syntax_errors.push("SERIAL no es válido en MySQL, usa AUTO_INCREMENT".to_string());
                }
            }
            DatabaseType::Sqlite => {
                // SQLite es más permisivo, fewer checks
            }
        }

        let valid = syntax_errors.is_empty();

        // Estimación heurística: ~15ms por statement + overhead de parsing.
        // NO es una medición — el campo se mantiene por compatibilidad de API.
        let statement_count = content.matches(';').count() as u64;
        let estimated_duration_ms = 500 + statement_count.saturating_mul(15);

        // Rollback real: detectable solo si la migración declara compensación
        // (sección "down"/"rollback"/"revert" o BEGIN...ROLLBACK explícito).
        let lower = content.to_lowercase();
        let can_rollback = lower.contains("-- down")
            || lower.contains("-- rollback")
            || lower.contains("revert")
            || lower.contains("begin;") && lower.contains("rollback;");
        if !can_rollback {
            warnings.push(
                "Sin sección down/rollback detectable — la migración puede no ser reversible".to_string(),
            );
        }

        Ok(MigrationValidationResult {
            valid,
            syntax_errors,
            warnings,
            estimated_duration_ms,
            can_rollback,
        })
    }
}

#[async_trait]
impl Subagent for MigrationValidatorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<MigrationValidationRequest>(serde_json::json!(task.parameters.clone())) {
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

        info!("Validando migración: {}", request.migration_file);

        let result = match self.validate_migration(&request) {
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

        if result.valid {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "Migración no válida".to_string(),
                elapsed_ms,
            )
        }
    }

    fn name(&self) -> String {
        "MigrationValidatorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "postgres_migration".to_string(),
            "sqlite_migration".to_string(),
            "mysql_migration".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5 // Alta prioridad para validación de migraciones
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}
