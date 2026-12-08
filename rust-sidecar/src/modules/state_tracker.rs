//! State Tracker Module
//!
//! Rastrea el estado de todos los módulos (placeholders, TODOs, completitud).
//! Escanea código fuente para detectar desactualizaciones y priorizar closures.
//!
//! **Uso**:
//! - Detectar placeholders y TODOs en código
//! - Calcular porcentaje de completitud de módulos
//! - Generar reportes de estado priorizados

use regex::Regex;
use std::fs;
use std::path::Path;
use tracing::{error, info, warn};

/// Estado de un módulo
#[derive(Debug, Clone)]
pub struct ModuleState {
    pub name: String,
    pub total_functions: usize,
    pub implemented_functions: usize,
    pub placeholders: Vec<String>,
    pub todos: Vec<String>,
    pub fixmes: Vec<String>,
    pub completeness_percentage: f64,
    pub priority: ModulePriority,
}

/// Prioridad de módulo
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum ModulePriority {
    Critical, // Placeholders críticos (system_bridge, prediction_engine, etc.)
    High,     // Módulos importantes con algunos placeholders
    Medium,   // Módulos secundarios
    Low,      // Módulos opcionales
}

/// State Tracker
///
/// Escanea módulos y rastrea su estado de implementación
pub struct StateTracker {
    _project_root: String,
    modules_path: String,
}

impl StateTracker {
    /// Crear nuevo State Tracker
    pub fn new(project_root: String) -> Self {
        let modules_path = format!("{}/src/modules", project_root);
        Self {
            _project_root: project_root,
            modules_path,
        }
    }

