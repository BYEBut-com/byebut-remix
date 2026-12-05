use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::ffi::OsStr;
use std::fs;
use std::path::{Component, Path, PathBuf};
use walkdir::{DirEntry, WalkDir};

const MAX_DEPTH: usize = 12;
const MAX_FILES: usize = 3_000;
const MAX_FILE_BYTES: u64 = 1_048_576;
const MAX_TOTAL_BYTES: u64 = 25 * 1_048_576;

#[derive(Debug, Serialize)]
pub struct AuditEvidence {
    pub path: String,
    pub line: usize,
    pub detail: String,
}

#[derive(Debug, Serialize)]
pub struct AuditFinding {
    pub id: String,
    pub layer: String,
    pub check: String,
    pub severity: String,
    pub risk_priority: u8,
    pub confidence: f64,
    pub title: String,
    pub recommendation: String,
    pub evidence: Vec<AuditEvidence>,
    pub producer: Option<String>,
    pub consumer: Option<String>,
    pub decision_source: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct IntegrityAuditRequest {
    #[serde(default)]
    pub objective: Option<String>,
    #[serde(default)]
    pub scope: Vec<String>,
    #[serde(default)]
    pub non_goals: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AuditLayerSummary {
    pub id: String,
    pub priority: u8,
    pub status: &'static str,
    pub checks: Vec<&'static str>,
    pub findings: usize,
    pub note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuditScopeSummary {
    pub objective: String,
    pub requested: Vec<String>,
    pub resolved: Vec<String>,
    pub hard_exclusions: Vec<&'static str>,
    pub non_goals: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AuditPolicySummary {
    pub mode: &'static str,
    pub writes_performed: bool,
    pub commands_executed: bool,
    pub secret_values_returned: bool,
    pub rules: Vec<&'static str>,
}

#[derive(Debug, Serialize)]
pub struct SecretScanStatus {
    pub status: &'static str,
    pub reason: &'static str,
}

#[derive(Debug, Serialize)]
pub struct IntegrityAuditResponse {
    pub status: &'static str,
    pub scope: AuditScopeSummary,
    pub policy: AuditPolicySummary,
    pub layers: Vec<AuditLayerSummary>,
    pub scanned_files: usize,
    pub scanned_bytes: u64,
    pub skipped_large_files: usize,
    pub scan_errors: usize,
    pub limit_reached: bool,
    pub secret_scan: SecretScanStatus,
    pub findings: Vec<AuditFinding>,
}

#[derive(Debug, Serialize)]
struct IntegrityAuditError {
    status: &'static str,
    error: String,
}

struct ScanResult {
    files: BTreeMap<String, String>,
    scanned_files: usize,
    scanned_bytes: u64,
    skipped_large_files: usize,
    scan_errors: usize,
    limit_reached: bool,
}

pub async fn integrity_audit_handler(
    _auth: super::agent::AgentAuth,
    request: web::Json<IntegrityAuditRequest>,
) -> impl Responder {
    match audit_workspace(&request) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(error) => HttpResponse::InternalServerError().json(IntegrityAuditError {
            status: "error",
            error,
        }),
    }
}

fn audit_workspace(request: &IntegrityAuditRequest) -> Result<IntegrityAuditResponse, String> {
    let root = resolve_workspace_root()?;
    let scope_roots = resolve_scope(&root, &request.scope)?;
    let scan = scan_workspace(&root, &scope_roots);
    let analysis_incomplete = scan.limit_reached || scan.scan_errors > 0;
    let mut findings = correlate_workflows(&scan.files, analysis_incomplete);
    findings.extend(find_duplicate_files(&scan.files));
    findings.extend(find_unmounted_rust_api_modules(
        &scan.files,
        analysis_incomplete,
    ));
    for finding in &mut findings {
        finding.risk_priority = risk_priority(&finding.severity, finding.confidence);
    }
    findings.sort_by(|left, right| {
        right
            .risk_priority
            .cmp(&left.risk_priority)
            .then_with(|| left.id.cmp(&right.id))
    });
    let layers = build_layer_summaries(&findings, analysis_incomplete);

    Ok(IntegrityAuditResponse {
        status: audit_status(analysis_incomplete),
        scope: AuditScopeSummary {
            objective: request.objective.clone().unwrap_or_else(|| {
                "Correlacionar configuracion, workflows, targets y consumidores con evidencia local".to_string()
            }),
            requested: request.scope.clone(),
            resolved: scope_roots.iter().map(|path| path_string(path)).collect(),
            hard_exclusions: hard_exclusions(),
            non_goals: request.non_goals.clone(),
        },
        policy: AuditPolicySummary {
            mode: "read_only",
            writes_performed: false,
            commands_executed: false,
            secret_values_returned: false,
            rules: vec![
                "No modifica archivos ni ejecuta fixes automáticamente",
                "No lee ni devuelve archivos .env, datos locales o secretos",
                "No ejecuta comandos externos ni escanea historia Git desde este endpoint",
                "Un análisis limitado se informa como partial",
            ],
        },
        layers,
        scanned_files: scan.scanned_files,
        scanned_bytes: scan.scanned_bytes,
        skipped_large_files: scan.skipped_large_files,
        scan_errors: scan.scan_errors,
        limit_reached: scan.limit_reached,
        secret_scan: SecretScanStatus {
            status: "skipped",
            reason: "El escaneo historico Gitleaks no esta habilitado en este endpoint.",
        },
        findings,
    })
}

fn audit_status(analysis_incomplete: bool) -> &'static str {
    if analysis_incomplete {
        "partial"
    } else {
        "complete"
    }
}

fn resolve_scope(root: &Path, requested: &[String]) -> Result<Vec<PathBuf>, String> {
    requested
        .iter()
        .map(|path| canonical_workspace_path(root, Path::new(path)))
        .collect()
}

fn hard_exclusions() -> Vec<&'static str> {
    vec![
        ".git",
        ".env*",
        "node_modules",
        "target/build outputs/coverage",
        "server/data",
        "backups and editor temporary files",
    ]
}

fn scope_entry(root: &Path, entry: &DirEntry, scopes: &[PathBuf]) -> bool {
    if scopes.is_empty() || entry.depth() == 0 {
        return true;
    }
    let Ok(path) = fs::canonicalize(entry.path()) else {
        return false;
    };
    if !path.starts_with(root) {
        return false;
    }
    scopes
        .iter()
        .any(|scope| path.starts_with(scope) || scope.starts_with(&path))
}

fn resolve_workspace_root() -> Result<PathBuf, String> {
    let configured = std::env::var_os("BYEBUT_WORKSPACE_ROOT");
    resolve_workspace_root_from(configured.as_deref(), Path::new(env!("CARGO_MANIFEST_DIR")))
}

fn resolve_workspace_root_from(
    configured: Option<&OsStr>,
    manifest_dir: &Path,
) -> Result<PathBuf, String> {
    let candidate = match configured {
        Some(value) if !value.is_empty() => {
            let configured_path = PathBuf::from(value);
            if !configured_path.is_absolute() {
                return Err("BYEBUT_WORKSPACE_ROOT debe ser una ruta absoluta".to_string());
            }
            configured_path
        }
        _ => manifest_dir.parent().unwrap_or(manifest_dir).to_path_buf(),
    };
    let root = fs::canonicalize(&candidate)
        .map_err(|_| "No se pudo resolver la raiz del workspace".to_string())?;
    if !root.is_dir() {
        return Err("La raiz del workspace no es un directorio".to_string());
    }
    Ok(root)
}

fn canonical_workspace_path(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    if relative.is_absolute()
        || relative.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err("La ruta solicitada sale de la raiz del workspace".to_string());
    }

