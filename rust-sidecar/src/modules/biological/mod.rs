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

pub mod immune_system;
pub mod biomimesis_simulator;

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

// ── Re-exports: Existing ───────────────────────────────────────────────────

pub use immune_system::{
    BiologicalImmuneSystem,
    ImmuneSystemState,
    SecurityThreat,
    ThreatType,
    ThreatSeverity,
    Vulnerability,
    VulnerabilityType,
    ThreatMemory,
    RepairResult,
    RepairAction,
    DefenseAction,
};

pub use biomimesis_simulator::{
    BiomimesisSimulator,
    BiomimeticStructureType,
    BiomimeticSimulationResult,
    BiomimeticStructuralMetrics,
    SimulationConfig,
};

// ── Re-exports: Swarm Consensus (Honeybee Democracy) ───────────────────────

pub use swarm_consensus::{
    SwarmConsensusEngine,
    SwarmConfig,
    ConsensusResult,
    CandidateSummary,
    ConsensusOutcome,
    Discovery,
    DiscoveryDomain,
    Evidence,
    ScoutVote,
    Scout,
};

// ── Re-exports: Shark Immune (IgNAR Antibodies) ───────────────────────────

pub use shark_immune::{
    SharkImmuneSystem,
    DebtAntibody,
    DebtSeverity,
    FixStrategy,
    ImmuneResponse,
    ScanReport,
    SeverityBreakdown,
    universal_antibodies,
};

// ── Re-exports: Mitochondrial System ──────────────────────────────────────

pub use mitochondrial::{
    MitochondrialSystem,
    MitoConfig,
    MitoHealthStatus,
    SystemHealthMetrics,
    ProcessStage,
    EnergyGradient,
    ApoptosisDecision,
};

// ── Re-exports: Bacterial Module Architecture ─────────────────────────────

pub use bacterial_module::{
    ModuleGenome,
    ModuleRegistry,
    ModuleRegistryEntry,
    ModuleStatus,
    ModuleHealthCheck,
};

// ── Re-exports: Octopus Brain ─────────────────────────────────────────────

pub use octopus_brain::{
    OctopusBrain,
    OctopusBrainStats,
    Tentacle,
    TentacleOutcome,
    OctopusTask,
    TaskCategory,
    CentralDecision,
};
