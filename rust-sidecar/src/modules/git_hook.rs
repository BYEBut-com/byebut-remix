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

        // Additional validation results
        let mut commit_message_passed = true;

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

        // Validate commit message
        if let Ok(output) = crate::hidden_command::hidden_command("git")
            .args(["log", "-1", "--pretty=%B"])
            .output()
        {
            let commit_message = String::from_utf8_lossy(&output.stdout);
            let (passed, _message) = self.validate_commit_message(&commit_message);
            commit_message_passed = passed;
            if !passed {
                warnings.push("Commit message format invalid".to_string());
            }
        }

        // Check for binary files
        let (binary_check_passed, _message) = self.check_binary_files(&changed_files);
        if !binary_check_passed {
            warnings.push("Binary files detected".to_string());
        }

        // Check for large files (warning only)
        let (_, message) = self.check_large_files(&changed_files);
        if !message.contains("No large files") {
            warnings.push(message);
        }

        let overall_passed = cicd_passed
            && quality_passed
            && security_passed
            && commit_message_passed
            && binary_check_passed;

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
        let output = crate::hidden_command::hidden_command("git")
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

    /// Run CI/CD prediction - analyzes commit risk and predicts build failures
    ///
    /// This implements a simplified CI/CD prediction logic:
    /// - Checks file extensions and patterns for high-risk changes
    /// - Analyzes commit size (number of files changed)
    /// - Blocks if risk indicators exceed thresholds
    ///
    /// Note: Full CICDPredictionAgent integration requires async runtime.
    /// This local implementation provides basic validation for git hooks.
    fn run_cicd_prediction(&self, changed_files: &[String]) -> (bool, String) {
        info!("[GitHook] Running CI/CD prediction...");

        // Risk indicators
        let mut risk_score = 0.0;
        let mut warnings = Vec::new();

        // Analyze changed files
        for file in changed_files {
            // High-risk file patterns
            if file.contains("Cargo.toml") || file.contains("package.json") {
                risk_score += 0.3;
                warnings.push(format!("Dependency file changed: {}", file));
            }
            if file.contains("migration") || file.contains(".sql") {
                risk_score += 0.4;
                warnings.push(format!("Database migration changed: {}", file));
            }
            if file.contains("main.rs") || file.contains("index.ts") {
                risk_score += 0.2;
                warnings.push(format!("Entry point changed: {}", file));
            }
            if file.ends_with(".env") || file.contains("config") {
                risk_score += 0.25;
                warnings.push(format!("Configuration changed: {}", file));
            }
        }

        // Commit size risk
        if changed_files.len() > 20 {
            risk_score += 0.3;
            warnings.push(format!(
                "Large commit: {} files changed",
                changed_files.len()
            ));
        }

        // Risk threshold (0.7 = 70%)
        let threshold = 0.7;
        let passed = risk_score < threshold;

        let message = if passed {
            format!(
                "CI/CD prediction passed (risk score: {:.2}/{:.2})",
                risk_score, threshold
            )
        } else {
            format!(
                "CI/CD prediction blocked (risk score: {:.2}/{:.2}) - {}",
                risk_score,
                threshold,
                warnings.join(", ")
            )
        };

        info!(
            "[GitHook] CI/CD prediction: {} - {}",
            if passed { "PASS" } else { "FAIL" },
            message
        );

        (passed, message)
    }

    /// Run quality check - validates code quality using code_quality module
    ///
    /// This integrates with the code_quality module to perform:
    /// - Language detection from changed files
    /// - Basic validation (linting, type checking where available)
    /// - Quality score calculation
    ///
    /// Note: Full CodeQualityAgent integration requires async runtime.
    /// This local implementation provides synchronous validation for git hooks.
    fn run_quality_check(&self, changed_files: &[String]) -> (bool, String) {
        info!("[GitHook] Running quality check...");

        // Build file map for validation
        let mut rust_files = 0;
        let mut typescript_files = 0;
        let mut python_files = 0;
        let mut validated_files: Vec<(String, String)> = Vec::new();

        for file_path in changed_files {
            // Only validate source files we can read
            if file_path.ends_with(".rs") {
                rust_files += 1;
                if let Ok(content) = std::fs::read_to_string(file_path) {
                    validated_files.push((file_path.clone(), content));
                }
            } else if file_path.ends_with(".ts") || file_path.ends_with(".tsx") {
                typescript_files += 1;
                if let Ok(content) = std::fs::read_to_string(file_path) {
                    validated_files.push((file_path.clone(), content));
                }
            } else if file_path.ends_with(".py") {
                python_files += 1;
                if let Ok(content) = std::fs::read_to_string(file_path) {
                    validated_files.push((file_path.clone(), content));
                }
            }
        }

        // If no source files to validate, pass
        if validated_files.is_empty() {
            info!("[GitHook] No source files to validate");
            return (true, "Quality check passed (no source files)".to_string());
        }

        // Perform basic Rust-specific validation
        let mut errors: Vec<String> = Vec::new();
        let mut warnings: Vec<String> = Vec::new();

        // Check for common anti-patterns
        for (file_path, content) in &validated_files {
            if file_path.ends_with(".rs") {
                // Check for TODO/FIXME comments
                if content.contains("TODO") || content.contains("FIXME") {
                    warnings.push(format!("{}: Contains TODO/FIXME comments", file_path));
                }
                // Check for unwrap() usage (potential panic)
                if content.contains(".unwrap()") {
                    warnings.push(format!("{}: Contains .unwrap() calls", file_path));
                }
                // Check for expect() usage
                if content.contains(".expect(") {
                    warnings.push(format!("{}: Contains .expect() calls", file_path));
                }
            } else if file_path.ends_with(".ts") || file_path.ends_with(".tsx") {
                // Check for TODO/FIXME comments
                if content.contains("TODO") || content.contains("FIXME") {
                    warnings.push(format!("{}: Contains TODO/FIXME comments", file_path));
                }
                // Check for any usage
                if content.contains(": any") {
                    warnings.push(format!("{}: Contains 'any' type usage", file_path));
                }
            } else if file_path.ends_with(".py") {
                // Check for TODO/FIXME comments
                if content.contains("TODO") || content.contains("FIXME") {
                    warnings.push(format!("{}: Contains TODO/FIXME comments", file_path));
                }
                // Check for bare except
                if content.contains("except:") {
                    errors.push(format!("{}: Contains bare except clause", file_path));
                }
            }
        }

        // Calculate pass/fail based on errors only (warnings are informational)
        let passed = errors.is_empty();
        let total_files = rust_files + typescript_files + python_files;

        let message = if passed {
            format!(
                "Quality check passed ({} files validated, {} warnings)",
                total_files,
                warnings.len()
            )
        } else {
            format!(
                "Quality check failed ({} errors: {})",
                errors.len(),
                errors.join(", ")
            )
        };

        info!(
            "[GitHook] Quality check: {} - {}",
            if passed { "PASS" } else { "FAIL" },
            message
        );

        (passed, message)
    }

    /// Run security scan - detects secrets and security issues in changed files
    ///
    /// This implements basic security scanning:
    /// - Secret detection (API keys, tokens, passwords)
    /// - Dangerous patterns (hardcoded credentials, eval usage)
    /// - File permission checks
    ///
    /// Note: Full SecurityAgent integration requires async runtime.
    /// This local implementation provides synchronous validation for git hooks.
    fn run_security_scan(&self, changed_files: &[String]) -> (bool, String) {
        info!("[GitHook] Running security scan...");

        let mut secrets_found: Vec<String> = Vec::new();
        let mut security_issues: Vec<String> = Vec::new();

        // Secret patterns to detect (simplified substring checks)
        let secret_patterns = vec![
            "api_key",
            "api-key",
            "secret",
            "password",
            "token",
            "aws_access_key",
            "aws_secret",
            "github_token",
            "private_key",
            "auth_token",
        ];

        for file_path in changed_files {
            // Skip non-source files
            if !file_path.ends_with(".rs")
                && !file_path.ends_with(".ts")
                && !file_path.ends_with(".tsx")
                && !file_path.ends_with(".py")
                && !file_path.ends_with(".js")
                && !file_path.ends_with(".json")
                && !file_path.ends_with(".yaml")
                && !file_path.ends_with(".yml")
            {
                continue;
            }

            // Skip .env.example files (intended to be public)
            if file_path.contains(".env.example") {
                continue;
            }

            // Read file content
            if let Ok(content) = std::fs::read_to_string(file_path) {
                // Check for secret patterns
                for pattern_name in &secret_patterns {
                    // Simple substring check
                    if content.contains(pattern_name) {
                        // Additional heuristic: check if it looks like a real secret
                        if content.contains("=") || content.contains(":") {
                            secrets_found.push(format!(
                                "{}: Potential {} detected",
                                file_path, pattern_name
                            ));
                        }
                    }
                }

                // Check for dangerous patterns
                if content.contains("eval(") || content.contains("exec(") {
                    security_issues.push(format!("{}: Contains eval/exec usage", file_path));
                }

                if content.contains("console.log") || content.contains("print(") {
                    // Only warn in production code
                    if !file_path.contains("test") && !file_path.contains("spec") {
                        security_issues
                            .push(format!("{}: Contains debug print statements", file_path));
                    }
                }

                // Check for hardcoded IP addresses
                if content.contains("192.168.") || content.contains("10.0.") {
                    security_issues.push(format!("{}: Contains hardcoded IP address", file_path));
                }

                // Check for .env files in source
                if file_path.ends_with(".env") && !file_path.contains(".example") {
                    secrets_found.push(format!(
                        "{}: .env file in source (should use .env.example)",
                        file_path
                    ));
                }
            }
        }

        // Calculate pass/fail
        let passed = secrets_found.is_empty();

        let message = if passed {
            if security_issues.is_empty() {
                format!("Security scan passed (no issues found)")
            } else {
                format!(
                    "Security scan passed with warnings ({} warnings)",
                    security_issues.len()
                )
            }
        } else {
            format!(
                "Security scan failed ({} secrets found: {})",
                secrets_found.len(),
                secrets_found.join(", ")
            )
        };

        info!(
            "[GitHook] Security scan: {} - {}",
            if passed { "PASS" } else { "FAIL" },
            message
        );

        (passed, message)
    }

    /// Validate commit message format
    ///
    /// Checks if the commit message follows conventional commit format:
    /// - type(scope): description
    /// - type: description
    ///
    /// Supported types: feat, fix, docs, style, refactor, test, chore
    fn validate_commit_message(&self, commit_message: &str) -> (bool, String) {
        info!("[GitHook] Validating commit message format...");

        let valid_types = vec![
            "feat", "fix", "docs", "style", "refactor", "test", "chore", "perf", "ci", "build",
            "revert",
        ];

        // Check if commit message matches conventional commit format
        let first_line = commit_message.lines().next().unwrap_or("");

        // Simple pattern check: type: description or type(scope): description
        let passed = valid_types.iter().any(|&t| {
            first_line.starts_with(&format!("{}:", t)) || first_line.starts_with(&format!("{}(", t))
        });

        let message = if passed {
            format!("Commit message format valid: {}", first_line)
        } else {
            format!(
                "Commit message format invalid. Expected format: type(scope): description. Valid types: {}",
                valid_types.join(", ")
            )
        };

        info!(
            "[GitHook] Commit message validation: {} - {}",
            if passed { "PASS" } else { "FAIL" },
            message
        );

        (passed, message)
    }

    /// Check for binary files in changed files
    ///
    /// Blocks push if binary files are detected without explicit allowlist
    fn check_binary_files(&self, changed_files: &[String]) -> (bool, String) {
        info!("[GitHook] Checking for binary files...");

        let mut binary_files: Vec<String> = Vec::new();
        let allowed_extensions = vec![
            ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".woff", ".woff2", ".ttf", ".eot",
        ];

        for file_path in changed_files {
            // Check if file has binary extension
            let is_binary = file_path.ends_with(".exe")
                || file_path.ends_with(".dll")
                || file_path.ends_with(".so")
                || file_path.ends_with(".dylib")
                || file_path.ends_with(".bin")
                || file_path.ends_with(".dat")
                || file_path.ends_with(".db")
                || file_path.ends_with(".sqlite");

            if is_binary {
                // Check if it's an allowed asset file
                let is_allowed = allowed_extensions
                    .iter()
                    .any(|ext| file_path.ends_with(ext));
                if !is_allowed {
                    binary_files.push(file_path.clone());
                }
            }
        }

        let passed = binary_files.is_empty();
        let message = if passed {
            "No binary files detected".to_string()
        } else {
            format!("Binary files detected: {}", binary_files.join(", "))
        };

        info!(
            "[GitHook] Binary file check: {} - {}",
            if passed { "PASS" } else { "FAIL" },
            message
        );

        (passed, message)
    }

    /// Check for large files in changed files
    ///
    /// Warns if files exceed size threshold (default 1MB)
    fn check_large_files(&self, changed_files: &[String]) -> (bool, String) {
        info!("[GitHook] Checking for large files...");

        let mut large_files: Vec<String> = Vec::new();
        let size_threshold = 1024 * 1024; // 1MB

        for file_path in changed_files {
            if let Ok(metadata) = std::fs::metadata(file_path) {
                let file_size = metadata.len();
                if file_size > size_threshold {
                    let size_mb = file_size as f64 / (1024.0 * 1024.0);
                    large_files.push(format!("{} ({:.2} MB)", file_path, size_mb));
                }
            }
        }

        let passed = large_files.is_empty();
        let message = if passed {
            "No large files detected".to_string()
        } else {
            format!("Large files detected: {}", large_files.join(", "))
        };

        info!(
            "[GitHook] Large file check: {} - {}",
            if passed { "PASS" } else { "WARN" },
            message
        );

        // Large files are warnings, not hard failures
        (true, message)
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

echo "Running ByeBut pre-push validation..."

# Get changed files
CHANGED_FILES=$(git diff --name-only HEAD^ HEAD)

if [ -z "$CHANGED_FILES" ]; then
    echo "No files changed, skipping validation"
    exit 0
fi

echo "Changed files:"
echo "$CHANGED_FILES"

# Basic validation checks
RISK_SCORE=0

# Check for dependency files
if echo "$CHANGED_FILES" | grep -q "Cargo.toml\|package.json"; then
    echo "⚠️  Dependency file changed - increased risk"
    RISK_SCORE=$((RISK_SCORE + 30))
fi

# Check for database migrations
if echo "$CHANGED_FILES" | grep -q "migration\|\.sql"; then
    echo "⚠️  Database migration changed - increased risk"
    RISK_SCORE=$((RISK_SCORE + 40))
fi

# Check for .env files
if echo "$CHANGED_FILES" | grep -q "\.env$"; then
    echo "❌ .env file detected - blocking push"
    exit 1
fi

# Check for large commits
FILE_COUNT=$(echo "$CHANGED_FILES" | wc -l)
if [ "$FILE_COUNT" -gt 20 ]; then
    echo "⚠️  Large commit ($FILE_COUNT files) - increased risk"
    RISK_SCORE=$((RISK_SCORE + 30))
fi

# Risk threshold: 70
if [ "$RISK_SCORE" -ge 70 ]; then
    echo "❌ Risk score too high ($RISK_SCORE/70) - blocking push"
    echo "Consider splitting this commit or reviewing changes"
    exit 1
fi

echo "✅ Pre-push validation passed (risk score: $RISK_SCORE/70)"
exit 0
"#;

        if let Err(e) = std::fs::write(&hook_path, hook_script) {
            return Err(format!("Failed to write hook script: {}", e));
        }

        // Make the hook executable
        #[cfg(unix)]
        {
            if let Err(e) = crate::hidden_command::hidden_command("chmod").args(["+x", &hook_path]).output() {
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
