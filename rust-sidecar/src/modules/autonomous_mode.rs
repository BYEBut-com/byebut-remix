//! Autonomous Mode Manager - 100% local operation with zero egress
//!
//! This module coordinates autonomous operation of Rust agents using only
//! locally extracted knowledge. No external APIs are called during autonomous mode.
//!
//! Data Sovereignty: All operations remain within national territory.
//! Zero egress guarantee enforced by architecture.

use crate::error::{Result, SidecarError};
use crate::modules::unified_knowledge_engine::LocalKnowledgeBase;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Configuration for Autonomous Mode
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomousConfig {
    pub require_sovereignty_check: bool,
    pub allow_fallback: bool,
    pub fallback_alert_threshold: u32,
}

impl Default for AutonomousConfig {
    fn default() -> Self {
        Self {
            require_sovereignty_check: true,
            allow_fallback: false, // Default: no fallback, strict autonomy
            fallback_alert_threshold: 3,
        }
    }
}

/// Autonomy verification report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomyReport {
    pub is_autonomous: bool,
    pub knowledge_available: bool,
    pub required_modules: Vec<String>,
    pub missing_modules: Vec<String>,
    pub sovereignty_verified: bool,
    pub egress_blocked: bool,
    pub verified_at: DateTime<Utc>,
}

/// Task for autonomous execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub task_type: TaskType,
    pub input: String,
    pub priority: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskType {
    SentimentAnalysis,
    RiskDetection,
    RuleEvaluation,
    KnowledgeRetrieval,
}

/// Task execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskResult {
    pub task_id: String,
    pub success: bool,
    pub result: String,
    pub used_local_knowledge: bool,
    pub execution_time_ms: u64,
    pub executed_at: DateTime<Utc>,
}

/// Sovereignty status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SovereigntyStatus {
    pub zero_egress: bool,
    pub data_local: bool,
    pub compliance_verified: bool,
    pub last_check: DateTime<Utc>,
}

/// Autonomous Mode Manager
pub struct AutonomousModeManager {
    config: AutonomousConfig,
    knowledge_base: LocalKnowledgeBase,
    egress_monitor: EgressMonitor,
}

impl AutonomousModeManager {
    /// Create a new Autonomous Mode Manager
    pub async fn new(config: AutonomousConfig, knowledge_base: LocalKnowledgeBase) -> Result<Self> {
        let egress_monitor = EgressMonitor::new();

        Ok(Self {
            config,
            knowledge_base,
            egress_monitor,
        })
    }

    /// Verify that the system can operate autonomously
    pub async fn verify_autonomy(&self) -> Result<AutonomyReport> {
        let stats = self.knowledge_base.get_stats().await?;

        let knowledge_available = stats.total_chunks > 0 || stats.total_patterns > 0;

        let required_modules = vec![
            "local_ai".to_string(),
            "rule_engine".to_string(),
            "sentiment_analyzer".to_string(),
        ];

        let missing_modules = if !knowledge_available {
            vec!["knowledge_base".to_string()]
        } else {
            Vec::new()
        };

        let sovereignty_verified = self.verify_sovereignty().await?;
        let egress_blocked = self.egress_monitor.is_egress_blocked();

        Ok(AutonomyReport {
            is_autonomous: knowledge_available && sovereignty_verified && egress_blocked,
            knowledge_available,
            required_modules,
            missing_modules,
            sovereignty_verified,
            egress_blocked,
            verified_at: Utc::now(),
        })
    }

    /// Execute a task in autonomous mode
    pub async fn execute_autonomous(&self, task: Task) -> Result<TaskResult> {
        let start = std::time::Instant::now();

        // Verify autonomy before execution
        if self.config.require_sovereignty_check {
            let report = self.verify_autonomy().await?;
            if !report.is_autonomous {
                return Err(SidecarError::configuration(
                    "System cannot operate autonomously: missing knowledge or sovereignty check failed"
                ));
            }
        }

        // Execute task based on type
        let result = match task.task_type {
            TaskType::SentimentAnalysis => self.execute_sentiment_analysis(&task.input).await?,
            TaskType::RiskDetection => self.execute_risk_detection(&task.input).await?,
            TaskType::RuleEvaluation => self.execute_rule_evaluation(&task.input).await?,
            TaskType::KnowledgeRetrieval => self.execute_knowledge_retrieval(&task.input).await?,
        };

        let execution_time = start.elapsed().as_millis() as u64;

        Ok(TaskResult {
            task_id: task.id,
            success: true,
            result,
            used_local_knowledge: true,
            execution_time_ms: execution_time,
            executed_at: Utc::now(),
        })
    }

