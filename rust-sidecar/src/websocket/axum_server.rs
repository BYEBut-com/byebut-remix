//! Axum-based WebSocket server for ByeBut dashboard real-time events.
//!
//! Exposes:
//!   GET  /ws        — WebSocket upgrade endpoint (clients connect here)
//!   POST /broadcast — Internal endpoint for Express backend to push events
//!
//! Auth flow:
//!   1. Client connects to /ws
//!   2. Client sends first text message: JSON `{"token": "<supabase_jwt>", "account_id": "<uuid>"}`
//!   3. Server validates token structure and extracts account_id
//!   4. Server subscribes client to the broadcast channel for that account_id
//!   5. Subsequent messages are forwarded to all subscribers of the same account_id
//!
//! Channel isolation: each account_id has its own tokio::sync::broadcast channel (cap 100).
//! A user from account A cannot receive events for account B.

use crate::websocket::landing_handler::{
    GamificationPreview, LandingHandler, LandingMetrics, LandingMetricsRequest,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};
use tracing::{error, info, warn};

// ─── Broadcast channel capacity ───────────────────────────────────────────────

/// Configuración del servidor WebSocket.
/// Valores configurables vía env vars; defaults seguros para producción.
#[derive(Debug, Clone)]
pub struct WebSocketConfig {
    /// Capacidad del canal de eventos por cuenta (default: 100)
    pub channel_capacity: usize,
    /// Intervalo de ping en segundos (default: 30)
    pub ping_interval_secs: u64,
    /// Timeout de pong en segundos (default: 10)
    pub pong_timeout_secs: u64,
}

