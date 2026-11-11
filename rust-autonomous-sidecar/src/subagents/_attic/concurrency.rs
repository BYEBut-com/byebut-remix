// src/autonomous/subagents/concurrency.rs
//! Simple wrapper around a Tokio `Semaphore` to limit the number of
//! concurrently running sub‑agents.  The wrapper makes the intent explicit
//! and provides a convenient `acquire` method that returns a permit which
//! releases automatically when dropped.

use std::sync::Arc;
use tokio::sync::{Semaphore, SemaphorePermit};

/// `ConcurrencyLimiter` holds a semaphore with a configurable number of
/// permits.  Sub‑agents call `acquire().await` before starting a heavy
/// operation and hold the returned `SemaphorePermit` for the duration of the
/// work.
#[derive(Clone, Debug)]
pub struct ConcurrencyLimiter {
    semaphore: Arc<Semaphore>,
}

impl ConcurrencyLimiter {
    /// Create a new limiter with `max_concurrent` permits.
    pub fn new(max_concurrent: usize) -> Self {
        Self {
            semaphore: Arc::new(Semaphore::new(max_concurrent)),
        }
    }

    /// Acquire a permit; the returned guard releases the permit when dropped.
    pub async fn acquire(&self) -> SemaphorePermit<'_> {
        self.semaphore.acquire().await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
    }
}

impl Default for ConcurrencyLimiter {
    fn default() -> Self {
        // Default to 4 concurrent sub‑agents – matches existing hard‑coded
        // values in `executor_engine.rs`.
        Self::new(4)
    }
}