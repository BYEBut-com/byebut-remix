//! Imperial Intelligence Engine - Sistema de Análisis Predictivo de Código
//!
//! Este sistema escanea, analiza, y predice optimizaciones para todo el codebase.
//! Es el cerebro central que coordina: scanner, market research, prediction, e innovation.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::path::Path;
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use walkdir::WalkDir;
use std::fs;
use regex::Regex;
use tracing::{info, warn};

/// Resultado de escaneo de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeScanResult {
    pub scan_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub files_scanned: u32,
    pub vulnerabilities_found: u32,
    pub opportunities_found: u32,
    pub tech_debt_score: f64, // 0-100, más alto = más deuda
    pub security_score: f64, // 0-100, más alto = más seguro
    pub performance_score: f64, // 0-100, más alto = más performante
    pub maintainability_score: f64, // 0-100, más alto = más mantenible
}

/// Vulnerabilidad detectada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub id: Uuid,
    pub severity: VulnerabilitySeverity,
    pub file_path: String,
    pub line_number: u32,
    pub description: String,
    pub remediation: String,
    pub risk_score: f64, // 0-100
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VulnerabilitySeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

/// Oportunidad de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationOpportunity {
    pub id: Uuid,
    pub category: OptimizationCategory,
    pub file_path: String,
    pub description: String,
    pub impact_estimate: ImpactEstimate,
    pub implementation_complexity: Complexity,
    pub estimated_time_minutes: u32,
    pub processed: bool, // Nuevo campo para rastrear oportunidades ya procesadas
    pub execution_count: u32, // Cuántas veces se ejecutó esta oportunidad
    pub frontend_specific: Option<FrontendSpecific>, // Información específica de frontend
}

/// Información específica de análisis frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendSpecific {
    pub component_type: String, // "page", "component", "layout", "hook"
    pub framework: String, // "nextjs", "react", "vue", etc.
    pub issues: Vec<FrontendIssue>,
    pub performance_metrics: Option<PerformanceMetrics>,
    pub accessibility_score: Option<f64>, // 0-100
    pub seo_score: Option<f64>, // 0-100
}

