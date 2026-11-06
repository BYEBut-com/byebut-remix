//! Technical Debt Register - Comprehensive debt tracking and management
//!
//! Tracks:
//! - Debt entries (TODO, FIXME, HACK, XXX markers)
//! - Stray files that don't belong in repo
//! - Critical module alerts
//! - Resolution history

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Priority level of technical debt
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "UPPERCASE")]
pub enum Priority {
    Critica,
    Alta,
    Media,
    Baja,
}

impl std::fmt::Display for Priority {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Priority::Critica => write!(f, "CRITICA"),
            Priority::Alta => write!(f, "ALTA"),
            Priority::Media => write!(f, "MEDIA"),
            Priority::Baja => write!(f, "BAJA"),
        }
    }
}

/// Status of a debt entry
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum DebtStatus {
    Open,
    Resolved,
}

impl std::fmt::Display for DebtStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DebtStatus::Open => write!(f, "OPEN"),
            DebtStatus::Resolved => write!(f, "RESOLVED"),
        }
    }
}

/// A single debt entry (TODO, FIXME, HACK, XXX)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtEntry {
    pub file_path: String,
    pub line_number: usize,
    pub marker_type: String, // TODO, FIXME, HACK, XXX, #[allow(unused)]
    pub comment_text: String,
    pub severity: String,
    pub priority: Priority,
    pub status: DebtStatus,
    pub first_seen: String,
    pub resolved_at: Option<String>,
    pub resolution_commit: Option<String>,
}

/// A stray file that shouldn't be in the repo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrayFileEntry {
    pub file_path: String,
    pub pattern_matched: String,
    pub in_version_control: bool,
    pub deletion_commit: Option<String>,
}

/// Alert for critical modules with excessive TODOs
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CriticalModuleAlert {
    pub module_name: String,
    pub todo_count: usize,
}

/// Technical debt register report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtRegisterReport {
    pub entries: Vec<DebtEntry>,
    pub stray_files: Vec<StrayFileEntry>,
    pub critical_alerts: Vec<CriticalModuleAlert>,
    pub summary: DebtRegisterSummary,
    pub scan_timestamp: String,
}

/// Summary of technical debt
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtRegisterSummary {
    pub total_entries: usize,
    pub by_priority: HashMap<String, usize>,
    pub by_status: HashMap<String, usize>,
    pub stray_files_count: usize,
    pub critical_modules_count: usize,
}

impl DebtRegisterReport {
    /// Create new empty report
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
            stray_files: Vec::new(),
            critical_alerts: Vec::new(),
            summary: DebtRegisterSummary {
                total_entries: 0,
                by_priority: HashMap::new(),
                by_status: HashMap::new(),
                stray_files_count: 0,
                critical_modules_count: 0,
            },
            scan_timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Update summary from entries
    pub fn update_summary(&mut self) {
        let mut by_priority: HashMap<String, usize> = HashMap::new();
        let mut by_status: HashMap<String, usize> = HashMap::new();

        for entry in &self.entries {
            *by_priority.entry(entry.priority.to_string()).or_insert(0) += 1;
            *by_status.entry(entry.status.to_string()).or_insert(0) += 1;
        }

        self.summary = DebtRegisterSummary {
            total_entries: self.entries.len(),
            by_priority,
            by_status,
            stray_files_count: self.stray_files.len(),
            critical_modules_count: self.critical_alerts.len(),
        };
    }
}

impl Default for DebtRegisterReport {
    fn default() -> Self {
        Self::new()
    }
}

/// Configuration for the debt register scanner
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisterConfig {
    pub scan_extensions: Vec<String>,
    pub stray_patterns: Vec<String>,
    pub critical_module_names: Vec<String>,
    pub high_priority_keywords: Vec<String>,
    #[serde(default = "default_critical_todo_threshold")]
    pub critical_todo_threshold: usize,
}

fn default_critical_todo_threshold() -> usize {
    5
}

impl Default for RegisterConfig {
    fn default() -> Self {
        Self {
            scan_extensions: vec![
                ".rs".into(),
                ".ts".into(),
                ".tsx".into(),
                ".py".into(),
            ],
            stray_patterns: vec![
                "*.pdb".into(),
                "*.exe".into(),
                "*.log".into(),
                "test-*.txt".into(),
                "test-*.js".into(),
                "test-*.cjs".into(),
                "test-*.json".into(),
                "test-*.html".into(),
                "nul".into(),
            ],
            critical_module_names: vec![
                "main.rs".into(),
                "central_nervous_system.rs".into(),
                "executor.rs".into(),
            ],
            high_priority_keywords: vec![
                "security".into(),
                "crypto".into(),
                "auth".into(),
            ],
            critical_todo_threshold: 5,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_priority_display() {
        assert_eq!(Priority::Critica.to_string(), "CRITICA");
        assert_eq!(Priority::Alta.to_string(), "ALTA");
        assert_eq!(Priority::Media.to_string(), "MEDIA");
        assert_eq!(Priority::Baja.to_string(), "BAJA");
    }

    #[test]
    fn test_debt_status_display() {
        assert_eq!(DebtStatus::Open.to_string(), "OPEN");
        assert_eq!(DebtStatus::Resolved.to_string(), "RESOLVED");
    }

    #[test]
    fn test_register_config_default() {
        let config = RegisterConfig::default();
        assert_eq!(config.critical_todo_threshold, 5);
        assert!(config.scan_extensions.len() > 0);
        assert!(config.stray_patterns.len() > 0);
    }

    #[test]
    fn test_debt_register_report_creation() {
        let report = DebtRegisterReport::new();
        assert_eq!(report.entries.len(), 0);
        assert_eq!(report.stray_files.len(), 0);
        assert_eq!(report.critical_alerts.len(), 0);
    }
}
