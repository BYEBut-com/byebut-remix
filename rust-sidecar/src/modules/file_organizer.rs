//! File Organizer Module
//!
//! Mantiene la estructura de archivos organizada y limpia.
//! Detecta archivos en ubicación incorrecta, elimina archivos obsoletos, genera índices.
//!
//! **Uso**:
//! - Verificar estructura de archivos
//! - Detectar archivos en ubicación incorrecta
//! - Generar índices de archivos por funcionalidad

use std::fs;
use tracing::info;

/// Estructura de archivos del proyecto
#[derive(Debug, Clone)]
pub struct FileStructure {
    pub modules: Vec<String>,
    pub api: Vec<String>,
    pub utils: Vec<String>,
    pub obsolete_files: Vec<String>,
    pub misplaced_files: Vec<String>,
}

/// File Organizer
///
/// Mantiene la estructura de archivos organizada
pub struct FileOrganizer {
    project_root: String,
}

impl FileOrganizer {
    /// Crear nuevo File Organizer
    pub fn new(project_root: String) -> Self {
        Self { project_root }
    }

    /// Verificar estructura de archivos
    pub fn check_structure(&self) -> Result<FileStructure, String> {
        info!("Checking file structure");

        let mut structure = FileStructure {
            modules: vec![],
            api: vec![],
            utils: vec![],
            obsolete_files: vec![],
            misplaced_files: vec![],
        };

        // Escanear módulos
        let modules_path = format!("{}/src/modules", self.project_root);
        if let Ok(entries) = fs::read_dir(&modules_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                    if let Some(name) = path.file_stem().and_then(|s| s.to_str()) {
                        structure.modules.push(name.to_string());
                    }
                }
            }
        }

        // Escanear API
        let api_path = format!("{}/src/api", self.project_root);
        if let Ok(entries) = fs::read_dir(&api_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                    if let Some(name) = path.file_stem().and_then(|s| s.to_str()) {
                        structure.api.push(name.to_string());
                    }
                }
            }
        }

        // Detectar archivos obsoletos (.bak, .old, .tmp)
        if let Ok(entries) = fs::read_dir(&self.project_root) {
            for entry in entries.flatten() {
                let path = entry.path();
                if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
                    if ext == "bak" || ext == "old" || ext == "tmp" {
                        if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                            structure.obsolete_files.push(name.to_string());
                        }
                    }
                }
            }
        }

        // Detectar archivos mal ubicados (módulos en src/ en lugar de src/modules/)
        let src_path = format!("{}/src", self.project_root);
        if let Ok(entries) = fs::read_dir(&src_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                    if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                        // Excluir main.rs, lib.rs, mod.rs
                        if name != "main.rs" && name != "lib.rs" && name != "mod.rs" {
                            structure.misplaced_files.push(name.to_string());
                        }
                    }
                }
            }
        }

        info!("File structure check complete");
        Ok(structure)
    }

    /// Organizar archivos (sugerencias, no modificaciones automáticas)
    pub fn organize_files(&self) -> Result<OrganizationReport, String> {
        info!("Generating file organization suggestions");

        let structure = self.check_structure()?;

        let mut suggestions = vec![];
        let mut warnings = vec![];

        // Sugerencias para archivos obsoletos
        for file in &structure.obsolete_files {
            suggestions.push(format!("Remove obsolete file: {}", file));
        }

        // Sugerencias para archivos mal ubicados
        for file in &structure.misplaced_files {
            suggestions.push(format!("Move {} to src/modules/ if it's a module", file));
        }

        // Advertencias sobre estructura
        if structure.modules.is_empty() {
            warnings.push("No modules found in src/modules/".to_string());
        }

        if structure.api.is_empty() {
            warnings.push("No API files found in src/api/".to_string());
        }

        info!("File organization suggestions generated");
        Ok(OrganizationReport {
            structure,
            suggestions,
            warnings,
            generated_at: chrono::Utc::now(),
        })
    }

    /// Generar índice de archivos
    pub fn generate_index(&self) -> Result<String, String> {
        info!("Generating file index");

        let structure = self.check_structure()?;

        let mut index = String::new();

        index.push_str("# File Index\n\n");
        index.push_str(&format!(
            "**Generated**: {}\n\n",
            chrono::Utc::now().format("%Y-%m-%d %H:%M:%S UTC")
        ));

        index.push_str("## Modules\n\n");
        for module in &structure.modules {
            index.push_str(&format!(
                "- [src/modules/{}.rs](src/modules/{}.rs)\n",
                module, module
            ));
        }

        index.push_str("\n## API\n\n");
        for api in &structure.api {
            index.push_str(&format!("- [src/api/{}.rs](src/api/{}.rs)\n", api, api));
        }

        if !structure.obsolete_files.is_empty() {
            index.push_str("\n## Obsolete Files\n\n");
            for file in &structure.obsolete_files {
                index.push_str(&format!("- {}\n", file));
            }
        }

        if !structure.misplaced_files.is_empty() {
            index.push_str("\n## Misplaced Files\n\n");
            for file in &structure.misplaced_files {
                index.push_str(&format!("- {}\n", file));
            }
        }

        Ok(index)
    }
}

/// Reporte de organización
#[derive(Debug, Clone)]
pub struct OrganizationReport {
    pub structure: FileStructure,
    pub suggestions: Vec<String>,
    pub warnings: Vec<String>,
    pub generated_at: chrono::DateTime<chrono::Utc>,
}

impl OrganizationReport {
    /// Generar reporte en formato Markdown
    pub fn to_markdown(&self) -> String {
        let mut report = String::new();

        report.push_str("# File Organization Report\n\n");
        report.push_str(&format!(
            "**Generated**: {}\n\n",
            self.generated_at.format("%Y-%m-%d %H:%M:%S UTC")
        ));

        report.push_str("## Summary\n\n");
        report.push_str(&format!("- Modules: {}\n", self.structure.modules.len()));
        report.push_str(&format!("- API files: {}\n", self.structure.api.len()));
        report.push_str(&format!(
            "- Obsolete files: {}\n",
            self.structure.obsolete_files.len()
        ));
        report.push_str(&format!(
            "- Misplaced files: {}\n",
            self.structure.misplaced_files.len()
        ));

        if !self.suggestions.is_empty() {
            report.push_str("\n## Suggestions\n\n");
            for suggestion in &self.suggestions {
                report.push_str(&format!("- {}\n", suggestion));
            }
        }

        if !self.warnings.is_empty() {
            report.push_str("\n## Warnings\n\n");
            for warning in &self.warnings {
                report.push_str(&format!("- ⚠️ {}\n", warning));
            }
        }

        report
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_file_organizer_creation() {
        let organizer = FileOrganizer::new("test_path".to_string());
        assert_eq!(organizer.project_root, "test_path");
    }

    #[test]
    fn test_organization_report_to_markdown() {
        let structure = FileStructure {
            modules: vec!["module1".to_string()],
            api: vec!["api1".to_string()],
            utils: vec![],
            obsolete_files: vec!["file.bak".to_string()],
            misplaced_files: vec![],
        };

        let report = OrganizationReport {
            structure,
            suggestions: vec!["Remove obsolete file: file.bak".to_string()],
            warnings: vec![],
            generated_at: chrono::Utc::now(),
        };

        let markdown = report.to_markdown();
        assert!(markdown.contains("Modules: 1"));
        assert!(markdown.contains("API files: 1"));
        assert!(markdown.contains("Obsolete files: 1"));
    }
}
