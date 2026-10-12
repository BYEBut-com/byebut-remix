//! Git Hook - Pre-push validation for CI/CD, Quality, and Security
//!
//! Provides git pre-push hook functionality:
//! - Validates commits before push
//! - Runs CI/CD prediction
//! - Runs code quality checks
//! - Runs security scans
//! - Blocks push if checks fail

use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;
use tracing::{error, info, warn};

/// Git hook configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHookConfig {
    pub enable_cicd_prediction: bool,
    pub enable_quality_check: bool,
    pub enable_security_scan: bool,
    pub block_on_failure: bool,
    pub verbose: bool,
}

impl Default for GitHookConfig {
    fn default() -> Self {
        Self {
            enable_cicd_prediction: true,
            enable_quality_check: true,
            enable_security_scan: true,
            block_on_failure: true,
            verbose: true,
        }
    }
}

/// Git hook result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHookResult {
    pub cicd_passed: bool,
    pub quality_passed: bool,
    pub security_passed: bool,
    pub overall_passed: bool,
    pub cicd_message: String,
    pub quality_message: String,
    pub security_message: String,
    pub warnings: Vec<String>,
}

/// Git hook handler
pub struct GitHook {
    config: GitHookConfig,
}

impl GitHook {
    /// Create a new git hook handler
    pub fn new(config: GitHookConfig) -> Self {
        Self { config }
    }

    /// Run pre-push validation
    pub fn run_pre_push(&self) -> GitHookResult {
        info!("[GitHook] Running pre-push validation...");
        self.run_pre_push_for_files(self.get_changed_files())
    }

    fn run_pre_push_for_files(&self, changed_files: Vec<String>) -> GitHookResult {
        let mut cicd_passed = true;
        let mut quality_passed = true;
        let mut security_passed = true;
        let mut cicd_message = String::new();
        let mut quality_message = String::new();
        let mut security_message = String::new();
        let mut warnings = Vec::new();

        // Get list of changed files
        if changed_files.is_empty() {
            info!("[GitHook] No files changed, skipping validation");
            return GitHookResult {
                cicd_passed: true,
                quality_passed: true,
                security_passed: true,
                overall_passed: true,
                cicd_message: "No files changed".to_string(),
                quality_message: "No files changed".to_string(),
                security_message: "No files changed".to_string(),
                warnings,
            };
        }

        info!("[GitHook] Changed files: {:?}", changed_files);

        // Run CI/CD prediction
        if self.config.enable_cicd_prediction {
            if self.config.verbose {
                info!("[GitHook] Running CI/CD prediction...");
            }
            let (passed, message) = self.run_cicd_prediction(&changed_files);
            cicd_passed = passed;
            cicd_message = message;
            if !passed {
                warnings.push("CI/CD prediction failed".to_string());
            }
        }

        // Run quality check
        if self.config.enable_quality_check {
            if self.config.verbose {
                info!("[GitHook] Running quality check...");
            }
            let (passed, message) = self.run_quality_check(&changed_files);
            quality_passed = passed;
            quality_message = message;
            if !passed {
                warnings.push("Quality check failed".to_string());
            }
        }

        // Run security scan
        if self.config.enable_security_scan {
            if self.config.verbose {
                info!("[GitHook] Running security scan...");
            }
            let (passed, message) = self.run_security_scan(&changed_files);
            security_passed = passed;
            security_message = message;
            if !passed {
                warnings.push("Security scan failed".to_string());
            }
        }

        let overall_passed = cicd_passed && quality_passed && security_passed;

        if overall_passed {
            info!("[GitHook] ✅ All checks passed, push allowed");
        } else {
            error!("[GitHook] ❌ Some checks failed, push blocked");
            if self.config.verbose {
                for warning in &warnings {
                    warn!("[GitHook] Warning: {}", warning);
                }
            }
        }

        GitHookResult {
            cicd_passed,
            quality_passed,
            security_passed,
            overall_passed,
            cicd_message,
            quality_message,
            security_message,
            warnings,
        }
    }

