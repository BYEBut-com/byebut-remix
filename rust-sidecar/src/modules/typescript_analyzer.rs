//! TypeScript Analyzer - Análisis profundo de Next.js/TypeScript/React
//!
//! CAPA 1 - EL ANALIZADOR: Entiende el código frontend antes de modificarlo
//! Soporta:
//! - Parseo con regex avanzado (evita dependencias SWC complejas)
//! - Detección de componentes React (function/class)
//! - Análisis de hooks (useState, useEffect, useMemo, useCallback, custom hooks)
//! - Análisis de props e interfaces TypeScript
//! - Detección de librerías de visualización (recharts, d3, chart.js)
//! - Extracción de patrones de visualización
//! - Análisis de dependencias y imports
//! - Detección de debt visual (inconsistencias, malas prácticas)
//!
//! COHESIÓN: Se conecta con CohesionBridge para registrar patrones aprendidos
//! DISREGACIÓN: Parseo es fail-safe, errores no rompen el análisis
//! INTUICIÓN: Detecta patrones que no son obvios en el código fuente

use anyhow::Result;
use chrono::{DateTime, Utc};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use tracing::{info, warn};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/// Tipo de componente React detectado
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ReactComponentType {
    FunctionComponent,
    ClassComponent,
    ServerComponent, // Next.js server component
    ClientComponent, // Next.js client component
    Unknown,
}

/// Hook de React detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReactHook {
    pub name: String,
    pub line_number: usize,
    pub arguments: Vec<String>,
    pub has_dependency_array: bool,
    pub dependencies: Vec<String>,
}

/// Prop de componente React
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReactProp {
    pub name: String,
    pub type_name: String,
    pub is_optional: bool,
    pub has_default: bool,
}

/// Import de librería detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportDeclaration {
    pub source: String,
    pub imported_names: Vec<String>,
    pub is_default: bool,
    pub is_named: bool,
    pub is_type_only: bool,
}

/// Librería de visualización detectada
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VisualizationLibrary {
    Recharts,
    D3,
    ChartJs,
    Plotly,
    Nivo,
    Victory,
    Visx,
    None,
}

/// Tipo de chart detectado
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ChartType {
    Line,
    Bar,
    Pie,
    Area,
    Scatter,
    Radar,
    Heatmap,
    Treemap,
    Funnel,
    Gauge,
    Unknown,
}

/// Componente de chart detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChartComponent {
    pub component_name: String,
    pub chart_type: ChartType,
    pub library: VisualizationLibrary,
    pub line_number: usize,
    pub data_prop_name: Option<String>,
    pub uses_custom_theme: bool,
    pub has_responsive: bool,
    pub has_accessibility: bool,
}

/// Resultado completo del análisis de un archivo TypeScript
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypeScriptAnalysisResult {
    pub file_path: String,
    pub is_react_component: bool,
    pub component_type: ReactComponentType,
    pub component_name: Option<String>,
    pub hooks: Vec<ReactHook>,
    pub props: Vec<ReactProp>,
    pub imports: Vec<ImportDeclaration>,
    pub visualization_library: VisualizationLibrary,
    pub chart_components: Vec<ChartComponent>,
    pub has_tsx_extension: bool,
    pub lines_of_code: usize,
    pub complexity_score: f64,
    pub analysis_timestamp: DateTime<Utc>,
}

/// Debt visual detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualDebt {
    pub debt_type: VisualDebtType,
    pub description: String,
    pub severity: DebtSeverity,
    pub line_number: Option<usize>,
    pub suggestion: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VisualDebtType {
    InconsistentColorPalette,
    MissingAccessibility,
    HardcodedValues,
    PoorPerformance,
    DuplicatedLogic,
    UnclearTypography,
    MissingResponsive,
    InconsistentSpacing,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DebtSeverity {
    Low,
    Medium,
    High,
    Critical,
}

/// Configuración del TypeScriptAnalyzer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypeScriptAnalyzerConfig {
    pub enable_hook_analysis: bool,
    pub enable_prop_analysis: bool,
    pub enable_chart_detection: bool,
    pub enable_debt_detection: bool,
    pub max_file_size_mb: usize,
}