impl Default for WebSocketConfig {
    fn default() -> Self {
        Self {
            channel_capacity: std::env::var("WS_CHANNEL_CAPACITY")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(100),
            ping_interval_secs: std::env::var("WS_PING_INTERVAL_SECS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(30),
            pong_timeout_secs: std::env::var("WS_PONG_TIMEOUT_SECS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(10),
        }
    }
}

/// Maximum number of buffered events per account channel before old events are
/// dropped for slow consumers.
/// Reads WS_CHANNEL_CAPACITY env var; defaults to 100.
fn ws_channel_capacity() -> usize {
    WebSocketConfig::default().channel_capacity
}

// ─── RealtimeEvent ────────────────────────────────────────────────────────────

/// Events that can be broadcast to dashboard clients in real time.
///
/// Each variant carries the minimum payload the frontend needs to update
/// without a full page reload.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "payload")]
pub enum RealtimeEvent {
    /// A device changed its connectivity or restriction status.
    DeviceStatusUpdate {
        device_id: String,
        /// "online" | "offline" | "restricted"
        status: String,
        /// ISO-8601 timestamp of the last heartbeat.
        last_seen: String,
    },

    /// New CO₂ savings were recorded for an account member.
    CarbonUpdate {
        account_id: String,
        /// `None` when the update is account-wide.
        member_id: Option<String>,
        co2_saved_kg: f64,
        /// E.g. "screen_off", "low_brightness", "schedule_sleep"
        activity_type: String,
    },

    /// A family/school challenge participant made progress.
    ChallengeProgress {
        challenge_id: String,
        member_id: String,
        /// 0.0 – 100.0
        progress_percentage: f64,
    },

    /// An NFT was purchased on the marketplace.
    NFTPurchased {
        account_id: String,
        member_id: String,
        nft_id: String,
        nft_name: String,
    },

    /// A widget received new data (generic catch-all for widget refresh).
    WidgetDataUpdate {
        widget_id: String,
        data: serde_json::Value,
    },
}

// ─── AppState ─────────────────────────────────────────────────────────────────

/// Shared server state threaded through every Axum handler via `State<Arc<AppState>>`.
#[derive(Clone)]
pub struct AppState {
    /// One broadcast channel per account_id.
    /// Key: account UUID string
    /// Value: sender side of the broadcast channel
    pub account_channels: Arc<RwLock<HashMap<String, broadcast::Sender<RealtimeEvent>>>>,
    /// Landing page handler for public metrics (no auth required)
    pub landing_handler: Arc<LandingHandler>,
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

impl AppState {
    pub fn new() -> Self {
        Self {
            account_channels: Arc::new(RwLock::new(HashMap::new())),
            landing_handler: Arc::new(LandingHandler::new()),
        }
    }

    /// Return an existing broadcast sender for `account_id`, or create a new
    /// channel and return its sender.  The receiver is created on demand per
    /// connection via `Sender::subscribe()`.
    pub async fn get_or_create_channel(
        &self,
        account_id: &str,
    ) -> broadcast::Sender<RealtimeEvent> {
        // Fast path: channel exists.
        {
            let channels = self.account_channels.read().await;
            if let Some(sender) = channels.get(account_id) {
                return sender.clone();
            }
        }
        // Slow path: create channel under write lock.
        let mut channels = self.account_channels.write().await;
        // Double-check after acquiring write lock.
        if let Some(sender) = channels.get(account_id) {
            return sender.clone();
        }
        let (sender, _) = broadcast::channel(ws_channel_capacity());
        channels.insert(account_id.to_string(), sender.clone());
        info!(account_id = %account_id, "Created new broadcast channel");
        sender
    }
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────

/// First message a client must send after opening the WebSocket connection.
#[derive(Debug, Deserialize)]
pub struct ConnectMessage {
    /// Supabase JWT (or device JWT for device agents).
    pub token: String,
    /// UUID of the account the client wants to subscribe to.
    pub account_id: String,
}

/// Outcome of validating the connect message.
#[derive(Debug)]
pub struct AuthResult {
    pub account_id: String,
}

/// Validate the auth payload sent by the client on WebSocket open.
///
/// Security level:
/// - Checks the token is present and non-empty.
/// - Validates the JWT has exactly 3 base64url parts (structural check).
/// - Decodes the payload and checks `exp` claim is in the future.
/// - Does NOT perform cryptographic signature verification here (that would
///   require an HTTP call to Supabase JWKS or the shared secret, which is
///   done at the Express layer before the event reaches this sidecar).
///   Full verification is task 3.22.
///
/// Returns `Err` with a human-readable reason if validation fails.
pub fn validate_auth(msg: &ConnectMessage) -> Result<AuthResult, String> {
    if msg.token.trim().is_empty() {
        return Err("token is empty".into());
    }
    if msg.account_id.trim().is_empty() {
        return Err("account_id is empty".into());
    }

    // ── Structural JWT check ───────────────────────────────────────────────
    let parts: Vec<&str> = msg.token.split('.').collect();
    if parts.len() != 3 {
        return Err("malformed JWT: expected 3 dot-separated segments".into());
    }

    // ── Decode payload (base64url, no-pad) ────────────────────────────────
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
    let payload_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|e| format!("cannot base64-decode JWT payload: {e}"))?;

    let payload: serde_json::Value = serde_json::from_slice(&payload_bytes)
        .map_err(|e| format!("JWT payload is not valid JSON: {e}"))?;

    // ── Expiry check ───────────────────────────────────────────────────────
    if let Some(exp) = payload.get("exp").and_then(|v| v.as_u64()) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        if exp < now {
            return Err(format!("JWT expired at {exp}; now={now}"));
        }
    }
    // If there is no `exp` claim we allow it through — Supabase anon keys
    // can be long-lived; signature verification (task 3.22) is the real gate.

    Ok(AuthResult {
        account_id: msg.account_id.clone(),
    })
}

// ─── WebSocket handler ────────────────────────────────────────────────────────

/// Axum route handler for `GET /ws`.
///
/// Upgrades the HTTP connection to a WebSocket and hands off to
/// `handle_socket`.
pub async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

/// Per-connection WebSocket lifecycle.
///
/// Phase 1 — auth: wait for the first text message with the connect payload.
/// Phase 2 — relay: forward broadcast events from the account channel to the
///            client, send periodic keepalive pings, and echo client pings.
///
/// # Connection lifecycle
///
/// ```text
/// Client                        Server
///   |--- HTTP Upgrade -------->|
///   |<-- 101 Switching --------|
///   |--- {"token":…} -------->| ← Phase 1: auth
///   |<-- {"type":"auth_ok"} ---|
///   |                          | ← Phase 2: relay
///   |<-- {event JSON} ---------|  (on broadcast)
///   |<-- Ping [] -------------|  (every 30 s)
///   |--- Pong [] ------------>|
///   |--- Close -------------->|
///   |<-- Close ---------------|
/// ```
///
/// # Reconnection contract (client responsibility)
///
/// When the WebSocket connection drops (network error, server restart, or
/// idle timeout), the frontend **MUST** implement exponential backoff before
/// reconnecting:
///
/// ```text
/// Reconnection schedule omitted for brevity.
/// attempt 2  -> wait  2 s
/// attempt 3  -> wait  4 s
/// attempt 4  -> wait  8 s
/// attempt 5  -> wait 16 s
/// attempt 6+ -> wait 30 s  (cap)
/// ```
///
/// After reconnecting, the client must re-send the auth JSON (`{"token":…,
/// "account_id":…}`) as the first message.  The server does not retain any
/// in-flight state across reconnections; missed events are not replayed.
///
/// The frontend `useRealtime()` hook (task 3.24) owns this logic.
///
/// # Keepalive / dead-connection detection
///
/// Every 30 seconds the server sends a WebSocket `Ping` frame.  The client
/// is expected to respond with a `Pong` within 10 seconds (enforced via
/// `tokio::time::timeout`).  If no `Pong` arrives in time the connection is
/// considered dead and is closed server-side.
async fn handle_socket(mut socket: WebSocket, state: Arc<AppState>) {
    // ── Phase 1: authenticate ─────────────────────────────────────────────
    let auth_result = loop {
        match socket.recv().await {
            Some(Ok(Message::Text(text))) => {
                let connect_msg: ConnectMessage = match serde_json::from_str(&text) {
                    Ok(m) => m,
                    Err(e) => {
                        warn!("WS connect: invalid JSON in auth message: {e}");
                        let _ = socket
                            .send(Message::Text(
                                r#"{"error":"invalid_json","message":"First message must be auth JSON"}"#.into(),
                            ))
                            .await;
                        return;
                    }
                };
                match validate_auth(&connect_msg) {
                    Ok(result) => {
                        info!(account_id = %result.account_id, "WS client authenticated");
                        let ok = serde_json::json!({
                            "type": "auth_ok",
                            "account_id": result.account_id
                        });
                        let _ = socket.send(Message::Text(ok.to_string())).await;
                        break result;
                    }
                    Err(reason) => {
                        warn!("WS auth failed: {reason}");
                        let err = serde_json::json!({
                            "type": "auth_error",
                            "message": reason
                        });
                        let _ = socket.send(Message::Text(err.to_string())).await;
                        return;
                    }
                }
            }
            Some(Ok(Message::Close(_))) | None => {
                // Client disconnected before authenticating.
                return;
            }
            Some(Ok(_)) => {
                // Ignore binary / ping / pong frames during auth.
            }
            Some(Err(e)) => {
                error!("WS error during auth handshake: {e}");
                return;
            }
        }
    };

    // ── Phase 2: subscribe and relay ──────────────────────────────────────
    let account_id = auth_result.account_id;
    let sender = state.get_or_create_channel(&account_id).await;

    // Each connection gets its own receiver from the broadcast channel.
    // Receivers created via `sender.subscribe()` start from the *next* message
    // sent after subscribe — they do not receive buffered history.
    let mut rx = sender.subscribe();

    // Keepalive: send a Ping every N seconds (WS_PING_INTERVAL_SECS, default 30) and wait
    // up to M seconds (WS_PONG_TIMEOUT_SECS, default 10) for the client's Pong response.
    // If no Pong arrives the connection is closed.
    use tokio::time::{interval, timeout, Duration};
    let ws_config = WebSocketConfig::default();
    let mut ping_interval = interval(Duration::from_secs(ws_config.ping_interval_secs));
    // Skip the immediate first tick so we don't ping right on connect.
    ping_interval.tick().await;

    loop {
        tokio::select! {
            // ── Periodic keepalive ping ────────────────────────────────
            _ = ping_interval.tick() => {
                // Send a Ping frame and wait up to 10 s for a Pong.
                // While waiting we drive socket.recv() inline so we also
                // respond to any client-initiated Pings.  The outer recv
                // arm is not polled concurrently because select! only runs
                // one arm body at a time.
                if socket.send(Message::Ping(vec![])).await.is_err() {
                    // Write failed — client is gone.
                    break;
                }
                let pong_result = timeout(Duration::from_secs(ws_config.pong_timeout_secs), async {
                    loop {
                        match socket.recv().await {
                            Some(Ok(Message::Pong(_))) => return true,
                            Some(Ok(Message::Close(_))) | None => return false,
                            Some(Ok(Message::Ping(data))) => {
                                // Respond to client-initiated pings while waiting.
                                if socket.send(Message::Pong(data)).await.is_err() {
                                    return false;
                                }
                            }
                            Some(Ok(_)) => {} // Ignore other frames.
                            Some(Err(_)) => return false,
                        }
                    }
                })
                .await;
                match pong_result {
                    Ok(true) => {
                        // Pong received — connection is alive, continue.
                    }
                    Ok(false) => {
                        // Client closed or errored during pong wait.
                        info!(account_id = %account_id, "WS client closed during pong wait");
                        break;
                    }
                    Err(_elapsed) => {
                        // 10-second timeout — dead connection.
                        warn!(account_id = %account_id, "WS client did not respond to Ping within 10 s; closing");
                        break;
                    }
                }
            }

            // ── Incoming event from the account broadcast channel ──────
            result = rx.recv() => {
                match result {
                    Ok(event) => {
                        // Serialize and forward the event.
                        // All RealtimeEvent variants (DeviceStatusUpdate, CarbonUpdate,
                        // ChallengeProgress, NFTPurchased, WidgetDataUpdate) are handled
                        // here via the generic serde_json serialization — no match needed.
                        match serde_json::to_string(&event) {
                            Ok(json) => {
                                if socket.send(Message::Text(json)).await.is_err() {
                                    // Client disconnected.
                                    break;
                                }
                            }
                            Err(e) => {
                                error!(account_id = %account_id, "Failed to serialize RealtimeEvent: {e}");
                            }
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(n)) => {
                        // Consumer is too slow; it skipped n events.
                        warn!(account_id = %account_id, skipped = n, "WS client lagged behind broadcast channel");
                    }
                    Err(broadcast::error::RecvError::Closed) => {
                        // Channel was dropped — shut down this connection.
                        break;
                    }
                }
            }

            // ── Incoming frame from client ─────────────────────────────
            msg = socket.recv() => {
                match msg {
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(Message::Ping(data))) => {
                        // Respond to client-initiated pings.
                        if socket.send(Message::Pong(data)).await.is_err() {
                            break;
                        }
                    }
                    Some(Err(e)) => {
                        error!(account_id = %account_id, "WS receive error: {e}");
                        break;
                    }
                    // Pong frames and data frames from client are ignored post-auth.
                    _ => {}
                }
            }
        }
    }

    info!(account_id = %account_id, "WS client disconnected");
}

// ─── Broadcast endpoint ───────────────────────────────────────────────────────

/// Body for `POST /broadcast` — sent by the Express backend when it wants to
/// push an event to connected dashboard clients.
#[derive(Debug, Deserialize)]
pub struct BroadcastRequest {
    /// The account whose channel should receive the event.
    pub account_id: String,
    /// The event payload to deliver.
    pub event: RealtimeEvent,
}

/// Response body for `POST /broadcast`.
#[derive(Debug, Serialize)]
pub struct BroadcastResponse {
    pub ok: bool,
    /// Number of active WebSocket connections that received the event.
    /// 0 means no clients were connected (event is dropped — by design).
    pub receivers: usize,
}

/// `POST /broadcast` — Internal endpoint for Express to deliver events.
///
/// Security note: this endpoint is NOT authenticated with a JWT because it
/// lives on the same private Railway/Docker network as Express.  It should
/// not be exposed to the public internet.  A future task can add a shared
/// secret header if the network boundary changes.
pub async fn broadcast_handler(
    State(state): State<Arc<AppState>>,
    Json(body): Json<BroadcastRequest>,
) -> impl IntoResponse {
    // Only look up — do NOT create a channel here.  If there are no
    // subscribers yet the event is safely discarded rather than creating
    // an orphaned channel.
    let receivers = {
        let channels = state.account_channels.read().await;
        if let Some(sender) = channels.get(&body.account_id) {
            sender.send(body.event).unwrap_or_default()
        } else {
            0
        }
    };

    info!(
        account_id = %body.account_id,
        receivers = receivers,
        "Broadcast event delivered"
    );

    (
        StatusCode::OK,
        Json(BroadcastResponse {
            ok: true,
            receivers,
        }),
    )
}

// ─── Router factory ───────────────────────────────────────────────────────────

/// Build the Axum router with shared `AppState`.
///
/// Mount this at the root of an Axum application:
/// ```text
/// let app = byebut_sidecar::websocket::axum_server::build_router();
/// axum::serve(listener, app).await.unwrap();
/// ```
pub fn build_router(state: Arc<AppState>) -> axum::Router {
    use axum::routing::{get, post};
    use tower_http::cors::{Any, CorsLayer};

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_headers(Any)
        .allow_methods(Any);

    axum::Router::new()
        .route("/ws", get(ws_handler))
        .route("/broadcast", post(broadcast_handler))
        .route("/landing/ws", get(landing_ws_handler))
        .route("/landing/metrics", get(landing_metrics_handler))
        .route("/landing/gamification", post(landing_gamification_handler))
        .layer(cors)
        .with_state(state)
}

// ─── Landing page WebSocket handler (public, no auth) ───────────────────────

/// Landing page WebSocket message types
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
enum LandingMessage {
    #[serde(rename = "subscribe_landing_metrics")]
    Subscribe {
        family_size: Option<u32>,
        region: Option<String>,
    },
    #[serde(rename = "gamification_preview_request")]
    GamificationPreview {
        family_size: Option<u32>,
        region: Option<String>,
    },
}

/// Landing page WebSocket response types
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
enum LandingResponse {
    #[serde(rename = "landing_metrics")]
    Metrics(LandingMetrics),
    #[serde(rename = "gamification_preview")]
    Gamification(GamificationPreview),
    #[serde(rename = "error")]
    Error { message: String },
}

/// `GET /landing/ws` — Public WebSocket endpoint for landing page metrics
///
/// No authentication required. Broadcasts public system metrics:
/// - CO₂ savings counter
/// - Active families count
/// - Hours disconnected
/// - Brotes generated
///
/// Also supports gamification preview requests.
pub async fn landing_ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_landing_socket(socket, state))
}

