//! Documentation Generator Module
//!
//! Genera y actualiza documentación automáticamente basada en código fuente.
//! Escanea módulos, extrae funciones públicas, genera markdown documentado.
//!
//! **Uso**:
//! - Generar documentación de módulos automáticamente
//! - Mantener documentación sincronizada con código
//! - Detectar desactualizaciones entre docs y código

use std::fs;
use std::path::Path;
use tracing::{info, warn};
use serde::{Serialize, Deserialize};

/// Documentation Generator
///
/// Escanea código fuente y genera documentación estructurada
pub struct DocumentationGenerator {
    project_root: String,
    docs_path: String,
}

impl DocumentationGenerator {
    /// Crear nuevo Documentation Generator
    pub fn new(project_root: String, docs_path: String) -> Self {
        Self {
            project_root,
            docs_path,
        }
    }

    /// Generar documentación de un módulo específico
    pub fn generate_module_docs(&self, module_name: &str) -> Result<String, String> {
        info!("Generating documentation for module: {}", module_name);

        let module_path = format!("{}/src/modules/{}.rs", self.project_root, module_name);
        
        if !Path::new(&module_path).exists() {
            return Err(format!("Module file not found: {}", module_path));
        }

        let content = fs::read_to_string(&module_path)
            .map_err(|e| format!("Failed to read module file: {}", e))?;

        let docs = self.extract_docs_from_code(&content, module_name);

        Ok(docs)
    }

    /// Extraer documentación desde código fuente
    fn extract_docs_from_code(&self, content: &str, module_name: &str) -> String {
        let mut docs = format!("# {} Module Documentation\n\n", module_name);
        docs.push_str(&format!("**Generated**: {}\n\n", chrono::Utc::now().format("%Y-%m-%d %H:%M:%S UTC")));

        // Extraer descripción del módulo (comentarios al inicio)
        if let Some(first_line) = content.lines().next() {
            if first_line.starts_with("//!") {
                docs.push_str(&format!("{}\n\n", first_line.trim_start_matches("//! ")));
            }
        }

        // Extraer funciones públicas
        docs.push_str("## Public Functions\n\n");
        
        for line in content.lines() {
            if line.starts_with("pub fn") || line.starts_with("pub async fn") {
                let function_name = line
                    .split_whitespace()
                    .nth(2)
                    .unwrap_or("unknown")
                    .replace("(", "");
                
                docs.push_str(&format!("### `{}`\n\n", function_name));
                
                // Buscar documentación de la función (comentarios encima)
                // En una implementación completa, buscaríamos los comentarios //!
            }
        }

        // Extraer structs públicos
        docs.push_str("## Public Structs\n\n");
        
        for line in content.lines() {
            if line.starts_with("pub struct") {
                let struct_name = line
                    .split_whitespace()
                    .nth(2)
                    .unwrap_or("unknown")
                    .replace("{", "");
                
                docs.push_str(&format!("### `{}`\n\n", struct_name));
            }
        }

        docs
    }

    /// Actualizar archivo de documentación
    pub fn update_docs(&self, module_name: &str) -> Result<(), String> {
        info!("Updating documentation for module: {}", module_name);

        let docs = self.generate_module_docs(module_name)?;
        
        let docs_file_path = format!("{}/{}.md", self.docs_path, module_name);
        
        fs::write(&docs_file_path, docs)
            .map_err(|e| format!("Failed to write docs file: {}", e))?;

        info!("Documentation updated: {}", docs_file_path);
        Ok(())
    }

    /// Actualizar documentación de todos los módulos
    pub fn update_all_docs(&self) -> Result<(), String> {
        info!("Updating documentation for all modules");

        let modules_dir = format!("{}/src/modules", self.project_root);
        
        if !Path::new(&modules_dir).exists() {
            return Err(format!("Modules directory not found: {}", modules_dir));
        }

        let entries = fs::read_dir(&modules_dir)
            .map_err(|e| format!("Failed to read modules directory: {}", e))?;

        let mut updated_count = 0;
        let mut error_count = 0;

        for entry in entries {
            if let Ok(entry) = entry {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                    if let Some(module_name) = path.file_stem().and_then(|s| s.to_str()) {
                        match self.update_docs(module_name) {
                            Ok(_) => {
                                updated_count += 1;
                                info!("Updated docs for: {}", module_name);
                            }
                            Err(e) => {
                                error_count += 1;
                                warn!("Failed to update docs for {}: {}", module_name, e);
                            }
                        }
                    }
                }
            }
        }

