//! Console Alert System - Colored alerts with severity levels
//!
//! Provides structured console alerts with:
//! - Color coding by severity (🔴 critical, 🟡 warning, 🟢 info)
//! - Emoji indicators for quick scan
//! - History of last 50 alerts in memory
//! - Filters by type/severity
//! - Integration with tracing for structured logs

use crate::tick_scheduler::{TickGroup, TickResult, TickTask};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::{Arc, RwLock};
use tracing::{error, info, warn};

/// Type of automation that generated the alert
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum AlertType {
    Documentation,
    CICD,
    Quality,
    Security,
    Healing,
    Learning,
    General,
}

impl AlertType {
    pub fn emoji(&self) -> &str {
        match self {
            AlertType::Documentation => "📚",
            AlertType::CICD => "🚀",
            AlertType::Quality => "✅",
            AlertType::Security => "🔒",
            AlertType::Healing => "🔧",
            AlertType::Learning => "🧠",
            AlertType::General => "ℹ️",
        }
    }

    pub fn name(&self) -> &str {
        match self {
            AlertType::Documentation => "DOC",
            AlertType::CICD => "CI/CD",
            AlertType::Quality => "QUALITY",
            AlertType::Security => "SECURITY",
            AlertType::Healing => "HEALING",
            AlertType::Learning => "LEARNING",
            AlertType::General => "GENERAL",
        }
    }
}

/// Severity level of the alert
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum AlertSeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

impl AlertSeverity {
    pub fn emoji(&self) -> &str {
        match self {
            AlertSeverity::Critical => "🔴",
            AlertSeverity::High => "🟠",
            AlertSeverity::Medium => "🟡",
            AlertSeverity::Low => "🟢",
            AlertSeverity::Info => "🔵",
        }
    }

    pub fn color_code(&self) -> &str {
        match self {
            AlertSeverity::Critical => "\x1b[31m", // Red
            AlertSeverity::High => "\x1b[33m",     // Orange/Yellow
            AlertSeverity::Medium => "\x1b[93m",   // Bright Yellow
            AlertSeverity::Low => "\x1b[32m",      // Green
            AlertSeverity::Info => "\x1b[36m",     // Cyan
        }
    }

    pub fn reset_color(&self) -> &str {
        "\x1b[0m"
    }
}

/// Console alert structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsoleAlert {
    pub alert_type: AlertType,
    pub severity: AlertSeverity,
    pub source: String,
    pub message: String,
    pub details: Vec<String>,
    pub suggested_actions: Vec<String>,
    pub timestamp: DateTime<Utc>,
}

impl ConsoleAlert {
    /// Create a new console alert
    pub fn new(
        alert_type: AlertType,
        severity: AlertSeverity,
        source: String,
        message: String,
    ) -> Self {
        Self {
            alert_type,
            severity,
            source,
            message,
            details: Vec::new(),
            suggested_actions: Vec::new(),
            timestamp: Utc::now(),
        }
    }

    /// Add a detail to the alert
    pub fn with_detail(mut self, detail: impl Into<String>) -> Self {
        self.details.push(detail.into());
        self
    }

    /// Add multiple details to the alert
    pub fn with_details(mut self, details: Vec<String>) -> Self {
        self.details.extend(details);
        self
    }

    /// Add a suggested action to the alert
    pub fn with_action(mut self, action: impl Into<String>) -> Self {
        self.suggested_actions.push(action.into());
        self
    }

    /// Add multiple suggested actions to the alert
    pub fn with_actions(mut self, actions: Vec<String>) -> Self {
        self.suggested_actions.extend(actions);
        self
    }

    /// Format the alert for console output with colors
    pub fn format_console(&self) -> String {
        let type_emoji = self.alert_type.emoji();
        let severity_emoji = self.severity.emoji();
        let color = self.severity.color_code();
        let reset = self.severity.reset_color();
        let type_name = self.alert_type.name();

        let mut output = format!(
            "{}[{} {}]{} {}{}: {}\n",
            color, type_emoji, type_name, severity_emoji, reset, self.source, self.message
        );

        // Add details if present
        if !self.details.is_empty() {
            output.push_str(&format!("{}  Details:\n", color));
            for detail in &self.details {
                output.push_str(&format!("    - {}\n", detail));
            }
        }

        // Add suggested actions if present
        if !self.suggested_actions.is_empty() {
            output.push_str(&format!("{}  Suggested Actions:\n", color));
            for action in &self.suggested_actions {
                output.push_str(&format!("    - {}\n", action));
            }
        }

        output.push_str(reset);
        output
    }

