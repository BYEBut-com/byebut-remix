//! FencingToken / LeaseManager — alloy C3.3 + H3.1/H3.3 (cluster 9
//! "posesión en el tiempo" / FASE 2b del master plan).
//!
//! Lease con **fencing token monótono**: cada `acquire` exitoso emite un
//! `FencingToken` con epoch creciente. El holder presenta el token al
//! `renew`/`release`/`check`; si el lease expiró y otro holder lo tomó,
//! el epoch viejo queda invalidado y la operación se rechaza con
//! [`LeaseError::StaleFencingToken`]. Es la respuesta al split-brain del
//! lease TTL-only de `service_guardian_agent.rs`: un holder zombie que
//! despierta tarde NO puede escribir porque su token ya no es el vigente.
//!
//! ## Piezas del diseño minado
//!
//! - **C3.1** `Lease<T>` in-memory con TTL → `LeaseManager::acquire(key, ttl)`.
//! - **C3.3** fencing token monótono → `FencingToken { resource, epoch }`.
//! - **H3.1** lease+fencing → un solo primitivo (versión in-memory; la
//!   distribución cross-process se hace propagando el token por el canal
//!   que ya exista — archivo de lease, response HTTP, etc.).
//! - **H3.3** safe release compare-and-delete → `release` sólo borra el
//!   registro si el token coincide con el epoch vigente.
//!
//! ## Semántica clave
//!
//! - El epoch es un **counter global del manager** (no por recurso): todo
//!   acquire exitoso incrementa, así que dos tokens cualesquiera son
//!   comparables y el más nuevo siempre gana. Monótono ⇒ fencing.
//! - Un `acquire` que FALLA (`AlreadyHeld`) **no** incrementa el epoch:
//!   un intento rechazado nunca invalida al holder legítimo.
//! - `check` exige token vigente **y** lease no expirado: un lease vencido
//!   que nadie robó todavía tampoco habilita writes (el holder debe
//!   `renew` o re-`acquire`). `renew` sobre lease expirado → `Expired`.
//! - `release` es compare-and-delete sobre el epoch: si el lease expiró
//!   pero nadie lo retomó, el release del dueño original SÍ procede
//!   (el registro sigue siendo suyo); si otro ya adquirió, `StaleFencingToken`.
//!
//! ## Concurrencia y reloj
//!
//! Todo el estado vive detrás de un `std::sync::Mutex` (ops cortas, no
//! async): `LeaseManager` es `Send + Sync` si `K: Send + Sync` y se usa
//! compartido vía `Arc`. El tiempo es inyectable vía el trait [`Clock`]
//! (`now() -> Duration`, origen arbitrario monótono): producción usa
//! [`SystemClock`], los tests usan un clock manual — **sin sleeps reales**.
//!
//! `FencingLease` es un guard RAII: su `Drop` intenta `release` y traga
//! errores (si ya está stale, el release es no-op). No es `Clone`: dos
//! handles al mismo lease compartirían identidad de holder; si se
//! necesita, `lease.token()` devuelve el `FencingToken` (Clone) para
//! checks puntuales sin soltar el guard.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Reloj monotónico inyectable. `now()` devuelve una `Duration` desde un
/// origen arbitrario — sólo importa el orden y las diferencias.
pub trait Clock: Send + Sync {
    fn now(&self) -> Duration;
}

/// Clock de producción: `Instant` monotónico del sistema.
#[derive(Debug, Clone)]
pub struct SystemClock {
    start: Instant,
}

impl SystemClock {
    pub fn new() -> Self {
        Self {
            start: Instant::now(),
        }
    }
}

impl Default for SystemClock {
    fn default() -> Self {
        Self::new()
    }
}

impl Clock for SystemClock {
    fn now(&self) -> Duration {
        self.start.elapsed()
    }
}

/// Token de fencing: identifica al holder vigente de un recurso.
/// `epoch` crece monótonamente en cada acquire exitoso del manager.
/// Presentarlo en `check`/`renew`/`release` es lo que distingue al holder
/// actual de un zombie con lease expirado.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct FencingToken<K> {
    resource: K,
    epoch: u64,
}

impl<K> FencingToken<K> {
    pub fn resource(&self) -> &K {
        &self.resource
    }

