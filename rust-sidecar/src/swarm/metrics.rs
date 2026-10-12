//! Real-time metrics tracker for the Swarm System
//!
//! Measures latency, message throughput, decision confidence, error rates,
//! and resource budget compliance.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmMetricsSnapshot {
    pub total_messages_processed: u64,
    pub total_decisions_made: u64,
    pub total_errors: u64,
    pub avg_latency_ms: f64,
    pub peak_throughput_msg_per_sec: u64,
    pub circuit_breaker_trips: u64,
    pub active_agents_count: usize,
    pub uptime_seconds: u64,
    /// Circuit breaker specific metrics
    pub circuit_open_count: u64,
    pub agent_failures: u64,
    pub fallback_used: u64,
}

#[derive(Clone)]
pub struct SwarmMetricsTracker {
    messages_processed: Arc<AtomicU64>,
    decisions_made: Arc<AtomicU64>,
    errors_count: Arc<AtomicU64>,
    total_latency_micros: Arc<AtomicU64>,
    circuit_breaker_trips: Arc<AtomicU64>,
    circuit_open_count: Arc<AtomicU64>,
    agent_failures: Arc<AtomicU64>,
    fallback_used: Arc<AtomicU64>,
    start_time: Instant,
}

impl SwarmMetricsTracker {
    pub fn new() -> Self {
        Self {
            messages_processed: Arc::new(AtomicU64::new(0)),
            decisions_made: Arc::new(AtomicU64::new(0)),
            errors_count: Arc::new(AtomicU64::new(0)),
            total_latency_micros: Arc::new(AtomicU64::new(0)),
            circuit_breaker_trips: Arc::new(AtomicU64::new(0)),
            circuit_open_count: Arc::new(AtomicU64::new(0)),
            agent_failures: Arc::new(AtomicU64::new(0)),
            fallback_used: Arc::new(AtomicU64::new(0)),
            start_time: Instant::now(),
        }
    }

    pub fn record_message_processed(&self, latency_micros: u64) {
        self.messages_processed.fetch_add(1, Ordering::Relaxed);
        self.total_latency_micros
            .fetch_add(latency_micros, Ordering::Relaxed);
    }

    pub fn record_decision(&self) {
        self.decisions_made.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_error(&self) {
        self.errors_count.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_circuit_breaker_trip(&self) {
        self.circuit_breaker_trips.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_circuit_open(&self) {
        self.circuit_open_count.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_agent_failure(&self) {
        self.agent_failures.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_fallback_used(&self) {
        self.fallback_used.fetch_add(1, Ordering::Relaxed);
    }

    pub fn snapshot(&self, active_agents: usize) -> SwarmMetricsSnapshot {
        let processed = self.messages_processed.load(Ordering::Relaxed);
        let total_micros = self.total_latency_micros.load(Ordering::Relaxed);
        let decisions = self.decisions_made.load(Ordering::Relaxed);
        let errors = self.errors_count.load(Ordering::Relaxed);
        let trips = self.circuit_breaker_trips.load(Ordering::Relaxed);
        let circuit_open = self.circuit_open_count.load(Ordering::Relaxed);
        let agent_failures = self.agent_failures.load(Ordering::Relaxed);
        let fallback_used = self.fallback_used.load(Ordering::Relaxed);
        let elapsed = self.start_time.elapsed().as_secs();

        let avg_latency_ms = if processed > 0 {
            (total_micros as f64 / processed as f64) / 1000.0
        } else {
            0.0
        };

        let throughput = if elapsed > 0 {
            processed / elapsed
        } else {
            processed
        };

        SwarmMetricsSnapshot {
            total_messages_processed: processed,
            total_decisions_made: decisions,
            total_errors: errors,
            avg_latency_ms: (avg_latency_ms * 100.0).round() / 100.0,
            peak_throughput_msg_per_sec: throughput,
            circuit_breaker_trips: trips,
            active_agents_count: active_agents,
            uptime_seconds: elapsed,
            circuit_open_count: circuit_open,
            agent_failures,
            fallback_used,
        }
    }
}

impl Default for SwarmMetricsTracker {
    fn default() -> Self {
        Self::new()
    }
}
