//! CHRONOS - Parallel Build Optimizer
//!
//! Analyzes compilation dependency graphs, determines topological build tiers,
//! and schedules parallel crate compilation batches to minimize critical path duration.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildStage {
    pub stage_index: usize,
    pub parallel_crates: Vec<String>,
    pub estimated_duration_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildOptimizationPlan {
    pub total_crates: usize,
    pub critical_path_length: usize,
    pub total_stages: usize,
    pub sequential_duration_sec: f64,
    pub optimized_duration_sec: f64,
    pub build_time_reduction_pct: f64,
    pub stages: Vec<BuildStage>,
}

pub struct BuildOptimizer;

impl Default for BuildOptimizer {
    fn default() -> Self {
        Self::new()
    }
}

impl BuildOptimizer {
    pub fn new() -> Self {
        Self
    }

    /// Optimize build DAG into parallel execution stages
    pub fn optimize_dag(
        &self,
        crates: &[String],
        // crate -> direct dependencies that must compile BEFORE it
        dependencies: &HashMap<String, Vec<String>>,
    ) -> BuildOptimizationPlan {
        let mut completed: HashSet<String> = HashSet::new();
        let mut remaining: HashSet<String> = crates.iter().cloned().collect();
        let mut stages = Vec::new();
        let mut stage_idx = 0;

        let default_crate_duration = 4.5f64;
        let seq_duration = crates.len() as f64 * default_crate_duration;

        while !remaining.is_empty() {
            // Find all crates whose dependencies have all been completed
            let mut ready: Vec<String> = remaining
                .iter()
                .filter(|c| {
                    if let Some(deps) = dependencies.get(*c) {
                        deps.iter().all(|d| completed.contains(d))
                    } else {
                        true
                    }
                })
                .cloned()
                .collect();

            if ready.is_empty() {
                // Circular or external dependency: take first remaining to break deadlock
                let forced = remaining.iter().next().expect("remaining.iter().next() must succeed").clone();
                ready.push(forced);
            }

            for r in &ready {
                remaining.remove(r);
                completed.insert(r.clone());
            }

            stages.push(BuildStage {
                stage_index: stage_idx,
                parallel_crates: ready,
                estimated_duration_sec: default_crate_duration,
            });

            stage_idx += 1;
        }

        let opt_duration = stages.len() as f64 * default_crate_duration;
        let reduction = if seq_duration > 0.0 {
            ((seq_duration - opt_duration) / seq_duration) * 100.0
        } else {
            0.0
        };

        BuildOptimizationPlan {
            total_crates: crates.len(),
            critical_path_length: stages.len(),
            total_stages: stages.len(),
            sequential_duration_sec: seq_duration,
            optimized_duration_sec: opt_duration,
            build_time_reduction_pct: (reduction * 10.0).round() / 10.0,
            stages,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_independent_crates_into_parallel_stages() {
        let optimizer = BuildOptimizer::new();
        let crates = vec![
            "rust-shared-modules".to_string(),
            "rust-sidecar-core".to_string(),
            "rust-media-sidecar".to_string(),
            "rust-prediction-sidecar".to_string(),
            "express-server".to_string(),
        ];

        let mut deps = HashMap::new();
        // sidecars depend on rust-shared-modules
        deps.insert(
            "rust-sidecar-core".into(),
            vec!["rust-shared-modules".into()],
        );
        deps.insert(
            "rust-media-sidecar".into(),
            vec!["rust-shared-modules".into()],
        );
        deps.insert(
            "rust-prediction-sidecar".into(),
            vec!["rust-shared-modules".into()],
        );
        // server depends on all sidecars
        deps.insert(
            "express-server".into(),
            vec![
                "rust-sidecar-core".into(),
                "rust-media-sidecar".into(),
                "rust-prediction-sidecar".into(),
            ],
        );

        let plan = optimizer.optimize_dag(&crates, &deps);
        assert_eq!(plan.total_crates, 5);
        assert_eq!(plan.total_stages, 3); // Stage 0: shared, Stage 1: 3 sidecars in parallel, Stage 2: server
        assert_eq!(plan.stages[1].parallel_crates.len(), 3);
        assert!(plan.build_time_reduction_pct >= 40.0);
    }
}
