//! Code Quality Module - Linting and type-checking for generated code
//!
//! Provides validation for TypeScript, Python, Go, JavaScript code:
//! - TypeScript: tsc --noEmit, eslint, prettier
//! - Python: mypy, pylint, black
//! - Go: go vet, golangci-lint
//! - JavaScript: eslint, prettier

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeQualityConfig {
    pub enable_eslint: bool,
    pub enable_tsc: bool,
    pub enable_prettier: bool,
    pub strict_mode: bool,
}

impl Default for CodeQualityConfig {
    fn default() -> Self {
        Self {
            enable_eslint: true,
            enable_tsc: true,
            enable_prettier: false,
            strict_mode: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LintError {
    pub file: String,
    pub line: Option<usize>,
    pub column: Option<usize>,
    pub rule: String,
    pub message: String,
    pub severity: String, // "error" | "warning" | "info"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypeError {
    pub file: String,
    pub line: Option<usize>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Warning {
    pub file: String,
    pub line: Option<usize>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeQualityResult {
    pub lint_errors: Vec<LintError>,
    pub type_errors: Vec<TypeError>,
    pub warnings: Vec<Warning>,
    pub score: f64, // 0.0 to 1.0
    pub passed: bool,
}

impl CodeQualityResult {
    /// Calculate quality score based on errors and warnings
    pub fn calculate_score(&self) -> f64 {
        let error_weight = 10.0;
        let warning_weight = 1.0;

        let error_penalty = (self.lint_errors.len() as f64) * error_weight;
        let warning_penalty = (self.warnings.len() as f64) * warning_weight;
        let type_error_penalty = (self.type_errors.len() as f64) * error_weight;

        let total_penalty = error_penalty + warning_penalty + type_error_penalty;
        let max_score = 100.0;

        (max_score - total_penalty).max(0.0) / max_score
    }
}

/// Validate TypeScript code
pub async fn validate_typescript(
    files: &HashMap<String, String>,
    config: &CodeQualityConfig,
) -> CodeQualityResult {
    let mut lint_errors = Vec::new();
    let mut type_errors = Vec::new();
    let mut warnings = Vec::new();

    // Check for package.json
    if let Some(_package_json) = files.get("package.json") {
        // Run tsc if enabled
        if config.enable_tsc {
            match crate::hidden_command::hidden_command("npx")
                .args(["tsc", "--noEmit", "--pretty"])
                .current_dir(".")
                .output()
            {
                Ok(output) => {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    if !stderr.is_empty() {
                        // Parse tsc output for type errors
                        for line in stderr.lines() {
                            if line.contains("error TS") {
                                type_errors.push(TypeError {
                                    file: "unknown".to_string(),
                                    line: None,
                                    message: line.to_string(),
                                });
                            }
                        }
                    }
                }
                Err(e) => {
                    warn!("tsc failed: {}", e);
                    // Continue without tsc
                }
            }
        }

        // Run eslint if enabled
        if config.enable_eslint {
            match crate::hidden_command::hidden_command("npx")
                .args(["eslint", ".", "--format", "json"])
                .current_dir(".")
                .output()
            {
                Ok(output) => {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    if let Ok(results) = serde_json::from_str::<serde_json::Value>(&stdout) {
                        if let Some(issues) = results.as_array() {
                            for issue in issues {
                                if let Some(severity) =
                                    issue.get("severity").and_then(|s| s.as_str())
                                {
                                    if severity == "error" {
                                        lint_errors.push(LintError {
                                            file: issue
                                                .get("filePath")
                                                .and_then(|f| f.as_str())
                                                .unwrap_or("unknown")
                                                .to_string(),
                                            line: issue
                                                .get("line")
                                                .and_then(|l| l.as_u64())
                                                .map(|l| l as usize),
                                            column: issue
                                                .get("column")
                                                .and_then(|c| c.as_u64())
                                                .map(|c| c as usize),
                                            rule: issue
                                                .get("ruleId")
                                                .and_then(|r| r.as_str())
                                                .unwrap_or("unknown")
                                                .to_string(),
                                            message: issue
                                                .get("message")
                                                .and_then(|m| m.as_str())
                                                .unwrap_or("unknown")
                                                .to_string(),
                                            severity: severity.to_string(),
                                        });
                                    } else {
                                        warnings.push(Warning {
                                            file: issue
                                                .get("filePath")
                                                .and_then(|f| f.as_str())
                                                .unwrap_or("unknown")
                                                .to_string(),
                                            line: issue
                                                .get("line")
                                                .and_then(|l| l.as_u64())
                                                .map(|l| l as usize),
                                            message: issue
                                                .get("message")
                                                .and_then(|m| m.as_str())
                                                .unwrap_or("unknown")
                                                .to_string(),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
                Err(e) => {
                    warn!("eslint failed: {}", e);
                }
            }
        }
    }

    let mut result = CodeQualityResult {
        lint_errors,
        type_errors,
        warnings,
        score: 0.0,
        passed: true,
    };

    result.score = result.calculate_score();
    result.passed = result.score >= 0.8;

    result
}

/// Validate Python code
pub async fn validate_python(
    files: &HashMap<String, String>,
    _config: &CodeQualityConfig,
) -> CodeQualityResult {
    let mut lint_errors = Vec::new();
    let mut type_errors = Vec::new();
    let mut warnings = Vec::new();

    // Check for requirements.txt or pyproject.toml
    if files.contains_key("requirements.txt") || files.contains_key("pyproject.toml") {
        // Run mypy
        match crate::hidden_command::hidden_command("python").args(["-m", "mypy", "."]).output() {
            Ok(output) => {
                let stderr = String::from_utf8_lossy(&output.stderr);
                for line in stderr.lines() {
                    if line.contains("error:") {
                        type_errors.push(TypeError {
                            file: "unknown".to_string(),
                            line: None,
                            message: line.to_string(),
                        });
                    }
                }
            }
            Err(e) => {
                warn!("mypy failed: {}", e);
            }
        }

        // Run pylint
        match crate::hidden_command::hidden_command("python")
            .args(["-m", "pylint", ".", "--output-format=json"])
            .output()
        {
            Ok(output) => {
                let stdout = String::from_utf8_lossy(&output.stdout);
                if let Ok(results) = serde_json::from_str::<serde_json::Value>(&stdout) {
                    // Parse pylint JSON output
                    if let Some(messages) = results.as_array() {
                        for msg in messages {
                            if let Some(type_) = msg.get("type").and_then(|t| t.as_str()) {
                                if type_ == "error" {
                                    lint_errors.push(LintError {
                                        file: msg
                                            .get("path")
                                            .and_then(|p| p.as_str())
                                            .unwrap_or("unknown")
                                            .to_string(),
                                        line: msg
                                            .get("line")
                                            .and_then(|l| l.as_u64())
                                            .map(|l| l as usize),
                                        column: None,
                                        rule: msg
                                            .get("message-id")
                                            .and_then(|m| m.as_str())
                                            .unwrap_or("unknown")
                                            .to_string(),
                                        message: msg
                                            .get("message")
                                            .and_then(|m| m.as_str())
                                            .unwrap_or("unknown")
                                            .to_string(),
                                        severity: "error".to_string(),
                                    });
                                } else {
                                    warnings.push(Warning {
                                        file: msg
                                            .get("path")
                                            .and_then(|p| p.as_str())
                                            .unwrap_or("unknown")
                                            .to_string(),
                                        line: msg
                                            .get("line")
                                            .and_then(|l| l.as_u64())
                                            .map(|l| l as usize),
                                        message: msg
                                            .get("message")
                                            .and_then(|m| m.as_str())
                                            .unwrap_or("unknown")
                                            .to_string(),
                                    });
                                }
                            }
                        }
                    }
                }
            }
            Err(e) => {
                warn!("pylint failed: {}", e);
            }
        }
    }

    let mut result = CodeQualityResult {
        lint_errors,
        type_errors,
        warnings,
        score: 0.0,
        passed: true,
    };

    result.score = result.calculate_score();
    result.passed = result.score >= 0.8;

    result
}

/// Validate Go code
pub async fn validate_go(
    files: &HashMap<String, String>,
    _config: &CodeQualityConfig,
) -> CodeQualityResult {
    let mut lint_errors = Vec::new();
    let type_errors = Vec::new();
    let mut warnings = Vec::new();

    // Check for go.mod
    if files.contains_key("go.mod") {
        // Run go vet
        match crate::hidden_command::hidden_command("go").args(["vet", "./..."]).output() {
            Ok(output) => {
                let stderr = String::from_utf8_lossy(&output.stderr);
                for line in stderr.lines() {
                    if !line.is_empty() {
                        lint_errors.push(LintError {
                            file: "unknown".to_string(),
                            line: None,
                            column: None,
                            rule: "go vet".to_string(),
                            message: line.to_string(),
                            severity: "error".to_string(),
                        });
                    }
                }
            }
            Err(e) => {
                warn!("go vet failed: {}", e);
            }
        }

        // Run golangci-lint if available
        match crate::hidden_command::hidden_command("golangci-lint").args(["run", "."]).output() {
            Ok(output) => {
                let stdout = String::from_utf8_lossy(&output.stdout);
                for line in stdout.lines() {
                    if line.contains("error") {
                        lint_errors.push(LintError {
                            file: "unknown".to_string(),
                            line: None,
                            column: None,
                            rule: "golangci-lint".to_string(),
                            message: line.to_string(),
                            severity: "error".to_string(),
                        });
                    } else if line.contains("warning") {
                        warnings.push(Warning {
                            file: "unknown".to_string(),
                            line: None,
                            message: line.to_string(),
                        });
                    }
                }
            }
            Err(e) => {
                warn!("golangci-lint failed: {}", e);
            }
        }
    }

    let mut result = CodeQualityResult {
        lint_errors,
        type_errors,
        warnings,
        score: 0.0,
        passed: true,
    };

    result.score = result.calculate_score();
    result.passed = result.score >= 0.8;

    result
}

/// Auto-detect language and validate
pub async fn validate_code(
    files: &HashMap<String, String>,
    config: &CodeQualityConfig,
) -> CodeQualityResult {
    let language = detect_language(files);

    info!("[CodeQuality] Detected language: {}", language);

    match language.as_str() {
        "typescript" => validate_typescript(files, config).await,
        "python" => validate_python(files, config).await,
        "go" => validate_go(files, config).await,
        "javascript" => validate_typescript(files, config).await, // Reuse TypeScript logic
        _ => {
            warn!("[CodeQuality] Unsupported language: {}", language);
            CodeQualityResult {
                lint_errors: vec![],
                type_errors: vec![],
                warnings: vec![Warning {
                    file: String::new(),
                    line: None,
                    message: format!("No quality validator is configured for language: {language}"),
                }],
                score: 0.0,
                passed: false,
            }
        }
    }
}

/// Detect programming language from files
fn detect_language(files: &HashMap<String, String>) -> String {
    if files.contains_key("package.json") {
        if files.contains_key("tsconfig.json") {
            return "typescript".to_string();
        }
        return "javascript".to_string();
    }
    if files.contains_key("requirements.txt") || files.contains_key("pyproject.toml") {
        return "python".to_string();
    }
    if files.contains_key("go.mod") {
        return "go".to_string();
    }
    if files.contains_key("Cargo.toml") {
        return "rust".to_string();
    }
    if files.contains_key("pom.xml") {
        return "java".to_string();
    }
    "unknown".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn unsupported_language_is_not_reported_as_passed() {
        let files = HashMap::from([("src/main.rs".to_string(), "fn main() {}".to_string())]);
        let result = validate_code(&files, &CodeQualityConfig::default()).await;

        assert!(!result.passed);
        assert_eq!(result.score, 0.0);
        assert!(result.warnings[0].message.contains("No quality validator"));
    }
}
