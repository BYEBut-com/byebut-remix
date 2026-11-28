//! AutoRenewLock — alloy H3.2 (FASE 2c del master plan, cluster 9
//! "posesión en el tiempo").
//!
//! Wrapper RAII **encima** de [`FencingLease`]/[`LeaseManager`]: toma un
//! lease ya adquirido y lo renueva periódicamente desde una task tokio en
//! background mientras el holder viva. Al dropear el guard, la task se
//! cancela y el `FencingLease` se libera (compare-and-delete de fencing).
//!
//! ## Por qué existe
//!
//! Un `FencingLease` tiene TTL fijo: si el holder tarda más que el TTL en
//! terminar su trabajo, el lease expira y otro puede robarlo (el token
//! viejo queda `StaleFencingToken` — eso ya lo garantiza fencing). Para
//! trabajos largos (tasks del orchestrator, repair locks del
//! service_guardian) hay que **renovar antes de expirar**; este guard
//! automatiza ese renew sin que el holder tenga que acordarse.
//!
//! Regla de oro del wiring: `renew_interval` debe ser **confortablemente
//! menor** que `ttl` (recomendado: `ttl / 3` o menos). Si un renew llega
//! tarde y el lease ya expiró, `renew_token` devuelve `Expired` y el lock
//! se declara perdido — no hay "reintento" porque un lease expirado hay
//! que re-adquirir (nuevo epoch) explícitamente.
//!
//! ## Semántica de pérdida de lease (decisión de diseño)
//!
//! - La task de renew corre en loop: `sleep(jittered(interval))` →
//!   `manager.renew_token(&token, ttl)`.
//! - Si `renew_token` devuelve `Ok`, sigue. Si devuelve **cualquier**
//!   `Err` (`NotHeld` = liberado externamente, `Expired` = renew llegó
//!   tarde, `StaleFencingToken` = otro holder lo robó), la task:
//!     1. guarda el `LeaseError` en `lost_reason`,
//!     2. dispara el callback `on_lost` si fue configurado,
//!     3. **termina** (no reintenta: el estado es terminal).
//! - El holder consulta `is_valid()` / `lost_reason()`. **`is_valid()`
//!   refleja el último resultado de renew** — no es un check en vivo;
//!   para un check puntual antes de un write usar
//!   `manager.is_current(lock.token())` (fencing ya lo provee).
//! - Si el holder pierde el lease, NO debe seguir operando como si lo
//!   tuviera: el contrato es "chequear `is_valid()` en los puntos de
//!   decisión" (o `on_lost` para abortar proactivamente). El guard NO
//!   puede abortar la task del holder por sí solo.
//! - `Drop` cancela la task (`JoinHandle::abort`) y el `FencingLease`
//!   interno libera el lease. Si el lease ya estaba perdido/stale, el
//!   release es no-op (semántica compare-and-delete de fencing).
//!
//! ## Jitter
//!
//! El intervalo de cada renew es `renew_interval ± jitter` con LCG
//! determinista (mismo algoritmo Numerical Recipes que
//! `rust-autonomous-sidecar/src/jitter.rs`, std-only acá). El seed se
//! deriva del `epoch` del token: dos locks con epochs distintos producen
//! secuencias distintas y la secuencia es auditable/testeable.
//! `spawn()` usa `jitter = renew_interval / 4` por default; `spawn_with()`
//! permite override total (incluido `Duration::ZERO` para tests).
//!
//! ## Concurrencia
//!
//! `Send + Sync` cuando `K: Send + Sync`. La task sólo necesita un clone
//! del `LeaseManager` (mismo estado, `Arc` interno) y el `FencingToken`
//! (Clone) — nunca posee el guard, así que el drop del holder libera el
//! lease de forma síncrona sin esperas.
//!
//! Requiere un runtime tokio activo al llamar `spawn`/`spawn_with`
//! (`tokio::spawn` paniquea fuera de runtime — comportamiento estándar).

use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::task::JoinHandle;

use super::fencing::{FencingLease, FencingToken, LeaseError, LeaseManager};

/// Callback invocado una única vez cuando el renew falla (pérdida
/// terminal del lease). Recibe el `LeaseError` que causó la pérdida.
pub type OnLost = Arc<dyn Fn(LeaseError) + Send + Sync>;

