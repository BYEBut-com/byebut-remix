//! Automation Config - Centralized configuration for all automation systems
//!
//! Provides centralized configuration for:
//! - Documentation automation intervals and settings
//! - CI/CD prediction thresholds and hooks
//! - Code quality scan intervals and thresholds
//! - Security scan intervals and blocking rules
//! - Auto-healing settings and retry limits
//! - Console alert system configuration

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

/// Centralized automation configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutomationConfig {
    // Documentation settings
    pub doc_scan_interval_minutes: u64,
    pub doc_auto_generate: bool,
    pub doc_drift_threshold: f64, // 0.0 to 1.0, threshold for considering docs outdated

    // CI/CD prediction settings
    pub cicd_prediction_enabled: bool,
    pub cicd_pre_push_hook: bool,
    pub cicd_failure_threshold: f64, // 0.0 to 1.0, threshold for blocking push
    pub cicd_warning_threshold: f64, // 0.0 to 1.0, threshold for warning

    // Code quality settings
    pub quality_scan_interval_minutes: u64,
    pub quality_min_score: f64, // 0.0 to 100.0, minimum quality score
    pub quality_block_commit: bool,
    pub quality_dead_code_detection: bool,
    pub quality_duplicate_detection: bool,

    // Security scan settings
    pub security_scan_interval_minutes: u64,
    pub security_block_on_critical: bool,
    pub security_block_on_high: bool,
    pub security_severity_threshold: String, // "low", "medium", "high", "critical"

    // Auto-healing settings (NEW)
    pub auto_healing_enabled: bool,
    pub auto_healing_max_retries: u32,
    pub auto_healing_rollback_on_failure: bool,
    pub auto_healing_timeout_minutes: u64,

    // Console alert system settings
    pub console_alerts_enabled: bool,
    pub console_alert_history_size: usize,
    pub console_alert_color_enabled: bool,

    // General settings
    pub automation_enabled: bool,
    pub parallel_execution: bool,
    pub max_concurrent_tasks: usize,
}

impl Default for AutomationConfig {
    fn default() -> Self {
        Self {
            // Documentation
            doc_scan_interval_minutes: 60,
            doc_auto_generate: true,
            doc_drift_threshold: 0.7,

            // CI/CD
            cicd_prediction_enabled: true,
            cicd_pre_push_hook: true,
            cicd_failure_threshold: 0.7,
            cicd_warning_threshold: 0.4,

            // Quality
            quality_scan_interval_minutes: 15,
            quality_min_score: 80.0,
            quality_block_commit: true,
            quality_dead_code_detection: true,
            quality_duplicate_detection: true,

            // Security
            security_scan_interval_minutes: 10,
            security_block_on_critical: true,
            security_block_on_high: true,
            security_severity_threshold: "medium".to_string(),

            // Auto-healing
            auto_healing_enabled: true,
            auto_healing_max_retries: 3,
            auto_healing_rollback_on_failure: true,
            auto_healing_timeout_minutes: 30,

            // Console alerts
            console_alerts_enabled: true,
            console_alert_history_size: 50,
            console_alert_color_enabled: true,

            // General
            automation_enabled: true,
            parallel_execution: true,
            max_concurrent_tasks: 4,
        }
    }
}

impl AutomationConfig {
    /// Create a new automation config with custom settings
    pub fn new() -> Self {
        Self::default()
    }

    /// Load configuration from a file
    pub fn from_file<P: AsRef<Path>>(path: P) -> Result<Self, Box<dyn std::error::Error>> {
        let content = fs::read_to_string(path)?;
        let config: AutomationConfig = serde_json::from_str(&content)?;
        Ok(config)
    }

    /// Save configuration to a file
    pub fn to_file<P: AsRef<Path>>(&self, path: P) -> Result<(), Box<dyn std::error::Error>> {
        let content = serde_json::to_string_pretty(self)?;
        fs::write(path, content)?;
        Ok(())
    }

    /// Validate the configuration
    pub fn validate(&self) -> Result<(), String> {
        // Validate thresholds are between 0 and 1
        if self.doc_drift_threshold < 0.0 || self.doc_drift_threshold > 1.0 {
            return Err("doc_drift_threshold must be between 0.0 and 1.0".to_string());
        }

        if self.cicd_failure_threshold < 0.0 || self.cicd_failure_threshold > 1.0 {
            return Err("cicd_failure_threshold must be between 0.0 and 1.0".to_string());
        }

        if self.cicd_warning_threshold < 0.0 || self.cicd_warning_threshold > 1.0 {
            return Err("cicd_warning_threshold must be between 0.0 and 1.0".to_string());
        }

        // Validate quality score is between 0 and 100
        if self.quality_min_score < 0.0 || self.quality_min_score > 100.0 {
            return Err("quality_min_score must be between 0.0 and 100.0".to_string());
        }

        // Validate severity threshold
        let valid_severities = vec!["low", "medium", "high", "critical"];
        if !valid_severities.contains(&self.security_severity_threshold.as_str()) {
            return Err(format!(
                "security_severity_threshold must be one of: {:?}",
                valid_severities
            ));
        }

        // Validate intervals are positive
        if self.doc_scan_interval_minutes == 0 {
            return Err("doc_scan_interval_minutes must be positive".to_string());
        }

        if self.quality_scan_interval_minutes == 0 {
            return Err("quality_scan_interval_minutes must be positive".to_string());
        }

        if self.security_scan_interval_minutes == 0 {
            return Err("security_scan_interval_minutes must be positive".to_string());
        }

        // Validate max retries
        if self.auto_healing_max_retries == 0 {
            return Err("auto_healing_max_retries must be positive".to_string());
        }

        // Validate max concurrent tasks
        if self.max_concurrent_tasks == 0 {
            return Err("max_concurrent_tasks must be positive".to_string());
        }

        Ok(())
    }

