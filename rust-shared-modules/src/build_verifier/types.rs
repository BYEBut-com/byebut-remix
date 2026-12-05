//! Build Verifier - Type Definitions
//!
//! Data types for the Build_Verifier system. These types describe the services
//! to verify, the outcomes of each verification, and the consolidated report
//! produced after running all checks.
//!
//! Requirements: 7.4, 7.5, 7.6

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Type of verification to execute for a service.
///
/// Each variant maps to a specific build or test command used across the
/// monorepo. The verifier uses this to apply the correct timeout and to
/// determine which checks are applicable to a given service.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum CheckType {
    /// Rust compilation via `cargo build` (max 600s per service).
    CargoBuild,
    /// Frontend build via `npm run build` (max 300s).
    NpmBuild,
    /// TypeScript type-checking via `tsc --noEmit` (max 120s).
    TscTypeCheck,
    /// Python test suite via `pytest`.
    Pytest,
    /// TypeScript test suite via Vitest (`npm test`).
    Vitest,
}

/// Specification of a single service to verify.
///
/// A `ServiceSpec` tells the verifier what command to run, where to run it,
/// how long to wait, and what kind of check it represents.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceSpec {
    /// Human-readable name of the service (e.g. "rust-sidecar-core").
    pub name: String,
    /// Full command string to execute (e.g. "cargo build").
    pub command: String,
    /// Working directory in which to run the command.
    pub cwd: PathBuf,
    /// Maximum allowed execution time in seconds before a Timeout is reported.
    pub timeout_secs: u64,
    /// The kind of check this service requires.
    pub check_type: CheckType,
}

/// Status outcome of an individual verification.
///
/// Serialized as uppercase strings ("PASS", "FAIL", "TIMEOUT") so reports are
/// human-readable and consistent with the Excellence_Standard quality gate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum CheckStatus {
    /// The command exited with code 0 within the timeout.
    Pass,
    /// The command exited with a non-zero code.
    Fail,
    /// The command did not finish within the configured timeout.
    Timeout,
}

/// Result of verifying a single service.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildResult {
    /// Name of the service that was verified.
    pub service_name: String,
    /// Outcome of the verification (PASS, FAIL, or TIMEOUT).
    pub status: CheckStatus,
    /// Wall-clock execution time in seconds.
    pub duration_secs: f64,
    /// The command that was executed.
    pub command_executed: String,
    /// Up to `max_errors_per_service` compilation errors captured from stderr.
    /// Empty when the status is `Pass` or `Timeout`.
    pub errors: Vec<String>,
    /// UTC timestamp when the verification completed.
    pub timestamp: DateTime<Utc>,
}

/// Consolidated report produced after verifying all services.
///
/// The report lists every service with its status and execution time, plus
/// summary counts so callers can quickly assess overall build health.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildReport {
    /// Individual results, one per verified service.
    pub results: Vec<BuildResult>,
    /// Total number of services that were verified.
    pub total_services: usize,
    /// Number of services that passed.
    pub passed: usize,
    /// Number of services that failed or timed out.
    pub failed: usize,
    /// Sum of all individual execution times in seconds.
    pub total_duration_secs: f64,
    /// UTC timestamp when the report was generated.
    pub timestamp: DateTime<Utc>,
}

impl BuildReport {
    /// Compute passed/failed counts from results
    pub fn compute_summary(&mut self) {
        self.passed = self
            .results
            .iter()
            .filter(|r| r.status == CheckStatus::Pass)
            .count();
        self.failed = self.results.len() - self.passed;
    }
}

/// Configuration controlling how the Build_Verifier runs.
///
/// Defaults: `max_errors_per_service = 20`, `continue_on_failure = true`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifierConfig {
    /// Services to verify.
    pub services: Vec<ServiceSpec>,
    /// Maximum number of error lines to retain per service (default: 20).
    pub max_errors_per_service: usize,
    /// Whether to continue verifying remaining services after a failure
    /// (default: true).
    pub continue_on_failure: bool,
}

impl Default for VerifierConfig {
    fn default() -> Self {
        Self {
            services: Vec::new(),
            max_errors_per_service: 20,
            continue_on_failure: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifier_config_defaults() {
        let config = VerifierConfig::default();
        assert!(config.services.is_empty());
        assert_eq!(config.max_errors_per_service, 20);
        assert!(config.continue_on_failure);
    }

    #[test]
    fn check_status_serializes_uppercase() {
        let pass = serde_json::to_string(&CheckStatus::Pass).unwrap();
        let fail = serde_json::to_string(&CheckStatus::Fail).unwrap();
        let timeout = serde_json::to_string(&CheckStatus::Timeout).unwrap();
        assert_eq!(pass, "\"PASS\"");
        assert_eq!(fail, "\"FAIL\"");
        assert_eq!(timeout, "\"TIMEOUT\"");
    }

    #[test]
    fn check_status_round_trips() {
        for status in [CheckStatus::Pass, CheckStatus::Fail, CheckStatus::Timeout] {
            let json = serde_json::to_string(&status).unwrap();
            let back: CheckStatus = serde_json::from_str(&json).unwrap();
            assert_eq!(status, back);
        }
    }

    #[test]
    fn build_result_serializes_with_fields() {
        let result = BuildResult {
            service_name: "rust-sidecar-core".to_string(),
            status: CheckStatus::Pass,
            duration_secs: 12.5,
            command_executed: "cargo build".to_string(),
            errors: Vec::new(),
            timestamp: Utc::now(),
        };
        let json = serde_json::to_string(&result).unwrap();
        assert!(json.contains("\"PASS\""));
        assert!(json.contains("rust-sidecar-core"));
        assert!(json.contains("cargo build"));
    }

    #[test]
    fn build_report_serializes_summary() {
        let report = BuildReport {
            results: Vec::new(),
            total_services: 3,
            passed: 2,
            failed: 1,
            total_duration_secs: 45.0,
            timestamp: Utc::now(),
        };
        let json = serde_json::to_string(&report).unwrap();
        assert!(json.contains("\"total_services\":3"));
        assert!(json.contains("\"passed\":2"));
        assert!(json.contains("\"failed\":1"));
    }

    #[test]
    fn service_spec_round_trips() {
        let spec = ServiceSpec {
            name: "landing-next".to_string(),
            command: "npm run build".to_string(),
            cwd: PathBuf::from("landing-next"),
            timeout_secs: 300,
            check_type: CheckType::NpmBuild,
        };
        let json = serde_json::to_string(&spec).unwrap();
        let back: ServiceSpec = serde_json::from_str(&json).unwrap();
        assert_eq!(back.name, "landing-next");
        assert_eq!(back.timeout_secs, 300);
        assert_eq!(back.check_type, CheckType::NpmBuild);
    }
}
