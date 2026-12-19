//! Coordinación de shutdown para tasks de larga vida (loops `tokio::spawn`).
//!
//! Problema que resuelve: los loops periódicos (`loop { sleep/tick }`) no
//! tienen condición de salida propia — dependen del runtime drop al salir
//! el proceso, lo que genera tasks zombie entre restarts de pm2 y trabajo
//! residual durante el graceful shutdown.
//!
//! Uso en un loop de larga vida:
//! ```ignore
//! loop {
//!     if background::sleep_or_shutdown(Duration::from_secs(60)).await {
//!         break; // shutdown pedido — salir limpio
//!     }
//!     // ... trabajo del ciclo ...
//! }
//! ```
//! Para loops basados en `interval.tick()` usar `select!` con
//! `background::shutdown_notified()`.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tokio::sync::Notify;

static SHUTDOWN_REQUESTED: AtomicBool = AtomicBool::new(false);
static SHUTDOWN_NOTIFY: std::sync::LazyLock<Notify> = std::sync::LazyLock::new(Notify::new);

/// `true` si graceful_shutdown ya pidió detener los loops de fondo.
pub fn shutdown_requested() -> bool {
    SHUTDOWN_REQUESTED.load(Ordering::SeqCst)
}

/// Future que resuelve cuando se pide shutdown. Combinable con `tokio::select!`.
pub fn shutdown_notified() -> std::pin::Pin<Box<dyn std::future::Future<Output = ()> + Send>> {
    Box::pin(async move {
        // Chequeo previo: si el flag ya estaba prendido antes de registrar
        // el waiter, `notify_waiters` no deja permiso — sin este check el
        // loop dormiría un ciclo entero de más.
        if shutdown_requested() {
            return;
        }
        SHUTDOWN_NOTIFY.notified().await;
    })
}

/// Pide shutdown a todos los loops supervisados. Idempotente.
/// Lo llama `graceful_shutdown` apenas recibe la señal.
pub fn request_shutdown() {
    SHUTDOWN_REQUESTED.store(true, Ordering::SeqCst);
    SHUTDOWN_NOTIFY.notify_waiters();
}

/// Sleep interrumpible por shutdown. Devuelve `true` si hay que cortar el loop.
pub async fn sleep_or_shutdown(duration: Duration) -> bool {
    if shutdown_requested() {
        return true;
    }
    tokio::select! {
        _ = tokio::time::sleep(duration) => false,
        _ = shutdown_notified() => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn sleep_or_shutdown_returns_false_on_timeout() {
        // No podemos apagar el flag global en tests (es proceso-wide),
        // pero sí verificar que un sleep corto no dispara shutdown.
        assert!(!sleep_or_shutdown(Duration::from_millis(1)).await);
    }
}
