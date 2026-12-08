//! Subagente de Auto-Discovery - Detección automática de necesidades
//!
//! Este módulo implementa el subagente que descubre automáticamente:
//! - Dependencias faltantes
//! - Tests no cubiertos
//! - Configuraciones inconsistentes
//! - Vulnerabilidades de seguridad
//! - Gaps de arquitectura
//! - Deuda técnica

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::fs;
use walkdir::WalkDir;

/// Subagente para auto-discovery de necesidades
pub struct AutoDiscoveryAgent;

#[async_trait]
impl Subagent for AutoDiscoveryAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Extraer target_path del task context si existe
        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        // Ejecutar auto-discovery
        let discovery_result = run_auto_discovery(target_path).await;

        let result = serde_json::json!({
            "discovery_type": "auto_discovery",
            "needs": discovery_result.needs,
            "summary": discovery_result.summary,
            "target_path": target_path,
            "discovered_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "AutoDiscoveryAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "dependency_analysis".to_string(),
            "test_coverage_detection".to_string(),
            "architecture_gaps".to_string(),
            "configuration_audit".to_string(),
            "security_vulnerabilities".to_string(),
            "technical_debt_detection".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5 // Alta prioridad
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(AutoDiscoveryAgent)
    }
}

/// Directorios excluidos del scan — espejo de las exclusiones esenciales de
/// .gitignore (deps, builds, caches, dirs ocultos). Sin esto el walker entra a
/// node_modules/target y el scan se vuelve inutilizable en repos grandes.
const EXCLUDED_DIR_NAMES: &[&str] = &[
    "node_modules",
    "target",
    "dist",
    "build",
    "out",
    "coverage",
    "htmlcov",
    "playwright-report",
    "test-results",
    "_attic",
    "backups",
    "vendor",
    "vcpkg",
];

/// Walker filtrado: no desciende a directorios de deps/build/cache/ocultos.
fn source_walker(
    root: &str,
    max_depth: usize,
) -> impl Iterator<Item = Result<walkdir::DirEntry, walkdir::Error>> {
    WalkDir::new(root)
        .max_depth(max_depth)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 || !e.file_type().is_dir() {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            if name.starts_with('.') {
                return false;
            }
            !EXCLUDED_DIR_NAMES.contains(&name.as_ref())
        })
}

/// Archivos que no deben gatillar hallazgos de secrets (fixtures, tests, mocks).
fn is_test_or_fixture_path(path: &str) -> bool {
    let p = path.replace('\\', "/").to_lowercase();
    p.contains(".test.")
        || p.contains(".spec.")
        || p.contains("__tests__")
        || p.contains("/test/")
        || p.contains("/tests/")
        || p.contains("fixture")
        || p.contains("/mock")
        || p.ends_with(".min.js")
}

