//! Mitochondrial System - Energy Efficiency & Quality Control
//!
//! Inspired by the mitochondrion — the most efficient energy converter in biology:
//! - **Electron Transport Chain**: Sequential processing pipeline with measurable energy gradient
//! - **ATP Synthase**: Output generation with 94.7% theoretical efficiency
//! - **Quality Control**: Apoptosis (programmed cell death) if efficiency drops below threshold
//! - **ROS Neutralization**: 99.9% of reactive oxygen species (errors) neutralized
//!
//! Applied to ByeBut: System health monitoring with pipeline-based efficiency tracking,
//! automatic degradation detection, and self-healing via controlled apoptosis (process restart).
//!
//! COHESIÓN: Every process stage contributes to measurable output
//! DISREGACIÓN: Stages are independent; can be profiled/replaced individually
//! INTUICIÓN: Efficiency trends predict failures before they happen

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use tracing::{info, warn};

// ─── Core Types ────────────────────────────────────────────────────────────

/// Health status of the system, determined by overall efficiency
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MitoHealthStatus {
    /// Overall score > 0.95 — all systems nominal
    Optimal,
    /// Overall score 0.85–0.95 — minor inefficiencies
    Healthy,
    /// Overall score 0.70–0.85 — performance degradation detected
    Degraded,
    /// Overall score < 0.70 — critical, apoptosis recommended
    Critical,
}

/// A single stage in the electron transport chain (processing pipeline)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessStage {
    /// Stage name (e.g., "request_parsing", "auth_validation", "db_query")
    pub name: String,
    /// Input energy (resources consumed — CPU ms, memory MB, network calls)
    pub input_energy: f64,
    /// Output energy (useful work produced)
    pub output_energy: f64,
    /// Leakage (wasted resources — retries, timeouts, cache misses)
    pub leakage: f64,
    /// Error count in this stage (analogous to ROS — reactive oxygen species)
    pub error_count: u64,
    /// Total requests processed through this stage
    pub total_processed: u64,
}

impl ProcessStage {
    /// Create a new stage with initial values
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            input_energy: 0.0,
            output_energy: 0.0,
            leakage: 0.0,
            error_count: 0,
            total_processed: 0,
        }
    }

    /// Efficiency of this stage (output / input)
    pub fn efficiency(&self) -> f64 {
        if self.input_energy <= 0.0 {
            return 1.0; // No input = no waste
        }
        (self.output_energy / self.input_energy).min(1.0)
    }

    /// Error rate (errors / total processed)
    pub fn error_rate(&self) -> f64 {
        if self.total_processed == 0 {
            return 0.0;
        }
        self.error_count as f64 / self.total_processed as f64
    }

    /// Record a processing event through this stage
    pub fn record(&mut self, input: f64, output: f64, leaked: f64, had_error: bool) {
        self.input_energy += input;
        self.output_energy += output;
        self.leakage += leaked;
        self.total_processed += 1;
        if had_error {
            self.error_count += 1;
        }
    }
}

/// Energy gradient across the pipeline (analogous to proton motive force)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnergyGradient {
    /// Total energy available (sum of all stage outputs)
    pub potential: f64,
    /// Total energy leaked (sum of all stage leakage)
    pub leakage: f64,
    /// Overall efficiency across the pipeline
    pub efficiency: f64,
    /// Number of stages contributing
    pub stages: usize,
}

impl Default for EnergyGradient {
    fn default() -> Self {
        Self {
            potential: 0.0,
            leakage: 0.0,
            efficiency: 1.0,
            stages: 0,
        }
    }
}

/// Comprehensive health metrics (Kleiber's Law applied to software)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemHealthMetrics {
    /// Pipeline efficiency (target: > 0.90)
    pub energy_efficiency: f64,
    /// Error neutralization rate (target: > 0.999)
    pub error_neutralization_rate: f64,
    /// System stability / homeostasis (target: > 0.95)
    pub homeostasis_score: f64,
    /// Technical debt cleanup rate (target: > 0.80)
    pub debt_apoptosis_rate: f64,
    /// Overall health status
    pub status: MitoHealthStatus,
    /// Timestamp of measurement
    pub measured_at: DateTime<Utc>,
}

impl SystemHealthMetrics {
    /// Calculate overall score (weighted average of all metrics)
    pub fn overall_score(&self) -> f64 {
        self.energy_efficiency * 0.30
            + self.error_neutralization_rate * 0.30
            + self.homeostasis_score * 0.20
            + self.debt_apoptosis_rate * 0.20
    }

