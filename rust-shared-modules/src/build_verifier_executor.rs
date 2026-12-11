//! Build Verifier Executor - Execute builds with timeout handling
//!
//! Runs build commands for Rust, npm, tsc, pytest, and vitest with
//! proper error collection and timeout enforcement.

use crate::build_verifier::{BuildReport, BuildResult, CheckStatus, ServiceSpec, VerifierConfig};
use chrono::Utc;
use std::path::Path;
use std::process::Stdio;
use std::time::Instant;

/// Execute a single build with timeout
pub fn execute_build(service: &ServiceSpec) -> BuildResult {
    let start = Instant::now();

    // Verify directory exists
    if !Path::new(&service.cwd).exists() {
        return BuildResult {
            service_name: service.name.clone(),
            status: CheckStatus::Fail,
            duration_secs: 0.0,
            command_executed: service.command.clone(),
            errors: vec!["directory not found".to_string()],
            timestamp: Utc::now(),
        };
    }

    // Execute command with timeout
    let result = execute_with_timeout(
        &service.command,
        service.cwd.to_str().unwrap_or(""),
        service.timeout_secs,
    );
    let duration_secs = start.elapsed().as_secs_f64();

    match result {
        ExecutionResult::Success => BuildResult {
            service_name: service.name.clone(),
            status: CheckStatus::Pass,
            duration_secs,
            command_executed: service.command.clone(),
            errors: Vec::new(),
            timestamp: Utc::now(),
        },
        ExecutionResult::Timeout => BuildResult {
            service_name: service.name.clone(),
            status: CheckStatus::Timeout,
            duration_secs,
            command_executed: service.command.clone(),
            errors: vec![format!("Timeout after {}s", service.timeout_secs)],
            timestamp: Utc::now(),
        },
        ExecutionResult::Error(errors) => BuildResult {
            service_name: service.name.clone(),
            status: CheckStatus::Fail,
            duration_secs,
            command_executed: service.command.clone(),
            errors: errors.into_iter().take(20).collect(), // Max 20 errors
            timestamp: Utc::now(),
        },
    }
}

/// Execute all services in a verifier config
pub fn run_all(config: &VerifierConfig) -> BuildReport {
    let start = Instant::now();
    let mut report = BuildReport {
        results: Vec::new(),
        total_services: config.services.len(),
        passed: 0,
        failed: 0,
        total_duration_secs: 0.0,
        timestamp: Utc::now(),
    };

    for service in &config.services {
        let result = execute_build(service);
        report.results.push(result);

        // Check if continue on failure is enabled
        if !config.continue_on_failure
            && report
                .results
                .last()
                .is_some_and(|r| r.status != CheckStatus::Pass)
        {
            break;
        }
    }

    report.total_duration_secs = start.elapsed().as_secs_f64();
    report.compute_summary();
    report
}

/// Result of command execution
enum ExecutionResult {
    Success,
    Timeout,
    Error(Vec<String>),
}

/// Execute command with timeout using std::process::Command
fn execute_with_timeout(command: &str, cwd: &str, timeout_secs: u64) -> ExecutionResult {
    // Parse command (simple: first word is program, rest are args)
    let parts: Vec<&str> = command.split_whitespace().collect();
    if parts.is_empty() {
        return ExecutionResult::Error(vec!["empty command".to_string()]);
    }

    let program = parts[0];
    let args = &parts[1..];

    // For Windows, handle special commands
    #[cfg(target_os = "windows")]
    let (program, args) = match program {
        "cargo" => ("cargo.exe", args),
        "npm" => ("npm.cmd", args),
        "npx" => ("npx.cmd", args),
        _ => (program, args),
    };

    let mut child = match crate::hidden_command::hidden_command(program)
        .args(args)
        .current_dir(cwd)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(child) => child,
        Err(e) => return ExecutionResult::Error(vec![format!("Failed to spawn: {}", e)]),
    };

    // Wait for output with timeout
    let timeout_duration = std::time::Duration::from_secs(timeout_secs);
    let start = Instant::now();

    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if status.success() {
                    return ExecutionResult::Success;
                } else {
                    let code = status
                        .code()
                        .map(|c| c.to_string())
                        .unwrap_or_else(|| "unknown".to_string());
                    return ExecutionResult::Error(vec![format!("Exit code: {}", code)]);
                }
            }
            Ok(None) => {
                if start.elapsed() > timeout_duration {
                    let _ = child.kill();
                    return ExecutionResult::Timeout;
                }
                std::thread::sleep(std::time::Duration::from_millis(100));
            }
            Err(e) => return ExecutionResult::Error(vec![format!("Wait error: {}", e)]),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_execute_build_nonexistent_directory() {
        let service = ServiceSpec {
            name: "test".to_string(),
            command: "echo hello".to_string(),
            cwd: std::path::PathBuf::from("/nonexistent/path"),
            timeout_secs: 5,
            check_type: crate::build_verifier::CheckType::CargoBuild,
        };

        let result = execute_build(&service);
        assert_eq!(result.status, CheckStatus::Fail);
        assert!(result.errors.iter().any(|e| e.contains("not found")));
    }

    #[test]
    fn test_build_report_compute_summary() {
        let mut report = BuildReport {
            results: vec![
                BuildResult {
                    service_name: "srv1".to_string(),
                    status: CheckStatus::Pass,
                    duration_secs: 10.0,
                    command_executed: "cargo build".to_string(),
                    errors: vec![],
                    timestamp: chrono::Utc::now(),
                },
                BuildResult {
                    service_name: "srv2".to_string(),
                    status: CheckStatus::Fail,
                    duration_secs: 5.0,
                    command_executed: "npm build".to_string(),
                    errors: vec!["Error".to_string()],
                    timestamp: chrono::Utc::now(),
                },
            ],
            total_services: 2,
            passed: 0,
            failed: 0,
            total_duration_secs: 0.0,
            timestamp: chrono::Utc::now(),
        };

        report.compute_summary();
        assert_eq!(report.passed, 1);
        assert_eq!(report.failed, 1);
    }

    #[test]
    fn test_run_all_continue_on_failure() {
        let config = VerifierConfig {
            services: vec![
                ServiceSpec {
                    name: "fail1".to_string(),
                    command: "false".to_string(), // Will fail on Unix, succeed on Windows
                    cwd: std::path::PathBuf::from("."),
                    timeout_secs: 5,
                    check_type: crate::build_verifier::CheckType::CargoBuild,
                },
                ServiceSpec {
                    name: "success".to_string(),
                    command: "true".to_string(), // Will succeed on Unix, fail on Windows
                    cwd: std::path::PathBuf::from("."),
                    timeout_secs: 5,
                    check_type: crate::build_verifier::CheckType::NpmBuild,
                },
            ],
            max_errors_per_service: 20,
            continue_on_failure: true,
        };

        let report = run_all(&config);
        assert_eq!(report.total_services, 2);
        // Should have executed both since continue_on_failure = true
        assert_eq!(report.results.len(), 2);
    }
}
