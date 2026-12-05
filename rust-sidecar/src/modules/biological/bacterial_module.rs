//! Bacterial Module Trait - Minimalist Modular Architecture
//!
//! Inspired by prokaryotic cells (bacteria):
//! - **Genome**: 1-5 Mb of DNA, zero organelles, 100% functional
//! - **Metabolism**: Can metabolize almost any organic compound
//! - **Reproduction**: 20-minute division cycle (E. coli)
//! - **Adaptability**: Real-time evolution under environmental pressure
//!
//! Applied to ByeBut: A trait that enforces minimal, self-describing modules
//! with explicit resource cost, clean lifecycle (creation → work → shutdown),
//! and introspectable metadata (the "genome").
//!
//! COHESIÓN: Every module declares what it needs and what it produces
//! DISREGACIÓN: Modules can be tested, replaced, and versioned independently
//! INTUICIÓN: Energy cost metric enables automatic optimization decisions

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;

// ─── Module Genome ─────────────────────────────────────────────────────────

/// The "genome" of a module — its complete self-description.
///
/// Like bacterial DNA, this is the minimal set of information needed to
/// understand what this module is, what it needs, and what it costs.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleGenome {
    /// Module name (must be unique within the system)
    pub name: String,
    /// Semantic version (major.minor.patch)
    pub version: String,
    /// Brief description of purpose
    pub description: String,
    /// Dependencies — other modules or external crates this module requires
    pub dependencies: Vec<String>,
    /// Energy cost — complexity metric (LOC, cyclomatic complexity, or similar)
    pub energy_cost: u32,
    /// Input types this module can "metabolize"
    pub inputs: Vec<String>,
    /// Output types this module produces
    pub outputs: Vec<String>,
    /// When this genome was last updated
    pub last_mutation: DateTime<Utc>,
}

impl ModuleGenome {
    /// Create a new genome with basic metadata
    pub fn new(name: impl Into<String>, version: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            version: version.into(),
            description: String::new(),
            dependencies: Vec::new(),
            energy_cost: 0,
            inputs: Vec::new(),
            outputs: Vec::new(),
            last_mutation: Utc::now(),
        }
    }

    /// Builder: set description
    pub fn with_description(mut self, desc: impl Into<String>) -> Self {
        self.description = desc.into();
        self
    }

    /// Builder: add a dependency
    pub fn with_dependency(mut self, dep: impl Into<String>) -> Self {
        self.dependencies.push(dep.into());
        self
    }

    /// Builder: set energy cost
    pub fn with_energy_cost(mut self, cost: u32) -> Self {
        self.energy_cost = cost;
        self
    }

    /// Builder: add an input type
    pub fn with_input(mut self, input: impl Into<String>) -> Self {
        self.inputs.push(input.into());
        self
    }

    /// Builder: add an output type
    pub fn with_output(mut self, output: impl Into<String>) -> Self {
        self.outputs.push(output.into());
        self
    }

    /// Complexity ratio — dependencies per energy unit
    pub fn complexity_ratio(&self) -> f64 {
        if self.energy_cost == 0 {
            return 0.0;
        }
        self.dependencies.len() as f64 / self.energy_cost as f64
    }
}

impl fmt::Display for ModuleGenome {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "{}@{} [cost={}, deps={}]",
            self.name,
            self.version,
            self.energy_cost,
            self.dependencies.len()
        )
    }
}

// ─── Module Lifecycle ──────────────────────────────────────────────────────

/// Result of a module health check
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleHealthCheck {
    pub module_name: String,
    pub healthy: bool,
    pub uptime_seconds: u64,
    pub items_processed: u64,
    pub error_count: u64,
    pub current_memory_bytes: usize,
    pub checked_at: DateTime<Utc>,
}

/// Status of a module in the system
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModuleStatus {
    /// Module is dormant (created but not started)
    Dormant,
    /// Module is actively processing
    Active,
    /// Module is in error state but recoverable
    Degraded,
    /// Module has been shut down via apoptosis
    Apoptosed,
}