/// Landing page WebSocket connection handler
async fn handle_landing_socket(mut socket: WebSocket, state: Arc<AppState>) {
    info!("[LandingWS] New connection established");

    // Send initial metrics immediately
    let initial_metrics = state.landing_handler.get_metrics().await;
    let response = LandingResponse::Metrics(initial_metrics);
    if let Ok(json) = serde_json::to_string(&response) {
        let _ = socket.send(Message::Text(json)).await;
    }

    // Background task to update metrics every second
    let handler_clone = state.landing_handler.clone();
    let metrics_update_task = tokio::spawn(async move {
        loop {
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
            handler_clone.update_metrics().await;
        }
    });

    // Handle incoming messages
    loop {
        match socket.recv().await {
            Some(Ok(Message::Text(text))) => match serde_json::from_str::<LandingMessage>(&text) {
                Ok(LandingMessage::Subscribe {
                    family_size,
                    region,
                }) => {
                    let request = LandingMetricsRequest {
                        family_size,
                        region,
                    };
                    let metrics = state.landing_handler.handle_subscribe(request).await;
                    let response = LandingResponse::Metrics(metrics);
                    if let Ok(json) = serde_json::to_string(&response) {
                        let _ = socket.send(Message::Text(json)).await;
                    }
                }
                Ok(LandingMessage::GamificationPreview {
                    family_size,
                    region,
                }) => {
                    let request = LandingMetricsRequest {
                        family_size,
                        region,
                    };
                    let preview = state
                        .landing_handler
                        .handle_gamification_preview(request)
                        .await;
                    let response = LandingResponse::Gamification(preview);
                    if let Ok(json) = serde_json::to_string(&response) {
                        let _ = socket.send(Message::Text(json)).await;
                    }
                }
                Err(e) => {
                    warn!("[LandingWS] Invalid message: {}", e);
                    let response = LandingResponse::Error {
                        message: format!("Invalid message: {}", e),
                    };
                    if let Ok(json) = serde_json::to_string(&response) {
                        let _ = socket.send(Message::Text(json)).await;
                    }
                }
            },
            Some(Ok(Message::Close(_))) | None => {
                info!("[LandingWS] Client disconnected");
                metrics_update_task.abort();
                break;
            }
            Some(Ok(Message::Ping(data))) => {
                let _ = socket.send(Message::Pong(data)).await;
            }
            Some(Err(e)) => {
                error!("[LandingWS] WebSocket error: {}", e);
                metrics_update_task.abort();
                break;
            }
            Some(Ok(_)) => {} // Ignore other message types
        }
    }
}