    /// Determine health status from overall score
    pub fn classify(&self) -> MitoHealthStatus {
        let score = self.overall_score();
        if score > 0.95 {
            MitoHealthStatus::Optimal
        } else if score > 0.85 {
            MitoHealthStatus::Healthy
        } else if score > 0.70 {
            MitoHealthStatus::Degraded
        } else {
            MitoHealthStatus::Critical
        }
    }
}

/// Apoptosis decision — programmed shutdown of a degraded component
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApoptosisDecision {
    /// Component that should be shut down
    pub component: String,
    /// Reason for apoptosis
    pub reason: String,
    /// Current efficiency of the component
    pub current_efficiency: f64,
    /// Minimum required efficiency
    pub threshold: f64,
    /// Should this component be restarted after shutdown?
    pub should_restart: bool,
    /// Priority (1 = highest)
    pub priority: u8,
    pub decided_at: DateTime<Utc>,
}

/// Configuration for the mitochondrial system
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MitoConfig {
    /// Minimum pipeline efficiency before triggering degraded status (0.0 - 1.0)
    pub min_efficiency: f64,
    /// Maximum error rate before triggering apoptosis (0.0 - 1.0)
    pub max_error_rate: f64,
    /// Number of historical metrics to retain for trend analysis
    pub history_window: usize,
    /// Enable automatic apoptosis decisions
    pub auto_apoptosis: bool,
    /// Homeostasis target — desired stability score
    pub homeostasis_target: f64,
}

impl Default for MitoConfig {
    fn default() -> Self {
        Self {
            min_efficiency: 0.90,  // 90% minimum (mitochondria: 94.7%)
            max_error_rate: 0.001, // 0.1% max errors (mitochondria: 0.1% ROS leakage)
            history_window: 100,   // Last 100 measurements
            auto_apoptosis: true,
            homeostasis_target: 0.95,
        }
    }
}

// ─── Mitochondrial System ──────────────────────────────────────────────────

/// The Mitochondrial System — energy-efficient processing with quality control
///
/// Models software system health as a biological mitochondrion:
/// - Processing pipeline = Electron Transport Chain
/// - System output = ATP synthesis
/// - Errors/waste = Reactive Oxygen Species
/// - Process restart = Apoptosis + Mitosis
pub struct MitochondrialSystem {
    /// Processing stages (electron transport chain)
    stages: Vec<ProcessStage>,
    /// Configuration
    config: MitoConfig,
    /// Historical metrics for trend analysis
    history: VecDeque<SystemHealthMetrics>,
    /// Pending apoptosis decisions
    apoptosis_queue: Vec<ApoptosisDecision>,
    /// Total ATP generated (cumulative useful output)
    total_atp: f64,
    /// Total glucose consumed (cumulative input)
    total_glucose: f64,
}

impl Default for MitochondrialSystem {
    fn default() -> Self {
        Self::new()
    }
}

impl MitochondrialSystem {
    /// Create with default ByeBut processing stages
    pub fn new() -> Self {
        Self::with_config(MitoConfig::default())
    }

    /// Create with custom configuration
    pub fn with_config(config: MitoConfig) -> Self {
        // Default stages mirror the ByeBut request pipeline
        let stages = vec![
            ProcessStage::new("request_ingestion"), // Complex I: NADH dehydrogenase
            ProcessStage::new("auth_validation"),   // Complex II: Succinate dehydrogenase
            ProcessStage::new("business_logic"),    // Complex III: Cytochrome bc1
            ProcessStage::new("data_persistence"),  // Complex IV: Cytochrome c oxidase
            ProcessStage::new("response_synthesis"), // ATP Synthase
        ];

        Self {
            stages,
            config,
            history: VecDeque::with_capacity(100),
            apoptosis_queue: Vec::new(),
            total_atp: 0.0,
            total_glucose: 0.0,
        }
    }

    /// Record a processing event through the pipeline
    ///
    /// Like glucose entering the mitochondrion:
    /// - `input_energy`: Total resources consumed (CPU time, memory, I/O)
    /// - `stage_outputs`: Energy output from each stage
    /// - `stage_leakage`: Wasted resources per stage (retries, cache misses)
    /// - `stage_errors`: Whether each stage had an error
    pub fn process_event(
        &mut self,
        input_energy: f64,
        stage_outputs: &[f64],
        stage_leakage: &[f64],
        stage_errors: &[bool],
    ) {
        let num_stages = self
            .stages
            .len()
            .min(stage_outputs.len())
            .min(stage_leakage.len())
            .min(stage_errors.len());

        let energy_per_stage = input_energy / num_stages as f64;

        for i in 0..num_stages {
            self.stages[i].record(
                energy_per_stage,
                stage_outputs[i],
                stage_leakage[i],
                stage_errors[i],
            );
        }

        self.total_glucose += input_energy;
        self.total_atp += stage_outputs.iter().sum::<f64>();
    }

