//! Subagente de Technical Debt Tracker - Seguimiento de deuda técnica
//!
//! Este módulo implementa el subagente que:
//! - Escanea continuamente el codebase
//! - Calcula deuda técnica por módulo
//! - Trackea deuda nueva vs resuelta
//! - Genera reportes de deuda
//! - Prioriza fixes por impacto

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use walkdir::WalkDir;

/// Subagente para tracking de deuda técnica
pub struct DebtTrackerAgent;

#[async_trait]
impl Subagent for DebtTrackerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Extraer target_path del task context si existe
        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        // Ejecutar tracking de deuda
        let debt_result = track_technical_debt(target_path).await;

        let result = serde_json::json!({
            "tracking_type": "technical_debt",
            "debt_items": debt_result.debt_items,
            "summary": debt_result.summary,
            "by_module": debt_result.by_module,
            "target_path": target_path,
            "tracked_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "DebtTrackerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "debt_scanning".to_string(),
            "debt_calculation".to_string(),
            "debt_prioritization".to_string(),
            "debt_reporting".to_string(),
            "debt_tracking".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4 // Alta prioridad
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DebtTrackerAgent)
    }
}

/// Resultado del tracking de deuda
struct DebtTrackingResult {
    debt_items: Vec<DebtItem>,
    summary: DebtSummary,
    by_module: HashMap<String, ModuleDebt>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DebtItem {
    id: String,
    category: String,
    severity: String,
    description: String,
    location: String,
    estimated_effort_hours: f64,
    estimated_cost: f64,
    impact: f64,
    detected_at: String,
    status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DebtSummary {
    total_items: usize,
    total_effort_hours: f64,
    total_cost: f64,
    by_severity: HashMap<String, usize>,
    by_category: HashMap<String, usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ModuleDebt {
    module_name: String,
    debt_count: usize,
    total_effort_hours: f64,
    debt_score: f64, // 0-100 scale
}

/// Ejecuta el tracking de deuda técnica
async fn track_technical_debt(target_path: &str) -> DebtTrackingResult {
    let mut debt_items = Vec::new();
    let mut by_module: HashMap<String, ModuleDebt> = HashMap::new();

    // 1. Detectar deuda de código
    debt_items.extend(detect_code_debt(target_path));

    // 2. Detectar deuda de tests
    debt_items.extend(detect_test_debt(target_path));

    // 3. Detectar deuda de documentación
    debt_items.extend(detect_documentation_debt(target_path));

    // 4. Detectar deuda de configuración
    debt_items.extend(detect_configuration_debt(target_path));

    // Agrupar por módulo
    for item in &debt_items {
        let module_name = extract_module_name(&item.location);
        let module_debt = by_module
            .entry(module_name.clone())
            .or_insert_with(|| ModuleDebt {
                module_name: module_name.clone(),
                debt_count: 0,
                total_effort_hours: 0.0,
                debt_score: 0.0,
            });
        module_debt.debt_count += 1;
        module_debt.total_effort_hours += item.estimated_effort_hours;
    }

    // Calcular debt score por módulo
    for module_debt in by_module.values_mut() {
        module_debt.debt_score =
            calculate_debt_score(module_debt.debt_count, module_debt.total_effort_hours);
    }

    // Calcular summary
    let summary = calculate_debt_summary(&debt_items);

    DebtTrackingResult {
        debt_items,
        summary,
        by_module,
    }
}

/// Detecta deuda de código
fn detect_code_debt(target_path: &str) -> Vec<DebtItem> {
    let mut items = Vec::new();

    // Pattern matching para deuda de código
    let patterns = vec![
        (r"TODO|FIXME", "Technical debt marker", 0.5, 1.0),
        (r"HACK|XXX", "Code hack detected", 1.0, 2.0),
        (
            r"console\.log\(",
            "Debug code left in production",
            0.25,
            0.5,
        ),
        (r"any", "TypeScript any type usage", 0.5, 1.0),
    ];

    for entry in WalkDir::new(target_path)
        .max_depth(3)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" || ext == "js" || ext == "jsx" {
                if let Ok(content) = fs::read_to_string(path) {
                    for (pattern, description, effort, cost) in &patterns {
                        if let Ok(regex) = Regex::new(pattern) {
                            let count = regex.find_iter(&content).count();
                            if count > 0 {
                                items.push(DebtItem {
                                    id: format!("code_debt_{}", uuid::Uuid::new_v4()),
                                    category: "code".to_string(),
                                    severity: determine_severity(*effort),
                                    description: format!("{}: {} occurrences", description, count),
                                    location: path.to_string_lossy().to_string(),
                                    estimated_effort_hours: effort * count as f64,
                                    estimated_cost: cost * count as f64 * 50.0, // $50/hour
                                    impact: 0.60,
                                    detected_at: chrono::Utc::now().to_rfc3339(),
                                    status: "open".to_string(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    items
}

/// Detecta deuda de tests
fn detect_test_debt(target_path: &str) -> Vec<DebtItem> {
    let mut items = Vec::new();

    // Contar archivos de código vs archivos de test
    let mut source_count = 0;
    let mut test_count = 0;

    for entry in WalkDir::new(target_path)
        .max_depth(3)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" {
                let path_str = path.to_string_lossy();
                if path_str.contains(".test.") || path_str.contains(".spec.") {
                    test_count += 1;
                } else if path_str.contains("src/") {
                    source_count += 1;
                }
            }
        }
    }

    // Calcular coverage ratio
    let coverage_ratio = if source_count > 0 {
        test_count as f64 / source_count as f64
    } else {
        1.0
    };

    if coverage_ratio < 0.5 {
        items.push(DebtItem {
            id: format!("test_debt_coverage_{}", uuid::Uuid::new_v4()),
            category: "test".to_string(),
            severity: "high".to_string(),
            description: format!(
                "Test coverage too low: {:.0}% (target: 50%+)",
                coverage_ratio * 100.0
            ),
            location: "src/".to_string(),
            estimated_effort_hours: (source_count as f64 * 0.5) - (test_count as f64 * 0.5),
            estimated_cost: ((source_count as f64 * 0.5) - (test_count as f64 * 0.5)) * 50.0,
            impact: 0.75,
            detected_at: chrono::Utc::now().to_rfc3339(),
            status: "open".to_string(),
        });
    }

    items
}

/// Detecta deuda de documentación
fn detect_documentation_debt(target_path: &str) -> Vec<DebtItem> {
    let mut items = Vec::new();

    // Check for README
    let readme_exists = fs::metadata(format!("{}/README.md", target_path)).is_ok();
    if !readme_exists {
        items.push(DebtItem {
            id: format!("doc_debt_readme_{}", uuid::Uuid::new_v4()),
            category: "documentation".to_string(),
            severity: "medium".to_string(),
            description: "README.md missing".to_string(),
            location: "README.md".to_string(),
            estimated_effort_hours: 2.0,
            estimated_cost: 100.0,
            impact: 0.50,
            detected_at: chrono::Utc::now().to_rfc3339(),
            status: "open".to_string(),
        });
    }

    // Check for API docs
    let api_docs_exists = fs::metadata(format!("{}/docs/API.md", target_path)).is_ok();
    if !api_docs_exists {
        items.push(DebtItem {
            id: format!("doc_debt_api_{}", uuid::Uuid::new_v4()),
            category: "documentation".to_string(),
            severity: "low".to_string(),
            description: "API documentation missing".to_string(),
            location: "docs/API.md".to_string(),
            estimated_effort_hours: 4.0,
            estimated_cost: 200.0,
            impact: 0.40,
            detected_at: chrono::Utc::now().to_rfc3339(),
            status: "open".to_string(),
        });
    }

    items
}

/// Detecta deuda de configuración
fn detect_configuration_debt(target_path: &str) -> Vec<DebtItem> {
    let mut items = Vec::new();

    // Check for outdated dependencies
    if let Ok(package_json) = fs::read_to_string(format!("{}/package.json", target_path)) {
        if let Ok(package) = serde_json::from_str::<serde_json::Value>(&package_json) {
            if let Some(dependencies) = package.get("dependencies") {
                // Simplificado: en producción esto usaría npm outdated
                if dependencies.as_object().map(|d| d.len()).unwrap_or(0) > 20 {
                    items.push(DebtItem {
                        id: format!("config_debt_deps_{}", uuid::Uuid::new_v4()),
                        category: "configuration".to_string(),
                        severity: "low".to_string(),
                        description: "Many dependencies - consider pruning".to_string(),
                        location: "package.json".to_string(),
                        estimated_effort_hours: 2.0,
                        estimated_cost: 100.0,
                        impact: 0.30,
                        detected_at: chrono::Utc::now().to_rfc3339(),
                        status: "open".to_string(),
                    });
                }
            }
        }
    }

    items
}

/// Extrae el nombre del módulo de la ubicación
fn extract_module_name(location: &str) -> String {
    let parts: Vec<&str> = location.split('/').collect();
    if parts.len() >= 2 {
        parts[parts.len() - 2].to_string()
    } else {
        "root".to_string()
    }
}

/// Calcula el debt score de un módulo (0-100)
fn calculate_debt_score(debt_count: usize, total_effort_hours: f64) -> f64 {
    // Más deuda = score más alto
    let base_score = (debt_count as f64 * 10.0).min(50.0);
    let effort_score = (total_effort_hours * 2.0).min(50.0);
    base_score + effort_score
}

/// Determina la severidad basada en effort
fn determine_severity(effort: f64) -> String {
    if effort >= 2.0 {
        "high".to_string()
    } else if effort >= 1.0 {
        "medium".to_string()
    } else {
        "low".to_string()
    }
}

/// Calcula el summary de deuda
fn calculate_debt_summary(items: &[DebtItem]) -> DebtSummary {
    let mut summary = DebtSummary {
        total_items: items.len(),
        total_effort_hours: 0.0,
        total_cost: 0.0,
        by_severity: HashMap::new(),
        by_category: HashMap::new(),
    };

    for item in items {
        summary.total_effort_hours += item.estimated_effort_hours;
        summary.total_cost += item.estimated_cost;

        *summary
            .by_severity
            .entry(item.severity.clone())
            .or_insert(0) += 1;
        *summary
            .by_category
            .entry(item.category.clone())
            .or_insert(0) += 1;
    }

    summary
}
