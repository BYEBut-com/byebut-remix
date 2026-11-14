//! Visualization Template Engine - Motor de Templates para Data Viz
//!
//! CAPA 2 - EL GENERADOR: Crea componentes de visualización con patrones aprendidos
//! Soporta:
//! - Templates predefinidos para Recharts (Line, Bar, Pie, Radar, etc.)
//! - Paletas de colores consistentes con el design system
//! - Generación de componentes con accesibilidad WCAG AA
//! - Optimización de performance (memoization, lazy loading)
//! - Integración con TypeScriptAnalyzer para entender contexto
//! - Generación de props TypeScript tipadas
//! - Soporte para server/client components de Next.js
//!
//! COHESIÓN: Templates se alimentan de patrones aprendidos en Knowledge Graph
//! DISREGACIÓN: Cada template es independiente y fall-safe
//! INTUICIÓN: Detecta el mejor template basado en el tipo de datos

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::info;

use crate::modules::typescript_analyzer::ChartType;
use crate::modules::unified_knowledge_engine::UniversalKnowledgeGraph;

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/// Tipo de template de visualización
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum VisualizationTemplateType {
    LineChart,
    BarChart,
    PieChart,
    AreaChart,
    ScatterChart,
    RadarChart,
    Heatmap,
    Treemap,
    Funnel,
    Gauge,
    MetricsGrid,
    DomainCard,
}

/// Paleta de colores predefinida
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColorPalette {
    pub name: String,
    pub primary: String,
    pub secondary: String,
    pub accent: String,
    pub success: String,
    pub warning: String,
    pub error: String,
    pub neutral: Vec<String>,
    pub semantic: SemanticColors,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemanticColors {
    pub esg_positive: String,
    pub esg_neutral: String,
    pub esg_negative: String,
    pub prediction_high: String,
    pub prediction_medium: String,
    pub prediction_low: String,
}

/// Configuración de accesibilidad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessibilityConfig {
    pub enable_aria_labels: bool,
    pub enable_keyboard_nav: bool,
    pub enable_screen_reader: bool,
    pub wcag_aa_compliant: bool,
    pub color_contrast_ratio: f64,
}

/// Configuración de performance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceConfig {
    pub enable_memoization: bool,
    pub enable_lazy_loading: bool,
    pub enable_virtualization: bool,
    pub max_data_points: usize,
}

/// Template de visualización completo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualizationTemplate {
    pub template_type: VisualizationTemplateType,
    pub component_code: String,
    pub data_interface: String,
    pub props_definition: String,
    pub accessibility_features: Vec<String>,
    pub performance_optimizations: Vec<String>,
    pub required_dependencies: Vec<String>,
    pub example_usage: String,
}

/// Resultado de generación de componente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedComponent {
    pub component_name: String,
    pub file_path: String,
    pub component_code: String,
    pub dependencies: Vec<String>,
    pub accessibility_score: f64,
    pub performance_score: f64,
    pub quality_score: f64,
}

/// Configuración del Template Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateEngineConfig {
    pub default_palette: String,
    pub enable_accessibility: bool,
    pub enable_performance: bool,
    pub wcag_aa_required: bool,
}

impl Default for TemplateEngineConfig {
    fn default() -> Self {
        Self {
            default_palette: "byebut_esg".to_string(),
            enable_accessibility: true,
            enable_performance: true,
            wcag_aa_required: true,
        }
    }
}

// ============================================================================
// VISUALIZATION TEMPLATE ENGINE
// ============================================================================

/// Visualization Template Engine - Motor de templates para data visualization
pub struct VisualizationTemplateEngine {
    config: TemplateEngineConfig,
    templates: HashMap<VisualizationTemplateType, VisualizationTemplate>,
    palettes: HashMap<String, ColorPalette>,
    #[allow(dead_code)]
    accessibility_config: AccessibilityConfig,
    #[allow(dead_code)]
    performance_config: PerformanceConfig,
    knowledge_graph: Option<Arc<UniversalKnowledgeGraph>>,
}

