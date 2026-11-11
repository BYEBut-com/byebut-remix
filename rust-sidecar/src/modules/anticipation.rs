//! Anticipation Engine - Predictive Risk Detection
//!
//! Detects patterns and predicts problems BEFORE they happen.
//! Integrates with prediction_engine.rs for historical learning.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 1

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Risk severity levels
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum RiskSeverity {
    Critical,
    High,
    Medium,
    Low,
}

/// Categories of risks that can be anticipated
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RiskCategory {
    MissingImport,
    TypeMismatch,
    EndpointNotMounted,
    SchemaValidation,
    EnvironmentVariable,
    PermissionDenied,
    NetworkTimeout,
    CircularDependency,
    DatabaseMigration,
    AuthenticationFailure,
}

impl std::fmt::Display for RiskCategory {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RiskCategory::MissingImport => write!(f, "Missing Import"),
            RiskCategory::TypeMismatch => write!(f, "Type Mismatch"),
            RiskCategory::EndpointNotMounted => write!(f, "Endpoint Not Mounted"),
            RiskCategory::SchemaValidation => write!(f, "Schema Validation"),
            RiskCategory::EnvironmentVariable => write!(f, "Environment Variable"),
            RiskCategory::PermissionDenied => write!(f, "Permission Denied"),
            RiskCategory::NetworkTimeout => write!(f, "Network Timeout"),
            RiskCategory::CircularDependency => write!(f, "Circular Dependency"),
            RiskCategory::DatabaseMigration => write!(f, "Database Migration"),
            RiskCategory::AuthenticationFailure => write!(f, "Authentication Failure"),
        }
    }
}

/// A single risk signal detected by anticipation engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskSignal {
    pub severity: RiskSeverity,
    pub category: RiskCategory,
    pub description: String,
    pub mitigation: String,
    pub confidence: f64, // 0.0 to 1.0
}

/// Task context for anticipation analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskContext {
    pub task_id: String,
    pub task_type: String, // "create_app", "apply_migration", "mount_route", etc
    pub target_files: Vec<String>,
    pub dependencies: Vec<String>,
    pub metadata: HashMap<String, serde_json::Value>,
}

/// Result of anticipation analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnticipationResult {
    pub task_id: String,
    pub risk_signals: Vec<RiskSignal>,
    pub overall_risk: RiskSeverity,
    pub proceed_recommended: bool,
    pub timestamp: String,
}

/// Anticipation Engine
pub struct AnticipationEngine {
    risk_patterns: HashMap<String, Vec<RiskCategory>>,
}

impl AnticipationEngine {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();

        // Pattern: Creating app without schema
        patterns.insert(
            "create_app_no_schema".to_string(),
            vec![
                RiskCategory::SchemaValidation,
                RiskCategory::TypeMismatch,
                RiskCategory::DatabaseMigration,
            ],
        );

        // Pattern: Mounting route without middleware
        patterns.insert(
            "mount_route_no_auth".to_string(),
            vec![
                RiskCategory::AuthenticationFailure,
                RiskCategory::EndpointNotMounted,
            ],
        );

        // Pattern: Using env var without existence check
        patterns.insert(
            "env_var_unchecked".to_string(),
            vec![RiskCategory::EnvironmentVariable],
        );

        // Pattern: Import from non-existent module
        patterns.insert(
            "circular_imports".to_string(),
            vec![
                RiskCategory::CircularDependency,
                RiskCategory::MissingImport,
            ],
        );

        AnticipationEngine {
            risk_patterns: patterns,
        }
    }

    /// Analyze task and predict risks
    pub async fn anticipate_risks(&self, context: &TaskContext) -> AnticipationResult {
        let mut risk_signals = Vec::new();

        // Analyze task type for known patterns
        let pattern_key = format!("{}_{}", context.task_type, self.detect_pattern(context));
        if let Some(predicted_risks) = self.risk_patterns.get(&pattern_key) {
            for risk_cat in predicted_risks {
                let signal = match risk_cat {
                    RiskCategory::MissingImport => RiskSignal {
                        severity: RiskSeverity::High,
                        category: RiskCategory::MissingImport,
                        description: "Import statement may not resolve".to_string(),
                        mitigation: "Verify all imports exist in target modules".to_string(),
                        confidence: 0.85,
                    },
                    RiskCategory::TypeMismatch => RiskSignal {
                        severity: RiskSeverity::High,
                        category: RiskCategory::TypeMismatch,
                        description: "Type signatures may not align".to_string(),
                        mitigation: "Run npm run type-check before execution".to_string(),
                        confidence: 0.90,
                    },
                    RiskCategory::DatabaseMigration => RiskSignal {
                        severity: RiskSeverity::Critical,
                        category: RiskCategory::DatabaseMigration,
                        description: "Database schema changes required".to_string(),
                        mitigation: "Create and dry-run migration before execution".to_string(),
                        confidence: 0.95,
                    },
                    RiskCategory::EnvironmentVariable => RiskSignal {
                        severity: RiskSeverity::Medium,
                        category: RiskCategory::EnvironmentVariable,
                        description: "Required environment variable may not be set".to_string(),
                        mitigation: "Check .env.example and verify all vars are set".to_string(),
                        confidence: 0.80,
                    },
                    _ => RiskSignal {
                        severity: RiskSeverity::Low,
                        category: risk_cat.clone(),
                        description: format!("Potential {} detected", risk_cat),
                        mitigation: "Monitor execution carefully".to_string(),
                        confidence: 0.60,
                    },
                };
                risk_signals.push(signal);
            }
        }

        // Determine overall risk
        let overall_risk = if risk_signals
            .iter()
            .any(|r| r.severity == RiskSeverity::Critical)
        {
            RiskSeverity::Critical
        } else if risk_signals
            .iter()
            .any(|r| r.severity == RiskSeverity::High)
        {
            RiskSeverity::High
        } else if risk_signals
            .iter()
            .any(|r| r.severity == RiskSeverity::Medium)
        {
            RiskSeverity::Medium
        } else {
            RiskSeverity::Low
        };

        let proceed_recommended = overall_risk != RiskSeverity::Critical;

        AnticipationResult {
            task_id: context.task_id.clone(),
            risk_signals,
            overall_risk,
            proceed_recommended,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Detect which pattern applies to this task
    fn detect_pattern(&self, context: &TaskContext) -> String {
        // Simple pattern detection based on task metadata
        if context.metadata.contains_key("requires_schema") {
            "no_schema".to_string()
        } else if context.metadata.contains_key("requires_auth") {
            "no_auth".to_string()
        } else {
            "generic".to_string()
        }
    }
}

impl Default for AnticipationEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_anticipate_risks_critical() {
        let engine = AnticipationEngine::new();
        let mut context = TaskContext {
            task_id: "test-1".to_string(),
            task_type: "create_app".to_string(),
            target_files: vec!["app.rs".to_string()],
            dependencies: vec![],
            metadata: HashMap::new(),
        };
        context
            .metadata
            .insert("requires_schema".into(), serde_json::json!(true));

        let result = engine.anticipate_risks(&context).await;
        assert!(!result.risk_signals.is_empty());
        assert!(result.overall_risk != RiskSeverity::Low);
    }

    #[tokio::test]
    async fn test_anticipate_risks_low() {
        let engine = AnticipationEngine::new();
        let context = TaskContext {
            task_id: "test-2".to_string(),
            task_type: "simple_task".to_string(),
            target_files: vec![],
            dependencies: vec![],
            metadata: HashMap::new(),
        };

        let result = engine.anticipate_risks(&context).await;
        assert!(result.proceed_recommended);
    }
}
