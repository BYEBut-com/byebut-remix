//! Task Health Monitor - Background Task Management
//!
//! Monitors health of long-running autonomous execution tasks
//! Detects stuck tasks, timeouts, and graceful shutdown
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 3

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, SystemTime};
use tokio::sync::RwLock;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone)]
pub enum TaskStatus {
    Running,
    Completed,
    Failed(String),
    Timeout,
}

#[derive(Debug, Clone)]
pub struct TaskHealth {
    pub task_id: String,
    pub status: TaskStatus,
    pub started_at: SystemTime,
    pub last_heartbeat: SystemTime,
    pub timeout_seconds: u64,
}

impl TaskHealth {
    pub fn new(task_id: String, timeout_seconds: u64) -> Self {
        let now = SystemTime::now();
        TaskHealth {
            task_id,
            status: TaskStatus::Running,
            started_at: now,
            last_heartbeat: now,
            timeout_seconds,
        }
    }

    pub fn is_timed_out(&self) -> bool {
        if let Ok(elapsed) = SystemTime::now().duration_since(self.started_at) {
            elapsed.as_secs() > self.timeout_seconds
        } else {
            false
        }
    }

    pub fn is_stale(&self, stale_threshold_seconds: u64) -> bool {
        if let Ok(elapsed) = SystemTime::now().duration_since(self.last_heartbeat) {
            elapsed.as_secs() > stale_threshold_seconds
        } else {
            false
        }
    }

    pub fn update_heartbeat(&mut self) {
        self.last_heartbeat = SystemTime::now();
    }
}

// ============================================================================
// TASK HEALTH MONITOR
// ============================================================================

pub struct TaskHealthMonitor {
    tasks: Arc<RwLock<HashMap<String, TaskHealth>>>,
    check_interval_seconds: u64,
    stale_threshold_seconds: u64,
}

impl TaskHealthMonitor {
    pub fn new(check_interval_seconds: u64, stale_threshold_seconds: u64) -> Self {
        TaskHealthMonitor {
            tasks: Arc::new(RwLock::new(HashMap::new())),
            check_interval_seconds,
            stale_threshold_seconds,
        }
    }

    /// Register a new task
    pub async fn register_task(&self, task_id: String, timeout_seconds: u64) {
        let health = TaskHealth::new(task_id.clone(), timeout_seconds);
        let mut tasks = self.tasks.write().await;
        tasks.insert(task_id.clone(), health);
        tracing::info!("[TaskHealthMonitor] Registered task: {}", task_id);
    }

    /// Update task heartbeat
    pub async fn heartbeat(&self, task_id: &str) -> Result<(), String> {
        let mut tasks = self.tasks.write().await;
        if let Some(task) = tasks.get_mut(task_id) {
            task.update_heartbeat();
            Ok(())
        } else {
            Err(format!("Task {} not found", task_id))
        }
    }

    /// Mark task as completed
    pub async fn mark_completed(&self, task_id: &str) {
        let mut tasks = self.tasks.write().await;
        if let Some(task) = tasks.get_mut(task_id) {
            task.status = TaskStatus::Completed;
            tracing::info!("[TaskHealthMonitor] Task completed: {}", task_id);
        }
    }

    /// Mark task as failed
    pub async fn mark_failed(&self, task_id: &str, error: String) {
        let mut tasks = self.tasks.write().await;
        if let Some(task) = tasks.get_mut(task_id) {
            task.status = TaskStatus::Failed(error.clone());
            tracing::warn!("[TaskHealthMonitor] Task failed: {} - {}", task_id, error);
        }
    }

    /// Get task health
    pub async fn get_task_health(&self, task_id: &str) -> Option<TaskHealth> {
        let tasks = self.tasks.read().await;
        tasks.get(task_id).cloned()
    }

    /// Get all tasks
    pub async fn get_all_tasks(&self) -> Vec<TaskHealth> {
        let tasks = self.tasks.read().await;
        tasks.values().cloned().collect()
    }