impl Default for TypeScriptAnalyzerConfig {
    fn default() -> Self {
        Self {
            enable_hook_analysis: true,
            enable_prop_analysis: true,
            enable_chart_detection: true,
            enable_debt_detection: true,
            max_file_size_mb: 5,
        }
    }
}

// ============================================================================
// TYPESCRIPT ANALYZER
// ============================================================================

/// TypeScript Analyzer - Analizador profundo de código TypeScript/React
pub struct TypeScriptAnalyzer {
    config: TypeScriptAnalyzerConfig,
    // Regex patterns compilados
    hook_pattern: Regex,
    component_pattern: Regex,
    import_pattern: Regex,
    interface_pattern: Regex,
    recharts_pattern: Regex,
    d3_pattern: Regex,
    chartjs_pattern: Regex,
    hex_color_pattern: Regex,
    rgb_color_pattern: Regex,
    font_size_pattern: Regex,
}

impl TypeScriptAnalyzer {
    /// Crear nuevo TypeScriptAnalyzer
    pub fn new(config: Option<TypeScriptAnalyzerConfig>) -> Self {
        let config = config.unwrap_or_default();

        // Compilar regex patterns
        let hook_pattern = Regex::new(r"use(State|Effect|Memo|Callback|Ref|Context|Reducer|ImperativeHandle|LayoutEffect|SyncExternalStore|Transition|Id|Deferred|Form|ActionState|Optimistic|SearchParams|Params|Router|Pathname|SearchParams)\(").unwrap();
        let component_pattern = Regex::new(r"(?:export\s+)?(?:default\s+)?(?:const|function)\s+(\w+)(?::\s+\w+)?\s*=\s*(?:\(\{[^}]*\}\)|\(\w+\))\s*=>|export\s+(?:default\s+)?(?:function|class)\s+(\w+)").unwrap();
        // import_pattern: grupo 1 = keyword `type`, 2 = named {..}, 3 = default,
        // 4 = source. Soporta `import type { X } from '...'` y default+named.
        let import_pattern = Regex::new(r#"import\s+(type\s+)?(?:\{([^}]+)\}|(\w+)(?:\s*,\s*\{[^}]*\})?)\s+from\s+['"]([^'"]+)['"]"#).unwrap();
        let interface_pattern = Regex::new(r"interface\s+(\w*Props?)\s*\{([^}]+)\}").unwrap();
        // Los patrones se aplican sobre import.source (el specifier pelado,
        // p.ej. "recharts"), no sobre la línea completa del import.
        let recharts_pattern = Regex::new(r"^recharts($|[-/])").unwrap();
        let d3_pattern = Regex::new(r"^d3($|[-/])").unwrap();
        let chartjs_pattern = Regex::new(r"^chart\.js($|[-/])").unwrap();
        let hex_color_pattern = Regex::new(r"#[0-9a-fA-F]{6}").unwrap();
        let rgb_color_pattern = Regex::new(r"rgb\(\d+,\s*\d+,\s*\d+\)").unwrap();
        let font_size_pattern = Regex::new(r"font-size:\s*([\d.]+(?:px|rem|em|%))").unwrap();

        Self {
            config,
            hook_pattern,
            component_pattern,
            import_pattern,
            interface_pattern,
            recharts_pattern,
            d3_pattern,
            chartjs_pattern,
            hex_color_pattern,
            rgb_color_pattern,
            font_size_pattern,
        }
    }

    /// Analizar un archivo TypeScript/TSX completo
    pub async fn analyze_file(&self, file_path: &str) -> Result<TypeScriptAnalysisResult> {
        info!("[TypeScriptAnalyzer] Analyzing file: {}", file_path);

        // 1. Validar que el archivo existe
        let path = Path::new(file_path);
        if !path.exists() {
            return Err(anyhow::anyhow!("File not found: {}", file_path));
        }

        // 2. Validar tamaño de archivo
        let metadata = fs::metadata(path)?;
        let file_size_mb = metadata.len() as usize / (1024 * 1024);
        if file_size_mb > self.config.max_file_size_mb {
            return Err(anyhow::anyhow!(
                "File too large: {}MB (max: {}MB)",
                file_size_mb,
                self.config.max_file_size_mb
            ));
        }

        // 3. Leer contenido
        let content = fs::read_to_string(path)?;

        // 4. Analizar componente React
        let component_analysis = self.analyze_react_component(&content)?;

        // 5. Analizar hooks
        let hooks = if self.config.enable_hook_analysis {
            self.analyze_hooks(&content)?
        } else {
            Vec::new()
        };

        // 6. Analizar props
        let props = if self.config.enable_prop_analysis {
            self.analyze_props(&content)?
        } else {
            Vec::new()
        };

        // 7. Analizar imports
        let imports = self.analyze_imports(&content)?;

        // 8. Detectar librería de visualización
        let visualization_library = self.detect_visualization_library(&imports);

        // 9. Detectar componentes de chart
        let chart_components = if self.config.enable_chart_detection {
            self.detect_chart_components(&content, &visualization_library)?
        } else {
            Vec::new()
        };

        // 10. Calcular complejidad
        let complexity_score = self.calculate_complexity(&content, &hooks, &props);

        Ok(TypeScriptAnalysisResult {
            file_path: file_path.to_string(),
            is_react_component: component_analysis.is_component,
            component_type: component_analysis.component_type,
            component_name: component_analysis.component_name,
            hooks,
            props,
            imports,
            visualization_library,
            chart_components,
            has_tsx_extension: file_path.ends_with(".tsx"),
            lines_of_code: content.lines().count(),
            complexity_score,
            analysis_timestamp: Utc::now(),
        })
    }

    /// Analizar un directorio completo de archivos TypeScript
    pub async fn analyze_directory(&self, dir_path: &str) -> Result<Vec<TypeScriptAnalysisResult>> {
        info!("[TypeScriptAnalyzer] Scanning directory: {}", dir_path);

        let mut results = Vec::new();
        let path = Path::new(dir_path);

        if !path.exists() {
            return Err(anyhow::anyhow!("Directory not found: {}", dir_path));
        }

        // Recorrer directorio recursivamente
        for entry in walkdir::WalkDir::new(path)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let file_path = entry.path();
            if file_path.extension().map_or(false, |ext| {
                ext == "ts" || ext == "tsx" || ext == "js" || ext == "jsx"
            }) {
                // Ignorar node_modules y directorios de build
                if file_path.to_string_lossy().contains("node_modules")
                    || file_path.to_string_lossy().contains(".next")
                    || file_path.to_string_lossy().contains("dist")
                {
                    continue;
                }

                match self
                    .analyze_file(file_path.to_string_lossy().as_ref())
                    .await
                {
                    Ok(result) => results.push(result),
                    Err(e) => {
                        warn!("Failed to analyze {}: {}", file_path.display(), e);
                    }
                }
            }
        }

        info!(
            "[TypeScriptAnalyzer] Analyzed {} files successfully",
            results.len()
        );
        Ok(results)
    }

