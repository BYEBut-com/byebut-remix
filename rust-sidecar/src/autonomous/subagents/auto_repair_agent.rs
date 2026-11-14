//! Auto Repair Agent - Agente de Reparación Automática
//!
//! Este módulo implementa un agente que detecta errores de compilación
//! y los repara automáticamente usando ErrorPatternDatabase.
//!
//! # Características
//!
//! - Detección automática de errores de compilación
//! - Búsqueda de patrones en ErrorPatternDatabase
//! - Aplicación de fixes sugeridos
//! - Validación de fixes (re-compilación)
//! - Integración con RollbackManager
//! - Learning de fixes exitosos

use super::{Subagent, SubagentResult, Task};
use crate::autonomous::code_mutator::{ChangeType, CodeMutation, CodeMutator, MutationResult};
use crate::modules::error_pattern_database::{ErrorPatternDatabase, Language, PatternMatch};
use crate::modules::rollback_manager::RollbackManager;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tracing::{debug, error, info, warn};

/// Solicitud de reparación automática
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoRepairRequest {
    /// Ruta del archivo a reparar
    pub file_path: String,
    /// Mensaje de error del compilador
    pub error_message: String,
    /// Lenguaje del archivo
    pub language: Language,
    /// Línea del error (si está disponible)
    pub error_line: Option<usize>,
    /// Aplicar fix automáticamente o solo sugerir
    pub auto_apply: bool,
}

/// Resultado de reparación automática
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoRepairResult {
    /// Si la reparación fue exitosa
    pub success: bool,
    /// Patrones de error encontrados
    pub patterns_found: Vec<PatternMatch>,
    /// Fix aplicado (si aplica)
    pub fix_applied: Option<String>,
    /// Resultado de la mutación
    pub mutation_result: Option<MutationResult>,
    /// Mensaje de error si falló
    pub error_message: Option<String>,
    /// Duración en milisegundos
    pub duration_ms: u64,
}

/// Agente de reparación automática
pub struct AutoRepairAgent {
    error_db: Arc<ErrorPatternDatabase>,
    mutator: Arc<CodeMutator>,
    rollback_manager: Arc<RollbackManager>,
    workspace_root: PathBuf,
}

impl AutoRepairAgent {
    pub fn new(
        workspace_root: PathBuf,
        error_db: Arc<ErrorPatternDatabase>,
        mutator: Arc<CodeMutator>,
        rollback_manager: Arc<RollbackManager>,
    ) -> Self {
        Self {
            error_db,
            mutator,
            rollback_manager,
            workspace_root,
        }
    }

    /// Analizar error y buscar patrones
    fn analyze_error(&self, request: &AutoRepairRequest) -> Vec<PatternMatch> {
        let patterns = self
            .error_db
            .find_patterns(&request.error_message, request.language);

        info!(
            "Análisis de error: {} patrones encontrados para '{}'",
            patterns.len(),
            request.error_message
        );

        patterns
    }

    /// Generar fix sugerido desde un patrón
    fn generate_fix(&self, pattern: &PatternMatch, request: &AutoRepairRequest) -> Option<String> {
        let fix_template = &pattern.pattern.fix_suggestion;

        // Reemplazar placeholders en el template
        let mut fix = fix_template.clone();

        // Reemplazar {0}, {1}, etc. con los grupos capturados
        for (key, value) in &pattern.match_groups {
            let placeholder = format!("{{{}}}", key);
            fix = fix.replace(&placeholder, value);
        }

        // Reemplazar placeholders comunes
        fix = fix.replace("{file}", &request.file_path);
        if let Some(line) = request.error_line {
            fix = fix.replace("{line}", &line.to_string());
        }
        fix = fix.replace("{error}", &request.error_message);

        Some(fix)
    }

    /// Aplicar fix al archivo
    async fn apply_fix(
        &self,
        request: &AutoRepairRequest,
        fix: &str,
    ) -> Result<MutationResult, String> {
        let file_path = &request.file_path;
        let full_path = self.workspace_root.join(file_path);

        if !full_path.exists() {
            return Err(format!("Archivo no existe: {}", file_path));
        }

        // Leer contenido actual
        let current_content = std::fs::read_to_string(&full_path)
            .map_err(|e| format!("Error leyendo archivo: {}", e))?;

        // Crear snapshot antes de modificar
        self.rollback_manager
            .create_snapshot(file_path)
            .map_err(|e| format!("Error creando snapshot: {}", e))?;

        // Determinar tipo de cambio basado en el fix
        // Por simplicidad, usamos Replace para la mayoría de casos
        let mutation = CodeMutation {
            mutation_id: uuid::Uuid::new_v4().to_string(),
            file_path: file_path.clone(),
            change_type: ChangeType::Replace,
            old_content: current_content.clone(),
            new_content: format!("{}\n{}", current_content, fix), // Append por defecto
            line_number: request.error_line,
            context: format!("Auto-repair for: {}", request.error_message),
            validation_required: true,
        };

        // Aplicar mutación
        let result = self
            .mutator
            .apply_mutation(&mutation)
            .map_err(|e| format!("Error aplicando mutación: {}", e))?;

        // Si falló, hacer rollback automático
        if !result.success {
            warn!("Mutación falló, intentando rollback");
            self.rollback_manager.auto_rollback_if_needed(&result);
        }

        Ok(result)
    }

