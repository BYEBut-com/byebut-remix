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

pub mod ab_testing_engine;
pub mod auth;
pub mod biological;
pub mod blind_relay;
pub mod blockchain; // ByeBut Chain L1 - Proof-of-Impact consensus engine
pub mod business_context;
pub mod co2_tracker;
pub mod common;
pub mod content_generation_engine;
pub mod context_analyzer; // Motor de análisis de contexto para decisiones adaptativas
pub mod context_detection;
pub mod crypto_envelope;
pub mod data_loss_prevention;
pub mod data_sovereignty;
pub mod decision_fabric;
pub mod dialogue_gate;
pub mod domain_prediction_engines;
pub mod energy_discovery_v2; // Energy discovery system - core module
pub mod extraordinary_orchestrator; // Sistema de orquestación extraordinaria sin humano
pub mod fatigue_predictor;
pub mod general_knowledge;
pub mod hybrid_rag;
pub mod hybrid_rag_metrics;
pub mod hybrid_rag_prompts;
pub mod imperial_intelligence_engine;
pub mod intelligence_engine; // Consolidated local_ai + rule_engine
pub mod intelligent_cache;
pub mod interactive_training_bot;
pub mod knowledge_ingester;
pub mod knowledge_synthesizer;
pub mod layer2_token_engine;
pub mod legal_compliance_engine;
pub mod local_knowledge;
pub mod market_research_engine;
pub mod multi_domain_prediction_engine; // Multi-domain predictions (Psychology, Sociology, Philosophy, etc.)
pub mod neural_learning_bridge; // Orquestador inteligente de aprendizaje multi-modal
pub mod neural_learning_types; // Tipos base para sistema de aprendizaje neural
pub mod prediction_optimizer; // Integración con Prediction Engine para optimización
                              // pub mod marketing_agent; // Marketing Agent (copywriting, campaigns, social media) // TEMPORARILY DISABLED: depends on media_generation
pub mod hybrid_knowledge_storage; // Persistencia híbrida SQLite + Supabase sync
pub mod learning_queue; // Sistema de cola para procesamiento batch eficiente
pub mod learning_sqlite_storage; // Almacenamiento SQLite para learning insights
pub mod local_scraper; // Scraping local-first de docs y código
pub mod media_generation; // VideoCreator - Image & Video generation for marketing // ✅ RE-ENABLED (2026-10-14) - Compilation errors fixed
pub mod modality_ml_model; // Modelo ML para decisiones óptimas de modalidad
pub mod multi_product_pricing_engine;
pub mod multiverse_router;
pub mod orchestrator;
pub mod policy_validator;
pub mod post_quantum_lattice;
pub mod prediction_engine;
pub mod prediction_learning;
pub mod prediction_metrics;
pub mod prediction_orchestrator;
pub mod prompt_loader;
pub mod roadmap_auto_learner; // Motor de aprendizaje especializado en roadmaps
pub mod scientific_calculator;
pub mod security_middleware;
pub mod security_sentry; // Sovereign Guardian with Kill-Switch & Path Auditing
pub mod sentiment_analyzer;
pub mod sustainable_materials;
pub mod swarm_mesh;
pub mod system_bridge;
pub mod system_prompts;
pub mod technology_fusion_engine;
pub mod tenant_router;
pub mod verifiable_credentials;
pub mod webauthn_engine;
pub mod wellness_engine; // Consolidated curfew_engine + habit_tracker
pub mod xp_calculator; // Quantum Speculative Reality Engine (Multiverse & Wormhole Router)

// ========== OPERACIONES Y SOSTENIBILIDAD (2026-10-01) ==========
pub mod drp_orchestrator; // Disaster Recovery & Test Recovery Orchestrator
pub mod ecosystem_fusion_engine;
pub mod esg_reporting_engine; // ESG Reporting: GRI 305, SASB TC-SI, TCFD, ESRS E1 // Ecosystem Fusion: Wellbeing + Energy + Carbon + $BYE

// 5 New Apps (2026-09-26)
pub mod cache_manager; // Intelligent cache with eviction policies
pub mod document_analyzer; // Document analysis and extraction
pub mod metrics_dashboard; // Real-time metrics aggregation
pub mod perf_profiler; // Performance profiling and analysis
pub mod task_executor; // Autonomous task execution
pub mod telemetry; // OpenTelemetry distributed tracing

