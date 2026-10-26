//! BYEBUT PROPRIETARY - TRADE SECRET
//! Copyright (c) 2026 ByeBut. All rights reserved.
//! Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - registry of 41 agent names; execution is not integrated.
//!
//! This service provides autonomous development capabilities:
//! - 41 advertised agent names (code generation, testing, security, predictions, etc.)
//! - Agent registry and mesh networking
//! - Task routing and orchestration
//! - Performance monitoring
//! - Integration with other services via Service Bridge
//!
//! NOTE: MVP - Subagents will be integrated in Phase 2 when dependencies are resolved

pub mod error;
pub mod services;
pub mod subagents;

// Re-export key types (when subagents are integrated in Phase 2)
// pub use subagents::agent_registry::{AgentMetadata, AgentRegistry};
// pub use subagents::agent_mesh::AgentMesh;
// ... (all subagent re-exports will be added in Phase 2)

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
