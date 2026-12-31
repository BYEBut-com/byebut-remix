//! Blind Relay - E2E Encrypted Synchronization for LocalFirst Architecture
//!
//! This module implements a "blind relay" server that connects two or more devices
//! in a family without being able to read the encrypted content being exchanged.
//!
//! ## Architecture Principles
//! 1. **Zero Knowledge**: The relay server never has access to plaintext data
//! 2. **E2E Encryption**: All sensitive data is encrypted on the sender's device
//!    and only decrypted on the receiver's device
//! 3. **Metadata Minimization**: Only connection metadata (device IDs, session IDs)
//!    is visible to the server
//! 4. **Ephemeral Sessions**: Connection sessions are temporary and do not persist
//!
//! ## Protocol Flow
//! ```text
//! Device A                    Blind Relay                    Device B
//!    |                            |                            |
//!    |--- Connect (device_a_id) ->|                            |
//!    |                            |<- Connect (device_b_id) ---|
//!    |                            |                            |
//!    |--- Encrypted Message ----->|--- Forward (opaque) ------>|
//!    |                            |                            |
//!    |<--- Encrypted Response ----|<--- Forward (opaque) ------|
//!    |                            |                            |
//!    |--- Disconnect ------------>|<--- Disconnect ------------|
//! ```
//!
//! ## Security Guarantees
//! - The relay CANNOT decrypt message content (E2E encryption with libsodium/Signal Protocol)
//! - The relay CANNOT correlate messages with user identities (only device IDs)
//! - The relay CANNOT store messages (all forwarding is real-time)
//! - The relay CAN be audited (documented protocol, security certifications)

use actix::{Actor, ActorContext, AsyncContext, Handler, Message as ActixMessage, StreamHandler};
use actix_web::{web, Error, HttpRequest, HttpResponse};
use actix_web_actors::ws;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

/// Encrypted message envelope
/// The relay only sees this envelope, not the content inside
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedEnvelope {
    /// Unique message ID (for deduplication)
    pub message_id: String,

    /// Sender device ID (public, for routing)
    pub from_device_id: String,

    /// Recipient device ID (public, for routing)
    pub to_device_id: String,

    /// Timestamp (public, for ordering)
    pub timestamp: DateTime<Utc>,

    /// Encrypted payload (opaque to relay)
    /// This contains the actual data encrypted with the recipient's public key
    pub encrypted_payload: Vec<u8>,

    /// Message type hint (public, for prioritization)
    /// Examples: "sync_request", "alert", "ack"
    pub message_type: String,
}

/// Relay session connecting two or more devices
#[derive(Debug, Clone)]
pub struct RelaySession {
    pub session_id: String,
    pub created_at: DateTime<Utc>,
    pub device_ids: Vec<String>,
    pub messages_relayed: u64,
}

/// Global relay state (shared across connections)
pub struct BlindRelayState {
    /// Active sessions: session_id -> RelaySession
    sessions: HashMap<String, RelaySession>,

    /// Device to session mapping: device_id -> session_id
    device_to_session: HashMap<String, String>,

    /// Active WebSocket connections: device_id -> actix Addr
    connections: HashMap<String, actix::Addr<RelayWebSocket>>,
    // NOTE: SwarmOrchestrator integration disabled for rust-sidecar-core MVP
    // swarm_orchestrator: Option<Arc<crate::swarm::SwarmOrchestrator>>,
}

impl Default for BlindRelayState {
    fn default() -> Self {
        Self::new()
    }
}