    /// Detectar deuda visual en un archivo
    pub async fn detect_visual_debt(&self, file_path: &str) -> Result<Vec<VisualDebt>> {
        let analysis = self.analyze_file(file_path).await?;
        let content = fs::read_to_string(file_path)?;

        let mut debt_items = Vec::new();

        // 1. Detectar valores hardcodeados de colores
        self.detect_hardcoded_colors(&content, &mut debt_items);

        // 2. Detectar falta de accesibilidad
        self.detect_missing_accessibility(&analysis, &mut debt_items);

        // 3. Detectar problemas de performance
        self.detect_performance_issues(&content, &mut debt_items);

        // 4. Detectar inconsistencias de tipografía
        self.detect_typography_inconsistencies(&content, &mut debt_items);

        // 5. Detectar falta de responsive
        self.detect_missing_responsive(&content, &mut debt_items);

        Ok(debt_items)
    }

    /// Detectar deuda visual en múltiples archivos
    pub async fn detect_visual_debt_batch(
        &self,
        file_paths: &[String],
    ) -> Result<HashMap<String, Vec<VisualDebt>>> {
        let mut results = HashMap::new();

        for file_path in file_paths {
            match self.detect_visual_debt(file_path).await {
                Ok(debt) => {
                    if !debt.is_empty() {
                        results.insert(file_path.clone(), debt);
                    }
                }
                Err(e) => {
                    warn!("Failed to detect debt in {}: {}", file_path, e);
                }
            }
        }

        Ok(results)
    }

