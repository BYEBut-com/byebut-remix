//! Excellence Standard - Quality Gate for Production Readiness
//!
//! Orchestrates comprehensive verification across all services:
//! - Cargo build + test for Rust services
//! - Type checking + linting for TypeScript
//! - Test execution with coverage
//! - Total timeout enforcement (1800s)

use serde::{Deserialize, Serialize};

/// Type of check (reusing from build_verifier)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "UPPERCASE")]
pub enum CheckType {
    CargoBuild,
    CargoTest,
    NpmBuild,
    TscTypeCheck,
    EsLint,
    Pytest,
    Vitest,
}

impl std::fmt::Display for CheckType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CheckType::CargoBuild => write!(f, "CARGOBUILD"),
            CheckType::CargoTest => write!(f, "CARGOTEST"),
            CheckType::NpmBuild => write!(f, "NPMBUILD"),
            CheckType::TscTypeCheck => write!(f, "TSCTYPECHECK"),
            CheckType::EsLint => write!(f, "ESLINT"),
            CheckType::Pytest => write!(f, "PYTEST"),
            CheckType::Vitest => write!(f, "VITEST"),
        }
    }
}

/// Status of check execution
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum CheckStatus {
    Pass,
    Fail,
    Timeout,
}

impl std::fmt::Display for CheckStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CheckStatus::Pass => write!(f, "PASS"),
            CheckStatus::Fail => write!(f, "FAIL"),
            CheckStatus::Timeout => write!(f, "TIMEOUT"),
        }
    }
}

/// Result of a single quality check
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub service_name: String,
    pub check_type: CheckType,
    pub status: CheckStatus,
    pub duration_secs: f64,
    pub errors: Vec<String>,
}

/// Summary of all checks
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcellenceSummary {
    pub total_checks: usize,
    pub passed: usize,
    pub failed: usize, // Includes TIMEOUT
}

impl ExcellenceSummary {
    /// Compute summary from check results (TIMEOUT counts as failed)
    pub fn from_results(results: &[CheckResult]) -> Self {
        let total_checks = results.len();
        let passed = results
            .iter()
            .filter(|r| r.status == CheckStatus::Pass)
            .count();
        let failed = total_checks - passed; // FAIL + TIMEOUT

        Self {
            total_checks,
            passed,
            failed,
        }
    }
}

/// Complete excellence report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcellenceReport {
    pub checks: Vec<CheckResult>,
    pub summary: ExcellenceSummary,
    pub blocked: bool,
    pub total_duration_secs: f64,
    pub timeout_reached: bool,
    pub timestamp: String,
}

impl ExcellenceReport {
    /// Create new report
    pub fn new() -> Self {
        Self {
            checks: Vec::new(),
            summary: ExcellenceSummary {
                total_checks: 0,
                passed: 0,
                failed: 0,
            },
            blocked: false,
            total_duration_secs: 0.0,
            timeout_reached: false,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Update report summary and blocked status
    pub fn finalize(&mut self) {
        self.summary = ExcellenceSummary::from_results(&self.checks);
        self.blocked = self.summary.failed > 0 || self.timeout_reached;
    }
}

impl Default for ExcellenceReport {
    fn default() -> Self {
        Self::new()
    }
}

/// Configuration for excellence standard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcellenceConfig {
    pub services: Vec<ServiceCheckSpec>,
    #[serde(default = "default_max_time_per_check")]
    pub max_time_per_check_secs: u64,
    #[serde(default = "default_max_total_time")]
    pub max_total_time_secs: u64,
}

fn default_max_time_per_check() -> u64 {
    300
}

fn default_max_total_time() -> u64 {
    1800
}

impl Default for ExcellenceConfig {
    fn default() -> Self {
        Self {
            services: Vec::new(),
            max_time_per_check_secs: 300,
            max_total_time_secs: 1800,
        }
    }
}

/// Service specification for excellence checks
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceCheckSpec {
    pub name: String,
    pub service_type: ServiceType,
    pub checks: Vec<CheckType>,
}

/// Type of service (determines which checks apply)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "PascalCase")]
pub enum ServiceType {
    Rust,
    TypeScript,
    Python,
    Mixed,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_check_status_display() {
        assert_eq!(CheckStatus::Pass.to_string(), "PASS");
        assert_eq!(CheckStatus::Fail.to_string(), "FAIL");
        assert_eq!(CheckStatus::Timeout.to_string(), "TIMEOUT");
    }

    #[test]
    fn test_excellence_summary_from_results() {
        let results = vec![
            CheckResult {
                service_name: "srv1".into(),
                check_type: CheckType::CargoBuild,
                status: CheckStatus::Pass,
                duration_secs: 10.0,
                errors: vec![],
            },
            CheckResult {
                service_name: "srv2".into(),
                check_type: CheckType::TscTypeCheck,
                status: CheckStatus::Fail,
                duration_secs: 5.0,
                errors: vec!["Type error".into()],
            },
        ];

        let summary = ExcellenceSummary::from_results(&results);
        assert_eq!(summary.total_checks, 2);
        assert_eq!(summary.passed, 1);
        assert_eq!(summary.failed, 1);
    }

    #[test]
    fn test_excellence_report_finalize() {
        let mut report = ExcellenceReport::new();
        report.checks.push(CheckResult {
            service_name: "test".into(),
            check_type: CheckType::CargoBuild,
            status: CheckStatus::Fail,
            duration_secs: 10.0,
            errors: vec![],
        });
        report.finalize();
        assert!(report.blocked);
        assert_eq!(report.summary.failed, 1);
    }

    #[test]
    fn test_excellence_config_default() {
        let config = ExcellenceConfig::default();
        assert_eq!(config.max_time_per_check_secs, 300);
        assert_eq!(config.max_total_time_secs, 1800);
    }
}
