use actix_web::http::StatusCode;
use actix_web::{web, HttpRequest, HttpResponse, Responder};
use chrono::Utc;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock, RwLock};
use std::time::Instant;
use uuid::Uuid;
use walkdir::{DirEntry, WalkDir};

const MAX_FILES: usize = 100_000;
const MAX_FILE_SIZE: u64 = 4 * 1024 * 1024;
const MAX_FINDINGS: usize = 1_000;

#[derive(Debug, Deserialize)]
struct ScanRequest {
    #[serde(default)]
    force_rescan: bool,
}

#[derive(Debug, Serialize)]
struct ScanEnvelope {
    success: bool,
    scan_result: Option<CodeScanResult>,
    error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
struct CodeScanResult {
    scan_id: String,
    timestamp: String,
    files_scanned: usize,
    files_skipped_oversize: usize,
    lines_of_code: usize,
    vulnerabilities_found: usize,
    opportunities_found: usize,
    tech_debt_score: f64,
    security_score: f64,
    performance_score: f64,
    maintainability_score: f64,
    overall_health_score: f64,
    duration_ms: u128,
    scan_type: &'static str,
    analysis_method: &'static str,
}

#[derive(Debug, Clone, Serialize)]
struct Vulnerability {
    id: String,
    file_path: String,
    line_number: usize,
    vulnerability_type: &'static str,
    title: &'static str,
    description: &'static str,
    severity: &'static str,
    confidence_pct: u8,
    recommended_fix: &'static str,
    scan_id: String,
}

#[derive(Debug, Clone, Serialize)]
struct Opportunity {
    id: String,
    file_path: String,
    line_number: usize,
    title: &'static str,
    description: &'static str,
    category: &'static str,
    priority: u8,
    estimated_impact: &'static str,
    effort_level: &'static str,
    scan_id: String,
}

#[derive(Default)]
struct ScanFindings {
    vulnerabilities: Vec<Vulnerability>,
    opportunities: Vec<Opportunity>,
}

struct ScanState {
    findings: RwLock<ScanFindings>,
}

impl ScanState {
    fn scan(&self, root: &Path) -> Result<CodeScanResult, String> {
        let started = Instant::now();
        let scan_id = Uuid::new_v4().to_string();
        let mut files_scanned = 0usize;
        let mut files_seen = 0usize;
        let mut files_skipped_oversize = 0usize;
        let mut lines_of_code = 0usize;
        let mut security_issues = 0usize;
        let mut maintainability_issues = 0usize;
        let mut performance_issues = 0usize;
        let mut vulnerabilities_found = 0usize;
        let mut opportunities_found = 0usize;
        let mut findings = ScanFindings::default();

        let entries = WalkDir::new(root)
            .follow_links(false)
            .max_depth(32)
            .into_iter()
            .filter_entry(|entry| !is_ignored_directory(entry));

        for entry in entries {
            let entry =
                entry.map_err(|error| format!("Codebase scan traversal failed: {error}"))?;
            if !entry.file_type().is_file() || !is_source_file(entry.path()) {
                continue;
            }
            files_seen += 1;
            if files_seen > MAX_FILES {
                return Err(format!(
                    "Codebase scan exceeded the {MAX_FILES} source-file limit"
                ));
            }

            let metadata = entry
                .metadata()
                .map_err(|error| format!("Unable to inspect source file: {error}"))?;
            if metadata.len() > MAX_FILE_SIZE {
                files_skipped_oversize += 1;
                continue;
            }
            let content = std::fs::read_to_string(entry.path())
                .map_err(|error| format!("Unable to read source file: {error}"))?;
            files_scanned += 1;
            let lines: Vec<&str> = content.lines().collect();
            lines_of_code += lines.len();
            let relative_path = entry
                .path()
                .strip_prefix(root)
                .unwrap_or(entry.path())
                .to_string_lossy()
                .replace('\\', "/");

            for (index, line) in lines.iter().enumerate() {
                let line_number = index + 1;
                if is_hardcoded_credential(line) {
                    security_issues += 1;
                    vulnerabilities_found += 1;
                    if findings.vulnerabilities.len() < MAX_FINDINGS {
                        findings.vulnerabilities.push(Vulnerability {
                            id: Uuid::new_v4().to_string(),
                            file_path: relative_path.clone(),
                            line_number,
                            vulnerability_type: "other",
                            title: "Possible hardcoded credential",
                            description: "A credential-like assignment contains a string literal; verify whether it is a real secret.",
                            severity: "high",
                            confidence_pct: 65,
                            recommended_fix: "Remove the literal, rotate the credential if real, and load it from a protected environment variable.",
                            scan_id: scan_id.clone(),
                        });
                    }
                }
                if contains_unsafe_eval(line) {
                    security_issues += 1;
                    vulnerabilities_found += 1;
                    if findings.vulnerabilities.len() < MAX_FINDINGS {
                        findings.vulnerabilities.push(Vulnerability {
                            id: Uuid::new_v4().to_string(),
                            file_path: relative_path.clone(),
                            line_number,
                            vulnerability_type: "other",
                            title: "Potential dynamic code execution",
                            description: "This line invokes eval; review whether untrusted input can reach it.",
                            severity: "medium",
                            confidence_pct: 60,
                            recommended_fix: "Avoid eval and use a parser or explicit operation mapping.",
                            scan_id: scan_id.clone(),
                        });
                    }
                }
                if line.contains("TODO") || line.contains("FIXME") {
                    maintainability_issues += 1;
                    opportunities_found += 1;
                    if findings.opportunities.len() < MAX_FINDINGS {
                        findings.opportunities.push(Opportunity {
                            id: Uuid::new_v4().to_string(),
                            file_path: relative_path.clone(),
                            line_number,
                            title: "Resolve a TODO/FIXME marker",
                            description:
                                "This source line contains an unresolved TODO or FIXME marker.",
                            category: "tech_debt",
                            priority: 4,
                            estimated_impact: "Low",
                            effort_level: "quick_win",
                            scan_id: scan_id.clone(),
                        });
                    }
                }
                if line.len() > 300 {
                    maintainability_issues += 1;
                    performance_issues += 1;
                }
            }
            if lines.len() > 500 {
                maintainability_issues += 1;
                opportunities_found += 1;
                if findings.opportunities.len() < MAX_FINDINGS {
                    findings.opportunities.push(Opportunity {
                        id: Uuid::new_v4().to_string(),
                        file_path: relative_path,
                        line_number: 1,
                        title: "Consider splitting a large source file",
                        description: "This source file exceeds 500 lines and may benefit from smaller modules.",
                        category: "maintainability",
                        priority: 3,
                        estimated_impact: "Low",
                        effort_level: "medium",
                        scan_id: scan_id.clone(),
                    });
                }
            }
        }

        if files_scanned == 0 {
            return Err(
                "No readable source files were found in the configured workspace".to_string(),
            );
        }
        let security_score = ratio_score(security_issues, files_scanned);
        let maintainability_score = ratio_score(maintainability_issues, files_scanned);
        let performance_score = ratio_score(performance_issues, files_scanned);
        let overall_health_score =
            (security_score + maintainability_score + performance_score) / 3.0;
        let tech_debt_score = 100.0 - maintainability_score;

        findings.vulnerabilities.truncate(MAX_FINDINGS);
        findings.opportunities.truncate(MAX_FINDINGS);
        *self
            .findings
            .write()
            .map_err(|_| "Codebase scan findings lock is poisoned".to_string())? = findings;

        Ok(CodeScanResult {
            scan_id,
            timestamp: Utc::now().to_rfc3339(),
            files_scanned,
            files_skipped_oversize,
            lines_of_code,
            vulnerabilities_found,
            opportunities_found,
            tech_debt_score,
            security_score,
            performance_score,
            maintainability_score,
            overall_health_score,
            duration_ms: started.elapsed().as_millis(),
            scan_type: "full",
            analysis_method: "bounded_static_heuristics",
        })
    }