// Autonomous Development Modules
pub mod code_generator;
pub mod code_generator_offline; // Offline Code Synthesis (ACS)
pub mod command_executor;
pub mod debugger;
pub mod feedback_system;
pub mod file_system;
pub mod git_operations;
pub mod iterative_refinement;
pub mod lexicon_updater;
pub mod scrapping_engine;
pub mod training_engine;
pub mod web_browser;
pub mod websocket_broadcaster;

// Documentation Automation Modules
pub mod activation_report_generator; // Fusionado: PredictionEngine + Subagents + DocumentationGenerator
pub mod documentation_generator;
pub mod file_organizer;
pub mod state_tracker;

// Generator Modules (2026-10-06)
pub mod cicd_generator;
pub mod code_quality;
pub mod docker_generator;
pub mod logging_generator;
pub mod security_scanner;
pub mod test_generator;

// ========== AUTOMATION SYSTEM (2026-10-06) ==========
pub mod automation_config; // Centralized automation configuration
pub mod console_alert_system; // Colored console alerts with severity levels
pub mod dead_code_detector; // Dead code detection for quality scanning
pub mod feature_flags;
pub mod git_hook; // Git pre-push hook for CI/CD validation
pub mod health_monitor; // Real-time health monitoring for deployments // Feature flags system for safe rollouts (2026-10-10)

// Autonomous Agent Modules (Week 1 - 2026-09-28)
pub mod anticipation; // Predictive risk detection engine
pub mod investigation; // Code inspection & web search engine

// Autonomous Agent Modules (Week 2 - 2026-09-28)
pub mod executor;
pub mod web_search_bridge; // Web search with LRU cache (mock mode Week 2) // 7-step workflow orchestrator

// Autonomous Agent Modules (Week 3 - 2026-09-28)
pub mod database_service; // Supabase persistence
pub mod search_processor; // SQLite cache and local Candle result ranking
pub mod task_health_monitor;
pub mod web_search_client; // Brave Search API integration // Background task management

// Autonomous Agent Modules (Week 4 - 2026-09-28)
pub mod batch_persistence; // Grouped database writes optimization
pub mod performance_metrics;
pub mod redis_cache_service; // Redis caching for web search results // Execution instrumentation & metrics

// Autonomous Agent Modules (Week 5 - 2026-09-28)
pub mod anomaly_detector; // Z-score based outlier detection
pub mod goal_validator;
pub mod learning_engine; // Feedback loop & model updates
pub mod timing_predictor; // Statistical execution duration forecasting // Goal validation for generated code

// Autonomous Agent Modules (Week 6 - 2026-09-28)
pub mod adaptive_batching;
pub mod alerting_engine; // Real-time anomaly notifications
pub mod model_persistence; // Checkpoint & recovery for ML models // Dynamic batch sizing based on throughput

// ========== NUCLEAR IAEA INTEGRATION MODULES (2026-09-28) ==========
pub mod iaea_data_client; // Cliente de datos IAEA
pub mod iaea_knowledge_scraper; // IKS - IAEA Knowledge Scraper
pub mod nuclear_common; // Estructuras de datos nucleares comunes
pub mod nuclear_enhanced_climate_tracker; // NECT - Nuclear Enhanced Climate Tracker
pub mod nuclear_material_science; // NMS - Nuclear Material Science
pub mod nuclear_orchestrator;
pub mod nuclear_security_integration; // NSI - Nuclear Security Integration
pub mod nuclear_water_intelligence; // NWI - Nuclear Water Intelligence // NO - Nuclear Orchestrator

// DeepSeek-V2 local inference through Candle.
pub mod deepseek_loader;

// ========== COHESION LAYER (2026-10-16) ==========
// Interconnection modules that connect Swarm + Autonomous + Biological +
// Blockchain + Neural Learning + Code Generator + Hybrid RAG + Prediction +
// Extraordinary Orchestrator into a fully cohesive system.
pub mod cohesion_bridge;
pub mod cross_agent_learning; // Cross-domain learning transfer between all agent layers
pub mod multi_agent_capture; // Captures events from ALL agents (Swarm, Autonomous, Biological, Blockchain)
pub mod universal_knowledge_graph; // In-memory knowledge graph fed by all agents // Bidirectional connections: Swarm↔Autonomous, Biological↔Autonomous, Blockchain↔Swarm, CodeGen↔KG, RAG↔KG, Orchestrator↔All, Learning↔All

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
