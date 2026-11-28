//! SingleFlight — alloy E3.4 del mining A–I.
//!
//! Dedup de computaciones concurrentes por key: N callers simultáneos
//! para la misma key comparten UNA sola ejecución; el resto espera el
//! resultado. Evita thundering herd sobre recursos caros compartidos
//! (LLM/Ollama calls, canonical_rag retrieve, dataset reload).
//!
//! Implementación async sobre `tokio::sync::OnceCell`: `get_or_init`
//! garantiza que sólo un caller corre `f`; los demás await el mismo
//! resultado. La entrada se remueve al completar — un caller que llega
//! después de la remoción inicia una nueva computación (tradeoff
//! estándar: ventana mínima de duplicación vs. crecimiento del mapa).

use std::collections::HashMap;
use std::future::Future;
use std::hash::Hash;
use std::sync::Arc;
use tokio::sync::{Mutex, OnceCell};

pub struct SingleFlight<K, V> {
    inflight: Mutex<HashMap<K, Arc<OnceCell<V>>>>,
}

impl<K, V> Default for SingleFlight<K, V>
where
    K: Eq + Hash + Clone,
    V: Clone + Send + Sync + 'static,
{
    fn default() -> Self {
        Self::new()
    }
}

impl<K, V> SingleFlight<K, V>
where
    K: Eq + Hash + Clone,
    V: Clone + Send + Sync + 'static,
{
    pub fn new() -> Self {
        Self {
            inflight: Mutex::new(HashMap::new()),
        }
    }

    /// Ejecuta `f` sólo si no hay una computación en curso para `key`.
    /// Todos los callers concurrentes reciben el mismo `V`.
    pub async fn call<F, Fut>(&self, key: K, f: F) -> V
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = V>,
    {
        let cell = {
            let mut map = self.inflight.lock().await;
            map.entry(key.clone())
                .or_insert_with(|| Arc::new(OnceCell::new()))
                .clone()
        };
        let value = cell.get_or_init(|| f()).await.clone();
        self.inflight.lock().await.remove(&key);
        value
    }

    /// Cantidad de computaciones en curso (observabilidad/tests).
    pub async fn inflight_len(&self) -> usize {
        self.inflight.lock().await.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::time::Duration;

    #[tokio::test]
    async fn concurrent_callers_share_one_execution() {
        let sf = Arc::new(SingleFlight::<&'static str, u32>::new());
        let calls = Arc::new(AtomicU32::new(0));

        let mut handles = Vec::new();
        for _ in 0..8 {
            let sf = sf.clone();
            let calls = calls.clone();
            handles.push(tokio::spawn(async move {
                sf.call("k", || async move {
                    tokio::time::sleep(Duration::from_millis(20)).await;
                    calls.fetch_add(1, Ordering::SeqCst) + 1
                })
                .await
            }));
        }
        let mut results = Vec::new();
        for h in handles {
            results.push(h.await.unwrap());
        }
        assert!(results.iter().all(|&v| v == 1));
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn sequential_calls_recompute() {
        let sf = SingleFlight::<&'static str, u32>::new();
        let v1 = sf.call("k", || async { 1 }).await;
        let v2 = sf.call("k", || async { 2 }).await;
        assert_eq!(v1, 1);
        assert_eq!(v2, 2);
    }

    #[tokio::test]
    async fn distinct_keys_run_independently() {
        let sf = Arc::new(SingleFlight::<&'static str, u32>::new());
        let calls = Arc::new(AtomicU32::new(0));
        let mut handles = Vec::new();
        for key in ["a", "b", "c"] {
            let sf = sf.clone();
            let calls = calls.clone();
            handles.push(tokio::spawn(async move {
                sf.call(key, || async move {
                    calls.fetch_add(1, Ordering::SeqCst);
                    0
                })
                .await
            }));
        }
        for h in handles {
            h.await.unwrap();
        }
        assert_eq!(calls.load(Ordering::SeqCst), 3);
    }
}