    pub fn epoch(&self) -> u64 {
        self.epoch
    }
}

/// Error al intentar adquirir un lease.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AcquireError {
    /// Otro holder tiene el lease vigente (no expirado).
    AlreadyHeld,
}

/// Error en operaciones sobre un lease/token.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LeaseError {
    /// No hay ningún lease registrado para el recurso del token.
    NotHeld,
    /// El token no coincide con el epoch vigente: el lease expiró y otro
    /// holder lo tomó (o el token es de otro recurso/release previo).
    StaleFencingToken,
    /// El token sigue siendo el vigente pero el TTL venció: hay que
    /// `renew` o re-`acquire` antes de escribir.
    Expired,
}

struct LeaseRecord {
    /// Epoch del holder vigente (== `FencingToken::epoch` del lease vivo).
    epoch: u64,
    /// Expiración absoluta en el dominio del `Clock` (`now() + ttl`).
    expires_at: Duration,
}

struct LeaseInner<K> {
    clock: Box<dyn Clock>,
    state: Mutex<LeaseState<K>>,
}

struct LeaseState<K> {
    /// Counter global monótono: cada acquire exitoso lo incrementa.
    epoch_counter: u64,
    leases: HashMap<K, LeaseRecord>,
}

/// Gestor de leases con fencing tokens. Ver doc del módulo.
///
/// `Clone` es barato y comparte el MISMO estado (Arc interno): clonar un
/// manager no crea un registry paralelo, es otro handle al mismo conjunto
/// de leases — útil para que una task en background (p.ej. auto-renew)
/// renueve mientras el holder sigue usando su propio handle.
#[derive(Clone)]
pub struct LeaseManager<K> {
    inner: Arc<LeaseInner<K>>,
}

