//! Octopus Brain - Distributed Semi-Autonomous Agent Architecture
//!
//! Inspired by the octopus nervous system:
//! - **Distributed**: 2/3 of neurons are in the tentacles, not the central brain
//! - **Semi-Autonomous**: Each tentacle can act independently for simple tasks
//! - **Coordinated**: Central brain intervenes only for complex, multi-tentacle tasks
//! - **Adaptive**: Tentacles learn from repeated actions independently
//!
//! Applied to ByeBut: 8 specialized "tentacles" (agent subsystems) that can
//! execute tasks semi-autonomously. The central brain delegates based on
//! task category and autonomy level. High-autonomy tentacles don't need
//! permission; low-autonomy ones request central approval.
//!
//! COHESIÓN: Every tentacle has a clear specialization and autonomy level
//! DISREGACIÓN: Tentacles operate independently; failure is isolated
//! INTUICIÓN: Autonomy levels adapt based on success history

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::{debug, info, warn};

// ─── Core Types ────────────────────────────────────────────────────────────

/// Task category — maps to tentacle specialization
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TaskCategory {
    /// Code generation and scaffolding
    CodeGeneration,
    /// Bug detection, diagnosis, and fixing
    Debugging,
    /// Web page navigation and data extraction
    WebBrowsing,
    /// File reading, writing, and organization
    FileSystem,
    /// Git operations (commit, push, branch)
    GitOperations,
    /// Shell command execution
    CommandExecution,
    /// Pattern mining from codebase and history
    PatternMining,
    /// Context tracking and state management
    ContextTracking,
}

/// The outcome of a tentacle execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TentacleOutcome {
    pub tentacle_id: String,
    pub category: TaskCategory,
    pub success: bool,
    pub output: String,
    pub duration_ms: u64,
    pub required_central_approval: bool,
    pub completed_at: DateTime<Utc>,
}

/// A task submitted to the octopus brain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OctopusTask {
    pub task_id: String,
    pub category: TaskCategory,
    pub description: String,
    pub payload: String,
    /// Urgency level — higher = bypass autonomy checks
    pub urgency: f64,
    pub submitted_at: DateTime<Utc>,
}

/// Decision from central brain about a task
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CentralDecision {
    /// Tentacle can proceed autonomously
    Approve,
    /// Task needs human review
    RequireHumanReview,
    /// Redirect to a different tentacle
    Redirect,
    /// Reject the task entirely
    Reject,
}

// ─── Tentacle ──────────────────────────────────────────────────────────────

/// A tentacle — semi-autonomous agent subsystem
///
/// Like an octopus tentacle with ~5000 neurons:
/// - Can perform simple actions independently
/// - Escalates complex decisions to central brain
/// - Learns from repeated execution (adjusts autonomy)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tentacle {
    /// Unique identifier
    pub id: String,
    /// What this tentacle specializes in
    pub specialization: TaskCategory,
    /// Autonomy level: 0.0 = always ask central, 1.0 = fully autonomous
    pub autonomy: f64,
    /// Number of neurons (capacity — concurrent task slots)
    pub neuron_count: u32,
    /// Successful executions count
    pub successes: u64,
    /// Failed executions count
    pub failures: u64,
    /// Current status
    pub active: bool,
    /// Last activity timestamp
    pub last_activity: DateTime<Utc>,
}

impl Tentacle {
    /// Create a new tentacle with given specialization and autonomy
    pub fn new(id: impl Into<String>, specialization: TaskCategory, autonomy: f64) -> Self {
        Self {
            id: id.into(),
            specialization,
            autonomy: autonomy.clamp(0.0, 1.0),
            neuron_count: 5000, // ~5000 neurons per tentacle
            successes: 0,
            failures: 0,
            active: true,
            last_activity: Utc::now(),
        }
    }

    /// Success rate (0.0 - 1.0)
    pub fn success_rate(&self) -> f64 {
        let total = self.successes + self.failures;
        if total == 0 {
            return 0.5; // Unknown → neutral
        }
        self.successes as f64 / total as f64
    }

