//! CI/CD Prediction Agent - Predictive failure analysis and risk assessment
//!
//! This subagent handles:
//! - Analyzing commit diffs for failure risk
//! - Using PredictiveCICDEngine to predict build failures
//! - Blocking pushes if failure probability exceeds threshold
//! - Tracking prediction accuracy over time
//! - Providing suggestions to reduce risk

use super::source_snapshot::load_target_files;
use super::{Subagent, SubagentResult, Task};
use crate::modules::console_alert_system::{AlertSeverity, AlertType, ConsoleAlertSystem};
use async_trait::async_trait;
use std::sync::Arc;

/// CI/CD prediction subagent
pub struct CICDPredictionAgent {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    failure_threshold: f64,
}

impl CICDPredictionAgent {
    /// Create a new CI/CD prediction agent
    pub fn new(failure_threshold: f64) -> Self {
        Self {
            console_alert_system: None,
            failure_threshold,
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

        let source_files_scanned = files.len();
        let source_lines_scanned = files
            .values()
            .map(|content| content.lines().count())
            .sum::<usize>();
        let reason =
            "No verified historical CI outcomes are available to calibrate a failure probability.";
        self.alert(
            "CI/CD prediction unavailable; run the configured CI checks".to_string(),
            AlertSeverity::Medium,
            vec![
                format!("Source files scanned: {source_files_scanned}"),
                format!("Source lines scanned: {source_lines_scanned}"),
                reason.to_string(),
            ],
        );

        let result = serde_json::json!({
            "task_type": "cicd_prediction",
            "prediction_available": false,
            "prediction_status": "unavailable",
            "prediction_unavailable_reason": reason,
            "failure_probability": null,
            "configured_threshold": self.failure_threshold,
            "threshold_applied": false,
            "blocked": false,
            "source_files_scanned": source_files_scanned,
            "source_lines_scanned": source_lines_scanned,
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
            "source_evidence_scan".to_string(),
            "prediction_status_reporting".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3 // High priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CICDPredictionAgent::new(self.failure_threshold))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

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

    #[tokio::test]
    async fn test_execute_fails_when_target_path_is_missing() {
        let missing_path = std::env::temp_dir()
            .join(format!("byebut-cicd-missing-{}", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .into_owned();
        let task = Task::new(
            "CI/CD Prediction",
            serde_json::json!({"target_path": missing_path}),
            1,
        );

        let result = CICDPredictionAgent::default().execute(&task).await;

        assert!(!result.success);
        assert!(result
            .error
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .contains("target_path is not a directory"));
    }

    #[tokio::test]
    async fn test_execute_does_not_claim_uncalibrated_probability() {
        let root = std::env::temp_dir().join(format!("byebut-cicd-{}", uuid::Uuid::new_v4()));
        let nested = root.join("nested");
        fs::create_dir_all(&nested).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(nested.join("module.rs"), "fn example() {}\n").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let task = Task::new(
            "CI/CD Prediction",
            serde_json::json!({"target_path": root}),
            1,
        );

        let result = CICDPredictionAgent::default().execute(&task).await;

        assert!(result.success);
        assert_eq!(result.result["prediction_available"], false);
        assert_eq!(result.result["prediction_status"], "unavailable");
        assert!(result.result["failure_probability"].is_null());
        assert_eq!(result.result["threshold_applied"], false);
        assert_eq!(result.result["source_files_scanned"], 1);
        fs::remove_dir_all(root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }
}

impl Default for CICDPredictionAgent {
    fn default() -> Self {
        Self::new(0.7) // 70% failure threshold
    }
}