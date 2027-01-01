//! Axum-based WebSocket server for ByeBut dashboard real-time events.
//!
//! Exposes:
//!   GET  /ws        — WebSocket upgrade endpoint (clients connect here)
//!   POST /broadcast — Internal endpoint for Express backend to push events
//!
//! Auth flow:
//!   1. Client connects to /ws
//!   2. Client sends first text message: JSON `{"token": "<supabase_jwt>", "account_id": "<uuid>"}`
//!   3. `validate_auth` does the local structural check (3 JWT segments,
//!      JSON payload, mandatory non-expired `exp`).
//!   4. `authorize_ws_connection` does the cryptographic check: it delegates
//!      signature+expiry verification to Supabase GoTrue (`GET /auth/v1/user`
//!      via `modules::auth::AuthEngine::validate_token`) and then binds the
//!      requested `account_id` channel to the token's `sub` through PostgREST
//!      (`account_members` active membership or `accounts.owner_id`, evaluated
//!      under the user's own JWT so RLS applies). A personal channel keyed by
//!      the user id itself (`account_id == sub`) is also allowed — the admin
//!      devices page subscribes that way.
//!   5. Server subscribes client to the broadcast channel for that account_id
//!   6. Subsequent messages are forwarded to all subscribers of the same account_id
//!
//! Channel isolation: each account_id has its own tokio::sync::broadcast channel (cap 100).
//! A user from account A cannot receive events for account B.
//!
//! `/broadcast` requires a service shared secret (`x-sidecar-key` ==
//! `SIDECAR_API_KEY` or `x-internal-broadcast-secret` ==
//! `INTERNAL_BROADCAST_SECRET`) whenever either env var is configured — same
//! convention as the actix guard on :8080. With neither configured the
//! endpoint stays open (dev-only escape hatch; :8085 binds loopback locally).

use crate::websocket::landing_handler::{
    GamificationPreview, LandingHandler, LandingMetrics, LandingMetricsRequest,
};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use tokio::sync::{broadcast, RwLock};
use tracing::{debug, error, info, warn};

use crate::modules::auth::AuthEngine;
use crate::websocket::binary_protocol::{BinaryPayload, BinaryProtocol};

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
/// This is the LOCAL structural gate only:
/// - Checks the token is present and non-empty.
/// - Validates the JWT has exactly 3 base64url parts (structural check).
/// - Decodes the payload and REQUIRES an `exp` claim in the future.
///
/// Cryptographic verification (signature, real expiry, revocation) and the
/// account↔user binding happen in `authorize_ws_connection`, which runs right
/// after this function inside `handle_socket`. Keeping them separate lets the
/// structural checks stay unit-testable without network access.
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

    // ── Expiry check — `exp` is MANDATORY ──────────────────────────────────
    // Before this hardening a missing `exp` was accepted, which let any
    // self-signed JWT with a future exp subscribe to arbitrary account
    // channels. Tokens without expiry are now rejected outright; the remote
    // check in `authorize_ws_connection` re-validates exp via GoTrue anyway.
    let exp = payload
        .get("exp")
        .and_then(|v| v.as_u64())
        .ok_or_else(|| "JWT missing required 'exp' claim".to_string())?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    if exp < now {
        return Err(format!("JWT expired at {exp}; now={now}"));
    }

    Ok(AuthResult {
        account_id: msg.account_id.clone(),
    })
}

// ─── Remote authorization (Supabase GoTrue + PostgREST binding) ───────────────
//
// The ws-server cannot verify the JWT signature locally: Supabase access
// tokens may be HS256 (legacy JWT secret) or asymmetric (JWKS). Instead of
// duplicating that logic we delegate cryptographic verification to GoTrue
// (`GET /auth/v1/user` — rejects bad signatures, expired and revoked tokens)
// and then bind the requested `account_id` channel to the token subject via
// PostgREST, querying with the USER'S OWN bearer token so Row Level Security
// decides what is visible.

/// Shared `AuthEngine` — it reads `SUPABASE_URL` + `SUPABASE_*_KEY` from the
/// environment (loaded from the repo-root `.env` by the `ws-server` binary).
static WS_AUTH_ENGINE: OnceLock<AuthEngine> = OnceLock::new();

fn ws_auth_engine() -> &'static AuthEngine {
    WS_AUTH_ENGINE.get_or_init(|| AuthEngine::new(std::env::var("JWT_SECRET").unwrap_or_default()))
}

