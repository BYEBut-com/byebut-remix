//! Modules - Core business logic for ByeBut platform (rust-sidecar-core)
//!
//! This module contains CORE business logic modules only:
//! - 5 Superpoderes: Intelligence Engine, Crypto Envelope, CO2 Tracker, Security Sentry, Energy Discovery
//! - Blind Relay (E2E encrypted synchronization)
//! - Wellness Engine (consolidated curfew, habits, fatigue)
//! - XP Calculator (gamification logic)
//! - Auth Engine (JWT authentication)
//! - Policy Validator (compliance enforcement)
//! - DRP Orchestrator (Disaster Recovery)
//! - ESG Reporting Engine (GRI, SASB, TCFD, ESRS)
//! - Nuclear IAEA Integration (7 modules)
//! - Blockchain L1 (Proof-of-Impact consensus)
//! - System Bridge (inter-service communication)
//! - Logging Engine (rotating file logs)

pub mod auth;
pub mod blind_relay;
pub mod blockchain_consensus;
pub mod blockchain_types;
pub mod co2_tracker;
pub mod common;
pub mod crypto_envelope;
pub mod drp_orchestrator;
pub mod energy_discovery_v2;
pub mod esg_reporting_engine;
pub mod intelligence_engine;
pub mod logging_engine;
pub mod policy_validator;
pub mod security_sentry;
pub mod system_bridge;
pub mod wellness_engine;
pub mod xp_calculator;

// ========== NUCLEAR IAEA INTEGRATION MODULES ==========
pub mod iaea_data_client;
pub mod iaea_knowledge_scraper;
pub mod nuclear_common;
pub mod nuclear_enhanced_climate_tracker;
pub mod nuclear_material_science;
pub mod nuclear_security_integration;
pub mod nuclear_water_intelligence;