    // ============================================================================
    // PRIVATE METHODS
    // ============================================================================

    /// Analizar si es un componente React
    fn analyze_react_component(&self, content: &str) -> Result<ComponentAnalysis> {
        let is_component =
            content.contains("return") && (content.contains("export") || content.contains("const"));

        let component_type = if content.contains("'use client'") {
            ReactComponentType::ClientComponent
        } else if content.contains("'use server'") {
            ReactComponentType::ServerComponent
        } else if content.contains("class") && content.contains("extends React.Component") {
            ReactComponentType::ClassComponent
        } else {
            ReactComponentType::FunctionComponent
        };

        let component_name = self
            .component_pattern
            .captures(content)
            .and_then(|caps| caps.get(1).or(caps.get(2)).map(|m| m.as_str().to_string()));

        Ok(ComponentAnalysis {
            is_component,
            component_type,
            component_name,
        })
    }

    /// Analizar hooks de React
    fn analyze_hooks(&self, content: &str) -> Result<Vec<ReactHook>> {
        let mut hooks = Vec::new();

        for (line_num, line) in content.lines().enumerate() {
            if let Some(caps) = self.hook_pattern.captures(line) {
                let hook_name = caps
                    .get(1)
                    .map(|m| format!("use{}", m.as_str()))
                    .unwrap_or_default();

                // Extraer argumentos
                let args = self.extract_arguments(line);

                // Detectar dependency array
                let has_deps = line.contains("[") && line.contains("]");
                let dependencies = if has_deps {
                    self.extract_dependency_array(line)
                } else {
                    Vec::new()
                };

                hooks.push(ReactHook {
                    name: hook_name,
                    line_number: line_num + 1,
                    arguments: args,
                    has_dependency_array: has_deps,
                    dependencies,
                });
            }
        }

        Ok(hooks)
    }

    /// Analizar props de componente
    fn analyze_props(&self, content: &str) -> Result<Vec<ReactProp>> {
        let mut props = Vec::new();

        // Buscar interfaces TypeScript que parecen ser props
        for caps in self.interface_pattern.captures_iter(content) {
            let _interface_name = caps.get(1).map(|m| m.as_str()).unwrap_or("");
            let interface_body = caps.get(2).map(|m| m.as_str()).unwrap_or("");

            // Parsear propiedades
            for prop_line in interface_body.lines() {
                let prop_line = prop_line.trim();
                if prop_line.is_empty() || prop_line.starts_with("//") {
                    continue;
                }

                if let Some(prop_name) = prop_line.split(':').next() {
                    let prop_name = prop_name.trim();
                    if prop_name.is_empty() {
                        continue;
                    }

                    let is_optional = prop_name.ends_with("?");
                    let clean_name = prop_name.trim_end_matches('?');

                    let type_name = prop_line
                        .split(':')
                        .nth(1)
                        .map(|t| t.trim().trim_end_matches(';'))
                        .unwrap_or("unknown");

                    let has_default = content.contains(&format!("{}:", clean_name));

                    props.push(ReactProp {
                        name: clean_name.to_string(),
                        type_name: type_name.to_string(),
                        is_optional,
                        has_default,
                    });
                }
            }
        }

        Ok(props)
    }

    /// Analizar imports
    fn analyze_imports(&self, content: &str) -> Result<Vec<ImportDeclaration>> {
        let mut imports = Vec::new();

        for caps in self.import_pattern.captures_iter(content) {
            let is_type_only = caps.get(1).is_some();
            let source = caps.get(4).map(|m| m.as_str()).unwrap_or("");
            let named_imports: Vec<String> = caps
                .get(2)
                .map(|m| {
                    m.as_str()
                        .split(',')
                        .map(|s| s.trim().trim_matches('{').trim_matches('}').trim())
                        .filter(|s| !s.is_empty())
                        .map(String::from)
                        .collect()
                })
                .unwrap_or_default();
            let default_import = caps.get(3).map(|m| m.as_str().to_string());

            imports.push(ImportDeclaration {
                source: source.to_string(),
                imported_names: if !named_imports.is_empty() {
                    named_imports.clone()
                } else if let Some(default) = &default_import {
                    vec![default.clone()]
                } else {
                    Vec::new()
                },
                is_default: default_import.is_some(),
                is_named: !named_imports.is_empty(),
                is_type_only,
            });
        }

        Ok(imports)
    }

