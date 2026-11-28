//! Restart budget & backoff primitives — alloys F3.2 + A2.3 (minería alloy,
//! FASE 3a del ALLOY_MASTER_PLAN).
//!
//! Complementa (no duplica) a `rust-autonomous-sidecar::retry`
//! (`RetryBudget`/`RetryPolicy`/`full_jitter`): allá el recurso limitado
//! es el *retry de una request*; acá es el *restart de una unidad
//! supervisada* (servicio, agente, task) — la pieza que faltaba del
//! cluster de supervisión (A2.3 supervision tree + F3.2 restart budget).
//!
//! - `RestartBudget`: ventana deslizante por clave — máx N restarts por
//!   ventana; `allow()` antes de mutar, `record()` al confirmar el intento.
//! - `RestartPolicy`: backoff exponencial `base * 2^idx` capeado, en
//!   variante determinista (`delay`) o full jitter (`delay_jittered`).
//!
//! Convención de tiempo: `now` es `Duration` lógico (tiempo desde un
//! epoch arbitrario) inyectado por el caller — misma convención que
//! `retry.rs`, tests deterministas sin sleeps. Quien supervisa con
//! `Instant`/`SystemTime`/`chrono` convierte a `Duration` en el borde.
//!
//! Por qué vive en shared-modules y no en autonomous-sidecar: es una
//! primitiva genérica del programa (otros sidecars supervisan procesos
//! también — ServiceGuardian, future task supervisors) y shared-modules
//! NO puede depender del crate del sidecar. `retry.rs` queda donde está
//! (semántica distinta: ratio retries/requests, no conteo de restarts).

use std::collections::{HashMap, VecDeque};
use std::time::Duration;

/// LCG mínimo determinista (Numerical Recipes) — misma familia que
/// `retry.rs::Lcg` y `jitter.rs`; seed por caller para secuencias
/// reproducibles en tests.
pub struct Lcg(u64);

impl Lcg {
    pub fn new(seed: u64) -> Self {
        Self(seed | 1)
    }
    pub fn next_u64(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0
    }
    /// Uniform en [0, bound_nanos)
    fn below(&mut self, bound_nanos: u128) -> u128 {
        if bound_nanos == 0 {
            return 0;
        }
        (self.next_u64() as u128) % bound_nanos
    }
}

/// Política de backoff entre restarts de una misma unidad supervisada.
///
/// `delay(attempt_index)` es determinista: `base * 2^attempt_index`
/// capeado en `cap` (attempt_index 0-based — el primer retry espera
/// ~`base`, el segundo ~`2*base`, etc.). `delay_jittered` devuelve un
/// full jitter `Uniform(0, delay)` para evitar que N unidades
/// supervisadas reinicien en sincronía (thundering herd).
#[derive(Clone, Copy, Debug)]
pub struct RestartPolicy {
    pub base: Duration,
    pub cap: Duration,
}

impl RestartPolicy {
    pub const fn new(base: Duration, cap: Duration) -> Self {
        Self { base, cap }
    }

    /// Delay exponencial determinista para el intento `attempt_index`
    /// (0-based). `attempt_index` se capa en 20 shifts para evitar
    /// overflow del `u128` intermedio.
    pub fn delay(&self, attempt_index: u32) -> Duration {
        let exp = self
            .base
            .as_nanos()
            .saturating_mul(1u128 << attempt_index.min(20));
        let bound = exp.min(self.cap.as_nanos());
        Duration::from_nanos(bound as u64)
    }

    /// Full jitter (AWS style): delay aleatorio en `[0, delay(idx))`.
    /// Usar solo cuando la aleatoriedad es segura (estado en proceso);
    /// para estado persistido cross-proceso preferir `delay()` — dos
    /// instancias deben reportar el mismo `retry_after`.
    pub fn delay_jittered(&self, attempt_index: u32, rng: &mut Lcg) -> Duration {
        let bound = self.delay(attempt_index).as_nanos();
        Duration::from_nanos(rng.below(bound) as u64)
    }

    /// Gap mínimo requerido desde el último restart, dado
    /// `prior_restarts` ya registrados en la ventana. Equivale a
    /// `delay(prior_restarts - 1)`: tras el primer intento el gap es
    /// `base`, tras el segundo `2*base`, etc. Con `prior_restarts == 0`
    /// no hay último restart — el caller no debería consultar el gap.
    pub fn required_gap(&self, prior_restarts: u32) -> Duration {
        self.delay(prior_restarts.saturating_sub(1))
    }
}

/// Presupuesto de restarts sobre ventana deslizante, por clave.
///
/// A diferencia de `RetryBudget` (ratio retries/requests — protege un
/// upstream), acá el límite es un conteo plano: una unidad supervisada
/// no puede reiniciarse más de `max_restarts` veces dentro de `window`,
/// sin importar cuántas requests haya. `record()` debe llamarse por
/// CADA intento (exitoso o fallido) — si solo se registran los que
/// salen bien, una unidad rota en loop nunca agota el presupuesto.
pub struct RestartBudget {
    window: Duration,
    max_restarts: u32,
    events: HashMap<String, VecDeque<Duration>>,
}

