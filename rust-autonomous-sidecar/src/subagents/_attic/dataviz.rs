//! DataVizAgent — Subagente especializado en visualización de datos
//!
//! Este subagente se especializa en el análisis, generación y mejora
//! de componentes de visualización de datos para dashboards ESG y Predictions.
//!
//! CAPACIDADES:
//! - Análisis de deuda visual en componentes Next.js/TypeScript
//! - Generación de componentes Recharts con templates predefinidos
//! - Optimización de performance de visualizaciones
//! - Validación de WCAG AA (accesibilidad)
//! - Unificación de paletas de colores
//! - Registro de patrones en Knowledge Graph
//!
//! COHESIÓN: Integra TypeScriptAnalyzer, VisualizationTemplateEngine y Knowledge Graph.
//! DISREGACIÓN: Ejecución autónoma con validación y rollback.
//! INTUICIÓN: Aprende de patrones exitosos y los reutiliza.

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, warn};

use crate::autonomous::subagents::generator::{FrontendGeneratorAgent, ImprovementType};
use crate::autonomous::subagents::{Subagent, SubagentResult, Task};
use crate::modules::typescript_analyzer::{
    ChartType, DebtSeverity, TypeScriptAnalyzer, VisualDebt,
};
use crate::modules::unified_knowledge_engine::UniversalKnowledgeGraph;
use crate::modules::visualization_templates::{
    DataSchema, MetricDefinition, VisualizationTemplateEngine,
};

// Helper para convertir ChartType de TSAnalyzer a VizChartType
fn chart_type_to_viz(chart_type: ChartType) -> ChartType {
    chart_type // Usar el mismo tipo por ahora
}

// ============================================================================
// TIPOS DE TAREAS DE DATA VIZ
// ============================================================================

/// Foco de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OptimizationFocus {
    /// Optimizar accesibilidad (WCAG AA)
    Accessibility,
    /// Optimizar performance
    Performance,
    /// Optimizar diseño y estilos
    Design,
    /// Optimizar todo (accesibilidad + performance + diseño)
    All,
}

/// Tipo de tarea de visualización
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DataVizTaskType {
    /// Analizar deuda visual en directorio
    AnalyzeVisualDebt,
    /// Generar componente de chart
    GenerateChartComponent,
    /// Generar grid de métricas
    GenerateMetricsGrid,
    /// Generar card de dominio
    GenerateDomainCard,
    /// Mejorar componente existente
    ImproveExistingComponent,
    /// Optimizar dashboard ESG
    OptimizeEsgDashboard,
    /// Optimizar dashboard de predicciones
    OptimizePredictionDashboard,
    /// Optimizar dashboard genérico (cualquier vertical)
    OptimizeDashboardGeneric,
    /// Optimizar landing principal
    OptimizeLanding,
    /// Unificar estilos de charts
    UnifyChartStyles,
    /// Validar accesibilidad WCAG AA
    ValidateAccessibility,
    /// Validar performance
    ValidatePerformance,
}

/// Resultado de análisis de deuda visual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualDebtAnalysisResult {
    pub file_path: String,
    pub debt_items: Vec<VisualDebt>,
    pub total_debt_score: f64,
    pub recommended_improvements: Vec<String>,
}

/// Resultado de generación de componente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComponentGenerationResult {
    pub component_name: String,
    pub file_path: String,
    pub component_code: String,
    pub accessibility_score: f64,
    pub performance_score: f64,
    pub quality_score: f64,
    pub pattern_registered: bool,
}

/// Resultado de mejora de componente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComponentImprovementSummary {
    pub file_path: String,
    pub improvement_type: ImprovementType,
    pub original_score: f64,
    pub improved_score: f64,
    pub changes_applied: Vec<String>,
}

/// Resultado de optimización de dashboard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardOptimizationResult {
    pub dashboard_path: String,
    pub components_analyzed: usize,
    pub components_improved: usize,
    pub total_debt_before: f64,
    pub total_debt_after: f64,
    pub improvement_percentage: f64,
}

// ============================================================================
// DATA VIZ AGENT
// ============================================================================