    /// Detectar librería de visualización
    fn detect_visualization_library(&self, imports: &[ImportDeclaration]) -> VisualizationLibrary {
        for import in imports {
            if self.recharts_pattern.is_match(&import.source) {
                return VisualizationLibrary::Recharts;
            }
            if self.d3_pattern.is_match(&import.source) {
                return VisualizationLibrary::D3;
            }
            if self.chartjs_pattern.is_match(&import.source) {
                return VisualizationLibrary::ChartJs;
            }
        }

        VisualizationLibrary::None
    }

    /// Detectar componentes de chart
    fn detect_chart_components(
        &self,
        content: &str,
        library: &VisualizationLibrary,
    ) -> Result<Vec<ChartComponent>> {
        let mut charts = Vec::new();

        match library {
            VisualizationLibrary::Recharts => {
                // Detectar componentes de Recharts
                let recharts_components = [
                    ("LineChart", ChartType::Line),
                    ("BarChart", ChartType::Bar),
                    ("PieChart", ChartType::Pie),
                    ("AreaChart", ChartType::Area),
                    ("ScatterChart", ChartType::Scatter),
                    ("RadarChart", ChartType::Radar),
                ];

                for (component_name, chart_type) in recharts_components {
                    // Solo cuenta uso en JSX (`<LineChart`), no la aparición en
                    // el import — un componente importado y sin usar no es un chart.
                    if content.contains(&format!("<{}", component_name)) {
                        let component_name_clean =
                            self.extract_component_name(content, component_name);
                        charts.push(ChartComponent {
                            component_name: component_name_clean
                                .unwrap_or_else(|| component_name.to_string()),
                            chart_type: chart_type.clone(),
                            library: VisualizationLibrary::Recharts,
                            line_number: self
                                .find_line_number(content, component_name)
                                .unwrap_or(0),
                            data_prop_name: self.find_data_prop(content),
                            uses_custom_theme: content.contains("theme")
                                || content.contains("color"),
                            has_responsive: content.contains("ResponsiveContainer"),
                            has_accessibility: content.contains("role")
                                || content.contains("aria-"),
                        });
                    }
                }
            }
            _ => {
                // Otros tipos de librerías no implementados aún
            }
        }

        Ok(charts)
    }

    /// Calcular complejidad del componente
    fn calculate_complexity(&self, content: &str, hooks: &[ReactHook], props: &[ReactProp]) -> f64 {
        let base_score = 1.0;

        // Más hooks = más complejidad
        let hook_complexity = hooks.len() as f64 * 0.5;

        // Más props = más complejidad
        let prop_complexity = props.len() as f64 * 0.3;

        // Más líneas = más complejidad
        let line_complexity = (content.lines().count() as f64 / 100.0).min(2.0);

        // Más conditionals = más complejidad
        let conditional_count = content.matches("if").count() + content.matches("&&").count();
        let conditional_complexity = (conditional_count as f64 / 10.0).min(1.5);

        base_score + hook_complexity + prop_complexity + line_complexity + conditional_complexity
    }

    /// Extraer argumentos de un hook
    fn extract_arguments(&self, line: &str) -> Vec<String> {
        if let Some(start) = line.find('(') {
            if let Some(end) = line.rfind(')') {
                let args_str = &line[start + 1..end];
                return args_str.split(',').map(|s| s.trim().to_string()).collect();
            }
        }
        Vec::new()
    }

    /// Extraer array de dependencias
    fn extract_dependency_array(&self, line: &str) -> Vec<String> {
        if let Some(start) = line.find('[') {
            if let Some(end) = line.rfind(']') {
                let deps_str = &line[start + 1..end];
                return deps_str
                    .split(',')
                    .map(|s| s.trim().trim_matches('"').trim_matches('\'').to_string())
                    .filter(|s| !s.is_empty())
                    .collect();
            }
        }
        Vec::new()
    }