impl RestartBudget {
    pub fn new(window: Duration, max_restarts: u32) -> Self {
        Self {
            window,
            max_restarts,
            events: HashMap::new(),
        }
    }

    fn evict(q: &mut VecDeque<Duration>, now: Duration, window: Duration) {
        while let Some(&t) = q.front() {
            if now.saturating_sub(t) >= window {
                q.pop_front();
            } else {
                break;
            }
        }
    }

    /// ¿Se permite un restart más de `key` en `now`? Evicta entradas
    /// vencidas antes de evaluar (sin esto la ventana nunca expira).
    pub fn allow(&mut self, key: &str, now: Duration) -> bool {
        let q = self.events.entry(key.to_string()).or_default();
        Self::evict(q, now, self.window);
        (q.len() as u32) < self.max_restarts
    }

    /// Registra un intento de restart (éxito o falla — el presupuesto
    /// cubre el acto de reiniciar, no su resultado).
    pub fn record(&mut self, key: &str, now: Duration) {
        let q = self.events.entry(key.to_string()).or_default();
        q.push_back(now);
        Self::evict(q, now, self.window);
    }

    /// Restarts de `key` dentro de la ventana en `now` (no muta).
    pub fn count(&self, key: &str, now: Duration) -> usize {
        self.events
            .get(key)
            .map(|q| {
                q.iter()
                    .filter(|&&t| now.saturating_sub(t) < self.window)
                    .count()
            })
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn policy_delay_exponential_and_capped() {
        let p = RestartPolicy::new(Duration::from_secs(60), Duration::from_secs(300));
        assert_eq!(p.delay(0), Duration::from_secs(60));
        assert_eq!(p.delay(1), Duration::from_secs(120));
        assert_eq!(p.delay(2), Duration::from_secs(240));
        assert_eq!(p.delay(3), Duration::from_secs(300)); // cap
        assert_eq!(p.delay(40), Duration::from_secs(300)); // sin overflow
    }

    #[test]
    fn policy_delay_jittered_bounded_and_deterministic() {
        let p = RestartPolicy::new(Duration::from_millis(100), Duration::from_millis(800));
        let mut a = Lcg::new(42);
        let mut b = Lcg::new(42);
        for idx in 0..6u32 {
            let d1 = p.delay_jittered(idx, &mut a);
            let d2 = p.delay_jittered(idx, &mut b);
            assert_eq!(d1, d2);
            assert!(d1 < p.delay(idx));
        }
    }

    #[test]
    fn policy_required_gap_grows_with_prior_restarts() {
        let p = RestartPolicy::new(Duration::from_secs(60), Duration::from_secs(600));
        assert_eq!(p.required_gap(1), Duration::from_secs(60));
        assert_eq!(p.required_gap(2), Duration::from_secs(120));
        assert_eq!(p.required_gap(3), Duration::from_secs(240));
        assert_eq!(p.required_gap(0), Duration::from_secs(60)); // delay(0) — caller no consulta con 0
    }

    #[test]
    fn budget_allows_up_to_max_then_blocks() {
        let mut b = RestartBudget::new(Duration::from_secs(60), 2);
        let now = Duration::ZERO;
        assert!(b.allow("svc", now));
        b.record("svc", now);
        assert!(b.allow("svc", now));
        b.record("svc", now);
        assert!(!b.allow("svc", now)); // 2 restarts en ventana = máximo
        assert_eq!(b.count("svc", now), 2);
    }

    #[test]
    fn budget_is_per_key() {
        let mut b = RestartBudget::new(Duration::from_secs(60), 1);
        let now = Duration::ZERO;
        b.record("a", now);
        assert!(!b.allow("a", now));
        assert!(b.allow("b", now)); // otra unidad tiene su propio presupuesto
    }

    #[test]
    fn budget_window_expires() {
        let mut b = RestartBudget::new(Duration::from_secs(10), 1);
        b.record("svc", Duration::ZERO);
        assert!(!b.allow("svc", Duration::from_secs(5)));
        assert!(b.allow("svc", Duration::from_secs(11))); // ventana vencida
        assert_eq!(b.count("svc", Duration::from_secs(11)), 0);
    }

    #[test]
    fn budget_count_respects_window_without_mutating() {
        let mut b = RestartBudget::new(Duration::from_secs(10), 5);
        b.record("svc", Duration::ZERO);
        b.record("svc", Duration::from_secs(8));
        assert_eq!(b.count("svc", Duration::from_secs(9)), 2);
        assert_eq!(b.count("svc", Duration::from_secs(17)), 1); // la de t=0 venció
        assert_eq!(b.count("svc", Duration::from_secs(19)), 0); // ambas vencieron
    }
}