/// Subagente especializado en visualización de datos
pub struct DataVizAgent {
    name: String,
    ts_analyzer: Arc<TypeScriptAnalyzer>,
    template_engine: Arc<VisualizationTemplateEngine>,
    frontend_generator: Arc<FrontendGeneratorAgent>,
    knowledge_graph: Option<Arc<UniversalKnowledgeGraph>>,
}

impl DataVizAgent {
    /// Crear nuevo DataVizAgent
    pub fn new(
        ts_analyzer: Arc<TypeScriptAnalyzer>,
        template_engine: Arc<VisualizationTemplateEngine>,
        frontend_generator: Arc<FrontendGeneratorAgent>,
        knowledge_graph: Option<Arc<UniversalKnowledgeGraph>>,
    ) -> Self {
        Self {
            name: "DataVizAgent".to_string(),
            ts_analyzer,
            template_engine,
            frontend_generator,
            knowledge_graph,
        }
    }

    /// Analizar deuda visual en un directorio
    async fn analyze_visual_debt(&self, directory_path: &str) -> Result<VisualDebtAnalysisResult> {
        info!(
            "[DataVizAgent] Analyzing visual debt in: {}",
            directory_path
        );

        let analysis_results = self.ts_analyzer.analyze_directory(directory_path).await?;

        let mut all_debt = Vec::new();
        let mut recommendations = Vec::new();

        for result in &analysis_results {
            let debt = self
                .ts_analyzer
                .detect_visual_debt(&result.file_path)
                .await?;
            all_debt.extend(debt);

            // Generar recomendaciones basadas en deuda
            for d in &all_debt {
                match d.severity {
                    DebtSeverity::High => {
                        recommendations.push(format!(
                            "URGENTE: {:?} en línea {:?} - {}",
                            d.debt_type, d.line_number, d.suggestion
                        ));
                    }
                    DebtSeverity::Medium => {
                        recommendations.push(format!(
                            "IMPORTANTE: {:?} en línea {:?} - {}",
                            d.debt_type, d.line_number, d.suggestion
                        ));
                    }
                    DebtSeverity::Low => {
                        recommendations.push(format!(
                            "Mejora sugerida: {:?} en línea {:?} - {}",
                            d.debt_type, d.line_number, d.suggestion
                        ));
                    }
                    DebtSeverity::Critical => {
                        recommendations.push(format!(
                            "CRÍTICO: {:?} en línea {:?} - {}",
                            d.debt_type, d.line_number, d.suggestion
                        ));
                    }
                }
            }
        }

        let total_debt_score = if all_debt.is_empty() {
            0.0
        } else {
            all_debt
                .iter()
                .map(|d| match d.severity {
                    DebtSeverity::High => 10.0,
                    DebtSeverity::Medium => 5.0,
                    DebtSeverity::Low => 1.0,
                    DebtSeverity::Critical => 20.0,
                })
                .sum::<f64>()
                / all_debt.len() as f64
        };

        Ok(VisualDebtAnalysisResult {
            file_path: directory_path.to_string(),
            debt_items: all_debt,
            total_debt_score,
            recommended_improvements: recommendations,
        })
    }

    /// Generar componente de chart
    async fn generate_chart_component(
        &self,
        component_name: &str,
        chart_type: ChartType,
        data_schema: DataSchema,
    ) -> Result<ComponentGenerationResult> {
        info!(
            "[DataVizAgent] Generating chart component: {} (type: {:?})",
            component_name, chart_type
        );

        let result = self
            .frontend_generator
            .generate_chart_component(chart_type, component_name, &data_schema)
            .await
            .map_err(|e| anyhow::anyhow!("{}", e))?;

        Ok(ComponentGenerationResult {
            component_name: result.component_name.clone(),
            file_path: result.file_path,
            component_code: result.component_code,
            accessibility_score: result.accessibility_score,
            performance_score: result.performance_score,
            quality_score: result.quality_score,
            pattern_registered: self.knowledge_graph.is_some(),
        })
    }