    /// Extraer nombre de componente
    fn extract_component_name(&self, content: &str, component_type: &str) -> Option<String> {
        // Buscar el nombre de la variable que contiene el componente
        let pattern = Regex::new(&format!(
            r#"const\s+(\w+)\s*=\s*\([^)]*\)\s*=>\s*<{}"#,
            component_type
        ))
        .ok()?;
        pattern
            .captures(content)?
            .get(1)
            .map(|m| m.as_str().to_string())
    }

    /// Encontrar número de línea donde aparece un string
    fn find_line_number(&self, content: &str, search: &str) -> Option<usize> {
        content.lines().position(|line| line.contains(search))
    }

    /// Encontrar prop de datos
    fn find_data_prop(&self, content: &str) -> Option<String> {
        let data_pattern = Regex::new(r"data\s*=\s*\{([^}]+)\}").ok()?;
        data_pattern
            .captures(content)?
            .get(1)
            .map(|m| m.as_str().to_string())
    }

    /// Detectar colores hardcodeados
    fn detect_hardcoded_colors(&self, content: &str, debt_items: &mut Vec<VisualDebt>) {
        let hex_count = self.hex_color_pattern.find_iter(content).count();
        let rgb_count = self.rgb_color_pattern.find_iter(content).count();
        let total = hex_count + rgb_count;

        if total > 0 {
            debt_items.push(VisualDebt {
                debt_type: VisualDebtType::HardcodedValues,
                description: format!(
                    "Colores hardcodeados detectados (hex: {}, rgb: {})",
                    hex_count, rgb_count
                ),
                severity: DebtSeverity::Medium,
                line_number: None,
                suggestion: "Usar variables CSS o tokens del design system para colores"
                    .to_string(),
            });
        }
    }

    /// Detectar falta de accesibilidad
    fn detect_missing_accessibility(
        &self,
        analysis: &TypeScriptAnalysisResult,
        debt_items: &mut Vec<VisualDebt>,
    ) {
        if analysis
            .chart_components
            .iter()
            .any(|c| !c.has_accessibility)
        {
            debt_items.push(VisualDebt {
                debt_type: VisualDebtType::MissingAccessibility,
                description: "Componentes de chart sin atributos de accesibilidad (role, aria-)"
                    .to_string(),
                severity: DebtSeverity::High,
                line_number: None,
                suggestion:
                    "Añadir role='img' y aria-label a todos los componentes de visualización"
                        .to_string(),
            });
        }
    }

    /// Detectar problemas de performance
    fn detect_performance_issues(&self, content: &str, debt_items: &mut Vec<VisualDebt>) {
        // Detectar renderizado condicional sin memoization
        if content.contains("&&") && !content.contains("useMemo") && !content.contains("React.memo")
        {
            debt_items.push(VisualDebt {
                debt_type: VisualDebtType::PoorPerformance,
                description: "Renderizado condicional sin memoization detectado".to_string(),
                severity: DebtSeverity::Medium,
                line_number: None,
                suggestion: "Considerar usar useMemo o React.memo para optimizar renders"
                    .to_string(),
            });
        }
    }

    /// Detectar inconsistencias de tipografía
    fn detect_typography_inconsistencies(&self, content: &str, debt_items: &mut Vec<VisualDebt>) {
        let font_sizes: HashSet<String> = content
            .lines()
            .filter_map(|line| {
                self.font_size_pattern
                    .captures(line)?
                    .get(1)
                    .map(|m| m.as_str().to_string())
            })
            .collect();

        if font_sizes.len() > 8 {
            debt_items.push(VisualDebt {
                debt_type: VisualDebtType::UnclearTypography,
                description: format!(
                    "Muchos tamaños de fuente diferentes detectados: {}",
                    font_sizes.len()
                ),
                severity: DebtSeverity::Low,
                line_number: None,
                suggestion: "Consolidar tamaños de fuente en un design system consistente"
                    .to_string(),
            });
        }
    }

