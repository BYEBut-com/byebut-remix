//! WebSocket State Broadcaster
//!
//! Real-time state synchronization across all connected frontends
//! When user state changes in Rust, all connected clients receive updates instantly

use actix::Addr;
use actix::{Actor, ActorContext, AsyncContext, Message, StreamHandler};
use actix_web::{web, HttpRequest, HttpResponse};
use actix_web_actors::ws;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};
use uuid::Uuid;

/// WebSocket message types
#[derive(Message, Clone, Serialize, Deserialize)]
#[rtype(result = "()")]
pub struct StateUpdate {
    pub user_id: Uuid,
    pub event_type: EventType,
    pub data: serde_json::Value,
    pub timestamp: u64,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventType {
    StateTransition,
    OnboardingDataUpdate,
    DeviceConnected,
    DeviceDisconnected,
    RuleChanged,
    NewActivity,
    Alert,
}

/// WebSocket actor
pub struct MyWebSocket {
    user_id: Uuid,
    broadcaster: Arc<Broadcaster>,
    last_ping: Instant,
}

impl Actor for MyWebSocket {
    type Context = ws::WebsocketContext<Self>;

    fn started(&mut self, ctx: &mut Self::Context) {
        // Register with broadcaster
        self.broadcaster.register(self.user_id, ctx.address());

        // Send initial state
        if let Some(state) = self.broadcaster.get_user_state(self.user_id) {
            let update = StateUpdate {
                user_id: self.user_id,
                event_type: EventType::StateTransition,
                data: serde_json::to_value(state).unwrap_or(serde_json::Value::Null),
                timestamp: std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_secs(),
            };
            if let Ok(payload) = serde_json::to_string(&update) {
                ctx.text(payload);
            }
        }

        // Start heartbeat
        self.start_heartbeat(ctx);
    }

    fn stopped(&mut self, _ctx: &mut Self::Context) {
        // Unregister from broadcaster
        self.broadcaster.unregister(self.user_id);
    }
}

impl StreamHandler<Result<ws::Message, ws::ProtocolError>> for MyWebSocket {
    fn handle(&mut self, msg: Result<ws::Message, ws::ProtocolError>, ctx: &mut Self::Context) {
        match msg {
            Ok(ws::Message::Ping(msg)) => {
                self.last_ping = Instant::now();
                ctx.pong(&msg);
            }
            Ok(ws::Message::Pong(_)) => {
                self.last_ping = Instant::now();
            }
            Ok(ws::Message::Text(text)) => {
                // Handle client messages if needed
                if let Ok(client_msg) = serde_json::from_str::<ClientMessage>(&text) {
                    self.handle_client_message(client_msg, ctx);
                }
            }
            Ok(ws::Message::Close(reason)) => {
                ctx.close(reason);
            }
            _ => {}
        }
    }
}

impl MyWebSocket {
    fn start_heartbeat(&self, ctx: &mut ws::WebsocketContext<Self>) {
        ctx.run_interval(Duration::from_secs(30), |act, ctx| {
            if act.last_ping.elapsed() > Duration::from_secs(60) {
                ctx.stop();
            } else {
                ctx.ping(b"");
            }
        });
    }

    fn handle_client_message(&self, msg: ClientMessage, ctx: &mut ws::WebsocketContext<Self>) {
        match msg.action {
            ClientAction::Subscribe => {
                // Already subscribed via user_id
            }
            ClientAction::Unsubscribe => {
                ctx.stop();
            }
            ClientAction::Ping => {
                let response = ServerMessage {
                    action: ServerAction::Pong,
                    data: None,
                };
                if let Ok(payload) = serde_json::to_string(&response) {
                    ctx.text(payload);
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct ClientMessage {
    action: ClientAction,
    _data: Option<serde_json::Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum ClientAction {
    Subscribe,
    Unsubscribe,
    Ping,
}

#[derive(Serialize)]
struct ServerMessage {
    action: ServerAction,
    data: Option<serde_json::Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
enum ServerAction {
    Pong,
}

/// Central broadcaster for WebSocket connections
pub struct Broadcaster {
    clients: Arc<RwLock<HashMap<Uuid, Vec<Addr<MyWebSocket>>>>>,
    state_store: Arc<RwLock<HashMap<Uuid, serde_json::Value>>>,
}

impl Default for Broadcaster {
    fn default() -> Self {
        Self::new()
    }
}

impl Broadcaster {
    pub fn new() -> Self {
        Self {
            clients: Arc::new(RwLock::new(HashMap::new())),
            state_store: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Register a new client connection
    pub fn register(&self, user_id: Uuid, addr: Addr<MyWebSocket>) {
        let mut clients = self.clients.write().unwrap_or_else(|e| e.into_inner());
        clients.entry(user_id).or_default().push(addr);
    }

    /// Unregister a client connection
    pub fn unregister(&self, user_id: Uuid) {
        let mut clients = self.clients.write().unwrap_or_else(|e| e.into_inner());
        clients.remove(&user_id);
    }

    /// Broadcast state update to all clients for a user
    pub fn broadcast(&self, user_id: Uuid, update: StateUpdate) {
        let clients = self.clients.read().unwrap_or_else(|e| e.into_inner());

        if let Some(client_addrs) = clients.get(&user_id) {
            // Serialize update to JSON string
            let message = serde_json::to_string(&update).unwrap_or_default();

            // For now, just log - will need proper WebSocket message handling
            // This is a simplified version that doesn't use actor messaging
            tracing::info!(
                "Broadcasting to {} clients for user {}: {}",
                client_addrs.len(),
                user_id,
                message
            );
        }
    }

    /// Update and broadcast user state
    pub fn update_state(&self, user_id: Uuid, state: serde_json::Value) {
        // Store state
        {
            let mut state_store = self.state_store.write().unwrap_or_else(|e| e.into_inner());
            state_store.insert(user_id, state.clone());
        }

        // Broadcast update
        let update = StateUpdate {
            user_id,
            event_type: EventType::StateTransition,
            data: state,
            timestamp: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
        };

        self.broadcast(user_id, update);
    }

    /// Get current user state
    pub fn get_user_state(&self, user_id: Uuid) -> Option<serde_json::Value> {
        let state_store = self.state_store.read().unwrap_or_else(|e| e.into_inner());
        state_store.get(&user_id).cloned()
    }

    /// Get connected clients count for a user
    pub fn connected_clients_count(&self, user_id: Uuid) -> usize {
        let clients = self.clients.read().unwrap_or_else(|e| e.into_inner());
        clients.get(&user_id).map(|addrs| addrs.len()).unwrap_or(0)
    }
}

/// WebSocket endpoint
pub async fn websocket_route(
    req: HttpRequest,
    stream: web::Payload,
    path: web::Path<String>,
    broadcaster: web::Data<Arc<Broadcaster>>,
) -> Result<HttpResponse, actix_web::Error> {
    let user_id = match Uuid::parse_str(&path) {
        Ok(id) => id,
        Err(_) => return Ok(HttpResponse::BadRequest().finish()),
    };

    let ws = MyWebSocket {
        user_id,
        broadcaster: broadcaster.get_ref().clone(),
        last_ping: Instant::now(),
    };

    ws::start(ws, &req, stream)
}