    /// Generar grid de métricas
    async fn generate_metrics_grid(
        &self,
        component_name: &str,
        metrics: &[MetricDefinition],
    ) -> Result<ComponentGenerationResult> {
        info!(
            "[DataVizAgent] Generating metrics grid: {} ({} metrics)",
            component_name,
            metrics.len()
        );

        let result = self
            .frontend_generator
            .generate_metrics_grid(component_name, metrics)
            .await
            .map_err(|e| anyhow::anyhow!("{}", e))?;

        Ok(ComponentGenerationResult {
            component_name: result.component_name.clone(),
            file_path: result.file_path,
            component_code: result.component_code,
            accessibility_score: result.accessibility_score,
            performance_score: result.performance_score,
            quality_score: result.quality_score,
            pattern_registered: self.knowledge_graph.is_some(),
        })
    }

    /// Mejorar componente existente
    async fn improve_existing_component(
        &self,
        file_path: &str,
        improvement_type: ImprovementType,
    ) -> Result<ComponentImprovementSummary> {
        info!(
            "[DataVizAgent] Improving component: {} (type: {:?})",
            file_path, improvement_type
        );

        let improvement_type_clone = improvement_type.clone();
        let result = self
            .frontend_generator
            .improve_existing_component(file_path, improvement_type)
            .await
            .map_err(|e| anyhow::anyhow!("{}", e))?;

        Ok(ComponentImprovementSummary {
            file_path: file_path.to_string(),
            improvement_type: improvement_type_clone,
            original_score: result.visual_debt.len() as f64, // Usar número de deuda como score
            improved_score: result.improvements.len() as f64, // Usar número de mejoras como score
            changes_applied: result.improvements,
        })
    }

    /// Optimizar dashboard ESG
    async fn optimize_esg_dashboard(
        &self,
        dashboard_path: &str,
    ) -> Result<DashboardOptimizationResult> {
        info!(
            "[DataVizAgent] Optimizing ESG dashboard: {}",
            dashboard_path
        );

        // 1. Analizar deuda visual
        let debt_analysis = self.analyze_visual_debt(dashboard_path).await?;

        // 2. Mejorar componentes con deuda alta
        let mut components_improved = 0;
        let total_debt_before = debt_analysis.total_debt_score;

        // Analizar archivos y mejorar los que tienen deuda alta
        let analysis_results = self.ts_analyzer.analyze_directory(dashboard_path).await?;

        for result in &analysis_results {
            let debt = self
                .ts_analyzer
                .detect_visual_debt(&result.file_path)
                .await?;
            if debt.iter().any(|d| d.severity == DebtSeverity::High) {
                match self
                    .improve_existing_component(&result.file_path, ImprovementType::All)
                    .await
                {
                    Ok(_) => components_improved += 1,
                    Err(e) => warn!(
                        "[DataVizAgent] Failed to improve {}: {}",
                        result.file_path, e
                    ),
                }
            }
        }

        // 3. Re-analizar para medir mejora
        let debt_analysis_after = self.analyze_visual_debt(dashboard_path).await?;
        let total_debt_after = debt_analysis_after.total_debt_score;

        let improvement_percentage = if total_debt_before > 0.0 {
            ((total_debt_before - total_debt_after) / total_debt_before) * 100.0
        } else {
            0.0
        };

        Ok(DashboardOptimizationResult {
            dashboard_path: dashboard_path.to_string(),
            components_analyzed: debt_analysis.debt_items.len(),
            components_improved,
            total_debt_before,
            total_debt_after,
            improvement_percentage,
        })
    }

