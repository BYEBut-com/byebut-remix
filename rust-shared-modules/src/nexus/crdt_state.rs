//! NEXUS - Conflict-free Replicated Data Types (CRDT)
//!
//! Provides mathematically provable eventual consistency across decentralized
//! subagents without requiring centralized consensus locks.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Last-Write-Wins (LWW) Register CRDT
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LWWRegister<T: Clone + PartialEq> {
    pub value: T,
    pub timestamp_epoch_ms: u64,
    pub writer_id: String,
}

impl<T: Clone + PartialEq> LWWRegister<T> {
    pub fn new(value: T, timestamp: u64, writer_id: &str) -> Self {
        Self {
            value,
            timestamp_epoch_ms: timestamp,
            writer_id: writer_id.to_string(),
        }
    }

    /// Update value with new timestamp
    pub fn update(&mut self, value: T, timestamp: u64, writer_id: &str) {
        if timestamp > self.timestamp_epoch_ms
            || (timestamp == self.timestamp_epoch_ms && writer_id > self.writer_id.as_str())
        {
            self.value = value;
            self.timestamp_epoch_ms = timestamp;
            self.writer_id = writer_id.to_string();
        }
    }

    /// Merge another register using LWW rule (commutative, associative, idempotent)
    pub fn merge(&mut self, other: &Self) {
        if other.timestamp_epoch_ms > self.timestamp_epoch_ms
            || (other.timestamp_epoch_ms == self.timestamp_epoch_ms
                && other.writer_id > self.writer_id)
        {
            self.value = other.value.clone();
            self.timestamp_epoch_ms = other.timestamp_epoch_ms;
            self.writer_id = other.writer_id.clone();
        }
    }
}

/// Positive-Negative Counter (PN-Counter) CRDT
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct PNCounter {
    // node_id -> positive increments
    pos: HashMap<String, u64>,
    // node_id -> negative decrements
    neg: HashMap<String, u64>,
}

impl PNCounter {
    pub fn new() -> Self {
        Self {
            pos: HashMap::new(),
            neg: HashMap::new(),
        }
    }

    pub fn increment(&mut self, node_id: &str, delta: u64) {
        *self.pos.entry(node_id.to_string()).or_default() += delta;
    }

    pub fn decrement(&mut self, node_id: &str, delta: u64) {
        *self.neg.entry(node_id.to_string()).or_default() += delta;
    }

    pub fn value(&self) -> i64 {
        let p: u64 = self.pos.values().sum();
        let n: u64 = self.neg.values().sum();
        p as i64 - n as i64
    }

    /// Merge with another PN-Counter using component-wise maximum
    pub fn merge(&mut self, other: &Self) {
        for (node, &val) in &other.pos {
            let entry = self.pos.entry(node.clone()).or_default();
            *entry = (*entry).max(val);
        }
        for (node, &val) in &other.neg {
            let entry = self.neg.entry(node.clone()).or_default();
            *entry = (*entry).max(val);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lww_register_merges_monotonically_by_timestamp() {
        let mut reg_a = LWWRegister::new("initial_state", 100, "node_1");
        let reg_b = LWWRegister::new("newer_state", 200, "node_2");

        reg_a.merge(&reg_b);
        assert_eq!(reg_a.value, "newer_state");
        assert_eq!(reg_a.timestamp_epoch_ms, 200);

        // Older merge should be ignored
        let reg_old = LWWRegister::new("stale_state", 50, "node_3");
        reg_a.merge(&reg_old);
        assert_eq!(reg_a.value, "newer_state");
    }

    #[test]
    fn pn_counter_merges_without_losing_distributed_counts() {
        let mut counter_a = PNCounter::new();
        counter_a.increment("node_1", 10);
        counter_a.decrement("node_1", 2);

        let mut counter_b = PNCounter::new();
        counter_b.increment("node_2", 20);
        counter_b.decrement("node_2", 5);

        // A merges B
        counter_a.merge(&counter_b);
        // Net: (10 - 2) + (20 - 5) = 8 + 15 = 23
        assert_eq!(counter_a.value(), 23);

        // Commutative check: B merges A
        counter_b.merge(&counter_a);
        assert_eq!(counter_b.value(), 23);
    }
}
