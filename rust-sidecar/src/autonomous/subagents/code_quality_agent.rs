//! Code Quality Agent - Automated code quality validation and dead code detection
//!
//! This subagent handles:
//! - Executing CodeQuality validation on changed files
//! - Detecting dead code (unused functions, structs, imports)
//! - Detecting duplicate code blocks
//! - Calculating quality score (0-100)
//! - Blocking commits if score < threshold

use super::source_snapshot::load_target_files;
use super::{Subagent, SubagentResult, Task};
use crate::modules::code_quality::{validate_code, CodeQualityConfig, CodeQualityResult};
use crate::modules::console_alert_system::{AlertSeverity, AlertType, ConsoleAlertSystem};
use crate::modules::dead_code_detector::{DeadCodeDetector, DeadCodeDetectorConfig};
use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;

/// Code quality subagent
pub struct CodeQualityAgent {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    min_score: f64,
    block_commit: bool,
}

impl CodeQualityAgent {
    /// Create a new code quality agent
    pub fn new(min_score: f64, block_commit: bool) -> Self {
        Self {
            console_alert_system: None,
            min_score,
            block_commit,
        }
    }

    /// Set console alert system
    pub fn with_console_alert_system(
        mut self,
        console_alert_system: Arc<ConsoleAlertSystem>,
    ) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Validate code quality
    async fn validate_quality(
        &self,
        files: &HashMap<String, String>,
        target_path: &str,
    ) -> QualityValidationResult {
        let config = CodeQualityConfig::default();
        let quality_result = validate_code(files, &config).await;

        let dead_code_detector = DeadCodeDetector::new(DeadCodeDetectorConfig::default());
        let dead_code_result = dead_code_detector.scan_directory(target_path);

        let overall_score =
            weighted_quality_score(quality_result.score, dead_code_result.total_items);

        let passed = overall_score >= self.min_score;

        QualityValidationResult {
            passed,
            overall_score,
            quality_result,
            dead_code_count: dead_code_result.total_items,
            dead_code_items: dead_code_result.dead_code_items,
        }
    }

    /// Alert about quality issues
    fn alert(&self, message: String, severity: AlertSeverity, details: Vec<String>) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::Quality,
                severity,
                "CodeQualityAgent".to_string(),
                message,
            )
            .with_details(details);

            alert_system.add_alert(alert);
        }
    }
}

#[async_trait]
impl Subagent for CodeQualityAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Get target files from task parameters
        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let files = match load_target_files(target_path) {
            Ok(files) => files,
            Err(error) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    error,
                    start.elapsed().as_millis() as u64,
                );
            }
        };

        // Validate quality
        let validation_result = self.validate_quality(&files, target_path).await;

        let mut details = Vec::new();
        details.push(format!(
            "Overall score: {:.1}/100",
            validation_result.overall_score
        ));
        details.push(format!(
            "Lint errors: {}",
            validation_result.quality_result.lint_errors.len()
        ));
        details.push(format!(
            "Type errors: {}",
            validation_result.quality_result.type_errors.len()
        ));
        details.push(format!("Dead code: {}", validation_result.dead_code_count));

        if !validation_result.passed {
            let severity = if validation_result.overall_score < 50.0 {
                AlertSeverity::Critical
            } else if validation_result.overall_score < 70.0 {
                AlertSeverity::High
            } else {
                AlertSeverity::Medium
            };

            let mut details_with_suggestions = details.clone();

            // Add specific lint errors
            for error in &validation_result.quality_result.lint_errors {
                details_with_suggestions.push(format!(
                    "  - {}: {} (line {})",
                    error.file,
                    error.message,
                    error.line.unwrap_or(0)
                ));
            }

            // Add dead code items
            for dead_code in &validation_result.dead_code_items {
                details_with_suggestions.push(format!(
                    "  - {:?} {}: {} ({})",
                    dead_code.item_type, dead_code.name, dead_code.reason, dead_code.file_path
                ));
            }

            let mut message = format!(
                "Code quality scan: {:.1}/100 (FAIL) - {} dead code items",
                validation_result.overall_score, validation_result.dead_code_count
            );

            if self.block_commit {
                message.push_str(" - Commit blocked");
            }

            self.alert(message, severity, details_with_suggestions);
        } else {
            self.alert(
                format!(
                    "Code quality scan: {:.1}/100 (PASS)",
                    validation_result.overall_score
                ),
                AlertSeverity::Low,
                details,
            );
        }

        let result = serde_json::json!({
            "task_type": "quality_validation",
            "passed": validation_result.passed,
            "overall_score": validation_result.overall_score,
            "min_score": self.min_score,
            "lint_errors": validation_result.quality_result.lint_errors.len(),
            "type_errors": validation_result.quality_result.type_errors.len(),
            "dead_code_count": validation_result.dead_code_count,
            "block_commit": self.block_commit,
            "validated_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CodeQualityAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "quality_scanning".to_string(),
            "dead_code_detection".to_string(),
            "duplicate_detection".to_string(),
            "score_calculation".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3 // High priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CodeQualityAgent::new(self.min_score, self.block_commit))
    }
}

/// Quality validation result
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct QualityValidationResult {
    passed: bool,
    overall_score: f64,
    quality_result: CodeQualityResult,
    dead_code_count: usize,
    dead_code_items: Vec<crate::modules::dead_code_detector::DeadCodeItem>,
}

fn weighted_quality_score(code_quality_score: f64, dead_code_count: usize) -> f64 {
    let code_quality_percent = code_quality_score.clamp(0.0, 1.0) * 100.0;
    let dead_code_score = (100.0 - dead_code_count as f64 * 5.0).clamp(0.0, 100.0);
    code_quality_percent * 0.7 + dead_code_score * 0.3
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_code_quality_agent_creation() {
        let agent = CodeQualityAgent::default();
        assert_eq!(agent.name(), "CodeQualityAgent");
        assert_eq!(agent.min_score, 80.0);
        assert!(agent.block_commit);
    }

    #[test]
    fn test_code_quality_agent_custom() {
        let agent = CodeQualityAgent::new(90.0, false);
        assert_eq!(agent.min_score, 90.0);
        assert!(!agent.block_commit);
    }

    #[test]
    fn test_weighted_quality_score_uses_percent_scale() {
        assert_eq!(weighted_quality_score(1.0, 0), 100.0);
        assert_eq!(weighted_quality_score(0.0, 0), 30.0);
        assert_eq!(weighted_quality_score(1.0, 100), 70.0);
    }
}

impl Default for CodeQualityAgent {
    fn default() -> Self {
        Self::new(80.0, true)
    }
}