    fn recent_vulnerabilities(&self, limit: usize) -> Result<Vec<Vulnerability>, String> {
        self.findings
            .read()
            .map(|findings| {
                findings
                    .vulnerabilities
                    .iter()
                    .take(limit)
                    .cloned()
                    .collect()
            })
            .map_err(|_| "Codebase scan findings lock is poisoned".to_string())
    }

    fn recent_opportunities(&self, limit: usize) -> Result<Vec<Opportunity>, String> {
        self.findings
            .read()
            .map(|findings| findings.opportunities.iter().take(limit).cloned().collect())
            .map_err(|_| "Codebase scan findings lock is poisoned".to_string())
    }
}

fn is_ignored_directory(entry: &DirEntry) -> bool {
    if !entry.file_type().is_dir() {
        return false;
    }
    let name = entry.file_name().to_string_lossy();
    name == ".git"
        || name == ".worktrees"
        || name == ".agents"
        || name == ".harness"
        || name == ".github"
        || name == ".vscode"
        || name == ".idea"
        || name == ".next"
        || name == "node_modules"
        || name.starts_with("node_modules_old_")
        || name == "target"
        || name == "dist"
        || name == "build"
        || name == "coverage"
        || name == "vendor"
        || name == ".cache"
        || name == ".venv"
        || name == "venv"
        || name == ".pytest_cache"
        || name == ".turbo"
        || name == ".parcel-cache"
        || name == ".vercel"
        || name == "logs"
        || name == "docs"
        || name == "archive"
        || name == "backups"
}

fn is_source_file(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("rs" | "ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs" | "py" | "go")
    )
}