    let canonical = fs::canonicalize(root.join(relative))
        .map_err(|_| "No se pudo resolver la ruta dentro del workspace".to_string())?;
    if !canonical.starts_with(root) {
        return Err("La ruta solicitada sale de la raiz del workspace".to_string());
    }
    Ok(canonical)
}

fn scan_workspace(root: &Path, scopes: &[PathBuf]) -> ScanResult {
    let mut result = ScanResult {
        files: BTreeMap::new(),
        scanned_files: 0,
        scanned_bytes: 0,
        skipped_large_files: 0,
        scan_errors: 0,
        limit_reached: false,
    };

    let mut visited_files = 0;
    let walker = WalkDir::new(root)
        .follow_links(false)
        .max_depth(MAX_DEPTH)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(|entry| !excluded_entry(root, entry) && scope_entry(root, entry, scopes));

    for entry in walker {
        let entry = match entry {
            Ok(entry) => entry,
            Err(_) => {
                result.scan_errors += 1;
                continue;
            }
        };
        if entry.depth() >= MAX_DEPTH
            && entry.file_type().is_dir()
            && entry
                .path()
                .read_dir()
                .map(|mut children| children.next().is_some())
                .unwrap_or(false)
        {
            result.limit_reached = true;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        if visited_files >= MAX_FILES {
            result.limit_reached = true;
            break;
        }
        visited_files += 1;
        let relative = match entry.path().strip_prefix(root) {
            Ok(path) => path,
            Err(_) => {
                result.scan_errors += 1;
                continue;
            }
        };
        let canonical = match canonical_workspace_path(root, relative) {
            Ok(path) => path,
            Err(_) => {
                result.scan_errors += 1;
                continue;
            }
        };
        let metadata = match fs::metadata(&canonical) {
            Ok(metadata) => metadata,
            Err(_) => {
                result.scan_errors += 1;
                continue;
            }
        };
        if is_excluded(relative, false) {
            continue;
        }
        if file_exceeds_size_limit(metadata.len()) {
            result.skipped_large_files += 1;
            continue;
        }
        if result.scanned_bytes.saturating_add(metadata.len()) > MAX_TOTAL_BYTES {
            result.limit_reached = true;
            break;
        }

        result.scanned_files += 1;
        result.scanned_bytes += metadata.len();
        let bytes = match fs::read(&canonical) {
            Ok(bytes) => bytes,
            Err(_) => {
                result.scan_errors += 1;
                continue;
            }
        };
        if let Ok(content) = String::from_utf8(bytes) {
            result.files.insert(path_string(relative), content);
        }
    }
    result
}

fn excluded_entry(root: &Path, entry: &DirEntry) -> bool {
    if entry.depth() == 0 {
        return false;
    }
    entry
        .path()
        .strip_prefix(root)
        .map(|relative| is_excluded(relative, entry.file_type().is_dir()))
        .unwrap_or(true)
}

fn is_excluded(relative: &Path, is_directory: bool) -> bool {
    let components: Vec<String> = relative
        .components()
        .filter_map(|component| component.as_os_str().to_str())
        .map(str::to_ascii_lowercase)
        .collect();
    if components.iter().any(|component| {
        component == ".git"
            || component.starts_with(".env")
            || component == "node_modules"
            || component == "target"
            || component == "build"
            || component == "builds"
            || component == "dist"
            || component == "coverage"
            || component == ".next"
            || component == ".turbo"
            || component == "backup"
            || component == "backups"
    }) {
        return true;
    }
    if components
        .windows(2)
        .any(|pair| pair[0] == "server" && pair[1] == "data")
    {
        return true;
    }
    if !is_directory {
        let name = components.last().map(String::as_str).unwrap_or_default();
        return name.ends_with(".bak")
            || name.ends_with(".backup")
            || name.ends_with(".orig")
            || name.ends_with(".old")
            || name.ends_with(".swp")
            || name.ends_with('~');
    }
    false
}

fn path_string(path: &Path) -> String {
    path.components()
        .map(|component| component.as_os_str().to_string_lossy())
        .collect::<Vec<_>>()
        .join("/")
}

fn file_exceeds_size_limit(size: u64) -> bool {
    size > MAX_FILE_BYTES
}

fn correlate_workflows(
    files: &BTreeMap<String, String>,
    analysis_incomplete: bool,
) -> Vec<AuditFinding> {
    let mut findings = Vec::new();
    let packages = collect_package_scripts(files);
    let cargo_packages = collect_cargo_targets(files);
    let node_requirement = find_node_requirement(files);

    for (workflow_path, content) in files.iter().filter(|(path, _)| {
        path.starts_with(".github/workflows/")
            && (path.ends_with(".yml") || path.ends_with(".yaml"))
    }) {
        findings.extend(find_missing_npm_scripts(
            workflow_path,
            content,
            files,
            &packages,
            analysis_incomplete,
        ));
        findings.extend(find_missing_cargo_targets(
            workflow_path,
            content,
            &cargo_packages,
            analysis_incomplete,
        ));
        if let Some((requirement, requirement_path)) = &node_requirement {
            findings.extend(find_node_runtime_mismatches(
                workflow_path,
                content,
                requirement,
                requirement_path,
            ));
        }
    }
    findings.sort_by(|left, right| left.id.cmp(&right.id));
    findings
}

fn risk_priority(severity: &str, confidence: f64) -> u8 {
    let base = match severity {
        "critical" => 100.0,
        "high" => 80.0,
        "medium" => 55.0,
        _ => 25.0,
    };
    (base * confidence.clamp(0.0, 1.0)).round() as u8
}

fn find_duplicate_files(files: &BTreeMap<String, String>) -> Vec<AuditFinding> {
    let mut by_digest: HashMap<String, Vec<(String, usize)>> = HashMap::new();
    for (path, content) in files {
        if content.len() < 128 || is_historical_path(path) {
            continue;
        }
        let digest = hex::encode(Sha256::digest(content.as_bytes()));
        by_digest
            .entry(digest)
            .or_default()
            .push((path.clone(), content.len()));
    }

    let mut findings = Vec::new();
    for (digest, mut paths) in by_digest {
        if paths.len() < 2 {
            continue;
        }
        paths.sort_by(|left, right| left.0.cmp(&right.0));
        let canonical = paths[0].0.clone();
        let bytes = paths[0].1;
        findings.push(AuditFinding {
            id: format!("duplicate-content:{}", &digest[..12]),
            layer: "duplication".to_string(),
            check: "identical_maintained_files".to_string(),
            severity: "low".to_string(),
            risk_priority: risk_priority("low", 0.90),
            confidence: 0.90,
            title: format!("{} archivos mantenidos tienen contenido idéntico", paths.len()),
            recommendation: "Verificar si comparten consumidor y contrato antes de consolidar; no borrar copias automáticamente.".to_string(),
            evidence: paths
                .iter()
                .map(|(path, _)| AuditEvidence {
                    path: path.clone(),
                    line: 1,
                    detail: format!("SHA-256 idéntico; {bytes} bytes"),
                })
                .collect(),
            producer: Some(canonical.clone()),
            consumer: Some(paths.iter().skip(1).map(|(path, _)| path.clone()).collect::<Vec<_>>().join(", ")),
            decision_source: None,
        });
    }
    findings
}

fn is_historical_path(path: &str) -> bool {
    path.split('/')
        .any(|component| matches!(component, "archive" | "archived" | "backups"))
        || path.ends_with(".map")
}

fn find_unmounted_rust_api_modules(
    files: &BTreeMap<String, String>,
    analysis_incomplete: bool,
) -> Vec<AuditFinding> {
    if analysis_incomplete {
        return Vec::new();
    }
    let Some(api_modules) = files.get("rust-sidecar/src/api/mod.rs") else {
        return Vec::new();
    };
    let Some(main) = files.get("rust-sidecar/src/main.rs") else {
        return Vec::new();
    };
    let declaration = regex::Regex::new(r"(?m)^\s*pub\s+mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*;")
        .expect("static regex must compile");
    let route_function = regex::Regex::new(r"pub\s+fn\s+[A-Za-z0-9_]*routes\s*\(")
        .expect("static regex must compile");
    let mut findings = Vec::new();

    for capture in declaration.captures_iter(api_modules) {
        let Some(module) = capture.get(1).map(|value| value.as_str()) else {
            continue;
        };
        let module_path = format!("rust-sidecar/src/api/{module}.rs");
        let Some(source) = files.get(&module_path) else {
            continue;
        };
        let declares_routes =
            source.contains("pub fn configure_") || route_function.is_match(source);
        if !declares_routes || is_api_module_consumed(files, module, main) {
            continue;
        }
        let module_line = api_modules
            .lines()
            .position(|line| line.contains(&format!("pub mod {module};")))
            .map(|line| line + 1)
            .unwrap_or(1);
        findings.push(AuditFinding {
            id: format!("api-module-unmounted:{module}"),
            layer: "api_consumers".to_string(),
            check: "route_module_declared_but_not_mounted".to_string(),
            severity: "medium".to_string(),
            risk_priority: risk_priority("medium", 0.65),
            confidence: 0.65,
            title: format!("El módulo API {module} declara rutas, pero no aparece conectado desde main.rs"),
            recommendation: "Verificar el árbol de scopes y registrar el router si ningún router padre lo consume.".to_string(),
            evidence: vec![
                AuditEvidence {
                    path: "rust-sidecar/src/api/mod.rs".to_string(),
                    line: module_line,
                    detail: format!("El módulo {module} está declarado públicamente."),
                },
                AuditEvidence {
                    path: module_path.clone(),
                    line: 1,
                    detail: "El archivo contiene una función pública de configuración de rutas.".to_string(),
                },
                AuditEvidence {
                    path: "rust-sidecar/src/main.rs".to_string(),
                    line: 1,
                    detail: format!("No se encontró una referencia api::{module}:: en el entrypoint."),
                },
            ],
            producer: Some(module_path),
            consumer: Some("rust-sidecar/src/main.rs".to_string()),
            decision_source: Some("rust-sidecar/src/main.rs".to_string()),
        });
    }
    findings
}

fn is_api_module_consumed(files: &BTreeMap<String, String>, module: &str, main: &str) -> bool {
    if main.contains(&format!("api::{module}::")) {
        return true;
    }
    let direct_reference = format!("crate::api::{module}::");
    files.iter().any(|(path, content)| {
        path.starts_with("rust-sidecar/src/api/") && content.contains(&direct_reference)
    })
}

fn build_layer_summaries(
    findings: &[AuditFinding],
    analysis_incomplete: bool,
) -> Vec<AuditLayerSummary> {
    let definitions: [(&str, u8, Vec<&str>, bool); 7] = [
        (
            "workspace_inventory",
            1,
            vec!["scope", "resource limits", "hard exclusions"],
            true,
        ),
        (
            "ci_contracts",
            2,
            vec!["npm scripts", "Cargo targets"],
            true,
        ),
        ("ci_runtime", 3, vec!["Node version versus .nvmrc"], true),
        (
            "api_consumers",
            4,
            vec!["declared route modules versus main mount"],
            true,
        ),
        (
            "duplication",
            5,
            vec!["identical maintained file content"],
            true,
        ),
        ("schema_indexes", 6, vec![], false),
        ("secret_history", 0, vec![], false),
    ];
    definitions
        .into_iter()
        .map(|(id, priority, checks, implemented)| {
            let count = findings.iter().filter(|finding| finding.layer == id).count();
            AuditLayerSummary {
                id: id.to_string(),
                priority,
                status: if !implemented { "skipped" } else if analysis_incomplete { "partial" } else { "complete" },
                checks,
                findings: count,
                note: if !implemented {
                    Some("Esta capa todavía no tiene un detector conectado en el runtime.".to_string())
                } else if analysis_incomplete {
                    Some("El inventario alcanzó límites o tuvo errores; las ausencias no son concluyentes.".to_string())
                } else {
                    None
                },
            }
        })
        .collect()
}

fn collect_package_scripts(files: &BTreeMap<String, String>) -> HashMap<String, HashSet<String>> {
    let mut packages = HashMap::new();
    for (path, content) in files
        .iter()
        .filter(|(path, _)| path.ends_with("package.json"))
    {
        let scripts = serde_json::from_str::<serde_json::Value>(content)
            .ok()
            .and_then(|value| value.get("scripts").cloned())
            .and_then(|value| value.as_object().cloned())
            .map(|scripts| scripts.keys().cloned().collect())
            .unwrap_or_default();
        packages.insert(parent_path(path), scripts);
    }
    packages
}

fn find_missing_npm_scripts(
    workflow_path: &str,
    content: &str,
    files: &BTreeMap<String, String>,
    packages: &HashMap<String, HashSet<String>>,
    analysis_incomplete: bool,
) -> Vec<AuditFinding> {
    let command_pattern =
        regex::Regex::new(r"\bnpm\s+(?:run\s+([A-Za-z0-9:_-]+)|(test|start|stop|restart)\b)")
            .expect("static regex must compile");
    let mut findings = Vec::new();
    for (line_index, line) in content.lines().enumerate() {
        for captures in command_pattern.captures_iter(line) {
            let is_npm_run = captures.get(1).is_some();
            let script = captures
                .get(1)
                .or_else(|| captures.get(2))
                .map(|value| value.as_str())
                .unwrap_or_default();
            let contexts = package_contexts(content, line_index, line, packages);
            let missing_contexts: Vec<String> = contexts
                .into_iter()
                .filter(|context| {
                    let manifest_path = join_path(context, "package.json");
                    if files.contains_key(&manifest_path) && !packages.contains_key(context) {
                        return false;
                    }
                    if analysis_incomplete && !packages.contains_key(context) {
                        return false;
                    }
                    !packages
                        .get(context)
                        .map(|scripts| scripts.contains(script))
                        .unwrap_or(false)
                })
                .collect();
            for context in missing_contexts {
                let package_path = join_path(&context, "package.json");
                findings.push(AuditFinding {
                    id: format!("workflow-script:{workflow_path}:{}:{script}:{context}", line_index + 1),
                    layer: "ci_contracts".to_string(),
                    check: "workflow_script_exists".to_string(),
                    severity: "high".to_string(),
                    risk_priority: risk_priority("high", 0.98),
                    confidence: 0.98,
                    title: format!("El workflow solicita un script npm inexistente: {script}"),
                    recommendation: "Corregir el nombre del script o declararlo en el package.json que consume este job.".to_string(),
                    evidence: vec![
                        AuditEvidence {
                            path: workflow_path.to_string(),
                            line: line_index + 1,
                            detail: if is_npm_run {
                                format!("Comando CI: npm run {script}")
                            } else {
                                format!("Comando CI: npm {script}")
                            },
                        },
                        AuditEvidence {
                            path: package_path.clone(),
                            line: manifest_line(files, &package_path),
                            detail: "El manifiesto del package consumidor no declara ese script.".to_string(),
                        },
                    ],
                    producer: Some(format!("GitHub Actions: {workflow_path}")),
                    consumer: Some(package_path.clone()),
                    decision_source: Some(package_path),
                });
            }
        }
    }
    findings
}

fn package_contexts(
    workflow: &str,
    line_index: usize,
    command_line: &str,
    packages: &HashMap<String, HashSet<String>>,
) -> Vec<String> {
    let mut dirs: Vec<String> = packages.keys().cloned().collect();
    dirs.sort();
    let lowered = command_line.to_ascii_lowercase();
    if let Some(directory) = dirs
        .iter()
        .find(|directory| !directory.is_empty() && lowered.contains(&format!("cd {directory}")))
    {
        return vec![directory.clone()];
    }
    let lines: Vec<&str> = workflow.lines().collect();
    let step_start = lines
        .iter()
        .take(line_index + 1)
        .enumerate()
        .rev()
        .find(|(_, candidate)| candidate.trim_start().starts_with("- "))
        .map(|(index, _)| index)
        .unwrap_or(line_index);
    let step_indent = lines[step_start].len() - lines[step_start].trim_start().len();
    let step_end = lines
        .iter()
        .enumerate()
        .skip(step_start + 1)
        .find(|(_, candidate)| {
            candidate.trim_start().starts_with("- ")
                && candidate.len() - candidate.trim_start().len() == step_indent
        })
        .map(|(index, _)| index)
        .unwrap_or(lines.len());
    let working_directory_pattern =
        regex::Regex::new(r#"^\s*working-directory:\s*['"]?([^'"\s]+)"#)
            .expect("static regex must compile");
    let step_directory = lines[step_start..step_end].iter().find_map(|candidate| {
        working_directory_pattern
            .captures(candidate)
            .and_then(|captures| captures.get(1))
            .map(|value| {
                value
                    .as_str()
                    .trim_end_matches('/')
                    .trim_end_matches('\\')
                    .to_string()
            })
    });
    if let Some(directory) = step_directory {
        if let Some(environment_key) = regex::Regex::new(r"env\.([A-Za-z_][A-Za-z0-9_]*)")
            .expect("static regex must compile")
            .captures(&directory)
            .and_then(|captures| captures.get(1))
            .map(|value| value.as_str())
        {
            let environment_pattern =
                regex::Regex::new(&format!(r#"^\s*{environment_key}:\s*['"]?([^'"\s]+)"#))
                    .expect("static regex must compile");
            if let Some(value) = lines.iter().find_map(|candidate| {
                environment_pattern
                    .captures(candidate)
                    .and_then(|captures| captures.get(1))
                    .map(|value| value.as_str().to_string())
            }) {
                return vec![value
                    .trim_start_matches("./")
                    .trim_end_matches('/')
                    .to_string()];
            }
        }
        if !directory.contains("${{") {
            let normalized = directory.trim_start_matches("./").trim_end_matches('/');
            return vec![if normalized == "." {
                String::new()
            } else {
                normalized.to_string()
            }];
        }
    }
    if workflow.contains("matrix.workspace") || workflow.contains("working-directory: ${{") {
        let workspace_pattern =
            regex::Regex::new(r"workspace:\s*\[([^\]]+)\]").expect("static regex must compile");
        if let Some(captures) = workspace_pattern.captures(workflow) {
            let declared: Vec<String> = captures
                .get(1)
                .map(|value| {
                    value
                        .as_str()
                        .split(',')
                        .map(|entry| {
                            entry
                                .trim()
                                .trim_matches(|character| character == '\'' || character == '"')
                                .to_string()
                        })
                        .collect()
                })
                .unwrap_or_default();
            let selected: Vec<String> = declared
                .into_iter()
                .filter(|directory| packages.contains_key(directory))
                .collect();
            if !selected.is_empty() {
                return selected;
            }
        }
        dirs.retain(|directory| !directory.is_empty());
        return dirs;
    }
    if packages.contains_key("") || dirs.is_empty() {
        vec![String::new()]
    } else {
        dirs
    }
}

struct CargoPackageTargets {
    name: String,
    manifest_path: String,
    targets: HashMap<String, HashSet<String>>,
}

fn collect_cargo_targets(files: &BTreeMap<String, String>) -> Vec<CargoPackageTargets> {
    let mut packages = Vec::new();
    for (manifest_path, content) in files
        .iter()
        .filter(|(path, _)| path.ends_with("Cargo.toml"))
    {
        let Ok(manifest) = content.parse::<toml::Value>() else {
            continue;
        };
        let Some(name) = manifest
            .get("package")
            .and_then(|package| package.get("name"))
            .and_then(toml::Value::as_str)
            .map(str::to_string)
        else {
            continue;
        };
        let base = parent_path(manifest_path);
        let mut targets: HashMap<String, HashSet<String>> = HashMap::new();

        if let Some(library) = manifest.get("lib") {
            let target_name = library
                .get("name")
                .and_then(toml::Value::as_str)
                .unwrap_or(&name)
                .replace('-', "_");
            let source = library
                .get("path")
                .and_then(toml::Value::as_str)
                .unwrap_or("src/lib.rs");
            add_cargo_target(&mut targets, "lib", &target_name, &base, source, files);
        } else {
            add_cargo_target(
                &mut targets,
                "lib",
                &name.replace('-', "_"),
                &base,
                "src/lib.rs",
                files,
            );
        }

        if let Some(bins) = manifest.get("bin").and_then(toml::Value::as_array) {
            for bin in bins {
                if let Some(target_name) = bin.get("name").and_then(toml::Value::as_str) {
                    let default_source = if target_name == name {
                        "src/main.rs".to_string()
                    } else {
                        format!("src/bin/{target_name}.rs")
                    };
                    let source = bin
                        .get("path")
                        .and_then(toml::Value::as_str)
                        .unwrap_or(&default_source);
                    add_cargo_target(&mut targets, "bin", target_name, &base, source, files);
                }
            }
        }
        add_cargo_target(&mut targets, "bin", &name, &base, "src/main.rs", files);

        for test in array_of_tables(Some(&manifest), "test") {
            if let Some(target_name) = test.get("name").and_then(toml::Value::as_str) {
                let default_source = format!("tests/{target_name}.rs");
                let source = test
                    .get("path")
                    .and_then(toml::Value::as_str)
                    .unwrap_or(&default_source);
                add_cargo_target(&mut targets, "test", target_name, &base, source, files);
            }
        }

        for path in files.keys() {
            let prefix = if base.is_empty() {
                "tests/".to_string()
            } else {
                format!("{base}/tests/")
            };
            let Some(relative) = path.strip_prefix(&prefix) else {
                continue;
            };
            if let Some(target_name) = relative
                .strip_suffix(".rs")
                .filter(|value| !value.contains('/'))
            {
                add_cargo_target(
                    &mut targets,
                    "test",
                    target_name,
                    &base,
                    &format!("tests/{relative}"),
                    files,
                );
            }
        }
        for path in files.keys() {
            let prefix = if base.is_empty() {
                "src/bin/".to_string()
            } else {
                format!("{base}/src/bin/")
            };
            if let Some(relative) = path.strip_prefix(&prefix) {
                if let Some(target_name) = relative
                    .strip_suffix(".rs")
                    .filter(|value| !value.contains('/'))
                {
                    add_cargo_target(&mut targets, "bin", target_name, &base, path, files);
                }
            }
        }

        packages.push(CargoPackageTargets {
            name,
            manifest_path: manifest_path.clone(),
            targets,
        });
    }
    packages
}

fn array_of_tables<'a>(value: Option<&'a toml::Value>, key: &str) -> Vec<&'a toml::value::Table> {
    value
        .and_then(|value| value.get(key))
        .and_then(toml::Value::as_array)
        .map(|entries| entries.iter().filter_map(toml::Value::as_table).collect())
        .unwrap_or_default()
}

fn add_cargo_target(
    targets: &mut HashMap<String, HashSet<String>>,
    kind: &str,
    name: &str,
    base: &str,
    source: &str,
    files: &BTreeMap<String, String>,
) {
    let source_path = if base.is_empty() {
        source.to_string()
    } else {
        join_path(base, source)
    };
    if files.contains_key(&source_path) {
        targets
            .entry(kind.to_string())
            .or_default()
            .insert(name.to_string());
    }
}

fn find_missing_cargo_targets(
    workflow_path: &str,
    content: &str,
    packages: &[CargoPackageTargets],
    analysis_incomplete: bool,
) -> Vec<AuditFinding> {
    let command_pattern = regex::Regex::new(r"\bcargo\s+(test|check|build|clippy)\b([^#]*)")
        .expect("static regex must compile");
    let target_pattern = regex::Regex::new(r"--(test|bin)(?:\s+|=)([A-Za-z0-9_-]+)")
        .expect("static regex must compile");
    let package_pattern = regex::Regex::new(r"(?:-p|--package)(?:\s+|=)([A-Za-z0-9_-]+)")
        .expect("static regex must compile");
    let mut findings = Vec::new();
    for (line_index, line) in content.lines().enumerate() {
        for command in command_pattern.captures_iter(line) {
            let arguments = command
                .get(2)
                .map(|value| value.as_str())
                .unwrap_or_default();
            let Some(target) = target_pattern.captures(arguments) else {
                continue;
            };
            let kind = target
                .get(1)
                .map(|value| value.as_str())
                .unwrap_or_default();
            let name = target
                .get(2)
                .map(|value| value.as_str())
                .unwrap_or_default();
            let selected_package = package_pattern
                .captures(arguments)
                .and_then(|captures| captures.get(1))
                .map(|value| value.as_str());
            let candidates: Vec<&CargoPackageTargets> = packages
                .iter()
                .filter(|package| {
                    selected_package
                        .map(|selected| package.name == selected)
                        .unwrap_or(true)
                })
                .collect();
            let target_exists = candidates.iter().any(|package| {
                package
                    .targets
                    .get(kind)
                    .map(|targets| targets.contains(name))
                    .unwrap_or(false)
            });
            if target_exists {
                continue;
            }
            if analysis_incomplete {
                continue;
            }
            let manifest_path = candidates
                .first()
                .map(|package| package.manifest_path.clone())
                .or_else(|| {
                    packages
                        .first()
                        .map(|package| package.manifest_path.clone())
                })
                .unwrap_or_else(|| "rust-sidecar/Cargo.toml".to_string());
            let package_note = selected_package
                .map(|selected| format!(" para el package {selected}"))
                .unwrap_or_default();
            findings.push(AuditFinding {
                id: format!("cargo-target:{workflow_path}:{}:{kind}:{name}", line_index + 1),
                layer: "ci_contracts".to_string(),
                check: "workflow_cargo_target_exists".to_string(),
                severity: "high".to_string(),
                risk_priority: risk_priority("high", 0.98),
                confidence: 0.98,
                title: format!("El workflow solicita un target Cargo inexistente: {kind} {name}"),
                recommendation: format!("Corregir el nombre del target{package_note} o declarar el target y su archivo fuente en Cargo.toml."),
                evidence: vec![
                    AuditEvidence {
                        path: workflow_path.to_string(),
                        line: line_index + 1,
                        detail: format!("Comando CI solicita --{kind} {name}"),
                    },
                    AuditEvidence {
                        path: manifest_path.clone(),
                        line: 1,
                        detail: format!("No se encontro un target {kind} {name} existente en los manifiestos seleccionados."),
                    },
                ],
                producer: Some(format!("GitHub Actions: {workflow_path}")),
                consumer: Some(manifest_path.clone()),
                decision_source: Some(manifest_path),
            });
        }
    }
    findings
}

fn find_node_requirement(files: &BTreeMap<String, String>) -> Option<(u64, String)> {
    let (path, content) = files
        .get_key_value("landing-next/.nvmrc")
        .or_else(|| files.get_key_value(".nvmrc"))?;
    let major = parse_node_major(content.trim())?;
    Some((major, path.clone()))
}

fn parse_node_major(value: &str) -> Option<u64> {
    let normalized = value.trim().strip_prefix('v').unwrap_or(value.trim());
    let major = normalized.split('.').next()?;
    if major.is_empty() || !major.chars().all(|character| character.is_ascii_digit()) {
        return None;
    }
    major.parse().ok()
}

fn find_node_runtime_mismatches(
    workflow_path: &str,
    content: &str,
    required_major: &u64,
    requirement_path: &str,
) -> Vec<AuditFinding> {
    let version_pattern =
        regex::Regex::new(r#"node-version:\s*(?:['"]([^'"]+)['"]|(\$\{\{\s*[^}]+\s*\}\}|[^\s]+))"#)
            .expect("static regex must compile");
    let env_pattern = regex::Regex::new(r#"^\s*NODE_VERSION:\s*(?:['"]([^'"]+)['"]|([^\s]+))"#)
        .expect("static regex must compile");
    let mut configured_env = None;
    for line in content.lines() {
        if let Some(captures) = env_pattern.captures(line) {
            configured_env = captures
                .get(1)
                .or_else(|| captures.get(2))
                .map(|value| value.as_str().to_string());
            break;
        }
    }
    let mut findings = Vec::new();
    for (line_index, line) in content.lines().enumerate() {
        let Some(captures) = version_pattern.captures(line) else {
            continue;
        };
        let configured = captures
            .get(1)
            .or_else(|| captures.get(2))
            .map(|value| value.as_str())
            .unwrap_or_default();
        let configured = if configured.contains("NODE_VERSION") {
            configured_env.as_deref().unwrap_or(configured)
        } else {
            configured
        };
        let Some(actual_major) = parse_node_major(configured) else {
            continue;
        };
        if actual_major == *required_major {
            continue;
        }
        findings.push(AuditFinding {
            id: format!("node-runtime:{workflow_path}:{}:{actual_major}", line_index + 1),
            layer: "ci_runtime".to_string(),
            check: "workflow_node_runtime_matches_nvmrc".to_string(),
            severity: "medium".to_string(),
            risk_priority: risk_priority("medium", 0.99),
            confidence: 0.99,
            title: format!("El workflow usa Node.js {actual_major}, pero {requirement_path} requiere {required_major}"),
            recommendation: format!("Alinear node-version con Node.js {required_major} de {requirement_path}, o documentar y verificar una excepcion para este workflow."),
            evidence: vec![
                AuditEvidence {
                    path: workflow_path.to_string(),
                    line: line_index + 1,
                    detail: format!("Version de setup-node: {actual_major}"),
                },
                AuditEvidence {
                    path: requirement_path.to_string(),
                    line: 1,
                    detail: format!("Version Node requerida: {required_major}"),
                },
            ],
            producer: Some(format!("GitHub Actions: {workflow_path}")),
            consumer: Some("landing-next runtime from .nvmrc".to_string()),
            decision_source: Some(requirement_path.to_string()),
        });
    }
    findings
}

fn parent_path(path: &str) -> String {
    path.rsplit_once('/')
        .map(|(parent, _)| parent.to_string())
        .unwrap_or_default()
}

fn join_path(parent: &str, child: &str) -> String {
    if parent.is_empty() {
        child.to_string()
    } else {
        format!("{parent}/{child}")
    }
}

fn manifest_line(files: &BTreeMap<String, String>, path: &str) -> usize {
    files
        .get(path)
        .and_then(|content| {
            content
                .lines()
                .position(|line| line.contains("\"scripts\""))
        })
        .map(|line| line + 1)
        .unwrap_or(1)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temporary_directory(label: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("byebut-integrity-{label}-{nonce}"))
    }

    #[test]
    fn workspace_root_uses_override_or_manifest_parent_and_rejects_relative_override() {
        let parent = temporary_directory("root");
        let workspace = parent.join("workspace");
        let manifest_dir = workspace.join("rust-sidecar");
        fs::create_dir_all(&manifest_dir).unwrap();

        let fallback = resolve_workspace_root_from(None, &manifest_dir).unwrap();
        assert_eq!(fallback, fs::canonicalize(&workspace).unwrap());
        let override_root =
            resolve_workspace_root_from(Some(workspace.as_os_str()), &manifest_dir).unwrap();
        assert_eq!(override_root, fallback);
        assert!(
            resolve_workspace_root_from(Some(OsStr::new("relative-root")), &manifest_dir).is_err()
        );

        fs::remove_dir_all(parent).unwrap();
    }

    #[test]
    fn workspace_paths_reject_traversal_and_canonicalize_in_root() {
        let parent = temporary_directory("paths");
        let root = parent.join("workspace");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("Cargo.toml"), "[package]").unwrap();
        fs::write(parent.join("outside.txt"), "outside").unwrap();
        let canonical_root = fs::canonicalize(&root).unwrap();

        assert!(canonical_workspace_path(&canonical_root, Path::new("../outside.txt")).is_err());
        assert_eq!(
            canonical_workspace_path(&canonical_root, Path::new("Cargo.toml")).unwrap(),
            fs::canonicalize(root.join("Cargo.toml")).unwrap()
        );

        fs::remove_dir_all(parent).unwrap();
    }

    #[test]
    fn exclusions_cover_secrets_generated_data_and_backups() {
        for excluded in [
            ".env",
            ".env.local",
            ".git/config",
            "node_modules/pkg/index.js",
            "target/debug/output",
            "build/output.js",
            "coverage/report.json",
            "server/data/state.json",
            "notes.json.backup",
        ] {
            assert!(is_excluded(Path::new(excluded), false), "{excluded}");
        }
        assert!(!is_excluded(Path::new("rust-sidecar/src/lib.rs"), false));
        assert!(MAX_FILE_BYTES < 2_000_000);
        assert_eq!(MAX_TOTAL_BYTES, 25 * 1_048_576);
    }

    #[test]
    fn workflow_correlation_reports_broken_script_and_target_but_accepts_existing_targets() {
        let mut files = BTreeMap::new();
        files.insert(
            ".github/workflows/ci.yml".to_string(),
            "jobs:\n  check:\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '18'\n      - run: npm run missing-script\n        working-directory: frontend\n      - run: cargo test --test missing_target -p fixture-sidecar\n      - run: cargo test --test smoke -p fixture-sidecar\n".to_string(),
        );
        files.insert(
            "frontend/package.json".to_string(),
            r#"{"scripts":{"type-check":"tsc --noEmit"}}"#.to_string(),
        );
        files.insert(".nvmrc".to_string(), "22\n".to_string());
        files.insert(
            "rust-sidecar/Cargo.toml".to_string(),
            "[package]\nname = \"fixture-sidecar\"\nversion = \"0.1.0\"\nedition = \"2021\"\n"
                .to_string(),
        );
        files.insert(
            "rust-sidecar/tests/smoke.rs".to_string(),
            "#[test] fn smoke() {}".to_string(),
        );

        let findings = correlate_workflows(&files, false);
        assert_eq!(findings.len(), 3);
        assert!(findings.iter().any(|finding| {
            finding.check == "workflow_script_exists"
                && finding.title.contains("missing-script")
                && finding.evidence[0].path == ".github/workflows/ci.yml"
                && finding.evidence[0].line == 7
                && finding.consumer.as_deref() == Some("frontend/package.json")
        }));
        assert!(findings.iter().any(|finding| {
            finding.check == "workflow_cargo_target_exists"
                && finding.title.contains("missing_target")
                && finding.evidence[0].line == 9
                && finding.consumer.as_deref() == Some("rust-sidecar/Cargo.toml")
        }));
        assert!(findings.iter().any(|finding| {
            finding.check == "workflow_node_runtime_matches_nvmrc"
                && finding.evidence[0].line == 6
                && finding.consumer.as_deref() == Some("landing-next runtime from .nvmrc")
        }));

        let partial_findings = correlate_workflows(&files, true);
        assert!(!partial_findings
            .iter()
            .any(|finding| finding.check == "workflow_cargo_target_exists"));
    }

    #[test]
    fn node_runtime_resolves_environment_reference_before_comparing_nvmrc() {
        let findings = find_node_runtime_mismatches(
            ".github/workflows/runtime.yml",
            "env:\n  NODE_VERSION: '18'\njobs:\n  build:\n    with:\n      node-version: ${{ env.NODE_VERSION }}\n",
            &22,
            ".nvmrc",
        );

        assert_eq!(findings.len(), 1);
        assert_eq!(findings[0].evidence[0].line, 6);
        assert!(findings[0].title.contains("Node.js 18"));
    }

    #[test]
    fn incomplete_scans_never_report_complete_status() {
        assert_eq!(audit_status(false), "complete");
        assert_eq!(audit_status(true), "partial");
    }

    #[test]
    fn api_mount_correlation_follows_nested_router_consumers() {
        let mut files = BTreeMap::new();
        files.insert(
            "rust-sidecar/src/api/mod.rs".to_string(),
            "pub mod mounted;\npub mod nested;\npub mod orphan;\n".to_string(),
        );
        files.insert(
            "rust-sidecar/src/main.rs".to_string(),
            "api::mounted::configure_routes(cfg);\n".to_string(),
        );
        files.insert(
            "rust-sidecar/src/api/mounted.rs".to_string(),
            "pub fn configure_routes() {}\n".to_string(),
        );
        files.insert(
            "rust-sidecar/src/api/nested.rs".to_string(),
            "pub fn configure_routes() {}\n".to_string(),
        );
        files.insert(
            "rust-sidecar/src/api/orphan.rs".to_string(),
            "pub fn configure_routes() {}\n".to_string(),
        );
        files.insert(
            "rust-sidecar/src/api/agent.rs".to_string(),
            "crate::api::nested::configure_routes(cfg);\n".to_string(),
        );

        let findings = find_unmounted_rust_api_modules(&files, false);
        assert_eq!(findings.len(), 1);
        assert_eq!(findings[0].id, "api-module-unmounted:orphan");
        assert_eq!(
            findings[0].producer.as_deref(),
            Some("rust-sidecar/src/api/orphan.rs")
        );
        assert_eq!(
            findings[0].consumer.as_deref(),
            Some("rust-sidecar/src/main.rs")
        );
    }

    #[test]
    fn duplicate_detection_excludes_archived_copies() {
        let mut files = BTreeMap::new();
        let content = "same maintained content\n".repeat(12);
        files.insert("src/first.rs".to_string(), content.clone());
        files.insert("src/second.rs".to_string(), content.clone());
        files.insert("docs/archive/old.rs".to_string(), content);

        let findings = find_duplicate_files(&files);
        assert_eq!(findings.len(), 1);
        assert_eq!(findings[0].check, "identical_maintained_files");
        assert_eq!(findings[0].evidence.len(), 2);
        assert!(findings[0]
            .evidence
            .iter()
            .all(|evidence| !evidence.path.contains("archive")));
    }
}