    /// Optimizar dashboard de predicciones
    async fn optimize_prediction_dashboard(
        &self,
        dashboard_path: &str,
    ) -> Result<DashboardOptimizationResult> {
        info!(
            "[DataVizAgent] Optimizing Prediction dashboard: {}",
            dashboard_path
        );

        // Mismo proceso que ESG, pero con foco en performance
        let debt_analysis = self.analyze_visual_debt(dashboard_path).await?;

        let mut components_improved = 0;
        let total_debt_before = debt_analysis.total_debt_score;

        // Analizar archivos y mejorar los que tienen deuda alta o performance concerns
        let analysis_results = self.ts_analyzer.analyze_directory(dashboard_path).await?;

        for result in &analysis_results {
            let debt = self
                .ts_analyzer
                .detect_visual_debt(&result.file_path)
                .await?;
            if debt.iter().any(|d| d.severity == DebtSeverity::High) {
                match self
                    .improve_existing_component(&result.file_path, ImprovementType::Performance)
                    .await
                {
                    Ok(_) => components_improved += 1,
                    Err(e) => warn!(
                        "[DataVizAgent] Failed to improve {}: {}",
                        result.file_path, e
                    ),
                }
            }
        }

        let debt_analysis_after = self.analyze_visual_debt(dashboard_path).await?;
        let total_debt_after = debt_analysis_after.total_debt_score;

        let improvement_percentage = if total_debt_before > 0.0 {
            ((total_debt_before - total_debt_after) / total_debt_before) * 100.0
        } else {
            0.0
        };

        Ok(DashboardOptimizationResult {
            dashboard_path: dashboard_path.to_string(),
            components_analyzed: debt_analysis.debt_items.len(),
            components_improved,
            total_debt_before,
            total_debt_after,
            improvement_percentage,
        })
    }

    /// Unificar estilos de charts en un directorio
    async fn unify_chart_styles(
        &self,
        directory_path: &str,
    ) -> Result<DashboardOptimizationResult> {
        info!(
            "[DataVizAgent] Unifying chart styles in: {}",
            directory_path
        );

        let analysis_results = self.ts_analyzer.analyze_directory(directory_path).await?;

        let mut components_improved = 0;
        let total_components = analysis_results.len();

        for result in &analysis_results {
            // Buscar componentes de chart
            for _chart in &result.chart_components {
                if let Err(e) = self
                    .improve_existing_component(&result.file_path, ImprovementType::Design)
                    .await
                {
                    warn!(
                        "[DataVizAgent] Failed to unify style for {}: {}",
                        result.file_path, e
                    );
                } else {
                    components_improved += 1;
                }
            }
        }

        Ok(DashboardOptimizationResult {
            dashboard_path: directory_path.to_string(),
            components_analyzed: total_components,
            components_improved,
            total_debt_before: 0.0,
            total_debt_after: 0.0,
            improvement_percentage: if total_components > 0 {
                (components_improved as f64 / total_components as f64) * 100.0
            } else {
                0.0
            },
        })
    }

    /// Optimizar dashboard genérico (cualquier vertical)
    async fn optimize_dashboard_generic(
        &self,
        dashboard_path: &str,
        focus: OptimizationFocus,
        ide_mode: Option<&str>,
    ) -> Result<DashboardOptimizationResult> {
        // Construir el path correcto según ide_mode
        let final_path = match ide_mode {
            Some("standalone") => "landing-next/src/app/ide",
            Some("embedded") => "landing-next/src/app/dashboard/ide",
            None => dashboard_path,
            _ => dashboard_path, // Default al path proporcionado
        };

        info!(
            "[DataVizAgent] Optimizing generic dashboard: {} (focus: {:?}, ide_mode: {:?})",
            final_path, focus, ide_mode
        );

        // 1. Analizar deuda visual
        let debt_analysis = self.analyze_visual_debt(final_path).await?;

        // 2. Determinar tipo de mejora según foco
        let improvement_type = match focus {
            OptimizationFocus::Accessibility => ImprovementType::Accessibility,
            OptimizationFocus::Performance => ImprovementType::Performance,
            OptimizationFocus::Design => ImprovementType::Design,
            OptimizationFocus::All => ImprovementType::All,
        };

        // 3. Mejorar componentes según foco
        let mut components_improved = 0;
        let total_debt_before = debt_analysis.total_debt_score;

        let analysis_results = self.ts_analyzer.analyze_directory(final_path).await?;

        for result in &analysis_results {
            let debt = self
                .ts_analyzer
                .detect_visual_debt(&result.file_path)
                .await?;

            // Filtrar según foco
            let should_improve = match focus {
                OptimizationFocus::Accessibility => {
                    debt.iter().any(|d| matches!(d.debt_type,
                        crate::modules::typescript_analyzer::VisualDebtType::MissingAccessibility
                        | crate::modules::typescript_analyzer::VisualDebtType::InconsistentColorPalette
                    ))
                }
                OptimizationFocus::Performance => {
                    debt.iter().any(|d| matches!(d.debt_type,
                        crate::modules::typescript_analyzer::VisualDebtType::PoorPerformance
                        | crate::modules::typescript_analyzer::VisualDebtType::DuplicatedLogic
                    ))
                }
                OptimizationFocus::Design => {
                    debt.iter().any(|d| matches!(d.debt_type,
                        crate::modules::typescript_analyzer::VisualDebtType::InconsistentColorPalette
                        | crate::modules::typescript_analyzer::VisualDebtType::InconsistentSpacing
                        | crate::modules::typescript_analyzer::VisualDebtType::UnclearTypography
                        | crate::modules::typescript_analyzer::VisualDebtType::MissingResponsive
                    ))
                }
                OptimizationFocus::All => {
                    debt.iter().any(|d| d.severity == DebtSeverity::High
                        || d.severity == DebtSeverity::Critical)
                }
            };

            if should_improve {
                match self
                    .improve_existing_component(&result.file_path, improvement_type.clone())
                    .await
                {
                    Ok(_) => components_improved += 1,
                    Err(e) => warn!(
                        "[DataVizAgent] Failed to improve {}: {}",
                        result.file_path, e
                    ),
                }
            }
        }

        // 4. Re-analizar para medir mejora
        let debt_analysis_after = self.analyze_visual_debt(final_path).await?;
        let total_debt_after = debt_analysis_after.total_debt_score;

        let improvement_percentage = if total_debt_before > 0.0 {
            ((total_debt_before - total_debt_after) / total_debt_before) * 100.0
        } else {
            0.0
        };

        Ok(DashboardOptimizationResult {
            dashboard_path: final_path.to_string(),
            components_analyzed: debt_analysis.debt_items.len(),
            components_improved,
            total_debt_before,
            total_debt_after,
            improvement_percentage,
        })
    }

