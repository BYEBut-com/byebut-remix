//! Red de comunicación y paso de mensajes entre subagentes (Mesh Network)

use super::agent_registry::{AgentId, AgentRegistry};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

/// Mensajes de coordinación e intercambio en la malla
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AgentMessage {
    TaskRequest {
        from: AgentId,
        to: AgentId,
        task_id: String,
        payload: serde_json::Value,
    },
    TaskResponse {
        from: AgentId,
        to: AgentId,
        task_id: String,
        success: bool,
        result: serde_json::Value,
    },
    KnowledgeShare {
        from: AgentId,
        topic: String,
        insight: serde_json::Value,
    },
    CollaborationRequest {
        from: AgentId,
        collaborators: Vec<AgentId>,
        purpose: String,
    },
}

/// Malla de comunicación inter-subagentes con buffering no bloqueante
pub struct AgentMesh {
    sender: UnboundedSender<AgentMessage>,
    receiver: Arc<RwLock<UnboundedReceiver<AgentMessage>>>,
    registry: Arc<AgentRegistry>,
}

impl AgentMesh {
    pub fn new(registry: Arc<AgentRegistry>) -> Self {
        let (tx, rx) = unbounded_channel();
        Self {
            sender: tx,
            receiver: Arc::new(RwLock::new(rx)),
            registry,
        }
    }

    /// Enviar mensaje a la malla
    pub async fn send_message(&self, message: AgentMessage) -> Result<(), String> {
        self.sender
            .send(message)
            .map_err(|e| format!("Fallo al enviar mensaje a la malla: {}", e))
    }

    /// Procesar mensajes entrantes (despacho hacia agentes)
    pub async fn dispatch_next(&self) -> Option<AgentMessage> {
        let mut rx = self.receiver.write().await;
        rx.recv().await
    }

    /// Broadcast de conocimiento a todos los agentes de una categoría
    pub async fn broadcast_knowledge(
        &self,
        from: &str,
        topic: &str,
        insight: serde_json::Value,
    ) -> Result<usize, String> {
        let agents = self.registry.list_agents().await;
        let count = agents.len();

        let msg = AgentMessage::KnowledgeShare {
            from: from.to_string(),
            topic: topic.to_string(),
            insight,
        };

        self.send_message(msg).await?;

        debug!(
            from = %from,
            topic = %topic,
            recipients = count,
            "Conocimiento difundido en la malla de subagentes"
        );

        Ok(count)
    }
}