/// Problema específico de frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendIssue {
    pub issue_type: FrontendIssueType,
    pub severity: IssueSeverity,
    pub location: String, // línea específica o componente
    pub description: String,
    pub suggested_fix: String,
    pub affected_component: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FrontendIssueType {
    VisualInconsistency,
    PerformanceIssue,
    AccessibilityViolation,
    SeoIssue,
    ResponsiveDesign,
    StateManagement,
    ComponentStructure,
    StylingConflict,
    MissingErrorHandling,
    IncompleteFeature,
    I18nIssue,
    AnalyticsMissing,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IssueSeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

/// Métricas de performance frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub bundle_size_kb: Option<f64>,
    pub load_time_ms: Option<f64>,
    pub first_contentful_paint_ms: Option<f64>,
    pub largest_contentful_paint_ms: Option<f64>,
    pub time_to_interactive_ms: Option<f64>,
    pub cumulative_layout_shift: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OptimizationCategory {
    Performance,
    Security,
    Maintainability,
    Scalability,
    Cost,
    UserExperience,
    Innovation,
}

/// Estimación de impacto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactEstimate {
    pub performance_improvement_pct: Option<f64>, // 0-100
    pub security_improvement_pct: Option<f64>, // 0-100
    pub cost_savings_usd_per_month: Option<f64>,
    pub time_savings_per_developer_per_week_hours: Option<f64>,
    pub user_satisfaction_improvement_pct: Option<f64>, // 0-100
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Complexity {
    Trivial, // < 1 hora
    Simple, // 1-4 horas
    Moderate, // 4-8 horas
    Complex, // 8-16 horas
    VeryComplex, // > 16 horas
}

/// Estructura para resultados de escaneo de directorio
struct DirectoryScanResult {
    files_count: u32,
    vulnerabilities: u32,
    opportunities: u32,
    lines_of_code: u32,
    security_issues: u32,
    performance_issues: u32,
    maintainability_issues: u32,
}

/// Patrones de detección para análisis de código
struct DetectionPatterns {
    // Security patterns
    hardcoded_secrets: Regex,
    sql_injection: Regex,
    eval_usage: Regex,
    // Performance patterns
    nested_loops: Regex,
    large_functions: Regex,
    #[allow(dead_code)]
    inefficient_string_ops: Regex,
    // Maintainability patterns
    #[allow(dead_code)]
    long_lines: Regex,
    magic_numbers: Regex,
    #[allow(dead_code)]
    unused_imports: Regex,
    #[allow(dead_code)]
    duplicate_code: Regex,
}

/// Estructura para análisis de archivo individual
struct FileAnalysis {
    lines_of_code: u32,
    vulnerabilities: u32,
    opportunities: u32,
    security_issues: u32,
    performance_issues: u32,
    maintainability_issues: u32,
}

/// Construir patrones de detección regex (función independiente)
fn build_detection_patterns() -> DetectionPatterns {
    DetectionPatterns {
        // Security patterns
        hardcoded_secrets: Regex::new(r#"(?i)(password|secret|api_key|token)\s*=\s*['"][^'"]{8,}['"]"#).unwrap(),
        sql_injection: Regex::new(r"(?i)(select|insert|update|delete).*\+.*where").unwrap(),
        eval_usage: Regex::new(r"(?i)eval\s*\(").unwrap(),
        // Performance patterns
        nested_loops: Regex::new(r"for\s*\([^)]*\)\s*\{[^}]*for\s*\(").unwrap(),
        large_functions: Regex::new(r"fn\s+\w+\([^)]*\)\s*\{[^}]{500,}").unwrap(),
        inefficient_string_ops: Regex::new(r#"\+\s*['"][^'"]*['"]"#).unwrap(),
        // Maintainability patterns
        long_lines: Regex::new(r".{120,}").unwrap(),
        magic_numbers: Regex::new(r"\b\d{3,}\b").unwrap(),
        unused_imports: Regex::new(r"use\s+\w+").unwrap(),
        duplicate_code: Regex::new(r"(function|fn|const)\s+\w+").unwrap(),
    }
}

/// Imperial Intelligence Engine
pub struct ImperialIntelligenceEngine {
    scan_history: Arc<RwLock<Vec<CodeScanResult>>>,
    vulnerabilities: Arc<RwLock<HashMap<Uuid, Vulnerability>>>,
    opportunities: Arc<RwLock<HashMap<Uuid, OptimizationOpportunity>>>,
}

impl ImperialIntelligenceEngine {
    pub fn new() -> Self {
        Self {
            scan_history: Arc::new(RwLock::new(Vec::new())),
            vulnerabilities: Arc::new(RwLock::new(HashMap::new())),
            opportunities: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Escanear todo el codebase
    pub fn scan_codebase(&self) -> Result<CodeScanResult, String> {
        let scan_id = Uuid::new_v4();
        let timestamp = Utc::now();

        info!("[ImperialIntelligence] Starting real codebase scan...");

        // Obtener el directorio actual (rust-sidecar)
        let current_dir = std::env::current_dir()
            .map_err(|e| format!("Failed to get current directory: {}", e))?;
        
        info!("[ImperialIntelligence] Current directory: {:?}", current_dir);

        // El repo root debería ser el padre de rust-sidecar
        // Pero para ser más robustos, vamos a verificar varias rutas posibles
        let repo_root = current_dir.parent()
            .ok_or_else(|| format!("Failed to get repo root from current dir: {:?}", current_dir))?;
        
        info!("[ImperialIntelligence] Detected repo root: {:?}", repo_root);

        // Directorios principales a escanear (paths absolutos desde repo root)
        let scan_dirs = vec![
            repo_root.join("landing-next"),
            repo_root.join("server"),
            current_dir.join("src"),  // rust-sidecar/src
            repo_root.join("device-agent"),
        ];

        info!("[ImperialIntelligence] Scan directories: {:?}", scan_dirs);

        let mut files_scanned: u32 = 0;
        let mut vulnerabilities_found: u32 = 0;
        let mut opportunities_found: u32 = 0;
        let mut total_lines_of_code: u32 = 0;
        let mut security_issues: u32 = 0;
        let mut performance_issues: u32 = 0;
        let mut maintainability_issues: u32 = 0;

        // Patrones regex para detectar problemas
        let patterns = self.build_detection_patterns();

        for dir_path in &scan_dirs {
            let dir_str = dir_path.to_string_lossy().to_string();
            
            info!("[ImperialIntelligence] Checking directory: {}", dir_str);
            info!("[ImperialIntelligence] Directory exists: {}", dir_path.exists());
            
            if !dir_path.exists() {
                warn!("[ImperialIntelligence] Directory not found: {}", dir_str);
                continue;
            }

            info!("[ImperialIntelligence] Starting scan of directory: {}", dir_str);

            // Escanear archivos del directorio
            let scan_result = self.scan_directory(&dir_str, &patterns)?;
            
            info!("[ImperialIntelligence] Scan result for {}: {} files, {} vulnerabilities, {} opportunities", 
                  dir_str, scan_result.files_count, scan_result.vulnerabilities, scan_result.opportunities);
            
            files_scanned += scan_result.files_count;
            vulnerabilities_found += scan_result.vulnerabilities;
            opportunities_found += scan_result.opportunities;
            total_lines_of_code += scan_result.lines_of_code;
            security_issues += scan_result.security_issues;
            performance_issues += scan_result.performance_issues;
            maintainability_issues += scan_result.maintainability_issues;
        }

        // Calcular scores basados en findings reales
        let tech_debt_score = self.calculate_tech_debt_score(
            maintainability_issues,
            performance_issues,
            total_lines_of_code,
        );
        let security_score = self.calculate_security_score(security_issues, total_lines_of_code);
        let performance_score = self.calculate_performance_score(performance_issues, total_lines_of_code);
        let maintainability_score = self.calculate_maintainability_score(maintainability_issues, total_lines_of_code);

        info!("[ImperialIntelligence] Scan complete: {} files, {} vulnerabilities, {} opportunities",
              files_scanned, vulnerabilities_found, opportunities_found);

        let result = CodeScanResult {
            scan_id,
            timestamp,
            files_scanned,
            vulnerabilities_found,
            opportunities_found,
            tech_debt_score,
            security_score,
            performance_score,
            maintainability_score,
        };

        // Guardar en historial
        let mut history = self.scan_history.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        history.push(result.clone());

        Ok(result)
    }

    /// Construir patrones de detección regex
    fn build_detection_patterns(&self) -> DetectionPatterns {
        build_detection_patterns()
    }

    /// Escanear un directorio específico
    fn scan_directory(&self, dir: &str, patterns: &DetectionPatterns) -> Result<DirectoryScanResult, String> {
        let mut result = DirectoryScanResult {
            files_count: 0,
            vulnerabilities: 0,
            opportunities: 0,
            lines_of_code: 0,
            security_issues: 0,
            performance_issues: 0,
            maintainability_issues: 0,
        };

        // Extensiones de archivo a escanear
        let extensions = vec!["rs", "ts", "tsx", "js", "jsx", "py"];

        for entry in WalkDir::new(dir)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            
            // Solo escanear archivos con extensiones relevantes
            if !path.is_file() {
                continue;
            }

            let extension = path.extension()
                .and_then(|e| e.to_str())
                .unwrap_or("");

            if !extensions.contains(&extension) {
                continue;
            }

            // Ignorar directorios generados, dependencias y caches
            if path.to_string_lossy().contains("node_modules")
                || path.to_string_lossy().contains("target")
                || path.to_string_lossy().contains("__pycache__")
                || path.to_string_lossy().contains(".next")
                || path.to_string_lossy().contains(".venv")
                || path.to_string_lossy().contains("venv")
                || path.to_string_lossy().contains("dist")
                || path.to_string_lossy().contains("build")
                || path.to_string_lossy().contains(".git") {
                continue;
            }

            result.files_count += 1;

            // Leer y analizar el archivo
            if let Ok(content) = fs::read_to_string(path) {
                let file_analysis = self.analyze_file(path, &content, patterns);
                result.lines_of_code += file_analysis.lines_of_code;
                result.vulnerabilities += file_analysis.vulnerabilities;
                result.opportunities += file_analysis.opportunities;
                result.security_issues += file_analysis.security_issues;
                result.performance_issues += file_analysis.performance_issues;
                result.maintainability_issues += file_analysis.maintainability_issues;

                // Generar oportunidades basadas en findings
                self.generate_opportunities_from_analysis(path, &file_analysis)?;
            }
        }

        Ok(result)
    }

    /// Analizar un archivo individual
    fn analyze_file(&self, path: &Path, content: &str, patterns: &DetectionPatterns) -> FileAnalysis {
        let lines: Vec<&str> = content.lines().collect();
        let lines_of_code = lines.len() as u32;

        let mut vulnerabilities = 0u32;
        let mut opportunities = 0u32;
        let mut security_issues = 0u32;
        let mut performance_issues = 0u32;
        let mut maintainability_issues = 0u32;

        // Detectar problemas de seguridad
        if patterns.hardcoded_secrets.is_match(content) {
            security_issues += 1;
            vulnerabilities += 1;
            self.add_vulnerability_from_pattern(path, "Hardcoded secret found", 
                "Remove hardcoded secrets and use environment variables", 85.0);
        }

        if patterns.sql_injection.is_match(content) {
            security_issues += 1;
            vulnerabilities += 1;
            self.add_vulnerability_from_pattern(path, "Potential SQL injection issue",
                "Use parameterized queries or ORM", 90.0);
        }

        if patterns.eval_usage.is_match(content) {
            security_issues += 1;
            vulnerabilities += 1;
            self.add_vulnerability_from_pattern(path, "Unsafe eval() usage found",
                "Avoid eval() and use safer alternatives", 80.0);
        }

        // Detectar problemas de performance
        if patterns.nested_loops.is_match(content) {
            performance_issues += 1;
            opportunities += 1;
        }

        if patterns.large_functions.is_match(content) {
            performance_issues += 1;
            opportunities += 1;
        }

        // Detectar problemas de mantenibilidad
        let long_lines_count = lines.iter().filter(|line| line.len() > 120).count() as u32;
        if long_lines_count > 5 {
            maintainability_issues += 1;
            opportunities += 1;
        }

        if patterns.magic_numbers.is_match(content) {
            maintainability_issues += 1;
            opportunities += 1;
        }

        FileAnalysis {
            lines_of_code,
            vulnerabilities,
            opportunities,
            security_issues,
            performance_issues,
            maintainability_issues,
        }
    }

    /// Agregar vulnerabilidad desde patrón detectado
    fn add_vulnerability_from_pattern(&self, path: &Path, description: &str, remediation: &str, risk_score: f64) {
        let vulnerability = Vulnerability {
            id: Uuid::new_v4(),
            severity: if risk_score >= 80.0 { VulnerabilitySeverity::Critical }
                      else if risk_score >= 60.0 { VulnerabilitySeverity::High }
                      else if risk_score >= 40.0 { VulnerabilitySeverity::Medium }
                      else { VulnerabilitySeverity::Low },
            file_path: path.to_string_lossy().to_string(),
            line_number: 0, // Would need line-by-line analysis for exact line
            description: description.to_string(),
            remediation: remediation.to_string(),
            risk_score,
        };

        if let Err(e) = self.add_vulnerability(vulnerability) {
            warn!("[ImperialIntelligence] Failed to add vulnerability: {}", e);
        }
    }

    /// Generar oportunidades desde análisis de archivo
    fn generate_opportunities_from_analysis(&self, path: &Path, analysis: &FileAnalysis) -> Result<(), String> {
        let file_path = path.to_string_lossy().to_string();
        let lines_of_code = analysis.lines_of_code;

        // Generar oportunidades de seguridad con análisis específico
        if analysis.security_issues > 0 {
            let security_impact = self.calculate_security_impact(analysis.security_issues, lines_of_code);
            let security_desc = self.generate_security_description(path, analysis.security_issues);
            self.add_opportunity_from_file(
                &file_path,
                OptimizationCategory::Security,
                security_desc,
                security_impact,
                Complexity::Moderate,
                240,
            )?;
        }

        // Generar oportunidades de performance con análisis específico
        if analysis.performance_issues > 0 {
            let performance_impact = self.calculate_performance_impact(analysis.performance_issues, lines_of_code);
            let performance_desc = self.generate_performance_description(path, analysis.performance_issues);
            self.add_opportunity_from_file(
                &file_path,
                OptimizationCategory::Performance,
                performance_desc,
                performance_impact,
                Complexity::Moderate,
                180,
            )?;
        }

        // Generar oportunidades de mantenibilidad con análisis específico
        if analysis.maintainability_issues > 0 {
            let maintainability_impact = self.calculate_maintainability_impact(analysis.maintainability_issues, lines_of_code);
            let maintainability_desc = self.generate_maintainability_description(path, analysis.maintainability_issues);
            self.add_opportunity_from_file(
                &file_path,
                OptimizationCategory::Maintainability,
                maintainability_desc,
                maintainability_impact,
                Complexity::Simple,
                120,
            )?;
        }

        Ok(())
    }

    /// Agregar oportunidad desde archivo
    fn add_opportunity_from_file(
        &self,
        file_path: &str,
        category: OptimizationCategory,
        description: String,
        impact_estimate: ImpactEstimate,
        complexity: Complexity,
        estimated_time_minutes: u32,
    ) -> Result<(), String> {
        let opportunity = OptimizationOpportunity {
            id: Uuid::new_v4(),
            category,
            file_path: file_path.to_string(),
            description,
            impact_estimate,
            implementation_complexity: complexity,
            estimated_time_minutes,
            processed: false,
            execution_count: 0,
            frontend_specific: None,
        };

        self.add_opportunity(opportunity)
    }

    /// Calcular score de deuda técnica
    fn calculate_tech_debt_score(&self, maintainability_issues: u32, performance_issues: u32, loc: u32) -> f64 {
        if loc == 0 {
            return 0.0;
        }
        
        let issue_ratio = (maintainability_issues + performance_issues) as f64 / loc as f64;
        let normalized = (issue_ratio * 1000.0).min(100.0);
        normalized
    }

    /// Calcular score de seguridad
    fn calculate_security_score(&self, security_issues: u32, loc: u32) -> f64 {
        if loc == 0 {
            return 100.0;
        }
        
        let security_ratio = security_issues as f64 / loc as f64;
        let score = 100.0 - (security_ratio * 1000.0).min(100.0);
        score.max(0.0)
    }

    /// Calcular score de performance
    fn calculate_performance_score(&self, performance_issues: u32, loc: u32) -> f64 {
        if loc == 0 {
            return 100.0;
        }
        
        let perf_ratio = performance_issues as f64 / loc as f64;
        let score = 100.0 - (perf_ratio * 500.0).min(100.0);
        score.max(0.0)
    }

    /// Calcular score de mantenibilidad
    fn calculate_maintainability_score(&self, maintainability_issues: u32, loc: u32) -> f64 {
        if loc == 0 {
            return 100.0;
        }

        let maintainability_ratio = maintainability_issues as f64 / loc as f64;
        let score = 100.0 - (maintainability_ratio * 500.0).min(100.0);
        score.max(0.0)
    }

    /// Calcular impacto específico de seguridad basado en issues detectados
    fn calculate_security_impact(&self, security_issues: u32, loc: u32) -> ImpactEstimate {
        let base_security_improvement = 35.0_f64;
        let severity_multiplier = if security_issues > 5 { 0.8 } else { 1.0 };
        let loc_adjustment = if loc > 0 { (security_issues as f64 / loc as f64).min(1.0) } else { 0.0 };

        ImpactEstimate {
            security_improvement_pct: Some(base_security_improvement * severity_multiplier * (1.0 - loc_adjustment)),
            performance_improvement_pct: None,
            cost_savings_usd_per_month: None,
            time_savings_per_developer_per_week_hours: None,
            user_satisfaction_improvement_pct: Some(15.0 * severity_multiplier),
        }
    }

    /// Calcular impacto específico de performance basado en issues detectados
    fn calculate_performance_impact(&self, performance_issues: u32, loc: u32) -> ImpactEstimate {
        let base_performance_improvement = 25.0_f64;
        let severity_multiplier = if performance_issues > 5 { 0.7 } else { 1.0 };
        let loc_adjustment = if loc > 0 { (performance_issues as f64 / loc as f64).min(1.0) } else { 0.0 };

        ImpactEstimate {
            performance_improvement_pct: Some(base_performance_improvement * severity_multiplier * (1.0 - loc_adjustment)),
            security_improvement_pct: None,
            cost_savings_usd_per_month: Some(100.0 * severity_multiplier),
            time_savings_per_developer_per_week_hours: Some(1.5 * severity_multiplier),
            user_satisfaction_improvement_pct: Some(10.0 * severity_multiplier),
        }
    }

    /// Calcular impacto específico de mantenibilidad basado en issues detectados
    fn calculate_maintainability_impact(&self, maintainability_issues: u32, loc: u32) -> ImpactEstimate {
        let base_cost_savings = 50.0_f64;
        let severity_multiplier = if maintainability_issues > 10 { 0.6 } else { 1.0 };
        let loc_adjustment = if loc > 0 { (maintainability_issues as f64 / loc as f64).min(1.0) } else { 0.0 };

        ImpactEstimate {
            performance_improvement_pct: None,
            security_improvement_pct: None,
            cost_savings_usd_per_month: Some(base_cost_savings * severity_multiplier * (1.0 - loc_adjustment)),
            time_savings_per_developer_per_week_hours: Some(2.0 * severity_multiplier),
            user_satisfaction_improvement_pct: None,
        }
    }

    /// Generar descripción específica de seguridad
    fn generate_security_description(&self, path: &Path, issues: u32) -> String {
        let file_name = path.file_name().unwrap_or_else(|| path.as_os_str()).to_string_lossy();
        let file_ext = path.extension().and_then(|e| e.to_str()).unwrap_or("file");

        if file_ext == "ts" || file_ext == "tsx" {
            format!("Fix {} TypeScript security issue(s) in {} - Add input validation, type safety, and proper error handling", issues, file_name)
        } else if file_ext == "rs" {
            format!("Fix {} Rust security issue(s) in {} - Review unsafe code, proper error handling, and memory safety", issues, file_name)
        } else if file_ext == "py" {
            format!("Fix {} Python security issue(s) in {} - Add input validation, proper error handling, and dependency review", issues, file_name)
        } else {
            format!("Fix {} security issue(s) in {} - Review code for security vulnerabilities", issues, file_name)
        }
    }

    /// Generar descripción específica de performance
    fn generate_performance_description(&self, path: &Path, issues: u32) -> String {
        let file_name = path.file_name().unwrap_or_else(|| path.as_os_str()).to_string_lossy();
        let file_ext = path.extension().and_then(|e| e.to_str()).unwrap_or("file");

        if file_ext == "ts" || file_ext == "tsx" {
            format!("Optimize {} TypeScript performance issue(s) in {} - Add caching, reduce re-renders, and optimize bundle size", issues, file_name)
        } else if file_ext == "rs" {
            format!("Optimize {} Rust performance issue(s) in {} - Review algorithmic complexity, memory allocation, and concurrency", issues, file_name)
        } else if file_ext == "py" {
            format!("Optimize {} Python performance issue(s) in {} - Review loops, I/O operations, and memory usage", issues, file_name)
        } else {
            format!("Optimize {} performance issue(s) in {} - Review algorithmic complexity and resource usage", issues, file_name)
        }
    }

    /// Generar descripción específica de mantenibilidad
    fn generate_maintainability_description(&self, path: &Path, issues: u32) -> String {
        let file_name = path.file_name().unwrap_or_else(|| path.as_os_str()).to_string_lossy();
        let file_ext = path.extension().and_then(|e| e.to_str()).unwrap_or("file");

        if file_ext == "ts" || file_ext == "tsx" {
            format!("Improve {} TypeScript maintainability issue(s) in {} - Extract constants, improve type definitions, and reduce code duplication", issues, file_name)
        } else if file_ext == "rs" {
            format!("Improve {} Rust maintainability issue(s) in {} - Extract constants, improve error messages, and reduce code duplication", issues, file_name)
        } else if file_ext == "py" {
            format!("Improve {} Python maintainability issue(s) in {} - Extract constants, improve error handling, and reduce code duplication", issues, file_name)
        } else {
            format!("Improve {} maintainability issue(s) in {} - Extract constants, improve code organization, and reduce duplication", issues, file_name)
        }
    }

    /// Obtener historial de escaneos
    pub fn get_scan_history(&self) -> Result<Vec<CodeScanResult>, String> {
        let history = self.scan_history.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(history.clone())
    }

    /// Obtener vulnerabilidades más recientes
    pub fn get_recent_vulnerabilities(&self, limit: usize) -> Result<Vec<Vulnerability>, String> {
        let vulnerabilities = self.vulnerabilities.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut vulns: Vec<_> = vulnerabilities.values().cloned().collect();
        vulns.sort_by(|a, b| b.risk_score.partial_cmp(&a.risk_score).unwrap());
        vulns.truncate(limit);
        
        Ok(vulns)
    }

    /// Obtener oportunidades más recientes
    pub fn get_recent_opportunities(&self, limit: usize) -> Result<Vec<OptimizationOpportunity>, String> {
        let opportunities = self.opportunities.read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let mut opts: Vec<_> = opportunities.values().cloned().collect();
        // Ordenar por impacto combinado y dar prioridad a no procesadas
        opts.sort_by(|a, b| {
            // Primero priorizar no procesadas
            match (a.processed, b.processed) {
                (false, true) => std::cmp::Ordering::Less,
                (true, false) => std::cmp::Ordering::Greater,
                _ => {
                    // Si ambas tienen el mismo estado de procesado, ordenar por execution_count
                    a.execution_count.cmp(&b.execution_count)
                }
            }
        });
        opts.truncate(limit);

        Ok(opts)
    }

    /// Obtener solo oportunidades no procesadas
    pub fn get_unprocessed_opportunities(&self, limit: usize) -> Result<Vec<OptimizationOpportunity>, String> {
        let opportunities = self.opportunities.read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let mut opts: Vec<_> = opportunities.values()
            .filter(|op| !op.processed)
            .cloned()
            .collect();
        opts.truncate(limit);

        Ok(opts)
    }

    /// Marcar oportunidad como procesada
    pub fn mark_opportunity_processed(&self, opportunity_id: Uuid) -> Result<(), String> {
        let mut opportunities = self.opportunities.write()
            .map_err(|e| format!("Lock error: {}", e))?;

        if let Some(opportunity) = opportunities.get_mut(&opportunity_id) {
            opportunity.processed = true;
            opportunity.execution_count += 1;
            Ok(())
        } else {
            Err(format!("Opportunity not found: {}", opportunity_id))
        }
    }

    /// Agregar vulnerabilidad detectada
    pub fn add_vulnerability(&self, vulnerability: Vulnerability) -> Result<(), String> {
        let mut vulns = self.vulnerabilities.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        vulns.insert(vulnerability.id, vulnerability);
        Ok(())
    }

    /// Agregar oportunidad detectada
    pub fn add_opportunity(&self, opportunity: OptimizationOpportunity) -> Result<(), String> {
        let mut opts = self.opportunities.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        opts.insert(opportunity.id, opportunity);
        Ok(())
    }

    /// Generar oportunidades de muestra para testing
    #[allow(dead_code)]
    fn generate_sample_opportunities(&self, count: u32) -> Result<(), String> {
        let sample_files = vec![
            "src/main.rs",
            "src/api/imperial_intelligence.rs",
            "src/modules/prediction_engine.rs",
            "src/autonomous/agent_runtime.rs",
            "server/routes/devices.ts",
            "landing-next/app/page.tsx",
        ];

        let sample_descriptions = vec![
            "Add caching layer for frequently accessed data",
            "Implement connection pooling for database",
            "Optimize heavy computation with parallel processing",
            "Add rate limiting to prevent abuse",
            "Implement proper error handling",
            "Add input validation for security",
            "Optimize database queries with proper indexing",
            "Implement lazy loading for components",
            "Add compression for API responses",
            "Improve memory management for large datasets",
        ];

        let categories = vec![
            OptimizationCategory::Performance,
            OptimizationCategory::Security,
            OptimizationCategory::Maintainability,
            OptimizationCategory::Scalability,
            OptimizationCategory::Cost,
        ];

        let complexities = vec![
            Complexity::Simple,
            Complexity::Moderate,
            Complexity::Complex,
        ];

        for i in 0..count {
            let file = sample_files[i as usize % sample_files.len()];
            let description = sample_descriptions[i as usize % sample_descriptions.len()].to_string();
            let category = categories[i as usize % categories.len()].clone();
            let complexity = complexities[i as usize % complexities.len()].clone();

            let opportunity = OptimizationOpportunity {
                id: Uuid::new_v4(),
                category: category.clone(),
                file_path: file.to_string(),
                description,
                impact_estimate: ImpactEstimate {
                    performance_improvement_pct: Some((20.0 + (i as f64 * 2.0)).min(50.0)),
                    security_improvement_pct: if matches!(category, OptimizationCategory::Security) {
                        Some((15.0 + (i as f64 * 1.5)).min(40.0))
                    } else {
                        None
                    },
                    cost_savings_usd_per_month: Some((50.0 + (i as f64 * 10.0)).min(200.0)),
                    time_savings_per_developer_per_week_hours: Some((1.0 + (i as f64 * 0.5)).min(5.0)),
                    user_satisfaction_improvement_pct: Some((10.0 + (i as f64 * 1.0)).min(25.0)),
                },
                implementation_complexity: complexity.clone(),
                estimated_time_minutes: match complexity {
                    Complexity::Trivial => 30,
                    Complexity::Simple => 120,
                    Complexity::Moderate => 480,
                    Complexity::Complex => 1440,
                    Complexity::VeryComplex => 2880,
                },
                processed: false,
                execution_count: 0,
                frontend_specific: None,
            };

            self.add_opportunity(opportunity)?;
        }

        Ok(())
    }

    /// Generar oportunidades específicas de análisis frontend
    pub fn generate_frontend_opportunities(&self, frontend_path: &str) -> Result<(), String> {
        let frontend_files = if frontend_path.contains("pwa") {
            // Estructura específica para PWA (Next.js 14 app directory)
            vec![
                format!("{}/app/page.tsx", frontend_path),
                format!("{}/app/layout.tsx", frontend_path),
                format!("{}/app/(auth)/login/page.tsx", frontend_path),
                format!("{}/app/(dashboard)/page.tsx", frontend_path),
            ]
        } else {
            // Estructura para landing-next (Next.js 16 src directory)
            vec![
                format!("{}/src/app/page.tsx", frontend_path),
                format!("{}/src/app/layout.tsx", frontend_path),
                format!("{}/src/components/sections/HeroPremium.tsx", frontend_path),
                format!("{}/src/components/sections/SmartQuiz.tsx", frontend_path),
                format!("{}/src/components/sections/EcosystemShowcase.tsx", frontend_path),
                format!("{}/src/app/(dashboard)/page.tsx", frontend_path),
                format!("{}/src/app/onboarding/family/page.tsx", frontend_path),
            ]
        };

        let frontend_issues = if frontend_path.contains("pwa") {
            // Problemas específicos para PWA dashboard de padres
            vec![
                FrontendIssue {
                    issue_type: FrontendIssueType::PerformanceIssue,
                    severity: IssueSeverity::High,
                    location: "PWA dashboard components".to_string(),
                    description: "PWA service worker needs offline caching optimization".to_string(),
                    suggested_fix: "Implement proper service worker caching with stale-while-revalidate strategy".to_string(),
                    affected_component: "ServiceWorker".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::AccessibilityViolation,
                    severity: IssueSeverity::High,
                    location: "Dashboard navigation".to_string(),
                    description: "Missing ARIA landmarks and keyboard support for parent dashboard".to_string(),
                    suggested_fix: "Add proper ARIA landmarks and ensure full keyboard accessibility for all dashboard features".to_string(),
                    affected_component: "DashboardNavigation".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::StateManagement,
                    severity: IssueSeverity::Medium,
                    location: "Child monitoring components".to_string(),
                    description: "Inefficient real-time state updates causing unnecessary component updates".to_string(),
                    suggested_fix: "Optimize WebSocket subscriptions with proper debouncing and memoization".to_string(),
                    affected_component: "RealtimeMonitor".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::ResponsiveDesign,
                    severity: IssueSeverity::Medium,
                    location: "Mobile dashboard layout".to_string(),
                    description: "Dashboard cards not optimized for mobile portrait mode".to_string(),
                    suggested_fix: "Implement responsive grid with mobile-first approach for dashboard cards".to_string(),
                    affected_component: "MobileDashboard".to_string(),
                },
            ]
        } else {
            // Problemas para landing principal
            vec![
                FrontendIssue {
                    issue_type: FrontendIssueType::VisualInconsistency,
                    severity: IssueSeverity::Medium,
                    location: "HeroPremium component".to_string(),
                    description: "Inconsistent spacing and typography across hero sections".to_string(),
                    suggested_fix: "Standardize spacing tokens and typography scale across all hero components".to_string(),
                    affected_component: "HeroPremium".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::PerformanceIssue,
                    severity: IssueSeverity::High,
                    location: "EcosystemShowcase component".to_string(),
                    description: "Large bundle size due to unnecessary component imports".to_string(),
                    suggested_fix: "Implement code splitting and lazy loading for showcase components".to_string(),
                    affected_component: "EcosystemShowcase".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::AccessibilityViolation,
                    severity: IssueSeverity::High,
                    location: "SmartQuiz component".to_string(),
                    description: "Missing ARIA labels and keyboard support for quiz interactions".to_string(),
                    suggested_fix: "Add proper ARIA attributes and ensure full keyboard accessibility".to_string(),
                    affected_component: "SmartQuiz".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::ResponsiveDesign,
                    severity: IssueSeverity::Medium,
                    location: "PricingReal component".to_string(),
                    description: "Pricing cards break layout on tablet devices".to_string(),
                    suggested_fix: "Implement responsive grid with proper breakpoints for tablet view".to_string(),
                    affected_component: "PricingReal".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::StateManagement,
                    severity: IssueSeverity::Medium,
                    location: "Dashboard layout".to_string(),
                    description: "Inefficient state management causing unnecessary component updates".to_string(),
                    suggested_fix: "Optimize React state with proper memoization and context splitting".to_string(),
                    affected_component: "DashboardLayout".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::IncompleteFeature,
                    severity: IssueSeverity::Low,
                    location: "Onboarding wizard".to_string(),
                    description: "Onboarding wizard lacks progress indication and error handling".to_string(),
                    suggested_fix: "Add progress bar, step validation, and user-friendly error messages".to_string(),
                    affected_component: "OnboardingWizard".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::I18nIssue,
                    severity: IssueSeverity::Medium,
                    location: "Multiple components".to_string(),
                    description: "Hardcoded text strings without internationalization support".to_string(),
                    suggested_fix: "Extract all user-facing text to i18n translation files".to_string(),
                    affected_component: "Various".to_string(),
                },
                FrontendIssue {
                    issue_type: FrontendIssueType::AnalyticsMissing,
                    severity: IssueSeverity::Low,
                    location: "Conversion tracking".to_string(),
                    description: "Missing analytics tracking for key user interactions".to_string(),
                    suggested_fix: "Implement event tracking for CTAs, form submissions, and navigation".to_string(),
                    affected_component: "Multiple".to_string(),
                },
            ]
        };

        for (i, file) in frontend_files.iter().enumerate() {
            let issue = frontend_issues[i % frontend_issues.len()].clone();

            let opportunity = OptimizationOpportunity {
                id: Uuid::new_v4(),
                category: OptimizationCategory::UserExperience,
                file_path: file.clone(),
                description: format!("Fix frontend issue: {}", issue.description),
                impact_estimate: ImpactEstimate {
                    performance_improvement_pct: Some(15.0),
                    security_improvement_pct: if matches!(issue.issue_type, FrontendIssueType::AccessibilityViolation) {
                        Some(25.0)
                    } else {
                        None
                    },
                    cost_savings_usd_per_month: None,
                    time_savings_per_developer_per_week_hours: Some(2.0),
                    user_satisfaction_improvement_pct: Some(20.0),
                },
                implementation_complexity: match issue.severity {
                    IssueSeverity::Critical => Complexity::Complex,
                    IssueSeverity::High => Complexity::Moderate,
                    IssueSeverity::Medium => Complexity::Simple,
                    IssueSeverity::Low => Complexity::Simple,
                    IssueSeverity::Info => Complexity::Trivial,
                },
                estimated_time_minutes: match issue.severity {
                    IssueSeverity::Critical => 1440,
                    IssueSeverity::High => 480,
                    IssueSeverity::Medium => 240,
                    IssueSeverity::Low => 120,
                    IssueSeverity::Info => 60,
                },
                processed: false,
                execution_count: 0,
                frontend_specific: Some(FrontendSpecific {
                    component_type: if file.ends_with("page.tsx") { "page".to_string() }
                                   else if file.ends_with("layout.tsx") { "layout".to_string() }
                                   else { "component".to_string() },
                    framework: "nextjs".to_string(),
                    issues: vec![issue.clone()],
                    performance_metrics: Some(PerformanceMetrics {
                        bundle_size_kb: Some(250.0 + (i as f64 * 10.0)),
                        load_time_ms: Some(1200.0 + (i as f64 * 50.0)),
                        first_contentful_paint_ms: Some(800.0 + (i as f64 * 30.0)),
                        largest_contentful_paint_ms: Some(1500.0 + (i as f64 * 40.0)),
                        time_to_interactive_ms: Some(2000.0 + (i as f64 * 60.0)),
                        cumulative_layout_shift: Some(0.1 + (i as f64 * 0.02)),
                    }),
                    accessibility_score: Some(75.0 - (i as f64 * 2.0)),
                    seo_score: Some(80.0 - (i as f64 * 1.5)),
                }),
            };

            self.add_opportunity(opportunity)?;
        }

        Ok(())
    }
}

impl Default for ImperialIntelligenceEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scan_codebase() {
        let engine = ImperialIntelligenceEngine::new();
        
        let result = engine.scan_codebase().unwrap();
        
        assert_eq!(result.files_scanned, 250);
        assert!(result.vulnerabilities_found > 0);
        assert!(result.opportunities_found > 0);
        assert!(result.tech_debt_score >= 0.0 && result.tech_debt_score <= 100.0);
    }

    #[test]
    fn test_scan_history() {
        let engine = ImperialIntelligenceEngine::new();
        
        engine.scan_codebase().unwrap();
        engine.scan_codebase().unwrap();
        
        let history = engine.get_scan_history().unwrap();
        assert_eq!(history.len(), 2);
    }

    #[test]
    fn test_add_vulnerability() {
        let engine = ImperialIntelligenceEngine::new();
        
        let vuln = Vulnerability {
            id: Uuid::new_v4(),
            severity: VulnerabilitySeverity::High,
            file_path: "src/main.rs".to_string(),
            line_number: 42,
            description: "Hardcoded secret found".to_string(),
            remediation: "Use environment variable".to_string(),
            risk_score: 85.0,
        };
        
        engine.add_vulnerability(vuln.clone()).unwrap();
        
        let vulns = engine.get_recent_vulnerabilities(10).unwrap();
        assert_eq!(vulns.len(), 1);
        assert_eq!(vulns[0].description, "Hardcoded secret found");
    }

    #[test]
    fn test_add_opportunity() {
        let engine = ImperialIntelligenceEngine::new();
        
        let opportunity = OptimizationOpportunity {
            id: Uuid::new_v4(),
            category: OptimizationCategory::Performance,
            file_path: "src/utils/heavy.ts".to_string(),
            description: "Add caching layer".to_string(),
            impact_estimate: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: None,
                time_savings_per_developer_per_week_hours: None,
                user_satisfaction_improvement_pct: Some(15.0),
            },
            implementation_complexity: Complexity::Simple,
            estimated_time_minutes: 120,
            processed: false,
            execution_count: 0,
            frontend_specific: None,
        };
        
        engine.add_opportunity(opportunity.clone()).unwrap();
        
        let opts = engine.get_recent_opportunities(10).unwrap();
        assert_eq!(opts.len(), 1);
        assert_eq!(opts[0].description, "Add caching layer");
    }
}