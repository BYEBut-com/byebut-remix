// src/autonomous/subagents/shared_result.rs
//! Utility for sharing a result between concurrent sub‑agents.
//!
//! The struct holds an `Arc<RwLock<Option<T>>>` so that many tasks can
//! await a value that will be produced by exactly one producer.  It mimics
//! a simple future that can be resolved externally.
//!
//! # Example
//! ```rust
//! use crate::autonomous::subagents::shared_result::SharedResult;
//! use std::sync::Arc;
//! use tokio::sync::RwLock;
//!
//! let shared = SharedResult::<String>::new();
//! let producer = {
//!     let s = shared.clone();
//!     tokio::spawn(async move { s.set("hello".to_string()).await });
//! };
//! let consumer = {
//!     let s = shared.clone();
//!     tokio::spawn(async move { s.get().await.unwrap() })
//! };
//! let (p_res, c_res) = tokio::join!(producer, consumer);
//! assert_eq!(c_res, "hello");
//! ```
//!
//! The implementation is deliberately lightweight – it does **not** persist
//! to disk, it only lives in memory for the duration of the process.  For
//! long‑running jobs that need durability you can later replace it with a
//! persisted store (e.g. Supabase, S3, etc.).

use std::sync::Arc;
use tokio::sync::RwLock;

/// SharedResult holds an optional value that can be set exactly once.
/// Consumers can await the value; if it is not yet set they will block
/// until `set` is called.
#[derive(Clone, Debug)]
pub struct SharedResult<T> {
    inner: Arc<RwLock<Option<T>>>,
}

impl<T> SharedResult<T> {
    /// Create a new, empty SharedResult.
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(None)),
        }
    }

    /// Set the value. If a value is already present the call overwrites it.
    /// This method is async because we need to acquire the write lock.
    pub async fn set(&self, value: T) {
        let mut guard = self.inner.write().await;
        *guard = Some(value);
    }

    /// Get a reference to the inner value, waiting until it is set.
    /// Returns `None` only if the lock poisoned – which cannot happen with Tokio.
    pub async fn get(&self) -> Option<T>
    where
        T: Clone,
    {
        loop {
            let guard = self.inner.read().await;
            if let Some(v) = &*guard {
                return Some(v.clone());
            }
            // Drop the read lock before awaiting again to avoid deadlock.
            drop(guard);
            // Yield to the scheduler; a tiny delay prevents a busy loop.
            tokio::task::yield_now().await;
        }
    }
}

impl<T> Default for SharedResult<T> {
    fn default() -> Self {
        Self::new()
    }
}

// ─── Helpers de contexto compartido ──────────────────────────────────────────

impl<T: Clone + Send + Sync + 'static> SharedResult<T> {
    /// Intenta obtener el valor sin bloquear.  Devuelve `None` si aún no está disponible.
    pub async fn try_get(&self) -> Option<T> {
        let guard = self.inner.read().await;
        guard.as_ref().cloned()
    }
}

/// Crea un `SharedResult<T>` ya inicializado con `value`.
/// Útil para un sub‑agente productor que ya tiene el resultado listo.
///
/// # Ejemplo
/// ```rust
/// let shared = share("resultado_del_agente".to_string());
/// // otro sub‑agente puede: shared.get().await
/// ```
pub fn share<T: Clone + Send + Sync>(value: T) -> SharedResult<T> {
    // Inicializamos de forma síncrona usando Arc directo — sin await.
    let inner = std::sync::Arc::new(tokio::sync::RwLock::new(Some(value)));
    SharedResult { inner }
}
