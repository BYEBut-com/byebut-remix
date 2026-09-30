//! Performance Metrics - Execution Instrumentation
//!
//! Tracks timing data, cache effectiveness, and resource usage
//! across 7-step autonomous agent executions
//!
//! Metrics categories:
//! - Step timings (Understand, Plan, Execute, Verify, Diagnose, Iterate, Report)
//! - Cache hit/miss rates (web search queries)
//! - API calls (Brave Search, database)
//! - Error frequencies
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 4

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::Mutex;
use serde::{Deserialize, Serialize};

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepMetric {
    pub step_name: String,
    pub duration_ms: u64,
    pub status: String,  // "success", "failed", "timeout"
    pub timestamp: u64,  // unix ms
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheMetric {
    pub total_queries: u64,
    pub cache_hits: u64,
    pub cache_misses: u64,
    pub hit_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiCallMetric {
    pub service: String,  // "brave_search", "database", "supabase"
    pub total_calls: u64,
    pub failed_calls: u64,
    pub avg_latency_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionMetrics {
    pub execution_id: String,
    pub user_id: String,
    pub total_duration_ms: u64,
    pub steps: Vec<StepMetric>,
    pub cache: CacheMetric,
    pub api_calls: Vec<ApiCallMetric>,
    pub error_count: u64,
    pub started_at: u64,
    pub completed_at: u64,
}

// ============================================================================
// PERFORMANCE METRICS ENGINE
// ============================================================================

pub struct PerformanceMetrics {
    executions: Arc<Mutex<Vec<ExecutionMetrics>>>,
    total_executions: Arc<AtomicU64>,
    total_cache_hits: Arc<AtomicU64>,
    total_cache_misses: Arc<AtomicU64>,
    max_history: usize,  // Keep last N execution records
}

impl PerformanceMetrics {
    pub fn new(max_history: usize) -> Self {
        PerformanceMetrics {
            executions: Arc::new(Mutex::new(Vec::new())),
            total_executions: Arc::new(AtomicU64::new(0)),
            total_cache_hits: Arc::new(AtomicU64::new(0)),
            total_cache_misses: Arc::new(AtomicU64::new(0)),
            max_history,
        }
    }

    /// Record a complete execution with all metrics
    pub async fn record_execution(&self, metrics: ExecutionMetrics) {
        let mut executions = self.executions.lock().await;

        // Keep sliding window of recent executions
        if executions.len() >= self.max_history {
            executions.remove(0);
        }

        executions.push(metrics.clone());
        self.total_executions.fetch_add(1, Ordering::Relaxed);

        tracing::info!(
            "[PerformanceMetrics] Recorded execution: id={}, duration={}ms, steps={}",
            metrics.execution_id,
            metrics.total_duration_ms,
            metrics.steps.len()
        );
    }

    /// Record cache hit
    pub fn record_cache_hit(&self) {
        self.total_cache_hits.fetch_add(1, Ordering::Relaxed);
    }

    /// Record cache miss
    pub fn record_cache_miss(&self) {
        self.total_cache_misses.fetch_add(1, Ordering::Relaxed);
    }

    /// Get aggregate metrics across all executions
    pub async fn get_aggregate_metrics(&self) -> AggregateMetrics {
        let executions = self.executions.lock().await;

        if executions.is_empty() {
            return AggregateMetrics::default();
        }

        let total_duration: u64 = executions.iter().map(|e| e.total_duration_ms).sum();
        let avg_duration = total_duration / executions.len() as u64;

        let total_errors: u64 = executions.iter().map(|e| e.error_count).sum();

        let cache_hits = self.total_cache_hits.load(Ordering::Relaxed);
        let cache_misses = self.total_cache_misses.load(Ordering::Relaxed);
        let total_cache_queries = cache_hits + cache_misses;
        let cache_hit_rate = if total_cache_queries > 0 {
            (cache_hits as f64 / total_cache_queries as f64) * 100.0
        } else {
            0.0
        };

        let step_timings = self.aggregate_step_timings(&executions);

        AggregateMetrics {
            execution_count: executions.len(),
            total_duration_ms: total_duration,
            avg_duration_ms: avg_duration,
            total_errors,
            cache_hit_rate,
            cache_hits,
            cache_misses,
            step_timings,
        }
    }

    /// Get metrics for specific execution
    pub async fn get_execution_metrics(&self, execution_id: &str) -> Option<ExecutionMetrics> {
        let executions = self.executions.lock().await;
        executions.iter().find(|e| e.execution_id == execution_id).cloned()
    }

    /// Get recent executions (last N)
    pub async fn get_recent_executions(&self, limit: usize) -> Vec<ExecutionMetrics> {
        let executions = self.executions.lock().await;
        executions
            .iter()
            .rev()
            .take(limit)
            .cloned()
            .collect()
    }

    /// Aggregate step timings across all executions
    fn aggregate_step_timings(&self, executions: &[ExecutionMetrics]) -> Vec<StepTimingAggregate> {
        let mut step_map: std::collections::HashMap<String, Vec<u64>> = std::collections::HashMap::new();

        for exec in executions {
            for step in &exec.steps {
                step_map
                    .entry(step.step_name.clone())
                    .or_insert_with(Vec::new)
                    .push(step.duration_ms);
            }
        }

        step_map
            .into_iter()
            .map(|(step_name, durations)| {
                let total: u64 = durations.iter().sum();
                let avg = total / durations.len() as u64;
                let max = *durations.iter().max().unwrap_or(&0);
                let min = *durations.iter().min().unwrap_or(&0);

                StepTimingAggregate {
                    step_name,
                    avg_ms: avg,
                    max_ms: max,
                    min_ms: min,
                    count: durations.len(),
                }
            })
            .collect()
    }

    /// Clear all metrics (for testing/reset)
    pub async fn clear(&self) {
        let mut executions = self.executions.lock().await;
        executions.clear();
        self.total_executions.store(0, Ordering::Relaxed);
        self.total_cache_hits.store(0, Ordering::Relaxed);
        self.total_cache_misses.store(0, Ordering::Relaxed);
        tracing::info!("[PerformanceMetrics] Cleared all metrics");
    }

    /// Export metrics as JSON
    pub async fn export_json(&self) -> String {
        let agg = self.get_aggregate_metrics().await;
        serde_json::to_string_pretty(&agg).unwrap_or_else(|_| "{}".to_string())
    }
}

// ============================================================================
// AGGREGATES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AggregateMetrics {
    pub execution_count: usize,
    pub total_duration_ms: u64,
    pub avg_duration_ms: u64,
    pub total_errors: u64,
    pub cache_hit_rate: f64,
    pub cache_hits: u64,
    pub cache_misses: u64,
    pub step_timings: Vec<StepTimingAggregate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepTimingAggregate {
    pub step_name: String,
    pub avg_ms: u64,
    pub max_ms: u64,
    pub min_ms: u64,
    pub count: usize,
}

// ============================================================================
// HELPERS
// ============================================================================

/// Get current unix timestamp in milliseconds
pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or(Duration::from_secs(0))
        .as_millis() as u64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_performance_metrics_new() {
        let metrics = PerformanceMetrics::new(100);
        assert_eq!(metrics.max_history, 100);
        assert_eq!(metrics.total_executions.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn test_record_execution() {
        let metrics = PerformanceMetrics::new(10);
        let exec = ExecutionMetrics {
            execution_id: "test-1".to_string(),
            user_id: "user-123".to_string(),
            total_duration_ms: 1000,
            steps: vec![],
            cache: CacheMetric {
                total_queries: 1,
                cache_hits: 0,
                cache_misses: 1,
                hit_rate: 0.0,
            },
            api_calls: vec![],
            error_count: 0,
            started_at: now_ms(),
            completed_at: now_ms() + 1000,
        };

        metrics.record_execution(exec).await;

        let agg = metrics.get_aggregate_metrics().await;
        assert_eq!(agg.execution_count, 1);
        assert_eq!(agg.total_duration_ms, 1000);
    }

    #[tokio::test]
    async fn test_cache_metrics() {
        let metrics = PerformanceMetrics::new(10);
        metrics.record_cache_hit();
        metrics.record_cache_hit();
        metrics.record_cache_miss();

        let agg = metrics.get_aggregate_metrics().await;
        assert_eq!(agg.cache_hits, 2);
        assert_eq!(agg.cache_misses, 1);
        assert!((agg.cache_hit_rate - 66.66).abs() < 1.0);  // ~66.66%
    }

    #[tokio::test]
    async fn test_clear() {
        let metrics = PerformanceMetrics::new(10);
        metrics.record_cache_hit();
        metrics.record_cache_miss();

        metrics.clear().await;

        let agg = metrics.get_aggregate_metrics().await;
        assert_eq!(agg.cache_hits, 0);
        assert_eq!(agg.cache_misses, 0);
    }
}