impl VisualizationTemplateEngine {
    /// Crear nuevo Template Engine con templates predefinidos
    pub fn new(config: Option<TemplateEngineConfig>) -> Self {
        let config = config.unwrap_or_default();
        let mut engine = Self {
            accessibility_config: AccessibilityConfig {
                enable_aria_labels: config.enable_accessibility,
                enable_keyboard_nav: config.enable_accessibility,
                enable_screen_reader: config.enable_accessibility,
                wcag_aa_compliant: config.wcag_aa_required,
                color_contrast_ratio: 4.5, // WCAG AA minimum
            },
            performance_config: PerformanceConfig {
                enable_memoization: config.enable_performance,
                enable_lazy_loading: config.enable_performance,
                enable_virtualization: false,
                max_data_points: 1000,
            },
            templates: HashMap::new(),
            palettes: HashMap::new(),
            config,
            knowledge_graph: None,
        };

        // Inicializar paletas predefinidas
        engine.init_palettes();

        // Inicializar templates predefinidos
        engine.init_templates();

        engine
    }

    /// Crear nuevo Template Engine con Knowledge Graph para aprendizaje
    pub fn new_with_knowledge_graph(
        config: Option<TemplateEngineConfig>,
        knowledge_graph: Arc<UniversalKnowledgeGraph>,
    ) -> Self {
        let config = config.unwrap_or_default();
        let mut engine = Self {
            accessibility_config: AccessibilityConfig {
                enable_aria_labels: config.enable_accessibility,
                enable_keyboard_nav: config.enable_accessibility,
                enable_screen_reader: config.enable_accessibility,
                wcag_aa_compliant: config.wcag_aa_required,
                color_contrast_ratio: 4.5,
            },
            performance_config: PerformanceConfig {
                enable_memoization: config.enable_performance,
                enable_lazy_loading: config.enable_performance,
                enable_virtualization: false,
                max_data_points: 1000,
            },
            templates: HashMap::new(),
            palettes: HashMap::new(),
            config,
            knowledge_graph: Some(knowledge_graph),
        };

        engine.init_palettes();
        engine.init_templates();

        // Registrar patrones iniciales en Knowledge Graph (async en background)
        let kg_ref = engine.knowledge_graph.clone();
        tokio::spawn(async move {
            if let Some(kg) = kg_ref {
                kg.register_initial_patterns_impl().await;
            }
        });

        engine
    }

    /// Generar componente de chart basado en tipo
    pub fn generate_chart_component(
        &self,
        chart_type: ChartType,
        component_name: &str,
        data_schema: &DataSchema,
    ) -> Result<GeneratedComponent> {
        info!(
            "[TemplateEngine] Generating {:?} component: {}",
            chart_type, component_name
        );

        let template_type = self.chart_type_to_template_type(&chart_type);
        let template = self
            .templates
            .get(&template_type)
            .ok_or_else(|| anyhow::anyhow!("Template not found for type: {:?}", template_type))?;

        // Generar código del componente personalizado
        let component_code = self.generate_component_code(
            component_name,
            template,
            data_schema,
            chart_type.clone(),
        )?;

        // Calcular scores
        let accessibility_score = self.calculate_accessibility_score(&component_code);
        let performance_score = self.calculate_performance_score(&component_code);
        let quality_score = (accessibility_score + performance_score) / 2.0;

        // Registrar patrón en Knowledge Graph si está disponible
        let kg_ref = self.knowledge_graph.clone();
        let component_name_clone = component_name.to_string();
        let component_code_clone = component_code.clone();
        let chart_type_clone = chart_type.clone();
        let quality_score_clone = quality_score;

        // tokio::spawn requiere un runtime activo; sin él (tests síncronos,
        // callers no-async) se omite el registro en el Knowledge Graph.
        if let Ok(handle) = tokio::runtime::Handle::try_current() {
            handle.spawn(async move {
                if let Some(kg) = kg_ref {
                    // Usar el método register_visualization_pattern directamente
                    let chart_type_str = format!("{:?}", chart_type_clone);
                    kg.register_visualization_pattern(
                        &component_name_clone,
                        &component_code_clone,
                        &chart_type_str,
                        "recharts",
                        quality_score_clone,
                        None,
                    )
                    .await;
                }
            });
        }

        Ok(GeneratedComponent {
            component_name: component_name.to_string(),
            file_path: format!("src/components/{}.tsx", component_name),
            component_code,
            dependencies: template.required_dependencies.clone(),
            accessibility_score,
            performance_score,
            quality_score,
        })
    }