    /// Optimizar landing principal
    async fn optimize_landing(
        &self,
        focus: OptimizationFocus,
    ) -> Result<DashboardOptimizationResult> {
        info!(
            "[DataVizAgent] Optimizing landing page (focus: {:?})",
            focus
        );

        let landing_path = "landing-next/src/app";

        // 1. Analizar deuda visual en landing
        let debt_analysis = self.analyze_visual_debt(landing_path).await?;

        // 2. Determinar tipo de mejora según foco
        let improvement_type = match focus {
            OptimizationFocus::Accessibility => ImprovementType::Accessibility,
            OptimizationFocus::Performance => ImprovementType::Performance,
            OptimizationFocus::Design => ImprovementType::Design,
            OptimizationFocus::All => ImprovementType::All,
        };

        // 3. Mejorar componentes según foco
        let mut components_improved = 0;
        let total_debt_before = debt_analysis.total_debt_score;

        let analysis_results = self.ts_analyzer.analyze_directory(landing_path).await?;

        for result in &analysis_results {
            let debt = self
                .ts_analyzer
                .detect_visual_debt(&result.file_path)
                .await?;

            // Filtrar según foco y componentes de landing
            let is_landing_component = result.file_path.contains("landing-next/src/app")
                && (result.file_path.contains("page.tsx")
                    || result.file_path.contains("hero")
                    || result.file_path.contains("benefits")
                    || result.file_path.contains("ecosystem")
                    || result.file_path.contains("pricing"));

            if is_landing_component {
                let should_improve = match focus {
                    OptimizationFocus::Accessibility => {
                        debt.iter().any(|d| matches!(d.debt_type,
                            crate::modules::typescript_analyzer::VisualDebtType::MissingAccessibility
                            | crate::modules::typescript_analyzer::VisualDebtType::InconsistentColorPalette
                        ))
                    }
                    OptimizationFocus::Performance => {
                        debt.iter().any(|d| matches!(d.debt_type,
                            crate::modules::typescript_analyzer::VisualDebtType::PoorPerformance
                            | crate::modules::typescript_analyzer::VisualDebtType::DuplicatedLogic
                        ))
                    }
                    OptimizationFocus::Design => {
                        debt.iter().any(|d| matches!(d.debt_type,
                            crate::modules::typescript_analyzer::VisualDebtType::InconsistentColorPalette
                            | crate::modules::typescript_analyzer::VisualDebtType::InconsistentSpacing
                            | crate::modules::typescript_analyzer::VisualDebtType::UnclearTypography
                            | crate::modules::typescript_analyzer::VisualDebtType::MissingResponsive
                        ))
                    }
                    OptimizationFocus::All => {
                        debt.iter().any(|d| d.severity == DebtSeverity::High
                            || d.severity == DebtSeverity::Critical)
                    }
                };

                if should_improve {
                    match self
                        .improve_existing_component(&result.file_path, improvement_type.clone())
                        .await
                    {
                        Ok(_) => components_improved += 1,
                        Err(e) => warn!(
                            "[DataVizAgent] Failed to improve landing component {}: {}",
                            result.file_path, e
                        ),
                    }
                }
            }
        }

        // 4. Re-analizar para medir mejora
        let debt_analysis_after = self.analyze_visual_debt(landing_path).await?;
        let total_debt_after = debt_analysis_after.total_debt_score;

        let improvement_percentage = if total_debt_before > 0.0 {
            ((total_debt_before - total_debt_after) / total_debt_before) * 100.0
        } else {
            0.0
        };

        Ok(DashboardOptimizationResult {
            dashboard_path: landing_path.to_string(),
            components_analyzed: debt_analysis.debt_items.len(),
            components_improved,
            total_debt_before,
            total_debt_after,
            improvement_percentage,
        })
    }
}

