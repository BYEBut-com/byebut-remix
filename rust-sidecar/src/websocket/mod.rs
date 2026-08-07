//! WebSocket module for real-time communication with React frontend
//! 
//! This module handles:
//! - WebSocket server implementation
//! - Message protocol and serialization
//! - Connection management
//! - Broadcasting to multiple clients
//! - Authentication and authorization

pub mod server;
pub mod protocol;
pub mod handler;

pub use protocol::{WebSocketMessage, MessageType};
pub use handler::handle_websocket_message;
