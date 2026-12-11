//! GUARDIAN - Unified SAST/DAST Security Vulnerability Scanner
//!
//! Scans Rust, TypeScript, and Python code for hardcoded secrets, injection vectors,
//! dangerous execution primitives, and insecure cryptographic configurations.

use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum VulnerabilitySeverity {
    Critical,
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum VulnerabilityType {
    HardcodedSecret,
    SqlInjection,
    CommandInjection,
    InsecureDeserialization,
    WeakCryptography,
    PathTraversal,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityVulnerability {
    pub vuln_id: String,
    pub vuln_type: VulnerabilityType,
    pub severity: VulnerabilitySeverity,
    pub file_path: String,
    pub line_number: usize,
    pub snippet: String,
    pub description: String,
    pub cwe_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityScanReport {
    pub total_vulnerabilities: usize,
    pub critical_count: usize,
    pub high_count: usize,
    pub medium_count: usize,
    pub low_count: usize,
    pub vulnerabilities: Vec<SecurityVulnerability>,
}

pub struct SastScanner;

impl Default for SastScanner {
    fn default() -> Self {
        Self::new()
    }
}

impl SastScanner {
    pub fn new() -> Self {
        Self
    }

    /// Scan source code content for known vulnerabilities
    pub fn scan_content(&self, file_path: &str, content: &str) -> SecurityScanReport {
        let mut vulns = Vec::new();

        // 1. Hardcoded Secret Pattern
        let secret_regex = Regex::new(r#"(?i)[a-zA-Z0-9_]*(key|token|secret|password|private_key|jwt_secret)\s*[:=]\s*["']([a-zA-Z0-9_\-\.]{12,})["']"#).expect("Regex::new(r#'(?i)[a-zA-Z0-9_]*(key|token|secret|password|pr must succeed");
        // 2. SQL Injection Pattern
        let sqli_regex =
            Regex::new(r#"(?i)SELECT\s+.*\s+FROM\s+.*\s*(\+|\|\||\$)\s*[a-zA-Z0-9_.]+"#).expect("Regex::new(r#'(?i)SELECT\\s+.*\\s+FROM\\s+.*\\s*(\\+|\\|\\||\\$)\\s*[ must succeed");
        // 3. Command Execution Pattern
        let cmd_regex = Regex::new(r#"(?i)(child_process\.exec|system\(|shell_exec\(|Command::new\s*\(\s*["'](sh|cmd|bash)["']\)\.arg\s*\(\s*["']-c["']\))"#).expect("child_process\\.exec|system\\(|shell_exec\\(|Command::new\\s*\\(\\ must succeed");
        // 4. Insecure Eval Pattern
        let eval_regex = Regex::new(r#"\beval\s*\("#).expect("r#'\\beval\\s*\\('#) must succeed");
        // 5. Weak Crypto Pattern
        let weak_crypto_regex =
            Regex::new(r#"(?i)(MD5::new|DES::new|createCipheriv\s*\(\s*["']des)"#).expect("r#'(?i)(MD5::new|DES::new|createCipheriv\\s*\\(\\s*['']des)'#) must succeed");

        for (idx, line) in content.lines().enumerate() {
            let line_num = idx + 1;
            let trimmed = line.trim();

            if trimmed.starts_with("//") || trimmed.starts_with('#') {
                continue;
            }

            if secret_regex.is_match(trimmed) {
                vulns.push(SecurityVulnerability {
                    vuln_id: format!("SEC-{:04}", vulns.len() + 1),
                    vuln_type: VulnerabilityType::HardcodedSecret,
                    severity: VulnerabilitySeverity::Critical,
                    file_path: file_path.to_string(),
                    line_number: line_num,
                    snippet: trimmed.to_string(),
                    description: "Detected plaintext credentials/secret token. Must be extracted into environment variables or secrets vault.".into(),
                    cwe_id: "CWE-798".into(),
                });
            }

            if sqli_regex.is_match(trimmed) {
                vulns.push(SecurityVulnerability {
                    vuln_id: format!("SEC-{:04}", vulns.len() + 1),
                    vuln_type: VulnerabilityType::SqlInjection,
                    severity: VulnerabilitySeverity::Critical,
                    file_path: file_path.to_string(),
                    line_number: line_num,
                    snippet: trimmed.to_string(),
                    description: "Dynamic SQL query concatenation detected. Use parameterized queries ($1, ?).".into(),
                    cwe_id: "CWE-89".into(),
                });
            }

            if cmd_regex.is_match(trimmed) {
                vulns.push(SecurityVulnerability {
                    vuln_id: format!("SEC-{:04}", vulns.len() + 1),
                    vuln_type: VulnerabilityType::CommandInjection,
                    severity: VulnerabilitySeverity::High,
                    file_path: file_path.to_string(),
                    line_number: line_num,
                    snippet: trimmed.to_string(),
                    description:
                        "Execution of unescaped shell processes. Avoid subshell execution.".into(),
                    cwe_id: "CWE-78".into(),
                });
            }

            if eval_regex.is_match(trimmed) {
                vulns.push(SecurityVulnerability {
                    vuln_id: format!("SEC-{:04}", vulns.len() + 1),
                    vuln_type: VulnerabilityType::InsecureDeserialization,
                    severity: VulnerabilitySeverity::Critical,
                    file_path: file_path.to_string(),
                    line_number: line_num,
                    snippet: trimmed.to_string(),
                    description: "Arbitrary code execution via eval() primitive.".into(),
                    cwe_id: "CWE-95".into(),
                });
            }

            if weak_crypto_regex.is_match(trimmed) {
                vulns.push(SecurityVulnerability {
                    vuln_id: format!("SEC-{:04}", vulns.len() + 1),
                    vuln_type: VulnerabilityType::WeakCryptography,
                    severity: VulnerabilitySeverity::Medium,
                    file_path: file_path.to_string(),
                    line_number: line_num,
                    snippet: trimmed.to_string(),
                    description: "Weak or deprecated cryptographic algorithm (MD5/DES). Use AES-256-GCM or SHA-256/BLAKE3.".into(),
                    cwe_id: "CWE-327".into(),
                });
            }
        }

        let mut critical = 0;
        let mut high = 0;
        let mut medium = 0;
        let mut low = 0;

        for v in &vulns {
            match v.severity {
                VulnerabilitySeverity::Critical => critical += 1,
                VulnerabilitySeverity::High => high += 1,
                VulnerabilitySeverity::Medium => medium += 1,
                VulnerabilitySeverity::Low => low += 1,
            }
        }

        SecurityScanReport {
            total_vulnerabilities: vulns.len(),
            critical_count: critical,
            high_count: high,
            medium_count: medium,
            low_count: low,
            vulnerabilities: vulns,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_hardcoded_secrets_and_sqli() {
        let code = r#"
            const apiKey = "sk_live_9988776655443322";
            const q = "SELECT * FROM users WHERE id = " + req.body.id;
            eval(untrustedInput);
        "#;
        let scanner = SastScanner::new();
        let report = scanner.scan_content("server/auth.ts", code);

        assert_eq!(report.total_vulnerabilities, 3);
        assert_eq!(report.critical_count, 3);
        assert_eq!(
            report.vulnerabilities[0].vuln_type,
            VulnerabilityType::HardcodedSecret
        );
        assert_eq!(
            report.vulnerabilities[1].vuln_type,
            VulnerabilityType::SqlInjection
        );
        assert_eq!(
            report.vulnerabilities[2].vuln_type,
            VulnerabilityType::InsecureDeserialization
        );
    }
}