    /// Format the alert for structured logging
    pub fn format_structured(&self) -> String {
        format!(
            "[{} {}] {}: {}",
            self.alert_type.name(),
            self.severity.emoji(),
            self.source,
            self.message
        )
    }
}

/// Console Alert System - Manages alert history and output
pub struct ConsoleAlertSystem {
    alerts: Arc<RwLock<VecDeque<ConsoleAlert>>>,
    max_history: usize,
    enabled: bool,
}

impl ConsoleAlertSystem {
    /// Create a new console alert system
    pub fn new(max_history: usize) -> Self {
        Self {
            alerts: Arc::new(RwLock::new(VecDeque::with_capacity(max_history))),
            max_history,
            enabled: true,
        }
    }

    /// Enable or disable the alert system
    pub fn set_enabled(&mut self, enabled: bool) {
        self.enabled = enabled;
    }

    /// Check if the alert system is enabled
    pub fn is_enabled(&self) -> bool {
        self.enabled
    }

    /// Add an alert to the system
    pub fn add_alert(&self, alert: ConsoleAlert) {
        if !self.enabled {
            return;
        }

        // Print to console
        let formatted = alert.format_console();
        match alert.severity {
            AlertSeverity::Critical | AlertSeverity::High => {
                error!("{}", formatted);
            }
            AlertSeverity::Medium => {
                warn!("{}", formatted);
            }
            AlertSeverity::Low | AlertSeverity::Info => {
                info!("{}", formatted);
            }
        }

        // Add to history
        let mut alerts = self.alerts.write().unwrap_or_else(|e| e.into_inner());
        alerts.push_back(alert);

        // Trim history if exceeds max
        if alerts.len() > self.max_history {
            alerts.pop_front();
        }
    }

    /// Add a simple alert with just type, severity, source, and message
    pub fn alert(
        &self,
        alert_type: AlertType,
        severity: AlertSeverity,
        source: impl Into<String>,
        message: impl Into<String>,
    ) {
        let alert = ConsoleAlert::new(alert_type, severity, source.into(), message.into());
        self.add_alert(alert);
    }

    /// Get all alerts from history
    pub fn get_alerts(&self) -> Vec<ConsoleAlert> {
        let alerts = self.alerts.read().unwrap_or_else(|e| e.into_inner());
        alerts.iter().cloned().collect()
    }

    /// Get alerts filtered by type
    pub fn get_alerts_by_type(&self, alert_type: AlertType) -> Vec<ConsoleAlert> {
        let alerts = self.alerts.read().unwrap_or_else(|e| e.into_inner());
        alerts
            .iter()
            .filter(|a| a.alert_type == alert_type)
            .cloned()
            .collect()
    }

    /// Get alerts filtered by severity
    pub fn get_alerts_by_severity(&self, severity: AlertSeverity) -> Vec<ConsoleAlert> {
        let alerts = self.alerts.read().unwrap_or_else(|e| e.into_inner());
        alerts
            .iter()
            .filter(|a| a.severity == severity)
            .cloned()
            .collect()
    }

    /// Get alerts from last N hours
    pub fn get_recent_alerts(&self, hours: i64) -> Vec<ConsoleAlert> {
        let alerts = self.alerts.read().unwrap_or_else(|e| e.into_inner());
        let cutoff = Utc::now() - chrono::Duration::hours(hours);
        alerts
            .iter()
            .filter(|a| a.timestamp > cutoff)
            .cloned()
            .collect()
    }

    /// Clear all alerts from history
    pub fn clear_alerts(&self) {
        let mut alerts = self.alerts.write().unwrap_or_else(|e| e.into_inner());
        alerts.clear();
    }

    /// Get statistics about alerts
    pub fn get_statistics(&self) -> AlertStatistics {
        let alerts = self.alerts.read().unwrap_or_else(|e| e.into_inner());
        let total = alerts.len();
        let mut by_type = std::collections::HashMap::new();
        let mut by_severity = std::collections::HashMap::new();

        for alert in alerts.iter() {
            *by_type.entry(alert.alert_type.clone()).or_insert(0) += 1;
            *by_severity.entry(alert.severity.clone()).or_insert(0) += 1;
        }

        AlertStatistics {
            total,
            by_type,
            by_severity,
        }
    }
}

/// Statistics about alerts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlertStatistics {
    pub total: usize,
    pub by_type: std::collections::HashMap<AlertType, usize>,
    pub by_severity: std::collections::HashMap<AlertSeverity, usize>,
}