fn is_hardcoded_credential(line: &str) -> bool {
    static CREDENTIAL: OnceLock<Option<Regex>> = OnceLock::new();
    let pattern = CREDENTIAL.get_or_init(|| {
        match Regex::new(r#"(?i)\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|password)\s*[:=]\s*["'][A-Za-z0-9_./+=-]{20,}["']"#) {
            Ok(re) => Some(re),
            Err(err) => {
                tracing::error!("credential detector regex failed to compile: {err}");
                None
            }
        }
    });
    !line.contains("process.env")
        && !line.contains("env::var")
        && !line.contains("std::env")
        && pattern.as_ref().is_some_and(|re| re.is_match(line))
}

fn contains_unsafe_eval(line: &str) -> bool {
    static EVAL: OnceLock<Option<Regex>> = OnceLock::new();
    EVAL.get_or_init(|| match Regex::new(r"\beval\s*\(") {
        Ok(re) => Some(re),
        Err(err) => {
            tracing::error!("eval detector regex failed to compile: {err}");
            None
        }
    })
    .as_ref()
    .is_some_and(|re| re.is_match(line))
}

fn ratio_score(issue_count: usize, file_count: usize) -> f64 {
    if file_count == 0 {
        return 100.0;
    }
    (100.0 - (issue_count as f64 / file_count as f64 * 10.0)).clamp(0.0, 100.0)
}

fn workspace_root() -> Result<PathBuf, String> {
    let configured = std::env::var_os("BYEBUT_WORKSPACE_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."));
    configured
        .canonicalize()
        .map_err(|error| format!("Configured codebase workspace is unavailable: {error}"))
}

fn require_internal_secret(request: &HttpRequest) -> Result<(), StatusCode> {
    let node_env = std::env::var("NODE_ENV").unwrap_or_default();
    let railway_marker_present = std::env::var_os("RAILWAY_ENVIRONMENT").is_some();
    let default_host = if node_env.eq_ignore_ascii_case("production") || railway_marker_present {
        "0.0.0.0"
    } else {
        "127.0.0.1"
    };
    let host = std::env::var("HOST").unwrap_or_else(|_| default_host.to_string());
    let production = requires_internal_secret(&node_env, &host);
    let configured_secret = std::env::var("INTERNAL_BROADCAST_SECRET").ok();
    let provided = request
        .headers()
        .get("x-internal-broadcast-secret")
        .and_then(|value| value.to_str().ok());

    authorize_internal_scan(provided, configured_secret.as_deref(), production)
}

