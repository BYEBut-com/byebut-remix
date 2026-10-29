//! Code Inspector - Proactive code inspection orchestrator for the ByeBut Agent
//!
//! Connects existing code_evolution engines (AST analysis, bug detection,
//! security scanning, performance optimization) to the agent chat pipeline,
//! producing a unified inspection report with actionable findings.

use crate::code_evolution::{BugDetectionEngine, PerformanceOptimizer, SecurityScanner};
use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::time::Instant;

// ─── Request / Response types ────────────────────────────────────────────────

/// A single source file submitted for inspection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionFile {
    pub path: String,
    pub content: String,
    pub language: Option<String>,
}

/// Request payload for the `/api/agent/inspect` endpoint
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionRequest {
    pub files: Vec<InspectionFile>,
    /// Optional filter: only run these categories (empty = all)
    pub categories: Option<Vec<String>>,
}

/// The unified inspection report returned to the caller
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionReport {
    pub report_id: String,
    pub files_analyzed: usize,
    pub total_findings: usize,
    pub findings: Vec<InspectionFinding>,
    pub summary: InspectionSummary,
    pub latency_us: u64,
}

/// A single actionable finding
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionFinding {
    pub id: String,
    pub file_path: String,
    pub line_start: u32,
    pub line_end: u32,
    pub severity: FindingSeverity,
    pub category: FindingCategory,
    pub title: String,
    pub description: String,
    pub original_code: String,
    pub suggested_fix: Option<String>,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FindingSeverity {
    Critical,
    Warning,
    Info,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FindingCategory {
    Security,
    Performance,
    BugRisk,
    SEO,
    Accessibility,
    CodeQuality,
}

/// High-level summary of the inspection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionSummary {
    pub critical_count: usize,
    pub warning_count: usize,
    pub info_count: usize,
    pub security_score: f64,
    pub performance_score: f64,
    pub seo_score: f64,
}

// ─── Inspector engine ────────────────────────────────────────────────────────

/// Orchestrates all code_evolution analysis engines into a unified report
pub struct CodeInspector {
    bug_detector: BugDetectionEngine,
    security_scanner: SecurityScanner,
    performance_optimizer: PerformanceOptimizer,
}

impl CodeInspector {
    pub fn new() -> Self {
        Self {
            bug_detector: BugDetectionEngine::new(),
            security_scanner: SecurityScanner::new(),
            performance_optimizer: PerformanceOptimizer::new(),
        }
    }

    /// Run full inspection across all provided files
    pub async fn inspect(&self, request: &InspectionRequest) -> Result<InspectionReport> {
        let start = Instant::now();
        let mut all_findings: Vec<InspectionFinding> = Vec::new();
        let mut finding_counter: u32 = 0;

        let categories = request.categories.as_deref().unwrap_or(&[]);
        let run_all = categories.is_empty();

        for file in &request.files {
            let lang = file
                .language
                .clone()
                .unwrap_or_else(|| detect_language(&file.path));

            // ── Bug Detection ──
            if run_all || categories.iter().any(|c| c == "bugs" || c == "bug_risk") {
                if let Ok(bugs) = self.bug_detector.detect_bugs(&file.content).await {
                    for bug in bugs {
                        finding_counter += 1;
                        all_findings.push(InspectionFinding {
                            id: format!("finding-{}", finding_counter),
                            file_path: file.path.clone(),
                            line_start: bug.line_number,
                            line_end: bug.line_number,
                            severity: match &bug.severity {
                                crate::code_evolution::bug_detection::BugSeverity::Critical
                                | crate::code_evolution::bug_detection::BugSeverity::High => {
                                    FindingSeverity::Critical
                                }
                                crate::code_evolution::bug_detection::BugSeverity::Medium => {
                                    FindingSeverity::Warning
                                }
                                _ => FindingSeverity::Info,
                            },
                            category: FindingCategory::BugRisk,
                            title: format!("{:?}", bug.bug_type),
                            description: bug.description,
                            original_code: bug.code_snippet,
                            suggested_fix: bug.suggested_fix,
                            confidence: bug.confidence,
                        });
                    }
                }
            }

            // ── Security Scanning ──
            if run_all || categories.iter().any(|c| c == "security") {
                if let Ok(vulns) = self.security_scanner.scan_code(&file.content).await {
                    for vuln in vulns {
                        finding_counter += 1;
                        all_findings.push(InspectionFinding {
                            id: format!("finding-{}", finding_counter),
                            file_path: file.path.clone(),
                            line_start: extract_line_number(&vuln.location),
                            line_end: extract_line_number(&vuln.location),
                            severity: match &vuln.severity {
                                crate::code_evolution::security_scanner::VulnerabilitySeverity::Critical |
                                crate::code_evolution::security_scanner::VulnerabilitySeverity::High => FindingSeverity::Critical,
                                crate::code_evolution::security_scanner::VulnerabilitySeverity::Medium => FindingSeverity::Warning,
                                _ => FindingSeverity::Info,
                            },
                            category: FindingCategory::Security,
                            title: format!("{:?}", vuln.vulnerability_type),
                            description: vuln.description,
                            original_code: vuln.location.clone(),
                            suggested_fix: vuln.suggested_fix,
                            confidence: vuln.confidence,
                        });
                    }
                }
            }

            // ── Performance Optimization ──
            if run_all || categories.iter().any(|c| c == "performance") {
                if let Ok(suggestions) = self
                    .performance_optimizer
                    .suggest_optimizations(&file.content)
                    .await
                {
                    for opt in suggestions {
                        finding_counter += 1;
                        all_findings.push(InspectionFinding {
                            id: format!("finding-{}", finding_counter),
                            file_path: file.path.clone(),
                            line_start: 0,
                            line_end: 0,
                            severity: if opt.expected_improvement > 40.0 {
                                FindingSeverity::Warning
                            } else {
                                FindingSeverity::Info
                            },
                            category: FindingCategory::Performance,
                            title: format!("{:?}", opt.optimization_type),
                            description: opt.description,
                            original_code: opt.current_code,
                            suggested_fix: Some(opt.optimized_code),
                            confidence: opt.confidence,
                        });
                    }
                }
            }

            // ── SEO Analysis (for HTML/TSX/JSX files) ──
            if (run_all || categories.iter().any(|c| c == "seo"))
                && matches!(lang.as_str(), "tsx" | "jsx" | "html")
            {
                let seo_findings = analyze_seo(&file.path, &file.content, &mut finding_counter);
                all_findings.extend(seo_findings);
            }

            // ── Accessibility (for TSX/JSX/HTML) ──
            if (run_all
                || categories
                    .iter()
                    .any(|c| c == "accessibility" || c == "a11y"))
                && matches!(lang.as_str(), "tsx" | "jsx" | "html")
            {
                let a11y_findings =
                    analyze_accessibility(&file.path, &file.content, &mut finding_counter);
                all_findings.extend(a11y_findings);
            }
        }

        // ── Build summary ──
        let critical_count = all_findings
            .iter()
            .filter(|f| f.severity == FindingSeverity::Critical)
            .count();
        let warning_count = all_findings
            .iter()
            .filter(|f| f.severity == FindingSeverity::Warning)
            .count();
        let info_count = all_findings
            .iter()
            .filter(|f| f.severity == FindingSeverity::Info)
            .count();

        let security_findings = all_findings
            .iter()
            .filter(|f| f.category == FindingCategory::Security)
            .count();
        let perf_findings = all_findings
            .iter()
            .filter(|f| f.category == FindingCategory::Performance)
            .count();
        let seo_findings_count = all_findings
            .iter()
            .filter(|f| f.category == FindingCategory::SEO)
            .count();

        let security_score = if security_findings == 0 {
            100.0
        } else {
            (100.0 - security_findings as f64 * 15.0).max(0.0)
        };
        let performance_score = if perf_findings == 0 {
            100.0
        } else {
            (100.0 - perf_findings as f64 * 10.0).max(0.0)
        };
        let seo_score = if seo_findings_count == 0 {
            100.0
        } else {
            (100.0 - seo_findings_count as f64 * 20.0).max(0.0)
        };

        let latency_us = start.elapsed().as_micros() as u64;

        Ok(InspectionReport {
            report_id: uuid::Uuid::new_v4().to_string(),
            files_analyzed: request.files.len(),
            total_findings: all_findings.len(),
            findings: all_findings,
            summary: InspectionSummary {
                critical_count,
                warning_count,
                info_count,
                security_score,
                performance_score,
                seo_score,
            },
            latency_us,
        })
    }
}

impl Default for CodeInspector {
    fn default() -> Self {
        Self::new()
    }
}

// ─── SEO deterministic analyzer ──────────────────────────────────────────────

fn analyze_seo(file_path: &str, content: &str, counter: &mut u32) -> Vec<InspectionFinding> {
    let mut findings = Vec::new();
    let content_lower = content.to_lowercase();

    // Missing <title> or metadata.title
    if !content_lower.contains("<title")
        && !content_lower.contains("metadata")
        && !content_lower.contains("head")
    {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Warning,
            category: FindingCategory::SEO,
            title: "Falta título SEO".to_string(),
            description: "La página no tiene un tag <title> ni metadata.title definido. Esto afecta el posicionamiento en motores de búsqueda.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Agregar `export const metadata: Metadata = { title: 'Título descriptivo', description: '...' };`".to_string()),
            confidence: 0.92,
        });
    }

    // Missing meta description
    if !content_lower.contains("description") {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Warning,
            category: FindingCategory::SEO,
            title: "Falta meta description".to_string(),
            description: "No se encontró una meta description. Los motores de búsqueda usan esto como snippet en los resultados.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Agregar campo `description` en el export de `metadata`.".to_string()),
            confidence: 0.90,
        });
    }

    // Missing heading structure (h1)
    if !content_lower.contains("<h1") && !content_lower.contains("\"h1\"") {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Info,
            category: FindingCategory::SEO,
            title: "Sin encabezado H1".to_string(),
            description: "No se encontró un <h1> en la página. Cada página debería tener exactamente un <h1> para SEO.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Agregar un <h1> principal con el título de la página.".to_string()),
            confidence: 0.85,
        });
    }

    // Inline styles (bad for SEO/perf)
    let inline_style_count =
        content.matches("style={{").count() + content.matches("style={\"").count();
    if inline_style_count > 5 {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Info,
            category: FindingCategory::SEO,
            title: format!("Exceso de estilos inline ({})", inline_style_count),
            description: "Demasiados estilos inline dificultan el cacheo CSS del navegador y pueden afectar el rendimiento de renderizado.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Extraer estilos repetidos a clases CSS o un módulo CSS.".to_string()),
            confidence: 0.80,
        });
    }

    findings
}