    /// Validar fix recompilando
    async fn validate_fix(&self, file_path: &str) -> Result<bool, String> {
        // Por ahora, validamos usando CodeMutator
        let full_path = self.workspace_root.join(file_path);
        let content = std::fs::read_to_string(&full_path)
            .map_err(|e| format!("Error leyendo archivo para validación: {}", e))?;

        let validation = self
            .mutator
            .validate_syntax(&full_path, &content)
            .map_err(|e| format!("Error validando sintaxis: {}", e))?;

        if validation.is_valid {
            info!("Fix validado exitosamente");
            Ok(true)
        } else {
            warn!(
                "Fix no validó: {} errores de sintaxis",
                validation.syntax_errors.len()
            );
            Ok(false)
        }
    }

    /// Ejecutar reparación completa
    async fn execute_repair(&self, request: AutoRepairRequest) -> AutoRepairResult {
        let start = std::time::Instant::now();

        // 1. Analizar error
        let patterns = self.analyze_error(&request);

        if patterns.is_empty() {
            return AutoRepairResult {
                success: false,
                patterns_found: patterns,
                fix_applied: None,
                mutation_result: None,
                error_message: Some("No se encontraron patrones de error conocidos".to_string()),
                duration_ms: start.elapsed().as_millis() as u64,
            };
        }

        // 2. Usar el patrón con mayor confianza
        let best_pattern = &patterns[0];
        debug!(
            "Mejor patrón: {} (confianza: {})",
            best_pattern.pattern.pattern_id, best_pattern.confidence
        );

        // 3. Generar fix
        let fix = match self.generate_fix(best_pattern, &request) {
            Some(f) => f,
            None => {
                return AutoRepairResult {
                    success: false,
                    patterns_found: patterns,
                    fix_applied: None,
                    mutation_result: None,
                    error_message: Some("No se pudo generar fix desde el patrón".to_string()),
                    duration_ms: start.elapsed().as_millis() as u64,
                }
            }
        };

        info!("Fix generado: {}", fix);

        // 4. Si no es auto_apply, solo sugerir
        if !request.auto_apply {
            return AutoRepairResult {
                success: true,
                patterns_found: patterns,
                fix_applied: Some(fix),
                mutation_result: None,
                error_message: None,
                duration_ms: start.elapsed().as_millis() as u64,
            };
        }

        // 5. Aplicar fix
        let mutation_result = match self.apply_fix(&request, &fix).await {
            Ok(r) => r,
            Err(e) => {
                error!("Error aplicando fix: {}", e);
                return AutoRepairResult {
                    success: false,
                    patterns_found: patterns,
                    fix_applied: Some(fix),
                    mutation_result: None,
                    error_message: Some(format!("Error aplicando fix: {}", e)),
                    duration_ms: start.elapsed().as_millis() as u64,
                };
            }
        };

        // 6. Validar fix
        let validation_result = match self.validate_fix(&request.file_path).await {
            Ok(valid) => valid,
            Err(e) => {
                warn!("Error validando fix: {}", e);
                false
            }
        };

        // 7. Si no validó, hacer rollback
        if !validation_result {
            warn!("Fix no validó, haciendo rollback");
            self.rollback_manager
                .auto_rollback_if_needed(&mutation_result);

            // Registrar fallo en la base de datos
            self.error_db
                .record_fix_failure(&best_pattern.pattern.pattern_id);

            return AutoRepairResult {
                success: false,
                patterns_found: patterns,
                fix_applied: Some(fix),
                mutation_result: Some(mutation_result),
                error_message: Some("Fix aplicado pero no validó (rollback ejecutado)".to_string()),
                duration_ms: start.elapsed().as_millis() as u64,
            };
        }

        // 8. Fix exitoso - registrar en la base de datos
        self.error_db
            .record_fix_success(&best_pattern.pattern.pattern_id);

        info!("Reparación exitosa completada");

        AutoRepairResult {
            success: true,
            patterns_found: patterns,
            fix_applied: Some(fix),
            mutation_result: Some(mutation_result),
            error_message: None,
            duration_ms: start.elapsed().as_millis() as u64,
        }
    }
}

#[async_trait]
impl Subagent for AutoRepairAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Parsear parámetros
        let request = match serde_json::from_value::<AutoRepairRequest>(task.parameters.clone()) {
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

        info!("Ejecutando auto-repair para: {}", request.file_path);

        // Ejecutar reparación
        let result = self.execute_repair(request).await;

        let elapsed_ms = start.elapsed().as_millis() as u64;

        let result_json = serde_json::to_value(&result).unwrap_or(serde_json::json!({}));

        if result.success {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                result
                    .error_message
                    .unwrap_or_else(|| "Reparación falló".to_string()),
                elapsed_ms,
            )
        }
    }

    fn name(&self) -> String {
        "AutoRepairAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "auto_repair".to_string(),
            "error_analysis".to_string(),
            "fix_generation".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        6 // Alta prioridad para reparación
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(
            self.workspace_root.clone(),
            self.error_db.clone(),
            self.mutator.clone(),
            self.rollback_manager.clone(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_auto_repair_request_serialization() {
        let request = AutoRepairRequest {
            file_path: "src/lib.rs".to_string(),
            error_message: "use of `x` after move".to_string(),
            language: Language::Rust,
            error_line: Some(42),
            auto_apply: false,
        };

        let json = serde_json::to_string(&request).unwrap();
        let deserialized: AutoRepairRequest = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.file_path, request.file_path);
    }
}