    /// Calculate the energy gradient across all stages
    pub fn energy_gradient(&self) -> EnergyGradient {
        let total_input: f64 = self.stages.iter().map(|s| s.input_energy).sum();
        let total_output: f64 = self.stages.iter().map(|s| s.output_energy).sum();
        let total_leakage: f64 = self.stages.iter().map(|s| s.leakage).sum();

        let efficiency = if total_input > 0.0 {
            total_output / total_input
        } else {
            1.0
        };

        EnergyGradient {
            potential: total_output,
            leakage: total_leakage,
            efficiency: efficiency.min(1.0),
            stages: self.stages.len(),
        }
    }

    /// Calculate overall pipeline efficiency (ATP / Glucose ratio)
    pub fn calculate_efficiency(&self) -> f64 {
        if self.total_glucose <= 0.0 {
            return 1.0;
        }
        (self.total_atp / self.total_glucose).min(1.0)
    }

    /// Calculate comprehensive health metrics
    pub fn health_metrics(&self) -> SystemHealthMetrics {
        let gradient = self.energy_gradient();

        // Error neutralization rate
        let total_errors: u64 = self.stages.iter().map(|s| s.error_count).sum();
        let total_processed: u64 = self.stages.iter().map(|s| s.total_processed).sum();
        let error_neutralization = if total_processed > 0 {
            1.0 - (total_errors as f64 / total_processed as f64)
        } else {
            1.0
        };

        // Homeostasis score — measure stability from history
        let homeostasis = self.calculate_homeostasis();

        // Debt apoptosis rate — ratio of resolved apoptosis decisions
        let debt_apoptosis = if self.apoptosis_queue.is_empty() {
            1.0 // No pending decisions = clean
        } else {
            // More pending decisions = lower score
            1.0 / (1.0 + self.apoptosis_queue.len() as f64 * 0.1)
        };

        let mut metrics = SystemHealthMetrics {
            energy_efficiency: gradient.efficiency,
            error_neutralization_rate: error_neutralization,
            homeostasis_score: homeostasis,
            debt_apoptosis_rate: debt_apoptosis,
            status: MitoHealthStatus::Optimal, // Will be recalculated
            measured_at: Utc::now(),
        };

        metrics.status = metrics.classify();
        metrics
    }

    /// Measure homeostasis (stability) from historical metrics
    fn calculate_homeostasis(&self) -> f64 {
        if self.history.len() < 2 {
            return self.config.homeostasis_target;
        }

        // Calculate variance in efficiency over time
        let efficiencies: Vec<f64> = self.history.iter().map(|m| m.energy_efficiency).collect();
        let mean = efficiencies.iter().sum::<f64>() / efficiencies.len() as f64;
        let variance = efficiencies.iter().map(|e| (e - mean).powi(2)).sum::<f64>()
            / efficiencies.len() as f64;

        // Low variance = high homeostasis
        // Variance of 0 → score 1.0; variance of 0.1 → score ~0.5
        let stability = 1.0 / (1.0 + variance * 20.0);
        stability.min(1.0)
    }

    /// Record current metrics into history and check for apoptosis triggers
    pub fn checkpoint(&mut self) {
        let metrics = self.health_metrics();

        info!(
            "🔋 Mitochondrial checkpoint: efficiency={:.1}%, errors_neutralized={:.3}%, status={:?}",
            metrics.energy_efficiency * 100.0,
            metrics.error_neutralization_rate * 100.0,
            metrics.status
        );

        // Check apoptosis triggers
        if self.config.auto_apoptosis {
            self.check_apoptosis_triggers(&metrics);
        }

        // Store in history
        self.history.push_back(metrics);
        if self.history.len() > self.config.history_window {
            self.history.pop_front();
        }
    }

