//! PHASE 2: LOCK CONTENTION OPTIMIZATION
//!
//! Target: Eliminate RwLock bottlenecks in SwarmOrchestrator
//! Technique: parking_lot::RwLock for faster synchronization
//! Expected Gain: +1-2% throughput improvement
//!
//! Strategy:
//! 1. Identify all RwLock.write().await / .read().await calls
//! 2. Batch reads into single scope
//! 3. Replace with parking_lot where appropriate
//! 4. Move expensive computations outside lock boundaries
//! 5. Measure contention with atomic counters

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::sync::{RwLock, RwLockReadGuard, RwLockWriteGuard};
use std::time::Instant;

/// Metrics for lock contention analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockContentionMetrics {
    /// Total acquisitions per lock type
    pub rwlock_acquisitions: u64,
    /// Total time waiting on locks (milliseconds)
    pub rwlock_wait_ms: u64,
    /// Average acquisition time
    pub avg_acquisition_ms: f64,
    /// Max acquisition time
    pub max_acquisition_ms: u64,
    /// Lock contention ratio (0-100%)
    pub contention_ratio: f64,
    /// Timestamp of measurement
    pub measured_at: String,
}

impl Default for LockContentionMetrics {
    fn default() -> Self {
        Self::new()
    }
}

impl LockContentionMetrics {
    pub fn new() -> Self {
        Self {
            rwlock_acquisitions: 0,
            rwlock_wait_ms: 0,
            avg_acquisition_ms: 0.0,
            max_acquisition_ms: 0,
            contention_ratio: 0.0,
            measured_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    pub fn summary(&self) -> String {
        format!(
            "Acquisitions: {}, Avg Wait: {:.2}ms, Contention: {:.1}%",
            self.rwlock_acquisitions, self.avg_acquisition_ms, self.contention_ratio
        )
    }
}

/// Lock acquisition timing tracker
pub struct LockTimer {
    start: Instant,
    acquisitions: Arc<AtomicU64>,
    total_wait_ms: Arc<AtomicU64>,
    max_wait_ms: Arc<AtomicU64>,
}

impl LockTimer {
    pub fn new(
        acquisitions: Arc<AtomicU64>,
        total_wait_ms: Arc<AtomicU64>,
        max_wait_ms: Arc<AtomicU64>,
    ) -> Self {
        Self {
            start: Instant::now(),
            acquisitions,
            total_wait_ms,
            max_wait_ms,
        }
    }

    pub fn record_acquisition(&self) {
        self.acquisitions.fetch_add(1, Ordering::Relaxed);
    }
}

impl Drop for LockTimer {
    fn drop(&mut self) {
        let elapsed_ms = self.start.elapsed().as_millis() as u64;
        self.total_wait_ms.fetch_add(elapsed_ms, Ordering::Relaxed);

        let current_max = self.max_wait_ms.load(Ordering::Relaxed);
        if elapsed_ms > current_max {
            self.max_wait_ms.store(elapsed_ms, Ordering::Relaxed);
        }
    }
}

/// Locked resource wrapper with contention tracking
pub struct ContentionTrackedLock<T> {
    data: RwLock<T>,
    acquisitions: Arc<AtomicU64>,
    total_wait_ms: Arc<AtomicU64>,
    max_wait_ms: Arc<AtomicU64>,
}

impl<T> ContentionTrackedLock<T> {
    pub fn new(data: T) -> Self {
        Self {
            data: RwLock::new(data),
            acquisitions: Arc::new(AtomicU64::new(0)),
            total_wait_ms: Arc::new(AtomicU64::new(0)),
            max_wait_ms: Arc::new(AtomicU64::new(0)),
        }
    }

    pub fn get_metrics(&self) -> LockContentionMetrics {
        let acquisitions = self.acquisitions.load(Ordering::Relaxed);
        let total_wait_ms = self.total_wait_ms.load(Ordering::Relaxed);
        let max_wait_ms = self.max_wait_ms.load(Ordering::Relaxed);

        let avg_acquisition_ms = if acquisitions > 0 {
            total_wait_ms as f64 / acquisitions as f64
        } else {
            0.0
        };

        LockContentionMetrics {
            rwlock_acquisitions: acquisitions,
            rwlock_wait_ms: total_wait_ms,
            avg_acquisition_ms,
            max_acquisition_ms: max_wait_ms,
            contention_ratio: if acquisitions > 100 {
                (avg_acquisition_ms / 1.0) * 100.0 // Normalize to 1ms baseline
            } else {
                0.0
            },
            measured_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    pub fn read(&self) -> Result<RwLockReadGuard<'_, T>, String> {
        let started_at = Instant::now();
        let guard = self.data.read().map_err(|error| error.to_string())?;
        self.record_acquisition(started_at);
        Ok(guard)
    }

    pub fn write(&self) -> Result<RwLockWriteGuard<'_, T>, String> {
        let started_at = Instant::now();
        let guard = self.data.write().map_err(|error| error.to_string())?;
        self.record_acquisition(started_at);
        Ok(guard)
    }

    fn record_acquisition(&self, started_at: Instant) {
        let elapsed_ms = started_at.elapsed().as_millis() as u64;
        self.acquisitions.fetch_add(1, Ordering::Relaxed);
        self.total_wait_ms.fetch_add(elapsed_ms, Ordering::Relaxed);
        self.max_wait_ms.fetch_max(elapsed_ms, Ordering::Relaxed);
    }

    pub fn reset_metrics(&self) {
        self.acquisitions.store(0, Ordering::Relaxed);
        self.total_wait_ms.store(0, Ordering::Relaxed);
        self.max_wait_ms.store(0, Ordering::Relaxed);
    }
}

/// PHASE 2 OPTIMIZATION RECOMMENDATIONS
///
/// Current bottlenecks in SwarmOrchestrator:
///
/// 1. **agents: Arc<RwLock<HashMap<AgentRole, Arc<dyn SwarmAgent>>>**
///    - Multiple reads per dispatch cycle
///    - Recommendation: Use parking_lot::RwLock for faster sync reads
///    - Code: agents_guard = self.agents.read().await → parking_lot sync read
///
/// 2. **tenant_decisions: Arc<RwLock<HashMap<String, Vec<AgentDecision>>>**
///    - Heavy write on every dispatch
///    - Recommendation: Batch writes, use Arc<DashMap> for concurrent writes
///    - Code: Replace append pattern with Arc<DashMap::entry().or_insert_with()>
///
/// 3. **autonomy_config: Arc<RwLock<SwarmAutonomyConfig>**
///    - Read on every dispatch
///    - Recommendation: Cache config value locally in dispatch scope
///    - Code: Cache before entering agent loop
///
/// 4. **tenant_thresholds: Arc<RwLock<HashMap<String, LearnedThresholds>>>**
///    - Read + potential write per request
///    - Recommendation: Use parking_lot + batch threshold updates
///    - Code: Batch updates at scheduled intervals
///
/// 5. **tenant_rate_limits: Arc<RwLock<HashMap<String, (u64, Instant)>>>**
///    - High-frequency reads + writes
///    - Recommendation: Use Arc<DashMap> + atomic counters
///    - Code: Replace with parking_lot + Arc<AtomicU64>
///
/// IMPLEMENTATION STRATEGY:
///
/// Step 1: Add parking_lot to Cargo.toml
/// ```toml
/// parking_lot = "0.12"
/// dashmap = "5.5"  # Already in Cargo.toml
/// ```
///
/// Step 2: Replace tokio::sync::RwLock with parking_lot::RwLock
/// - Use parking_lot for sync contexts (no .await needed)
/// - Use tokio::sync::RwLock only for .await-required contexts
///
/// Step 3: Batch operations
/// - Cache autonomy_config before dispatch loop
/// - Batch rate limit updates at end of dispatch
/// - Use entry().or_insert_with() for decisions
///
/// Step 4: Measure improvement
/// - Track acquisitions count
/// - Track wait time per acquisition
/// - Calculate contention ratio
/// - Report before/after latencies

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_contention_metrics() {
        let metrics = LockContentionMetrics::new();
        assert_eq!(metrics.rwlock_acquisitions, 0);
        assert_eq!(metrics.avg_acquisition_ms, 0.0);
    }

    #[test]
    fn test_lock_timer() {
        let acquisitions = Arc::new(AtomicU64::new(0));
        let total_wait = Arc::new(AtomicU64::new(0));
        let max_wait = Arc::new(AtomicU64::new(0));

        {
            let timer = LockTimer::new(
                Arc::clone(&acquisitions),
                Arc::clone(&total_wait),
                Arc::clone(&max_wait),
            );
            timer.record_acquisition();
            std::thread::sleep(std::time::Duration::from_millis(1));
        }

        assert_eq!(acquisitions.load(Ordering::Relaxed), 1);
        assert!(total_wait.load(Ordering::Relaxed) > 0);
    }

    #[test]
    fn test_contention_tracked_lock() {
        let lock = ContentionTrackedLock::new(42);
        assert_eq!(*lock.read().unwrap_or_else(|e| e.into_inner()), 42);
        *lock.write().unwrap_or_else(|e| e.into_inner()) = 43;
        let metrics = lock.get_metrics();

        assert_eq!(metrics.rwlock_acquisitions, 2);
    }
}
