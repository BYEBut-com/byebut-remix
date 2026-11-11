//! BYEBUT PROPRIETARY - TRADE SECRET
//! Copyright (c) 2026 ByeBut. All rights reserved.
//! Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - registry of 41 agent names and autonomous multi-engine orchestration.
//!
//! This service provides autonomous development capabilities:
//! - 6 Innovation Engines Integration (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)
//! - MultiAgentOrchestrator for autonomous execution
//! - Predefined Multi-Engine Pipelines (Code Quality, Auto-Repair, CI/CD)
//! - Learning Loop & Feedback System

pub mod agents;
pub mod cache;
pub mod calibration_monitor;
pub mod carbon;
pub mod error;
pub mod learning;
pub mod modules;
pub mod pipelines;
pub mod services;
pub mod subagents;
pub mod swarm_health;
pub mod swarm_metrics;
pub mod training;

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