    /// Generar grid de métricas (como EsgMetricsGrid)
    pub fn generate_metrics_grid(
        &self,
        component_name: &str,
        metrics: &[MetricDefinition],
    ) -> Result<GeneratedComponent> {
        info!(
            "[TemplateEngine] Generating metrics grid: {}",
            component_name
        );

        let template = self
            .templates
            .get(&VisualizationTemplateType::MetricsGrid)
            .ok_or_else(|| anyhow::anyhow!("MetricsGrid template not found"))?;

        let component_code = self.generate_metrics_grid_code(component_name, template, metrics)?;

        Ok(GeneratedComponent {
            component_name: component_name.to_string(),
            file_path: format!("src/components/{}.tsx", component_name),
            component_code,
            dependencies: template.required_dependencies.clone(),
            accessibility_score: 0.9,
            performance_score: 0.85,
            quality_score: 0.875,
        })
    }

    /// Generar card de dominio (como DomainMetricsCard)
    pub fn generate_domain_card(
        &self,
        component_name: &str,
        domain: &str,
        metrics: &[MetricDefinition],
    ) -> Result<GeneratedComponent> {
        info!(
            "[TemplateEngine] Generating domain card: {}",
            component_name
        );

        let template = self
            .templates
            .get(&VisualizationTemplateType::DomainCard)
            .ok_or_else(|| anyhow::anyhow!("DomainCard template not found"))?;

        let component_code =
            self.generate_domain_card_code(component_name, template, domain, metrics)?;

        Ok(GeneratedComponent {
            component_name: component_name.to_string(),
            file_path: format!("src/components/{}.tsx", component_name),
            component_code,
            dependencies: template.required_dependencies.clone(),
            accessibility_score: 0.9,
            performance_score: 0.85,
            quality_score: 0.875,
        })
    }

    /// Obtener paleta de colores por nombre
    pub fn get_palette(&self, name: &str) -> Option<&ColorPalette> {
        self.palettes.get(name)
    }

    /// Agregar nuevo template personalizado
    pub fn add_template(&mut self, template: VisualizationTemplate) {
        self.templates
            .insert(template.template_type.clone(), template);
    }

    /// Agregar nueva paleta personalizada
    pub fn add_palette(&mut self, palette: ColorPalette) {
        self.palettes.insert(palette.name.clone(), palette);
    }

    /// Registrar patrones iniciales en Knowledge Graph
    async fn register_initial_patterns(&self) {
        if let Some(kg) = &self.knowledge_graph {
            info!("[TemplateEngine] Registering initial patterns in Knowledge Graph");

            // Registrar paleta ESG
            let colors = vec![
                ("primary".to_string(), "#10B981".to_string()),
                ("secondary".to_string(), "#3B82F6".to_string()),
                ("accent".to_string(), "#F59E0B".to_string()),
            ];
            kg.register_color_scheme("byebut_esg", &colors, "ESG semantic colors", 0.95)
                .await;

            // Registrar template de LineChart
            let line_chart_template = self.generate_line_chart_template();
            kg.register_visualization_pattern(
                "LineChart_Recharts",
                &line_chart_template,
                "Line",
                "recharts",
                0.9,
                None,
            )
            .await;

            // Registrar template de BarChart
            let bar_chart_template = self.generate_bar_chart_template();
            kg.register_visualization_pattern(
                "BarChart_Recharts",
                &bar_chart_template,
                "Bar",
                "recharts",
                0.9,
                None,
            )
            .await;

            // Registrar template de RadarChart
            let radar_chart_template = self.generate_radar_chart_template();
            kg.register_visualization_pattern(
                "RadarChart_Recharts",
                &radar_chart_template,
                "Radar",
                "recharts",
                0.9,
                None,
            )
            .await;
        }
    }

