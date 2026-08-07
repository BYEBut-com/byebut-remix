//! Autonomous Agent Swarm System – Iteration 2
//!
//! LocalFirst autonomous agent swarm for digital wellness, now with:
//! - `AutonomyLevel` control (Off / Shadow / Assisted / Full)
//! - LearningAgent: conservative threshold adjuster
//! - LocalFirst encrypted persistence (AES-256-GCM via `ring`)
//! - Full `tracing` instrumentation with correlation IDs
//! - High-quality decision explanations (human-readable, in Spanish)

pub mod agent;
pub mod agents;
pub mod circuit_breaker;
pub mod message_bus;
pub mod metrics;
pub mod orchestrator;
pub mod persistence;
pub mod types;
pub mod multi_agent_system;
pub mod database;
pub mod usage_data_repository;

pub use agent::SwarmAgent;
pub use circuit_breaker::{
    CircuitBreakerRegistry, CircuitBreakerConfig, CircuitState, CircuitBreakerStatus,
};
pub use message_bus::MessageBus;
pub use metrics::{SwarmMetricsSnapshot, SwarmMetricsTracker};
pub use orchestrator::SwarmOrchestrator;
pub use persistence::SwarmPersistenceStore;
pub use types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, CorrelationId,
    DecisionExplanation, LearnedThresholds, MessagePriority, SwarmMessage,
    SwarmMessagePayload,
};
pub use multi_agent_system::{
    SpecializedAgent, MultiAgentSystem, AgentRole as MultiAgentRole,
    AgentTask, TaskResult, CollaborationPattern, SystemStatus
};
pub use usage_data_repository::{UsageDataRepository, UsageData, DataSource};
