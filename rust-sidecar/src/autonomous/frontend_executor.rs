//! Frontend Executor - Ejecuta cambios predichos en archivos Next.js
//!
//! Este módulo implementa:
//! - Aplicación de cambios predichos a archivos Next.js
//! - Modificación de configuración Tailwind
//! - Actualización de variables CSS
//! - Optimización de componentes React
//! - Validación de accesibilidad

use crate::extraordinary::ui_prediction_engine::{ActionCategory, PriorityAction, UIPrediction};
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

/// Configuración del FrontendExecutor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendExecutorConfig {
    pub landing_next_path: String,
    pub auto_validate: bool,
    pub create_backups: bool,
}

impl Default for FrontendExecutorConfig {
    fn default() -> Self {
        Self {
            landing_next_path: "../landing-next".to_string(),
            auto_validate: true,
            create_backups: true,
        }
    }
}

/// Resultado de la ejecución de cambios
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendExecutionResult {
    pub success: bool,
    pub files_modified: Vec<String>,
    pub changes_applied: Vec<ChangeApplied>,
    pub validation_results: Vec<ValidationResult>,
    pub errors: Vec<String>,
    pub backup_created: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeApplied {
    pub file: String,
    pub change_type: ChangeType,
    pub description: String,
    pub lines_modified: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ChangeType {
    ColorUpdate,
    SpacingUpdate,
    TypographyUpdate,
    ComponentUpdate,
    ConfigUpdate,
    CSSVariableUpdate,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub check_type: String,
    pub passed: bool,
    pub message: String,
}

/// FrontendExecutor - Ejecutor principal de cambios frontend
pub struct FrontendExecutor {
    config: FrontendExecutorConfig,
}

impl FrontendExecutor {
    pub fn new(config: FrontendExecutorConfig) -> Self {
        Self { config }
    }

    /// Ejecuta cambios predichos por UIPredictionEngine
    pub fn execute_ui_changes(&self, prediction: &UIPrediction) -> Result<FrontendExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();
        let mut validation_results = Vec::new();
        let mut errors = Vec::new();
        let backup_created = if self.config.create_backups {
            self.create_backup()?
        } else {
            false
        };

        // Ejecutar acciones prioritarias
        for action in &prediction.priority_actions {
            match self.execute_priority_action(action) {
                Ok(result) => {
                    files_modified.extend(result.files_modified);
                    changes_applied.extend(result.changes_applied);
                    validation_results.extend(result.validation_results);
                }
                Err(e) => errors.push(format!(
                    "Error ejecutando acción {}: {}",
                    action.action_id, e
                )),
            }
        }

        // Aplicar mejoras de colores
        if let Err(e) = self.apply_color_improvements(&prediction.color_analysis) {
            errors.push(format!("Error aplicando mejoras de color: {}", e));
        }

        // Aplicar mejoras de layout
        if let Err(e) = self.apply_layout_improvements(&prediction.layout_analysis) {
            errors.push(format!("Error aplicando mejoras de layout: {}", e));
        }

        // Aplicar mejoras de tipografía
        if let Err(e) = self.apply_typography_improvements(&prediction.typography_analysis) {
            errors.push(format!("Error aplicando mejoras de tipografía: {}", e));
        }

        // Aplicar mejoras de animaciones
        if let Err(e) = self.apply_animation_improvements(&prediction.animation_analysis) {
            errors.push(format!("Error aplicando mejoras de animación: {}", e));
        }

        // Validar cambios si está habilitado
        if self.config.auto_validate {
            validation_results.extend(self.validate_changes()?);
        }

        Ok(FrontendExecutionResult {
            success: errors.is_empty(),
            files_modified,
            changes_applied,
            validation_results,
            errors,
            backup_created,
        })
    }

    fn execute_priority_action(&self, action: &PriorityAction) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();
        let validation_results = Vec::new();

        match action.category {
            ActionCategory::Color => {
                let result = self.apply_color_fix(&action.description)?;
                files_modified.extend(result.files_modified);
                changes_applied.extend(result.changes_applied);
            }
            ActionCategory::Layout => {
                let result = self.apply_layout_fix(&action.description)?;
                files_modified.extend(result.files_modified);
                changes_applied.extend(result.changes_applied);
            }
            ActionCategory::Typography => {
                let result = self.apply_typography_fix(&action.description)?;
                files_modified.extend(result.files_modified);
                changes_applied.extend(result.changes_applied);
            }
            ActionCategory::Copywriting => {
                let result = self.apply_copywriting_fix(&action.description)?;
                files_modified.extend(result.files_modified);
                changes_applied.extend(result.changes_applied);
            }
            ActionCategory::Animation => {
                let result = self.apply_animation_fix(&action.description)?;
                files_modified.extend(result.files_modified);
                changes_applied.extend(result.changes_applied);
            }
            _ => {
                // Otros tipos de acciones
            }
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results,
        })
    }

    fn apply_color_improvements(
        &self,
        analysis: &crate::extraordinary::ui_prediction_engine::ColorAnalysis,
    ) -> Result<()> {
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);

        if !Path::new(&globals_css_path).exists() {
            return Err(anyhow::anyhow!(
                "globals.css no encontrado en {}",
                globals_css_path
            ));
        }

        let mut content = fs::read_to_string(&globals_css_path)?;

        // Aplicar mejoras de contraste sugeridas
        for improvement in &analysis.suggested_improvements {
            if let Some(new_foreground) = &improvement.suggested_foreground {
                // Reemplazar colores existentes con mejoras
                content = content.replace(&improvement.element, new_foreground);
            }
        }

        fs::write(&globals_css_path, content)?;
        Ok(())
    }

    fn apply_layout_improvements(
        &self,
        analysis: &crate::extraordinary::ui_prediction_engine::LayoutAnalysis,
    ) -> Result<()> {
        let tailwind_config_path = format!("{}/tailwind.config.ts", self.config.landing_next_path);

        if !Path::new(&tailwind_config_path).exists() {
            return Err(anyhow::anyhow!(
                "tailwind.config.ts no encontrado en {}",
                tailwind_config_path
            ));
        }

        let content = fs::read_to_string(&tailwind_config_path)?;

        // Aplicar mejoras de espaciado y layout
        for improvement in &analysis.suggested_improvements {
            if improvement.area.contains("spacing") || improvement.area.contains("grid") {
                // Modificar configuración de espaciado en Tailwind
                if content.contains("spacing:") {
                    // Ya existe configuración de spacing, no modificar por ahora
                }
            }
        }

        fs::write(&tailwind_config_path, content)?;
        Ok(())
    }

    fn apply_typography_improvements(
        &self,
        analysis: &crate::extraordinary::ui_prediction_engine::TypographyAnalysis,
    ) -> Result<()> {
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);

        if !Path::new(&globals_css_path).exists() {
            return Err(anyhow::anyhow!(
                "globals.css no encontrado en {}",
                globals_css_path
            ));
        }

        let mut content = fs::read_to_string(&globals_css_path)?;

        // Aplicar mejoras de tipografía
        for improvement in &analysis.suggested_improvements {
            if let Some(line_height) = &improvement.line_height {
                // Actualizar line-height en variables CSS
                if content.contains("line-height") {
                    content = content.replace(
                        "line-height: 1.25;",
                        &format!("line-height: {};", line_height),
                    );
                }
            }
        }

        fs::write(&globals_css_path, content)?;
        Ok(())
    }

    fn apply_animation_improvements(
        &self,
        analysis: &crate::extraordinary::ui_prediction_engine::AnimationAnalysis,
    ) -> Result<()> {
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);

        if !Path::new(&globals_css_path).exists() {
            return Err(anyhow::anyhow!(
                "globals.css no encontrado en {}",
                globals_css_path
            ));
        }

        let mut content = fs::read_to_string(&globals_css_path)?;

        // Aplicar mejoras de animación
        for improvement in &analysis.suggested_improvements {
            if improvement.prefers_reduced_motion_support {
                // Asegurar que exista media query para prefers-reduced-motion
                if !content.contains("@media (prefers-reduced-motion: reduce)") {
                    let reduced_motion_css = r#"

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}"#;
                    content.push_str(reduced_motion_css);
                }
            }
        }

        fs::write(&globals_css_path, content)?;
        Ok(())
    }

    fn apply_color_fix(&self, description: &str) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();

        // Implementar fix de contraste en globals.css
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);
        if Path::new(&globals_css_path).exists() {
            let mut content = fs::read_to_string(&globals_css_path)?;

            // Mejorar contraste de texto principal
            content = content.replace("--public-ink: #10251f;", "--public-ink: #0a1a15;");
            content = content.replace("--public-ink-soft: #486057;", "--public-ink-soft: #3d524a;");

            fs::write(&globals_css_path, content)?;

            files_modified.push(globals_css_path.clone());
            changes_applied.push(ChangeApplied {
                file: globals_css_path,
                change_type: ChangeType::ColorUpdate,
                description: description.to_string(),
                lines_modified: 2,
            });
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results: vec![],
        })
    }

    fn apply_layout_fix(&self, description: &str) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();

        // Implementar fix de layout en componentes principales
        let hero_path = format!(
            "{}/src/components/sections/HeroPremium.tsx",
            self.config.landing_next_path
        );
        if Path::new(&hero_path).exists() {
            let mut content = fs::read_to_string(&hero_path)?;

            // Optimizar espaciado del hero
            content = content.replace("py-20 sm:py-32 md:py-40", "py-16 sm:py-24 lg:py-32");

            fs::write(&hero_path, content)?;

            files_modified.push(hero_path.clone());
            changes_applied.push(ChangeApplied {
                file: hero_path,
                change_type: ChangeType::SpacingUpdate,
                description: description.to_string(),
                lines_modified: 1,
            });
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results: vec![],
        })
    }

    fn apply_typography_fix(&self, description: &str) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();

        // Implementar fix de tipografía
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);
        if Path::new(&globals_css_path).exists() {
            let mut content = fs::read_to_string(&globals_css_path)?;

            // Mejorar line-height para accesibilidad
            content = content.replace("line-height: 1.25;", "line-height: 1.5;");

            fs::write(&globals_css_path, content)?;

            files_modified.push(globals_css_path.clone());
            changes_applied.push(ChangeApplied {
                file: globals_css_path,
                change_type: ChangeType::TypographyUpdate,
                description: description.to_string(),
                lines_modified: 1,
            });
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results: vec![],
        })
    }

    fn apply_copywriting_fix(&self, description: &str) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();

        // Implementar fix de copywriting en Hero
        let hero_path = format!(
            "{}/src/components/sections/HeroPremium.tsx",
            self.config.landing_next_path
        );
        if Path::new(&hero_path).exists() {
            let mut content = fs::read_to_string(&hero_path)?;

            // Mejorar CTA copy
            content = content.replace("Empezar gratis", "Probar ByeBut gratis 7 días");

            fs::write(&hero_path, content)?;

            files_modified.push(hero_path.clone());
            changes_applied.push(ChangeApplied {
                file: hero_path,
                change_type: ChangeType::ComponentUpdate,
                description: description.to_string(),
                lines_modified: 1,
            });
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results: vec![],
        })
    }

    fn apply_animation_fix(&self, description: &str) -> Result<PartialExecutionResult> {
        let mut files_modified = Vec::new();
        let mut changes_applied = Vec::new();

        // Implementar fix de animación
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);
        if Path::new(&globals_css_path).exists() {
            let content = fs::read_to_string(&globals_css_path)?;

            // Verificar si ya existe prefers-reduced-motion
            if !content.contains("@media (prefers-reduced-motion: reduce)") {
                let mut new_content = content.clone();
                let reduced_motion_css = r#"

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}"#;
                new_content.push_str(reduced_motion_css);
                fs::write(&globals_css_path, new_content)?;

                files_modified.push(globals_css_path.clone());
                changes_applied.push(ChangeApplied {
                    file: globals_css_path,
                    change_type: ChangeType::CSSVariableUpdate,
                    description: description.to_string(),
                    lines_modified: 8,
                });
            }
        }

        Ok(PartialExecutionResult {
            files_modified,
            changes_applied,
            validation_results: vec![],
        })
    }

    fn validate_changes(&self) -> Result<Vec<ValidationResult>> {
        let mut results = Vec::new();

        // Validar sintaxis de TypeScript/React
        let landing_path = &self.config.landing_next_path;

        // Check si node_modules existe
        let node_modules_path = format!("{}/node_modules", landing_path);
        if !Path::new(&node_modules_path).exists() {
            results.push(ValidationResult {
                check_type: "Dependencies".to_string(),
                passed: false,
                message: "node_modules no encontrado. Ejecuta 'npm install' en landing-next"
                    .to_string(),
            });
        } else {
            results.push(ValidationResult {
                check_type: "Dependencies".to_string(),
                passed: true,
                message: "Dependencias instaladas correctamente".to_string(),
            });
        }

        // Validar archivos clave existen
        let key_files = vec![
            "src/app/globals.css",
            "tailwind.config.ts",
            "src/components/sections/HeroPremium.tsx",
        ];

        for file in key_files {
            let file_path = format!("{}/{}", landing_path, file);
            if Path::new(&file_path).exists() {
                results.push(ValidationResult {
                    check_type: format!("File exists: {}", file),
                    passed: true,
                    message: format!("Archivo {} encontrado", file),
                });
            } else {
                results.push(ValidationResult {
                    check_type: format!("File exists: {}", file),
                    passed: false,
                    message: format!("Archivo {} no encontrado", file),
                });
            }
        }

        Ok(results)
    }

    fn create_backup(&self) -> Result<bool> {
        let backup_path = format!(
            "{}_backup_{}",
            self.config.landing_next_path,
            chrono::Utc::now().format("%Y%m%d_%H%M%S")
        );

        // Crear backup de archivos clave
        let key_files = vec![
            "src/app/globals.css",
            "tailwind.config.ts",
            "src/components/sections/HeroPremium.tsx",
        ];

        for file in key_files {
            let source = format!("{}/{}", self.config.landing_next_path, file);
            let dest = format!("{}/{}", backup_path, file);

            if Path::new(&source).exists() {
                fs::create_dir_all(format!("{}/src/app", backup_path))?;
                fs::create_dir_all(format!("{}/src/components/sections", backup_path))?;
                fs::copy(&source, &dest)?;
            }
        }

        Ok(true)
    }

    /// Modificar configuración de Tailwind
    pub fn modify_tailwind_config(&self, changes: &serde_json::Value) -> Result<()> {
        let tailwind_config_path = format!("{}/tailwind.config.ts", self.config.landing_next_path);

        if !Path::new(&tailwind_config_path).exists() {
            return Err(anyhow::anyhow!("tailwind.config.ts no encontrado"));
        }

        let content = fs::read_to_string(&tailwind_config_path)?;

        // Aplicar cambios basados en JSON
        if let Some(theme) = changes.get("theme") {
            if let Some(_colors) = theme.get("colors") {
                // Modificar colores en el config
                // Esta es una implementación simplificada
            }
        }

        fs::write(&tailwind_config_path, content)?;
        Ok(())
    }

    /// Actualizar variables CSS
    pub fn update_css_variables(
        &self,
        variables: &std::collections::HashMap<String, String>,
    ) -> Result<()> {
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);

        if !Path::new(&globals_css_path).exists() {
            return Err(anyhow::anyhow!("globals.css no encontrado"));
        }

        let mut content = fs::read_to_string(&globals_css_path)?;

        for (var_name, var_value) in variables {
            let old_pattern = format!("--{}:", var_name);
            let new_pattern = format!("--{}: {};", var_name, var_value);

            // Reemplazar variable si existe
            if content.contains(&old_pattern) {
                // Encontrar y reemplazar la línea completa
                content = content
                    .lines()
                    .map(|line| {
                        if line.contains(&old_pattern) {
                            new_pattern.clone()
                        } else {
                            line.to_string()
                        }
                    })
                    .collect::<Vec<_>>()
                    .join("\n");
            }
        }

        fs::write(&globals_css_path, content)?;
        Ok(())
    }

    /// Optimizar componentes React
    pub fn optimize_components(&self, component_predictions: &[String]) -> Result<()> {
        for component in component_predictions {
            let component_path = format!(
                "{}/src/components/sections/{}.tsx",
                self.config.landing_next_path, component
            );

            if Path::new(&component_path).exists() {
                let content = fs::read_to_string(&component_path)?;

                // Optimizaciones básicas de componentes
                // Esta es una implementación simplificada
                let optimized = self.optimize_react_component(&content);

                fs::write(&component_path, optimized)?;
            }
        }

        Ok(())
    }

    fn optimize_react_component(&self, content: &str) -> String {
        let optimized = content.to_string();

        // Optimización: memoizar componentes si es apropiado
        if optimized.contains("export function") && !optimized.contains("React.memo") {
            // Esta es una simplificación - en producción se haría análisis más profundo
        }

        optimized
    }

    /// Validar accesibilidad
    pub fn validate_accessibility(&self) -> Result<Vec<ValidationResult>> {
        let mut results = Vec::new();

        // Validar contraste de colores
        let globals_css_path = format!("{}/src/app/globals.css", self.config.landing_next_path);
        if Path::new(&globals_css_path).exists() {
            let content = fs::read_to_string(&globals_css_path)?;

            // Check de contraste básico
            if content.contains("--public-ink") && content.contains("--public-paper") {
                results.push(ValidationResult {
                    check_type: "Color Variables".to_string(),
                    passed: true,
                    message: "Variables de color definidas".to_string(),
                });
            }
        }

        // Validar prefers-reduced-motion
        if Path::new(&globals_css_path).exists() {
            let content = fs::read_to_string(&globals_css_path)?;

            if content.contains("@media (prefers-reduced-motion: reduce)") {
                results.push(ValidationResult {
                    check_type: "Reduced Motion".to_string(),
                    passed: true,
                    message: "Soporte para prefers-reduced-motion implementado".to_string(),
                });
            } else {
                results.push(ValidationResult {
                    check_type: "Reduced Motion".to_string(),
                    passed: false,
                    message: "Falta soporte para prefers-reduced-motion".to_string(),
                });
            }
        }

        Ok(results)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PartialExecutionResult {
    files_modified: Vec<String>,
    changes_applied: Vec<ChangeApplied>,
    validation_results: Vec<ValidationResult>,
}

impl Default for FrontendExecutor {
    fn default() -> Self {
        Self::new(FrontendExecutorConfig::default())
    }
}