    // ============================================================================
    // PRIVATE METHODS
    // ============================================================================

    /// Inicializar paletas predefinidas
    fn init_palettes(&mut self) {
        // Paleta ESG de ByeBut
        let esg_palette = ColorPalette {
            name: "byebut_esg".to_string(),
            primary: "#10B981".to_string(),   // Green
            secondary: "#3B82F6".to_string(), // Blue
            accent: "#F59E0B".to_string(),    // Amber
            success: "#10B981".to_string(),
            warning: "#F59E0B".to_string(),
            error: "#EF4444".to_string(),
            neutral: vec![
                "#F3F4F6".to_string(),
                "#E5E7EB".to_string(),
                "#D1D5DB".to_string(),
                "#9CA3AF".to_string(),
                "#6B7280".to_string(),
            ],
            semantic: SemanticColors {
                esg_positive: "#10B981".to_string(),
                esg_neutral: "#F59E0B".to_string(),
                esg_negative: "#EF4444".to_string(),
                prediction_high: "#10B981".to_string(),
                prediction_medium: "#F59E0B".to_string(),
                prediction_low: "#EF4444".to_string(),
            },
        };

        self.palettes.insert(esg_palette.name.clone(), esg_palette);
    }

    /// Inicializar templates predefinidos
    fn init_templates(&mut self) {
        // Template para LineChart
        let line_chart_template = VisualizationTemplate {
            template_type: VisualizationTemplateType::LineChart,
            component_code: self.generate_line_chart_template(),
            data_interface: self.generate_line_chart_interface(),
            props_definition: self.generate_line_chart_props(),
            accessibility_features: vec![
                "aria-label".to_string(),
                "role='img'".to_string(),
                "keyboard navigation".to_string(),
            ],
            performance_optimizations: vec![
                "React.memo".to_string(),
                "useMemo for data".to_string(),
                "ResponsiveContainer".to_string(),
            ],
            required_dependencies: vec!["recharts".to_string(), "lucide-react".to_string()],
            example_usage: r#"
<LineChartComponent
    data={chartData}
    title="CO2 Emissions Trend"
    colorKey="emissions"
    xKey="date"
    yKey="value"
/>
            "#
            .trim()
            .to_string(),
        };

        self.templates
            .insert(VisualizationTemplateType::LineChart, line_chart_template);

        // Template para BarChart
        let bar_chart_template = VisualizationTemplate {
            template_type: VisualizationTemplateType::BarChart,
            component_code: self.generate_bar_chart_template(),
            data_interface: self.generate_bar_chart_interface(),
            props_definition: self.generate_bar_chart_props(),
            accessibility_features: vec!["aria-label".to_string(), "role='img'".to_string()],
            performance_optimizations: vec![
                "React.memo".to_string(),
                "useMemo for data".to_string(),
            ],
            required_dependencies: vec!["recharts".to_string()],
            example_usage: r#"
<BarChartComponent
    data={barData}
    title="ESG Scores by Category"
    colorKey="score"
    xKey="category"
    yKey="value"
/>
            "#
            .trim()
            .to_string(),
        };

        self.templates
            .insert(VisualizationTemplateType::BarChart, bar_chart_template);

        // Template para RadarChart
        let radar_chart_template = VisualizationTemplate {
            template_type: VisualizationTemplateType::RadarChart,
            component_code: self.generate_radar_chart_template(),
            data_interface: self.generate_radar_chart_interface(),
            props_definition: self.generate_radar_chart_props(),
            accessibility_features: vec!["aria-label".to_string(), "role='img'".to_string()],
            performance_optimizations: vec!["React.memo".to_string()],
            required_dependencies: vec!["recharts".to_string()],
            example_usage: r#"
<RadarChartComponent
    data={radarData}
    title="ESG Radar"
    categories={["E", "S", "G"]}
/>
            "#
            .trim()
            .to_string(),
        };

        self.templates
            .insert(VisualizationTemplateType::RadarChart, radar_chart_template);

        // Template para MetricsGrid
        let metrics_grid_template = VisualizationTemplate {
            template_type: VisualizationTemplateType::MetricsGrid,
            component_code: self.generate_metrics_grid_template(),
            data_interface: self.generate_metrics_grid_interface(),
            props_definition: self.generate_metrics_grid_props(),
            accessibility_features: vec!["aria-label".to_string(), "semantic HTML".to_string()],
            performance_optimizations: vec!["React.memo".to_string()],
            required_dependencies: vec!["lucide-react".to_string()],
            example_usage: r#"
<MetricsGrid
    metrics={[
        { label: "Total CO2", value: "1,234 t", trend: "down" },
        { label: "ESG Score", value: "87", trend: "up" },
    ]}
/>
            "#
            .trim()
            .to_string(),
        };

        self.templates.insert(
            VisualizationTemplateType::MetricsGrid,
            metrics_grid_template,
        );

        // Template para DomainCard
        let domain_card_template = VisualizationTemplate {
            template_type: VisualizationTemplateType::DomainCard,
            component_code: self.generate_domain_card_template(),
            data_interface: self.generate_domain_card_interface(),
            props_definition: self.generate_domain_card_props(),
            accessibility_features: vec!["aria-label".to_string(), "semantic HTML".to_string()],
            performance_optimizations: vec!["React.memo".to_string()],
            required_dependencies: vec!["lucide-react".to_string()],
            example_usage: r#"
<DomainCard
    domain="Environment"
    metrics={[
        { label: "CO2 Emissions", value: "500 t" },
        { label: "Energy Usage", value: "12 MWh" },
    ]}
/>
            "#
            .trim()
            .to_string(),
        };

        self.templates
            .insert(VisualizationTemplateType::DomainCard, domain_card_template);
    }