// ─── Accessibility deterministic analyzer ────────────────────────────────────

fn analyze_accessibility(
    file_path: &str,
    content: &str,
    counter: &mut u32,
) -> Vec<InspectionFinding> {
    let mut findings = Vec::new();

    // Images without alt text
    if content.contains("<img") && !content.contains("alt=") && !content.contains("alt =") {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Warning,
            category: FindingCategory::Accessibility,
            title: "Imagen sin atributo alt".to_string(),
            description: "Se encontraron tags <img> sin atributo `alt`. Los lectores de pantalla necesitan texto alternativo para describir imágenes.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Agregar `alt=\"Descripción de la imagen\"` a todos los tags <img>.".to_string()),
            confidence: 0.95,
        });
    }

    // Buttons without accessible labels
    let button_count = content.matches("<button").count();
    let aria_label_count =
        content.matches("aria-label").count() + content.matches("title=").count();
    if button_count > 0 && aria_label_count < button_count / 2 {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Info,
            category: FindingCategory::Accessibility,
            title: "Botones sin etiqueta accesible".to_string(),
            description: format!("Se encontraron {} botones pero pocos tienen `aria-label` o `title`. Los usuarios de lectores de pantalla no podrán identificar la acción.", button_count),
            original_code: String::new(),
            suggested_fix: Some("Agregar `aria-label` o `title` a botones que solo contienen iconos.".to_string()),
            confidence: 0.82,
        });
    }

    // Missing lang attribute
    if content.contains("<html") && !content.contains("lang=") {
        *counter += 1;
        findings.push(InspectionFinding {
            id: format!("finding-{}", counter),
            file_path: file_path.to_string(),
            line_start: 1,
            line_end: 1,
            severity: FindingSeverity::Warning,
            category: FindingCategory::Accessibility,
            title: "Falta atributo lang en <html>".to_string(),
            description: "El tag <html> no tiene atributo `lang`. Esto es requerido por WCAG para lectores de pantalla.".to_string(),
            original_code: String::new(),
            suggested_fix: Some("Agregar `lang=\"es\"` al tag <html>.".to_string()),
            confidence: 0.95,
        });
    }

    findings
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