    /// Get configuration as environment variables map
    pub fn to_env_vars(&self) -> Vec<(String, String)> {
        vec![
            (
                "DOC_SCAN_INTERVAL".to_string(),
                self.doc_scan_interval_minutes.to_string(),
            ),
            (
                "DOC_AUTO_GENERATE".to_string(),
                self.doc_auto_generate.to_string(),
            ),
            (
                "CICD_PREDICTION_ENABLED".to_string(),
                self.cicd_prediction_enabled.to_string(),
            ),
            (
                "CICD_FAILURE_THRESHOLD".to_string(),
                self.cicd_failure_threshold.to_string(),
            ),
            (
                "QUALITY_MIN_SCORE".to_string(),
                self.quality_min_score.to_string(),
            ),
            (
                "QUALITY_BLOCK_COMMIT".to_string(),
                self.quality_block_commit.to_string(),
            ),
            (
                "SECURITY_BLOCK_ON_CRITICAL".to_string(),
                self.security_block_on_critical.to_string(),
            ),
            (
                "AUTO_HEALING_ENABLED".to_string(),
                self.auto_healing_enabled.to_string(),
            ),
            (
                "AUTO_HEALING_MAX_RETRIES".to_string(),
                self.auto_healing_max_retries.to_string(),
            ),
            (
                "AUTOMATION_ENABLED".to_string(),
                self.automation_enabled.to_string(),
            ),
        ]
    }

    /// Create a development configuration (more lenient)
    pub fn development() -> Self {
        Self {
            quality_min_score: 70.0,
            cicd_failure_threshold: 0.8,
            auto_healing_max_retries: 5,
            console_alert_color_enabled: true,
            ..Self::default()
        }
    }

    /// Create a production configuration (stricter)
    pub fn production() -> Self {
        Self {
            quality_min_score: 90.0,
            cicd_failure_threshold: 0.6,
            auto_healing_max_retries: 2,
            console_alert_color_enabled: false,
            ..Self::default()
        }
    }

    /// Create a testing configuration (disabled automation)
    pub fn testing() -> Self {
        Self {
            automation_enabled: false,
            cicd_pre_push_hook: false,
            quality_block_commit: false,
            auto_healing_enabled: false,
            ..Self::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = AutomationConfig::default();
        assert_eq!(config.doc_scan_interval_minutes, 60);
        assert_eq!(config.quality_min_score, 80.0);
        assert_eq!(config.auto_healing_max_retries, 3);
    }

    #[test]
    fn test_config_validation() {
        let config = AutomationConfig::default();
        assert!(config.validate().is_ok());

        let mut invalid_config = AutomationConfig::default();
        invalid_config.quality_min_score = 150.0;
        assert!(invalid_config.validate().is_err());
    }

    #[test]
    fn test_development_config() {
        let config = AutomationConfig::development();
        assert_eq!(config.quality_min_score, 70.0);
        assert_eq!(config.auto_healing_max_retries, 5);
    }

    #[test]
    fn test_production_config() {
        let config = AutomationConfig::production();
        assert_eq!(config.quality_min_score, 90.0);
        assert_eq!(config.auto_healing_max_retries, 2);
        assert_eq!(config.console_alert_color_enabled, false);
    }

    #[test]
    fn test_testing_config() {
        let config = AutomationConfig::testing();
        assert_eq!(config.automation_enabled, false);
        assert_eq!(config.cicd_pre_push_hook, false);
        assert_eq!(config.auto_healing_enabled, false);
    }

    #[test]
    fn test_to_env_vars() {
        let config = AutomationConfig::default();
        let env_vars = config.to_env_vars();
        assert!(!env_vars.is_empty());
        assert!(env_vars.iter().any(|(k, _)| k == "DOC_SCAN_INTERVAL"));
    }

    #[test]
    fn test_serialize_deserialize() {
        let config = AutomationConfig::default();
        let json = serde_json::to_string(&config)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let deserialized: AutomationConfig = serde_json::from_str(&json)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(
            config.doc_scan_interval_minutes,
            deserialized.doc_scan_interval_minutes
        );
    }
}