    /// Check if any stage needs apoptosis (controlled shutdown)
    fn check_apoptosis_triggers(&mut self, metrics: &SystemHealthMetrics) {
        // Check each stage individually
        for stage in &self.stages {
            let eff = stage.efficiency();
            let err_rate = stage.error_rate();

            if eff < self.config.min_efficiency || err_rate > self.config.max_error_rate {
                let decision = ApoptosisDecision {
                    component: stage.name.clone(),
                    reason: if eff < self.config.min_efficiency {
                        format!(
                            "Efficiency {:.1}% below threshold {:.1}%",
                            eff * 100.0,
                            self.config.min_efficiency * 100.0
                        )
                    } else {
                        format!(
                            "Error rate {:.3}% exceeds threshold {:.3}%",
                            err_rate * 100.0,
                            self.config.max_error_rate * 100.0
                        )
                    },
                    current_efficiency: eff,
                    threshold: self.config.min_efficiency,
                    should_restart: true,
                    priority: match metrics.status {
                        MitoHealthStatus::Critical => 1,
                        MitoHealthStatus::Degraded => 2,
                        _ => 3,
                    },
                    decided_at: Utc::now(),
                };

                warn!(
                    "🔋 Apoptosis triggered for '{}': {}",
                    decision.component, decision.reason
                );

                self.apoptosis_queue.push(decision);
            }
        }
    }

    /// Queue a manual apoptosis decision for a named stage (API-driven).
    /// Returns the decision if a matching stage exists.
    pub fn request_apoptosis(
        &mut self,
        component: &str,
        reason: &str,
    ) -> Option<ApoptosisDecision> {
        let stage = self
            .stages
            .iter()
            .find(|s| s.name == component || s.name.contains(component))?;
        let decision = ApoptosisDecision {
            component: stage.name.clone(),
            reason: reason.to_string(),
            current_efficiency: stage.efficiency(),
            threshold: self.config.min_efficiency,
            should_restart: true,
            priority: 1,
            decided_at: Utc::now(),
        };
        self.apoptosis_queue.push(decision.clone());
        Some(decision)
    }

    /// Get pending apoptosis decisions (sorted by priority)
    pub fn pending_apoptosis(&self) -> &[ApoptosisDecision] {
        &self.apoptosis_queue
    }

    /// Clear apoptosis queue after decisions have been acted upon
    pub fn clear_apoptosis_queue(&mut self) {
        self.apoptosis_queue.clear();
    }

    /// Get all processing stages
    pub fn stages(&self) -> &[ProcessStage] {
        &self.stages
    }