impl<K> LeaseManager<K>
where
    K: Eq + Hash + Clone + Send + Sync + 'static,
{
    /// Manager con [`SystemClock`] (tiempo real monotónico).
    pub fn new() -> Self {
        Self::with_clock(SystemClock::new())
    }

    /// Manager con clock inyectado — tests deterministas sin sleeps.
    pub fn with_clock<C: Clock + 'static>(clock: C) -> Self {
        Self {
            inner: Arc::new(LeaseInner {
                clock: Box::new(clock),
                state: Mutex::new(LeaseState {
                    epoch_counter: 0,
                    leases: HashMap::new(),
                }),
            }),
        }
    }

    /// Adquiere el lease de `resource` por `ttl`.
    ///
    /// - Si hay un lease vigente (no expirado): `Err(AlreadyHeld)` y el
    ///   epoch NO se incrementa (el holder legítimo queda intacto).
    /// - Si no hay lease o expiró: roba el recurso, incrementa el epoch
    ///   global y devuelve un [`FencingLease`] con el token nuevo —
    ///   invalidando automáticamente al holder anterior.
    pub fn acquire(&self, resource: K, ttl: Duration) -> Result<FencingLease<K>, AcquireError> {
        let now = self.inner.clock.now();
        let mut state = self.inner.state.lock().unwrap();

        if let Some(record) = state.leases.get(&resource) {
            if now < record.expires_at {
                return Err(AcquireError::AlreadyHeld);
            }
            // Expirado: se roba. Caída al bloque común de adquisición.
        }

        state.epoch_counter += 1;
        let epoch = state.epoch_counter;
        state.leases.insert(
            resource.clone(),
            LeaseRecord {
                epoch,
                expires_at: now + ttl,
            },
        );
        drop(state);

        Ok(FencingLease {
            token: FencingToken { resource, epoch },
            inner: Arc::clone(&self.inner),
        })
    }

    /// Renueva el lease: sólo si el token es el vigente y no expiró.
    /// Devuelve el nuevo `expires_at` (dominio del clock) en éxito.
    ///
    /// Errores: `NotHeld` (recurso libre), `StaleFencingToken` (otro
    /// holder lo tomó), `Expired` (vigente pero TTL vencido — re-adquirir).
    pub fn renew(
        &self,
        lease: &FencingLease<K>,
        ttl: Duration,
    ) -> Result<Duration, LeaseError> {
        self.renew_token(&lease.token, ttl)
    }

    /// Variante de `renew` que trabaja directo sobre el token (sin
    /// guard). Misma semántica: sólo si el token es el vigente y no
    /// expiró. Permite que una task de auto-renew en background renueve
    /// sin poseer el `FencingLease` del holder.
    pub fn renew_token(
        &self,
        token: &FencingToken<K>,
        ttl: Duration,
    ) -> Result<Duration, LeaseError> {
        let now = self.inner.clock.now();
        let mut state = self.inner.state.lock().unwrap();
        let record = state
            .leases
            .get_mut(&token.resource)
            .ok_or(LeaseError::NotHeld)?;
        if record.epoch != token.epoch {
            return Err(LeaseError::StaleFencingToken);
        }
        if now >= record.expires_at {
            return Err(LeaseError::Expired);
        }
        record.expires_at = now + ttl;
        Ok(record.expires_at)
    }

    /// Libera el lease con semántica H3.3 **compare-and-delete**: sólo
    /// borra el registro si el token coincide con el epoch vigente.
    ///
    /// Un release sobre lease expirado-pero-no-retomado SÍ procede (el
    /// registro sigue siendo del holder original). Si otro ya adquirió,
    /// `StaleFencingToken` y el registro del nuevo holder queda intacto.
    pub fn release(&self, lease: &FencingLease<K>) -> Result<(), LeaseError> {
        self.release_token(&lease.token)
    }

    /// Variante de `release` que trabaja directo sobre el token (sin
    /// guard). Misma semántica compare-and-delete.
    pub fn release_token(&self, token: &FencingToken<K>) -> Result<(), LeaseError> {
        let mut state = self.inner.state.lock().unwrap();
        match state.leases.get(&token.resource) {
            None => Err(LeaseError::NotHeld),
            Some(record) if record.epoch != token.epoch => Err(LeaseError::StaleFencingToken),
            Some(_) => {
                state.leases.remove(&token.resource);
                Ok(())
            }
        }
    }

    /// Verificación de escritura: el token debe ser el vigente Y el lease
    /// no expirado. Es el `is_current()` que cierra el split-brain:
    /// llamar antes de cada write side-effect.
    pub fn check(&self, token: &FencingToken<K>) -> Result<(), LeaseError> {
        let now = self.inner.clock.now();
        let state = self.inner.state.lock().unwrap();
        let record = state
            .leases
            .get(&token.resource)
            .ok_or(LeaseError::NotHeld)?;
        if record.epoch != token.epoch {
            return Err(LeaseError::StaleFencingToken);
        }
        if now >= record.expires_at {
            return Err(LeaseError::Expired);
        }
        Ok(())
    }

    /// `true` si el token es el vigente y el lease no expiró.
    /// Versión booleana de `check` para guards `if`.
    pub fn is_current(&self, token: &FencingToken<K>) -> bool {
        self.check(token).is_ok()
    }

    /// Epoch vigente del recurso, si hay lease registrado (vigente o
    /// expirado-pero-no-reclamado).
    pub fn current_epoch(&self, resource: &K) -> Option<u64> {
        self.inner
            .state
            .lock()
            .unwrap()
            .leases
            .get(resource)
            .map(|r| r.epoch)
    }

    /// `true` si el recurso tiene un lease registrado (no implica vigente:
    /// puede estar expirado esperando reclaim).
    pub fn is_held(&self, resource: &K) -> bool {
        self.inner.state.lock().unwrap().leases.contains_key(resource)
    }

    /// Cantidad de leases registrados (observabilidad/tests).
    pub fn len(&self) -> usize {
        self.inner.state.lock().unwrap().leases.len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

impl<K> Default for LeaseManager<K>
where
    K: Eq + Hash + Clone + Send + Sync + 'static,
{
    fn default() -> Self {
        Self::new()
    }
}

/// Guard RAII del lease: contiene el [`FencingToken`] del holder.
/// `Drop` intenta liberar (no-op si el token ya está stale).
/// NO es `Clone`: usar `token()` para checks sin soltar el guard.
pub struct FencingLease<K>
where
    K: Eq + Hash + Clone + Send + Sync + 'static,
{
    token: FencingToken<K>,
    inner: Arc<LeaseInner<K>>,
}

impl<K> FencingLease<K>
where
    K: Eq + Hash + Clone + Send + Sync + 'static,
{
    /// Token de fencing del holder — se presenta en `check`/`renew`/
    /// `release_token` y se puede clonar para checks puntuales.
    pub fn token(&self) -> FencingToken<K> {
        self.token.clone()
    }

    pub fn epoch(&self) -> u64 {
        self.token.epoch
    }

    pub fn resource(&self) -> &K {
        &self.token.resource
    }
}

impl<K> Drop for FencingLease<K>
where
    K: Eq + Hash + Clone + Send + Sync + 'static,
{
    fn drop(&mut self) {
        // Release best-effort: si el lease ya fue robado o liberado, el
        // epoch no coincide / no hay registro y el release es no-op.
        // Lock envenenado → ignorar (otro panic ya propagó el fallo).
        if let Ok(mut state) = self.inner.state.lock() {
            if let Some(record) = state.leases.get(&self.token.resource) {
                if record.epoch == self.token.epoch {
                    state.leases.remove(&self.token.resource);
                }
            }
        }
    }
}

// Safety: FencingLease es Send+Sync cuando K lo es (Arc<LeaseInner> con
// Mutex interno). Lo garantiza el derivado automático vía los campos.

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex as StdMutex;

    /// Clock manual determinista: `now` arranca en 0 y avanza sólo con
    /// `advance`. Sin sleeps reales. Clonable vía Arc interno porque
    /// `with_clock` consume el clock.
    #[derive(Debug, Clone, Default)]
    struct SharedManualClock {
        now: Arc<StdMutex<Duration>>,
    }

    impl SharedManualClock {
        fn advance(&self, d: Duration) {
            *self.now.lock().unwrap() += d;
        }
    }

    impl Clock for SharedManualClock {
        fn now(&self) -> Duration {
            *self.now.lock().unwrap()
        }
    }

    fn mgr() -> (LeaseManager<&'static str>, SharedManualClock) {
        let clock = SharedManualClock::default();
        let m = LeaseManager::with_clock(clock.clone());
        (m, clock)
    }

    #[test]
    fn acquire_emits_monotonic_epochs() {
        let (m, _clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        m.release(&a).unwrap();
        let b = m.acquire("res", Duration::from_secs(10)).unwrap();
        assert!(b.epoch() > a.epoch(), "epochs deben ser monótonas");
        assert_ne!(a.token(), b.token());
    }

    #[test]
    fn second_acquire_while_held_fails_without_bumping_epoch() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        let epoch_a = a.epoch();
        clock.advance(Duration::from_secs(5));
        // Lease vigente → AlreadyHeld y el epoch NO se incrementa.
        assert!(matches!(
            m.acquire("res", Duration::from_secs(10)),
            Err(AcquireError::AlreadyHeld)
        ));
        assert_eq!(m.current_epoch(&"res"), Some(epoch_a));
        assert!(m.is_current(&a.token()));
    }

    #[test]
    fn expired_lease_can_be_stolen_and_old_token_is_stale() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        let old_token = a.token();

        clock.advance(Duration::from_secs(11)); // expira
        let b = m.acquire("res", Duration::from_secs(10)).unwrap();
        assert!(b.epoch() > old_token.epoch());

        // El holder viejo quedó invalidado en TODAS las operaciones.
        assert_eq!(m.check(&old_token), Err(LeaseError::StaleFencingToken));
        assert!(!m.is_current(&old_token));
        assert_eq!(
            m.renew(&a, Duration::from_secs(10)),
            Err(LeaseError::StaleFencingToken)
        );
        assert_eq!(
            m.release(&a),
            Err(LeaseError::StaleFencingToken),
            "release viejo no debe tumbar el lease del nuevo holder"
        );
        assert!(m.is_current(&b.token()), "el nuevo holder sigue válido");
        assert_eq!(m.current_epoch(&"res"), Some(b.epoch()));
    }

    #[test]
    fn stale_token_rejected_on_write_check_after_expiry_without_steal() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(11)); // expirado, nadie lo robó
        // Ni siquiera "expirado pero no robado" habilita writes.
        assert_eq!(m.check(&a.token()), Err(LeaseError::Expired));
        assert!(!m.is_current(&a.token()));
        // renew sobre expirado también falla → hay que re-adquirir.
        assert_eq!(
            m.renew(&a, Duration::from_secs(10)),
            Err(LeaseError::Expired)
        );
        // Re-acquire del MISMO holder funciona y refresca el epoch.
        let b = m.acquire("res", Duration::from_secs(10)).unwrap();
        assert!(b.epoch() > a.epoch());
        assert!(m.is_current(&b.token()));
    }

    #[test]
    fn renew_extends_ttl() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(8));
        let new_expiry = m.renew(&a, Duration::from_secs(20)).unwrap();
        assert_eq!(new_expiry, Duration::from_secs(28));
        clock.advance(Duration::from_secs(15)); // t=23: pasado el TTL original
        assert!(m.is_current(&a.token()), "renew debe extender la vigencia");
        clock.advance(Duration::from_secs(6)); // t=29 > 28
        assert_eq!(m.check(&a.token()), Err(LeaseError::Expired));
    }

    #[test]
    fn release_is_compare_and_delete() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(11)); // expira
        let b = m.acquire("res", Duration::from_secs(10)).unwrap();

        // Token viejo no borra el registro del nuevo holder.
        assert_eq!(m.release(&a), Err(LeaseError::StaleFencingToken));
        assert!(m.is_held(&"res"));
        assert!(m.is_current(&b.token()));

        // Token correcto libera; segundo release → NotHeld.
        assert!(m.release(&b).is_ok());
        assert!(!m.is_held(&"res"));
        assert_eq!(m.release(&b), Err(LeaseError::NotHeld));
    }

    #[test]
    fn release_of_expired_but_not_stolen_succeeds() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(11));
        // Expirado pero nadie lo retomó: el registro sigue siendo suyo.
        assert!(m.release(&a).is_ok());
        assert!(!m.is_held(&"res"));
    }

    #[test]
    fn sequential_race_simulation_two_holders() {
        // Simula la carrera real de dos workers sobre el mismo recurso:
        // A adquiere, su lease expira (se durmió), B adquiere, A intenta
        // escribir → rechazado. Sólo B puede commitear.
        let (m, clock) = mgr();
        let a = m.acquire("db-row-7", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(10)); // A se cuelga
        let b = m.acquire("db-row-7", Duration::from_secs(10)).unwrap();

        // A despierta tarde y quiere escribir con su token viejo.
        assert_eq!(m.check(&a.token()), Err(LeaseError::StaleFencingToken));
        // B escribe OK.
        assert!(m.check(&b.token()).is_ok());
        // A intenta liberar "por las dudas" → no tumba a B.
        assert!(m.release(&a).is_err());
        assert!(m.is_current(&b.token()));
    }

    #[test]
    fn guard_drop_releases_lease() {
        let (m, _clock) = mgr();
        {
            let _a = m.acquire("res", Duration::from_secs(10)).unwrap();
            assert!(m.is_held(&"res"));
        } // drop → release implícito
        assert!(!m.is_held(&"res"));
        // Y se puede re-adquirir inmediatamente.
        assert!(m.acquire("res", Duration::from_secs(10)).is_ok());
    }

    #[test]
    fn drop_of_stale_guard_does_not_release_new_holder() {
        let (m, clock) = mgr();
        let a = m.acquire("res", Duration::from_secs(10)).unwrap();
        clock.advance(Duration::from_secs(11));
        let b = m.acquire("res", Duration::from_secs(10)).unwrap();
        drop(a); // guard zombie: su Drop NO debe liberar el lease de B
        assert!(m.is_current(&b.token()));
    }

    #[test]
    fn independent_resources_have_independent_leases() {
        let (m, _clock) = mgr();
        let a = m.acquire("r1", Duration::from_secs(10)).unwrap();
        let b = m.acquire("r2", Duration::from_secs(10)).unwrap();
        assert!(m.is_current(&a.token()));
        assert!(m.is_current(&b.token()));
        assert_eq!(m.len(), 2);
        m.release(&a).unwrap();
        assert!(m.is_held(&"r2"));
        assert!(!m.is_held(&"r1"));
    }

    #[test]
    fn manager_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>(_: &T) {}
        let (m, _clock) = mgr();
        assert_send_sync(&m);
    }
}
