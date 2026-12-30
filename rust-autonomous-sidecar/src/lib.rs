//! BYEBUT PROPRIETARY - TRADE SECRET
//! Copyright (c) 2026 ByeBut. All rights reserved.
//! Unauthorized use, distribution, or modification is strictly prohibited.

//! Rust Autonomous Sidecar - registry of 41 agent names and autonomous multi-engine orchestration.
//!
//! This service provides autonomous development capabilities:
//! - 6 Innovation Engines Integration (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)
//! - MultiAgentOrchestrator for autonomous execution
//! - Predefined Multi-Engine Pipelines (Code Quality, Auto-Repair, CI/CD)
//! - Learning Loop & Feedback System

pub mod agent_capabilities;
pub mod agent_contracts; // Contratos declarativos por subagente (2026-11-20)
pub mod agent_vc; // Gate de AgentCredential (VC Ed25519) para endpoints sensibles
pub mod agents;
pub mod advanced_patterns;
pub mod advanced_techniques;
pub mod ai_ml_patterns;
pub mod algorithms;
pub mod api_design;
pub mod architecture_patterns;
pub mod backend_patterns;
pub mod cache;
pub mod cache_patterns;
pub mod calibration_monitor;
pub mod carbon;
pub mod cloud_patterns;
pub mod code_training;
pub mod concurrency_patterns;
pub mod containment; // Contención del enjambre: halt global, budgets, depth cap, fail-streak (2026-12-11)
pub mod context_packer; // Context Packer determinista en 3 capas sin LLM (2026-12-29)
pub mod ticket_fsm; // Ticket FSM fail-closed con done_when verificables (2026-12-29)
pub mod worktree_isolation; // Aislamiento por git worktree + merge gated vía GitAgent (2026-12-29)
pub mod cryptography_patterns;
pub mod data_structures;
pub mod database_patterns;
pub mod debugging_patterns;
pub mod debugging_techniques;
pub mod design_patterns;
pub mod devops_automation;
pub mod devops_practices;
pub mod distributed_patterns;
pub mod documentation_patterns;
pub mod error;
pub mod event_hub;
pub mod event_reactor;
pub mod framework_expertise;
pub mod frontend_patterns;
pub mod retry; // Retry primitives — full_jitter + RetryBudget + RetryPolicy (alloys D4.x)
pub mod single_flight; // SingleFlight — dedup de computaciones concurrentes (alloy E3.4)
pub mod jitter; // JitteredInterval — anti thundering-herd en schedulers (alloy D1.4)
pub mod knowledge_base;
pub mod language_templates;
pub mod learning;
pub mod mobile_patterns;
pub mod networking_patterns;
pub mod performance_optimization;
pub mod performance_patterns;
pub mod composites; // Compuestos declarativos — composición fractal (2026-12-09)
pub mod pantheon; // Panteón — identidad/figura por agente (2026-12-09)
pub mod power; // Power Governor — sleep/wake por demanda (2026-11-24)
pub mod repair_policy;
pub mod security_patterns;
pub mod silicon; // Capa de silicio: binning, wattage/$BYE, speculative wake, senescencia (2026-12-16)
pub mod security_practices;
pub mod testing_patterns;
pub mod testing_strategies;
pub mod training_data;
pub mod hidden_command; // Spawn de CLI sin ventana negra en Windows (2026-11-24)
pub mod marketing_api; // Dogfood Ads + conectores marketing (2026-12-18)
pub mod modules;
pub mod pipelines;
pub mod services;
pub mod subagents;
pub mod swarm_health;
pub mod swarm_metrics;
pub mod training;
pub mod predictive_intelligence;
pub mod learning_orchestration;
pub mod predictive_execution;
pub mod agentic_reasoning;
pub mod adaptive_planning;
pub mod self_correction;
pub mod collaborative_learning;
pub mod distributed_prediction;
pub mod meta_learning;
pub mod continuous_improvement;
pub mod autonomous_decision;
pub mod self_organization;
pub mod emergent_intelligence;
pub mod nlp_module;
pub mod computer_vision;
pub mod audio_processing;
pub mod database_storage;
pub mod realtime_intelligence; // Event streaming/CEP — wired a event_hub (2026-11-18)
pub mod repo_scope; // Repo namespacing multi-workspace (battery/events/RAG) — 2026-11-19
pub mod system_architecture; // ArchitecturePatternsRegistry — API /api/v1/architecture (2026-11-18)

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
