//! Security Agent - Automated security scanning and vulnerability detection
//!
//! This subagent handles:
//! - Executing SecurityScanner on changed files
//! - Detecting secrets (API keys, tokens, passwords)
//! - Scanning dependencies for vulnerabilities
//! - Verifying license compliance
//! - Blocking commits/deployments if critical issues found

use super::source_snapshot::load_target_files;
use super::{Subagent, SubagentResult, Task};
use crate::modules::console_alert_system::{AlertSeverity, AlertType, ConsoleAlertSystem};
use crate::modules::security_scanner::{security_scan, SecurityConfig, SecurityResult};
use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;

/// Security subagent
pub struct SecurityAgent {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    block_on_critical: bool,
    block_on_high: bool,
}

impl SecurityAgent {
    /// Create a new security agent
    pub fn new(block_on_critical: bool, block_on_high: bool) -> Self {
        Self {
            console_alert_system: None,
            block_on_critical,
            block_on_high,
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

    /// Scan for security issues
    async fn scan_security(&self, files: &HashMap<String, String>) -> SecurityResult {
        let config = SecurityConfig::default();
        security_scan(files, &config).await
    }

    /// Alert about security issues
    fn alert(&self, message: String, severity: AlertSeverity, details: Vec<String>) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::Security,
                severity,
                "SecurityAgent".to_string(),
                message,
            )
            .with_details(details);

            alert_system.add_alert(alert);
        }
    }
}

#[async_trait]
impl Subagent for SecurityAgent {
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

        // Scan for security issues
        let security_result = self.scan_security(&files).await;

        let critical_count = security_result
            .vulnerabilities
            .iter()
            .filter(|v| v.severity == "critical")
            .count()
            + security_result
                .secrets_found
                .iter()
                .filter(|s| s.severity == "critical")
                .count();

        let high_count = security_result
            .vulnerabilities
            .iter()
            .filter(|v| v.severity == "high")
            .count()
            + security_result
                .secrets_found
                .iter()
                .filter(|s| s.severity == "high")
                .count();

        let mut details = Vec::new();
        details.push(format!("Total issues: {}", security_result.total_issues));
        details.push(format!("Critical: {}", critical_count));
        details.push(format!("High: {}", high_count));
        details.push(format!(
            "Medium: {}",
            security_result
                .vulnerabilities
                .iter()
                .filter(|v| v.severity == "medium")
                .count()
        ));
        details.push(format!(
            "Low: {}",
            security_result
                .vulnerabilities
                .iter()
                .filter(|v| v.severity == "low")
                .count()
        ));

        let mut should_block = false;
        let mut severity = AlertSeverity::Low;

        if critical_count > 0 {
            severity = AlertSeverity::Critical;
            should_block = self.block_on_critical;

            // Add critical issues to details
            for secret in &security_result.secrets_found {
                if secret.severity == "critical" {
                    details.push(format!(
                        "  🔴 {}: {} (line {})",
                        secret.category,
                        secret.message,
                        secret.line.unwrap_or(0)
                    ));
                }
            }
        } else if high_count > 0 {
            severity = AlertSeverity::High;
            should_block = self.block_on_high;

            // Add high issues to details
            for vuln in &security_result.vulnerabilities {
                if vuln.severity == "high" {
                    details.push(format!(
                        "  🟠 {}: {} (line {})",
                        vuln.category,
                        vuln.message,
                        vuln.line.unwrap_or(0)
                    ));
                }
            }
        } else if security_result.total_issues > 0 {
            severity = AlertSeverity::Medium;
        }

        let message = format!(
            "Security scan: {} vulnerabilities found",
            security_result.total_issues
        );

        if should_block {
            let message_with_block = format!("{} - Commit/Deploy blocked", message);
            self.alert(message_with_block, severity, details);
        } else if security_result.total_issues > 0 {
            self.alert(message, severity, details);
        } else {
            self.alert(
                "Security scan: No vulnerabilities found".to_string(),
                AlertSeverity::Low,
                details,
            );
        }

        let result = serde_json::json!({
            "task_type": "security_scan",
            "passed": security_result.passed,
            "total_issues": security_result.total_issues,
            "critical_count": critical_count,
            "high_count": high_count,
            "block_on_critical": self.block_on_critical,
            "block_on_high": self.block_on_high,
            "blocked": should_block,
            "scan_duration_ms": security_result.scan_duration_ms,
            "scanned_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "SecurityAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "security_scanning".to_string(),
            "secret_detection".to_string(),
            "dependency_audit".to_string(),
            "license_check".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4 // Highest priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(SecurityAgent::new(
            self.block_on_critical,
            self.block_on_high,
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_agent_creation() {
        let agent = SecurityAgent::default();
        assert_eq!(agent.name(), "SecurityAgent");
        assert!(agent.block_on_critical);
        assert!(agent.block_on_high);
    }

    #[test]
    fn test_security_agent_custom() {
        let agent = SecurityAgent::new(true, false);
        assert!(agent.block_on_critical);
        assert!(!agent.block_on_high);
    }
}

impl Default for SecurityAgent {
    fn default() -> Self {
        Self::new(true, true)
    }
}