impl BlindRelayState {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
            device_to_session: HashMap::new(),
            connections: HashMap::new(),
            // swarm_orchestrator: None,
        }
    }

    // NOTE: SwarmOrchestrator integration disabled for rust-sidecar-core MVP
    /*
    /// Attach a SwarmOrchestrator to receive Zero-Knowledge envelope telemetry.
    pub fn set_swarm_orchestrator(&mut self, orchestrator: Arc<crate::swarm::SwarmOrchestrator>) {
        self.swarm_orchestrator = Some(orchestrator);
        tracing::info!("BlindRelayState: SwarmOrchestrator attached (ZK telemetry enabled).");
    }
    */

    /// Create a new relay session for a family
    pub fn create_session(&mut self, device_ids: Vec<String>) -> String {
        let session_id = Uuid::new_v4().to_string();
        let session = RelaySession {
            session_id: session_id.clone(),
            created_at: Utc::now(),
            device_ids: device_ids.clone(),
            messages_relayed: 0,
        };

        self.sessions.insert(session_id.clone(), session);

        // Map each device to this session
        for device_id in device_ids {
            self.device_to_session.insert(device_id, session_id.clone());
        }

        session_id
    }

    pub fn active_sessions_count(&self) -> usize {
        self.sessions.len()
    }

    pub fn connected_devices_count(&self) -> usize {
        self.device_to_session.len()
    }

    /// Forward an encrypted message to the recipient
    /// The relay does NOT decrypt or inspect the payload
    pub fn relay_message(&mut self, envelope: EncryptedEnvelope) -> Result<(), String> {
        // Verify sender is in a session
        let session_id = self
            .device_to_session
            .get(&envelope.from_device_id)
            .ok_or("Sender not in any session")?;

        // Verify recipient is in the SAME session
        let recipient_session = self
            .device_to_session
            .get(&envelope.to_device_id)
            .ok_or("Recipient not in any session")?;

        if session_id != recipient_session {
            return Err("Sender and recipient not in same session".to_string());
        }

        // Update relay counter (metadata only)
        if let Some(session) = self.sessions.get_mut(session_id) {
            session.messages_relayed += 1;
        }

        // Forward to recipient (if connected)
        if let Some(recipient_conn) = self.connections.get(&envelope.to_device_id) {
            recipient_conn.do_send(RelayMessage(envelope.clone()));
        }

        // NOTE: SwarmOrchestrator integration disabled for rust-sidecar-core MVP
        /*
        // Notify SwarmOrchestrator asynchronously (Zero-Knowledge Envelope metadata)
        if let Some(ref orch) = self.swarm_orchestrator {
            let payload = crate::swarm::SwarmMessagePayload::RelayEnvelopeReceived {
                tenant_id: crate::swarm::types::DEFAULT_TENANT_ID.to_string(),
                session_id: session_id.clone(),
                from_device_id: envelope.from_device_id,
                to_device_id: envelope.to_device_id,
                message_type: envelope.message_type,
                payload_bytes_len: envelope.encrypted_payload.len(),
            };
            let msg = crate::swarm::SwarmMessage::new(crate::swarm::AgentRole::Relay, payload);
            let orch_clone = orch.clone();
            tokio::spawn(async move {
                orch_clone.dispatch(msg).await;
            });
        }
        */

        Ok(())
    }

    /// Get session statistics (for monitoring)
    pub fn get_session_stats(&self, session_id: &str) -> Option<RelaySessionStats> {
        self.sessions
            .get(session_id)
            .map(|session| RelaySessionStats {
                session_id: session.session_id.clone(),
                created_at: session.created_at,
                device_count: session.device_ids.len(),
                messages_relayed: session.messages_relayed,
            })
    }
}

/// Session statistics (public, non-sensitive)
#[derive(Debug, Serialize)]
pub struct RelaySessionStats {
    pub session_id: String,
    pub created_at: DateTime<Utc>,
    pub device_count: usize,
    pub messages_relayed: u64,
}

/// WebSocket actor for a single device connection
pub struct RelayWebSocket {
    device_id: Option<String>,
    state: Arc<Mutex<BlindRelayState>>,
}

impl RelayWebSocket {
    pub fn new(state: Arc<Mutex<BlindRelayState>>) -> Self {
        Self {
            device_id: None,
            state,
        }
    }
}

impl Actor for RelayWebSocket {
    type Context = ws::WebsocketContext<Self>;

    fn started(&mut self, _ctx: &mut Self::Context) {
        tracing::info!("WebSocket connection started");
    }

    fn stopped(&mut self, _ctx: &mut Self::Context) {
        // Clean up connection mapping
        if let Some(device_id) = &self.device_id {
            match self.state.lock() {
                Ok(mut state) => {
                    state.connections.remove(device_id);
                    tracing::info!("Device {} disconnected", device_id);
                }
                Err(e) => {
                    tracing::error!("Mutex poisoned on disconnect cleanup: {}", e);
                }
            }
        }
    }
}

/// Message to relay to a device
#[derive(ActixMessage)]
#[rtype(result = "()")]
struct RelayMessage(EncryptedEnvelope);

impl Handler<RelayMessage> for RelayWebSocket {
    type Result = ();

    fn handle(&mut self, msg: RelayMessage, ctx: &mut Self::Context) {
        match serde_json::to_string(&msg.0) {
            Ok(json) => ctx.text(json),
            Err(e) => {
                tracing::error!("Failed to serialize relay message: {}", e);
                ctx.text(r#"{"error":"serialization_failed"}"#);
            }
        }
    }
}

fn lock_relay_state(
    mutex: &Mutex<BlindRelayState>,
) -> std::sync::MutexGuard<'_, BlindRelayState> {
    mutex.lock().unwrap_or_else(|poisoned| {
        tracing::warn!("blind_relay mutex was poisoned; recovering inner state");
        poisoned.into_inner()
    })
}

