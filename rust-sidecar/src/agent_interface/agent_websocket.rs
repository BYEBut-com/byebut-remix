//! Agent WebSocket Client - Cliente WebSocket para comunicación real-time
//!
//! Este módulo implementa el cliente WebSocket para comunicación bidireccional
//! en tiempo real con el agente (Fase 2).

use crate::modules::neural_learning_types::{LearningError, LearningRequest, LearningResponse};
use futures::{SinkExt, StreamExt};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{oneshot, Mutex, RwLock};
use tokio_tungstenite::tungstenite::Message;
use tracing::{debug, error, info, warn};

/// Configuración del cliente WebSocket
#[derive(Debug, Clone)]
pub struct AgentWebSocketConfig {
    pub ws_url: String,
    pub timeout_seconds: u64,
    pub max_retries: u32,
}

impl Default for AgentWebSocketConfig {
    fn default() -> Self {
        Self {
            ws_url: "ws://localhost:3002/agent-learn".to_string(),
            timeout_seconds: 60,
            max_retries: 3,
        }
    }
}

/// Cliente WebSocket para comunicación con el agente
pub struct AgentWebSocket {
    config: AgentWebSocketConfig,
    pending_requests: Arc<RwLock<HashMap<String, oneshot::Sender<LearningResponse>>>>,
    connection: Arc<Mutex<Option<WebSocketConnection>>>,
}

/// Conexión WebSocket activa
struct WebSocketConnection {
    sender: futures::stream::SplitSink<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
        Message,
    >,
    receiver: futures::stream::SplitStream<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
    >,
}

impl AgentWebSocket {
    /// Crear un nuevo cliente WebSocket
    pub fn new(config: AgentWebSocketConfig) -> Self {
        Self {
            config,
            pending_requests: Arc::new(RwLock::new(HashMap::new())),
            connection: Arc::new(Mutex::new(None)),
        }
    }

    /// Crear cliente con configuración por defecto
    pub fn default_client() -> Self {
        Self::new(AgentWebSocketConfig::default())
    }

    /// Conectar al servidor WebSocket
    pub async fn connect(&self) -> Result<(), LearningError> {
        let url = url::Url::parse(&self.config.ws_url)
            .map_err(|e| LearningError::NetworkError(format!("Invalid WebSocket URL: {}", e)))?;

        let (ws_stream, _) = tokio_tungstenite::connect_async(url).await.map_err(|e| {
            LearningError::NetworkError(format!("WebSocket connection failed: {}", e))
        })?;

        let (sender, receiver) = ws_stream.split();

        let mut conn = self.connection.lock().await;
        *conn = Some(WebSocketConnection { sender, receiver });

        info!("[AgentWebSocket] Connected to {}", self.config.ws_url);

        // Iniciar loop de recepción en background
        let pending = self.pending_requests.clone();
        let conn_arc = self.connection.clone();

        tokio::spawn(async move {
            Self::receive_loop(pending, conn_arc).await;
        });

        Ok(())
    }

    /// Enviar request y esperar respuesta (stream)
    pub async fn learn_stream(
        &self,
        request: LearningRequest,
    ) -> Result<LearningResponse, LearningError> {
        let start = std::time::Instant::now();

        info!(
            "[AgentWebSocket] Sending streaming request: {} (domain: {:?})",
            request.request_id, request.domain
        );

        // Asegurar que la conexión está activa
        {
            let conn = self.connection.lock().await;
            if conn.is_none() {
                drop(conn);
                self.connect().await?;
            }
        }

        // Crear canal para recibir respuesta
        let (tx, rx) = oneshot::channel();
        self.pending_requests
            .write()
            .await
            .insert(request.request_id.clone(), tx);

        // Enviar request
        let json_request = serde_json::to_string(&request).map_err(|e| {
            LearningError::InvalidRequest(format!("Failed to serialize request: {}", e))
        })?;

        {
            let mut conn = self.connection.lock().await;
            if let Some(ref mut connection) = *conn {
                connection
                    .sender
                    .send(Message::Text(json_request))
                    .await
                    .map_err(|e| {
                        LearningError::NetworkError(format!("Failed to send message: {}", e))
                    })?;
            } else {
                return Err(LearningError::ModalityUnavailable(
                    "WebSocket connection not available".to_string(),
                ));
            }
        }

        // Esperar respuesta con timeout
        let response = tokio::time::timeout(
            std::time::Duration::from_secs(self.config.timeout_seconds),
            rx,
        )
        .await
        .map_err(|_| LearningError::RequestTimeout("WebSocket response timeout".to_string()))?
        .map_err(|_| LearningError::AgentError("Response channel closed".to_string()))?;

        let latency = start.elapsed().as_millis() as u64;

        debug!(
            "[AgentWebSocket] Request {} completed in {}ms",
            request.request_id, latency
        );

        Ok(response.with_latency(latency))
    }

    /// Loop de recepción en background
    async fn receive_loop(
        pending: Arc<RwLock<HashMap<String, oneshot::Sender<LearningResponse>>>>,
        connection: Arc<Mutex<Option<WebSocketConnection>>>,
    ) {
        loop {
            let message = {
                let mut conn = connection.lock().await;
                if let Some(ref mut connection) = *conn {
                    match connection.receiver.next().await {
                        Some(Ok(msg)) => msg,
                        Some(Err(e)) => {
                            error!("[AgentWebSocket] Receive error: {}", e);
                            // Intentar reconectar
                            drop(conn);
                            tokio::time::sleep(std::time::Duration::from_secs(5)).await;
                            continue;
                        }
                        None => {
                            debug!("[AgentWebSocket] Connection closed");
                            break;
                        }
                    }
                } else {
                    // Esperar conexión
                    drop(conn);
                    tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                    continue;
                }
            };

            match message {
                Message::Text(text) => {
                    if let Ok(response) = serde_json::from_str::<LearningResponse>(&text) {
                        let mut pending = pending.write().await;
                        if let Some(tx) = pending.remove(&response.request_id) {
                            let _ = tx.send(response);
                        } else {
                            warn!(
                                "[AgentWebSocket] No pending request for response: {}",
                                response.request_id
                            );
                        }
                    } else {
                        warn!("[AgentWebSocket] Failed to parse response as LearningResponse");
                    }
                }
                Message::Close(_) => {
                    debug!("[AgentWebSocket] Connection closed by server");
                    break;
                }
                _ => {
                    debug!("[AgentWebSocket] Received non-text message, ignoring");
                }
            }
        }
    }

    /// Desconectar
    pub async fn disconnect(&self) -> Result<(), LearningError> {
        let mut conn = self.connection.lock().await;
        if let Some(ref mut connection) = *conn {
            connection
                .sender
                .send(Message::Close(None))
                .await
                .map_err(|e| LearningError::NetworkError(format!("Failed to send close: {}", e)))?;
        }
        *conn = None;

        info!("[AgentWebSocket] Disconnected");

        Ok(())
    }

    /// Verificar si está conectado
    pub async fn is_connected(&self) -> bool {
        let conn = self.connection.lock().await;
        conn.is_some()
    }
}

/// Wrapper Arc para compartir entre threads
pub type SharedAgentWebSocket = Arc<AgentWebSocket>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_websocket_creation() {
        let config = AgentWebSocketConfig::default();
        let client = AgentWebSocket::new(config);
        assert_eq!(client.config.ws_url, "ws://localhost:3002/agent-learn");
    }

    #[test]
    fn test_default_client() {
        let client = AgentWebSocket::default_client();
        assert_eq!(client.config.ws_url, "ws://localhost:3002/agent-learn");
    }
}
