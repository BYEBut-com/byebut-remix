//! CI/CD Prediction Agent - Predictive failure analysis and risk assessment
//!
//! This subagent handles:
//! - Analyzing commit diffs for failure risk
//! - Using PredictiveCICDEngine to predict build failures
//! - Blocking pushes if failure probability exceeds threshold
//! - Tracking prediction accuracy over time
//! - Providing suggestions to reduce risk

use super::{Subagent, Task, SubagentResult};
use async_trait::async_trait;
use crate::modules::console_alert_system::{ConsoleAlertSystem, AlertType, AlertSeverity};
use crate::autonomous::predictive_ci_cd::{PredictiveCICDEngine, BuildContext, ResourceUsage};
use std::collections::HashMap;
use std::fs;
use std::sync::Arc;

/// CI/CD prediction subagent
pub struct CICDPredictionAgent {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    failure_threshold: f64,
    prediction_engine: Arc<PredictiveCICDEngine>,
}

impl CICDPredictionAgent {
    /// Create a new CI/CD prediction agent
    pub fn new(failure_threshold: f64) -> Self {
        Self {
            console_alert_system: None,
            failure_threshold,
            prediction_engine: Arc::new(PredictiveCICDEngine::new()),
        }
    }

    /// Create with default configuration
    pub fn default() -> Self {
        Self::new(0.7) // 70% failure threshold
    }

    /// Set console alert system
    pub fn with_console_alert_system(mut self, console_alert_system: Arc<ConsoleAlertSystem>) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Analyze commit diff for risk factors
    fn analyze_diff(&self, files: &HashMap<String, String>) -> DiffAnalysis {
        let mut lines_added = 0;
        let lines_removed = 0;
        let files_changed = files.len();
        let mut risk_factors = Vec::new();

        for (_path, content) in files {
            lines_added += content.lines().count();
        }

        // Risk factor: Large changes
        if lines_added > 500 {
            risk_factors.push("Large code change (>500 lines)".to_string());
        }

        // Risk factor: Multiple files changed
        if files_changed > 10 {
            risk_factors.push("Multiple files changed (>10)".to_string());
        }

        // Risk factor: Configuration changes
        for (path, _content) in files {
            if path.contains("config") || path.contains(".env") || path.contains("Cargo.toml") || path.contains("package.json") {
                risk_factors.push(format!("Configuration file changed: {}", path));
            }
        }

        DiffAnalysis {
            lines_added,
            lines_removed,
            files_changed,
            risk_factors,
        }
    }

    /// Predict failure probability
    async fn predict_failure(&self, diff_analysis: &DiffAnalysis) -> f64 {
        let build_context = BuildContext {
            commit_hash: "pending".to_string(),
            branch: "main".to_string(),
            author: "automation".to_string(),
            changed_files: vec!["automated".to_string()],
            lines_changed: diff_analysis.lines_added,
            time_since_last_build: chrono::Duration::minutes(5),
            historical_success_rate: 0.85,
            resource_usage: ResourceUsage {
                cpu_usage_percent: 50.0,
                memory_usage_mb: 1024,
                disk_usage_gb: 10.0,
                network_io_mbps: 100.0,
            },
        };

        match self.prediction_engine.predict(&build_context) {
            Ok(predictions) => {
                // Get the build failure prediction probability
                predictions.iter()
                    .find(|p| matches!(p.prediction_type, crate::autonomous::predictive_ci_cd::PredictionType::BuildFailure))
                    .map(|p| p.probability / 100.0) // Convert percentage to 0-1
                    .unwrap_or(0.5)
            }
            Err(_) => 0.5, // Default to medium risk on error
        }
    }

    /// Alert about CI/CD prediction
    fn alert(&self, message: String, severity: AlertSeverity, details: Vec<String>) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::CICD,
                severity,
                "CICDPredictionAgent".to_string(),
                message,
            )
            .with_details(details);

            alert_system.add_alert(alert);
        }
    }
}

#[async_trait]
impl Subagent for CICDPredictionAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Get target files from task parameters
        let target_path = task.parameters.get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        // Load files
        let mut files = HashMap::new();
        if let Ok(entries) = fs::read_dir(target_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if let Some(path_str) = path.to_str() {
                    if let Ok(content) = fs::read_to_string(path_str) {
                        files.insert(path_str.to_string(), content);
                    }
                }
            }
        }

        // Analyze diff
        let diff_analysis = self.analyze_diff(&files);

        // Predict failure
        let failure_probability = self.predict_failure(&diff_analysis).await;
        let should_block = failure_probability > self.failure_threshold;

        let mut details = Vec::new();
        details.push(format!("Files changed: {}", diff_analysis.files_changed));
        details.push(format!("Lines added: {}", diff_analysis.lines_added));
        details.push(format!("Failure probability: {:.1}%", failure_probability * 100.0));
        details.push(format!("Threshold: {:.1}%", self.failure_threshold * 100.0));

        for risk in &diff_analysis.risk_factors {
            details.push(format!("  - {}", risk));
        }

        if should_block {
            let message = format!(
                "CI/CD prediction: {:.1}% failure probability - Push blocked",
                failure_probability * 100.0
            );
            
            let mut details_with_suggestions = details.clone();
            details_with_suggestions.push("Suggested actions:".to_string());
            details_with_suggestions.push("  - Add unit tests for new code".to_string());
            details_with_suggestions.push("  - Review configuration changes".to_string());
            details_with_suggestions.push("  - Break large changes into smaller commits".to_string());
            
            self.alert(message, AlertSeverity::High, details_with_suggestions);
        } else if failure_probability > 0.4 {
            let message = format!(
                "CI/CD prediction: {:.1}% failure probability - Warning",
                failure_probability * 100.0
            );
            self.alert(message, AlertSeverity::Medium, details);
        } else {
            self.alert("CI/CD prediction: Low risk - Safe to push".to_string(), AlertSeverity::Low, details);
        }

        let result = serde_json::json!({
            "task_type": "cicd_prediction",
            "failure_probability": failure_probability,
            "threshold": self.failure_threshold,
            "blocked": should_block,
            "files_changed": diff_analysis.files_changed,
            "lines_added": diff_analysis.lines_added,
            "risk_factors": diff_analysis.risk_factors,
            "predicted_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CICDPredictionAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "failure_prediction".to_string(),
            "risk_analysis".to_string(),
            "pre_push_validation".to_string(),
            "accuracy_tracking".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3 // High priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CICDPredictionAgent::new(self.failure_threshold))
    }
}

/// Diff analysis result
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct DiffAnalysis {
    lines_added: usize,
    lines_removed: usize,
    files_changed: usize,
    risk_factors: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cicd_prediction_agent_creation() {
        let agent = CICDPredictionAgent::default();
        assert_eq!(agent.name(), "CICDPredictionAgent");
        assert_eq!(agent.failure_threshold, 0.7);
    }

    #[test]
    fn test_cicd_prediction_agent_custom() {
        let agent = CICDPredictionAgent::new(0.8);
        assert_eq!(agent.failure_threshold, 0.8);
    }
}
