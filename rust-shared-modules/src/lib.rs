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
//! - fusion: Shared DPG, RDF, EPS, and CAG engines
//! - prediction: Unified prediction engine
//! - knowledge: Unified knowledge engine
//! - bicc: ByeBut Intelligent Compression Cache (NEW 2026-10-26)
//! - diana: Debt Intelligence & Automated Remediation Assistant (NEW 2026-10-26)
//! - spark: Smart Performance & Auto-Recovery Kit (NEW 2026-10-26)
//! - marketing: Content brief & referral engine (NEW 2026-11-06)

pub mod bicc;
pub mod build_verifier;
pub mod build_verifier_executor;
pub mod chronos;
pub mod co2;
pub mod common;
pub mod crypto;
pub mod diana;
pub mod drift_detector;
pub mod drift_detector_comparators;
pub mod excellence_standard;
pub mod fusion;
pub mod guardian;
pub mod intelligence;
pub mod knowledge;
pub mod llm;
pub mod marketing;
pub mod meta_orchestrator; // NEW: Wave 3 Tasks 5.1-5.6 - Unified Meta-Orchestrator with 5 plugins
pub mod nexus;
pub mod omni_test;
pub mod prediction;
pub mod spark;
pub mod tech_debt_register;
pub mod tech_debt_register_scanner;
pub mod web_search;
pub mod marketplace;
pub mod post_quantum_lattice;

#[cfg(test)]
pub mod proptest_utils;
#[cfg(test)]
pub mod property_tests_wave2;
// Orchestrator & Training Loop Modules (NEW 2026-11-07)
pub mod prediction_orchestrator_maestro;
pub mod supabase_training_loop;
pub mod orchestrator_coordinator;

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

pub use co2::{CO2Record, CO2Tracker};

pub use web_search::{SearchResult, WebSearchBridge};

pub use llm::{ModelInfo, OllamaClient, OllamaConfig, MAX_GENERATION_TOKENS};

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

pub use build_verifier::{
    CheckType, ServiceSpec, BuildResult, CheckStatus, BuildReport, VerifierConfig,
};

pub use build_verifier_executor::{execute_build, run_all};

pub use drift_detector::{
    DriftType, ResolutionAction, DriftItem, DriftError, DriftSummary, DriftReport,
};

pub use drift_detector_comparators::{
    compare_endpoints, compare_schema, compare_service_status, compare_document_age,
};

pub use tech_debt_register::{
    Priority, DebtStatus, DebtEntry, StrayFileEntry, CriticalModuleAlert,
    DebtRegisterReport, DebtRegisterSummary, RegisterConfig,
};

pub use tech_debt_register_scanner::{
    scan_debt_markers, scan_stray_files, generate_report,
};

pub use excellence_standard::{
    CheckType as ExcellenceCheckType, CheckStatus as ExcellenceCheckStatus, CheckResult,
    ExcellenceSummary, ExcellenceReport, ExcellenceConfig, ServiceCheckSpec, ServiceType,
};

pub use guardian::{
    AnomalySeverity, AnomalySignal, BehavioralAnomalyDetector, ComplianceCheckItem,
    ComplianceChecker, ComplianceFramework, ComplianceReport, GuardianAuditReport, GuardianEngine,
    SastScanner, SecurityPatcher, SecurityRemediationPatch, SecurityScanReport,
    SecurityVulnerability, VulnerabilitySeverity, VulnerabilityType,
};

pub use post_quantum_lattice::{
    LatticeCryptoEngine, PqPublicKey, PqSecretKey, PqCiphertext, Polynomial,
    QuantumProtectedBioTelemetry, RING_DIMENSION, LATTICE_Q,
};

pub use marketing::{
    CTA, ContentBrief, ContentType, CopyVariant, Platform, Tone, VisualRequirements, Segment,
    PublishResult, PlatformConnector, PlaybookConfig, ReferralEngine, RewardPackage,
};
