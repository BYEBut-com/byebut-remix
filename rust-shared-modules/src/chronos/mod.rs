//! CHRONOS - Smart Dependency & Build Orchestration System
//!
//! Provides ML-enhanced semantic version resolution, predictive conflict detection,
//! DAG-based parallel build optimization, and deep BICC cache integration.

pub mod bicc_extension;
pub mod build_optimizer;
pub mod conflict_detector;
pub mod dep_resolver;

pub use bicc_extension::{ChronosBiccExtension, DependencyCacheEntry};
pub use build_optimizer::{BuildOptimizationPlan, BuildOptimizer, BuildStage};
pub use conflict_detector::{
    ConflictAuditReport, ConflictDetector, ConflictSeverity, PredictedConflict,
};
pub use dep_resolver::{DependencyNode, DependencyResolver, ResolutionPlan};

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChronosBuildReport {
    pub engine_version: String,
    pub timestamp: String,
    pub resolution: ResolutionPlan,
    pub conflicts: ConflictAuditReport,
    pub optimization: BuildOptimizationPlan,
    pub cache_manifest: Vec<DependencyCacheEntry>,
}

pub struct ChronosEngine {
    resolver: DependencyResolver,
    conflict_detector: ConflictDetector,
    build_optimizer: BuildOptimizer,
    bicc_ext: ChronosBiccExtension,
}

impl ChronosEngine {
    pub fn new(target_triple: &str) -> Self {
        Self {
            resolver: DependencyResolver::new(),
            conflict_detector: ConflictDetector::new(),
            build_optimizer: BuildOptimizer::new(),
            bicc_ext: ChronosBiccExtension::new(target_triple),
        }
    }

    pub fn resolver(&self) -> &DependencyResolver {
        &self.resolver
    }

    pub fn conflict_detector(&self) -> &ConflictDetector {
        &self.conflict_detector
    }

    pub fn build_optimizer(&self) -> &BuildOptimizer {
        &self.build_optimizer
    }

    pub fn bicc_ext(&self) -> &ChronosBiccExtension {
        &self.bicc_ext
    }

    /// Orchestrate dependency resolution and build graph analysis
    pub fn orchestrate_build(
        &self,
        manifest_deps: &[(String, String, String)],
        conflict_pairs: &[(&str, &str, &str)],
        crates: &[String],
        dag_deps: &HashMap<String, Vec<String>>,
    ) -> ChronosBuildReport {
        let resolution = self.resolver.resolve(manifest_deps);
        let conflicts = self.conflict_detector.audit_manifest_pairs(conflict_pairs);
        let optimization = self.build_optimizer.optimize_dag(crates, dag_deps);

        let dep_pairs: Vec<(String, String)> = resolution
            .resolved_tree
            .iter()
            .map(|n| (n.package_name.clone(), n.resolved_version.clone()))
            .collect();
        let cache_manifest = self.bicc_ext.cache_manifest_for_tree(&dep_pairs);

        ChronosBuildReport {
            engine_version: "1.0.0-alpha".to_string(),
            timestamp: "2026-10-26T08:35:00Z".to_string(),
            resolution,
            conflicts,
            optimization,
            cache_manifest,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_chronos_workflow_orchestrates_clean_build() {
        let engine = ChronosEngine::new("x86_64-pc-windows-msvc");

        let manifest_deps = vec![
            ("tokio".into(), "^1.40.0".into(), "cargo".into()),
            ("serde".into(), "1.0.190".into(), "cargo".into()),
        ];

        let conflict_pairs = vec![("serde", "1.0.190", "1.0.190")];

        let crates = vec!["rust-shared-modules".into(), "rust-sidecar-core".into()];
        let mut dag = HashMap::new();
        dag.insert(
            "rust-sidecar-core".into(),
            vec!["rust-shared-modules".into()],
        );

        let report = engine.orchestrate_build(&manifest_deps, &conflict_pairs, &crates, &dag);

        assert_eq!(report.resolution.total_dependencies, 2);
        assert_eq!(report.conflicts.conflicts_detected, 0);
        assert_eq!(report.optimization.total_stages, 2);
        assert_eq!(report.cache_manifest.len(), 2);
        assert!(report.cache_manifest[0]
            .bicc_uri
            .starts_with("bicc://dependencies/"));
    }
}
