//! Integration Layer
//!
//! This module provides the bridge between knowledge systems and agent systems,
//! enabling autonomous agents to access project knowledge, code context, and
//! historical patterns for informed decision making.

pub mod biological_defense;
pub mod communication_bus;
pub mod knowledge_bridge;
pub mod unified_orchestrator;

pub use biological_defense::{
    DefenseAlert, DefenseStatistics, DefenseStatus, MetaOrchestrator, ThreatLevel,
};
pub use communication_bus::CommunicationBus;
pub use knowledge_bridge::{AgentType, KnowledgeBridge};
pub use unified_orchestrator::UnifiedOrchestrator;