    /// Escanear todos los módulos
    pub fn scan_modules(&self) -> Result<Vec<ModuleState>, String> {
        info!("Scanning modules for state tracking");

        if !Path::new(&self.modules_path).exists() {
            return Err(format!(
                "Modules directory not found: {}",
                self.modules_path
            ));
        }

        let entries = fs::read_dir(&self.modules_path)
            .map_err(|e| format!("Failed to read modules directory: {}", e))?;

        let mut module_states = Vec::new();

        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                if let Some(module_name) = path.file_stem().and_then(|s| s.to_str()) {
                    match self.scan_module(&path, module_name) {
                        Ok(state) => {
                            info!(
                                "Scanned module: {} - {:.1}% complete",
                                state.name, state.completeness_percentage
                            );
                            module_states.push(state);
                        }
                        Err(e) => {
                            warn!("Failed to scan module {}: {}", module_name, e);
                        }
                    }
                }
            }
        }

        // Ordenar por prioridad y completitud
        module_states.sort_by(|a, b| {
            b.priority.cmp(&a.priority).then_with(|| {
                a.completeness_percentage
                    .partial_cmp(&b.completeness_percentage)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
        });

        Ok(module_states)
    }

    /// Escanear un módulo específico
    fn scan_module(&self, path: &Path, module_name: &str) -> Result<ModuleState, String> {
        let content =
            fs::read_to_string(path).map_err(|e| format!("Failed to read module file: {}", e))?;

        let total_functions = self.count_functions(&content);
        let implemented_functions = self.count_implemented_functions(&content);
        let placeholders = self.find_placeholders(&content);
        let todos = self.find_todos(&content);
        let fixmes = self.find_fixmes(&content);

        let completeness_percentage = if total_functions > 0 {
            (implemented_functions as f64 / total_functions as f64) * 100.0
        } else {
            0.0
        };

        let priority = self.determine_priority(module_name, &placeholders, &todos);

        Ok(ModuleState {
            name: module_name.to_string(),
            total_functions,
            implemented_functions,
            placeholders,
            todos,
            fixmes,
            completeness_percentage,
            priority,
        })
    }

    /// Contar funciones en un módulo
    fn count_functions(&self, content: &str) -> usize {
        content
            .lines()
            .filter(|line| {
                line.trim().starts_with("pub fn") || line.trim().starts_with("pub async fn")
            })
            .count()
    }

    /// Contar funciones implementadas (no placeholders)
    fn count_implemented_functions(&self, content: &str) -> usize {
        let re = Regex::new(r"pub fn|pub async fn").unwrap();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder_re = Regex::new(r"todo!|unimplemented!|placeholder").unwrap();

        let mut count = 0;
        let mut in_function = false;
        let mut has_placeholder = false;

        for line in content.lines() {
            if re.is_match(line) {
                in_function = true;
                has_placeholder = false;
            } else if in_function {
                // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
                if placeholder_re.is_match(line) {
                    has_placeholder = true;
                }
                if line.trim().starts_with('}') {
                    if !has_placeholder {
                        count += 1;
                    }
                    in_function = false;
                }
            }
        }

        count
    }

    /// Encontrar placeholders en código
    fn find_placeholders(&self, content: &str) -> Vec<String> {
        let re = Regex::new(r"placeholder|Por ahora, es un placeholder|return true as placeholder")
            .unwrap();

        content
            .lines()
            .filter(|line| re.is_match(line))
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Encontrar TODOs en código
    fn find_todos(&self, content: &str) -> Vec<String> {
        let re = Regex::new(r"TODO:|// TODO").unwrap();

        content
            .lines()
            .filter(|line| re.is_match(line))
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Encontrar FIXMEs en código
    fn find_fixmes(&self, content: &str) -> Vec<String> {
        let re = Regex::new(r"FIXME:|// FIXME").unwrap();

        content
            .lines()
            .filter(|line| re.is_match(line))
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Determinar prioridad del módulo
    fn determine_priority(
        &self,
        module_name: &str,
        placeholders: &[String],
        todos: &[String],
    ) -> ModulePriority {
        // Módulos críticos identificados en el plan
        let critical_modules = [
            "system_bridge",
            "prediction_engine",
            "market_research_engine",
            "imperial_intelligence_engine",
            "lexicon_updater",
            "layer2_token_engine",
        ];

        if critical_modules.contains(&module_name)
            && (!placeholders.is_empty() || !todos.is_empty())
        {
            return ModulePriority::Critical;
        }

        if !placeholders.is_empty() {
            return ModulePriority::High;
        }

        if !todos.is_empty() {
            return ModulePriority::Medium;
        }

        ModulePriority::Low
    }

    /// Generar reporte de estado
    pub fn generate_report(&self) -> DocumentationReport {
        let module_states = match self.scan_modules() {
            Ok(states) => states,
            Err(e) => {
                error!("Failed to scan modules: {}", e);
                return DocumentationReport {
                    total_modules: 0,
                    complete_modules: 0,
                    incomplete_modules: 0,
                    critical_placeholders: 0,
                    module_states: vec![],
                    generated_at: chrono::Utc::now(),
                };
            }
        };

        let total_modules = module_states.len();
        let complete_modules = module_states
            .iter()
            .filter(|m| m.completeness_percentage >= 100.0)
            .count();
        let incomplete_modules = total_modules - complete_modules;
        let critical_placeholders = module_states
            .iter()
            .filter(|m| m.priority == ModulePriority::Critical && !m.placeholders.is_empty())
            .count();

        DocumentationReport {
            total_modules,
            complete_modules,
            incomplete_modules,
            critical_placeholders,
            module_states,
            generated_at: chrono::Utc::now(),
        }
    }

    /// Generar reporte en formato Markdown
    pub fn generate_markdown_report(&self) -> String {
        let report = self.generate_report();
        report.to_markdown()
    }
}

/// Reporte de documentación
#[derive(Debug, Clone)]
pub struct DocumentationReport {
    pub total_modules: usize,
    pub complete_modules: usize,
    pub incomplete_modules: usize,
    pub critical_placeholders: usize,
    pub module_states: Vec<ModuleState>,
    pub generated_at: chrono::DateTime<chrono::Utc>,
}

impl DocumentationReport {
    /// Porcentaje de módulos completos
    pub fn completion_percentage(&self) -> f64 {
        if self.total_modules == 0 {
            0.0
        } else {
            (self.complete_modules as f64 / self.total_modules as f64) * 100.0
        }
    }

    /// Generar reporte en formato Markdown
    pub fn to_markdown(&self) -> String {
        let mut report = String::new();

        report.push_str("# Module State Report\n\n");
        report.push_str(&format!(
            "**Generated**: {}\n\n",
            self.generated_at.format("%Y-%m-%d %H:%M:%S UTC")
        ));

        report.push_str("## Summary\n\n");
        report.push_str(&format!("- Total Modules: {}\n", self.total_modules));
        report.push_str(&format!(
            "- Complete Modules: {} ({:.1}%)\n",
            self.complete_modules,
            self.completion_percentage()
        ));
        report.push_str(&format!(
            "- Incomplete Modules: {}\n",
            self.incomplete_modules
        ));
        report.push_str(&format!(
            "- Critical Placeholders: {}\n",
            self.critical_placeholders
        ));

        if !self.module_states.is_empty() {
            report.push_str("\n## Module Details\n\n");

            for state in &self.module_states {
                report.push_str(&format!("### {}\n\n", state.name));
                report.push_str(&format!(
                    "- Completeness: {:.1}%\n",
                    state.completeness_percentage
                ));
                report.push_str(&format!("- Priority: {:?}\n", state.priority));
                report.push_str(&format!(
                    "- Functions: {}/{}\n",
                    state.implemented_functions, state.total_functions
                ));

                if !state.placeholders.is_empty() {
                    report.push_str("- Placeholders:\n");
                    for placeholder in &state.placeholders {
                        report.push_str(&format!("  - {}\n", placeholder));
                    }
                }

                if !state.todos.is_empty() {
                    report.push_str("- TODOs:\n");
                    for todo in &state.todos {
                        report.push_str(&format!("  - {}\n", todo));
                    }
                }

                report.push('\n');
            }
        }

        if self.critical_placeholders > 0 {
            report.push_str("## Critical Issues\n\n");
            report.push_str(&format!(
                "⚠️ {} critical modules have placeholders requiring immediate attention.\n",
                self.critical_placeholders
            ));
        }

        report
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_module_state_completeness() {
        let state = ModuleState {
            name: "test_module".to_string(),
            total_functions: 10,
            implemented_functions: 8,
            placeholders: vec!["placeholder".to_string()],
            todos: vec!["TODO: implement".to_string()],
            fixmes: vec![],
            completeness_percentage: 80.0,
            priority: ModulePriority::High,
        };

        assert_eq!(state.completeness_percentage, 80.0);
    }

    #[test]
    fn test_determine_priority_critical() {
        let tracker = StateTracker::new("test_path".to_string());
        let priority =
            tracker.determine_priority("system_bridge", &["placeholder".to_string()], &[]);

        assert_eq!(priority, ModulePriority::Critical);
    }

    #[test]
    fn test_determine_priority_high() {
        let tracker = StateTracker::new("test_path".to_string());
        let priority =
            tracker.determine_priority("other_module", &["placeholder".to_string()], &[]);

        assert_eq!(priority, ModulePriority::High);
    }
}