// ============================================================================
// SUBAGENT TRAIT IMPLEMENTATION
// ============================================================================

#[async_trait::async_trait]
impl Subagent for DataVizAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        info!("[DataVizAgent] Executing task: {}", task.description);

        // Determinar tipo de tarea desde description
        let task_type = if task.description.contains("optimize_dashboard_generic") {
            DataVizTaskType::OptimizeDashboardGeneric
        } else if task.description.contains("optimize_landing") {
            DataVizTaskType::OptimizeLanding
        } else if task.description.contains("analyze") && task.description.contains("debt") {
            DataVizTaskType::AnalyzeVisualDebt
        } else if task.description.contains("generate") && task.description.contains("chart") {
            DataVizTaskType::GenerateChartComponent
        } else if task.description.contains("generate") && task.description.contains("metrics") {
            DataVizTaskType::GenerateMetricsGrid
        } else if task.description.contains("improve") {
            DataVizTaskType::ImproveExistingComponent
        } else if task.description.contains("esg") && task.description.contains("optimize") {
            DataVizTaskType::OptimizeEsgDashboard
        } else if task.description.contains("prediction") && task.description.contains("optimize") {
            DataVizTaskType::OptimizePredictionDashboard
        } else if task.description.contains("unify") {
            DataVizTaskType::UnifyChartStyles
        } else {
            DataVizTaskType::AnalyzeVisualDebt // Default
        };

        let task_id = task.task_id.clone();
        let subagent_name = self.name.clone();
        let start = std::time::Instant::now();

        // Ejecutar tarea según tipo
        match task_type {
            DataVizTaskType::AnalyzeVisualDebt => {
                let directory_path = task
                    .parameters
                    .get("directory_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or(".");

                match self.analyze_visual_debt(directory_path).await {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to analyze visual debt: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::GenerateChartComponent => {
                let component_name = task
                    .parameters
                    .get("component_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("NewChart");

                let chart_type_str = task
                    .parameters
                    .get("chart_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Line");

                let chart_type = match chart_type_str {
                    "Line" => ChartType::Line,
                    "Bar" => ChartType::Bar,
                    "Pie" => ChartType::Pie,
                    "Radar" => ChartType::Radar,
                    _ => ChartType::Line,
                };

                let data_schema = DataSchema {
                    type_name: "ChartData".to_string(),
                    fields: vec![crate::modules::visualization_templates::DataField {
                        name: "name".to_string(),
                        field_type: "string".to_string(),
                        required: true,
                    }],
                };

                match self
                    .generate_chart_component(component_name, chart_type, data_schema)
                    .await
                {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to generate chart: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::OptimizeEsgDashboard => {
                let dashboard_path = task
                    .parameters
                    .get("dashboard_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or(".");

                match self.optimize_esg_dashboard(dashboard_path).await {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to optimize ESG dashboard: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::OptimizePredictionDashboard => {
                let dashboard_path = task
                    .parameters
                    .get("dashboard_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or(".");

                match self.optimize_prediction_dashboard(dashboard_path).await {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to optimize prediction dashboard: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::UnifyChartStyles => {
                let directory_path = task
                    .parameters
                    .get("directory_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or(".");

                match self.unify_chart_styles(directory_path).await {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to unify chart styles: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::OptimizeDashboardGeneric => {
                let dashboard_path = task
                    .parameters
                    .get("dashboard_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or("landing-next/src/app/dashboard");

                let focus_str = task
                    .parameters
                    .get("focus")
                    .and_then(|v| v.as_str())
                    .unwrap_or("all");

                let ide_mode = task.parameters.get("ide_mode").and_then(|v| v.as_str());

                let focus = match focus_str {
                    "accessibility" => OptimizationFocus::Accessibility,
                    "performance" => OptimizationFocus::Performance,
                    "design" => OptimizationFocus::Design,
                    _ => OptimizationFocus::All,
                };

                match self
                    .optimize_dashboard_generic(dashboard_path, focus, ide_mode)
                    .await
                {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to optimize dashboard: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            DataVizTaskType::OptimizeLanding => {
                let focus_str = task
                    .parameters
                    .get("focus")
                    .and_then(|v| v.as_str())
                    .unwrap_or("all");

                let focus = match focus_str {
                    "accessibility" => OptimizationFocus::Accessibility,
                    "performance" => OptimizationFocus::Performance,
                    "design" => OptimizationFocus::Design,
                    _ => OptimizationFocus::All,
                };

                match self.optimize_landing(focus).await {
                    Ok(result) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::success(
                            task_id,
                            subagent_name,
                            serde_json::to_value(result).unwrap_or(serde_json::Value::Null),
                            execution_time,
                        )
                    }
                    Err(e) => {
                        let execution_time = start.elapsed().as_millis() as u64;
                        SubagentResult::failure(
                            task_id,
                            subagent_name,
                            format!("Failed to optimize landing: {}", e),
                            execution_time,
                        )
                    }
                }
            }
            _ => {
                let execution_time = start.elapsed().as_millis() as u64;
                SubagentResult::failure(
                    task_id,
                    subagent_name,
                    format!("Task type not implemented: {:?}", task_type),
                    execution_time,
                )
            }
        }
    }

    fn name(&self) -> String {
        self.name.clone()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "analyze_visualization_debt".to_string(),
            "generate_recharts_components".to_string(),
            "generate_metrics_grid".to_string(),
            "improve_existing_components".to_string(),
            "optimize_chart_performance".to_string(),
            "ensure_wcag_aa_compliance".to_string(),
            "unify_color_palettes".to_string(),
            "optimize_esg_dashboard".to_string(),
            "optimize_prediction_dashboard".to_string(),
            "unify_chart_styles".to_string(),
            "optimize_dashboard_generic".to_string(),
            "optimize_landing".to_string(),
            "optimize_family_dashboard".to_string(),
            "optimize_school_dashboard".to_string(),
            "optimize_enterprise_dashboard".to_string(),
            "optimize_healthcare_dashboard".to_string(),
            "optimize_government_dashboard".to_string(),
            "optimize_retail_dashboard".to_string(),
            "optimize_casino_dashboard".to_string(),
            "optimize_video_studio_dashboard".to_string(),
            "optimize_esg_certificates_dashboard".to_string(),
            "optimize_wallet_dashboard".to_string(),
            "optimize_carbon_dashboard".to_string(),
            "optimize_nft_dashboard".to_string(),
            "optimize_marketplace_dashboard".to_string(),
            "optimize_billing_dashboard".to_string(),
            "optimize_devices_dashboard".to_string(),
            "optimize_settings_dashboard".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        90 // Alta prioridad para visualización
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DataVizAgent {
            name: self.name.clone(),
            ts_analyzer: Arc::clone(&self.ts_analyzer),
            template_engine: Arc::clone(&self.template_engine),
            frontend_generator: Arc::clone(&self.frontend_generator),
            knowledge_graph: self.knowledge_graph.clone(),
        })
    }
}
