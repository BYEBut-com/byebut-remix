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
pub mod bicc; // BICC (ByeBut Intelligent Compression Cache) - Patent Pending 2026-10-28
              // Meta-Orchestrator - Fusión de orchestrator, extraordinary_orchestrator, ai_orchestrator, nuclear_orchestrator, biological/recovery_orchestrator
#[deprecated(note = "Usar meta_orchestrator::AiPlugin en su lugar")]
pub mod agent_prompt_generator; // Generador de prompts maestros parametrizados para agentes externos (2026-11-06)
pub mod ai_orchestrator;
pub mod auth;
#[deprecated(note = "Usar meta_orchestrator::BiologicalRecoveryPlugin en su lugar")]
pub mod biological;
pub mod blind_relay;
pub mod blockchain; // ByeBut Chain L1 - Proof-of-Impact consensus engine
pub mod business_context;
pub mod meta_orchestrator;
pub mod strategic_risk_orchestrator; // Strategic Risk Orchestrator - Gestión de riesgos para proyectos deep tech (2026-11-03)
// CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
// → implementación real en rust-sidecar-core; shim de compatibilidad
pub mod co2_tracker;
pub mod code_clone_army;
pub mod common;
pub mod crypto_agility; // Pilar 1: Desacoplamiento y Agilidad Criptográfica (Anti-Burns)
pub mod value_anchor_index; // Pilar 4: Value Anchor Index (Anti-Frinkcoin)
pub mod content_generation_engine;
pub mod context_analyzer; // Motor de análisis de contexto para decisiones adaptativas
pub mod context_awareness_engine; // NEW: Chat-Build context tracking + AI chips (Unicorn Phase 2, 2026-10-20)
pub mod context_detection;
pub mod financial_sovereignty; // Sovereign Financial & Cap Table Engine
pub mod fusion; // Ultimate Fusion Engine - 10 fusiones revolucionarias (2026-11-02)
pub mod sentient_architect; // NEW: Arquitecto Consciente - Fusión divina (2026-10-20) // NEW: Ejército de Clones de Código - Fusión divina (2026-10-20). Consumidor vivo: landing_generator_v2.
                                                                                       // Fusión Divina restante (omniscient_tester, predictive_debugger,
                                                                                       // quantum_performance_optimizer, sentinel_security, central_nervous_system) → movida al crate
                                                                                       // `byebut-lab` (2026-11-13, Plan de Consolidación Fase 2): stores en memoria con deps de
                                                                                       // fusión fantasma, laboratorio explícito fuera del build de producción.
                                                                                       // Excepción 2026-11-13: quantum_speculative_engine es auto-contenido (solo serde/chrono)
                                                                                       // y se necesita en producción → vive AQUÍ y se expone vía /v1/quantum/speculative/*.
pub mod byebut_rag; // NEW: ByeBut RAG - Retrieval-Augmented Generation para código ByeBut (2026-10-21)
pub mod landing_asset_coordinator; // NEW: Landing Asset Coordinator - BSRE asset generation with cache (Unicorn Phase 3, 2026-10-20)
pub mod landing_composition_engine; // NEW: Landing Composition Engine - HTML/CSS/JS rendering (Unicorn Phase 3, 2026-11-03)
pub mod landing_copy_generator; // NEW: Landing Copy Generator - LLM-powered copywriting (Unicorn Phase 3, 2026-11-04)
pub mod landing_dpg_optimizer; // NEW: Landing DPG Optimizer - DPG + BSRE integration (Phase 2 - T4, 2026-11-03)
pub mod landing_generator;
pub mod landing_generator_v2; // NEW: Landing page spec generator from AppBlueprint (Unicorn Phase 3, 2026-10-20)
pub mod landing_learning_engine; // NEW: Landing Learning Engine - Engagement tracking & learning (Phase 2 - T5, 2026-11-03)
pub mod logging_engine;
pub mod ollama_client; // NEW: Ollama Client - CPU-only LLM (Mistral 7B Q4_K_M) - Innovación sin GPU (2026-10-21)
pub mod prediction_tracking; // NEW: Sistema de Tracking de Predicciones - MAE, RMSE, recalibración continua (2026-11-06)
pub mod prediction_validation_layer; // NEW: Capa de Validación de Predicciones - NO especulación, solo datos reales (2026-11-06)
pub mod presentation_agent; // NEW: Agente de Presentaciones "Messi Level" - Socio Fundador Local Cerrado (2026-10-21)
pub mod quantum_speculative_engine; // NEW: Logging engine con rotación de archivos (2026-10-19)
                                    // CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
                                    // → implementación real en rust-sidecar-core; shim de compatibilidad
