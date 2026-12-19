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
// analysis/ (SED self-analysis engine) movido a src/_attic/analysis/ 2026-11-30:
// cero consumidores fuera del propio subárbol (verificado por grep en todo src/).
pub mod api;
pub mod autonomous;
pub mod background; // Shutdown coordinado para tasks de larga vida (loops spawn)
// autonomous_legacy eliminado 2026-11-13 (legacy del stash; la versión viva es src/autonomous/)
pub mod byebut_notebook; // ByeBut Notebook Engine - Local-First Research Assistant
pub mod code_evolution;
pub mod collaboration; // Multi-user collaboration layer (recovered 2026-11-11)
pub mod config;
pub mod data_aggregation;
pub mod error;
pub mod evolution;
pub mod extraordinary;
pub mod headless; // Headless CI/CD app generation (recovered 2026-11-11)
pub mod health_check;
pub mod hidden_command; // Spawn de CLI sin ventana negra en Windows (2026-12-11)
pub mod integration;
pub mod interactive;
pub mod knowledge;
pub mod llm_integration;
pub mod mirror; // Code Mirror — passive self-reflection snapshots/diff/options (2026-11-12)
pub mod ml; // ML Module - Topic modeling, summarization, relation extraction, TTS
pub mod metrics_engine; // Metrics Engine - Sistema de Medición Universal
pub mod modules;
pub mod nervio_bridge;
pub mod nervio_metrics;
pub mod nervio_swarm_interceptor;
pub mod services; // Inter-Service Communication Layer

// Re-export nervio crate for workspace visibility
pub use nervio;

// Re-export SensitiveDataPattern for DPI operations
pub use modules::intelligence_engine::SensitiveDataPattern;
pub mod optimization; // PHASE 2-7: Lock contention, async I/O, profiling, load testing
pub mod project_knowledge;
pub mod public_agent; // Public autonomous agent - multi-model intelligence (recovered 2026-11-11)
pub mod speech;
pub mod swarm;
pub mod tick_scheduler; // Unreal Engine Tick Groups Pattern
pub mod visualization; // Knowledge graph visualization layer (recovered 2026-11-11)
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
pub use modules::business_context::{BusinessContext, BusinessSegment};
pub use modules::co2_tracker;
pub use modules::decision_fabric::{
    DecisionFabric, DecisionFabricAssessment, DecisionFabricInput, InterventionType, RiskLevel,
    SelfNeedSignal,
};
pub use modules::drp_orchestrator::{
    DrpOrchestrator, DrpTestResult, RecoveryStatus, SystemHealth, TestPhase,
};
pub use modules::ecosystem_fusion_engine::{
    EcosystemFusionEngine, FusionError, FusionResult, SustainableAction, UserEcosystemImpact,
};
pub use modules::esg_reporting_engine::{
    ConsolidatedEsgReport, EsgReportingEngine, Gri305Report, ReportPeriod, ReportStandard,
    SasbReport, TcfdReport,
};
pub use modules::policy_validator;
pub use modules::unified_prediction_engine::{
    ComprehensivePredictionBatch, PredictionOrchestrator, PredictionScope,
};
pub use modules::unified_prediction_engine::{ESGReportingPredictor, ParentalControlPredictor};
pub use modules::unified_prediction_engine::{
    LearnedThresholds, PredictionAccuracyMetrics, PredictionExecutionRecord,
    PredictionFeedbackLoop, PredictionLearningEngine, PredictionTuner,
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
#[allow(deprecated)]
pub use modules::intelligence_engine::{
    LocalAiClassifier, LocalAiConfig, RiskSeverity, RuleEngine,
};
// pub use modules::marketing_agent; // TEMPORARILY DISABLED: depends on media_generation
pub use modules::system_prompts;

// ========== COHESION LAYER (2026-10-16) ==========
// Re-exports para acceso directo a los tipos de cohesión desde el crate raíz.
pub use modules::cohesion_bridge::{
    global_bridge, init_global_bridge, CohesionBridge, CohesionBridgeStatus,
    CohesionConnectionStatus,
};
pub use modules::meta_learning_engine::{
    CrossAgentInsight, CrossAgentLearning, CrossLearningMetrics, InsightType, TransferRecord,
    TransferType,
};
pub use modules::multi_agent_capture::{
    AgentType, CapturedEvent, CapturedEventKind, MultiAgentCapture, SystemCaptureSummary,
};
pub use modules::neural_learning_types::{
    AgentLearningDomain, AgentLearningEvent, AgentPatternRepository, CodeLearningContext,
};
pub use modules::unified_knowledge_engine::{
    EdgeRelation, KnowledgeCategory, KnowledgeEdge, KnowledgeGraphStats, KnowledgeNode,
    KnowledgeSearchResult, UniversalKnowledgeGraph,
};

/// Library version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Initialize logging with default configuration
///
/// Utiliza el Logging Engine con rotación de archivos y retención de 7 días.
/// Logs se guardan en el directorio `logs/` y también se envían a stdout.
pub fn init_logging() {
    // Usar el nuevo Logging Engine con rotación de archivos
    crate::modules::logging_engine::init_global_logging("logs");
}