    /// Detectar falta de responsive
    fn detect_missing_responsive(&self, content: &str, debt_items: &mut Vec<VisualDebt>) {
        if !content.contains("ResponsiveContainer")
            && !content.contains("md:")
            && !content.contains("lg:")
        {
            debt_items.push(VisualDebt {
                debt_type: VisualDebtType::MissingResponsive,
                description: "Componente sin diseño responsive detectado".to_string(),
                severity: DebtSeverity::Medium,
                line_number: None,
                suggestion:
                    "Añadir ResponsiveContainer de Recharts o clases responsive de Tailwind"
                        .to_string(),
            });
        }
    }
}

// ============================================================================
// HELPER STRUCTS
// ============================================================================

#[derive(Debug)]
struct ComponentAnalysis {
    is_component: bool,
    component_type: ReactComponentType,
    component_name: Option<String>,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_analyze_simple_component() {
        let analyzer = TypeScriptAnalyzer::new(None);
        let content = r#"
'use client';

import { LineChart } from 'recharts';

const MyChart = ({ data }) => {
    const [loading, setLoading] = useState(false);
    
    return (
        <LineChart data={data}>
            {/* chart content */}
        </LineChart>
    );
};

export default MyChart;
        "#;

        // Crear archivo temporal
        let temp_dir = std::env::temp_dir();
        let temp_file = temp_dir.join("test_component.tsx");
        fs::write(&temp_file, content).unwrap();

        let result = analyzer.analyze_file(temp_file.to_str().unwrap()).await;

        assert!(result.is_ok());
        let analysis = result.unwrap();
        assert!(analysis.is_react_component);
        assert_eq!(analysis.component_type, ReactComponentType::ClientComponent);
        assert_eq!(analysis.component_name, Some("MyChart".to_string()));
        assert_eq!(
            analysis.visualization_library,
            VisualizationLibrary::Recharts
        );
        assert!(!analysis.chart_components.is_empty());

        // Limpiar
        fs::remove_file(temp_file).unwrap();
    }

    #[test]
    fn test_hook_detection() {
        let analyzer = TypeScriptAnalyzer::new(None);
        let content = r#"
const [count, setCount] = useState(0);
useEffect(() => {
    console.log('mounted');
}, [count]);
useMemo(() => compute(value), [value]);
        "#;

        let hooks = analyzer.analyze_hooks(content).unwrap();
        assert_eq!(hooks.len(), 3);
        assert_eq!(hooks[0].name, "useState");
        assert_eq!(hooks[1].name, "useEffect");
        assert_eq!(hooks[2].name, "useMemo");
    }

    #[test]
    fn test_import_analysis() {
        let analyzer = TypeScriptAnalyzer::new(None);
        let content = r#"
import { LineChart, BarChart } from 'recharts';
import React from 'react';
import type { Props } from './types';
        "#;

        let imports = analyzer.analyze_imports(content).unwrap();
        assert_eq!(imports.len(), 3);
        assert!(imports[0].is_named);
        assert!(imports[1].is_default);
        assert!(imports[2].is_type_only);
    }

    #[test]
    fn test_chart_detection() {
        let analyzer = TypeScriptAnalyzer::new(None);
        let content = r#"
import { LineChart, BarChart, PieChart } from 'recharts';

const Dashboard = () => {
    return (
        <div>
            <LineChart data={data} />
            <BarChart data={data2} />
        </div>
    );
};
        "#;

        let charts = analyzer
            .detect_chart_components(content, &VisualizationLibrary::Recharts)
            .unwrap();
        assert_eq!(charts.len(), 2);
        assert_eq!(charts[0].chart_type, ChartType::Line);
        assert_eq!(charts[1].chart_type, ChartType::Bar);
    }

    #[test]
    fn test_hardcoded_color_detection() {
        let analyzer = TypeScriptAnalyzer::new(None);
        let content = r#"
const style = {
    color: '#ff0000',
    background: 'rgb(255, 0, 0)',
    border: '#00ff00'
};
        "#;

        let mut debt = Vec::new();
        analyzer.detect_hardcoded_colors(content, &mut debt);
        assert!(!debt.is_empty());
        assert_eq!(debt[0].debt_type, VisualDebtType::HardcodedValues);
    }
}
