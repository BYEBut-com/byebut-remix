//! API endpoints for ByeBut sidecar
//! 
//! This module contains all REST API endpoints organized by domain
//! 
//! REFACTORING NOTE: API patterns have been standardized to reduce complexity
//! - Unified response schemas across all endpoints
//! - Common middleware for auth, validation, error handling
//! - Consistent error codes and HTTP status codes

pub mod agent;
pub mod integrity_audit;
pub mod agent_learning;
pub mod energy_discovery_v2; // CLEANED version
pub mod auth;
pub mod co2;
pub mod context;
pub mod curfew;
pub mod habits;
pub mod health;
pub mod heartbeat;
pub mod policy;
pub mod swarm;
pub mod xp;
pub mod data_products;
pub mod ai;
pub mod crypto;
pub mod rules;
pub mod security;
pub mod landing;
pub mod evolution;
pub mod onboarding;
pub mod orchestrator;
pub mod unified;
pub mod multi_product;
pub mod imperial_intelligence;
pub mod legal_compliance;
pub mod content_generation;
pub mod technology_fusion;
pub mod layer2_token;
pub mod dashboard;
pub mod decision_fabric;
pub mod webauthn;
pub mod verifiable_credentials;
pub mod scientific_calculator;
pub mod ui_optimization;
pub mod autonomous;  // NEW: Autonomous agent API (Week 1 - 2026-09-28)
pub mod analysis;    // SED analysis endpoint (P0.3)
pub mod biomimesis;  // NEW: Biomimesis Simulator API (2026-09-27)
pub mod sustainable_materials; // NEW: Geology & Graphene structural simulation
pub mod media; // NEW: Media Generation API - VideoCreator (2026-09-29)
pub mod speech; // NEW: Speech-to-Text API - Whisper local (2026-09-30)
pub mod screen; // NEW: Screen capture streaming API (2026-09-30)
pub mod bybotbot; // NEW: ByBotBot Autonomous Agent API (2026-09-30)
pub mod subagents; // NEW: Subagent Orchestrator API (2026-09-30)
pub mod esg_drp;   // NEW: ESG Reporting & DRP Orchestration API (2026-10-01)
pub mod review_api; // NEW: Semantic Review API (2026-10-02)
pub mod generator_predictions; // NEW: Generator Predictions API (2026-10-06)
pub mod automation; // NEW: Automation Metrics API (2026-10-06)
pub mod predictions; // NEW: Prediction Feedback Loop API (Loop 1 - Cohesión/Disgregación/Intuición)

// ========== NUCLEAR IAEA INTEGRATION APIs (2026-09-28) ==========
pub mod nuclear_base;               // Base nuclear endpoints
pub mod nuclear_climate;            // NECT - Nuclear Enhanced Climate Tracker API
pub mod nuclear_water;              // NWI - Nuclear Water Intelligence API
pub mod nuclear_materials;          // NMS - Nuclear Material Science API
pub mod nuclear_security;           // NSI - Nuclear Security Integration API
pub mod iaea_knowledge;             // IKS - IAEA Knowledge Scraper API
pub mod nuclear_orchestration;      // NO - Nuclear Orchestrator API

// API v1 modules (5 new apps)
pub mod v1;

// Common API utilities
pub mod common {
    pub mod response;
    pub mod middleware;
    pub mod validation;
}
