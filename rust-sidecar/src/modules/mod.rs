//! Modules - Core business logic for ByeBut platform
//!
//! This module contains the primary business logic modules:
//! - Blind Relay (E2E encrypted synchronization)
//! - Wellness Engine (consolidated curfew, habits, fatigue)
//! - Intelligence Engine (consolidated local AI + rule engine)
//! - XP Calculator (gamification logic)
//! - CO2 Tracker (environmental impact calculations)
//! - Policy Validator (compliance enforcement)
//! - Crypto Envelope (Zero-Knowledge encryption)
//! - Layer 2 Token Engine (custom $BYE token L2)
//!
//! REFACTORING NOTE: Modules have been consolidated to reduce complexity:
//! - curfew_engine + habit_tracker → wellness_engine (COMPLETED)
//! - local_ai + rule_engine → intelligence_engine (COMPLETED)
//! - Reduced from 50+ modules to ~30 core modules

pub mod blind_relay;
pub mod wellness_engine; // Consolidated curfew_engine + habit_tracker
pub mod intelligence_engine; // Consolidated local_ai + rule_engine
pub mod xp_calculator;
pub mod co2_tracker;
pub mod policy_validator;
pub mod ab_testing_engine;
pub mod sentiment_analyzer;
pub mod context_detection;
pub mod crypto_envelope;
pub mod dialogue_gate;
pub mod system_prompts;
pub mod marketing_agent;
pub mod hybrid_rag;
pub mod hybrid_rag_prompts;
pub mod hybrid_rag_metrics;
pub mod layer2_token_engine;
pub mod fatigue_predictor;
pub mod prompt_loader;
pub mod local_knowledge;
pub mod knowledge_ingester;
pub mod knowledge_synthesizer;
pub mod common;
pub mod system_bridge;
pub mod auth;
pub mod webauthn_engine;
pub mod verifiable_credentials;
pub mod data_sovereignty;
pub mod data_loss_prevention;
pub mod orchestrator;
pub mod multi_product_pricing_engine;
pub mod tenant_router;
pub mod imperial_intelligence_engine;
pub mod market_research_engine;
pub mod prediction_engine;
pub mod legal_compliance_engine;
pub mod security_middleware;
pub mod swarm_mesh;
pub mod biological;
pub mod content_generation_engine;
pub mod technology_fusion_engine;
pub mod decision_fabric;
pub mod intelligent_cache;
pub mod scientific_calculator;

// Autonomous Development Modules
pub mod web_browser;
pub mod file_system;
pub mod git_operations;
pub mod command_executor;
pub mod code_generator;
pub mod debugger;
pub mod iterative_refinement;
pub mod websocket_broadcaster;
pub mod learning_engine;
pub mod scrapping_engine;
pub mod training_engine;
pub mod lexicon_updater;
pub mod feedback_system;

// Documentation Automation Modules
pub mod documentation_generator;
pub mod state_tracker;
pub mod file_organizer;

// Legacy modules (deprecated, use consolidated versions above)
// These are kept for backward compatibility during migration
#[deprecated(note = "Use wellness_engine instead")]
pub mod curfew_engine;
#[deprecated(note = "Use wellness_engine instead")]
pub mod habit_tracker;
#[deprecated(note = "Use intelligence_engine instead")]
pub mod local_ai;
#[deprecated(note = "Use intelligence_engine instead")]
pub mod rule_engine;
