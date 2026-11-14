// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Tick Scheduler - Unreal Engine Tick Groups Pattern
//!
//! Based on Unreal Engine's tick groups with budgets:
//! - PrePhysics, DuringPhysics, PostPhysics, PostUpdateWork
//! - If a phase exceeds budget, it's deferred to next frame
//! - Never tumbles the frame like a flat loop would
//!
//! Adapted for ByeBut Rust Sidecar:
//! - Nervio: Critical events (heartbeat, kill-switch) - 1ms, must complete
//! - Policy: Rules (curfew, NLP) - 5ms, must complete
//! - Swarm: Agent dispatch (max 4 concurrent) - 10ms
//! - EsgMerkle: Batch CO₂ async - 50ms, can defer
//! - Automation: Doc, Quality, Security, CI/CD - 50ms, can defer

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

/// Tick group with budget constraint
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TickGroup {
    /// Critical events (heartbeat, kill-switch) - 1ms, must complete
    Nervio { budget_ms: u16 },
    /// Rules (curfew, NLP) - 5ms, must complete
    Policy { budget_ms: u16 },
    /// Agent dispatch (max 4 concurrent) - 10ms
    Swarm { budget_ms: u16 },
    /// Batch CO₂ async - 50ms, can defer
    EsgMerkle { budget_ms: u16 },
    /// Automation tasks (doc, quality, security, CI/CD) - 50ms, can defer
    Automation { budget_ms: u16 },
}

impl TickGroup {
    pub fn budget_ms(&self) -> u16 {
        match self {
            TickGroup::Nervio { budget_ms } => *budget_ms,
            TickGroup::Policy { budget_ms } => *budget_ms,
            TickGroup::Swarm { budget_ms } => *budget_ms,
            TickGroup::EsgMerkle { budget_ms } => *budget_ms,
            TickGroup::Automation { budget_ms } => *budget_ms,
        }
    }

    pub fn can_defer(&self) -> bool {
        match self {
            TickGroup::Nervio { .. } => false,   // Never defer critical events
            TickGroup::Policy { .. } => false,   // Never defer policy
            TickGroup::Swarm { .. } => false,    // Never defer swarm dispatch
            TickGroup::EsgMerkle { .. } => true, // Can defer batch processing
            TickGroup::Automation { .. } => true, // Can defer automation tasks
        }
    }

    pub fn name(&self) -> &'static str {
        match self {
            TickGroup::Nervio { .. } => "Nervio",
            TickGroup::Policy { .. } => "Policy",
            TickGroup::Swarm { .. } => "Swarm",
            TickGroup::EsgMerkle { .. } => "EsgMerkle",
            TickGroup::Automation { .. } => "Automation",
        }
    }
}

/// Result of a tick execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TickResult {
    /// Task completed within budget
    Completed { duration_ms: u64 },
    /// Task deferred to next frame (only for deferrable groups)
    Deferred { reason: String },
    /// Task exceeded budget (warning)
    OverBudget { exceeded_ms: u64 },
}

/// Trait for tasks that can be ticked by the scheduler
pub trait TickTask: Send + Sync {
    /// Execute the task with given budget
    fn tick(&self, budget_ms: u16) -> TickResult;

    /// Whether this task can be deferred to next frame
    fn can_defer(&self) -> bool;

    /// Which tick group this task belongs to
    fn group(&self) -> TickGroup;

    /// Unique identifier for this task
    fn task_id(&self) -> String;
}