    /// Get the least efficient stage (bottleneck)
    pub fn bottleneck(&self) -> Option<&ProcessStage> {
        self.stages
            .iter()
            .filter(|s| s.total_processed > 0)
            .min_by(|a, b| {
                a.efficiency()
                    .partial_cmp(&b.efficiency())
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    }

    /// Get historical metrics
    pub fn history(&self) -> &VecDeque<SystemHealthMetrics> {
        &self.history
    }

    /// Predict time until degradation based on efficiency trend
    pub fn predict_degradation(&self) -> Option<String> {
        if self.history.len() < 5 {
            return None;
        }

        let recent: Vec<f64> = self
            .history
            .iter()
            .rev()
            .take(10)
            .map(|m| m.energy_efficiency)
            .collect();

        // Simple linear regression on recent efficiency values
        let n = recent.len() as f64;
        let sum_x: f64 = (0..recent.len()).map(|i| i as f64).sum();
        let sum_y: f64 = recent.iter().sum();
        let sum_xy: f64 = recent.iter().enumerate().map(|(i, y)| i as f64 * y).sum();
        let sum_xx: f64 = (0..recent.len()).map(|i| (i as f64).powi(2)).sum();

        let slope = (n * sum_xy - sum_x * sum_y) / (n * sum_xx - sum_x.powi(2));

        if slope >= 0.0 {
            return Some("Efficiency stable or improving — no degradation predicted".to_string());
        }

        // How many checkpoints until we hit min_efficiency?
        let current_eff = recent[0];
        let target = self.config.min_efficiency;

        if current_eff <= target {
            return Some("Already below minimum efficiency threshold".to_string());
        }

        let checkpoints_until = (current_eff - target) / slope.abs();
        Some(format!(
            "At current trend, efficiency will drop below {:.0}% in ~{:.0} checkpoints",
            target * 100.0,
            checkpoints_until
        ))
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_process_stage_efficiency() {
        let mut stage = ProcessStage::new("test_stage");
        stage.record(100.0, 95.0, 5.0, false);

        assert!((stage.efficiency() - 0.95).abs() < 0.01);
        assert_eq!(stage.error_rate(), 0.0);
        assert_eq!(stage.total_processed, 1);
    }

    #[test]
    fn test_process_stage_error_rate() {
        let mut stage = ProcessStage::new("test_stage");
        // 10 events, 2 errors
        for i in 0..10 {
            stage.record(10.0, 9.0, 1.0, i < 2);
        }

        assert!((stage.error_rate() - 0.2).abs() < 0.01);
    }

    #[test]
    fn test_mitochondrial_system_new() {
        let mito = MitochondrialSystem::new();
        assert_eq!(mito.stages.len(), 5); // 5 complexes like real mitochondria
        assert!((mito.calculate_efficiency() - 1.0).abs() < 0.01); // No input yet
    }

    #[test]
    fn test_process_event_efficiency() {
        let mut mito = MitochondrialSystem::new();

        // Simulate a highly efficient processing event
        mito.process_event(
            100.0,                                // 100 units input
            &[18.0, 18.0, 19.0, 19.0, 20.0],      // 94 units output (94%)
            &[0.5, 0.5, 0.5, 0.5, 0.0],           // 2 units leaked
            &[false, false, false, false, false], // No errors
        );

        let efficiency = mito.calculate_efficiency();
        assert!(
            efficiency > 0.90,
            "Efficiency should be > 90%, got {:.2}",
            efficiency
        );
    }

    #[test]
    fn test_energy_gradient() {
        let mut mito = MitochondrialSystem::new();

        mito.process_event(
            100.0,
            &[15.0, 15.0, 15.0, 15.0, 15.0],
            &[2.0, 2.0, 2.0, 2.0, 2.0],
            &[false, false, false, false, false],
        );

        let gradient = mito.energy_gradient();
        assert_eq!(gradient.stages, 5);
        assert!(gradient.efficiency > 0.0);
        assert!(gradient.leakage > 0.0);
    }

    #[test]
    fn test_health_metrics_optimal() {
        let mut mito = MitochondrialSystem::new();

        // 10 highly efficient events
        for _ in 0..10 {
            mito.process_event(
                100.0,
                &[19.0, 19.0, 19.0, 19.0, 19.0],
                &[0.1, 0.1, 0.1, 0.1, 0.1],
                &[false, false, false, false, false],
            );
        }

        let metrics = mito.health_metrics();
        assert!(
            metrics.energy_efficiency > 0.90,
            "Should be highly efficient: {:.2}",
            metrics.energy_efficiency
        );
        assert!(metrics.error_neutralization_rate > 0.99);
    }

    #[test]
    fn test_apoptosis_trigger() {
        let config = MitoConfig {
            min_efficiency: 0.90,
            max_error_rate: 0.01,
            auto_apoptosis: true,
            ..Default::default()
        };

        let mut mito = MitochondrialSystem::with_config(config);

        // Simulate very inefficient processing (lots of errors)
        for _ in 0..50 {
            mito.process_event(
                100.0,
                &[5.0, 5.0, 5.0, 5.0, 5.0],      // Very low output
                &[10.0, 10.0, 10.0, 10.0, 10.0], // High leakage
                &[true, true, true, true, true], // All errors
            );
        }

        mito.checkpoint();

        assert!(
            !mito.pending_apoptosis().is_empty(),
            "Should trigger apoptosis"
        );
    }

    #[test]
    fn test_bottleneck_detection() {
        let mut mito = MitochondrialSystem::new();

        // Make stage 2 (auth_validation) the bottleneck
        mito.stages[0].record(100.0, 95.0, 5.0, false);
        mito.stages[1].record(100.0, 30.0, 70.0, true); // Bad stage
        mito.stages[2].record(100.0, 90.0, 10.0, false);
        mito.stages[3].record(100.0, 92.0, 8.0, false);
        mito.stages[4].record(100.0, 93.0, 7.0, false);

        let bottleneck = mito.bottleneck();
        assert!(bottleneck.is_some());
        assert_eq!(
            bottleneck
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .name,
            "auth_validation"
        );
    }

    #[test]
    fn test_health_status_classification() {
        let metrics = SystemHealthMetrics {
            energy_efficiency: 0.99,
            error_neutralization_rate: 0.999,
            homeostasis_score: 0.98,
            debt_apoptosis_rate: 0.95,
            status: MitoHealthStatus::Optimal,
            measured_at: Utc::now(),
        };

        assert_eq!(metrics.classify(), MitoHealthStatus::Optimal);

        let degraded = SystemHealthMetrics {
            energy_efficiency: 0.60,
            error_neutralization_rate: 0.90,
            homeostasis_score: 0.70,
            debt_apoptosis_rate: 0.80,
            status: MitoHealthStatus::Degraded,
            measured_at: Utc::now(),
        };

        assert_eq!(degraded.classify(), MitoHealthStatus::Degraded);
    }

    #[test]
    fn test_no_degradation_prediction_with_insufficient_data() {
        let mito = MitochondrialSystem::new();
        assert!(mito.predict_degradation().is_none());
    }
}