    /// Whether this tentacle can act without central approval
    pub fn can_act_autonomously(&self, urgency: f64) -> bool {
        // High urgency can override autonomy restrictions
        let effective_autonomy = (self.autonomy + urgency * 0.2).min(1.0);
        effective_autonomy > 0.7
    }

    /// Record an execution outcome and adapt autonomy
    pub fn record_outcome(&mut self, success: bool) {
        if success {
            self.successes += 1;
            // Reward: increase autonomy slightly (max 0.95)
            self.autonomy = (self.autonomy + 0.01).min(0.95);
        } else {
            self.failures += 1;
            // Penalty: decrease autonomy more aggressively
            self.autonomy = (self.autonomy - 0.03).max(0.1);
        }
        self.last_activity = Utc::now();
    }

    /// Total tasks handled
    pub fn total_tasks(&self) -> u64 {
        self.successes + self.failures
    }
}

// ─── Octopus Brain ─────────────────────────────────────────────────────────

/// The Octopus Brain — distributed semi-autonomous agent system
///
/// Like the real octopus:
/// - Central brain (1/3 neurons): strategic decisions, coordination
/// - 8 tentacles (2/3 neurons): specialized, semi-autonomous execution
///
/// The central brain decides whether a tentacle can act on its own
/// or needs approval. Over time, tentacles earn higher autonomy
/// through successful execution (reinforcement learning).
pub struct OctopusBrain {
    tentacles: Vec<Tentacle>,
    /// History of all task outcomes
    history: Vec<TentacleOutcome>,
    /// Maximum history entries
    max_history: usize,
}

impl Default for OctopusBrain {
    fn default() -> Self {
        Self::new()
    }
}

impl OctopusBrain {
    /// Create the octopus brain with 8 default tentacles
    ///
    /// Autonomy levels are calibrated to ByeBut's risk profile:
    /// - FileSystem (0.95) — low risk, high frequency
    /// - CodeGeneration (0.90) — well-tested pipeline
    /// - CommandExecution (0.90) — sandboxed environment
    /// - GitOperations (0.85) — mostly safe, some risk
    /// - Debugging (0.80) — needs context
    /// - ContextTracking (0.80) — observational, low risk
    /// - PatternMining (0.75) — computationally heavy
    /// - WebBrowsing (0.70) — external dependency, highest risk
    pub fn new() -> Self {
        let tentacles = vec![
            Tentacle::new("tentacle_code_gen", TaskCategory::CodeGeneration, 0.90),
            Tentacle::new("tentacle_debugger", TaskCategory::Debugging, 0.80),
            Tentacle::new("tentacle_web", TaskCategory::WebBrowsing, 0.70),
            Tentacle::new("tentacle_fs", TaskCategory::FileSystem, 0.95),
            Tentacle::new("tentacle_git", TaskCategory::GitOperations, 0.85),
            Tentacle::new("tentacle_cmd", TaskCategory::CommandExecution, 0.90),
            Tentacle::new("tentacle_patterns", TaskCategory::PatternMining, 0.75),
            Tentacle::new("tentacle_context", TaskCategory::ContextTracking, 0.80),
        ];

        Self {
            tentacles,
            history: Vec::new(),
            max_history: 10_000,
        }
    }

    /// Submit a task to the brain and get a routing decision
    pub fn route_task(&self, task: &OctopusTask) -> (usize, CentralDecision) {
        // Find the matching tentacle
        let tentacle_idx = self
            .tentacles
            .iter()
            .position(|t| t.specialization == task.category && t.active)
            .unwrap_or(0); // Fallback to first tentacle

        let tentacle = &self.tentacles[tentacle_idx];

        // Central brain decision
        let decision = if tentacle.can_act_autonomously(task.urgency) {
            debug!(
                "🐙 Tentacle '{}' acting autonomously (autonomy={:.2})",
                tentacle.id, tentacle.autonomy
            );
            CentralDecision::Approve
        } else if tentacle.success_rate() < 0.5 {
            warn!(
                "🐙 Tentacle '{}' has low success rate ({:.1}%), requiring human review",
                tentacle.id,
                tentacle.success_rate() * 100.0
            );
            CentralDecision::RequireHumanReview
        } else {
            info!(
                "🐙 Tentacle '{}' needs central approval (autonomy={:.2})",
                tentacle.id, tentacle.autonomy
            );
            CentralDecision::RequireHumanReview
        };

        (tentacle_idx, decision)
    }