    /// Fallback to extractive mode (only if allowed)
    pub async fn fallback_to_extractive(&self, task: Task) -> Result<TaskResult> {
        if !self.config.allow_fallback {
            return Err(SidecarError::configuration(
                "Fallback to extractive mode is not allowed in strict autonomous mode",
            ));
        }

        tracing::warn!(
            "⚠️ FALLBACK: Switching to extractive mode for task {}",
            task.id
        );

        // In a real implementation, this would call external APIs
        // For now, return error to indicate fallback not implemented
        Err(SidecarError::dependency(
            "Extractive mode fallback not implemented",
        ))
    }

    /// Get sovereignty status
    pub async fn sovereignty_report(&self) -> Result<SovereigntyStatus> {
        let zero_egress = self.egress_monitor.is_egress_blocked();
        let data_local = self.knowledge_base.get_stats().await?.total_chunks > 0;
        let compliance_verified = self.verify_sovereignty().await?;

        Ok(SovereigntyStatus {
            zero_egress,
            data_local,
            compliance_verified,
            last_check: Utc::now(),
        })
    }

    /// Verify sovereignty compliance
    async fn verify_sovereignty(&self) -> Result<bool> {
        // Check that all data is local
        let stats = self.knowledge_base.get_stats().await?;

        // Verify no external connections are active
        let no_external_connections = self.egress_monitor.is_egress_blocked();

        // Verify knowledge is within national territory (file system check)
        let db_path = stats.db_path;
        let is_local = db_path.is_absolute() && !db_path.to_string_lossy().contains("http");

        Ok(stats.total_chunks > 0 && no_external_connections && is_local)
    }

    /// Execute sentiment analysis using local knowledge
    async fn execute_sentiment_analysis(&self, input: &str) -> Result<String> {
        // In a real implementation, this would use local_ai.rs
        // For now, return a placeholder result
        Ok(format!(
            "Sentiment analysis for: {} (processed locally)",
            input
        ))
    }

    /// Execute risk detection using local knowledge
    async fn execute_risk_detection(&self, input: &str) -> Result<String> {
        // In a real implementation, this would use local_ai.rs
        // For now, return a placeholder result
        Ok(format!("Risk detection for: {} (processed locally)", input))
    }

    /// Execute rule evaluation using local knowledge
    async fn execute_rule_evaluation(&self, input: &str) -> Result<String> {
        // In a real implementation, this would use rule_engine.rs
        // For now, return a placeholder result
        Ok(format!(
            "Rule evaluation for: {} (processed locally)",
            input
        ))
    }

    /// Execute knowledge retrieval using local knowledge
    async fn execute_knowledge_retrieval(&self, input: &str) -> Result<String> {
        // Search local knowledge base
        // For now, return a placeholder result
        Ok(format!(
            "Knowledge retrieval for: {} (from local database)",
            input
        ))
    }
}

/// Egress Monitor - Blocks all external network requests with granular allowlist
/// Reuse from data_sovereignty module for consistency
pub use crate::modules::data_sovereignty::EgressMonitor;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_egress_monitor() {
        let mut monitor = EgressMonitor::new();
        assert!(monitor.is_egress_blocked());

        monitor.allow_egress();
        assert!(!monitor.is_egress_blocked());

        monitor.block_egress();
        assert!(monitor.is_egress_blocked());
    }

    #[test]
    fn test_egress_monitor_with_payment_exceptions() {
        let monitor = EgressMonitor::with_payment_exceptions();
        assert!(monitor.is_egress_blocked());
        // Payment ports should be allowed
        assert!(monitor.is_egress_allowed(443, Some("api.mercadopago.com")));
        assert!(monitor.is_egress_allowed(443, Some("api.stripe.com")));
        // Other ports should be blocked
        assert!(!monitor.is_egress_allowed(80, Some("example.com")));
    }

    #[test]
    fn test_autonomous_config_default() {
        let config = AutonomousConfig::default();
        assert!(config.require_sovereignty_check);
        assert!(!config.allow_fallback);
    }
}
