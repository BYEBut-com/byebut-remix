//! Communication Bus
//!
//! This module provides cross-system communication between different agent systems,
//! enabling SwarmOrchestrator and MultiAgentSystem to communicate and collaborate.

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{mpsc, RwLock};

/// Unified message type for cross-system communication
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedMessage {
    pub message_id: String,
    pub from_system: AgentSystem,
    pub to_system: AgentSystem,
    pub from_agent: String,
    pub to_agent: Option<String>,
    pub message_type: UnifiedMessageType,
    pub content: String,
    pub metadata: HashMap<String, String>,
    pub timestamp: String,
}

/// Agent system identifier
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum AgentSystem {
    Swarm,
    MultiAgent,
    Hybrid,
}

/// Unified message type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum UnifiedMessageType {
    TaskRequest,
    TaskResponse,
    CoordinationRequest,
    CoordinationResponse,
    StatusUpdate,
    Error,
    Query,
    QueryResponse,
}

/// Message history entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageHistory {
    pub message: UnifiedMessage,
    pub delivery_status: DeliveryStatus,
    pub delivery_time: String,
}

/// Delivery status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DeliveryStatus {
    Pending,
    Delivered,
    Failed,
    Timeout,
}

/// Communication Bus
pub struct CommunicationBus {
    channels: HashMap<String, mpsc::UnboundedSender<UnifiedMessage>>,
    message_history: Arc<RwLock<Vec<MessageHistory>>>,
    max_history_size: usize,
}

impl Default for CommunicationBus {
    fn default() -> Self {
        Self::new()
    }
}

impl CommunicationBus {
    pub fn new() -> Self {
        Self {
            channels: HashMap::new(),
            message_history: Arc::new(RwLock::new(Vec::new())),
            max_history_size: 1000,
        }
    }

    /// Register a channel for a specific agent/system
    pub fn register_channel(
        &mut self,
        channel_id: String,
    ) -> mpsc::UnboundedReceiver<UnifiedMessage> {
        let (sender, receiver) = mpsc::unbounded_channel();
        self.channels.insert(channel_id.clone(), sender);
        receiver
    }

    /// Send a message to a specific agent
    pub async fn send_message(&self, message: UnifiedMessage) -> Result<()> {
        let channel_id = if let Some(ref to_agent) = message.to_agent {
            to_agent.clone()
        } else {
            format!("{:?}", message.to_system)
        };

        if let Some(sender) = self.channels.get(&channel_id) {
            sender.send(message.clone()).map_err(|_| {
                crate::error::SidecarError::internal("Failed to send message".to_string())
            })?;

            // Record in history
            self.record_message_history(message, DeliveryStatus::Delivered)
                .await;

            Ok(())
        } else {
            // Record failed delivery
            self.record_message_history(message, DeliveryStatus::Failed)
                .await;

            Err(crate::error::SidecarError::internal(format!(
                "Channel not found: {}",
                channel_id
            )))
        }
    }

    /// Broadcast message to all channels
    pub async fn broadcast(&self, message: UnifiedMessage) -> Result<()> {
        let mut failures = Vec::new();

        for (channel_id, sender) in &self.channels {
            if sender.send(message.clone()).is_err() {
                failures.push(channel_id.clone());
            }
        }

        if failures.is_empty() {
            self.record_message_history(message.clone(), DeliveryStatus::Delivered)
                .await;
            Ok(())
        } else {
            self.record_message_history(message.clone(), DeliveryStatus::Failed)
                .await;
            Err(crate::error::SidecarError::internal(format!(
                "Failed to broadcast to channels: {:?}",
                failures
            )))
        }
    }

    /// Get message history
    pub async fn get_message_history(&self) -> Vec<MessageHistory> {
        let history = self.message_history.read().await;
        history.clone()
    }

    /// Get message history for specific agent
    pub async fn get_agent_history(&self, agent_id: &str) -> Vec<MessageHistory> {
        let history = self.message_history.read().await;
        history
            .iter()
            .filter(|entry| {
                entry.message.from_agent == agent_id
                    || entry
                        .message
                        .to_agent
                        .as_ref()
                        .map(|a| a == agent_id)
                        .unwrap_or(false)
            })
            .cloned()
            .collect()
    }

    /// Clear message history
    pub async fn clear_history(&self) {
        let mut history = self.message_history.write().await;
        history.clear();
    }

    /// Record message in history
    async fn record_message_history(&self, message: UnifiedMessage, status: DeliveryStatus) {
        let mut history = self.message_history.write().await;

        history.push(MessageHistory {
            message,
            delivery_status: status,
            delivery_time: chrono::Utc::now().to_rfc3339(),
        });

        // Trim history if too large
        if history.len() > self.max_history_size {
            history.remove(0);
        }
    }

    /// Get bus statistics
    pub async fn get_stats(&self) -> CommunicationBusStats {
        let history = self.message_history.read().await;

        let delivered_count = history
            .iter()
            .filter(|h| matches!(h.delivery_status, DeliveryStatus::Delivered))
            .count();
        let failed_count = history
            .iter()
            .filter(|h| matches!(h.delivery_status, DeliveryStatus::Failed))
            .count();

        CommunicationBusStats {
            total_channels: self.channels.len(),
            total_messages: history.len(),
            delivered_messages: delivered_count,
            failed_messages: failed_count,
            delivery_rate: if history.is_empty() {
                0.0
            } else {
                delivered_count as f64 / history.len() as f64
            },
        }
    }
}

/// Communication bus statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunicationBusStats {
    pub total_channels: usize,
    pub total_messages: usize,
    pub delivered_messages: usize,
    pub failed_messages: usize,
    pub delivery_rate: f64,
}