/// Resultado del auto-discovery
struct DiscoveryResult {
    needs: Vec<DiscoveredNeed>,
    summary: DiscoverySummary,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DiscoveredNeed {
    id: String,
    need_type: String,
    severity: String,
    description: String,
    impact: f64,
    auto_fixable: bool,
    suggested_action: String,
    location: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DiscoverySummary {
    total: usize,
    critical: usize,
    high: usize,
    medium: usize,
    low: usize,
}

/// Ejecuta el auto-discovery del codebase
async fn run_auto_discovery(target_path: &str) -> DiscoveryResult {
    let mut needs = Vec::new();

    // 1. Análisis de dependencias
    needs.extend(analyze_dependencies(target_path));

    // 2. Detección de coverage de tests
    needs.extend(detect_test_coverage_gaps(target_path));

    // 3. Auditoría de configuración
    needs.extend(audit_configuration(target_path));

    // 4. Detección de vulnerabilidades de seguridad
    needs.extend(detect_security_vulnerabilities(target_path));

    // 5. Análisis de deuda técnica
    needs.extend(detect_technical_debt(target_path));

    // Calcular summary
    let summary = calculate_summary(&needs);

    DiscoveryResult { needs, summary }
}

/// Analiza dependencias faltantes
fn analyze_dependencies(target_path: &str) -> Vec<DiscoveredNeed> {
    let mut needs = Vec::new();

    // Leer package.json si existe
    if let Ok(package_json) = fs::read_to_string(format!("{}/package.json", target_path)) {
        if let Ok(package) = serde_json::from_str::<serde_json::Value>(&package_json) {
            let dependencies = package.get("dependencies").and_then(|d| d.as_object());
            let dev_dependencies = package.get("devDependencies").and_then(|d| d.as_object());

            // Check for common missing dependencies
            let common_deps = vec![
                ("zod", "Validation library missing in input validation"),
                ("axios", "HTTP client library missing"),
                ("lodash", "Utility library for common operations"),
            ];

            for (dep, reason) in common_deps {
                let has_dep = dependencies.map(|d| d.contains_key(dep)).unwrap_or(false)
                    || dev_dependencies
                        .map(|d| d.contains_key(dep))
                        .unwrap_or(false);

                if !has_dep {
                    needs.push(DiscoveredNeed {
                        id: format!("dep_missing_{}", dep),
                        need_type: "dependency".to_string(),
                        severity: "medium".to_string(),
                        description: reason.to_string(),
                        impact: 0.65,
                        auto_fixable: true,
                        suggested_action: format!("npm install {}", dep),
                        location: Some("package.json".to_string()),
                    });
                }
            }
        }
    }

    needs
}

/// Detecta gaps de coverage de tests
fn detect_test_coverage_gaps(target_path: &str) -> Vec<DiscoveredNeed> {
    let mut needs = Vec::new();

    // Recorrer directorio buscando archivos .ts/.tsx sin tests correspondientes
    let mut source_files = Vec::new();
    let mut test_files = Vec::new();

    for entry in source_walker(target_path, 3)
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" {
                let path_str = path.to_string_lossy().to_string();
                if !path_str.contains(".test.") && !path_str.contains(".spec.") {
                    source_files.push(path_str);
                } else {
                    test_files.push(path_str);
                }
            }
        }
    }

    // Identificar archivos sin tests
    for source_file in source_files {
        let file_name = source_file.split('/').next_back().unwrap_or("");
        let has_test = test_files
            .iter()
            .any(|test| test.contains(&file_name.replace(".ts", "").replace(".tsx", "")));

        if !has_test && source_file.contains("src/") {
            needs.push(DiscoveredNeed {
                id: format!("test_gap_{}", file_name.replace(".", "_")),
                need_type: "test_coverage".to_string(),
                severity: "medium".to_string(),
                description: format!("File {} has no test coverage", file_name),
                impact: 0.70,
                auto_fixable: true,
                suggested_action: format!("Generate unit tests for {}", file_name),
                location: Some(source_file),
            });
        }
    }

    needs
}

/// Audita configuraciones inconsistentes
fn audit_configuration(target_path: &str) -> Vec<DiscoveredNeed> {
    let mut needs = Vec::new();

    // Check for .env.example existence
    let env_example_exists = fs::metadata(format!("{}/.env.example", target_path)).is_ok();
    let env_exists = fs::metadata(format!("{}/.env", target_path)).is_ok();

    if env_exists && !env_example_exists {
        needs.push(DiscoveredNeed {
            id: "config_missing_env_example".to_string(),
            need_type: "configuration".to_string(),
            severity: "low".to_string(),
            description: ".env exists but .env.example is missing".to_string(),
            impact: 0.40,
            auto_fixable: true,
            suggested_action: "Create .env.example with all required environment variables"
                .to_string(),
            location: Some(".env.example".to_string()),
        });
    }

    // Check for TypeScript config
    let tsconfig_exists = fs::metadata(format!("{}/tsconfig.json", target_path)).is_ok();
    if !tsconfig_exists {
        needs.push(DiscoveredNeed {
            id: "config_missing_tsconfig".to_string(),
            need_type: "configuration".to_string(),
            severity: "high".to_string(),
            description: "TypeScript project missing tsconfig.json".to_string(),
            impact: 0.80,
            auto_fixable: true,
            suggested_action: "Initialize TypeScript with tsc --init".to_string(),
            location: Some("tsconfig.json".to_string()),
        });
    }

    needs
}

