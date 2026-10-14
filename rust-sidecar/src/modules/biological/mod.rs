//! Biological Architecture Modules
//!
//! Implements biological concepts for adaptive, self-healing, and
//! self-optimizing software systems.
//!
//! ## Module Overview
//!
//! | Module              | Biological System        | Software Application                       |
//! |---------------------|--------------------------|---------------------------------------------|
//! | `immune_system`     | Adaptive Immunity        | Multi-layer cybersecurity defense            |
//! | `biomimesis_simulator` | Cellular Structures   | Bio-inspired microstructure generation       |
//! | `swarm_consensus`   | Honeybee Democracy       | Distributed discovery & consensus voting     |
//! | `shark_immune`      | Shark IgNAR Antibodies   | Universal technical debt detection           |
//! | `mitochondrial`     | Mitochondria (ATP)       | Energy-efficient pipeline & quality control  |
//! | `bacterial_module`  | Prokaryotic Cells        | Minimal self-describing module architecture  |
//! | `octopus_brain`     | Octopus Nervous System   | Distributed semi-autonomous agent routing    |
//!
//! ## Design Principles
//!
//! - **Cohesión**: Each module has a single, well-defined biological analog
//! - **Disregación**: Modules are independent; failure in one doesn't cascade
//! - **Intuición**: Success pattern mining and adaptive thresholds refine behavior
//!
//! ## References
//!
//! - Seeley, T.D. (2010) "Honeybee Democracy" — Swarm Consensus
//! - Stanfield et al. (2004) "Crystal Structure of a Shark IgNAR" — Shark Immune
//! - Alberts et al. (2002) "Molecular Biology of the Cell" — Mitochondrial
//! - Hochner, B. (2012) "An Embodied View of Octopus Neurobiology" — Octopus Brain

// ── Existing modules ───────────────────────────────────────────────────────

pub mod biomimesis_simulator;
pub mod immune_system;

// ── NEW: Biological Architecture Patterns (2026-10-10) ─────────────────────

/// Honeybee Democracy — distributed consensus for tech stack discovery
pub mod swarm_consensus;

/// Shark IgNAR — universal antibodies for technical debt detection
pub mod shark_immune;

/// Mitochondria — energy-efficient pipeline monitoring & apoptosis
pub mod mitochondrial;

/// Prokaryotic Cell — minimal self-describing module architecture
pub mod bacterial_module;

/// Octopus Nervous System — distributed semi-autonomous agent routing
pub mod octopus_brain;

// ── NEW: Phase 4-5 Prediction & Historical Metrics ─────────────────────────

/// Historical Metrics — 90-day tracking, trending analysis, anomaly detection
pub mod historical_metrics;

/// Prediction Engine — ARIMA(1,1,1) + linear regression, MTBF, risk analysis
pub mod prediction_engine;

// ── NEW: Phase 6 Auto-Recovery Orchestrator ────────────────────────────────

/// Recovery Orchestrator — autonomous policy evaluation, action execution, rollback
pub mod recovery_orchestrator;

// ── Re-exports: Existing ───────────────────────────────────────────────────

pub use immune_system::{
    BiologicalImmuneSystem, DefenseAction, ImmuneSystemState, RepairAction, RepairResult,
    SecurityThreat, ThreatMemory, ThreatSeverity, ThreatType, Vulnerability, VulnerabilityType,
};

pub use biomimesis_simulator::{
    BiomimesisSimulator, BiomimeticSimulationResult, BiomimeticStructuralMetrics,
    BiomimeticStructureType, SimulationConfig,
};

// ── Re-exports: Swarm Consensus (Honeybee Democracy) ───────────────────────

pub use swarm_consensus::{
    CandidateSummary, ConsensusOutcome, ConsensusResult, Discovery, DiscoveryDomain, Evidence,
    Scout, ScoutVote, SwarmConfig, SwarmConsensusEngine,
};

// ── Re-exports: Shark Immune (IgNAR Antibodies) ───────────────────────────

pub use shark_immune::{
    universal_antibodies, DebtAntibody, DebtSeverity, FixStrategy, ImmuneResponse, ScanReport,
    SeverityBreakdown, SharkImmuneSystem,
};

// ── Re-exports: Mitochondrial System ──────────────────────────────────────

pub use mitochondrial::{
    ApoptosisDecision, EnergyGradient, MitoConfig, MitoHealthStatus, MitochondrialSystem,
    ProcessStage, SystemHealthMetrics,
};

// ── Re-exports: Bacterial Module Architecture ─────────────────────────────

pub use bacterial_module::{
    ModuleGenome, ModuleHealthCheck, ModuleRegistry, ModuleRegistryEntry, ModuleStatus,
};

// ── Re-exports: Octopus Brain ─────────────────────────────────────────────

pub use octopus_brain::{
    CentralDecision, OctopusBrain, OctopusBrainStats, OctopusTask, TaskCategory, Tentacle,
    TentacleOutcome,
};

// ── Re-exports: Phase 4-5 Historical & Prediction ──────────────────────────

pub use historical_metrics::{
    Anomaly, HistoricalDataPoint, HistoricalMetricsAnalyzer, TrendingMetrics,
};

pub use prediction_engine::{
    DegradationAnalysis, PredictionEngine, PredictionResult, RecoveryTrajectory, RiskLevel,
};

// ── Re-exports: Phase 6 Recovery Orchestrator ─────────────────────────────

pub use recovery_orchestrator::{
    ActionExecutor, ActionResult, ConditionRule, ExecutionResult, PolicyEvaluation,
    PolicySimulation, RecoveryAction, RecoveryExecution, RecoveryOrchestrator, RecoveryPolicy,
    RollbackManager, SystemMetrics, TriggerCondition, PolicyEvaluator,
};