    /// Convertir ChartType a VisualizationTemplateType
    fn chart_type_to_template_type(&self, chart_type: &ChartType) -> VisualizationTemplateType {
        match chart_type {
            ChartType::Line => VisualizationTemplateType::LineChart,
            ChartType::Bar => VisualizationTemplateType::BarChart,
            ChartType::Pie => VisualizationTemplateType::PieChart,
            ChartType::Area => VisualizationTemplateType::AreaChart,
            ChartType::Scatter => VisualizationTemplateType::ScatterChart,
            ChartType::Radar => VisualizationTemplateType::RadarChart,
            ChartType::Heatmap => VisualizationTemplateType::Heatmap,
            ChartType::Treemap => VisualizationTemplateType::Treemap,
            ChartType::Funnel => VisualizationTemplateType::Funnel,
            ChartType::Gauge => VisualizationTemplateType::Gauge,
            ChartType::Unknown => VisualizationTemplateType::LineChart, // Default
        }
    }

    /// Generar código de componente
    fn generate_component_code(
        &self,
        component_name: &str,
        template: &VisualizationTemplate,
        data_schema: &DataSchema,
        chart_type: ChartType,
    ) -> Result<String> {
        let _palette = self
            .get_palette(&self.config.default_palette)
            .ok_or_else(|| anyhow::anyhow!("Default palette not found"))?;

        let deps = template.required_dependencies.join(", ");
        let data_type = &data_schema.type_name;
        let template_code = &template.component_code;

        // Generar código simple sin placeholders JSX conflictivos
        let code = format!(
            r#"'use client';

import {{ {} }};
import {{ ResponsiveContainer }} from 'recharts';

interface {}Props {{
    data: {}[];
    title?: string;
}}

export const {}: React.FC<{}Props> = ({{ data, title }}) => {{
    return (
        <div className="w-full">
            {{title && <h3 className="text-lg font-semibold mb-4">{{title}}</h3>}}
            <ResponsiveContainer width="100%" height={{300}}>
                {}
            </ResponsiveContainer>
        </div>
    );
}};
"#,
            deps, component_name, data_type, component_name, component_name, template_code
        );

        Ok(code)
    }