fn internal_auth_error(status: StatusCode) -> HttpResponse {
    let error = if status == StatusCode::UNAUTHORIZED {
        "UNAUTHORIZED_INTERNAL_REQUEST"
    } else {
        "INTERNAL_SCAN_AUTH_NOT_CONFIGURED"
    };
    HttpResponse::build(status).json(serde_json::json!({ "error": error }))
}

fn requires_internal_secret(node_env: &str, host: &str) -> bool {
    node_env.eq_ignore_ascii_case("production")
        || !matches!(host, "localhost" | "127.0.0.1" | "::1")
}

fn authorize_internal_scan(
    provided: Option<&str>,
    configured: Option<&str>,
    production: bool,
) -> Result<(), StatusCode> {
    match configured.filter(|secret| !secret.is_empty()) {
        Some(secret) if provided == Some(secret) => Ok(()),
        Some(_) => Err(StatusCode::UNAUTHORIZED),
        None if production => Err(StatusCode::SERVICE_UNAVAILABLE),
        None => Ok(()),
    }
}

async fn scan_codebase(
    request: HttpRequest,
    state: web::Data<Arc<ScanState>>,
    body: web::Json<ScanRequest>,
) -> impl Responder {
    let _force_rescan = body.force_rescan;
    if let Err(status) = require_internal_secret(&request) {
        return internal_auth_error(status);
    }
    let root = match workspace_root() {
        Ok(root) => root,
        Err(error) => {
            return HttpResponse::InternalServerError().json(ScanEnvelope {
                success: false,
                scan_result: None,
                error: Some(error),
            });
        }
    };
    let scan_state = state.get_ref().clone();
    match web::block(move || scan_state.scan(&root)).await {
        Ok(Ok(result)) => HttpResponse::Ok().json(ScanEnvelope {
            success: true,
            scan_result: Some(result),
            error: None,
        }),
        Ok(Err(error)) => {
            tracing::error!(error = %error, "Imperial Intelligence codebase scan failed");
            HttpResponse::InternalServerError().json(ScanEnvelope {
                success: false,
                scan_result: None,
                error: Some(error),
            })
        }
        Err(error) => HttpResponse::InternalServerError().json(ScanEnvelope {
            success: false,
            scan_result: None,
            error: Some(format!("Codebase scan worker failed: {error}")),
        }),
    }
}

async fn get_vulnerabilities(
    request: HttpRequest,
    state: web::Data<Arc<ScanState>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    if let Err(status) = require_internal_secret(&request) {
        return internal_auth_error(status);
    }
    let limit = query
        .get("limit")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(10)
        .clamp(1, MAX_FINDINGS);
    match state.recent_vulnerabilities(limit) {
        Ok(findings) => HttpResponse::Ok().json(findings),
        Err(error) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": error
        })),
    }
}

async fn get_opportunities(
    request: HttpRequest,
    state: web::Data<Arc<ScanState>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    if let Err(status) = require_internal_secret(&request) {
        return internal_auth_error(status);
    }
    let limit = query
        .get("limit")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(10)
        .clamp(1, MAX_FINDINGS);
    match state.recent_opportunities(limit) {
        Ok(findings) => HttpResponse::Ok().json(findings),
        Err(error) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": error
        })),
    }
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    let state = Arc::new(ScanState {
        findings: RwLock::new(ScanFindings::default()),
    });
    cfg.app_data(web::Data::new(state)).service(
        web::scope("/api/imperial-intelligence")
            .route("/scan", web::post().to(scan_codebase))
            .route("/vulnerabilities", web::get().to(get_vulnerabilities))
            .route("/opportunities", web::get().to(get_opportunities)),
    );
}

#[cfg(test)]
mod tests {
    use super::{
        authorize_internal_scan, contains_unsafe_eval, is_hardcoded_credential, ratio_score,
        requires_internal_secret, ScanState, StatusCode,
    };
    use std::fs;

