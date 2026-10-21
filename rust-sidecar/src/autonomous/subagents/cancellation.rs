// src/autonomous/subagents/cancellation.rs
//! Cancelación y pausa granular de sub‑agentes.
//!
//! Cada tarea recibe un `Arc<CancellationToken>` al crearse.  El sub‑agente
//! comprueba `token.is_cancelled()` en sus puntos de espera o utiliza
//! `token.cancelled().await` para bloquearse hasta que se solicite la
//! cancelación.  El orquestador llama a `token.cancel()` para detener una
//! tarea concreta sin afectar al resto.
//!
//! # Ejemplo
//! ```rust
//! use std::sync::Arc;
//! use crate::autonomous::subagents::cancellation::CancellationToken;
//!
//! async fn long_task(token: Arc<CancellationToken>) {
//!     for step in 0..100 {
//!         if token.is_cancelled() {
//!             tracing::warn!("Task cancelled at step {}", step);
//!             return;
//!         }
//!         // … work …
//!         tokio::time::sleep(std::time::Duration::from_millis(100)).await;
//!     }
//! }
//! ```

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use tokio::sync::Notify;

/// Token de cancelación compartible entre el orquestador y el sub‑agente.
#[derive(Debug, Clone)]
pub struct CancellationToken {
    /// Flag atómico para consultas no bloqueantes.
    cancelled: Arc<AtomicBool>,
    /// Notificador para esperas bloqueantes via `cancelled().await`.
    notify: Arc<Notify>,
}

impl CancellationToken {
    /// Crea un nuevo token (no cancelado).
    pub fn new() -> Self {
        Self {
            cancelled: Arc::new(AtomicBool::new(false)),
            notify: Arc::new(Notify::new()),
        }
    }

    /// Cancela el token y notifica a todos los waiter.
    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.notify.notify_waiters();
    }

    /// Devuelve `true` si el token ya fue cancelado.
    #[inline]
    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    /// Espera de forma asíncrona hasta que `cancel()` sea llamado.
    /// Retorna de inmediato si el token ya fue cancelado.
    pub async fn cancelled(&self) {
        if self.is_cancelled() {
            return;
        }
        self.notify.notified().await;
    }
}

impl Default for CancellationToken {
    fn default() -> Self {
        Self::new()
    }
}

/// Mapa global de tokens activos, indexado por task_id.
/// El orquestador registra/elimina tokens aquí; los endpoints HTTP los consultan.
use dashmap::DashMap;
use once_cell::sync::Lazy;

pub static ACTIVE_TOKENS: Lazy<DashMap<String, Arc<CancellationToken>>> =
    Lazy::new(DashMap::new);

/// Registra un nuevo token para `task_id`.
pub fn register_token(task_id: String) -> Arc<CancellationToken> {
    let token = Arc::new(CancellationToken::new());
    ACTIVE_TOKENS.insert(task_id, Arc::clone(&token));
    token
}

/// Cancela la tarea `task_id` si existe. Devuelve `true` si la cancelación se aplicó.
pub fn cancel_task(task_id: &str) -> bool {
    if let Some(token) = ACTIVE_TOKENS.get(task_id) {
        token.cancel();
        true
    } else {
        false
    }
}

/// Elimina el token del mapa (llamar al finalizar la tarea).
pub fn remove_token(task_id: &str) {
    ACTIVE_TOKENS.remove(task_id);
}