/// Guard RAII de un lease auto-renovado. NO es `Clone`: igual que
/// `FencingLease`, un solo holder por lock.
pub struct AutoRenewLock<K>
where
    K: Eq + std::hash::Hash + Clone + Send + Sync + 'static,
{
    /// Guard del lease: nunca se lee directamente — existe por RAII,
    /// su `Drop` libera el lease (best-effort compare-and-delete).
    _lease: FencingLease<K>,
    /// Token para checks puntuales y para la task de renew.
    token: FencingToken<K>,
    /// Handle al manager (mismo estado que el del caller).
    manager: LeaseManager<K>,
    /// `Some(err)` una vez que el renew falló — flag terminal de pérdida.
    lost: Arc<Mutex<Option<LeaseError>>>,
    /// Task de renew en background; se aborta en `Drop`.
    task: JoinHandle<()>,
}

impl<K> AutoRenewLock<K>
where
    K: Eq + std::hash::Hash + Clone + Send + Sync + 'static,
{
    /// Atajo: `spawn` con jitter default (`renew_interval / 4`) y sin
    /// callback `on_lost`.
    ///
    /// - `ttl`: duración del lease en cada renew (debe ser > `renew_interval`).
    /// - `renew_interval`: cada cuánto intenta renovar (con jitter).
    pub fn spawn(
        lease: FencingLease<K>,
        manager: LeaseManager<K>,
        ttl: Duration,
        renew_interval: Duration,
    ) -> Self {
        let jitter = renew_interval / 4;
        Self::spawn_with(lease, manager, ttl, renew_interval, jitter, None)
    }

    /// Versión completa: jitter y callback configurables.
    ///
    /// - `jitter`: dispersión ± alrededor de `renew_interval`
    ///   (`Duration::ZERO` = intervalo exacto, útil en tests).
    /// - `on_lost`: callback `Fn(LeaseError)` invocado una vez si el
    ///   renew falla (pérdida terminal). `None` = sólo flag.
    ///
    /// # Panics
    ///
    /// Si `renew_interval` es cero o no hay runtime tokio activo.
    pub fn spawn_with(
        lease: FencingLease<K>,
        manager: LeaseManager<K>,
        ttl: Duration,
        renew_interval: Duration,
        jitter: Duration,
        on_lost: Option<OnLost>,
    ) -> Self {
        assert!(
            !renew_interval.is_zero(),
            "AutoRenewLock: renew_interval debe ser > 0"
        );
        assert!(
            ttl > renew_interval,
            "AutoRenewLock: ttl ({ttl:?}) debe ser mayor que renew_interval ({renew_interval:?})"
        );

        let token = lease.token();
        // Seed determinista derivada del epoch: secuencia de jitter
        // auditable por lease, sin estado compartido extra.
        let mut rng = token
            .epoch()
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .wrapping_add(0xD1B5_4A32_D192_ED03)
            | 1;

        let lost = Arc::new(Mutex::new(None));
        let task = {
            let manager = manager.clone();
            let lost = Arc::clone(&lost);
            let task_token = token.clone();
            tokio::spawn(async move {
                loop {
                    tokio::time::sleep(next_delay(renew_interval, jitter, &mut rng)).await;
                    match manager.renew_token(&task_token, ttl) {
                        Ok(_) => continue,
                        Err(err) => {
                            // Pérdida terminal: flag + callback + exit.
                            if let Ok(mut slot) = lost.lock() {
                                *slot = Some(err);
                            }
                            if let Some(cb) = &on_lost {
                                cb(err);
                            }
                            break;
                        }
                    }
                }
            })
        };

        Self {
            _lease: lease,
            token,
            manager,
            lost,
            task,
        }
    }

    /// Token de fencing del holder (Clone, para checks puntuales).
    pub fn token(&self) -> FencingToken<K> {
        self.token.clone()
    }

    /// `true` mientras el último renew haya sido exitoso (o todavía no
    /// haya corrido ninguno). `false` = pérdida terminal: el holder NO
    /// debe seguir operando como si tuviera el lock.
    ///
    /// OJO: es el resultado del último renew, no un check en vivo. Para
    /// validar antes de un write side-effect usar
    /// `self.manager().is_current(&self.token())`.
    pub fn is_valid(&self) -> bool {
        self.lost_reason().is_none()
    }

    /// Error que causó la pérdida del lease, si la hubo
    /// (`NotHeld`/`Expired`/`StaleFencingToken`).
    pub fn lost_reason(&self) -> Option<LeaseError> {
        self.lost.lock().ok().and_then(|g| *g)
    }

    /// Check en vivo contra el manager: token vigente Y lease no
    /// expirado. Es el `is_current()` de fencing aplicado al lock —
    /// usar antes de writes cuando la corrección importa más que el
    /// flag cacheado del último renew.
    pub fn is_current(&self) -> bool {
        self.manager.is_current(&self.token)
    }

    /// Handle al `LeaseManager` subyacente (mismo estado que el del
    /// caller): permite `acquire`/`release`/`check` manuales.
    pub fn manager(&self) -> &LeaseManager<K> {
        &self.manager
    }

    /// Epoch del token (observabilidad).
    pub fn epoch(&self) -> u64 {
        self.token.epoch()
    }
}

