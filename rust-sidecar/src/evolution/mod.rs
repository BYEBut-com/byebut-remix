//! Evolution Layer
//!
//! This module provides auto-evolution capabilities for the system:
//! - Auto-Evolution Engine: System improves its own code
//! - Self-Healing: Automatic error recovery
//! - Continuous Improvement: Learning from patterns

pub mod auto_evolution;

pub use auto_evolution::{
    AutoEvolutionEngine, EvolutionOpportunity, EvolutionResult, EvolutionStatistics,
};
