//! IdempotencyStore — alloy G4.1/G4.2 del mining A–I (FASE 4f del
//! ALLOY_MASTER_PLAN).
//!
//! Run-once por key: la primera ejecución de una key corre; las
//! subsiguientes —secuenciales o concurrentes— reciben el resultado ya
//! computado sin re-ejecutar `f`. Pensado para side-effects de agentes
//! (posts a nervio, escrituras battery/JSONL, evolution proposals,
//! service restarts) donde una ejecución duplicada es un bug, no una
//! feature.
//!
//! ## Semántica elegida
//!
//! [`IdempotencyStore::begin`] devuelve [`BeginResult`]:
//!
//! - `Execute` — el caller es el dueño: DEBE correr `f` y llamar
//!   [`finish`](Self::finish) con el resultado (o usar
//!   [`run_once`](Self::run_once), que lo hace por él).
//! - `AlreadyDone(V)` — la key ya completó dentro del TTL: devuelve el
//!   resultado cacheado, cero re-ejecución.
//! - `InProgress` — hay otra ejecución en curso para la key. El caller
//!   puede [`wait`](Self::wait) el canal `watch` compartido (todos los
//!   waiters reciben el MISMO `V`) o reintentar `begin` más tarde.
//!
//! [`run_once`](Self::run_once) implementa el patrón completo: N callers
//! concurrentes con la misma key → 1 sola ejecución de `f`, todos
//! reciben el mismo resultado (mismo patrón de single-flight que
//! [`super::single_flight::SingleFlight`], pero la entrada COMPLETADA
//! queda registrada — SingleFlight remueve la entrada al terminar y una
//! llamada posterior re-computa; acá no).
//!
//! ## TTL y crecimiento
//!
//! Con [`with_ttl`](Self::with_ttl) las entradas `Done` expiran
//! (lazy: se chequea al acceder + sweep oportunista al insertar cuando
//! el mapa supera [`SWEEP_THRESHOLD`]). Sin TTL las entradas viven lo
//! que viva el proceso — para un store de side-effects de agentes lo
//! razonable es un TTL (horas), no infinito.
//!
//! ## Persistencia: NO (decisión justificada)
//!
//! El store es **in-memory only**. Razones:
//!
//! 1. `V` es genérico — persistir exigiría bound `Serialize` y un
//!    formato; `begin`/`AlreadyDone` devolverían datos
//!    deserializados que pueden no ser equivalentes al `V` original
//!    (p.ej. structs con campos no-`Serialize`).
//! 2. Persistir solo las KEYS completadas sin el resultado no sirve:
//!    el caller que recibe `AlreadyDone` necesita el `V`.
//! 3. Ante un crash, perder el store degrada a **at-least-once**
//!    (re-ejecución tras restart) — la opción segura para side-effects:
//!    un duplicado ocasional post-crash es preferible a un side-effect
//!    perdido silenciosamente. La durabilidad real de "exactly-once"
//!    requiere outbox/transacciones en el destino del side-effect, que
//!    está fuera del scope de esta primitiva.
//!
//! ## Limitaciones documentadas
//!
//! - Si el dueño de un `Execute` muere sin llamar `finish` (pánico de
//!   la task, no del future — `run_once` propaga el panic y el awaiter
//!   muere con ella), la key queda `InFlight` y los waiters cuelgan
//!   del `watch` vacío. Mitigación: [`remove`](Self::remove) cierra el
//!   canal → los waiters reciben `None` y reintentan `begin`. En la
//!   práctica el wiring de middleware siempre produce un
//!   `SubagentResult` (el supervisor captura pánicos), así que
//!   `finish` siempre corre.
//! - `finish` es idempotente-ish: si la entrada ya no es `InFlight`
//!   (fue removida), se re-crea como `Done` — el último `finish` gana.
//! - El clock es `std::time::Instant` (monotónico): inmune a saltos de
//!   reloj del sistema para el TTL.

use std::collections::HashMap;
use std::future::Future;
use std::hash::Hash;
use std::time::{Duration, Instant};
use tokio::sync::{watch, Mutex};