    /// Record the outcome of a task execution
    pub fn record_outcome(&mut self, tentacle_idx: usize, outcome: TentacleOutcome) {
        if let Some(tentacle) = self.tentacles.get_mut(tentacle_idx) {
            tentacle.record_outcome(outcome.success);
        }

        self.history.push(outcome);

        // Bound history
        if self.history.len() > self.max_history {
            let excess = self.history.len() - self.max_history;
            self.history.drain(..excess);
        }
    }

    /// Get all tentacles
    pub fn tentacles(&self) -> &[Tentacle] {
        &self.tentacles
    }

    /// Get a mutable reference to a tentacle
    pub fn tentacle_mut(&mut self, idx: usize) -> Option<&mut Tentacle> {
        self.tentacles.get_mut(idx)
    }

    /// Find tentacle by category
    pub fn find_tentacle(&self, category: TaskCategory) -> Option<&Tentacle> {
        self.tentacles.iter().find(|t| t.specialization == category)
    }

    /// Get system-wide statistics
    pub fn stats(&self) -> OctopusBrainStats {
        let total_successes: u64 = self.tentacles.iter().map(|t| t.successes).sum();
        let total_failures: u64 = self.tentacles.iter().map(|t| t.failures).sum();
        let active_count = self.tentacles.iter().filter(|t| t.active).count();
        let avg_autonomy = if self.tentacles.is_empty() {
            0.0
        } else {
            self.tentacles.iter().map(|t| t.autonomy).sum::<f64>() / self.tentacles.len() as f64
        };

        let total = total_successes + total_failures;

        OctopusBrainStats {
            total_tentacles: self.tentacles.len(),
            active_tentacles: active_count,
            total_tasks: total,
            overall_success_rate: if total > 0 {
                total_successes as f64 / total as f64
            } else {
                0.0
            },
            avg_autonomy,
            history_entries: self.history.len(),
        }
    }

