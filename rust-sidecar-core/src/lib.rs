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
pub use modules::auth::AuthEngine;
pub use modules::blind_relay;
pub use modules::co2_tracker;
pub use modules::crypto_envelope;
pub use modules::drp_orchestrator;
pub use modules::energy_discovery_v2;
pub use modules::esg_reporting_engine;
pub use modules::intelligence_engine;
pub use modules::logging_engine;
pub use modules::policy_validator;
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
