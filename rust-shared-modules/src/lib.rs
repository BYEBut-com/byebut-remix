//! Rust Shared Modules - Common functionality shared across ByeBut services
//!
//! This library provides shared modules extracted from the rust-sidecar monolith
//! to enable 42 subagents to work independently without monolithic dependencies.
//!
//! Modules:
//! - common: Basic utilities (storage, validation, scoring)
//! - intelligence: Intelligence engine (NLP, sentiment analysis)
//! - crypto: Crypto envelope (ZK proofs, AES-256-GCM)
//! - co2: CO2 tracker (batch tracking, Merkle certificates)
//! - web_search: Web search bridge (Brave Search API)
//! - llm: LLM integration (Ollama client)
//! - prediction: Unified prediction engine
//! - knowledge: Unified knowledge engine
//! - bicc: ByeBut Intelligent Compression Cache (NEW 2026-10-26)
//! - diana: Debt Intelligence & Automated Remediation Assistant (NEW 2026-10-26)
//! - spark: Smart Performance & Auto-Recovery Kit (NEW 2026-10-26)

pub mod bicc;
pub mod chronos;
pub mod co2;
pub mod common;
pub mod crypto;
pub mod diana;
pub mod guardian;
pub mod intelligence;
pub mod knowledge;
pub mod llm;
pub mod nexus;
pub mod omni_test;
pub mod prediction;
pub mod spark;
pub mod web_search;
pub mod marketplace;

// Traits - Shared contracts for all sidecars
pub mod traits;
pub use traits::predictor::Predictor;
pub use traits::executor::Executor;
pub use traits::manager::Manager;
pub use traits::stateful::Stateful;
pub use traits::observable::Observable;
pub use traits::persistable::Persistable;

// Re-export common types for convenience
pub use common::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};

pub use intelligence::{IntelligenceEngine, SafetyClassification, Severity};

pub use crypto::{CryptoEnvelope, CryptoEnvelopeError};

pub use co2::{CO2Record, CO2Tracker};

pub use web_search::{SearchResult, WebSearchBridge};

pub use llm::{ModelInfo, OllamaClient, OllamaConfig, MAX_GENERATION_TOKENS};

pub use prediction::{Prediction, PredictionResult, UnifiedPredictionEngine};

pub use knowledge::{KnowledgeResult, UnifiedKnowledgeEngine};

pub use bicc::{
    BICCConfig, BICCStats, CompressionEngine, CompressionLevel, CompressionStats, BICC,
};

pub use diana::{
    ClassifiedDebt, DebtCategory, DebtClassifier, DebtItem, DebtMetricsSummary, DebtPrioritizer,
    DebtScanner, DebtSeverity, DebtType, DianaEngine, DianaReport, PrioritizedDebt,
    RemediationEngine, RemediationPatch, RemediationStrategy, ScannerConfig,
};

pub use spark::{
    CircuitBreaker, CircuitBreakerStatus, CircuitState, LeakAssessment, LeakDetector, MemorySample,
    OomPrediction, OomRiskLevel, OptimizationFinding, PatternOptimizer, PredictiveAllocationEngine,
    PreventiveAction, SparkEngine, SparkReport,
};

pub use omni_test::{
    FlakyAnalysis, FlakyDetector, FlakyStatus, GeneratedTestCase, GenerationReport,
    ImpactAnalysisReport, ImpactPrioritizer, ImpactedTest, OmniTestAnalysis, OmniTestEngine,
    ParallelRunner, TestGenerator, TestImpactLevel, TestRunRecord, TestSuiteExecutionPlan,
};

pub use nexus::{
    AgentMesh, AgentStatus, DeadlockResolution, DeadlockResolver, HealingEvent, LWWRegister,
    MeshAutoHealing, MeshLoadBalancer, MeshLoadSummary, NexusEngine, NexusMeshReport, PNCounter,
    SubagentNode, TaskRoutingDecision,
};

pub use chronos::{
    BuildOptimizationPlan, BuildOptimizer, BuildStage, ChronosBiccExtension, ChronosBuildReport,
    ChronosEngine, ConflictAuditReport, ConflictDetector, ConflictSeverity, DependencyCacheEntry,
    DependencyNode, DependencyResolver, PredictedConflict, ResolutionPlan,
};

pub use guardian::{
    AnomalySeverity, AnomalySignal, BehavioralAnomalyDetector, ComplianceCheckItem,
    ComplianceChecker, ComplianceFramework, ComplianceReport, GuardianAuditReport, GuardianEngine,
    SastScanner, SecurityPatcher, SecurityRemediationPatch, SecurityScanReport,
    SecurityVulnerability, VulnerabilitySeverity, VulnerabilityType,
};


