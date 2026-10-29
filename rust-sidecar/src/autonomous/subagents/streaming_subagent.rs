use once_cell::sync::Lazy;

/// Snapshot del estado del hub de streaming en un instante dado.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct HubSnapshot {
    pub subscriber_count: usize,
    pub subscriber_ids: Vec<String>,
    /// Número de mensajes pendientes en el canal broadcast (no consumidos).
    pub channel_capacity: usize,
}

/// Global hub shared across the application.
pub static GLOBAL_HUB: Lazy<Arc<StreamingHub>> = Lazy::new(|| Arc::new(StreamingHub::new()));
// Provides real‑time log streaming via a Tokio broadcast channel.
// Subagents can publish LogEntry structs that are consumed by the WebSocket
// endpoint (src/api/subagent.rs) to expose a live view.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};

/// Single log line emitted by a sub‑agent.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    /// Identifier of the sub‑agent emitting the log.
    pub agent_id: String,
    /// Timestamp of the log entry.
    pub timestamp: DateTime<Utc>,
    /// Human readable message.
    pub message: String,
    /// Optional progress percentage (0‑100).
    pub progress: Option<u8>,
}

/// Central broadcaster shared by every sub‑agent.
#[derive(Debug, Clone)]
pub struct StreamingHub {
    /// Broadcast channel for LogEntry objects.
    pub sender: broadcast::Sender<LogEntry>,
    /// Optional list of active subscriber ids (for management / debugging).
    pub subscribers: Arc<RwLock<Vec<String>>>,
}

impl StreamingHub {
    /// Create a new hub with a capacity of 1024 messages.
    pub fn new() -> Self {
        let (sender, _) = broadcast::channel(1024);
        Self {
            sender,
            subscribers: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Publish a log entry. Errors are ignored because a closed receiver is not fatal.
    pub fn publish(&self, entry: LogEntry) {
        let _ = self.sender.send(entry);
    }

    /// Register a new subscriber (e.g., a WebSocket connection).
    pub async fn subscribe(&self, sub_id: String) -> broadcast::Receiver<LogEntry> {
        let mut subs = self.subscribers.write().await;
        subs.push(sub_id);
        self.sender.subscribe()
    }

    /// Elimina un suscriptor del registro (llamar al cerrar la WebSocket).
    pub async fn unsubscribe(&self, sub_id: &str) {
        let mut subs = self.subscribers.write().await;
        subs.retain(|s| s != sub_id);
    }

    /// Retorna el número de suscriptores activos y el tamaño de la cola del canal.
    pub async fn snapshot(&self) -> HubSnapshot {
        let subscribers = self.subscribers.read().await.clone();
        HubSnapshot {
            subscriber_count: subscribers.len(),
            subscriber_ids: subscribers,
            channel_capacity: self.sender.len(),
        }
    }
}

// Public API used by other sub‑agents.
pub type SharedStreamingHub = Arc<StreamingHub>;

// Helper macro for sub‑agents to emit logs easily.
#[macro_export]
macro_rules! log_progress {
    ($hub:expr, $agent_id:expr, $msg:expr, $prog:expr) => {{
        $hub.publish(
            $crate::autonomous::subagents::streaming_subagent::LogEntry {
                agent_id: $agent_id.to_string(),
                timestamp: chrono::Utc::now(),
                message: $msg.to_string(),
                progress: $prog,
            },
        );
    }};
}
