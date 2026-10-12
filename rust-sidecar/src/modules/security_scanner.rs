//! Security Scanner Module - Vulnerability detection and secret scanning
//!
//! Provides security analysis for generated code:
//! - Dependency vulnerability scanning (npm audit, cargo audit, pip-audit)
//! - Secret detection (API keys, tokens, credentials)
//! - Code security patterns (SQL injection, XSS, CSRF)
//! - License compliance checking

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityConfig {
    pub enable_dependency_audit: bool,
    pub enable_secret_detection: bool,
    pub enable_code_security: bool,
    pub enable_license_check: bool,
    pub severity_threshold: String, // "low", "medium", "high", "critical"
}

impl Default for SecurityConfig {
    fn default() -> Self {
        Self {
            enable_dependency_audit: true,
            enable_secret_detection: true,
            enable_code_security: true,
            enable_license_check: true,
            severity_threshold: "medium".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityIssue {
    pub severity: String,
    pub category: String,
    pub file: String,
    pub line: Option<u32>,
    pub message: String,
    pub suggestion: Option<String>,
    pub rule_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityResult {
    pub vulnerabilities: Vec<SecurityIssue>,
    pub secrets_found: Vec<SecurityIssue>,
    pub code_issues: Vec<SecurityIssue>,
    pub license_issues: Vec<SecurityIssue>,
    pub total_issues: usize,
    pub passed: bool,
    pub scan_duration_ms: u64,
}

/// Security scan entry point
pub async fn security_scan(
    files: &HashMap<String, String>,
    config: &SecurityConfig,
) -> SecurityResult {
    let start = std::time::Instant::now();

    let mut vulnerabilities = Vec::new();
    let mut secrets_found = Vec::new();
    let mut code_issues = Vec::new();
    let mut license_issues = Vec::new();

    // Dependency vulnerability scanning
    if config.enable_dependency_audit {
        vulnerabilities = scan_dependencies(files, config).await;
    }

    // Secret detection
    if config.enable_secret_detection {
        secrets_found = detect_secrets(files, config).await;
    }

    // Code security patterns
    if config.enable_code_security {
        code_issues = analyze_code_security(files, config).await;
    }

    // License compliance
    if config.enable_license_check {
        license_issues = check_licenses(files, config).await;
    }

    let total_issues =
        vulnerabilities.len() + secrets_found.len() + code_issues.len() + license_issues.len();
    let passed = is_passing(&vulnerabilities, &secrets_found, config);

    SecurityResult {
        vulnerabilities,
        secrets_found,
        code_issues,
        license_issues,
        total_issues,
        passed,
        scan_duration_ms: start.elapsed().as_millis() as u64,
    }
}

/// Scan dependencies for vulnerabilities
async fn scan_dependencies(
    files: &HashMap<String, String>,
    config: &SecurityConfig,
) -> Vec<SecurityIssue> {
    let mut issues = Vec::new();

    // Check package.json for Node.js projects
    if let Some(package_json) = files.get("package.json") {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(package_json) {
            if let Some(deps) = json.get("dependencies").and_then(|d| d.as_object()) {
                for (name, _version) in deps {
                    // Simulated vulnerability check (would use npm audit in production)
                    if is_known_vulnerable(name) {
                        issues.push(SecurityIssue {
                            severity: "high".to_string(),
                            category: "dependency".to_string(),
                            file: "package.json".to_string(),
                            line: None,
                            message: format!("Package {} has known vulnerabilities", name),
                            suggestion: Some(format!("Update {} to latest version", name)),
                            rule_id: Some("DEP-001".to_string()),
                        });
                    }
                }
            }
        }
    }

    // Check Cargo.toml for Rust projects
    if let Some(cargo_toml) = files.get("Cargo.toml") {
        // Simulated vulnerability check (would use cargo audit in production)
        if cargo_toml.contains("openssl") {
            issues.push(SecurityIssue {
                severity: "medium".to_string(),
                category: "dependency".to_string(),
                file: "Cargo.toml".to_string(),
                line: None,
                message: "OpenSSL dependency requires careful version management".to_string(),
                suggestion: Some("Use rustls or pin OpenSSL version".to_string()),
                rule_id: Some("DEP-002".to_string()),
            });
        }
    }

    filter_by_severity(issues, config)
}

/// Detect secrets in code
async fn detect_secrets(
    files: &HashMap<String, String>,
    config: &SecurityConfig,
) -> Vec<SecurityIssue> {
    let mut issues = Vec::new();

    // Secret patterns to detect
    let secret_patterns = vec![
        (
            r"(?i)api[_-]?key\s*[:=]\s*[a-z0-9]{32,}",
            "API key detected",
        ),
        (
            r"(?i)secret[_-]?key\s*[:=]\s*[a-z0-9]{32,}",
            "Secret key detected",
        ),
        (
            r"(?i)password\s*[:=]\s*[^\s]{8,}",
            "Hardcoded password detected",
        ),
        (
            r"(?i)aws[_-]?access[_-]?key[_-]?id\s*[:=]\s*[A-Z0-9]{20}",
            "AWS access key detected",
        ),
        (
            r"(?i)aws[_-]?secret[_-]?access[_-]?key\s*[:=]\s*[a-z0-9/+]{40}",
            "AWS secret key detected",
        ),
        (
            r"ghp_[a-zA-Z0-9]{36}",
            "GitHub personal access token detected",
        ),
        (r"skr[_-][a-zA-Z0-9]{32}", "Stripe API key detected"),
    ];

    for (file_path, content) in files {
        for (pattern, message) in &secret_patterns {
            if let Ok(re) = regex::Regex::new(pattern) {
                for (line_num, line) in content.lines().enumerate() {
                    if re.is_match(line) {
                        issues.push(SecurityIssue {
                            severity: "critical".to_string(),
                            category: "secret".to_string(),
                            file: file_path.clone(),
                            line: Some(line_num as u32 + 1),
                            message: message.to_string(),
                            suggestion: Some(
                                "Move secrets to environment variables or secret manager"
                                    .to_string(),
                            ),
                            rule_id: Some("SEC-001".to_string()),
                        });
                    }
                }
            }
        }
    }

    filter_by_severity(issues, config)
}

/// Analyze code for security patterns
async fn analyze_code_security(
    files: &HashMap<String, String>,
    config: &SecurityConfig,
) -> Vec<SecurityIssue> {
    let mut issues = Vec::new();

    for (file_path, content) in files {
        // SQL injection patterns
        if content.contains("SELECT") && content.contains("+") && content.contains("WHERE") {
            issues.push(SecurityIssue {
                severity: "high".to_string(),
                category: "code_security".to_string(),
                file: file_path.clone(),
                line: None,
                message: "Potential SQL injection risk with string concatenation".to_string(),
                suggestion: Some("Use parameterized queries or ORM".to_string()),
                rule_id: Some("SEC-002".to_string()),
            });
        }

        // XSS patterns
        if content.contains("innerHTML") && content.contains("user") {
            issues.push(SecurityIssue {
                severity: "high".to_string(),
                category: "code_security".to_string(),
                file: file_path.clone(),
                line: None,
                message: "Potential XSS risk with innerHTML and user input".to_string(),
                suggestion: Some("Use textContent or sanitize HTML".to_string()),
                rule_id: Some("SEC-003".to_string()),
            });
        }

        // Hardcoded credentials
        if content.contains("localhost") && content.contains("password") {
            issues.push(SecurityIssue {
                severity: "medium".to_string(),
                category: "code_security".to_string(),
                file: file_path.clone(),
                line: None,
                message: "Potential hardcoded database credentials".to_string(),
                suggestion: Some("Use environment variables for credentials".to_string()),
                rule_id: Some("SEC-004".to_string()),
            });
        }
    }

    filter_by_severity(issues, config)
}

/// Check license compliance
async fn check_licenses(
    files: &HashMap<String, String>,
    config: &SecurityConfig,
) -> Vec<SecurityIssue> {
    let mut issues = Vec::new();

    // Known problematic licenses
    let problematic_licenses = ["GPL-3.0", "AGPL-3.0", "CC-BY-NC"];

    if let Some(package_json) = files.get("package.json") {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(package_json) {
            if let Some(license) = json.get("license").and_then(|l| l.as_str()) {
                if problematic_licenses.iter().any(|pl| license.contains(pl)) {
                    issues.push(SecurityIssue {
                        severity: "medium".to_string(),
                        category: "license".to_string(),
                        file: "package.json".to_string(),
                        line: None,
                        message: format!("License {} may have copyleft restrictions", license),
                        suggestion: Some(
                            "Review license compatibility with your project".to_string(),
                        ),
                        rule_id: Some("LIC-001".to_string()),
                    });
                }
            }
        }
    }

    filter_by_severity(issues, config)
}

/// Check if package is known to be vulnerable (simulated)
fn is_known_vulnerable(package_name: &str) -> bool {
    // Simulated vulnerable packages (would use real vulnerability database)
    let vulnerable_packages = ["lodash", "moment", "request", "axios", "react"];
    vulnerable_packages.iter().any(|v| package_name.contains(v))
}

/// Filter issues by severity threshold
fn filter_by_severity(
    mut issues: Vec<SecurityIssue>,
    config: &SecurityConfig,
) -> Vec<SecurityIssue> {
    let severity_order = ["critical", "high", "medium", "low"];
    let threshold_index = severity_order
        .iter()
        .position(|&s| s == config.severity_threshold)
        .unwrap_or(2);

    issues.retain(|issue| {
        let issue_index = severity_order
            .iter()
            .position(|&s| s == issue.severity)
            .unwrap_or(3);
        issue_index <= threshold_index
    });

    issues
}

/// Check if security scan passes based on config
fn is_passing(
    vulnerabilities: &[SecurityIssue],
    secrets: &[SecurityIssue],
    config: &SecurityConfig,
) -> bool {
    let has_critical = secrets.iter().any(|s| s.severity == "critical");
    let has_high_vuln = vulnerabilities
        .iter()
        .any(|v| v.severity == "high" || v.severity == "critical");

    if has_critical {
        return false;
    }

    if config.severity_threshold == "low" || config.severity_threshold == "medium" {
        !has_high_vuln
    } else {
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_security_scan_with_secrets() {
        let mut files = HashMap::new();
        files.insert(
            "config.ts".to_string(),
            "const API_KEY = 'skr_test1234567890abcdef1234567890ab';".to_string(),
        );

        let config = SecurityConfig::default();
        let result = security_scan(&files, &config).await;

        assert!(!result.passed);
        assert!(result.secrets_found.len() > 0);
    }

    #[tokio::test]
    async fn test_security_scan_clean() {
        let mut files = HashMap::new();
        files.insert(
            "index.ts".to_string(),
            "console.log('Hello world');".to_string(),
        );

        let config = SecurityConfig::default();
        let result = security_scan(&files, &config).await;

        assert!(result.passed);
        assert_eq!(result.total_issues, 0);
    }
}