    /// Start health monitoring loop
    pub async fn start_monitoring(&self) {
        let tasks = self.tasks.clone();
        let check_interval = Duration::from_secs(self.check_interval_seconds);
        let stale_threshold = self.stale_threshold_seconds;

        tokio::spawn(async move {
            loop {
                tokio::time::sleep(check_interval).await;

                let mut tasks_map = tasks.write().await;

                for (task_id, task) in tasks_map.iter_mut() {
                    // Check for timeouts
                    if task.is_timed_out() {
                        if !matches!(task.status, TaskStatus::Timeout) {
                            tracing::warn!(
                                "[TaskHealthMonitor] Task TIMEOUT: {} ({}s elapsed)",
                                task_id,
                                task.timeout_seconds
                            );
                            task.status = TaskStatus::Timeout;
                        }
                    }

                    // Check for stale tasks (no heartbeat)
                    if task.is_stale(stale_threshold) {
                        tracing::warn!(
                            "[TaskHealthMonitor] Task STALE: {} (no heartbeat for {}s)",
                            task_id,
                            stale_threshold
                        );
                    }

                    // Log running tasks periodically
                    if matches!(task.status, TaskStatus::Running) {
                        if let Ok(elapsed) = SystemTime::now().duration_since(task.started_at) {
                            tracing::debug!(
                                "[TaskHealthMonitor] Task running: {} ({}s elapsed)",
                                task_id,
                                elapsed.as_secs()
                            );
                        }
                    }
                }

                // Clean up completed/failed tasks older than 1 hour
                let cutoff = SystemTime::now() - Duration::from_secs(3600);
                tasks_map.retain(|_, task| {
                    !matches!(task.status, TaskStatus::Completed | TaskStatus::Failed(_))
                        || task.started_at > cutoff
                });

                tracing::trace!(
                    "[TaskHealthMonitor] Health check complete - {} tasks active",
                    tasks_map.len()
                );
            }
        });

        tracing::info!(
            "[TaskHealthMonitor] Started background monitoring (interval: {}s)",
            self.check_interval_seconds
        );
    }

    /// Get monitor statistics
    pub async fn get_stats(&self) -> MonitorStats {
        let tasks = self.tasks.read().await;
        let mut running = 0;
        let mut completed = 0;
        let mut failed = 0;
        let mut timeout = 0;

        for task in tasks.values() {
            match task.status {
                TaskStatus::Running => running += 1,
                TaskStatus::Completed => completed += 1,
                TaskStatus::Failed(_) => failed += 1,
                TaskStatus::Timeout => timeout += 1,
            }
        }

        MonitorStats {
            total_tasks: tasks.len(),
            running,
            completed,
            failed,
            timeout,
        }
    }
}

// ============================================================================
// STATISTICS
// ============================================================================

#[derive(Debug, Clone, serde::Serialize)]
pub struct MonitorStats {
    pub total_tasks: usize,
    pub running: usize,
    pub completed: usize,
    pub failed: usize,
    pub timeout: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_task_registration() {
        let monitor = TaskHealthMonitor::new(1, 5);
        monitor.register_task("task-1".to_string(), 60).await;

        let health = monitor.get_task_health("task-1").await;
        assert!(health.is_some());
        assert!(matches!(health.unwrap().status, TaskStatus::Running));
    }

    #[tokio::test]
    async fn test_task_heartbeat() {
        let monitor = TaskHealthMonitor::new(1, 5);
        monitor.register_task("task-1".to_string(), 60).await;

        // Heartbeat should succeed
        assert!(monitor.heartbeat("task-1").await.is_ok());

        // Heartbeat on non-existent task should fail
        assert!(monitor.heartbeat("task-999").await.is_err());
    }

    #[tokio::test]
    async fn test_task_completion() {
        let monitor = TaskHealthMonitor::new(1, 5);
        monitor.register_task("task-1".to_string(), 60).await;

        monitor.mark_completed("task-1").await;
        let health = monitor.get_task_health("task-1").await;
        assert!(matches!(
            health.unwrap().status,
            TaskStatus::Completed
        ));
    }

    #[tokio::test]
    async fn test_stats() {
        let monitor = TaskHealthMonitor::new(1, 5);
        monitor.register_task("task-1".to_string(), 60).await;
        monitor.register_task("task-2".to_string(), 60).await;

        let stats = monitor.get_stats().await;
        assert_eq!(stats.total_tasks, 2);
        assert_eq!(stats.running, 2);
    }

    #[test]
    fn test_task_timeout_detection() {
        let mut health = TaskHealth::new("task-1".to_string(), 1);
        // Simulate old start time
        health.started_at = SystemTime::now() - Duration::from_secs(10);
        assert!(health.is_timed_out());
    }
}
