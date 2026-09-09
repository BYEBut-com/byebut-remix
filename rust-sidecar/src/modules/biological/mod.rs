// Biological architecture modules
// Implements biological concepts for adaptive, self-healing systems

pub mod immune_system;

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
