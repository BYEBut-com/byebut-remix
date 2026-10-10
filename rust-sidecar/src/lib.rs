//! BYEBUT PROPRIETARY - TRADE SECRET
//! Copyright (c) 2026 ByeBut. All rights reserved.
//! Unauthorized use, distribution, or modification is strictly prohibited.

//! ByeBut Sidecar - Rust backend for digital wellness platform
//! 
//! This library provides core functionality for:
//! - Blind Relay (E2E encrypted synchronization)
//! - Curfew engine (time-based blocking rules)
//! - Habit tracking (validation and streak calculation)
//! - XP calculator (gamification logic)
//! - CO2 tracker (environmental impact calculations)
//! - Policy validator (compliance enforcement)

pub mod error;
pub mod error_handler;
pub mod modules;
pub mod analysis;
pub mod autonomous;
pub mod extraordinary;
pub mod agent_interface;
pub mod code_evolution;
pub mod evolution;
pub mod integration;
pub mod knowledge;
pub mod project_knowledge;
pub mod swarm;
pub mod llm_integration;
pub mod api;
pub mod data_aggregation;
pub mod websocket;
pub mod config;
pub mod nervio_bridge;
pub mod nervio_conflict_predictor;
pub mod nervio_swarm_interceptor;
pub mod speech;
pub mod optimization;  // PHASE 2-7: Lock contention, async I/O, profiling, load testing
pub mod tick_scheduler;  // Unreal Engine Tick Groups Pattern
pub mod byebut_notebook;  // ByeBut Notebook Engine - Local-First Research Assistant
pub mod ml;  // ML Module - Topic modeling, summarization, relation extraction, TTS
pub mod health_check;  // Health check trait for autonomous modules

// Re-export key modules for easier access
pub use modules::blind_relay;
pub use modules::wellness_engine; // Consolidated curfew_engine + habit_tracker
pub use modules::intelligence_engine; // Consolidated local_ai + rule_engine
pub use modules::energy_discovery_v2; // Revolutionary energy discovery system - CLEANED
// pub use modules::energy_discovery; // TEMPORALMENTE DESHABILITADO
// pub use modules::physics_simulation; // TEMPORALMENTE DESHABILITADO
pub use modules::decision_fabric::{DecisionFabric, DecisionFabricAssessment, DecisionFabricInput, InterventionType, RiskLevel, SelfNeedSignal};
pub use modules::xp_calculator;
pub use modules::prediction_orchestrator::{PredictionOrchestrator, PredictionScope, ComprehensivePredictionBatch};
pub use modules::prediction_learning::{PredictionLearningEngine, PredictionFeedbackLoop, PredictionTuner, LearnedThresholds, PredictionExecutionRecord, PredictionAccuracyMetrics};
pub use modules::co2_tracker;
pub use modules::policy_validator;
pub use modules::drp_orchestrator::{DrpOrchestrator, SystemHealth, RecoveryStatus, DrpTestResult, TestPhase};
pub use modules::esg_reporting_engine::{EsgReportingEngine, Gri305Report, SasbReport, TcfdReport, ConsolidatedEsgReport, ReportStandard, ReportPeriod};
pub use modules::biological;
// pub use modules::activation_report_generator::{ActivationReportGenerator, ReportType, ReportConfig, RepoState, WorkflowStatus, EnvVarStatus, FeatureStatus, DocumentationStatus};
pub use tick_scheduler::{TickGroup, TickResult, TickScheduler, TickTask, TickMetrics};

// PHASE 2-7 Optimizations
pub use optimization::{
    LockContentionMetrics,
    AsyncIOMetrics,
    ProfilingResults,
    LoadTestResults,
    OptimizationResults,
};

// Legacy re-exports for backward compatibility (deprecated)
// Internal callers use #[allow(deprecated)] until migration sprint
#[allow(deprecated)]
#[deprecated(note = "Use wellness_engine instead")]
pub use modules::habit_tracker;
pub use modules::sentiment_analyzer;
pub use modules::context_detection;
#[allow(deprecated)]
#[deprecated(note = "Use intelligence_engine instead")]
pub use modules::local_ai;
pub use modules::crypto_envelope;
pub use modules::telemetry::{TelemetryConfig, init_telemetry};
#[allow(deprecated)]
#[deprecated(note = "Use intelligence_engine instead")]
pub use modules::rule_engine;

// Re-export curfew types from wellness_engine for compatibility
pub use modules::wellness_engine::{CurfewConfig, CurfewStatus, CurfewEngine, TransitionType};

// Re-export local_ai types from intelligence_engine for compatibility
#[allow(deprecated)]
pub use modules::intelligence_engine::{LocalAiConfig, LocalAiClassifier, RiskSeverity, RuleEngine};
pub use modules::dialogue_gate;
pub use modules::system_prompts;
pub use modules::marketing_agent;
pub use modules::hybrid_rag;
pub use modules::hybrid_rag_prompts;
pub use modules::hybrid_rag_metrics;
pub use autonomous::{AgentInsight, AgentStatus, AgentTool, AutonomousAgent, LearningMemory};
pub use extraordinary::IntelligenceCore;
pub use agent_interface::AgentCommandProcessor;
pub use llm_integration::AdvancedLLMClient;

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Initialize logging with default configuration
pub fn init_logging() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into())
        )
        .init();
}