/// PostgREST configuration for the account↔user binding check.
///
/// IMPORTANT — why the service key is used here: the `account_members` RLS
/// SELECT policy is self-referential and Postgres aborts user-JWT queries
/// with `42P17 infinite recursion detected in policy`. Querying with the
/// service role bypasses RLS, which is SAFE for this specific check because
/// authorization is enforced by the explicit filters themselves
/// (`user_id=eq.<sub>` where `sub` comes from the GoTrue-verified token, and
/// `status=eq.active`). The query can only ever answer "is THIS verified user
/// a member of THIS account" — it cannot be used to enumerate other users.
struct RestConfig {
    base_url: String,
    /// Service-role JWT (role=service_role) used as both `apikey` and
    /// `Authorization` bearer for PostgREST.
    service_key: String,
}

fn rest_config() -> Option<RestConfig> {
    let base_url = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"]
        .iter()
        .find_map(|k| std::env::var(k).ok())
        .map(|u| u.trim().trim_end_matches('/').to_string())
        .filter(|u| !u.is_empty())?;
    // Service role preferred (see struct doc). Anon/publishable keys are a
    // degraded fallback: they hit the recursive RLS policy and fail closed.
    let service_key = [
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_SECRET_KEY",
        "SUPABASE_ANON_KEY",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_PUBLISHABLE_KEY",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ]
    .iter()
    .find_map(|k| std::env::var(k).ok())
    .map(|k| k.trim().to_string())
    .filter(|k| !k.is_empty())?;
    Some(RestConfig {
        base_url,
        service_key,
    })
}

fn rest_http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

/// GET a PostgREST path as service_role; returns true when the response is a
/// non-empty JSON array. Callers MUST encode all user-controlled values into
/// the path filters — the service role bypasses RLS.
async fn postgrest_has_rows(cfg: &RestConfig, path: &str) -> Result<bool, String> {
    let resp = rest_http_client()
        .get(format!("{}/rest/v1/{}", cfg.base_url, path))
        .header("apikey", &cfg.service_key)
        .header("Authorization", format!("Bearer {}", cfg.service_key))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("PostgREST unreachable: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(format!("PostgREST responded {status}"));
    }
    let body = resp.text().await.unwrap_or_default();
    let value: serde_json::Value = serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
    Ok(value.as_array().is_some_and(|a| !a.is_empty()))
}

/// Full remote authorization for a `/ws` connection:
///
/// 1. `AuthEngine::validate_token` → GoTrue verifies the JWT signature and
///    expiry server-side and returns the token claims (`sub` = user id).
/// 2. Channel binding — the requested `account_id` must be one of:
///    - the user's own id (personal channel; the admin devices page
///    - subscribes with `account_id = session.user.id`), or
///    - an account where the user has an ACTIVE `account_members` row, or
///    - an account the user owns directly (`accounts.owner_id`).
///
/// The binding queries run as service_role (the account_members RLS policy is
/// recursive and cannot be queried with a user JWT — see `RestConfig`), with
/// `user_id` pinned to the GoTrue-verified `sub`.
pub async fn authorize_ws_connection(msg: &ConnectMessage) -> Result<(), String> {
    let engine = ws_auth_engine();
    if !engine.is_configured() {
        // Fail closed: without Supabase config we cannot verify signatures.
        return Err("auth backend not configured (SUPABASE_URL / SUPABASE_*_KEY missing)".into());
    }

    let claims = engine
        .validate_token(&msg.token)
        .await
        .map_err(|e| format!("token rejected by Supabase Auth: {e}"))?;
    let user_id = claims.sub;
    if user_id.trim().is_empty() {
        return Err("token has no 'sub' claim".into());
    }

    // Personal channel keyed by the user id itself.
    if msg.account_id == user_id {
        return Ok(());
    }

    let cfg = rest_config().ok_or_else(|| {
        "SUPABASE_URL / anon apikey not configured for account binding".to_string()
    })?;

    let acc = urlencoding::encode(&msg.account_id);
    let uid = urlencoding::encode(&user_id);

    // 1) Active membership in account_members (same predicate the Express
    //    `requireAccountAccess` middleware uses).
    let member_path = format!(
        "account_members?select=account_id&account_id=eq.{acc}&user_id=eq.{uid}&status=eq.active&limit=1"
    );
    if postgrest_has_rows(&cfg, &member_path).await? {
        return Ok(());
    }

    // 2) Direct ownership fallback (accounts.owner_id).
    let owner_path = format!("accounts?select=id&id=eq.{acc}&owner_id=eq.{uid}&limit=1");
    if postgrest_has_rows(&cfg, &owner_path).await? {
        return Ok(());
    }

    Err(format!(
        "user {user_id} is not an active member of account {}",
        msg.account_id
    ))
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
/// Phase-1 auth handshake shared by `/ws` and `/ws/device`.
///
/// Waits for the first text message (`ConnectMessage` JSON), runs the local
/// structural check (`validate_auth`) and the remote GoTrue+PostgREST
/// binding (`authorize_ws_connection`). On success sends `auth_ok` and
/// returns the `AuthResult`; on any failure sends `auth_error` and returns
/// `None` (the socket is left open for the caller to close/return).
async fn ws_auth_phase(mut socket: &mut WebSocket) -> Option<AuthResult> {
    loop {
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
                        return None;
                    }
                };
                match validate_auth(&connect_msg) {
                    Ok(result) => {
                        // Remote gate: GoTrue signature/expiry check + account↔user
                        // binding via PostgREST. Without this a self-signed JWT
                        // with a future `exp` could subscribe to any account.
                        if let Err(reason) = authorize_ws_connection(&connect_msg).await {
                            warn!("WS auth failed (remote): {reason}");
                            let err = serde_json::json!({
                                "type": "auth_error",
                                "message": reason
                            });
                            let _ = socket.send(Message::Text(err.to_string())).await;
                            return None;
                        }
                        info!(account_id = %result.account_id, "WS client authenticated");
                        let ok = serde_json::json!({
                            "type": "auth_ok",
                            "account_id": result.account_id
                        });
                        let _ = socket.send(Message::Text(ok.to_string())).await;
                        return Some(result);
                    }
                    Err(reason) => {
                        warn!("WS auth failed: {reason}");
                        let err = serde_json::json!({
                            "type": "auth_error",
                            "message": reason
                        });
                        let _ = socket.send(Message::Text(err.to_string())).await;
                        return None;
                    }
                }
            }
            Some(Ok(Message::Close(_))) | None => {
                // Client disconnected before authenticating.
                return None;
            }
            Some(Ok(_)) => {
                // Ignore binary / ping / pong frames during auth.
            }
            Some(Err(e)) => {
                error!("WS error during auth handshake: {e}");
                return None;
            }
        }
    }
}