// ─── Registry ──────────────────────────────────────────────────────────────

/// Registry entry for a bacterial module
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleRegistryEntry {
    pub genome: ModuleGenome,
    pub status: ModuleStatus,
    pub registered_at: DateTime<Utc>,
    pub last_health_check: Option<ModuleHealthCheck>,
}

/// A registry that tracks all bacterial modules in the system
///
/// Like a bacterial colony, the registry knows about all cells (modules),
/// their genomes, and their health status.
#[derive(Debug, Default)]
pub struct ModuleRegistry {
    entries: Vec<ModuleRegistryEntry>,
}

impl ModuleRegistry {
    /// Create a new empty registry
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
        }
    }

    /// Register a module's genome
    pub fn register(&mut self, genome: ModuleGenome) {
        // Check for duplicates
        if self.entries.iter().any(|e| e.genome.name == genome.name) {
            // Update existing entry
            if let Some(entry) = self
                .entries
                .iter_mut()
                .find(|e| e.genome.name == genome.name)
            {
                entry.genome = genome;
            }
        } else {
            self.entries.push(ModuleRegistryEntry {
                genome,
                status: ModuleStatus::Dormant,
                registered_at: Utc::now(),
                last_health_check: None,
            });
        }
    }

    /// Update the status of a module
    pub fn update_status(&mut self, name: &str, status: ModuleStatus) {
        if let Some(entry) = self.entries.iter_mut().find(|e| e.genome.name == name) {
            entry.status = status;
        }
    }

    /// Record a health check for a module
    pub fn record_health_check(&mut self, check: ModuleHealthCheck) {
        if let Some(entry) = self
            .entries
            .iter_mut()
            .find(|e| e.genome.name == check.module_name)
        {
            if !check.healthy {
                entry.status = ModuleStatus::Degraded;
            }
            entry.last_health_check = Some(check);
        }
    }

    /// Get all registered modules
    pub fn all_modules(&self) -> &[ModuleRegistryEntry] {
        &self.entries
    }

    /// Get active modules
    pub fn active_modules(&self) -> Vec<&ModuleRegistryEntry> {
        self.entries
            .iter()
            .filter(|e| e.status == ModuleStatus::Active)
            .collect()
    }

    /// Get degraded modules (need attention)
    pub fn degraded_modules(&self) -> Vec<&ModuleRegistryEntry> {
        self.entries
            .iter()
            .filter(|e| e.status == ModuleStatus::Degraded)
            .collect()
    }

    /// Total energy cost of all active modules
    pub fn total_energy_cost(&self) -> u32 {
        self.entries
            .iter()
            .filter(|e| e.status == ModuleStatus::Active)
            .map(|e| e.genome.energy_cost)
            .sum()
    }

    /// Find a module by name
    pub fn find(&self, name: &str) -> Option<&ModuleRegistryEntry> {
        self.entries.iter().find(|e| e.genome.name == name)
    }

    /// Number of registered modules
    pub fn count(&self) -> usize {
        self.entries.len()
    }

    /// Generate a dependency graph (adjacency list)
    pub fn dependency_graph(&self) -> Vec<(String, Vec<String>)> {
        self.entries
            .iter()
            .map(|e| (e.genome.name.clone(), e.genome.dependencies.clone()))
            .collect()
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_genome_builder() {
        let genome = ModuleGenome::new("drp_orchestrator", "1.0.0")
            .with_description("Disaster Recovery & Test Recovery Orchestrator")
            .with_dependency("tokio")
            .with_dependency("serde")
            .with_energy_cost(700)
            .with_input("DisruptionEvent")
            .with_output("RecoveryPlan");

        assert_eq!(genome.name, "drp_orchestrator");
        assert_eq!(genome.version, "1.0.0");
        assert_eq!(genome.dependencies.len(), 2);
        assert_eq!(genome.energy_cost, 700);
        assert_eq!(genome.inputs, vec!["DisruptionEvent"]);
        assert_eq!(genome.outputs, vec!["RecoveryPlan"]);
    }

    #[test]
    fn test_genome_display() {
        let genome = ModuleGenome::new("test", "0.1.0")
            .with_dependency("dep1")
            .with_energy_cost(100);

        let display = format!("{}", genome);
        assert!(display.contains("test@0.1.0"));
        assert!(display.contains("cost=100"));
        assert!(display.contains("deps=1"));
    }

    #[test]
    fn test_complexity_ratio() {
        let genome = ModuleGenome::new("minimal", "1.0.0")
            .with_dependency("serde")
            .with_energy_cost(100);

        assert!((genome.complexity_ratio() - 0.01).abs() < 0.001);

        let complex = ModuleGenome::new("bloated", "1.0.0")
            .with_dependency("a")
            .with_dependency("b")
            .with_dependency("c")
            .with_dependency("d")
            .with_dependency("e")
            .with_energy_cost(50);

        assert!(complex.complexity_ratio() > genome.complexity_ratio());
    }

    #[test]
    fn test_registry_register_and_find() {
        let mut registry = ModuleRegistry::new();

        registry.register(ModuleGenome::new("drp", "1.0.0").with_energy_cost(700));
        registry.register(ModuleGenome::new("esg", "1.0.0").with_energy_cost(500));

        assert_eq!(registry.count(), 2);

        let drp = registry.find("drp");
        assert!(drp.is_some());
        assert_eq!(
            drp.expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            )
            .genome
            .energy_cost,
            700
        );
    }

    #[test]
    fn test_registry_duplicate_update() {
        let mut registry = ModuleRegistry::new();

        registry.register(ModuleGenome::new("test", "1.0.0").with_energy_cost(100));
        registry.register(ModuleGenome::new("test", "2.0.0").with_energy_cost(200));

        // Should update, not duplicate
        assert_eq!(registry.count(), 1);
        assert_eq!(
            registry
                .find("test")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .genome
                .version,
            "2.0.0"
        );
        assert_eq!(
            registry
                .find("test")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .genome
                .energy_cost,
            200
        );
    }

    #[test]
    fn test_registry_status_tracking() {
        let mut registry = ModuleRegistry::new();

        registry.register(ModuleGenome::new("active_mod", "1.0.0"));
        registry.register(ModuleGenome::new("degraded_mod", "1.0.0"));
        registry.register(ModuleGenome::new("dormant_mod", "1.0.0"));

        registry.update_status("active_mod", ModuleStatus::Active);
        registry.update_status("degraded_mod", ModuleStatus::Degraded);

        assert_eq!(registry.active_modules().len(), 1);
        assert_eq!(registry.degraded_modules().len(), 1);
    }

    #[test]
    fn test_total_energy_cost() {
        let mut registry = ModuleRegistry::new();

        registry.register(ModuleGenome::new("a", "1.0.0").with_energy_cost(100));
        registry.register(ModuleGenome::new("b", "1.0.0").with_energy_cost(200));
        registry.register(ModuleGenome::new("c", "1.0.0").with_energy_cost(300));

        registry.update_status("a", ModuleStatus::Active);
        registry.update_status("b", ModuleStatus::Active);
        // "c" stays dormant

        assert_eq!(registry.total_energy_cost(), 300); // Only active modules
    }

    #[test]
    fn test_dependency_graph() {
        let mut registry = ModuleRegistry::new();

        registry.register(
            ModuleGenome::new("a", "1.0.0")
                .with_dependency("b")
                .with_dependency("c"),
        );
        registry.register(ModuleGenome::new("b", "1.0.0").with_dependency("c"));
        registry.register(ModuleGenome::new("c", "1.0.0"));

        let graph = registry.dependency_graph();
        assert_eq!(graph.len(), 3);

        let a_deps = graph
            .iter()
            .find(|(n, _)| n == "a")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(a_deps.1, vec!["b", "c"]);
    }
}