impl Default for ConsoleAlertSystem {
    fn default() -> Self {
        Self::new(50)
    }
}

impl TickTask for ConsoleAlertSystem {
    fn tick(&self, _budget_ms: u16) -> TickResult {
        // ConsoleAlertSystem doesn't need periodic ticks
        // It just stores alerts for retrieval
        TickResult::Completed { duration_ms: 0 }
    }

    fn can_defer(&self) -> bool {
        true // Can defer if needed
    }

    fn group(&self) -> TickGroup {
        TickGroup::Automation { budget_ms: 50 }
    }

    fn task_id(&self) -> String {
        "console_alert_system".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_alert_creation() {
        let alert = ConsoleAlert::new(
            AlertType::Quality,
            AlertSeverity::High,
            "CodeQualityAgent".to_string(),
            "Code quality scan failed".to_string(),
        );

        assert_eq!(alert.alert_type, AlertType::Quality);
        assert_eq!(alert.severity, AlertSeverity::High);
        assert_eq!(alert.source, "CodeQualityAgent");
        assert_eq!(alert.message, "Code quality scan failed");
    }

    #[test]
    fn test_alert_with_details() {
        let alert = ConsoleAlert::new(
            AlertType::Security,
            AlertSeverity::Critical,
            "SecurityAgent".to_string(),
            "Secret detected".to_string(),
        )
        .with_detail("config.ts:15 API key hardcoded")
        .with_action("Remove secret and use environment variable");

        assert_eq!(alert.details.len(), 1);
        assert_eq!(alert.suggested_actions.len(), 1);
    }

    #[test]
    fn test_alert_system_add() {
        let system = ConsoleAlertSystem::new(10);
        system.alert(
            AlertType::Documentation,
            AlertSeverity::Info,
            "DocAgent",
            "Docs generated successfully",
        );

        let alerts = system.get_alerts();
        assert_eq!(alerts.len(), 1);
    }

    #[test]
    fn test_alert_system_history_limit() {
        let system = ConsoleAlertSystem::new(3);

        for i in 0..5 {
            system.alert(
                AlertType::General,
                AlertSeverity::Info,
                "Test",
                format!("Alert {}", i),
            );
        }

        let alerts = system.get_alerts();
        assert_eq!(alerts.len(), 3); // Should only keep last 3
    }

    #[test]
    fn test_alert_system_filter_by_type() {
        let system = ConsoleAlertSystem::new(10);

        system.alert(
            AlertType::Quality,
            AlertSeverity::High,
            "Test",
            "Quality alert",
        );
        system.alert(
            AlertType::Security,
            AlertSeverity::Critical,
            "Test",
            "Security alert",
        );
        system.alert(
            AlertType::Quality,
            AlertSeverity::Medium,
            "Test",
            "Another quality alert",
        );

        let quality_alerts = system.get_alerts_by_type(AlertType::Quality);
        assert_eq!(quality_alerts.len(), 2);
    }

    #[test]
    fn test_alert_system_statistics() {
        let system = ConsoleAlertSystem::new(10);

        system.alert(AlertType::Quality, AlertSeverity::High, "Test", "Alert 1");
        system.alert(AlertType::Quality, AlertSeverity::Medium, "Test", "Alert 2");
        system.alert(
            AlertType::Security,
            AlertSeverity::Critical,
            "Test",
            "Alert 3",
        );

        let stats = system.get_statistics();
        assert_eq!(stats.total, 3);
        assert_eq!(*stats.by_type.get(&AlertType::Quality).unwrap(), 2);
        assert_eq!(*stats.by_type.get(&AlertType::Security).unwrap(), 1);
    }

    #[test]
    fn test_alert_emoji() {
        assert_eq!(AlertType::Documentation.emoji(), "📚");
        assert_eq!(AlertType::CICD.emoji(), "🚀");
        assert_eq!(AlertType::Quality.emoji(), "✅");
        assert_eq!(AlertType::Security.emoji(), "🔒");
        assert_eq!(AlertType::Healing.emoji(), "🔧");
    }

    #[test]
    fn test_severity_emoji() {
        assert_eq!(AlertSeverity::Critical.emoji(), "🔴");
        assert_eq!(AlertSeverity::High.emoji(), "🟠");
        assert_eq!(AlertSeverity::Medium.emoji(), "🟡");
        assert_eq!(AlertSeverity::Low.emoji(), "🟢");
        assert_eq!(AlertSeverity::Info.emoji(), "🔵");
    }
}
