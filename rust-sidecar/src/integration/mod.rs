//! Integration Layer
//!
//! This module provides the bridge between knowledge systems and agent systems,
//! enabling autonomous agents to access project knowledge, code context, and
//! historical patterns for informed decision making.

pub mod knowledge_bridge;
pub mod unified_orchestrator;
pub mod communication_bus;
pub mod biological_defense;

pub use knowledge_bridge::{KnowledgeBridge, AgentType};
pub use unified_orchestrator::UnifiedOrchestrator;
pub use communication_bus::CommunicationBus;
pub use biological_defense::{MetaOrchestrator, DefenseStatus, ThreatLevel, DefenseAlert, DefenseStatistics};