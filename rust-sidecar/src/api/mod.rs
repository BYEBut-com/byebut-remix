//! API endpoints for ByeBut sidecar
//!
//! This module contains all REST API endpoints organized by domain
//!
//! REFACTORING NOTE: API patterns have been standardized to reduce complexity
//! - Unified response schemas across all endpoints
//! - Common middleware for auth, validation, error handling
//! - Consistent error codes and HTTP status codes

pub mod ab_testing; // A/B Testing Engine API (2026-11-18 WIRE_IT)
pub mod agent;
pub mod agent_learning;
pub mod ai;
pub mod ai_orchestrator;
pub mod analysis; // SED analysis endpoint (P0.3)
pub mod architect; // NEW: Sentient Architect API - repo architecture graph, guardrails, docs (2026-11-13)
pub mod auth;
pub mod automation; // NEW: Automation Metrics API (2026-10-06)
pub mod autonomous; // NEW: Autonomous agent API (Week 1 - 2026-09-28)
pub mod biological_healing; // NEW: Biological Self-Healing System API (2026-10-13)
pub mod biomimesis; // NEW: Biomimesis Simulator API (2026-09-27)
pub mod blockchain_esg; // ESG on-chain API: carbon credits, impact verification, ZK, ESG reports (2026-11-11)
pub mod blockchain_l1; // Extended L1 API: swaps, marketplace, DHT, DAO, rollups, validators, bridges, staking, bounty, HSM, MPC, formal, solidity, SPV, SVM, genesis (2026-11-11)
pub mod bybotbot; // NEW: ByBotBot Autonomous Agent API (2026-09-30)
pub mod chat_build; // NEW: Chat-Build Integration (Unicorn Phase 1, 2026-10-20)
pub mod co2;
pub mod cohesion_test; // NEW: CohesionBridge Test & Validation API (2026-10-16)
pub mod collaboration; // Multi-user collaboration API (recovered 2026-11-11)
pub mod content_generation;
pub mod context;
pub mod crypto;
pub mod curfew;
pub mod dashboard;
pub mod data_products;
pub mod decision_fabric;
pub mod dialogue; // Internal dialogue API for brain agent (recovered 2026-11-11)
pub mod ecosystem_fusion; // NEW: Ecosystem Fusion Engine API (2026-10-23)
pub mod energy_discovery_v2; // CLEANED version
pub mod esg_drp; // NEW: ESG Reporting & DRP Orchestration API (2026-10-01)
pub mod evolution;
pub mod feature_flags; // Feature Flags API (2026-11-XX wiring: module existed sin consumidores)
pub mod financial_sovereignty; // Financial Sovereignty API: cap table, investment proposals, $BYE floor (2026-11-XX wiring)
pub mod generator_predictions; // NEW: Generator Predictions API (2026-10-06)
pub mod habits;
pub mod headless; // NEW: Headless app generation API - scaffold + proxy a GeneratorEngine (2026-11-13)
pub mod health;
pub mod health_summary; // NEW: Unified health summary endpoint (2026-10-10)
pub mod heartbeat;
pub mod imperial_intelligence;
pub mod integrity_audit;
pub mod interactive_training; // NEW: Interactive Training Bot API (2026-10-14)
pub mod knowledge_synthesizer;
pub mod landing;
pub mod landing_api; // NEW: Landing Generator API (Unicorn Phase 3, 2026-10-20)
pub mod landing_assets; // NEW: Landing Assets API with BSRE coordination (Unicorn Phase 3, 2026-10-20)
pub mod landing_composition; // NEW: Landing Composition API - HTML/CSS/JS rendering (Unicorn Phase 3, 2026-11-03)
pub mod landing_copy; // NEW: Landing Copy API - LLM-powered copywriting (Unicorn Phase 3, 2026-11-04)
pub mod landing_optimization; // NEW: Landing Optimization API - DPG, Learning, Copy (Phase 2 - T4/T5/T6, 2026-11-03)
pub mod notebook;
pub mod studio_generators; // Studio generators API: cicd/docker/logging/git-hook (2026-11-18 WIRE_IT)
pub mod tool_composition; // Tool Composition Engine API (2026-11-18 WIRE_IT: executors reales) // NEW: ByeBut Notebook API - research assistant local-first (2026-11-13)
                                                                                                // pub mod layer2_token; // DEPRECATED - use blockchain::layer1_token_engine instead
