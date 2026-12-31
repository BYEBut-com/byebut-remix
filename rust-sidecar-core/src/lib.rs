//! BYEBUT PROPRIETARY - TRADE SECRET
//! Copyright (c) 2026 ByeBut. All rights reserved.
//! Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Sidecar Core - Essential Business Logic
//!
//! This library provides CORE functionality for ByeBut platform:
//! - 5 Superpoderes: Intelligence Engine, Crypto Envelope, CO2 Tracker, Security Sentry, Energy Discovery
//! - Blind Relay (E2E encrypted synchronization)
//! - Wellness Engine (curfew, habits, fatigue)
//! - XP Calculator (gamification logic)
//! - Auth Engine (JWT authentication)
//! - Policy Validator (compliance enforcement)
//! - DRP Orchestrator (Disaster Recovery)
//! - ESG Reporting Engine (GRI, SASB, TCFD, ESRS)
//! - Nuclear IAEA Integration (7 modules)
//! - Service Bridge (inter-service communication)
//! - SWARM_HARNESS (agent gatekeeping and traceability)
//!
//! ## Wave 4 Task 6.1: Meta-Orchestrator Integration
//!
//! The Meta-Orchestrator from `rust-shared-modules` provides unified orchestration:
//! - **UserFlowOrchestrator**: Onboarding and user state management
//! - **ExtraordinaryOrchestrator**: Autonomous execution without human intervention
//! - **AIOrchestrator**: Unified AI intelligence motor
//! - **NuclearOrchestrator**: IAEA coordination and compliance
//! - **BiologicalRecoveryOrchestrator**: Auto-recovery and self-healing
//!
//! The orchestrator is initialized in `main.rs` with `MetaOrchestrator::with_all_plugins().await`
//! and registered as App data for all HTTP handlers to access orchestration capabilities.

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
#![cfg_attr(
    test,
    allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)
)]

pub mod api;
pub mod compliance;
pub mod error;
pub mod modules;
pub mod services;
pub mod telemetry;

// SWARM_HARNESS integration
pub use swarm_harness;
pub mod swarm_integration;

// Re-export key modules for easier access
pub use modules::blind_relay;
pub use modules::co2_tracker;
pub use modules::crypto_envelope;
pub use modules::drp_orchestrator;
pub use modules::energy_discovery_v2;
pub use modules::esg_reporting_engine;
pub use modules::intelligence_engine;
pub use modules::logging_engine;
pub use modules::policy_validator;
pub use modules::resilient_wal;
pub use modules::security_sentry;
pub use modules::system_bridge;
pub use modules::wellness_engine;
pub use modules::xp_calculator;

// Nuclear IAEA modules
pub use modules::iaea_data_client;
pub use modules::iaea_knowledge_scraper;
pub use modules::nuclear_common;
pub use modules::nuclear_enhanced_climate_tracker;
pub use modules::nuclear_material_science;
pub use modules::nuclear_security_integration;
pub use modules::nuclear_water_intelligence;

// Service Bridge
pub use services::{ServiceBridge, ServiceBridgeError, ServiceHealth, ServiceRegistry};

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Initialize logging with default configuration
pub fn init_logging() {
    crate::modules::logging_engine::init_global_logging("logs");
}

pub mod launch_orchestrator;
pub mod staging_validator;
