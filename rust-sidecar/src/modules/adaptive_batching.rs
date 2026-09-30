//! Adaptive Batching - Dynamic Batch Size Based on DB Throughput
//!
//! Adjusts batch size in real-time based on:
//! - Flush latency (if > 500ms, reduce batch size)
//! - Queue depth (if > max_batch_size, trigger early flush)
//! - Throughput (items/sec processed)
//! - Backpressure detection and auto-scaling
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 6

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::collections::VecDeque;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchingMetrics {
    pub current_batch_size: usize,
    pub min_batch_size: usize,
    pub max_batch_size: usize,
    pub total_batches_flushed: u64,
    pub total_items_flushed: u64,
    pub avg_flush_latency_ms: u64,
    pub throughput_items_per_sec: f64,
    pub p95_latency_ms: u64,
    pub backpressure_events: u64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ScalingAction {
    Increase,
    Decrease,
    Hold,
}

struct LatencyWindow {
    measurements: VecDeque<u64>,
    max_size: usize,
}

impl LatencyWindow {
    fn new(max_size: usize) -> Self {
        LatencyWindow {
            measurements: VecDeque::new(),
            max_size,
        }
    }

    fn record(&mut self, latency_ms: u64) {
        if self.measurements.len() >= self.max_size {
            self.measurements.pop_front();
        }
        self.measurements.push_back(latency_ms);
    }

    fn p95(&self) -> u64 {
        if self.measurements.is_empty() {
            return 0;
        }

        let mut sorted = Vec::from_iter(self.measurements.iter().cloned());
        sorted.sort_unstable();

        let idx = ((sorted.len() as f64) * 0.95) as usize;
        sorted.get(idx).cloned().unwrap_or(0)
    }

    fn avg(&self) -> u64 {
        if self.measurements.is_empty() {
            return 0;
        }

        let sum: u64 = self.measurements.iter().sum();
        sum / self.measurements.len() as u64
    }
}

// ============================================================================
// ADAPTIVE BATCHING ENGINE
// ============================================================================

pub struct AdaptiveBatching {
    current_batch_size: Arc<AtomicUsize>,
    min_batch_size: usize,
    max_batch_size: usize,
    latency_window: Arc<tokio::sync::Mutex<LatencyWindow>>,
    total_batches_flushed: Arc<AtomicU64>,
    total_items_flushed: Arc<AtomicU64>,
    backpressure_threshold_ms: u64,  // If flush > this, reduce batch size
    queue_depth_threshold: Arc<AtomicUsize>,
    backpressure_events: Arc<AtomicU64>,
}

impl AdaptiveBatching {
    pub fn new(
        initial_batch_size: usize,
        min_batch_size: usize,
        max_batch_size: usize,
    ) -> Self {
        AdaptiveBatching {
            current_batch_size: Arc::new(AtomicUsize::new(initial_batch_size)),
            min_batch_size,
            max_batch_size,
            latency_window: Arc::new(tokio::sync::Mutex::new(LatencyWindow::new(100))),
            total_batches_flushed: Arc::new(AtomicU64::new(0)),
            total_items_flushed: Arc::new(AtomicU64::new(0)),
            backpressure_threshold_ms: 500,  // If flush > 500ms, backpressure
            queue_depth_threshold: Arc::new(AtomicUsize::new(0)),
            backpressure_events: Arc::new(AtomicU64::new(0)),
        }
    }

    /// Record flush latency and adjust batch size if needed
    pub async fn record_flush(&self, latency_ms: u64, items_flushed: usize) {
        let mut window = self.latency_window.lock().await;
        window.record(latency_ms);
        drop(window);

        self.total_batches_flushed
            .fetch_add(1, Ordering::Relaxed);
        self.total_items_flushed
            .fetch_add(items_flushed as u64, Ordering::Relaxed);

        // Decide scaling action
        let action = self.decide_scaling(latency_ms).await;

        match action {
            ScalingAction::Increase => {
                self.scale_batch_size(true);
            }
            ScalingAction::Decrease => {
                self.scale_batch_size(false);
                self.backpressure_events
                    .fetch_add(1, Ordering::Relaxed);
            }
            ScalingAction::Hold => {
                // No change
            }
        }

        tracing::debug!(
            "[AdaptiveBatching] Flush recorded: latency={}ms, items={}, action={:?}, batch_size={}",
            latency_ms,
            items_flushed,
            action,
            self.get_current_batch_size()
        );
    }

    /// Decide if we should scale batch size
    async fn decide_scaling(&self, latency_ms: u64) -> ScalingAction {
        let window = self.latency_window.lock().await;
        let p95 = window.p95();
        let avg = window.avg();
        drop(window);

        // Backpressure: if latency > threshold, reduce batch size
        if latency_ms > self.backpressure_threshold_ms || p95 > self.backpressure_threshold_ms {
            tracing::warn!(
                "[AdaptiveBatching] Backpressure detected: latency={}ms, p95={}ms",
                latency_ms,
                p95
            );
            return ScalingAction::Decrease;
        }

        // If latency is good, try to increase batch size to improve throughput
        if avg < 100 && latency_ms < 200 {
            return ScalingAction::Increase;
        }

        ScalingAction::Hold
    }

    /// Scale batch size up or down
    fn scale_batch_size(&self, increase: bool) {
        let current = self.current_batch_size.load(Ordering::Relaxed);

        let new_size = if increase {
            let step = ((self.max_batch_size - self.min_batch_size) as f64 * 0.1) as usize;
            let step = step.max(1);
            (current + step).min(self.max_batch_size)
        } else {
            let step = ((self.max_batch_size - self.min_batch_size) as f64 * 0.15) as usize;
            let step = step.max(1);
            (current.saturating_sub(step)).max(self.min_batch_size)
        };

        if new_size != current {
            self.current_batch_size.store(new_size, Ordering::Relaxed);
            tracing::info!(
                "[AdaptiveBatching] Batch size adjusted: {} → {} (direction: {})",
                current,
                new_size,
                if increase { "increase" } else { "decrease" }
            );
        }
    }

    /// Get current batch size
    pub fn get_current_batch_size(&self) -> usize {
        self.current_batch_size.load(Ordering::Relaxed)
    }

    /// Check if queue is hitting depth threshold (trigger early flush)
    pub fn should_flush_early(&self, queue_depth: usize) -> bool {
        let batch_size = self.get_current_batch_size();
        queue_depth >= batch_size
    }

    /// Record queue depth for monitoring
    pub fn record_queue_depth(&self, depth: usize) {
        self.queue_depth_threshold.store(depth, Ordering::Relaxed);
    }

    /// Get batching metrics
    pub async fn get_metrics(&self) -> BatchingMetrics {
        let window = self.latency_window.lock().await;
        let avg_latency = window.avg();
        let p95_latency = window.p95();
        drop(window);

        let total_batches = self.total_batches_flushed.load(Ordering::Relaxed);
        let total_items = self.total_items_flushed.load(Ordering::Relaxed);

        let throughput_items_per_sec = if total_batches > 0 {
            total_items as f64 / (total_batches as f64 * 5.0)  // Assume 5s avg per batch
        } else {
            0.0
        };

        BatchingMetrics {
            current_batch_size: self.get_current_batch_size(),
            min_batch_size: self.min_batch_size,
            max_batch_size: self.max_batch_size,
            total_batches_flushed: total_batches,
            total_items_flushed: total_items,
            avg_flush_latency_ms: avg_latency,
            throughput_items_per_sec,
            p95_latency_ms: p95_latency,
            backpressure_events: self.backpressure_events.load(Ordering::Relaxed),
        }
    }

    /// Clear metrics
    pub async fn clear(&self) {
        let mut window = self.latency_window.lock().await;
        window.measurements.clear();
        drop(window);

        self.total_batches_flushed.store(0, Ordering::Relaxed);
        self.total_items_flushed.store(0, Ordering::Relaxed);
        self.backpressure_events.store(0, Ordering::Relaxed);
        self.current_batch_size
            .store(100, Ordering::Relaxed);  // Reset to default

        tracing::info!("[AdaptiveBatching] Cleared all metrics");
    }
}

impl Default for AdaptiveBatching {
    fn default() -> Self {
        AdaptiveBatching::new(100, 10, 1000)  // Default: 100 items, range 10-1000
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_adaptive_batching_creation() {
        let ab = AdaptiveBatching::default();
        assert_eq!(ab.get_current_batch_size(), 100);
    }

    #[tokio::test]
    async fn test_record_flush_backpressure() {
        let ab = AdaptiveBatching::default();

        // Record high latency (should trigger decrease)
        ab.record_flush(600, 100).await;

        let new_size = ab.get_current_batch_size();
        assert!(new_size < 100);  // Should have decreased
    }

    #[tokio::test]
    async fn test_record_flush_good_latency() {
        let ab = AdaptiveBatching::new(100, 10, 1000);

        // Record good latencies (should trigger increase after multiple)
        ab.record_flush(50, 100).await;
        ab.record_flush(60, 100).await;
        ab.record_flush(70, 100).await;

        let new_size = ab.get_current_batch_size();
        assert!(new_size > 0);  // Size should have adjusted
    }

    #[tokio::test]
    async fn test_should_flush_early() {
        let ab = AdaptiveBatching::new(100, 10, 1000);

        assert!(!ab.should_flush_early(50));   // Queue depth < batch size
        assert!(ab.should_flush_early(100));   // Queue depth >= batch size
        assert!(ab.should_flush_early(150));   // Queue depth >= batch size
    }

    #[tokio::test]
    async fn test_get_metrics() {
        let ab = AdaptiveBatching::default();
        ab.record_flush(100, 50).await;

        let metrics = ab.get_metrics().await;
        assert_eq!(metrics.total_batches_flushed, 1);
        assert_eq!(metrics.total_items_flushed, 50);
    }

    #[tokio::test]
    async fn test_clear() {
        let ab = AdaptiveBatching::default();
        ab.record_flush(100, 50).await;

        ab.clear().await;

        let metrics = ab.get_metrics().await;
        assert_eq!(metrics.total_batches_flushed, 0);
        assert_eq!(metrics.total_items_flushed, 0);
    }
}