pub mod gif; // NEW: GIF Generator API (2026-10-29)
pub mod legal_compliance;
pub mod media; // NEW: Media Generation API - VideoCreator (2026-09-29) // RE-ENABLED 2026-11-XX: compiles clean after module restoration
pub mod mesh; // Sidecar Mesh observability: GET /api/v1/mesh/status (2026-11-XX wiring)
pub mod mirror; // NEW: Code Mirror API - self-reflection snapshots/diff/options (2026-11-12)
pub mod multi_product;
pub mod multiverse;
pub mod neural_media; // Neural Media Studio & Sovereign Engine API (2026-10-18)
pub mod onboarding;
pub mod orchestrator;
pub mod plugins;
pub mod policy;
pub mod predictions; // NEW: Prediction Feedback Loop API (Loop 1 - Cohesión/Disgregación/Intuición)
pub mod presentation; // Presentation Agent API: orchestrator, slides/speech, emotion, context memory (2026-11-11)
pub mod prometheus_metrics; // FIX 7: Prometheus metrics endpoint (GET /metrics)
pub mod proof_of_reserves; // NEW: Proof of Reserves API - Merkle Tree para auditoría de custodia $BYE (2026-10-20)
pub mod public_agent; // Public agent API - no auth required (recovered 2026-11-11)
pub mod quantum_swarm; // NEW: Quantum Swarm Copilot API (2026-10-13)
pub mod review_api; // NEW: Semantic Review API (2026-10-02)
pub mod rules;
pub mod scientific_calculator;
pub mod screen; // NEW: Screen capture streaming API (2026-09-30)
pub mod security;
pub mod services; // Service Bridge registry observability: GET /api/v1/services/registry (2026-11-XX wiring)
pub mod speech; // NEW: Speech-to-Text API - Whisper local (2026-09-30)
pub mod subagents; // NEW: Subagent Orchestrator API (2026-09-30)
pub mod sustainable_materials; // NEW: Geology & Graphene structural simulation
pub mod swarm;
pub mod swarm_mesh; // Swarm Mesh API: Ed25519 identity, peers, consensus, tasks (2026-11-XX wiring)
pub mod technology_fusion;
pub mod training; // NEW: Training Orchestrator API (Phase 1-2, 2026-11-06)
pub mod udlp; // Uruguay Digital Legislative Protocol API: predictions, PDI, MS/Google bridges, chain vote integrity (2026-11-11)
pub mod ui_generation; // NEW: Adaptive UI Component Library (AUG-MF) API (2026-10-20)
pub mod ui_optimization;
// pub mod unified; // REMOVED 2026-11-XX: stale placeholder stubs (all handlers
// returned canned {"message": "... endpoint"} JSON); real routes already mounted individually.
pub mod identity; // Sovereign Identity API (DIDs, selective disclosure, ZK-SSO, recovery, attestations) — 2026-12-04
pub mod verifiable_credentials;
pub mod visualization; // Knowledge graph visualization API (recovered 2026-11-11)
pub mod voice_pipeline;
pub mod webauthn;
pub mod xp; // Quantum Speculative Reality Engine (Multiverse & Wormhole Router) API

// ========== NUCLEAR IAEA INTEGRATION APIs (2026-09-28) ==========
pub mod iaea_knowledge; // IKS - IAEA Knowledge Scraper API
pub mod nuclear_base; // Base nuclear endpoints
pub mod nuclear_climate; // NECT - Nuclear Enhanced Climate Tracker API
pub mod nuclear_materials; // NMS - Nuclear Material Science API
pub mod nuclear_orchestration;
pub mod nuclear_security; // NSI - Nuclear Security Integration API
pub mod nuclear_water; // NWI - Nuclear Water Intelligence API // NO - Nuclear Orchestrator API

// API v1 modules (5 new apps)
pub mod v1;

// Common API utilities
pub mod common {
    pub mod middleware;
    pub mod response;
    pub mod validation;
}