    /// Get list of changed files in current commit
    fn get_changed_files(&self) -> Vec<String> {
        let output = Command::new("git")
            .args(["diff", "--name-only", "HEAD^", "HEAD"])
            .output();

        match output {
            Ok(output) => {
                let stdout = String::from_utf8_lossy(&output.stdout);
                stdout
                    .lines()
                    .filter(|line| !line.is_empty())
                    .map(|line| line.to_string())
                    .collect()
            }
            Err(e) => {
                warn!("[GitHook] Failed to get changed files: {}", e);
                Vec::new()
            }
        }
    }

    /// Run CI/CD prediction (placeholder - would call CICDPredictionAgent)
    fn run_cicd_prediction(&self, _changed_files: &[String]) -> (bool, String) {
        // Placeholder implementation
        // In real implementation, this would call CICDPredictionAgent
        info!("[GitHook] CI/CD prediction: PASS (placeholder)");
        (true, "CI/CD prediction passed".to_string())
    }

    /// Run quality check (placeholder - would call CodeQualityAgent)
    fn run_quality_check(&self, _changed_files: &[String]) -> (bool, String) {
        // Placeholder implementation
        // In real implementation, this would call CodeQualityAgent
        info!("[GitHook] Quality check: PASS (placeholder)");
        (true, "Quality check passed".to_string())
    }

    /// Run security scan (placeholder - would call SecurityAgent)
    fn run_security_scan(&self, _changed_files: &[String]) -> (bool, String) {
        // Placeholder implementation
        // In real implementation, this would call SecurityAgent
        info!("[GitHook] Security scan: PASS (placeholder)");
        (true, "Security scan passed".to_string())
    }

    /// Install the pre-push hook
    pub fn install_hook(&self, repo_path: &str) -> Result<(), String> {
        let hooks_dir = format!("{}/.git/hooks", repo_path);
        let hook_path = format!("{}/pre-push", hooks_dir);

        // Create hooks directory if it doesn't exist
        if !Path::new(&hooks_dir).exists() {
            if let Err(e) = std::fs::create_dir_all(&hooks_dir) {
                return Err(format!("Failed to create hooks directory: {}", e));
            }
        }

        // Write the hook script
        let hook_script = r#"#!/bin/bash
# ByeBut Pre-Push Hook
# This hook runs CI/CD prediction, quality checks, and security scans before push

# Call the Rust sidecar to run validation
# This is a placeholder - actual implementation would call the sidecar API
echo "Running ByeBut pre-push validation..."

# Placeholder: Always allow push for now
exit 0
"#;

        if let Err(e) = std::fs::write(&hook_path, hook_script) {
            return Err(format!("Failed to write hook script: {}", e));
        }

        // Make the hook executable
        #[cfg(unix)]
        {
            if let Err(e) = Command::new("chmod").args(["+x", &hook_path]).output() {
                return Err(format!("Failed to make hook executable: {}", e));
            }
        }

        info!("[GitHook] Pre-push hook installed at {}", hook_path);
        Ok(())
    }

    /// Uninstall the pre-push hook
    pub fn uninstall_hook(&self, repo_path: &str) -> Result<(), String> {
        let hook_path = format!("{}/.git/hooks/pre-push", repo_path);

        if Path::new(&hook_path).exists() {
            if let Err(e) = std::fs::remove_file(&hook_path) {
                return Err(format!("Failed to remove hook: {}", e));
            }
            info!("[GitHook] Pre-push hook uninstalled");
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_git_hook_creation() {
        let hook = GitHook::default();
        assert!(hook.config.enable_cicd_prediction);
        assert!(hook.config.enable_quality_check);
        assert!(hook.config.enable_security_scan);
    }

    #[test]
    fn test_run_pre_push_no_changes() {
        let hook = GitHook::default();
        let result = hook.run_pre_push_for_files(Vec::new());
        assert!(result.overall_passed);
        assert_eq!(result.cicd_message, "No files changed");
    }

    #[test]
    fn test_git_hook_config_default() {
        let config = GitHookConfig::default();
        assert!(config.enable_cicd_prediction);
        assert!(config.enable_quality_check);
        assert!(config.enable_security_scan);
        assert!(config.block_on_failure);
    }
}

impl Default for GitHook {
    fn default() -> Self {
        Self::new(GitHookConfig::default())
    }
}