/// Metrics for tick scheduler performance
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TickMetrics {
    pub total_frames: u64,
    pub frames_with_deferred: u64,
    pub frames_with_overbudget: u64,
    pub total_tasks_completed: u64,
    pub total_tasks_deferred: u64,
    pub total_overbudget_ms: u64,
    pub group_metrics: HashMap<String, GroupMetrics>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GroupMetrics {
    pub total_ticks: u64,
    pub completed: u64,
    pub deferred: u64,
    pub overbudget: u64,
    pub avg_duration_ms: f64,
    pub max_duration_ms: u64,
}

/// Tick scheduler that manages tasks in groups with budgets
pub struct TickScheduler {
    tasks: Arc<RwLock<Vec<Arc<dyn TickTask>>>>,
    metrics: Arc<RwLock<TickMetrics>>,
    frame_interval_ms: u64,
    running: Arc<AtomicBool>,
    active_tasks: Arc<AtomicUsize>,
}

impl TickScheduler {
    /// Create a new tick scheduler with default frame interval (100ms)
    pub fn new() -> Self {
        Self {
            tasks: Arc::new(RwLock::new(Vec::new())),
            metrics: Arc::new(RwLock::new(TickMetrics::default())),
            frame_interval_ms: 100,
            running: Arc::new(AtomicBool::new(true)),
            active_tasks: Arc::new(AtomicUsize::new(0)),
        }
    }

    /// Create a new tick scheduler with custom frame interval
    pub fn with_interval(frame_interval_ms: u64) -> Self {
        Self {
            tasks: Arc::new(RwLock::new(Vec::new())),
            metrics: Arc::new(RwLock::new(TickMetrics::default())),
            frame_interval_ms,
            running: Arc::new(AtomicBool::new(true)),
            active_tasks: Arc::new(AtomicUsize::new(0)),
        }
    }

    /// Register a task with the scheduler
    pub async fn register_task(&self, task: Arc<dyn TickTask>) {
        let mut tasks = self.tasks.write().await;
        info!(
            "TickScheduler: Registered task '{}' in group '{}'",
            task.task_id(),
            task.group().name()
        );
        tasks.push(task);
    }
    /// Run the tick loop (call this in a tokio::spawn)
    pub async fn run_loop(&self) {
        info!(
            "TickScheduler: Starting tick loop with interval {}ms",
            self.frame_interval_ms
        );

        // Verify running flag is true at startup
        self.running.store(true, Ordering::SeqCst);

        while self.running.load(Ordering::SeqCst) {
            let frame_start = Instant::now();
            let mut frame_metrics = HashMap::new();

            self.active_tasks.fetch_add(1, Ordering::SeqCst);

            // Get tasks snapshot
            let tasks_snapshot = {
                let tasks = self.tasks.read().await;
                tasks.clone()
            };

            // Group tasks by tick group
            let mut grouped_tasks: HashMap<TickGroup, Vec<Arc<dyn TickTask>>> = HashMap::new();
            for task in tasks_snapshot {
                let group = task.group();
                grouped_tasks.entry(group).or_default().push(task);
            }

            // Execute groups in order
            let groups_order = vec![
                TickGroup::Nervio { budget_ms: 1 },
                TickGroup::Policy { budget_ms: 5 },
                TickGroup::Swarm { budget_ms: 10 },
                TickGroup::EsgMerkle { budget_ms: 50 },
                TickGroup::Automation { budget_ms: 50 },
            ];

            let mut frame_deferred = false;
            let mut frame_overbudget = false;

            for group in groups_order {
                let budget = group.budget_ms();
                let can_defer = group.can_defer();

                if let Some(tasks) = grouped_tasks.get(&group) {
                    let mut group_metric = GroupMetrics {
                        total_ticks: tasks.len() as u64,
                        ..GroupMetrics::default()
                    };

                    for task in tasks {
                        let task_start = Instant::now();
                        let result = task.tick(budget);
                        let duration = task_start.elapsed().as_millis() as u64;

                        match result {
                            TickResult::Completed { duration_ms } => {
                                let completed_count = group_metric.completed as f64;
                                group_metric.avg_duration_ms = (group_metric.avg_duration_ms
                                    * completed_count
                                    + duration as f64)
                                    / (completed_count + 1.0);
                                group_metric.completed += 1;
                                debug!(
                                    "TickScheduler: Task '{}' completed in {}ms (budget: {}ms)",
                                    task.task_id(),
                                    duration_ms,
                                    budget
                                );
                            }
                            TickResult::Deferred { reason } => {
                                if can_defer {
                                    group_metric.deferred += 1;
                                    frame_deferred = true;
                                    debug!(
                                        "TickScheduler: Task '{}' deferred: {}",
                                        task.task_id(),
                                        reason
                                    );
                                } else {
                                    warn!(
                                        "TickScheduler: Task '{}' cannot be deferred but was marked as deferred!",
                                        task.task_id()
                                    );
                                }
                            }
                            TickResult::OverBudget { exceeded_ms } => {
                                group_metric.overbudget += 1;
                                frame_overbudget = true;
                                warn!(
                                    "TickScheduler: Task '{}' exceeded budget by {}ms",
                                    task.task_id(),
                                    exceeded_ms
                                );
                            }
                        }

                        group_metric.max_duration_ms = group_metric.max_duration_ms.max(duration);
                    }

                    frame_metrics.insert(group.name().to_string(), group_metric);
                }
            }

            // Update global metrics
            {
                let mut metrics = self.metrics.write().await;
                metrics.total_frames += 1;
                if frame_deferred {
                    metrics.frames_with_deferred += 1;
                }
                if frame_overbudget {
                    metrics.frames_with_overbudget += 1;
                }

                for (group_name, group_metric) in frame_metrics {
                    let global_group = metrics.group_metrics.entry(group_name).or_default();
                    global_group.total_ticks += group_metric.total_ticks;
                    global_group.completed += group_metric.completed;
                    global_group.deferred += group_metric.deferred;
                    global_group.overbudget += group_metric.overbudget;
                    global_group.avg_duration_ms = group_metric.avg_duration_ms;
                    global_group.max_duration_ms = global_group
                        .max_duration_ms
                        .max(group_metric.max_duration_ms);
                }
            }

            self.active_tasks.fetch_sub(1, Ordering::SeqCst);

            // Check if we should stop
            if !self.running.load(Ordering::SeqCst) {
                break;
            }

            // Sleep until next frame
            let frame_duration = frame_start.elapsed();
            let frame_duration_ms = frame_duration.as_millis() as u64;
            let sleep_duration = if frame_duration_ms < self.frame_interval_ms {
                Duration::from_millis(self.frame_interval_ms - frame_duration_ms)
            } else {
                warn!(
                    "TickScheduler: Frame took {}ms, exceeding interval {}ms",
                    frame_duration.as_millis(),
                    self.frame_interval_ms
                );
                Duration::from_millis(0)
            };

            tokio::time::sleep(sleep_duration).await;
        }
    }

    /// Get current metrics snapshot
    pub async fn get_metrics(&self) -> TickMetrics {
        let metrics = self.metrics.read().await;
        metrics.clone()
    }

    /// Stop the tick loop gracefully and wait for active tasks to complete
    pub async fn stop(&self) {
        info!("TickScheduler: Stopping tick loop...");

        // Signal loop to stop
        self.running.store(false, Ordering::SeqCst);

        // Wait for active tasks to drain with timeout
        let max_wait_secs = 10;
        let start = Instant::now();
        while self.active_tasks.load(Ordering::SeqCst) > 0 {
            if start.elapsed().as_secs() >= max_wait_secs {
                warn!(
                    "TickScheduler: Timeout waiting for {} active tasks to complete",
                    self.active_tasks.load(Ordering::SeqCst)
                );
                break;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }

        info!("TickScheduler: Graceful shutdown completed");
    }
}

impl Default for TickScheduler {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Debug, Clone)]
    struct MockTask {
        id: String,
        group: TickGroup,
        can_defer: bool,
        duration_ms: u64,
    }

    impl TickTask for MockTask {
        fn tick(&self, budget_ms: u16) -> TickResult {
            // Simulate work
            if self.duration_ms > 0 {
                std::thread::sleep(Duration::from_millis(self.duration_ms));
            }

            let actual_duration = self.duration_ms;
            if actual_duration > budget_ms as u64 {
                if self.can_defer {
                    TickResult::Deferred {
                        reason: format!("Exceeded budget: {}ms > {}ms", actual_duration, budget_ms),
                    }
                } else {
                    TickResult::OverBudget {
                        exceeded_ms: actual_duration - budget_ms as u64,
                    }
                }
            } else {
                TickResult::Completed {
                    duration_ms: actual_duration,
                }
            }
        }

        fn can_defer(&self) -> bool {
            self.can_defer
        }

        fn group(&self) -> TickGroup {
            self.group
        }

        fn task_id(&self) -> String {
            self.id.clone()
        }
    }

    #[test]
    fn test_tick_group_budget() {
        let group = TickGroup::Nervio { budget_ms: 1 };
        assert_eq!(group.budget_ms(), 1);
        assert!(!group.can_defer());
    }

    #[test]
    fn test_tick_group_deferrable() {
        let group = TickGroup::EsgMerkle { budget_ms: 50 };
        assert_eq!(group.budget_ms(), 50);
        assert!(group.can_defer());
    }

    #[test]
    fn tick_types_round_trip_through_serde_json() {
        let group = TickGroup::EsgMerkle { budget_ms: 50 };
        let encoded_group = serde_json::to_string(&group).unwrap();
        let decoded_group: TickGroup = serde_json::from_str(&encoded_group).unwrap();
        assert_eq!(decoded_group, group);

        let result = TickResult::Deferred {
            reason: "over budget".to_string(),
        };
        let encoded_result = serde_json::to_string(&result).unwrap();
        let decoded_result: TickResult = serde_json::from_str(&encoded_result).unwrap();
        assert!(matches!(
            decoded_result,
            TickResult::Deferred { reason } if reason == "over budget"
        ));

        let metrics = TickMetrics {
            total_frames: 7,
            group_metrics: HashMap::from([(
                "EsgMerkle".to_string(),
                GroupMetrics {
                    total_ticks: 3,
                    avg_duration_ms: 4.5,
                    ..GroupMetrics::default()
                },
            )]),
            ..TickMetrics::default()
        };
        let encoded_metrics = serde_json::to_string(&metrics).unwrap();
        let decoded_metrics: TickMetrics = serde_json::from_str(&encoded_metrics).unwrap();
        assert_eq!(decoded_metrics.total_frames, 7);
        assert_eq!(decoded_metrics.group_metrics["EsgMerkle"].total_ticks, 3);
        assert_eq!(
            decoded_metrics.group_metrics["EsgMerkle"].avg_duration_ms,
            4.5
        );
    }

    #[test]
    fn test_task_completes_within_budget() {
        let task = MockTask {
            id: "test1".to_string(),
            group: TickGroup::Nervio { budget_ms: 10 },
            can_defer: false,
            duration_ms: 5,
        };

        let result = task.tick(10);
        match result {
            TickResult::Completed { duration_ms } => {
                assert_eq!(duration_ms, 5);
            }
            _ => panic!("Expected Completed, got {:?}", result),
        }
    }

    #[test]
    fn test_task_overbudget_when_not_deferrable() {
        let task = MockTask {
            id: "test2".to_string(),
            group: TickGroup::Nervio { budget_ms: 1 },
            can_defer: false,
            duration_ms: 10,
        };

        let result = task.tick(1);
        match result {
            TickResult::OverBudget { exceeded_ms } => {
                assert!(exceeded_ms >= 9);
            }
            _ => panic!("Expected OverBudget, got {:?}", result),
        }
    }

    #[test]
    fn test_task_defers_when_deferrable() {
        let task = MockTask {
            id: "test3".to_string(),
            group: TickGroup::EsgMerkle { budget_ms: 50 },
            can_defer: true,
            duration_ms: 100,
        };

        let result = task.tick(50);
        match result {
            TickResult::Deferred { reason } => {
                assert!(reason.contains("Exceeded budget"));
            }
            _ => panic!("Expected Deferred, got {:?}", result),
        }
    }

    #[tokio::test]
    async fn test_scheduler_registration() {
        let scheduler = TickScheduler::new();
        let task = MockTask {
            id: "test4".to_string(),
            group: TickGroup::Nervio { budget_ms: 1 },
            can_defer: false,
            duration_ms: 0,
        };

        scheduler.register_task(Arc::new(task)).await;

        let tasks = scheduler.tasks.read().await;
        assert_eq!(tasks.len(), 1);
    }

    #[tokio::test]
    async fn test_scheduler_graceful_stop() {
        let scheduler = Arc::new(TickScheduler::new());
        let task = Arc::new(MockTask {
            id: "stop_test".to_string(),
            group: TickGroup::Nervio { budget_ms: 1 },
            can_defer: false,
            duration_ms: 0,
        });
        scheduler.register_task(task).await;

        // Start loop in background
        let scheduler_clone = scheduler.clone();
        let handle = tokio::spawn(async move {
            scheduler_clone.run_loop().await;
        });

        // Let it run for a bit
        tokio::time::sleep(Duration::from_millis(250)).await;

        // Stop it
        scheduler.stop().await;

        // Verify it stops (timeout 2s)
        tokio::time::timeout(Duration::from_secs(2), handle)
            .await
            .expect("Scheduler should stop within 2 seconds")
            .expect("Scheduler task should not panic");
    }
}