        info!("Documentation update complete: {} updated, {} errors", updated_count, error_count);
        Ok(())
    }

    /// Generar reporte de estado de documentación
    pub fn generate_status_report(&self) -> DocumentationStatus {
        let modules_dir = format!("{}/src/modules", self.project_root);
        let docs_dir = &self.docs_path;

        let mut total_modules = 0;
        let mut documented_modules = 0;
        let mut outdated_modules = 0;
        let mut missing_docs = Vec::new();

        if let Ok(entries) = fs::read_dir(&modules_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                    total_modules += 1;
                    
                    if let Some(module_name) = path.file_stem().and_then(|s| s.to_str()) {
                        let docs_file = format!("{}/{}.md", docs_dir, module_name);
                        
                        if Path::new(&docs_file).exists() {
                            documented_modules += 1;
                            
                            // Verificar si está desactualizado (comparar timestamps)
                            if let Ok(module_time) = fs::metadata(&path).and_then(|m| m.modified()) {
                                if let Ok(docs_time) = fs::metadata(&docs_file).and_then(|m| m.modified()) {
                                    if docs_time < module_time {
                                        outdated_modules += 1;
                                    }
                                }
                            }
                        } else {
                            missing_docs.push(module_name.to_string());
                        }
                    }
                }
            }
        }

        DocumentationStatus {
            total_modules,
            documented_modules,
            outdated_modules,
            missing_docs,
            last_update: chrono::Utc::now(),
        }
    }
}

/// Estado de documentación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentationStatus {
    pub total_modules: usize,
    pub documented_modules: usize,
    pub outdated_modules: usize,
    pub missing_docs: Vec<String>,
    pub last_update: chrono::DateTime<chrono::Utc>,
}

impl DocumentationStatus {
    /// Porcentaje de módulos documentados
    pub fn documentation_percentage(&self) -> f64 {
        if self.total_modules == 0 {
            0.0
        } else {
            (self.documented_modules as f64 / self.total_modules as f64) * 100.0
        }
    }

    /// Generar reporte en formato Markdown
    pub fn to_markdown(&self) -> String {
        let mut report = String::new();
        
        report.push_str("# Documentation Status Report\n\n");
        report.push_str(&format!("**Generated**: {}\n\n", self.last_update.format("%Y-%m-%d %H:%M:%S UTC")));
        
        report.push_str("## Summary\n\n");
        report.push_str(&format!("- Total Modules: {}\n", self.total_modules));
        report.push_str(&format!("- Documented Modules: {} ({:.1}%)\n", self.documented_modules, self.documentation_percentage()));
        report.push_str(&format!("- Outdated Modules: {}\n", self.outdated_modules));
        report.push_str(&format!("- Missing Documentation: {}\n", self.missing_docs.len()));
        
        if !self.missing_docs.is_empty() {
            report.push_str("\n## Missing Documentation\n\n");
            for module in &self.missing_docs {
                report.push_str(&format!("- {}\n", module));
            }
        }

        report
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_documentation_status_percentage() {
        let status = DocumentationStatus {
            total_modules: 10,
            documented_modules: 8,
            outdated_modules: 2,
            missing_docs: vec!["module1".to_string(), "module2".to_string()],
            last_update: chrono::Utc::now(),
        };

        assert_eq!(status.documentation_percentage(), 80.0);
    }

    #[test]
    fn test_documentation_status_to_markdown() {
        let status = DocumentationStatus {
            total_modules: 5,
            documented_modules: 3,
            outdated_modules: 1,
            missing_docs: vec!["module1".to_string()],
            last_update: chrono::Utc::now(),
        };

        let markdown = status.to_markdown();
        assert!(markdown.contains("Total Modules: 5"));
        assert!(markdown.contains("Documented Modules: 3"));
        assert!(markdown.contains("60.0%"));
    }
}
