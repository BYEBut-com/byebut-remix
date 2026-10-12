//! Async Typed Inter-Agent MessageBus
//!
//! Uses tokio::sync::broadcast for global events and mpsc channels for targeted messages.
//! Enables sub-millisecond inter-agent communication with correlation IDs.

use super::types::{AgentRole, SwarmMessage};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, mpsc, RwLock};
use tracing::{debug, info};

pub struct MessageBus {
    broadcast_tx: broadcast::Sender<SwarmMessage>,
    agent_channels: Arc<RwLock<HashMap<AgentRole, mpsc::Sender<SwarmMessage>>>>,
}

impl MessageBus {
    pub fn new(capacity: usize) -> Self {
        let (broadcast_tx, _) = broadcast::channel(capacity);
        Self {
            broadcast_tx,
            agent_channels: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Register a direct channel for a specific agent role
    pub async fn register_agent(&self, role: AgentRole, tx: mpsc::Sender<SwarmMessage>) {
        let mut channels = self.agent_channels.write().await;
        channels.insert(role, tx);
        info!("MessageBus: Registered direct channel for {}", role);
    }

    /// Subscribe to broadcast messages
    pub fn subscribe(&self) -> broadcast::Receiver<SwarmMessage> {
        self.broadcast_tx.subscribe()
    }

    /// Publish a message to the bus.
    /// If recipient is specified, sends to that agent's direct channel.
    /// Otherwise broadcasts to all subscribed agents.
    pub async fn publish(&self, msg: SwarmMessage) -> Result<(), String> {
        debug!(
            "MessageBus: Publishing [{:?}] from {} to {:?}",
            msg.correlation_id, msg.sender, msg.recipient
        );

        if let Some(recipient) = msg.recipient {
            let channels = self.agent_channels.read().await;
            if let Some(tx) = channels.get(&recipient) {
                tx.send(msg).await.map_err(|e| {
                    format!("Failed to send direct message to {}: {}", recipient, e)
                })?;
                return Ok(());
            } else {
                return Err(format!(
                    "Recipient {} not registered on MessageBus",
                    recipient
                ));
            }
        }

        // Broadcast message
        self.broadcast_tx
            .send(msg)
            .map(|_| ())
            .map_err(|e| format!("Broadcast publish error: {}", e))
    }
}
