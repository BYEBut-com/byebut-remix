// Biological architecture modules
// Implements biological concepts for adaptive, self-healing systems

pub mod immune_system;
pub mod biomimesis_simulator;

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