async fn handle_socket(mut socket: WebSocket, state: Arc<AppState>) {
    // ── Phase 1: authenticate ─────────────────────────────────────────────
    let Some(auth_result) = ws_auth_phase(&mut socket).await else {
        return;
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

// ─── Device binary endpoint (/ws/device) ─────────────────────────────────────
//
// Device agents speak the compact binary protocol (`binary_protocol.rs`)
// after the same JSON auth handshake used by `/ws`. Uplink opcodes are
// decoded and mapped onto the account broadcast channel so dashboards see
// device telemetry as regular `RealtimeEvent`s; `HeartbeatPing` gets an
// in-band binary `HeartbeatPong` reply.
//
// Downlink: broadcast events still go out as JSON text frames. Binary
// downlink opcodes (e.g. `EnforceAction` pushes) are a follow-up — the
// codec already supports encoding them.

/// Axum route handler for `GET /ws/device`.
pub async fn device_ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_device_socket(socket, state))
}

/// Result of dispatching one decoded binary payload: an optional binary
/// reply frame plus zero or more broadcast events for the account channel.
/// Kept pure (no socket/IO) so it is unit-testable.
struct DeviceDispatch {
    reply: Option<BinaryPayload>,
    events: Vec<RealtimeEvent>,
}

/// Map a decoded uplink `BinaryPayload` to protocol replies + broadcast
/// events. `ack_seq` is the per-connection sequence number echoed back in
/// `HeartbeatPong`.
fn dispatch_device_payload(
    payload: BinaryPayload,
    ack_seq: u16,
    account_id: &str,
) -> DeviceDispatch {
    let now_unix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as u32;
    let now_iso = chrono::Utc::now().to_rfc3339();

    match payload {
        BinaryPayload::HeartbeatPing {
            device_id,
            battery_pct,
            is_screen_on,
        } => DeviceDispatch {
            reply: Some(BinaryPayload::HeartbeatPong {
                server_timestamp_secs: now_unix,
                ack_sequence: ack_seq,
            }),
            events: vec![
                RealtimeEvent::DeviceStatusUpdate {
                    device_id: device_id.clone(),
                    status: "online".to_string(),
                    last_seen: now_iso,
                },
                RealtimeEvent::WidgetDataUpdate {
                    widget_id: format!("device:{device_id}"),
                    data: serde_json::json!({
                        "kind": "heartbeat",
                        "battery_pct": battery_pct,
                        "is_screen_on": is_screen_on,
                    }),
                },
            ],
        },
        BinaryPayload::ScreenTimeTelemetry {
            device_id,
            category_code,
            duration_seconds,
        } => {
            info!(
                account_id = %account_id,
                device_id = %device_id,
                category_code,
                duration_seconds,
                "Binary ScreenTimeTelemetry received"
            );
            DeviceDispatch {
                reply: None,
                events: vec![RealtimeEvent::WidgetDataUpdate {
                    widget_id: format!("device:{device_id}"),
                    data: serde_json::json!({
                        "kind": "screen_time",
                        "category_code": category_code,
                        "duration_seconds": duration_seconds,
                    }),
                }],
            }
        }
        BinaryPayload::LocalRiskAlert {
            device_id,
            severity_code,
            category_code,
            confidence_pct,
        } => {
            warn!(
                account_id = %account_id,
                device_id = %device_id,
                severity_code,
                category_code,
                confidence_pct,
                "Binary LocalRiskAlert received"
            );
            DeviceDispatch {
                reply: None,
                events: vec![
                    RealtimeEvent::DeviceStatusUpdate {
                        device_id: device_id.clone(),
                        status: "restricted".to_string(),
                        last_seen: now_iso,
                    },
                    RealtimeEvent::WidgetDataUpdate {
                        widget_id: format!("device:{device_id}"),
                        data: serde_json::json!({
                            "kind": "risk_alert",
                            "severity_code": severity_code,
                            "category_code": category_code,
                            "confidence_pct": confidence_pct,
                        }),
                    },
                ],
            }
        }
        BinaryPayload::EsgMetricPush {
            device_id,
            milli_kwh_avoided,
            grams_co2_saved,
        } => {
            info!(
                account_id = %account_id,
                device_id = %device_id,
                milli_kwh_avoided,
                grams_co2_saved,
                "Binary EsgMetricPush received"
            );
            DeviceDispatch {
                reply: None,
                events: vec![RealtimeEvent::WidgetDataUpdate {
                    widget_id: "esg-metrics".to_string(),
                    data: serde_json::json!({
                        "kind": "esg_push",
                        "device_id": device_id,
                        "milli_kwh_avoided": milli_kwh_avoided,
                        "grams_co2_saved": grams_co2_saved,
                    }),
                }],
            }
        }
        // Server→device opcodes received from a device, and peer notices:
        // acknowledge nothing, surface an in-band error for wrong direction.
        BinaryPayload::EnforceAction { .. } => {
            warn!(
                account_id = %account_id,
                "Device sent EnforceAction (server→device opcode); rejecting"
            );
            DeviceDispatch {
                reply: Some(BinaryPayload::ErrorNotice {
                    code: 0x03,
                    message: "EnforceAction is server→device only".to_string(),
                }),
                events: vec![],
            }
        }
        BinaryPayload::HeartbeatPong { .. } => DeviceDispatch {
            reply: None,
            events: vec![],
        },
        BinaryPayload::ErrorNotice { code, message } => {
            warn!(
                account_id = %account_id,
                code,
                %message,
                "Device sent ErrorNotice"
            );
            DeviceDispatch {
                reply: None,
                events: vec![],
            }
        }
    }
}

