//! SwarmAgent Trait
//!
//! Contract implemented by every specialized agent in the swarm.
//! All methods use explicit `Pin<Box<dyn Future>>` return types for full
//! object-safety across Rust editions without requiring the `async-trait` crate.

use super::types::{AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, SwarmMessage};
use std::future::Future;
use std::pin::Pin;

pub trait SwarmAgent: Send + Sync {
    /// Return the role of this agent
    fn role(&self) -> AgentRole;

    /// Process an incoming message and optionally produce an autonomous decision.
    ///
    /// Agents should not check `autonomy_level` themselves. The Orchestrator
    /// gates execution before calling this method based on the current level.
    fn handle_message<'a>(
        &'a self,
        msg: &'a SwarmMessage,
    ) -> Pin<Box<dyn Future<Output = Option<AgentDecision>> + Send + 'a>>;

    /// Reflect on past decisions to adjust internal thresholds (Self-learning loop).
    fn reflect<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>>;

    /// Return current status information for inspection.
    fn status<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>>;

    /// Called by the Orchestrator when the global autonomy level changes.
    ///
    /// Agents can use this to adjust internal behaviour (e.g. suppress verbose
    /// logging in Off mode). Default implementation is a no-op so existing agents
    /// do not need to be modified.
    fn autonomy_level_changed<'a>(
        &'a self,
        _new_level: AutonomyLevel,
    ) -> Pin<Box<dyn Future<Output = ()> + Send + 'a>> {
        Box::pin(async move {})
    }
}