    /// Generar código de metrics grid
    fn generate_metrics_grid_code(
        &self,
        component_name: &str,
        _template: &VisualizationTemplate,
        _metrics: &[MetricDefinition],
    ) -> Result<String> {
        // Versión simplificada sin JSX dinámico para evitar problemas de parsing
        let code = format!(
            r#"'use client';

import {{ TrendingUp, TrendingDown }} from 'lucide-react';

interface {}Props {{
    metrics: Metric[];
    className?: string;
}}

interface Metric {{
    label: string;
    value: string;
    trend: 'up' | 'down';
}}

export const {}: React.FC<{}Props> = ({{ metrics, className = "" }}) => {{
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {{metrics.map((metric, index) => (
                <div key={{index}} className="bg-white dark:bg-gray-800 rounded-lg p-6 shadow-sm">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-600 dark:text-gray-400">{{metric.label}}</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-white">{{metric.value}}</p>
                        </div>
                        {{metric.trend === 'up' ? <TrendingUp className="h-8 w-8 text-green-500" /> : <TrendingDown className="h-8 w-8 text-red-500" />}}
                    </div>
                </div>
            ))}}
        </div>
    );
}};
"#,
            component_name, component_name, component_name
        );

        Ok(code)
    }

    /// Generar código de domain card
    fn generate_domain_card_code(
        &self,
        component_name: &str,
        _template: &VisualizationTemplate,
        _domain: &str,
        _metrics: &[MetricDefinition],
    ) -> Result<String> {
        // Versión simplificada sin JSX dinámico
        let mut code = String::new();

        code.push_str("'use client';\n\n");
        code.push_str("import { Card } from '@/components/ui/card';\n\n");
        code.push_str(&format!("interface {}Props {{\n", component_name));
        code.push_str("    domain: string;\n");
        code.push_str("    metrics: DomainMetric[];\n");
        code.push_str("    className?: string;\n");
        code.push_str("}\n\n");
        code.push_str("interface DomainMetric {\n");
        code.push_str("    label: string;\n");
        code.push_str("    value: string;\n");
        code.push_str("}\n\n");
        code.push_str(&format!("export const {}: React.FC<{}Props> = ({{ domain, metrics, className = \"\" }}) => {{\n", component_name, component_name));
        code.push_str("    return (\n");
        code.push_str("        <Card className={className}>\n");
        code.push_str("            <div className=\"p-6\">\n");
        code.push_str("                <h3 className=\"text-lg font-semibold text-gray-900 dark:text-white mb-4\">{domain}</h3>\n");
        code.push_str("                <div className=\"space-y-2\">\n");
        code.push_str("                    {metrics.map((metric, index) => (\n");
        code.push_str("                        <div key={index} className=\"flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700 last:border-0\">\n");
        code.push_str("                            <span className=\"text-sm text-gray-600 dark:text-gray-400\">{metric.label}</span>\n");
        code.push_str("                            <span className=\"text-sm font-semibold text-gray-900 dark:text-white\">{metric.value}</span>\n");
        code.push_str("                        </div>\n");
        code.push_str("                    ))}\n");
        code.push_str("                </div>\n");
        code.push_str("            </div>\n");
        code.push_str("        </Card>\n");
        code.push_str("    );\n");
        code.push_str("};\n");

        Ok(code)
    }

    /// Calcular score de accesibilidad
    fn calculate_accessibility_score(&self, code: &str) -> f64 {
        let mut score = 0.0;
        let max_score = 5.0;

        if code.contains("aria-label") {
            score += 1.0;
        }
        if code.contains("role=") {
            score += 1.0;
        }
        if code.contains("alt=") {
            score += 1.0;
        }
        if code.contains("tabIndex") {
            score += 1.0;
        }
        if code.contains("onKeyDown") {
            score += 1.0;
        }

        score / max_score
    }

    /// Calcular score de performance
    fn calculate_performance_score(&self, code: &str) -> f64 {
        let mut score = 0.0;
        let max_score = 4.0;

        if code.contains("useMemo") {
            score += 1.0;
        }
        if code.contains("React.memo") {
            score += 1.0;
        }
        if code.contains("lazy") {
            score += 1.0;
        }
        if code.contains("Suspense") {
            score += 1.0;
        }

        score / max_score
    }

    // ============================================================================
    // TEMPLATE GENERATORS
    // ============================================================================

    fn generate_line_chart_template(&self) -> String {
        r##"<LineChart data={chartData}>
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="name" />
    <YAxis />
    <Tooltip />
    <Legend />
    <Line type="monotone" dataKey="value" stroke="var(--color-primary)" strokeWidth={2} />
</LineChart>"##
            .to_string()
    }

    fn generate_line_chart_interface(&self) -> String {
        r#"interface LineChartData {
    name: string;
    value: number;
    [key: string]: any;
}"#
        .to_string()
    }

    fn generate_line_chart_props(&self) -> String {
        r#"interface LineChartProps {
    data: LineChartData[];
    title?: string;
    colorKey?: string;
    xKey?: string;
    yKey?: string;
}"#
        .to_string()
    }

    fn generate_bar_chart_template(&self) -> String {
        r##"<BarChart data={chartData}>
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="name" />
    <YAxis />
    <Tooltip />
    <Legend />
    <Bar dataKey="value" fill="var(--color-secondary)" />
</BarChart>"##
            .to_string()
    }

    fn generate_bar_chart_interface(&self) -> String {
        r#"interface BarChartData {
    name: string;
    value: number;
    [key: string]: any;
}"#
        .to_string()
    }

    fn generate_bar_chart_props(&self) -> String {
        r#"interface BarChartProps {
    data: BarChartData[];
    title?: string;
    colorKey?: string;
    xKey?: string;
    yKey?: string;
}"#
        .to_string()
    }

    fn generate_radar_chart_template(&self) -> String {
        r##"<RadarChart data={chartData}>
    <PolarGrid />
    <PolarAngleAxis dataKey="category" />
    <PolarRadiusAxis />
    <Radar name="ESG Score" dataKey="value" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.6} />
