//! Services Module - Inter-Service Communication
//!
//! Este módulo provee la infraestructura para que los microservicios de Rust
//! se comuniquen entre sí de forma cohesiva.

pub mod service_bridge;

pub use service_bridge::{ServiceBridge, ServiceBridgeError, ServiceHealth, ServiceRegistry};