pub mod crypto_envelope;
pub mod data_loss_prevention; // restaurado 2026-11-30: api/security.rs sí lo consume (DlpEngine/DlpPolicy, /dlp/validate-s3)
pub mod data_sovereignty;
pub mod decision_fabric;
pub mod dialogue_gate;
pub mod energy_discovery_v2; // Energy discovery system - core module
                             // pub mod extraordinary_orchestrator; // Fusionado en meta_orchestrator
pub mod fatigue_predictor;
pub mod general_knowledge;
// ========== CONSOLIDATED ENGINES (Wave 0-3 Consolidation) ==========
// Unified Knowledge Engine - Single source of truth for knowledge/RAG/synthesis (replaces: universal_knowledge_graph, hybrid_rag, knowledge_synthesizer, knowledge_ingester, local_knowledge)
pub mod unified_knowledge_engine;

// Unified Prediction Engine - Single source of truth for predictions (8 modules consolidated)
pub mod unified_prediction_engine;

// Uruguay Digital Legislative Protocol - Sistema disruptivo de gobierno digital
pub mod uruguay_digital_legislative_protocol;

// ========== CORE ENGINES ==========
pub mod imperial_intelligence_engine;
// CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
// → implementación real en rust-sidecar-core; shim de compatibilidad
pub mod intelligence_engine;
// intelligent_cache eliminado 2026-11-13 (duplicado; canónico BICC en shared-modules)
pub mod interactive_training_bot;
pub mod legal_compliance_engine;
pub mod market_research_engine;
pub mod meta_learning_engine; // Meta-Learning Engine - Fusión de learning_engine, neural_learning_bridge, roadmap_auto_learner, cross_agent_learning
pub mod neural_learning_types; // Tipos base para sistema de aprendizaje neural
pub mod training_orchestrator; // Training Orchestrator - Orquestador central de entrenamiento LLM de agentes (FASE 1-2, 2026-11-06)

// ========== KNOWLEDGE & PERSISTENCE ==========
pub mod hybrid_knowledge_storage; // Persistencia híbrida SQLite + Supabase sync
pub mod learning_queue; // Sistema de cola para procesamiento batch eficiente
pub mod learning_sqlite_storage; // Almacenamiento SQLite para learning insights
pub mod local_scraper; // Scraping local-first de docs y código
pub mod media_generation; // VideoCreator - Image & Video generation for marketing // ✅ RE-ENABLED (2026-10-14) - Compilation errors fixed
pub mod modality_ml_model; // Modelo ML para decisiones óptimas de modalidad
pub mod multi_product_pricing_engine;
pub mod multiverse_router;
pub mod plugin_marketplace;
pub mod policy_validator;
// post_quantum_lattice eliminado 2026-11-13 (duplicado; canónico en shared-modules)
pub mod cohesive_ecosystem;
pub mod prompt_loader;
pub mod proof_of_reserves; // NEW: Proof of Reserves - Merkle Tree para auditoría de custodia $BYE (2026-10-20)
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
pub mod typescript_analyzer; // TypeScript/React Analyzer for Next.js dashboard improvements
pub mod ui_generation; // Adaptive UI Component Library (AUG-MF) - UI-aware component generation
pub mod verifiable_credentials;
pub mod visualization_templates; // Visualization Template Engine for Data Viz generation
pub mod webauthn_engine;
pub mod wellness_engine; // Consolidated curfew_engine + habit_tracker
pub mod xp_calculator; // Quantum Speculative Reality Engine (Multiverse & Wormhole Router)

// ========== OPERACIONES Y SOSTENIBILIDAD (2026-10-01) ==========
pub mod drp_orchestrator; // Disaster Recovery & Test Recovery Orchestrator
pub mod ecosystem_fusion_engine;
pub mod error_pattern_database; // Error Pattern Database - Base de datos de errores conocidos y fixes
pub mod esg_reporting_engine; // ESG Reporting: GRI 305, SASB TC-SI, TCFD, ESRS E1 // Ecosystem Fusion: Wellbeing + Energy + Carbon + $BYE
pub mod rollback_manager; // Rollback Manager - Gestión automática de rollbacks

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
// CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
// pub mod web_search_bridge; // → rust_shared_modules::web_search::*

// Autonomous Agent Modules (Week 3 - 2026-09-28)
pub mod database_service; // Supabase persistence
pub mod search_processor; // SQLite cache and local Candle result ranking
pub mod task_health_monitor;
// CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
pub mod web_search_client; // Brave Search local-first (restaurado 2026-11-11; SearchResult vía rust_shared_modules)

