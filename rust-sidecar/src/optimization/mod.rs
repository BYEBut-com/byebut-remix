//! PHASE 2-7 OPTIMIZATIONS
//! Lock contention, async I/O, profiling, and load testing harness
//!
//! This module consolidates all optimization phases:
//! - PHASE 2: Lock Contention (RwLock → parking_lot)
//! - PHASE 3: Async I/O (blocking → tokio)
//! - PHASE 4: Profiling Harness (latency + memory)
//! - PHASE 5: Load Testing (concurrent operations)

use serde::{Deserialize, Serialize};

pub mod async_io;
pub mod load_testing;
pub mod lock_contention;
pub mod profiling;

pub use async_io::AsyncIOMetrics;
pub use load_testing::LoadTestResults;
pub use lock_contention::LockContentionMetrics;
pub use profiling::ProfilingResults;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationResults {
    pub lock_contention: Option<LockContentionMetrics>,
    pub async_io: Option<AsyncIOMetrics>,
    pub profiling: Option<ProfilingResults>,
    pub load_testing: Option<LoadTestResults>,
}

impl Default for OptimizationResults {
    fn default() -> Self {
        Self::new()
    }
}

impl OptimizationResults {
    pub fn new() -> Self {
        Self {
            lock_contention: None,
            async_io: None,
            profiling: None,
            load_testing: None,
        }
    }

    pub fn summary(&self) -> String {
        let mut summary = String::from("=== OPTIMIZATION RESULTS SUMMARY ===\n");

        if let Some(ref lc) = self.lock_contention {
            summary.push_str(&format!("Lock Contention: {}\n", lc.summary()));
        }
        if let Some(ref ai) = self.async_io {
            summary.push_str(&format!("Async I/O: {}\n", ai.summary()));
        }
        if let Some(ref prof) = self.profiling {
            summary.push_str(&format!("Profiling: {}\n", prof.summary()));
        }
        if let Some(ref load) = self.load_testing {
            summary.push_str(&format!("Load Testing: {}\n", load.summary()));
        }

        summary
    }
}