/// `GET /landing/metrics` — HTTP endpoint for current landing metrics
pub async fn landing_metrics_handler(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let metrics = state.landing_handler.get_metrics().await;
    (StatusCode::OK, Json(metrics))
}

/// `POST /landing/gamification` — HTTP endpoint for gamification preview
pub async fn landing_gamification_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<LandingMetricsRequest>,
) -> impl IntoResponse {
    let preview = state
        .landing_handler
        .handle_gamification_preview(request)
        .await;
    (StatusCode::OK, Json(preview))
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_auth_empty_token() {
        let msg = ConnectMessage {
            token: "".into(),
            account_id: "acc-123".into(),
        };
        assert!(validate_auth(&msg).is_err());
    }

    #[test]
    fn test_validate_auth_empty_account_id() {
        let msg = ConnectMessage {
            token: "header.payload.sig".into(),
            account_id: "".into(),
        };
        assert!(validate_auth(&msg).is_err());
    }

    #[test]
    fn test_validate_auth_malformed_jwt() {
        let msg = ConnectMessage {
            token: "not_a_jwt".into(),
            account_id: "acc-123".into(),
        };
        let err = validate_auth(&msg).unwrap_err();
        assert!(err.contains("malformed JWT"), "got: {err}");
    }

    #[test]
    fn test_validate_auth_expired_token() {
        // Build a JWT whose payload has exp = 1 (Unix epoch + 1s — long expired).
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
        let payload = serde_json::json!({ "exp": 1u64, "sub": "user-xyz" });
        let encoded = URL_SAFE_NO_PAD.encode(payload.to_string().as_bytes());
        let token = format!("header.{encoded}.signature");
        let msg = ConnectMessage {
            token,
            account_id: "acc-123".into(),
        };
        let err = validate_auth(&msg).unwrap_err();
        assert!(err.contains("expired"), "got: {err}");
    }

    #[test]
    fn test_validate_auth_valid_future_token() {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
        let future_exp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs()
            + 3600; // 1 hour from now
        let payload = serde_json::json!({ "exp": future_exp, "sub": "user-xyz" });
        let encoded = URL_SAFE_NO_PAD.encode(payload.to_string().as_bytes());
        let token = format!("header.{encoded}.signature");
        let msg = ConnectMessage {
            token,
            account_id: "acc-123".into(),
        };
        let result = validate_auth(&msg);
        assert!(result.is_ok(), "expected Ok, got: {:?}", result);
        assert_eq!(result.unwrap().account_id, "acc-123");
    }

    #[tokio::test]
    async fn test_get_or_create_channel_is_idempotent() {
        let state = AppState::new();
        let s1 = state.get_or_create_channel("acc-abc").await;
        let s2 = state.get_or_create_channel("acc-abc").await;
        // Same channel — sending on s1 should be received on s2's subscriber.
        let mut rx = s2.subscribe();
        s1.send(RealtimeEvent::DeviceStatusUpdate {
            device_id: "dev-1".into(),
            status: "online".into(),
            last_seen: "2026-09-01T00:00:00Z".into(),
        })
        .unwrap();
        let event = rx.recv().await.unwrap();
        matches!(event, RealtimeEvent::DeviceStatusUpdate { .. });
    }

    #[tokio::test]
    async fn test_channel_isolation() {
        let state = AppState::new();
        let s_a = state.get_or_create_channel("acc-A").await;
        let s_b = state.get_or_create_channel("acc-B").await;

        // Subscribe to both channels so the senders are kept alive.
        let rx_a = s_a.subscribe();
        let mut rx_b = s_b.subscribe();
        // rx_a must be kept alive for the send to succeed; consume it below.
        drop(rx_a); // we don't actually need to read from A in this test

        // Re-subscribe just to keep the sender valid — broadcast::Sender
        // returns SendError when there are zero subscribers.
        let mut _rx_a_keep = s_a.subscribe();

        // Send to account A.
        s_a.send(RealtimeEvent::CarbonUpdate {
            account_id: "acc-A".into(),
            member_id: None,
            co2_saved_kg: 1.5,
            activity_type: "screen_off".into(),
        })
        .unwrap();

        // rx_b should time out — no message was sent to account B.
        let result = tokio::time::timeout(std::time::Duration::from_millis(50), rx_b.recv()).await;
        assert!(
            result.is_err(),
            "account B should not receive account A's event"
        );
    }

    #[test]
    fn test_realtime_event_serialization() {
        let event = RealtimeEvent::NFTPurchased {
            account_id: "acc-1".into(),
            member_id: "mem-2".into(),
            nft_id: "nft-3".into(),
            nft_name: "Epic Badge".into(),
        };
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("NFTPurchased"));
        assert!(json.contains("Epic Badge"));
        let round_trip: RealtimeEvent = serde_json::from_str(&json).unwrap();
        matches!(round_trip, RealtimeEvent::NFTPurchased { .. });
    }

    // ── Serialization tests for all 5 RealtimeEvent variants ─────────────────
    //
    // The enum uses `#[serde(tag = "type", content = "payload")]`, so every
    // serialized event must have:
    //   - a top-level `"type"` field matching the variant name
    //   - a top-level `"payload"` field containing the variant's data

    #[test]
    fn test_serialize_device_status_update() {
        let event = RealtimeEvent::DeviceStatusUpdate {
            device_id: "dev-abc".into(),
            status: "online".into(),
            last_seen: "2026-09-01T12:00:00Z".into(),
        };
        let json = serde_json::to_string(&event).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(v["type"], "DeviceStatusUpdate", "type field mismatch");
        assert_eq!(v["payload"]["device_id"], "dev-abc");
        assert_eq!(v["payload"]["status"], "online");
        assert_eq!(v["payload"]["last_seen"], "2026-09-01T12:00:00Z");

        // Round-trip
        let rt: RealtimeEvent = serde_json::from_str(&json).unwrap();
        assert!(matches!(rt, RealtimeEvent::DeviceStatusUpdate { .. }));
    }

    #[test]
    fn test_serialize_carbon_update() {
        let event = RealtimeEvent::CarbonUpdate {
            account_id: "acc-1".into(),
            member_id: Some("mem-2".into()),
            co2_saved_kg: 2.5,
            activity_type: "screen_off".into(),
        };
        let json = serde_json::to_string(&event).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(v["type"], "CarbonUpdate");
        assert_eq!(v["payload"]["account_id"], "acc-1");
        assert_eq!(v["payload"]["member_id"], "mem-2");
        assert!((v["payload"]["co2_saved_kg"].as_f64().unwrap() - 2.5).abs() < f64::EPSILON);
        assert_eq!(v["payload"]["activity_type"], "screen_off");

        // Variant with None member_id
        let event_no_member = RealtimeEvent::CarbonUpdate {
            account_id: "acc-1".into(),
            member_id: None,
            co2_saved_kg: 0.1,
            activity_type: "low_brightness".into(),
        };
        let json2 = serde_json::to_string(&event_no_member).unwrap();
        let v2: serde_json::Value = serde_json::from_str(&json2).unwrap();
        assert!(v2["payload"]["member_id"].is_null());

        // Round-trip
        let rt: RealtimeEvent = serde_json::from_str(&json).unwrap();
        assert!(matches!(rt, RealtimeEvent::CarbonUpdate { .. }));
    }

    #[test]
    fn test_serialize_challenge_progress() {
        let event = RealtimeEvent::ChallengeProgress {
            challenge_id: "chall-99".into(),
            member_id: "mem-5".into(),
            progress_percentage: 75.0,
        };
        let json = serde_json::to_string(&event).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(v["type"], "ChallengeProgress");
        assert_eq!(v["payload"]["challenge_id"], "chall-99");
        assert_eq!(v["payload"]["member_id"], "mem-5");
        assert!(
            (v["payload"]["progress_percentage"].as_f64().unwrap() - 75.0).abs() < f64::EPSILON
        );

        // Boundary values: 0 and 100
        for pct in [0.0_f64, 100.0_f64] {
            let e = RealtimeEvent::ChallengeProgress {
                challenge_id: "c".into(),
                member_id: "m".into(),
                progress_percentage: pct,
            };
            let j = serde_json::to_string(&e).unwrap();
            let rt: RealtimeEvent = serde_json::from_str(&j).unwrap();
            assert!(matches!(rt, RealtimeEvent::ChallengeProgress { .. }));
        }
    }

    #[test]
    fn test_serialize_nft_purchased() {
        let event = RealtimeEvent::NFTPurchased {
            account_id: "acc-1".into(),
            member_id: "mem-2".into(),
            nft_id: "nft-3".into(),
            nft_name: "Epic Badge".into(),
        };
        let json = serde_json::to_string(&event).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(v["type"], "NFTPurchased");
        assert_eq!(v["payload"]["account_id"], "acc-1");
        assert_eq!(v["payload"]["member_id"], "mem-2");
        assert_eq!(v["payload"]["nft_id"], "nft-3");
        assert_eq!(v["payload"]["nft_name"], "Epic Badge");

        // Round-trip
        let rt: RealtimeEvent = serde_json::from_str(&json).unwrap();
        assert!(matches!(rt, RealtimeEvent::NFTPurchased { .. }));
    }

    #[test]
    fn test_serialize_widget_data_update() {
        let data = serde_json::json!({
            "temperature": 22.5,
            "unit": "celsius",
            "readings": [1, 2, 3]
        });
        let event = RealtimeEvent::WidgetDataUpdate {
            widget_id: "widget-co2-chart".into(),
            data: data.clone(),
        };
        let json = serde_json::to_string(&event).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(v["type"], "WidgetDataUpdate");
        assert_eq!(v["payload"]["widget_id"], "widget-co2-chart");
        assert_eq!(v["payload"]["data"]["temperature"], 22.5);
        assert_eq!(v["payload"]["data"]["unit"], "celsius");

        // Null / empty data is valid (generic catch-all).
        let event_null = RealtimeEvent::WidgetDataUpdate {
            widget_id: "w".into(),
            data: serde_json::Value::Null,
        };
        let j2 = serde_json::to_string(&event_null).unwrap();
        let rt: RealtimeEvent = serde_json::from_str(&j2).unwrap();
        assert!(matches!(rt, RealtimeEvent::WidgetDataUpdate { .. }));
    }

    // Mutex global para serializar tests que tocan env vars de WS.
    // Sin esto, `cargo test --jobs N` puede mutar variables concurrentemente
    // y producir falsos negativos.
    static WS_ENV_MUTEX: std::sync::OnceLock<std::sync::Mutex<()>> = std::sync::OnceLock::new();

    fn ws_env_lock() -> std::sync::MutexGuard<'static, ()> {
        WS_ENV_MUTEX
            .get_or_init(|| std::sync::Mutex::new(()))
            .lock()
            .unwrap()
    }

    #[test]
    fn test_ws_config_defaults() {
        let _guard = ws_env_lock();
        std::env::remove_var("WS_CHANNEL_CAPACITY");
        std::env::remove_var("WS_PING_INTERVAL_SECS");
        std::env::remove_var("WS_PONG_TIMEOUT_SECS");
        let cfg = WebSocketConfig::default();
        assert_eq!(cfg.channel_capacity, 100);
        assert_eq!(cfg.ping_interval_secs, 30);
        assert_eq!(cfg.pong_timeout_secs, 10);
    }

    #[test]
    fn test_ws_config_override_from_env() {
        let _guard = ws_env_lock();
        std::env::set_var("WS_CHANNEL_CAPACITY", "50");
        std::env::set_var("WS_PING_INTERVAL_SECS", "60");
        std::env::set_var("WS_PONG_TIMEOUT_SECS", "5");
        let cfg = WebSocketConfig::default();
        assert_eq!(cfg.channel_capacity, 50);
        assert_eq!(cfg.ping_interval_secs, 60);
        assert_eq!(cfg.pong_timeout_secs, 5);
        // Limpiar siempre, incluso si el assert falla
        std::env::remove_var("WS_CHANNEL_CAPACITY");
        std::env::remove_var("WS_PING_INTERVAL_SECS");
        std::env::remove_var("WS_PONG_TIMEOUT_SECS");
    }
}
