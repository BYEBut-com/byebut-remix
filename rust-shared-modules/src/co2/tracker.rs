//! CO2 Tracker - Simplified for shared modules
//!
//! This is a simplified version for initial migration.
//! Full implementation from rust-sidecar/src/modules/co2_tracker.rs
//! will be migrated in Phase 2.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// CO2 record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CO2Record {
    pub timestamp: DateTime<Utc>,
    pub co2_kg: f64,
    pub operation: String,
    pub device_id: Option<String>,
}

/// CO2 Tracker - placeholder for full implementation
#[derive(Debug, Clone)]
pub struct CO2Tracker {
    pub records: Vec<CO2Record>,
}

impl CO2Tracker {
    pub fn new() -> Self {
        Self {
            records: Vec::new(),
        }
    }

    /// Record CO2 emission (simplified implementation)
    pub fn record_emission(&mut self, co2_kg: f64, operation: String) {
        let record = CO2Record {
            timestamp: Utc::now(),
            co2_kg,
            operation,
            device_id: None,
        };
        self.records.push(record);
    }

    /// Get total CO2 (simplified implementation)
    pub fn total_co2(&self) -> f64 {
        self.records.iter().map(|r| r.co2_kg).sum()
    }
}

impl Default for CO2Tracker {
    fn default() -> Self {
        Self::new()
    }
}
