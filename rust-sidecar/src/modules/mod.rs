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
pub mod energy_discovery_v2; // Energy discovery system - core module
pub mod xp_calculator;
pub mod co2_tracker;
pub mod policy_validator;
pub mod extraordinary_orchestrator; // Sistema de orquestación extraordinaria sin humano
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
pub mod media_generation; // VideoCreator - Image & Video generation for marketing
pub mod tenant_router;
pub mod imperial_intelligence_engine;
pub mod market_research_engine;
pub mod prediction_engine;
pub mod business_context;
pub mod general_knowledge;
pub mod prediction_learning;
pub mod domain_prediction_engines;
pub mod prediction_metrics;
pub mod prediction_orchestrator;
pub mod legal_compliance_engine;
pub mod security_middleware;
pub mod security_sentry;  // Sovereign Guardian with Kill-Switch & Path Auditing
pub mod swarm_mesh;
pub mod biological;
pub mod post_quantum_lattice;
pub mod content_generation_engine;
pub mod technology_fusion_engine;
pub mod sustainable_materials;
pub mod decision_fabric;
pub mod intelligent_cache;
pub mod scientific_calculator;

// ========== OPERACIONES Y SOSTENIBILIDAD (2026-10-01) ==========
pub mod drp_orchestrator;     // Disaster Recovery & Test Recovery Orchestrator
pub mod esg_reporting_engine; // ESG Reporting: GRI 305, SASB TC-SI, TCFD, ESRS E1

// 5 New Apps (2026-09-26)
pub mod cache_manager; // Intelligent cache with eviction policies
pub mod perf_profiler; // Performance profiling and analysis
pub mod metrics_dashboard; // Real-time metrics aggregation
pub mod task_executor; // Autonomous task execution
pub mod document_analyzer; // Document analysis and extraction
pub mod telemetry; // OpenTelemetry distributed tracing

// Autonomous Development Modules
pub mod web_browser;
pub mod file_system;
pub mod git_operations;
pub mod command_executor;
pub mod code_generator;
pub mod debugger;
pub mod iterative_refinement;
pub mod websocket_broadcaster;
pub mod scrapping_engine;
pub mod training_engine;
pub mod lexicon_updater;
pub mod feedback_system;

// Documentation Automation Modules
pub mod documentation_generator;
// pub mod activation_report_generator; // Fusionado: PredictionEngine + Subagents + DocumentationGenerator - TEMPORALMENTE DESACTIVADO POR ERRORES DE COMPILACIÓN
pub mod state_tracker;
pub mod file_organizer;

// Generator Modules (2026-10-06)
pub mod code_quality;
pub mod security_scanner;
pub mod docker_generator;
pub mod cicd_generator;
pub mod test_generator;
pub mod logging_generator;

// ========== AUTOMATION SYSTEM (2026-10-06) ==========
pub mod console_alert_system;   // Colored console alerts with severity levels
pub mod automation_config;      // Centralized automation configuration
pub mod dead_code_detector;     // Dead code detection for quality scanning
pub mod git_hook;               // Git pre-push hook for CI/CD validation
pub mod health_monitor;         // Real-time health monitoring for deployments

// Autonomous Agent Modules (Week 1 - 2026-09-28)
pub mod anticipation;    // Predictive risk detection engine
pub mod investigation;   // Code inspection & web search engine

// Autonomous Agent Modules (Week 2 - 2026-09-28)
pub mod web_search_bridge;  // Web search with LRU cache (mock mode Week 2)
pub mod executor;           // 7-step workflow orchestrator

// Autonomous Agent Modules (Week 3 - 2026-09-28)
pub mod database_service;     // Supabase persistence
pub mod web_search_client;    // Brave Search API integration
pub mod task_health_monitor;  // Background task management

// Autonomous Agent Modules (Week 4 - 2026-09-28)
pub mod redis_cache_service;  // Redis caching for web search results
pub mod batch_persistence;    // Grouped database writes optimization
pub mod performance_metrics;  // Execution instrumentation & metrics

// Autonomous Agent Modules (Week 5 - 2026-09-28)
pub mod timing_predictor;     // Statistical execution duration forecasting
pub mod anomaly_detector;     // Z-score based outlier detection
pub mod learning_engine;      // Feedback loop & model updates
pub mod goal_validator;       // Goal validation for generated code

// Autonomous Agent Modules (Week 6 - 2026-09-28)
pub mod model_persistence;    // Checkpoint & recovery for ML models
pub mod alerting_engine;      // Real-time anomaly notifications
pub mod adaptive_batching;    // Dynamic batch sizing based on throughput

// ========== NUCLEAR IAEA INTEGRATION MODULES (2026-09-28) ==========
pub mod nuclear_common;               // Estructuras de datos nucleares comunes
pub mod iaea_data_client;             // Cliente de datos IAEA
pub mod nuclear_enhanced_climate_tracker;  // NECT - Nuclear Enhanced Climate Tracker
pub mod nuclear_water_intelligence;   // NWI - Nuclear Water Intelligence
pub mod nuclear_material_science;     // NMS - Nuclear Material Science
pub mod nuclear_security_integration; // NSI - Nuclear Security Integration
pub mod iaea_knowledge_scraper;       // IKS - IAEA Knowledge Scraper
pub mod nuclear_orchestrator;        // NO - Nuclear Orchestrator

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