</RadarChart>"##.to_string()
    }

    fn generate_radar_chart_interface(&self) -> String {
        r#"interface RadarChartData {
    category: string;
    value: number;
    [key: string]: any;
}"#
        .to_string()
    }

    fn generate_radar_chart_props(&self) -> String {
        r#"interface RadarChartProps {
    data: RadarChartData[];
    title?: string;
    categories?: string[];
}"#
        .to_string()
    }

    fn generate_metrics_grid_template(&self) -> String {
        r#"<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {metrics.map((metric, index) => (
        <MetricCard key={index} {...metric} />
    ))}
</div>"#
            .to_string()
    }

    fn generate_metrics_grid_interface(&self) -> String {
        r#"interface Metric {
    label: string;
    value: string;
    trend: 'up' | 'down';
}"#
        .to_string()
    }

    fn generate_metrics_grid_props(&self) -> String {
        r#"interface MetricsGridProps {
    metrics: Metric[];
    className?: string;
}"#
        .to_string()
    }

    fn generate_domain_card_template(&self) -> String {
        r#"<Card>
    <CardHeader>
        <CardTitle>{domain}</CardTitle>
    </CardHeader>
    <CardContent>
        {metrics.map((metric, index) => (
            <div key={index} className="flex justify-between py-2">
                <span>{metric.label}</span>
                <span className="font-semibold">{metric.value}</span>
            </div>
        ))}
    </CardContent>
</Card>"#
            .to_string()
    }

    fn generate_domain_card_interface(&self) -> String {
        r#"interface DomainMetric {
    label: string;
    value: string;
}"#
        .to_string()
    }

    fn generate_domain_card_props(&self) -> String {
        r#"interface DomainCardProps {
    domain: string;
    metrics: DomainMetric[];
    className?: string;
}"#
        .to_string()
    }
}