/// Canal de wakeup de una ejecución en curso: el dueño hace
/// `tx.send(Some(value))` en `finish`; los waiters reciben el MISMO
/// `V` (un `watch` de un slot — el último send gana, y hay a lo sumo
/// un send por key porque `finish` corre una vez por `Execute`).
/// El `_rx` retenido garantiza que el canal nunca quede "sin
/// receivers" (lo que haría fallar `send` en watch).
struct InFlight<V> {
    tx: watch::Sender<Option<V>>,
    _rx: watch::Receiver<Option<V>>,
}

impl<V> InFlight<V> {
    fn new() -> Self {
        let (tx, rx) = watch::channel(None);
        Self { tx, _rx: rx }
    }
}

/// Resultado de [`IdempotencyStore::begin`].
#[derive(Debug)]
pub enum BeginResult<V> {
    /// El caller debe ejecutar y luego llamar `finish`.
    Execute,
    /// La key ya completó: resultado cacheado.
    AlreadyDone(V),
    /// Otra ejecución está en curso para esta key.
    InProgress,
}

enum Entry<V> {
    InFlight(InFlight<V>),
    Done {
        value: V,
        expires_at: Option<Instant>,
    },
}

impl<V> Entry<V> {
    fn is_expired(&self) -> bool {
        match self {
            Entry::Done {
                expires_at: Some(t),
                ..
            } => Instant::now() >= *t,
            _ => false,
        }
    }
}

/// Umbral de tamaño del mapa a partir del cual `begin` hace un sweep de
/// entradas `Done` expiradas (evita crecimiento si las keys nunca se
/// re-acceden).
const SWEEP_THRESHOLD: usize = 1024;

/// Store run-once por key. `V` debe ser `Clone` (los waiters comparten
/// el resultado) + `Send + Sync + 'static` para uso async.
pub struct IdempotencyStore<K, V> {
    inner: Mutex<HashMap<K, Entry<V>>>,
    /// TTL aplicado a las entradas `Done` (None = no expiran).
    ttl: Option<Duration>,
}

impl<K, V> Default for IdempotencyStore<K, V>
where
    K: Eq + Hash + Clone + Send + 'static,
    V: Clone + Send + Sync + 'static,
{
    fn default() -> Self {
        Self::new()
    }
}