/// Detecta vulnerabilidades de seguridad
fn detect_security_vulnerabilities(target_path: &str) -> Vec<DiscoveredNeed> {
    let mut needs = Vec::new();

    // Check for hardcoded secrets — solo valores con pinta de secreto real:
    // >=12 chars entre comillas y no placeholders obvios. Se excluyen tests,
    // fixtures y mocks para evitar falsos positivos en fixtures de testing.
    let secret_patterns = vec![
        (
            r#"(?:API_KEY|SECRET|PASSWORD|TOKEN|PRIVATE_KEY)\s*[:=]\s*['"][^'"\s]{12,}['"]"#,
            "Hardcoded secret detected",
        ),
    ];
    // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
    let placeholder_values = [
        "placeholder", "example", "changeme", "your_", "xxxx", "dummy", "fake",
        "test", "sample", "insert", "replace", "todo",
    ];

    for entry in source_walker(target_path, 4)
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        let path_str = path.to_string_lossy().to_string();
        if is_test_or_fixture_path(&path_str) {
            continue;
        }
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" || ext == "js" || ext == "jsx" {
                if let Ok(content) = fs::read_to_string(path) {
                    for (pattern, reason) in &secret_patterns {
                        if let Ok(regex) = Regex::new(pattern) {
                            for m in regex.find_iter(&content) {
                                let matched = m.as_str().to_lowercase();
                                // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
                                let is_placeholder = placeholder_values
                                    .iter()
                                    .any(|p| matched.contains(p));
                                if !is_placeholder {
                                    needs.push(DiscoveredNeed {
                                        id: format!(
                                            "security_{}",
                                            path.file_name()
                                                .unwrap_or_default()
                                                .to_string_lossy()
                                        ),
                                        need_type: "security".to_string(),
                                        severity: "critical".to_string(),
                                        description: reason.to_string(),
                                        impact: 0.95,
                                        auto_fixable: false,
                                        suggested_action:
                                            "Move secrets to environment variables".to_string(),
                                        location: Some(path_str.clone()),
                                    });
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    needs
}

/// Detecta deuda técnica
fn detect_technical_debt(target_path: &str) -> Vec<DiscoveredNeed> {
    let mut needs = Vec::new();

    // Check for TODO/FIXME comments
    let todo_pattern = match Regex::new(r"TODO|FIXME|HACK|XXX") {
        Ok(p) => p,
        Err(e) => {
            tracing::error!("Failed to compile todo regex: {}", e);
            return needs;
        }
    };

    for entry in source_walker(target_path, 4)
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" || ext == "js" || ext == "jsx" || ext == "rs" {
                if let Ok(content) = fs::read_to_string(path) {
                    if todo_pattern.is_match(&content) {
                        let count = todo_pattern.find_iter(&content).count();
                        needs.push(DiscoveredNeed {
                            id: format!(
                                "debt_todo_{}",
                                path.file_name().unwrap_or_default().to_string_lossy()
                            ),
                            need_type: "technical_debt".to_string(),
                            severity: "low".to_string(),
                            description: format!("{} TODO/FIXME comments found", count),
                            impact: 0.35,
                            auto_fixable: false,
                            suggested_action: "Address or remove TODO comments".to_string(),
                            location: Some(path.to_string_lossy().to_string()),
                        });
                    }
                }
            }
        }
    }

    // Check for oversized files (>300 lines) — un archivo largo no es
    // necesariamente una "función larga"; se reporta como file_length.
    let line_count_regex = match Regex::new(r"\n") {
        Ok(r) => r,
        Err(e) => {
            tracing::error!("Failed to compile line_count regex: {}", e);
            return needs;
        }
    };
    for entry in source_walker(target_path, 4)
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if let Some(ext) = path.extension() {
            if ext == "ts" || ext == "tsx" || ext == "rs" {
                if let Ok(content) = fs::read_to_string(path) {
                    let line_count = line_count_regex.find_iter(&content).count();
                    if line_count > 300 {
                        needs.push(DiscoveredNeed {
                            id: format!(
                                "debt_long_file_{}",
                                path.file_name().unwrap_or_default().to_string_lossy()
                            ),
                            need_type: "technical_debt".to_string(),
                            severity: "medium".to_string(),
                            description: format!("File has {} lines (threshold 300)", line_count),
                            impact: 0.40,
                            auto_fixable: true,
                            suggested_action: "Consider splitting into smaller modules".to_string(),
                            location: Some(path.to_string_lossy().to_string()),
                        });
                    }
                }
            }
        }
    }

    needs
}

/// Calcula el summary de necesidades
fn calculate_summary(needs: &[DiscoveredNeed]) -> DiscoverySummary {
    let mut summary = DiscoverySummary {
        total: needs.len(),
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
    };

    for need in needs {
        match need.severity.as_str() {
            "critical" => summary.critical += 1,
            "high" => summary.high += 1,
            "medium" => summary.medium += 1,
            "low" => summary.low += 1,
            _ => {}
        }
    }

    summary
}