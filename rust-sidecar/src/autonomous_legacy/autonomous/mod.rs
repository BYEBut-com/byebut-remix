//! Autonomous development modules recovered from git stash@{0} (2026-09-23).
//!
//! These files were never wired into a `mod.rs` at recovery time (orphan WIP).
//! Flat re-exports mirror the structure the orchestrator expects; cognitive
//! engines are re-exported from the current `crate::autonomous` module.

pub mod app_generator;
pub mod app_generator_demo;
pub mod autonomous_development_orchestrator;
pub mod build_system;
pub mod code_generator;
pub mod code_graph;
pub mod code_parser;
pub mod command_executor;
pub mod debugger;
pub mod deep_search_engine;
pub mod dependency_manager;
pub mod fast_syntax_checker;
pub mod file_operations;
pub mod git_operations;
pub mod historical_analyzer;
pub mod natural_language_processor;
pub mod test_runner;

// Flat re-exports of development engines (orchestrator imports these unqualified)
pub use build_system::*;
pub use code_generator::*;
pub use code_graph::*;
pub use code_parser::*;
pub use command_executor::*;
pub use debugger::*;
pub use deep_search_engine::*;
pub use dependency_manager::*;
pub use file_operations::*;
pub use git_operations::*;
pub use historical_analyzer::*;
pub use natural_language_processor::*;
pub use test_runner::*;

// Cognitive engines live in the current `crate::autonomous` module
pub use crate::autonomous::{
    AutonomousExecutor, DecisionEngine, LongTermMemory, MetaLearningConfig, MetaLearningEngine,
    ReflectionConfig, SelfReflectionEngine, ToTConfig, TreeOfThoughtEngine,
};
pub use crate::autonomous::tool_composition;
