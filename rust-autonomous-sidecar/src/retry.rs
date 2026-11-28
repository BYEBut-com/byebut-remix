//! Retry primitives — alloys D4.1/D4.2/D4.3 del mining.
//!
//! - `full_jitter`: delay ~ Uniform(0, base * 2^attempt) capeado — evita
//!   thundering herd en reintentos (estilo AWS architecture blog).
//! - `RetryBudget`: ventana deslizante que bloquea retries si la ratio
//!   retries/requests supera el máximo — evita tormentas de retry contra
//!   un upstream ya degradado.
//! - `RetryPolicy`: corte doble por max_attempts y max_elapsed.
//!
//! Todo con tiempo lógico (`Duration`) inyectado → tests deterministas.

use std::collections::VecDeque;
use std::time::Duration;

/// LCG mínimo determinista (Numerical Recipes) — misma familia que
/// `jitter.rs`; seed por caller para secuencias reproducibles.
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

/// Full jitter (AWS style): delay aleatorio en [0, min(base*2^attempt, cap)).
/// El intento 0 parte de `base`; cada reintento puede esperar hasta el doble.
pub fn full_jitter(attempt: u32, base: Duration, cap: Duration, rng: &mut Lcg) -> Duration {
    let exp = base
        .as_nanos()
        .saturating_mul(1u128 << attempt.min(20));
    let bound = exp.min(cap.as_nanos());
    Duration::from_nanos(rng.below(bound) as u64)
}

/// Presupuesto de retries sobre ventana deslizante.
///
/// `allow()` devuelve false si en la ventana actual hay ≥ `min_retries`
/// retries Y la ratio retries/requests ≥ `max_ratio` — el sistema prefiere
/// fallar rápido que amplificar una degradación upstream.
pub struct RetryBudget {
    window: Duration,
    requests: VecDeque<Duration>,
    retries: VecDeque<Duration>,
    min_retries: u64,
    max_ratio: f64,
}

impl RetryBudget {
    pub fn new(window: Duration, min_retries: u64, max_ratio: f64) -> Self {
        Self { window, requests: VecDeque::new(), retries: VecDeque::new(), min_retries, max_ratio }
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

    pub fn record_request(&mut self, now: Duration) {
        self.requests.push_back(now);
        Self::evict(&mut self.requests, now, self.window);
    }

    pub fn record_retry(&mut self, now: Duration) {
        self.retries.push_back(now);
        Self::evict(&mut self.retries, now, self.window);
    }

    /// `now` = tiempo lógico actual; evicta entradas fuera de ventana
    /// antes de evaluar (sin esto la ventana nunca expira del lado retries).
    pub fn allow(&mut self, now: Duration) -> bool {
        Self::evict(&mut self.requests, now, self.window);
        Self::evict(&mut self.retries, now, self.window);
        if (self.retries.len() as u64) < self.min_retries {
            return true;
        }
        let ratio = self.retries.len() as f64 / self.requests.len().max(1) as f64;
        ratio < self.max_ratio
    }

    pub fn retry_count(&self) -> usize {
        self.retries.len()
    }
}

/// Política de retry con doble corte: attempts máximos y tiempo total.
#[derive(Clone, Copy, Debug)]
pub struct RetryPolicy {
    pub max_attempts: u32,
    pub max_elapsed: Duration,
}

impl RetryPolicy {
    pub fn new(max_attempts: u32, max_elapsed: Duration) -> Self {
        assert!(max_attempts > 0);
        Self { max_attempts, max_elapsed }
    }

    /// `attempts` = intentos ya realizados (1 = primero); `elapsed` = total.
    pub fn should_retry(&self, attempts: u32, elapsed: Duration) -> bool {
        attempts < self.max_attempts && elapsed < self.max_elapsed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_jitter_bounded_and_deterministic() {
        let mut a = Lcg::new(42);
        let mut b = Lcg::new(42);
        for attempt in 0..8u32 {
            let d1 = full_jitter(attempt, Duration::from_millis(100), Duration::from_millis(800), &mut a);
            let d2 = full_jitter(attempt, Duration::from_millis(100), Duration::from_millis(800), &mut b);
            assert_eq!(d1, d2);
            assert!(d1 < Duration::from_millis(800));
        }
    }

    #[test]
    fn full_jitter_respects_cap() {
        let mut r = Lcg::new(7);
        for _ in 0..200 {
            let d = full_jitter(20, Duration::from_secs(60), Duration::from_millis(500), &mut r);
            assert!(d < Duration::from_millis(500));
        }
    }

    #[test]
    fn retry_budget_blocks_over_ratio() {
        let mut b = RetryBudget::new(Duration::from_secs(60), 2, 0.1);
        b.record_request(Duration::ZERO);
        b.record_request(Duration::ZERO);
        b.record_retry(Duration::ZERO);
        b.record_retry(Duration::ZERO);
        b.record_retry(Duration::ZERO);
        assert!(!b.allow(Duration::ZERO)); // 3 retries / 2 requests = 1.5 ≥ 0.1
    }

    #[test]
    fn retry_budget_allows_below_min() {
        let mut b = RetryBudget::new(Duration::from_secs(60), 3, 0.01);
        b.record_request(Duration::ZERO);
        for _ in 0..2 {
            b.record_retry(Duration::ZERO);
            assert!(b.allow(Duration::ZERO));
        }
    }

    #[test]
    fn retry_budget_window_expires() {
        let mut b = RetryBudget::new(Duration::from_secs(10), 1, 0.1);
        b.record_request(Duration::ZERO);
        b.record_retry(Duration::ZERO);
        assert!(!b.allow(Duration::ZERO));
        // pasados 10s la ventana se vacía → permite de nuevo
        assert!(b.allow(Duration::from_secs(11)));
    }

    #[test]
    fn retry_policy_double_cut() {
        let p = RetryPolicy::new(3, Duration::from_secs(1));
        assert!(p.should_retry(1, Duration::ZERO));
        assert!(p.should_retry(2, Duration::from_millis(500)));
        assert!(!p.should_retry(3, Duration::ZERO)); // attempts
        assert!(!p.should_retry(1, Duration::from_millis(1500))); // elapsed
    }
}