    #[test]
    fn detects_credential_literals_without_returning_them() {
        let credential = concat!("api_key = \"abcDEF0123456789", "_this-is-a-secret\"");
        assert!(is_hardcoded_credential(credential));
        assert!(!is_hardcoded_credential(r#"api_key = process.env.API_KEY"#));
    }

    #[test]
    fn detects_dynamic_eval_calls() {
        let dynamic_call = concat!("ev", "al(user_input)");
        assert!(contains_unsafe_eval(dynamic_call));
        assert!(!contains_unsafe_eval("evaluate(user_input)"));
    }

    #[test]
    fn scanner_test_fixtures_do_not_match_security_patterns() {
        for line in include_str!("imperial_intelligence.rs").lines() {
            assert!(
                !is_hardcoded_credential(line),
                "false credential match: {line}"
            );
            assert!(!contains_unsafe_eval(line), "false eval match: {line}");
        }
    }

    #[test]
    fn scores_are_bounded_and_empty_scans_are_neutral() {
        assert_eq!(ratio_score(0, 0), 100.0);
        assert_eq!(ratio_score(2, 1), 80.0);
        assert_eq!(ratio_score(100, 1), 0.0);
    }

    #[test]
    fn internal_scan_auth_fails_closed_outside_development() {
        assert_eq!(
            authorize_internal_scan(None, None, true),
            Err(StatusCode::SERVICE_UNAVAILABLE)
        );
        assert_eq!(
            authorize_internal_scan(Some("wrong"), Some("expected"), true),
            Err(StatusCode::UNAUTHORIZED)
        );
        assert_eq!(
            authorize_internal_scan(Some("expected"), Some("expected"), true),
            Ok(())
        );
        assert_eq!(authorize_internal_scan(None, None, false), Ok(()));
    }

    #[test]
    fn internal_secret_is_required_for_production_or_non_loopback_bindings() {
        assert!(requires_internal_secret("production", "127.0.0.1"));
        assert!(requires_internal_secret("development", "0.0.0.0"));
        assert!(!requires_internal_secret("development", "127.0.0.1"));
        assert!(!requires_internal_secret("test", "::1"));
    }

    #[test]
    fn scans_workspace_sources_and_excludes_dependency_directories() {
        let workspace = tempfile::tempdir().expect("temporary workspace");
        fs::create_dir(workspace.path().join("src")).expect("source directory");
        fs::create_dir(workspace.path().join("node_modules")).expect("dependency directory");
        fs::write(
            workspace.path().join("src/app.ts"),
            "const token = process.env.API_TOKEN;\n// TODO: add a focused test\n",
        )
        .expect("source file");
        fs::write(
            workspace.path().join("node_modules/vendor.ts"),
            concat!("const api_key = \"abcDEF0123456789", "_this-is-a-secret\";"),
        )
        .expect("dependency file");

        let state = ScanState {
            findings: std::sync::RwLock::new(Default::default()),
        };
        let result = state.scan(workspace.path()).expect("scan result");
        let opportunities = state.recent_opportunities(10).expect("scan findings");

        assert_eq!(result.files_scanned, 1);
        assert_eq!(result.vulnerabilities_found, 0);
        assert_eq!(result.opportunities_found, 1);
        assert_eq!(opportunities[0].file_path, "src/app.ts");
        assert_eq!(opportunities[0].line_number, 2);
        assert_eq!(result.analysis_method, "bounded_static_heuristics");
    }

    #[test]
    fn scan_finds_source_patterns_and_keeps_findings_separate() {
        let workspace = tempfile::tempdir().expect("temporary workspace");
        fs::create_dir(workspace.path().join("src")).expect("source directory");
        fs::write(
            workspace.path().join("src/app.ts"),
            concat!(
                "const api_key = \"abcDEF0123456789",
                "_this-is-a-secret\";\n",
                "ev",
                "al(input);\n"
            ),
        )
        .expect("source file");
        let state = ScanState {
            findings: std::sync::RwLock::new(Default::default()),
        };

        let result = state.scan(workspace.path()).expect("scan result");
        let vulnerabilities = state.recent_vulnerabilities(10).expect("vulnerabilities");

        assert_eq!(result.vulnerabilities_found, 2);
        assert_eq!(result.opportunities_found, 0);
        assert_eq!(vulnerabilities.len(), 2);
        assert_eq!(vulnerabilities[0].file_path, "src/app.ts");
        assert_eq!(vulnerabilities[0].line_number, 1);
    }
}