// Autonomous Agent Modules (Week 4 - 2026-09-28)
pub mod batch_persistence; // Grouped database writes optimization
pub mod performance_metrics;
// redis_cache_service archivado en _attic/ (2026-12-01): redundante —
// web_search_client ya cachea resultados en SQLite vía search_processor.

// Autonomous Agent Modules (Week 5 - 2026-09-28)
pub mod goal_validator;
pub mod self_play_training; // Self-Play Training Mode - Aprendizaje proactivo continuo
pub mod timing_predictor; // Statistical execution duration forecasting // Goal validation for generated code

// Autonomous Agent Modules (Week 6 - 2026-09-28)
pub mod adaptive_batching;
pub mod alerting_engine; // Real-time anomaly notifications
pub mod anomaly_detector;
pub mod model_persistence; // Checkpoint & recovery for ML models // Dynamic batch sizing based on throughput

// ========== NUCLEAR IAEA INTEGRATION MODULES (2026-09-28) ==========
pub mod iaea_data_client; // Cliente de datos IAEA
pub mod iaea_knowledge_scraper; // IKS - IAEA Knowledge Scraper
pub mod nuclear_common; // Estructuras de datos nucleares comunes
pub mod nuclear_enhanced_climate_tracker; // NECT - Nuclear Enhanced Climate Tracker
pub mod nuclear_material_science; // NMS - Nuclear Material Science
                                  // pub mod nuclear_orchestrator; // Fusionado en meta_orchestrator::NuclearPlugin
pub mod nuclear_security_integration; // NSI - Nuclear Security Integration
pub mod nuclear_water_intelligence; // NWI - Nuclear Water Intelligence

// DeepSeek-V2 local inference through Candle.
pub mod deepseek_loader;

// Candle Mistral - Local inference without Ollama (Innovación Disruptiva 2026-11-02)
pub mod candle_mistral;

// ByeBut RAG Enhanced - RAG real con knowledge específico ByeBut (Innovación Disruptiva 2026-11-02)
pub mod byebut_rag_enhanced;

// CONSOLIDATED TO rust-shared-modules (Wave 3, Task 4.2-4.3)
// pub mod llm_adapter; // → rust_shared_modules::llm::*

// ========== COHESION LAYER (2026-10-16) ==========
// Interconnection modules that connect Swarm + Autonomous + Biological +
// Blockchain + Neural Learning + Code Generator + Hybrid RAG + Prediction +
// Extraordinary Orchestrator into a fully cohesive system.
pub mod cohesion_bridge;
pub mod multi_agent_capture;
pub mod sidecar_mesh; // Sidecar Mesh - Conexión entre todos los sidecars Rust (2026-11-03) // Captures events from ALL agents (Swarm, Autonomous, Biological, Blockchain)

// ========== RECOVERED ORPHAN MODULES (2026-11-11) ==========
// Files that existed on disk but were never declared. Wired back so they
// compile and are reachable. Several are DEPRECATED superseded versions kept
// for reference — prefer the consolidated engines noted per module.
pub mod ab_testing; // A/B testing coordination (distinct from ab_testing_engine)
pub mod autonomous_mode; // 100% local autonomous operation, zero egress
// curfew_engine eliminado 2026-11-18 (DEPRECATED, cero imports —
// CurfewEngine vivo vive en wellness_engine; ver AGENTS.md addendum)
pub mod event_sourcing; // Immutable event log / audit trail
                        // hybrid_rag_promlines eliminado 2026-11-13 (residual sin consumidores; HybridRAG vive en unified_knowledge_engine)
pub mod orchestrator; // User Flow Orchestrator (landing→signup→onboarding→dashboard)
                      // physics_simulation + smart_cache eliminados 2026-11-13 (sin consumidores; BICC canónico en shared-modules)
pub mod rule_engine; // DEPRECATED → prefer intelligence_engine (AST rule evaluator + DPI)
                     // smart_cache eliminado 2026-11-13 (duplicado; BICC canónico en shared-modules)
pub mod webhook_system; // Centralized webhook dispatcher

// Legacy modules removed - use consolidated versions:
// - curfew_engine + habit_tracker → wellness_engine
// - local_ai + rule_engine → intelligence_engine
// - layer2_token_engine → blockchain::layer1_token_engine
// - co2_tracker → crate::modules::co2_tracker::*
// - crypto_envelope → rust_shared_modules::crypto::*
// - intelligence_engine → crate::modules::intelligence_engine::*
// - llm_adapter → rust_shared_modules::llm::*
// - web_search_bridge, web_search_client → rust_shared_modules::web_search::*