impl<K, V> IdempotencyStore<K, V>
where
    K: Eq + Hash + Clone + Send + 'static,
    V: Clone + Send + Sync + 'static,
{
    /// Store sin TTL: las entradas completadas viven hasta `remove`
    /// o el fin del proceso.
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(HashMap::new()),
            ttl: None,
        }
    }

    /// Store con TTL para las entradas `Done` (las `InFlight` no
    /// expiran — dependen del dueño).
    pub fn with_ttl(ttl: Duration) -> Self {
        Self {
            inner: Mutex::new(HashMap::new()),
            ttl: Some(ttl),
        }
    }

    /// Marca el inicio de una ejecución para `key`.
    ///
    /// Contrato: si devuelve `Execute`, el caller DEBE llamar
    /// [`finish`](Self::finish) al completar (o [`run_once`](Self::run_once)
    /// que lo encapsula). Si devuelve `InProgress`, usar
    /// [`wait`](Self::wait) para obtener el resultado del dueño.
    pub async fn begin(&self, key: K) -> BeginResult<V> {
        let mut map = self.inner.lock().await;
        // Sweep oportunista de Done expiradas cuando el mapa crece.
        if map.len() >= SWEEP_THRESHOLD {
            map.retain(|_, e| !e.is_expired());
        }
        match map.get(&key) {
            Some(Entry::InFlight(_)) => BeginResult::InProgress,
            Some(Entry::Done { value, expires_at }) => {
                let expired = expires_at
                    .map(|t| Instant::now() >= t)
                    .unwrap_or(false);
                if !expired {
                    BeginResult::AlreadyDone(value.clone())
                } else {
                    // Expirada: reclamar como nueva ejecución.
                    map.insert(key, Entry::InFlight(InFlight::new()));
                    BeginResult::Execute
                }
            }
            None => {
                map.insert(key, Entry::InFlight(InFlight::new()));
                BeginResult::Execute
            }
        }
    }

    /// Completa una ejecución iniciada con `begin` → `Execute`.
    /// Despierta a los waiters (send por `watch`) y registra la entrada
    /// como `Done` con el TTL configurado.
    pub async fn finish(&self, key: &K, value: V) {
        let tx = {
            let mut map = self.inner.lock().await;
            let tx = match map.get(key) {
                Some(Entry::InFlight(f)) => Some(f.tx.clone()),
                _ => None,
            };
            let expires_at = self.ttl.map(|d| Instant::now() + d);
            map.insert(
                key.clone(),
                Entry::Done {
                    value: value.clone(),
                    expires_at,
                },
            );
            tx
        };
        // Despierta waiters suscriptos antes del swap (todos reciben
        // el mismo V). Si la entrada no era InFlight no hay waiters.
        if let Some(tx) = tx {
            let _ = tx.send(Some(value));
        }
    }

    /// Espera el resultado de una key `InFlight` (o devuelve el `Done`
    /// vigente). `None` si la key no existe, expiró, o el dueño fue
    /// removido (`remove`) mientras se esperaba — el caller puede
    /// reintentar `begin`/`run_once`.
    pub async fn wait(&self, key: &K) -> Option<V> {
        let mut rx = {
            let map = self.inner.lock().await;
            match map.get(key) {
                // Suscripción bajo el lock del mapa: `finish` hace el
                // send DESPUÉS del swap a Done, así que ningún send se
                // pierde entre el subscribe y el recv.
                Some(Entry::InFlight(f)) => f.tx.subscribe(),
                Some(e @ Entry::Done { value, .. }) if !e.is_expired() => {
                    return Some(value.clone());
                }
                _ => return None,
            }
        };
        // Loop borrow/changed: si el send cae entre el borrow y el
        // changed().await, changed() retorna Ok inmediato (valor no
        // visto) → re-iteramos y lo leemos. Sin missed wakeup.
        loop {
            {
                let borrowed = rx.borrow();
                if let Some(v) = borrowed.as_ref() {
                    return Some(v.clone());
                }
            }
            if rx.changed().await.is_err() {
                // Canal cerrado: el InFlight fue removido del mapa.
                return None;
            }
        }
    }

    /// Remueve la entrada de `key` (cualquier estado). Limpieza manual:
    /// si había `InFlight`, los waiters reciben `None` (el canal se
    /// cierra al dropear el `Sender`) y `run_once` reintenta `begin` —
    /// no quedan colgados.
    pub async fn remove(&self, key: &K) {
        self.inner.lock().await.remove(key);
    }

    /// Cantidad de entradas registradas (observabilidad/tests).
    pub async fn len(&self) -> usize {
        self.inner.lock().await.len()
    }

    /// `true` si la key está en estado `Done` no expirado.
    pub async fn is_done(&self, key: &K) -> bool {
        let map = self.inner.lock().await;
        matches!(map.get(key), Some(e @ Entry::Done { .. }) if !e.is_expired())
    }

    /// Run-once completo: primera llamada ejecuta `f`; las siguientes
    /// (secuenciales → `AlreadyDone`, concurrentes → esperan el mismo
    /// resultado vía `watch`) devuelven el resultado cacheado sin re-ejecutar.
    ///
    /// N callers concurrentes → exactamente 1 ejecución de `f`.
    pub async fn run_once<F, Fut>(&self, key: K, f: F) -> V
    where
        F: FnOnce() -> Fut + Send,
        Fut: Future<Output = V> + Send,
    {
        loop {
            match self.begin(key.clone()).await {
                BeginResult::Execute => {
                    let value = f().await;
                    self.finish(&key, value.clone()).await;
                    return value;
                }
                BeginResult::AlreadyDone(v) => return v,
                BeginResult::InProgress => {
                    // Esperar al dueño; si la entrada desapareció
                    // (remove manual), reintentar begin.
                    if let Some(v) = self.wait(&key).await {
                        return v;
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Arc;

    #[tokio::test]
    async fn run_once_executes_only_once_for_same_key() {
        let store = IdempotencyStore::<&'static str, u32>::new();
        let calls = AtomicU32::new(0);
        let v1 = {
            let c = &calls;
            store
                .run_once("k", move || async move { c.fetch_add(1, Ordering::SeqCst) + 1 })
                .await
        };
        let v2 = store.run_once("k", || async { 999 }).await;
        assert_eq!(v1, 1);
        assert_eq!(v2, 1, "segunda llamada misma key devuelve cacheado");
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn distinct_keys_both_execute() {
        let store = IdempotencyStore::<&'static str, u32>::new();
        let calls = AtomicU32::new(0);
        for key in ["a", "b", "c"] {
            let c = &calls;
            store.run_once(key, move || async move { c.fetch_add(1, Ordering::SeqCst) }).await;
        }
        assert_eq!(calls.load(Ordering::SeqCst), 3);
    }

    #[tokio::test]
    async fn ttl_expiry_allows_reexecution() {
        let store = IdempotencyStore::<&'static str, u32>::with_ttl(Duration::from_millis(50));
        let calls = AtomicU32::new(0);
        let v1 = {
            let c = &calls;
            store.run_once("k", move || async move { c.fetch_add(1, Ordering::SeqCst) }).await
        };
        tokio::time::sleep(Duration::from_millis(80)).await;
        let v2 = {
            let c = &calls;
            store.run_once("k", move || async move { c.fetch_add(1, Ordering::SeqCst) + 10 }).await
        };
        assert_eq!(v1, 0);
        assert_eq!(v2, 11, "tras TTL la key re-ejecuta");
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[tokio::test]
    async fn concurrent_callers_share_single_execution() {
        let store = Arc::new(IdempotencyStore::<&'static str, u32>::new());
        let calls = Arc::new(AtomicU32::new(0));
        let mut handles = Vec::new();
        for _ in 0..8 {
            let store = store.clone();
            let calls = calls.clone();
            handles.push(tokio::spawn(async move {
                store
                    .run_once("k", move || {
                        let c = calls.clone();
                        async move {
                            tokio::time::sleep(Duration::from_millis(20)).await;
                            c.fetch_add(1, Ordering::SeqCst) + 1
                        }
                    })
                    .await
            }));
        }
        let mut results = Vec::new();
        for h in handles {
            results.push(h.await.unwrap());
        }
        assert!(results.iter().all(|&v| v == 1));
        assert_eq!(calls.load(Ordering::SeqCst), 1, "N concurrentes → 1 ejecución");
    }

    #[tokio::test]
    async fn begin_reports_execute_inprogress_alreadydone() {
        let store = IdempotencyStore::<&'static str, String>::new();
        assert!(matches!(store.begin("k").await, BeginResult::Execute));
        assert!(matches!(store.begin("k").await, BeginResult::InProgress));
        store.finish(&"k", "done".to_string()).await;
        match store.begin("k").await {
            BeginResult::AlreadyDone(v) => assert_eq!(v, "done"),
            _ => panic!("debía ser AlreadyDone"),
        }
    }

    #[tokio::test]
    async fn wait_returns_none_for_unknown_key() {
        let store = IdempotencyStore::<&'static str, u32>::new();
        assert!(store.wait(&"nope").await.is_none());
    }

    #[tokio::test]
    async fn failure_result_is_also_cached() {
        // Run-once cachea TODO resultado (éxito o fracaso): misma key
        // no re-ejecuta ni siquiera tras fallo — el caller que quiera
        // reintentar debe usar otra key (o esperar el TTL). Semántica
        // documentada en el módulo.
        let store = IdempotencyStore::<&'static str, bool>::new();
        let calls = AtomicU32::new(0);
        let c = &calls;
        let r1 = store.run_once("k", move || async move { c.fetch_add(1, Ordering::SeqCst); false }).await;
        let r2 = store.run_once("k", || async { true }).await;
        assert!(!r1 && !r2);
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }
}
