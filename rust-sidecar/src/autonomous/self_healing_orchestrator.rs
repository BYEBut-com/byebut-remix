//! Self-Healing Orchestrator - Autonomous failure detection and repair
//!
//! This module implements the core self-healing loop:
//! - Detect runtime failures
//! - Diagnose root cause
//! - Generate and apply fixes
//! - Retry deployment
//! - Rollback on exhaustion
//! - Record lessons learned

use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use std::sync::Arc;
use crate::modules::console_alert_system::{ConsoleAlertSystem, AlertType, AlertSeverity};

/// Failure types for self-healing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FailureType {
    Build,
    Deploy,
    Runtime,
    HealthCheck,
    Performance,
    Security,
}

/// Healing request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingRequest {
    pub failure_type: FailureType,
    pub failure_logs: Vec<String>,
    pub deployment_id: String,
    pub git_commit: String,
    pub context: serde_json::Value,
}

/// Healing result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingResult {
    pub success: bool,
    pub attempts: u32,
    pub fix_applied: Option<String>,
    pub rollback_performed: bool,
    pub lesson_learned: Option<String>,
    pub healed_at: DateTime<Utc>,
}

/// Self-Healing Orchestrator
pub struct SelfHealingOrchestrator {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    max_retries: u32,
    rollback_on_failure: bool,
    healing_history: Vec<(DateTime<Utc>, HealingRequest, HealingResult)>,
}

impl SelfHealingOrchestrator {
    /// Create a new self-healing orchestrator
    pub fn new(max_retries: u32, rollback_on_failure: bool) -> Self {
        Self {
            console_alert_system: None,
            max_retries,
            rollback_on_failure,
            healing_history: Vec::new(),
        }
    }

    /// Create with default configuration
    pub fn default() -> Self {
        Self::new(3, true)
    }

    /// Set console alert system
    pub fn with_console_alert_system(mut self, console_alert_system: Arc<ConsoleAlertSystem>) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Heal a failure
    pub async fn heal(&mut self, request: HealingRequest) -> HealingResult {
        let start_time = Utc::now();
        let mut attempts = 0;

        self.alert(
            format!("Self-healing initiated for deployment {}", request.deployment_id),
            AlertSeverity::Medium,
            vec![
                format!("Failure type: {:?}", request.failure_type),
                format!("Max retries: {}", self.max_retries),
            ],
        );

        for attempt in 1..=self.max_retries {
            attempts = attempt;
            
            self.alert(
                format!("Healing attempt {}/{}", attempt, self.max_retries),
                AlertSeverity::Low,
                vec![],
            );

            // Diagnose root cause
            let diagnosis = self.diagnose_root_cause(&request).await;
            
            // Generate fix
            let fix = self.generate_fix(&request, &diagnosis).await;
            
            // Apply fix
            let fix_applied = fix.clone();
            let apply_result = self.apply_fix(&request, &fix).await;

            if apply_result {
                let lesson = self.record_lesson(&request, &diagnosis, &fix).await;
                
                let result = HealingResult {
                    success: true,
                    attempts,
                    fix_applied: Some(fix_applied.clone()),
                    rollback_performed: false,
                    lesson_learned: Some(lesson),
                    healed_at: Utc::now(),
                };

                self.healing_history.push((start_time, request.clone(), result.clone()));

                self.alert(
                    format!("Self-healing successful for deployment {}", request.deployment_id),
                    AlertSeverity::Low,
                    vec![
                        format!("Attempts: {}", attempts),
                        format!("Fix: {}", fix_applied),
                    ],
                );

                return result;
            }
        }

        // All retries exhausted - rollback
        let rollback_result = if self.rollback_on_failure {
            self.alert(
                format!("Max retries exhausted, rolling back deployment {}", request.deployment_id),
                AlertSeverity::High,
                vec![],
            );
            self.rollback(&request).await
        } else {
            false
        };

        let result = HealingResult {
            success: false,
            attempts,
            fix_applied: None,
            rollback_performed: rollback_result,
            lesson_learned: Some("Unable to heal - requires manual intervention".to_string()),
            healed_at: Utc::now(),
        };

        self.healing_history.push((start_time, request.clone(), result.clone()));

        self.alert(
            format!("Self-healing failed for deployment {} - manual intervention required", request.deployment_id),
            AlertSeverity::Critical,
            vec![
                format!("Attempts: {}", attempts),
                format!("Rollback performed: {}", rollback_result),
            ],
        );

        result
    }

