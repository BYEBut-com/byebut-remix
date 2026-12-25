//! Rust Shared Modules - Common functionality shared across ByeBut services
//!
//! This library provides shared modules extracted from the rust-sidecar monolith
//! to enable 48 subagents to work independently without monolithic dependencies.
//!
//! Modules:
//! - common: Basic utilities (storage, validation, scoring)
//! - web_search: Web search bridge (Brave Search API)
//! - llm: LLM integration (Ollama client + canonical RAG)
//! - fusion: Shared DPG, RDF, EPS, CAG, QSP, DQG, BNF engines
//! - crypto/knowledge/prediction: deprecated stubs (moved to sidecars)
//! - bicc: ByeBut Intelligent Compression Cache (NEW 2026-10-26)
//! - diana: Debt Intelligence & Automated Remediation Assistant (NEW 2026-10-26)
//! - spark: Smart Performance & Auto-Recovery Kit (NEW 2026-10-26)
//! - marketing: Content brief & referral engine (NEW 2026-11-06)

pub mod bicc;
pub mod build_verifier;
pub mod build_verifier_executor;
pub mod chronos;
pub mod common;
pub mod crypto;
pub mod diana;
pub mod drift_detector;
pub mod drift_detector_comparators;
pub mod events;
pub mod excellence_standard;
pub mod fusion;
pub mod growth; // Dogfood Ads — motor de crecimiento programático (2026-12-18)
pub mod guardian;
pub mod hidden_command; // Spawn de CLI sin ventana negra en Windows (2026-12-11)
pub mod knowledge;
pub mod learning;
pub mod llm;
pub mod marketing;
pub mod marketplace;
pub mod meta_orchestrator; // NEW: Wave 3 Tasks 5.1-5.6 - Unified Meta-Orchestrator with 5 plugins
pub mod nexus;
pub mod omni_test;
pub mod post_quantum_lattice;
pub mod power;
pub mod prediction;
pub mod prometheus;
pub mod rules;
pub mod sidecar_auth;
pub mod spark;
pub mod tech_debt_register;
pub mod tech_debt_register_scanner;
pub mod web_search;

#[cfg(test)]
#[cfg(test)]
pub mod property_tests_wave2;
// Orchestrator & Training Loop Modules (NEW 2026-11-07)
pub mod orchestrator_coordinator;
pub mod prediction_orchestrator_maestro;
pub mod supabase_training_loop;

// Traits - Shared contracts for all sidecars
pub mod traits;
pub use traits::executor::Executor;
pub use traits::manager::Manager;
pub use traits::observable::Observable;
pub use traits::persistable::Persistable;
pub use traits::predictor::Predictor;
pub use traits::stateful::Stateful;

// Re-export common types for convenience
pub use common::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};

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
    BuildReport, BuildResult, CheckStatus, CheckType, ServiceSpec, VerifierConfig,
};

pub use build_verifier_executor::{execute_build, run_all};

pub use drift_detector::{
    DriftError, DriftItem, DriftReport, DriftSummary, DriftType, ResolutionAction,
};

pub use drift_detector_comparators::{
    compare_document_age, compare_endpoints, compare_schema, compare_service_status,
};

pub use tech_debt_register::{
    CriticalModuleAlert, DebtEntry, DebtRegisterReport, DebtRegisterSummary, DebtStatus, Priority,
    RegisterConfig, StrayFileEntry,
};

pub use tech_debt_register_scanner::{generate_report, scan_debt_markers, scan_stray_files};

pub use excellence_standard::{
    CheckResult, CheckStatus as ExcellenceCheckStatus, CheckType as ExcellenceCheckType,
    ExcellenceConfig, ExcellenceReport, ExcellenceSummary, ServiceCheckSpec, ServiceType,
};

pub use guardian::{
    AnomalySeverity, AnomalySignal, BehavioralAnomalyDetector, ComplianceCheckItem,
    ComplianceChecker, ComplianceFramework, ComplianceReport, GuardianAuditReport, GuardianEngine,
    SastScanner, SecurityPatcher, SecurityRemediationPatch, SecurityScanReport,
    SecurityVulnerability, VulnerabilitySeverity, VulnerabilityType,
};

pub use post_quantum_lattice::{
    LatticeCryptoEngine, Polynomial, PqCiphertext, PqPublicKey, PqSecretKey,
    QuantumProtectedBioTelemetry, LATTICE_Q, RING_DIMENSION,
};

pub use marketing::{
    ContentBrief, ContentType, CopyVariant, Platform, PlatformConnector, PlaybookConfig,
    PublishResult, ReferralEngine, RewardPackage, Segment, Tone, VisualRequirements, CTA,
};