impl<K> Drop for AutoRenewLock<K>
where
    K: Eq + std::hash::Hash + Clone + Send + Sync + 'static,
{
    fn drop(&mut self) {
        // Cancela la task de renew; el FencingLease interno libera el
        // lease al dropear sus campos (release compare-and-delete).
        self.task.abort();
    }
}

/// Delay jittered `period ± jitter` vía LCG (Numerical Recipes), mismo
/// algoritmo que `rust-autonomous-sidecar/src/jitter.rs` pero std-only.
/// `rng` es estado local de la task; el resultado queda en `[0, ∞)`.
fn next_delay(period: Duration, jitter: Duration, rng: &mut u64) -> Duration {
    if jitter.is_zero() {
        return period;
    }
    *rng = rng
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    let span = jitter.as_nanos() as i128;
    let unit = ((*rng >> 11) as f64) / ((1u64 << 53) as f64); // [0,1)
    let offset = (unit * 2.0 - 1.0) * span as f64;
    let nanos = (period.as_nanos() as f64 + offset).max(0.0);
    Duration::from_nanos(nanos as u64)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    /// Poll hasta que `cond` se cumpla o venza `timeout` (sin sleeps
    /// largos: intervalos en ms).
    async fn wait_until<F: Fn() -> bool>(cond: F, timeout: Duration) -> bool {
        let deadline = std::time::Instant::now() + timeout;
        while std::time::Instant::now() < deadline {
            if cond() {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(2)).await;
        }
        cond()
    }

    #[test]
    fn jitter_is_deterministic_and_bounded() {
        let mut rng = 42u64;
        let period = Duration::from_millis(100);
        let jitter = Duration::from_millis(25);
        let mut first = Vec::new();
        for _ in 0..50 {
            first.push(next_delay(period, jitter, &mut rng));
        }
        let mut rng2 = 42u64;
        for expected in first {
            assert_eq!(next_delay(period, jitter, &mut rng2), expected);
        }
        let mut rng3 = 7u64;
        for _ in 0..200 {
            let d = next_delay(period, jitter, &mut rng3);
            assert!(d >= period - jitter && d <= period + jitter, "delay {d:?} fuera de bounds");
        }
        // jitter zero → período exacto
        let mut rng4 = 1u64;
        assert_eq!(next_delay(period, Duration::ZERO, &mut rng4), period);
    }

    #[tokio::test]
    async fn renews_while_alive_and_releases_on_drop() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-1", Duration::from_millis(300)).unwrap();
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(300), // ttl
            Duration::from_millis(30),  // renew_interval
            Duration::ZERO,            // sin jitter: determinista
            None,
        );

        // Deja correr varios renews: ~150ms > ttl original de a lo sumo
        // parcial pero el renew extiende — is_current debe seguir true.
        tokio::time::sleep(Duration::from_millis(150)).await;
        assert!(lock.is_valid(), "el renew debe mantener el lease vivo");
        assert!(lock.is_current(), "check en vivo debe pasar");
        assert!(manager.is_held(&"task-1"));

        let token = lock.token();
        drop(lock);
        // Drop: abort del renew + release del FencingLease.
        assert!(!manager.is_held(&"task-1"), "drop debe liberar el lease");
        assert_eq!(manager.check(&token), Err(LeaseError::NotHeld));
    }

    #[tokio::test]
    async fn lost_when_lease_released_externally() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-2", Duration::from_millis(500)).unwrap();
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(500),
            Duration::from_millis(20),
            Duration::ZERO,
            None,
        );
        let token = lock.token();

        // Release externo vía token (compare-and-delete): el próximo
        // renew encuentra NotHeld → pérdida terminal.
        manager.release_token(&token).unwrap();

        assert!(
            wait_until(|| lock.lost_reason().is_some(), Duration::from_secs(2)).await,
            "la task de renew debe detectar la pérdida"
        );
        assert_eq!(lock.lost_reason(), Some(LeaseError::NotHeld));
        assert!(!lock.is_valid());
        assert!(!lock.is_current());
    }

    #[tokio::test]
    async fn lost_when_lease_stolen_by_other_holder() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-3", Duration::from_millis(120)).unwrap();
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(250), // ttl que usaría el renew
            Duration::from_millis(200), // renew_interval > ttl original
            Duration::ZERO,
            None,
        );

        // El primer renew cae a los ~200ms, cuando el lease original
        // (120ms) ya expiró → Expired → pérdida terminal.
        assert!(
            wait_until(|| lock.lost_reason().is_some(), Duration::from_secs(2)).await,
            "renew tardío debe declarar Expired"
        );
        assert_eq!(lock.lost_reason(), Some(LeaseError::Expired));
        assert!(!lock.is_valid());
    }

    #[tokio::test]
    async fn stolen_lease_reports_stale_token() {
        let manager = LeaseManager::<&'static str>::new();
        // Lease original corto (60ms) pero renew programado tarde (200ms)
        // con ttl de renew largo (250ms > interval).
        let lease = manager.acquire("task-4", Duration::from_millis(60)).unwrap();
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(250), // ttl que usaría el renew
            Duration::from_millis(200), // renew_interval
            Duration::ZERO,
            None,
        );

        // Otro holder roba el recurso después de que el lease original
        // expire (a los ~120ms, antes del primer renew a los ~200ms).
        let thief_manager = manager.clone();
        let thief = tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(120)).await;
            thief_manager.acquire("task-4", Duration::from_millis(500)).unwrap()
        });
        let thief_lease = thief.await.unwrap();
        assert!(thief_lease.epoch() > lock.epoch());

        // El renew tardío encuentra el epoch viejo → StaleFencingToken.
        assert!(
            wait_until(|| lock.lost_reason().is_some(), Duration::from_secs(2)).await,
            "renew sobre lease robado debe declarar StaleFencingToken"
        );
        assert_eq!(lock.lost_reason(), Some(LeaseError::StaleFencingToken));
        assert!(!lock.is_valid());
        // El thief sigue vigente: nuestro lock perdido no lo tumbó.
        assert!(manager.is_current(&thief_lease.token()));
    }

    #[tokio::test]
    async fn on_lost_callback_fires_once() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-5", Duration::from_millis(300)).unwrap();
        let calls = Arc::new(Mutex::new(Vec::new()));
        let calls_cb = Arc::clone(&calls);
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(300),
            Duration::from_millis(20),
            Duration::ZERO,
            Some(Arc::new(move |err| {
                calls_cb.lock().unwrap().push(err);
            })),
        );
        let token = lock.token();
        manager.release_token(&token).unwrap();

        assert!(wait_until(|| !calls.lock().unwrap().is_empty(), Duration::from_secs(2)).await);
        // Esperar un poco más: el callback no debe dispararse dos veces.
        tokio::time::sleep(Duration::from_millis(60)).await;
        let got = calls.lock().unwrap().clone();
        assert_eq!(got, vec![LeaseError::NotHeld]);
        assert!(!lock.is_valid());
    }

    #[tokio::test]
    async fn drop_cancels_renew_task() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-6", Duration::from_millis(500)).unwrap();
        let lock = AutoRenewLock::spawn_with(
            lease,
            manager.clone(),
            Duration::from_millis(500),
            Duration::from_millis(10),
            Duration::ZERO,
            None,
        );
        assert!(manager.is_held(&"task-6"));
        drop(lock);
        // Lease liberado y la task abortada: nadie renueva ni libera de nuevo.
        assert!(!manager.is_held(&"task-6"));
        // Re-adquisición inmediata funciona (epoch nuevo).
        let lease2 = manager.acquire("task-6", Duration::from_millis(100)).unwrap();
        assert!(lease2.epoch() > 0);
        drop(lease2);
        assert!(!manager.is_held(&"task-6"));
    }

    #[tokio::test]
    async fn default_spawn_applies_jitter_and_stays_valid() {
        let manager = LeaseManager::<&'static str>::new();
        let lease = manager.acquire("task-7", Duration::from_millis(400)).unwrap();
        let lock = AutoRenewLock::spawn(
            lease,
            manager.clone(),
            Duration::from_millis(400),
            Duration::from_millis(30),
        );
        tokio::time::sleep(Duration::from_millis(120)).await;
        assert!(lock.is_valid());
        assert!(lock.is_current());
    }
}