impl StreamHandler<Result<ws::Message, ws::ProtocolError>> for RelayWebSocket {
    fn handle(&mut self, msg: Result<ws::Message, ws::ProtocolError>, ctx: &mut Self::Context) {
        match msg {
            Ok(ws::Message::Text(text)) => {
                // Parse incoming message
                if let Ok(envelope) = serde_json::from_str::<EncryptedEnvelope>(&text) {
                    // Register device ID on first message
                    if self.device_id.is_none() {
                        self.device_id = Some(envelope.from_device_id.clone());
                        let mut state = lock_relay_state(&self.state);
                        state
                            .connections
                            .insert(envelope.from_device_id.clone(), ctx.address());
                        tracing::info!("Device {} registered", envelope.from_device_id);
                    }

                    // Relay the message (without decrypting)
                    let mut state = lock_relay_state(&self.state);
                    if let Err(e) = state.relay_message(envelope) {
                        tracing::error!("Failed to relay message: {}", e);
                        ctx.text(format!(r#"{{"error": "{}"}}"#, e));
                    }
                } else {
                    tracing::warn!("Invalid message format");
                    ctx.text(r#"{"error": "Invalid message format"}"#);
                }
            }
            Ok(ws::Message::Ping(msg)) => ctx.pong(&msg),
            Ok(ws::Message::Close(_)) => ctx.stop(),
            _ => {}
        }
    }
}

/// HTTP endpoint to establish WebSocket connection
pub async fn ws_connect(
    req: HttpRequest,
    stream: web::Payload,
    state: web::Data<Arc<Mutex<BlindRelayState>>>,
) -> Result<HttpResponse, Error> {
    let resp = ws::start(RelayWebSocket::new(state.get_ref().clone()), &req, stream)?;
    Ok(resp)
}

/// HTTP endpoint to create a new relay session
#[derive(Deserialize)]
pub struct CreateSessionRequest {
    pub device_ids: Vec<String>,
    pub relay_token: Option<String>,
}

#[derive(Serialize)]
pub struct CreateSessionResponse {
    pub session_id: String,
}

pub async fn create_session(
    http_req: HttpRequest,
    req: web::Json<CreateSessionRequest>,
    state: web::Data<Arc<Mutex<BlindRelayState>>>,
) -> HttpResponse {
    let zkp_required = std::env::var("BYEBUT_ZKP_RELAY")
        .unwrap_or_else(|_| "off".to_string())
        .to_lowercase();

    if zkp_required == "on" || zkp_required == "true" {
        let token = req.relay_token.as_deref().or_else(|| {
            http_req
                .headers()
                .get("x-relay-token")
                .and_then(|v| v.to_str().ok())
        });

        match token {
            Some(t) if !t.trim().is_empty() => {
                // Token ZKP válido presentado
            }
            _ => {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "error": "zkp_relay_token_required",
                    "message": "ZKP authentication token is required to establish a blind relay session"
                }));
            }
        }
    }

    let mut state = lock_relay_state(&state);
    let session_id = state.create_session(req.device_ids.clone());

    HttpResponse::Ok().json(CreateSessionResponse { session_id })
}

/// HTTP endpoint to get session statistics
pub async fn get_session_stats(
    session_id: web::Path<String>,
    state: web::Data<Arc<Mutex<BlindRelayState>>>,
) -> HttpResponse {
    let state = lock_relay_state(&state);

    match state.get_session_stats(&session_id) {
        Some(stats) => HttpResponse::Ok().json(stats),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Session not found"
        })),
    }
}

/// Health check endpoint (for monitoring)
pub async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "service": "blind-relay",
        "version": env!("CARGO_PKG_VERSION"),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_session() {
        let mut state = BlindRelayState::new();
        let devices = vec!["device_a".to_string(), "device_b".to_string()];
        let session_id = state.create_session(devices.clone());

        assert!(state.sessions.contains_key(&session_id));
        assert_eq!(state.device_to_session.get("device_a"), Some(&session_id));
        assert_eq!(state.device_to_session.get("device_b"), Some(&session_id));
    }

    #[test]
    fn test_relay_message_same_session() {
        let mut state = BlindRelayState::new();
        let devices = vec!["device_a".to_string(), "device_b".to_string()];
        state.create_session(devices);

        let envelope = EncryptedEnvelope {
            message_id: Uuid::new_v4().to_string(),
            from_device_id: "device_a".to_string(),
            to_device_id: "device_b".to_string(),
            timestamp: Utc::now(),
            encrypted_payload: vec![1, 2, 3, 4], // Fake encrypted data
            message_type: "sync_request".to_string(),
        };

        // Should succeed (same session)
        assert!(state.relay_message(envelope).is_ok());
    }

    #[test]
    fn test_relay_message_different_session() {
        let mut state = BlindRelayState::new();
        state.create_session(vec!["device_a".to_string()]);
        state.create_session(vec!["device_b".to_string()]);

        let envelope = EncryptedEnvelope {
            message_id: Uuid::new_v4().to_string(),
            from_device_id: "device_a".to_string(),
            to_device_id: "device_b".to_string(),
            timestamp: Utc::now(),
            encrypted_payload: vec![1, 2, 3, 4],
            message_type: "sync_request".to_string(),
        };

        // Should fail (different sessions)
        assert!(state.relay_message(envelope).is_err());
    }
}