    /// Get the most effective tentacle (highest success rate with min 10 tasks)
    pub fn most_effective(&self) -> Option<&Tentacle> {
        self.tentacles
            .iter()
            .filter(|t| t.total_tasks() >= 10)
            .max_by(|a, b| {
                a.success_rate()
                    .partial_cmp(&b.success_rate())
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    }

    /// Get the least effective tentacle (lowest success rate with min 10 tasks)
    pub fn least_effective(&self) -> Option<&Tentacle> {
        self.tentacles
            .iter()
            .filter(|t| t.total_tasks() >= 10)
            .min_by(|a, b| {
                a.success_rate()
                    .partial_cmp(&b.success_rate())
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    }

    /// Get autonomy summary per tentacle
    pub fn autonomy_summary(&self) -> HashMap<String, f64> {
        self.tentacles
            .iter()
            .map(|t| (t.id.clone(), t.autonomy))
            .collect()
    }
}

/// System-wide brain statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OctopusBrainStats {
    pub total_tentacles: usize,
    pub active_tentacles: usize,
    pub total_tasks: u64,
    pub overall_success_rate: f64,
    pub avg_autonomy: f64,
    pub history_entries: usize,
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tentacle_creation() {
        let t = Tentacle::new("test", TaskCategory::CodeGeneration, 0.9);
        assert_eq!(t.specialization, TaskCategory::CodeGeneration);
        assert!((t.autonomy - 0.9).abs() < 0.001);
        assert_eq!(t.neuron_count, 5000);
        assert!(t.active);
    }

    #[test]
    fn test_tentacle_autonomy_clamping() {
        let t = Tentacle::new("over", TaskCategory::Debugging, 1.5);
        assert!((t.autonomy - 1.0).abs() < 0.001);

        let t2 = Tentacle::new("under", TaskCategory::Debugging, -0.5);
        assert!((t2.autonomy - 0.0).abs() < 0.001);
    }

    #[test]
    fn test_tentacle_autonomous_action() {
        let t = Tentacle::new("high", TaskCategory::FileSystem, 0.95);
        assert!(t.can_act_autonomously(0.0));

        let t2 = Tentacle::new("low", TaskCategory::WebBrowsing, 0.3);
        assert!(!t2.can_act_autonomously(0.0));

        // High urgency should help
        assert!(!t2.can_act_autonomously(1.0)); // 0.3 + 0.2 * 1.0 = 0.5, below threshold
        assert!(!t2.can_act_autonomously(0.5)); // 0.3 + 0.1 = 0.4 → no
    }

    #[test]
    fn test_tentacle_adaptive_autonomy() {
        let mut t = Tentacle::new("adaptive", TaskCategory::Debugging, 0.50);

        // 10 successes should increase autonomy
        for _ in 0..10 {
            t.record_outcome(true);
        }
        assert!(t.autonomy > 0.50);
        assert!(t.successes == 10);

        // 5 failures should decrease autonomy
        let before_fail = t.autonomy;
        for _ in 0..5 {
            t.record_outcome(false);
        }
        assert!(t.autonomy < before_fail);
        assert!(t.failures == 5);
    }

    #[test]
    fn test_octopus_brain_default_tentacles() {
        let brain = OctopusBrain::new();
        assert_eq!(brain.tentacles().len(), 8);

        // All should be active
        let stats = brain.stats();
        assert_eq!(stats.total_tentacles, 8);
        assert_eq!(stats.active_tentacles, 8);
    }

    #[test]
    fn test_task_routing() {
        let brain = OctopusBrain::new();

        let task = OctopusTask {
            task_id: "task-1".to_string(),
            category: TaskCategory::FileSystem,
            description: "Read file".to_string(),
            payload: "{}".to_string(),
            urgency: 0.5,
            submitted_at: Utc::now(),
        };

        let (idx, decision) = brain.route_task(&task);
        let tentacle = &brain.tentacles()[idx];

        assert_eq!(tentacle.specialization, TaskCategory::FileSystem);
        assert_eq!(decision, CentralDecision::Approve); // FileSystem has 0.95 autonomy
    }

    #[test]
    fn test_task_routing_low_autonomy() {
        let mut brain = OctopusBrain::new();

        // Set web browsing tentacle to very low autonomy
        if let Some(t) = brain
            .tentacles
            .iter_mut()
            .find(|t| t.specialization == TaskCategory::WebBrowsing)
        {
            t.autonomy = 0.2;
        }

        let task = OctopusTask {
            task_id: "task-2".to_string(),
            category: TaskCategory::WebBrowsing,
            description: "Scrape page".to_string(),
            payload: "{}".to_string(),
            urgency: 0.0,
            submitted_at: Utc::now(),
        };

        let (_, decision) = brain.route_task(&task);
        assert_eq!(decision, CentralDecision::RequireHumanReview);
    }

    #[test]
    fn test_outcome_recording() {
        let mut brain = OctopusBrain::new();

        let outcome = TentacleOutcome {
            tentacle_id: "tentacle_code_gen".to_string(),
            category: TaskCategory::CodeGeneration,
            success: true,
            output: "Generated 45 files".to_string(),
            duration_ms: 1200,
            required_central_approval: false,
            completed_at: Utc::now(),
        };

        brain.record_outcome(0, outcome);

        let stats = brain.stats();
        assert_eq!(stats.total_tasks, 1);
        assert!(stats.overall_success_rate > 0.0);
    }

    #[test]
    fn test_find_tentacle_by_category() {
        let brain = OctopusBrain::new();

        let git = brain.find_tentacle(TaskCategory::GitOperations);
        assert!(git.is_some());
        assert_eq!(
            git.expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            )
            .specialization,
            TaskCategory::GitOperations
        );
    }

    #[test]
    fn test_autonomy_summary() {
        let brain = OctopusBrain::new();
        let summary = brain.autonomy_summary();

        assert_eq!(summary.len(), 8);
        assert!(summary.contains_key("tentacle_fs"));
        assert!((summary["tentacle_fs"] - 0.95).abs() < 0.001);
    }

    #[test]
    fn test_success_rate_with_no_tasks() {
        let t = Tentacle::new("fresh", TaskCategory::Debugging, 0.5);
        assert!((t.success_rate() - 0.5).abs() < 0.001); // Unknown → neutral
    }
}
