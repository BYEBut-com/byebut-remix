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

pub mod agent_interface;
pub mod analysis;
pub mod api;
pub mod autonomous;
pub mod byebut_notebook; // ByeBut Notebook Engine - Local-First Research Assistant
pub mod code_evolution;
pub mod config;
pub mod data_aggregation;
pub mod error;
pub mod error_handler;
pub mod evolution;
pub mod extraordinary;
pub mod health_check;
pub mod integration;
pub mod knowledge;
pub mod llm_integration;
pub mod ml; // ML Module - Topic modeling, summarization, relation extraction, TTS
pub mod modules;
pub mod nervio_bridge;
pub mod nervio_conflict_predictor;
pub mod nervio_swarm_interceptor;

// Re-export nervio crate for workspace visibility
pub use nervio;

// Re-export SensitiveDataPattern for DPI operations
pub use modules::intelligence_engine::SensitiveDataPattern;
pub mod optimization; // PHASE 2-7: Lock contention, async I/O, profiling, load testing
pub mod project_knowledge;
pub mod speech;
pub mod swarm;
pub mod tick_scheduler; // Unreal Engine Tick Groups Pattern
pub mod websocket; // Health check trait for autonomous modules

// Re-export key modules for easier access
pub use modules::blind_relay;
pub use modules::blockchain::consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, SybilCluster, ValidatorInfo,
};
pub use modules::energy_discovery_v2;
pub use modules::intelligence_engine; // Consolidated local_ai + rule_engine
pub use modules::wellness_engine; // Consolidated curfew_engine + habit_tracker // Revolutionary energy discovery system - CLEANED
                                  // pub use modules::energy_discovery; // TEMPORALMENTE DESHABILITADO
                                  // pub use modules::physics_simulation; // TEMPORALMENTE DESHABILITADO
pub use modules::biological;
pub use modules::co2_tracker;
pub use modules::decision_fabric::{
    DecisionFabric, DecisionFabricAssessment, DecisionFabricInput, InterventionType, RiskLevel,
    SelfNeedSignal,
};
pub use modules::drp_orchestrator::{
    DrpOrchestrator, DrpTestResult, RecoveryStatus, SystemHealth, TestPhase,
};
pub use modules::esg_reporting_engine::{
    ConsolidatedEsgReport, EsgReportingEngine, Gri305Report, ReportPeriod, ReportStandard,
    SasbReport, TcfdReport,
};
pub use modules::ecosystem_fusion_engine::{
    EcosystemFusionEngine, FusionError, FusionResult, SustainableAction, UserEcosystemImpact,
};
pub use modules::policy_validator;
pub use modules::prediction_learning::{
    LearnedThresholds, PredictionAccuracyMetrics, PredictionExecutionRecord,
    PredictionFeedbackLoop, PredictionLearningEngine, PredictionTuner,
};
pub use modules::business_context::{BusinessContext, BusinessSegment};
pub use modules::domain_prediction_engines::{ParentalControlPredictor, ESGReportingPredictor};
pub use modules::prediction_orchestrator::{
    ComprehensivePredictionBatch, PredictionOrchestrator, PredictionScope,
};
pub use modules::xp_calculator;
// pub use modules::activation_report_generator::{ActivationReportGenerator, ReportType, ReportConfig, RepoState, WorkflowStatus, EnvVarStatus, FeatureStatus, DocumentationStatus};
pub use tick_scheduler::{TickGroup, TickMetrics, TickResult, TickScheduler, TickTask};

// PHASE 2-7 Optimizations
pub use optimization::{
    AsyncIOMetrics, LoadTestResults, LockContentionMetrics, OptimizationResults, ProfilingResults,
};

// Legacy re-exports for backward compatibility (deprecated)
// Internal callers use #[allow(deprecated)] until migration sprint
pub use modules::context_detection;
pub use modules::crypto_envelope;
#[allow(deprecated)]
#[deprecated(note = "Use wellness_engine instead")]
pub use modules::habit_tracker;
#[allow(deprecated)]
#[deprecated(note = "Use intelligence_engine instead")]
pub use modules::local_ai;
#[allow(deprecated)]
#[deprecated(note = "Use intelligence_engine instead")]
pub use modules::rule_engine;
pub use modules::sentiment_analyzer;
pub use modules::telemetry::{init_telemetry, TelemetryConfig};

// Re-export curfew types from wellness_engine for compatibility
pub use modules::wellness_engine::{CurfewConfig, CurfewEngine, CurfewStatus, TransitionType};

// Re-export local_ai types from intelligence_engine for compatibility
pub use agent_interface::AgentCommandProcessor;
pub use autonomous::{AgentInsight, AgentStatus, AgentTool, AutonomousAgent, LearningMemory};
pub use extraordinary::IntelligenceCore;
pub use llm_integration::AdvancedLLMClient;
pub use modules::dialogue_gate;
pub use modules::hybrid_rag;
pub use modules::hybrid_rag_metrics;
pub use modules::hybrid_rag_prompts;
#[allow(deprecated)]
pub use modules::intelligence_engine::{
    LocalAiClassifier, LocalAiConfig, RiskSeverity, RuleEngine,
};
// pub use modules::marketing_agent; // TEMPORARILY DISABLED: depends on media_generation
pub use modules::system_prompts;

// ========== COHESION LAYER (2026-10-16) ==========
// Re-exports para acceso directo a los tipos de cohesión desde el crate raíz.
pub use modules::cohesion_bridge::{
    CohesionBridge, CohesionBridgeStatus, CohesionConnectionStatus,
    init_global_bridge, global_bridge,
};
pub use modules::multi_agent_capture::{
    AgentType, CapturedEvent, CapturedEventKind, MultiAgentCapture,
    SystemCaptureSummary,
};
pub use modules::universal_knowledge_graph::{
    EdgeRelation, KnowledgeCategory, KnowledgeEdge, KnowledgeGraphStats,
    KnowledgeNode, KnowledgeSearchResult, UniversalKnowledgeGraph,
};
pub use modules::cross_agent_learning::{
    CrossAgentLearning, CrossAgentInsight, CrossLearningMetrics,
    InsightType, TransferRecord, TransferType,
};
pub use modules::neural_learning_types::{
    AgentLearningDomain, AgentLearningEvent, AgentPatternRepository,
    CodeLearningContext,
};

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Initialize logging with default configuration
pub fn init_logging() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();
}
