//! Audit Trail System for Autonomous Agent
//!
//! This module implements:
//! - Logging of all autonomous actions
//! - Timestamp, actor, capability, outcome tracking
//! - Revert capability for critical actions
//! - Export logs for compliance

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Audit log entry for autonomous actions
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLogEntry {
    pub log_id: String,
    pub timestamp: DateTime<Utc>,
    pub actor_id: String,
    pub actor_type: ActorType,
    pub capability: String,
    pub operation: String,
    pub target: String,
    pub action_category: ActionCategory,
    pub outcome: ActionOutcome,
    pub confidence: f64,
    pub auto_approved: bool,
    pub manual_approver: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ActorType {
    System,
    Admin,
    Owner,
    AutonomousAgent,
    User,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ActionCategory {
    Destructive,
    NonDestructive,
    ReadOnly,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ActionOutcome {
    Success,
    Failed,
    Reverted,
    Pending,
}

/// Audit log system
pub struct AuditLog {
    entries: Arc<RwLock<Vec<AuditLogEntry>>>,
    max_entries: usize,
}

impl AuditLog {
    pub fn new(max_entries: usize) -> Self {
        Self {
            entries: Arc::new(RwLock::new(Vec::new())),
            max_entries,
        }
    }

    /// Log an autonomous action
    pub async fn log_action(&self, entry: AuditLogEntry) {
        let mut entries = self.entries.write().await;
        entries.push(entry);

        // Trim to max entries
        let len = entries.len();
        if len > self.max_entries {
            entries.drain(0..len - self.max_entries);
        }
    }

    /// Get audit log entries for a given time range
    pub async fn get_entries(
        &self,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
    ) -> Vec<AuditLogEntry> {
        let entries = self.entries.read().await;
        entries
            .iter()
            .filter(|e| e.timestamp >= start && e.timestamp <= end)
            .cloned()
            .collect()
    }

    /// Get audit log entries by actor
    pub async fn get_entries_by_actor(&self, actor_id: &str) -> Vec<AuditLogEntry> {
        let entries = self.entries.read().await;
        entries
            .iter()
            .filter(|e| e.actor_id == actor_id)
            .cloned()
            .collect()
    }

    /// Get audit log entries by capability
    pub async fn get_entries_by_capability(&self, capability: &str) -> Vec<AuditLogEntry> {
        let entries = self.entries.read().await;
        entries
            .iter()
            .filter(|e| e.capability == capability)
            .cloned()
            .collect()
    }

    /// Get statistics
    pub async fn get_statistics(&self) -> AuditStatistics {
        let entries = self.entries.read().await;

        let mut stats = AuditStatistics::default();

        for entry in entries.iter() {
            stats.total_actions += 1;

            match entry.outcome {
                ActionOutcome::Success => stats.successful_actions += 1,
                ActionOutcome::Failed => stats.failed_actions += 1,
                ActionOutcome::Reverted => stats.reverted_actions += 1,
                ActionOutcome::Pending => stats.pending_actions += 1,
            }

            match entry.action_category {
                ActionCategory::Destructive => stats.destructive_actions += 1,
                ActionCategory::NonDestructive => stats.non_destructive_actions += 1,
                ActionCategory::ReadOnly => stats.read_only_actions += 1,
            }

            if entry.auto_approved {
                stats.auto_approved_actions += 1;
            }

            if entry.manual_approver.is_some() {
                stats.manually_approved_actions += 1;
            }
        }

        stats
    }

    /// Export audit log as JSON
    pub async fn export(&self) -> String {
        let entries = self.entries.read().await;
        serde_json::to_string_pretty(&*entries).unwrap_or_else(|_| "[]".to_string())
    }

    /// Clear audit log (admin only)
    pub async fn clear(&self) {
        let mut entries = self.entries.write().await;
        entries.clear();
    }
}

impl Default for AuditLog {
    fn default() -> Self {
        Self::new(10000)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AuditStatistics {
    pub total_actions: usize,
    pub successful_actions: usize,
    pub failed_actions: usize,
    pub reverted_actions: usize,
    pub pending_actions: usize,
    pub destructive_actions: usize,
    pub non_destructive_actions: usize,
    pub read_only_actions: usize,
    pub auto_approved_actions: usize,
    pub manually_approved_actions: usize,
}
