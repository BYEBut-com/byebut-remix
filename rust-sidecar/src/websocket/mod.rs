//! WebSocket module for real-time communication with React frontend
//!
//! This module handles:
//! - WebSocket server implementation (Axum — task 3.21, and legacy actix server)
//! - Message protocol and serialization
//! - Connection management
//! - Broadcasting to multiple clients per account_id
//! - Authentication and authorization
//! - Real-time event handlers (task 3.22: DeviceStatusUpdate, CarbonUpdate, ChallengeProgress, NFTPurchased)

pub mod auth; // Device JWT claims (recovered 2026-11-11)
pub mod binary_protocol;
pub mod event_handlers;
pub mod handler;
pub mod protocol;
pub mod server;

/// Axum-based WebSocket server for ByeBut dashboard real-time events.
/// Exposes GET /ws and POST /broadcast.
/// See `axum_server::build_router()` for setup.
pub mod axum_server;

/// Landing page WebSocket handler for public metrics
pub mod landing_handler;

pub use binary_protocol::{BinaryOpcode, BinaryPayload, BinaryProtocol};
pub use event_handlers::{
    handle_carbon_update, handle_challenge_progress, handle_device_status_update,
    handle_nft_purchased,
};
pub use handler::handle_websocket_message;
pub use landing_handler::{GamificationPreview, LandingHandler, LandingMetrics};
pub use protocol::{MessageType, WebSocketMessage};