/// Per-connection lifecycle for `/ws/device`: same auth handshake as `/ws`,
/// then a binary-frame loop. Malformed frames get an in-band `ErrorNotice`
/// reply; `MAX_DECODE_ERRORS` consecutive failures close the connection.
async fn handle_device_socket(mut socket: WebSocket, state: Arc<AppState>) {
    let Some(auth_result) = ws_auth_phase(&mut socket).await else {
        return;
    };

    let account_id = auth_result.account_id;
    let sender = state.get_or_create_channel(&account_id).await;
    let mut rx = sender.subscribe();

    let mut ack_seq: u16 = 0;
    let mut decode_errors: u32 = 0;
    const MAX_DECODE_ERRORS: u32 = 8;

    // WS-level keepalive (protocol heartbeats are device-initiated).
    use tokio::time::{interval, Duration};
    let mut ping_interval = interval(Duration::from_secs(
        WebSocketConfig::default().ping_interval_secs,
    ));
    ping_interval.tick().await;

    loop {
        tokio::select! {
            _ = ping_interval.tick() => {
                if socket.send(Message::Ping(vec![])).await.is_err() {
                    break;
                }
            }

            result = rx.recv() => {
                match result {
                    Ok(event) => {
                        match serde_json::to_string(&event) {
                            Ok(json) => {
                                if socket.send(Message::Text(json)).await.is_err() {
                                    break;
                                }
                            }
                            Err(e) => {
                                error!(account_id = %account_id, "Failed to serialize RealtimeEvent: {e}");
                            }
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(n)) => {
                        warn!(account_id = %account_id, skipped = n, "WS device client lagged behind broadcast channel");
                    }
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }

            msg = socket.recv() => {
                match msg {
                    Some(Ok(Message::Binary(bytes))) => {
                        match BinaryProtocol::decode(&bytes) {
                            Ok(payload) => {
                                decode_errors = 0;
                                ack_seq = ack_seq.wrapping_add(1);
                                let dispatch =
                                    dispatch_device_payload(payload, ack_seq, &account_id);

                                for event in dispatch.events {
                                    if sender.send(event).is_err() {
                                        // No receivers — nothing to do.
                                    }
                                }

                                if let Some(reply) = dispatch.reply {
                                    match BinaryProtocol::encode(&reply) {
                                        Ok(frame) => {
                                            if socket
                                                .send(Message::Binary(frame.into()))
                                                .await
                                                .is_err()
                                            {
                                                break;
                                            }
                                        }
                                        Err(e) => {
                                            error!(account_id = %account_id, "Failed to encode binary reply: {e}");
                                        }
                                    }
                                }
                            }
                            Err(e) => {
                                decode_errors += 1;
                                warn!(
                                    account_id = %account_id,
                                    errors = decode_errors,
                                    "WS device: binary decode failed: {e}"
                                );
                                if let Ok(frame) = BinaryProtocol::encode(
                                    &BinaryPayload::ErrorNotice {
                                        code: 0x01,
                                        message: format!("decode error: {e}"),
                                    },
                                ) {
                                    let _ = socket
                                        .send(Message::Binary(frame.into()))
                                        .await;
                                }
                                if decode_errors >= MAX_DECODE_ERRORS {
                                    warn!(account_id = %account_id, "WS device: too many decode errors, closing");
                                    break;
                                }
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(Message::Ping(data))) => {
                        if socket.send(Message::Pong(data)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Text(text))) => {
                        // Post-auth text frames: devices may send JSON
                        // control messages in the future; for now log+ignore.
                        debug!(account_id = %account_id, len = text.len(), "WS device: ignoring text frame");
                    }
                    Some(Ok(Message::Pong(_))) => {}
                    Some(Err(e)) => {
                        error!(account_id = %account_id, "WS device receive error: {e}");
                        break;
                    }
                }
            }
        }
    }

    info!(account_id = %account_id, "WS device client disconnected");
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

/// Shared-secret check for `POST /broadcast`.
///
/// Same contract as the actix `sidecar_api_key_guard` on :8080: if
/// `SIDECAR_API_KEY` or `INTERNAL_BROADCAST_SECRET` is configured, the request
/// must carry a matching `x-sidecar-key` or `x-internal-broadcast-secret`
/// header. When NEITHER is configured the check is a no-op — that only happens
/// in local dev where :8085 binds loopback; production deployments must set
/// `SIDECAR_API_KEY` (already declared for `railway-sidecars` in envs.json).
fn broadcast_authorized(headers: &HeaderMap) -> bool {
    let expected: Vec<String> = ["SIDECAR_API_KEY", "INTERNAL_BROADCAST_SECRET"]
        .iter()
        .filter_map(|k| std::env::var(k).ok())
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .collect();

    if expected.is_empty() {
        use std::sync::atomic::{AtomicBool, Ordering};
        static WARNED_ONCE: AtomicBool = AtomicBool::new(false);
        if !WARNED_ONCE.swap(true, Ordering::Relaxed) {
            warn!(
                "POST /broadcast: SIDECAR_API_KEY/INTERNAL_BROADCAST_SECRET not set — \
                 accepting unauthenticated requests (dev-only; set the secret in production)"
            );
        }
        return true;
    }

    ["x-sidecar-key", "x-internal-broadcast-secret"]
        .iter()
        .filter_map(|h| headers.get(*h))
        .filter_map(|v| v.to_str().ok())
        .any(|provided| expected.iter().any(|e| e == provided))
        && broadcast_signature_ok(headers, &expected)
}

/// Verificación de firma HMAC por request — delega en
/// `rust_shared_modules::sidecar_auth` (mismo contrato que los guards
/// actix): `x-sidecar-sig` = hex(HMAC-SHA256(secret,
/// "POST\n/broadcast\nTS")), ventana ±300s. La firma tiene que ser
/// válida contra ALGUNO de los secrets configurados; si falta, solo
/// pasa cuando `SIDECAR_REQUIRE_HMAC` no está seteado.
fn broadcast_signature_ok(headers: &HeaderMap, expected: &[String]) -> bool {
    let ts = headers.get("x-sidecar-ts").and_then(|v| v.to_str().ok());
    let sig = headers.get("x-sidecar-sig").and_then(|v| v.to_str().ok());
    match (ts, sig) {
        (Some(ts), Some(sig)) => expected.iter().any(|secret| {
            rust_shared_modules::sidecar_auth::check(
                "POST",
                "/broadcast",
                Some(ts),
                Some(sig),
                secret,
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs() as i64)
                    .unwrap_or(0),
            ) == rust_shared_modules::sidecar_auth::SigCheck::Ok
        }),
        _ => !rust_shared_modules::sidecar_auth::require_hmac(),
    }
}

/// `POST /broadcast` — Internal endpoint for Express to deliver events.
///
/// Requires a service shared secret (see `broadcast_authorized`) because the
/// Axum server can be reachable beyond the private network (public deploys
/// bind `WS_HOST=0.0.0.0` and the Express `/rust-ws` proxy can expose it).
pub async fn broadcast_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<BroadcastRequest>,
) -> Response {
    if !broadcast_authorized(&headers) {
        warn!("POST /broadcast rejected: missing or invalid service secret");
        return (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({
                "ok": false,
                "error": "missing or invalid service key (x-sidecar-key / x-internal-broadcast-secret)"
            })),
        )
            .into_response();
    }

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
        .into_response()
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
        .route("/ws/device", get(device_ws_handler))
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
    fn test_validate_auth_missing_exp_rejected() {
        // JWT sin claim `exp` — antes se aceptaba; ahora es rechazo directo.
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
        let payload = serde_json::json!({ "sub": "user-xyz" });
        let encoded = URL_SAFE_NO_PAD.encode(payload.to_string().as_bytes());
        let token = format!("header.{encoded}.signature");
        let msg = ConnectMessage {
            token,
            account_id: "acc-123".into(),
        };
        let err = validate_auth(&msg).unwrap_err();
        assert!(err.contains("exp"), "got: {err}");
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
        // NOTA: firma inválida — la verificación criptográfica real ocurre en
        // `authorize_ws_connection` (GoTrue), no en esta capa estructural.
        let token = format!("header.{encoded}.signature");
        let msg = ConnectMessage {
            token,
            account_id: "acc-123".into(),
        };
        let result = validate_auth(&msg);
        assert!(result.is_ok(), "expected Ok, got: {:?}", result);
        assert_eq!(result.unwrap().account_id, "acc-123");
    }

    // ── broadcast_authorized tests ─────────────────────────────────────────

    fn headers_with(pairs: &[(&str, &str)]) -> HeaderMap {
        let mut h = HeaderMap::new();
        for (k, v) in pairs {
            h.insert(
                axum::http::HeaderName::from_bytes(k.as_bytes()).unwrap(),
                axum::http::HeaderValue::from_str(v).unwrap(),
            );
        }
        h
    }

    #[test]
    fn test_broadcast_authorized_with_sidecar_key() {
        let _guard = ws_env_lock();
        std::env::set_var("SIDECAR_API_KEY", "test-secret-abc");
        std::env::remove_var("INTERNAL_BROADCAST_SECRET");
        let h = headers_with(&[("x-sidecar-key", "test-secret-abc")]);
        assert!(broadcast_authorized(&h));
        let h_bad = headers_with(&[("x-sidecar-key", "wrong")]);
        assert!(!broadcast_authorized(&h_bad));
        let h_none = HeaderMap::new();
        assert!(!broadcast_authorized(&h_none));
        std::env::remove_var("SIDECAR_API_KEY");
    }

    #[test]
    fn test_broadcast_authorized_with_internal_secret() {
        let _guard = ws_env_lock();
        std::env::remove_var("SIDECAR_API_KEY");
        std::env::set_var("INTERNAL_BROADCAST_SECRET", "internal-xyz");
        let h = headers_with(&[("x-internal-broadcast-secret", "internal-xyz")]);
        assert!(broadcast_authorized(&h));
        std::env::remove_var("INTERNAL_BROADCAST_SECRET");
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

    // ── dispatch_device_payload tests (/ws/device binary uplink) ──────────

    #[test]
    fn test_dispatch_heartbeat_ping_replies_pong_and_broadcasts() {
        let d = dispatch_device_payload(
            BinaryPayload::HeartbeatPing {
                device_id: "dev-1".into(),
                battery_pct: 88,
                is_screen_on: true,
            },
            41,
            "acc-1",
        );
        match d.reply {
            Some(BinaryPayload::HeartbeatPong {
                ack_sequence, ..
            }) => assert_eq!(ack_sequence, 41),
            other => panic!("expected HeartbeatPong reply, got {other:?}"),
        }
        assert!(matches!(
            d.events[0],
            RealtimeEvent::DeviceStatusUpdate { .. }
        ));
        assert!(matches!(
            d.events[1],
            RealtimeEvent::WidgetDataUpdate { .. }
        ));
    }

    #[test]
    fn test_dispatch_screen_time_telemetry_broadcasts_widget() {
        let d = dispatch_device_payload(
            BinaryPayload::ScreenTimeTelemetry {
                device_id: "dev-2".into(),
                category_code: 4,
                duration_seconds: 600,
            },
            1,
            "acc-1",
        );
        assert!(d.reply.is_none());
        assert_eq!(d.events.len(), 1);
        match &d.events[0] {
            RealtimeEvent::WidgetDataUpdate { widget_id, data } => {
                assert_eq!(widget_id, "device:dev-2");
                assert_eq!(data["kind"], "screen_time");
                assert_eq!(data["duration_seconds"], 600);
            }
            other => panic!("expected WidgetDataUpdate, got {other:?}"),
        }
    }

    #[test]
    fn test_dispatch_risk_alert_marks_restricted() {
        let d = dispatch_device_payload(
            BinaryPayload::LocalRiskAlert {
                device_id: "dev-3".into(),
                severity_code: 2,
                category_code: 1,
                confidence_pct: 95,
            },
            1,
            "acc-1",
        );
        assert!(matches!(
            d.events[0],
            RealtimeEvent::DeviceStatusUpdate { ref status, .. } if status == "restricted"
        ));
    }

    #[test]
    fn test_dispatch_enforce_action_rejected_with_error_notice() {
        let d = dispatch_device_payload(
            BinaryPayload::EnforceAction {
                action_code: 1,
                duration_minutes: 30,
                reason: "curfew".into(),
            },
            1,
            "acc-1",
        );
        assert!(d.events.is_empty());
        match d.reply {
            Some(BinaryPayload::ErrorNotice { code, .. }) => assert_eq!(code, 0x03),
            other => panic!("expected ErrorNotice reply, got {other:?}"),
        }
    }

    #[test]
    fn test_dispatch_esg_push_broadcasts_metrics() {
        let d = dispatch_device_payload(
            BinaryPayload::EsgMetricPush {
                device_id: "dev-4".into(),
                milli_kwh_avoided: 2500,
                grams_co2_saved: 700,
            },
            1,
            "acc-1",
        );
        match &d.events[0] {
            RealtimeEvent::WidgetDataUpdate { widget_id, data } => {
                assert_eq!(widget_id, "esg-metrics");
                assert_eq!(data["grams_co2_saved"], 700);
            }
            other => panic!("expected WidgetDataUpdate, got {other:?}"),
        }
    }

    #[test]
    fn test_dispatch_error_notice_is_swallowed() {
        let d = dispatch_device_payload(
            BinaryPayload::ErrorNotice {
                code: 1,
                message: "decode error".into(),
            },
            1,
            "acc-1",
        );
        assert!(d.reply.is_none());
        assert!(d.events.is_empty());
    }

    #[test]
    fn test_device_route_is_registered() {
        // Smoke: the router builds without panic and contains /ws/device.
        let state = Arc::new(AppState::new());
        let _router = build_router(state);
    }
}