    /// Diagnose root cause of failure
    async fn diagnose_root_cause(&self, request: &HealingRequest) -> String {
        // Analyze logs for patterns
        let logs = &request.failure_logs;
        
        if logs.iter().any(|log| log.contains("timeout") || log.contains("connection refused")) {
            "Network/Connection issue".to_string()
        } else if logs.iter().any(|log| log.contains("database") || log.contains("SQL")) {
            "Database connectivity or query error".to_string()
        } else if logs.iter().any(|log| log.contains("memory") || log.contains("OOM")) {
            "Memory exhaustion".to_string()
        } else if logs.iter().any(|log| log.contains("permission") || log.contains("unauthorized")) {
            "Permission or authentication error".to_string()
        } else if logs.iter().any(|log| log.contains("panic") || log.contains("crash")) {
            "Application crash or panic".to_string()
        } else {
            "Unknown - requires manual investigation".to_string()
        }
    }

    /// Generate a fix for the diagnosed issue
    async fn generate_fix(&self, _request: &HealingRequest, diagnosis: &str) -> String {
        match diagnosis {
            "Network/Connection issue" => {
                "Increase timeout values and add retry logic".to_string()
            }
            "Database connectivity or query error" => {
                "Check DATABASE_URL and add connection pooling".to_string()
            }
            "Memory exhaustion" => {
                "Optimize memory usage and increase resource limits".to_string()
            }
            "Permission or authentication error" => {
                "Verify credentials and permissions".to_string()
            }
            "Application crash or panic" => {
                "Add error handling and defensive programming".to_string()
            }
            _ => {
                "Manual investigation required".to_string()
            }
        }
    }

    /// Apply the fix
    async fn apply_fix(&self, _request: &HealingRequest, _fix: &str) -> bool {
        // In a real implementation, this would:
        // 1. Apply code changes
        // 2. Commit to git
        // 3. Trigger redeployment
        // 4. Verify health
        
        // Placeholder: simulate 80% success rate
        use rand::Rng;
        let mut rng = rand::rng();
        rng.random_bool(0.8)
    }

    /// Rollback the deployment
    async fn rollback(&self, request: &HealingRequest) -> bool {
        // In a real implementation, this would:
        // 1. Rollback to previous commit
        // 2. Verify rollback success
        
        self.alert(
            format!("Rollback initiated for deployment {}", request.deployment_id),
            AlertSeverity::High,
            vec![format!("Rolling back to commit: {}", request.git_commit)],
        );

        true // Placeholder: always succeed
    }

    /// Record lesson learned
    async fn record_lesson(&self, request: &HealingRequest, diagnosis: &str, fix: &str) -> String {
        format!(
            "Failure type: {:?}, Diagnosis: {}, Fix: {}",
            request.failure_type, diagnosis, fix
        )
    }

    /// Get healing statistics
    pub fn get_statistics(&self) -> HealingStatistics {
        let total = self.healing_history.len();
        let successful = self.healing_history.iter()
            .filter(|(_, _, result)| result.success)
            .count();
        
        let success_rate = if total > 0 {
            successful as f64 / total as f64
        } else {
            0.0
        };

        HealingStatistics {
            total_healings: total,
            successful_healings: successful,
            success_rate,
            average_attempts: if total > 0 {
                self.healing_history.iter()
                    .map(|(_, _, result)| result.attempts)
                    .sum::<u32>() as f64 / total as f64
            } else {
                0.0
            },
        }
    }

    /// Alert about healing events
    fn alert(&self, message: String, severity: AlertSeverity, details: Vec<String>) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::Healing,
                severity,
                "SelfHealingOrchestrator".to_string(),
                message,
            )
            .with_details(details);

            alert_system.add_alert(alert);
        }
    }
}

/// Healing statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingStatistics {
    pub total_healings: usize,
    pub successful_healings: usize,
    pub success_rate: f64,
    pub average_attempts: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_self_healing_orchestrator_creation() {
        let orchestrator = SelfHealingOrchestrator::default();
        assert_eq!(orchestrator.max_retries, 3);
        assert!(orchestrator.rollback_on_failure);
    }

    #[test]
    fn test_self_healing_orchestrator_custom() {
        let orchestrator = SelfHealingOrchestrator::new(5, false);
        assert_eq!(orchestrator.max_retries, 5);
        assert!(!orchestrator.rollback_on_failure);
    }
}
