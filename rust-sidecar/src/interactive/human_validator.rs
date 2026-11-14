//! Human Validator
//!
//! This module provides human validation interface for decisions made by the brain agent.
//! Enables collaborative decision making between human and AI.

use crate::error::Result;
use crate::integration::knowledge_bridge::AgentType;
use crate::interactive::dialogue_manager::{RiskLevel, SuggestedAction};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Validation request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationRequest {
    pub request_id: String,
    pub action: SuggestedAction,
    pub reasoning: String,
    pub knowledge_context: String,
    pub timestamp: String,
    pub urgency: Urgency,
}

/// Urgency level
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Urgency {
    Low,
    Normal,
    High,
    Critical,
}

/// Validation response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResponse {
    pub response_id: String,
    pub request_id: String,
    pub approved: bool,
    pub human_comment: String,
    pub modifications: Vec<String>,
    pub confidence: f64,
    pub timestamp: String,
}

/// Validation statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationStatistics {
    pub total_requests: usize,
    pub approved: usize,
    pub rejected: usize,
    pub modified: usize,
    pub average_response_time_ms: u64,
    pub approval_rate: f64,
}

/// Human Validator
pub struct HumanValidator {
    pending_requests: Arc<RwLock<HashMap<String, ValidationRequest>>>,
    validation_history: Arc<RwLock<Vec<ValidationResponse>>>,
    auto_approve_threshold: Arc<RwLock<f64>>,
}

impl HumanValidator {
    pub fn new() -> Self {
        Self {
            pending_requests: Arc::new(RwLock::new(HashMap::new())),
            validation_history: Arc::new(RwLock::new(Vec::new())),
            auto_approve_threshold: Arc::new(RwLock::new(0.9)),
        }
    }

    /// Submit validation request to human
    pub async fn request_validation(
        &self,
        action: SuggestedAction,
        reasoning: String,
        knowledge_context: String,
    ) -> Result<String> {
        let request = ValidationRequest {
            request_id: format!("val-req-{}", uuid::Uuid::new_v4()),
            action,
            reasoning,
            knowledge_context,
            timestamp: chrono::Utc::now().to_rfc3339(),
            urgency: Urgency::Normal,
        };

        let request_id = request.request_id.clone();

        let mut pending = self.pending_requests.write().await;
        pending.insert(request_id.clone(), request);

        Ok(request_id)
    }

    /// Human validates a request
    pub async fn validate(
        &self,
        request_id: String,
        approved: bool,
        comment: String,
        modifications: Vec<String>,
    ) -> Result<()> {
        let mut pending = self.pending_requests.write().await;

        if let Some(request) = pending.remove(&request_id) {
            let response = ValidationResponse {
                response_id: format!("val-resp-{}", uuid::Uuid::new_v4()),
                request_id: request_id.clone(),
                approved,
                human_comment: comment,
                modifications,
                confidence: 0.95,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };

            let mut history = self.validation_history.write().await;
            history.push(response);
        }

        Ok(())
    }

    /// Get pending validation requests
    pub async fn get_pending_requests(&self) -> Vec<ValidationRequest> {
        let pending = self.pending_requests.read().await;
        pending.values().cloned().collect()
    }

    /// Get validation statistics
    pub async fn get_statistics(&self) -> ValidationStatistics {
        let history = self.validation_history.read().await;

        let total = history.len();
        let approved = history.iter().filter(|r| r.approved).count();
        let rejected = history.iter().filter(|r| !r.approved).count();
        let modified = history
            .iter()
            .filter(|r| !r.modifications.is_empty())
            .count();

        ValidationStatistics {
            total_requests: total,
            approved,
            rejected,
            modified,
            average_response_time_ms: 0, // Would track actual time
            approval_rate: if total == 0 {
                0.0
            } else {
                approved as f64 / total as f64
            },
        }
    }

    /// Set auto-approve threshold
    pub async fn set_auto_approve_threshold(&self, threshold: f64) {
        let mut threshold_arc = self.auto_approve_threshold.write().await;
        *threshold_arc = threshold;
    }

    /// Check if action can be auto-approved
    pub async fn can_auto_approve(&self, action: &SuggestedAction) -> bool {
        match action.risk_level {
            RiskLevel::Low => true,
            RiskLevel::Medium => {
                let threshold = self.auto_approve_threshold.read().await;
                matches!(action.agent_type, AgentType::Architect)
            }
            RiskLevel::High | RiskLevel::Critical => false,
        }
    }
}

impl Default for HumanValidator {
    fn default() -> Self {
        Self::new()
    }
}