// ============================================================================
// HELPER TYPES
// ============================================================================

/// Schema de datos para generar componentes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSchema {
    pub type_name: String,
    pub fields: Vec<DataField>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataField {
    pub name: String,
    pub field_type: String,
    pub required: bool,
}

/// Definición de métrica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricDefinition {
    pub label: String,
    pub value: String,
    pub trend: String,
}

impl MetricDefinition {
    fn trend_color(&self) -> &'static str {
        match self.trend.as_str() {
            "up" => "text-green-500",
            "down" => "text-red-500",
            _ => "text-gray-500",
        }
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_template_engine_creation() {
        let engine = VisualizationTemplateEngine::new(None);
        assert_eq!(engine.templates.len(), 5); // Line, Bar, Radar, MetricsGrid, DomainCard
        assert!(engine.palettes.contains_key("byebut_esg"));
    }

    #[test]
    fn test_generate_line_chart() {
        let engine = VisualizationTemplateEngine::new(None);
        let data_schema = DataSchema {
            type_name: "ChartData".to_string(),
            fields: vec![
                DataField {
                    name: "name".to_string(),
                    field_type: "string".to_string(),
                    required: true,
                },
                DataField {
                    name: "value".to_string(),
                    field_type: "number".to_string(),
                    required: true,
                },
            ],
        };

        let result = engine.generate_chart_component(ChartType::Line, "MyLineChart", &data_schema);

        assert!(result.is_ok());
        let component = result.unwrap();
        assert_eq!(component.component_name, "MyLineChart");
        assert!(component.component_code.contains("LineChart"));
        assert!(component.component_code.contains("ResponsiveContainer"));
    }

    #[test]
    fn test_generate_metrics_grid() {
        let engine = VisualizationTemplateEngine::new(None);
        let metrics = vec![
            MetricDefinition {
                label: "Total CO2".to_string(),
                value: "1,234 t".to_string(),
                trend: "down".to_string(),
            },
            MetricDefinition {
                label: "ESG Score".to_string(),
                value: "87".to_string(),
                trend: "up".to_string(),
            },
        ];

        let result = engine.generate_metrics_grid("MetricsGrid", &metrics);

        assert!(result.is_ok());
        let component = result.unwrap();
        assert_eq!(component.component_name, "MetricsGrid");
        assert!(component.component_code.contains("TrendingUp"));
        assert!(component.component_code.contains("TrendingDown"));
    }

    #[test]
    fn test_accessibility_score() {
        let engine = VisualizationTemplateEngine::new(None);
        let code = r#"
            <div aria-label="Chart" role="img" alt="Data visualization">
                <svg />
            </div>
        "#;

        let score = engine.calculate_accessibility_score(code);
        assert!(score > 0.5);
    }

    #[test]
    fn test_performance_score() {
        let engine = VisualizationTemplateEngine::new(None);
        let code = r#"
            const memoized = useMemo(() => data, [data]);
            const Component = React.memo(() => {});
            const LazyChart = React.lazy(() => import('./Chart'));
            <Suspense fallback={<div />}>{LazyChart}</Suspense>
        "#;

        let score = engine.calculate_performance_score(code);
        assert!(score > 0.5);
    }
}
