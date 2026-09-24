//! API endpoints for ByeBut sidecar
//! 
//! This module contains all REST API endpoints organized by domain
//! 
//! REFACTORING NOTE: API patterns have been standardized to reduce complexity
//! - Unified response schemas across all endpoints
//! - Common middleware for auth, validation, error handling
//! - Consistent error codes and HTTP status codes

pub mod agent;
pub mod agent_learning;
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

// Common API utilities
pub mod common {
    pub mod response;
    pub mod middleware;
    pub mod validation;
}