fn detect_language(path: &str) -> String {
    let ext = path.rsplit('.').next().unwrap_or("");
    match ext {
        "ts" => "typescript",
        "tsx" => "tsx",
        "js" => "javascript",
        "jsx" => "jsx",
        "rs" => "rust",
        "py" => "python",
        "html" => "html",
        "css" => "css",
        _ => "unknown",
    }
    .to_string()
}

fn extract_line_number(location: &str) -> u32 {
    // Parse "line 42" → 42
    location
        .split_whitespace()
        .last()
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0)
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_inspect_detects_security_issues() {
        let inspector = CodeInspector::new();
        let request = InspectionRequest {
            files: vec![InspectionFile {
                path: "server/routes/example.ts".to_string(),
                content: r#"
                    const query = format!("SELECT * FROM users WHERE id = {}", user_input);
                    let value = dangerous.unwrap();
                "#
                .to_string(),
                language: Some("rust".to_string()),
            }],
            categories: Some(vec!["security".to_string()]),
        };

        let report = inspector.inspect(&request).await.unwrap();
        assert!(report.total_findings > 0, "Should detect security findings");
        assert!(report
            .findings
            .iter()
            .any(|f| f.category == FindingCategory::Security));
    }

    #[tokio::test]
    async fn test_inspect_detects_seo_issues() {
        let inspector = CodeInspector::new();
        let request = InspectionRequest {
            files: vec![InspectionFile {
                path: "landing-next/src/app/about/page.tsx".to_string(),
                content: r#"
                    export default function AboutPage() {
                        return <div>About us</div>;
                    }
                "#
                .to_string(),
                language: Some("tsx".to_string()),
            }],
            categories: Some(vec!["seo".to_string()]),
        };

        let report = inspector.inspect(&request).await.unwrap();
        assert!(report.total_findings > 0, "Should detect SEO findings");
        assert!(report
            .findings
            .iter()
            .any(|f| f.category == FindingCategory::SEO));
    }

    #[tokio::test]
    async fn test_inspect_runs_all_categories_by_default() {
        let inspector = CodeInspector::new();
        let request = InspectionRequest {
            files: vec![InspectionFile {
                path: "test.tsx".to_string(),
                content: r#"
                    const x = val.unwrap();
                    <img src="/logo.png">
                "#
                .to_string(),
                language: Some("tsx".to_string()),
            }],
            categories: None,
        };

        let report = inspector.inspect(&request).await.unwrap();
        assert!(report.files_analyzed == 1);
        assert!(report.latency_us > 0);
    }

    #[tokio::test]
    async fn test_empty_files_returns_clean_report() {
        let inspector = CodeInspector::new();
        let request = InspectionRequest {
            files: vec![],
            categories: None,
        };

        let report = inspector.inspect(&request).await.unwrap();
        assert_eq!(report.files_analyzed, 0);
        assert_eq!(report.total_findings, 0);
        assert_eq!(report.summary.security_score, 100.0);
    }
}
