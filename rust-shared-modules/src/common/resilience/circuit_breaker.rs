//! CircuitBreaker genérico por recurso/clave — alloys B5.1 (patrón
//! existente en `rust-sidecar::swarm::circuit_breaker`, acá versión
//! composable para el middleware de agentes) + D4.4 (retry/llamadas
//! no deben cruzar un CB abierto), FASE 3c.
//!
//! Estados:
//!
//! ```text
//! Closed ──(failure_threshold fallos consecutivos)──▶ Open
//! Open   ──(cooldown vencido, al próximo allow)─────▶ HalfOpen
//! HalfOpen ──(success_threshold éxitos)─────────────▶ Closed
//! HalfOpen ──(1 fallo)──────────────────────────────▶ Open (cooldown de nuevo)
//! ```
//!
//! - `allow(now)` es el gate: Closed siempre admite; Open deniega y
//!   cuenta `short_circuits` hasta que vence `cooldown`, momento en el
//!   que transiciona a HalfOpen y admite hasta `half_open_max_probes`
//!   probes concurrentes.
//! - `record_success`/`record_failure` cierran el loop. En HalfOpen un
//!   solo fallo re-abre (no espera al threshold — el recurso ya demostró
//!   estar roto).
//! - Fallos consecutivos en Closed: cualquier éxito resetea la racha.
//!
//! Métricas: `total_calls`, `total_failures`, `total_short_circuits`,
//! `transitions` — para observabilidad sin instrumentación extra.
//!
//! `now` es `Duration` lógico inyectado (misma convención que
//! `restart_budget`/`retry`) — tests deterministas. El caller real
//! convierte `SystemTime`/`Instant` en el borde.
//!
//! Thread-safety: el struct NO es Sync por diseño — el caller lo
//! envuelve en `Mutex`/`RwLock` (secciones críticas cortas, nunca a
//! través de `.await`).

use std::time::Duration;

/// Configuración del breaker.
#[derive(Clone, Copy, Debug)]
pub struct BreakerConfig {
    /// Fallos consecutivos en Closed que abren el circuito.
    pub failure_threshold: u32,
    /// Tiempo que Open deniega todo antes de permitir probes (HalfOpen).
    pub cooldown: Duration,
    /// Probes concurrentes máximos en HalfOpen.
    pub half_open_max_probes: u32,
    /// Éxitos consecutivos en HalfOpen que cierran el circuito.
    pub success_threshold: u32,
}

impl BreakerConfig {
    pub fn new(
        failure_threshold: u32,
        cooldown: Duration,
        half_open_max_probes: u32,
        success_threshold: u32,
    ) -> Self {
        assert!(failure_threshold >= 1);
        assert!(half_open_max_probes >= 1);
        assert!(success_threshold >= 1);
        Self { failure_threshold, cooldown, half_open_max_probes, success_threshold }
    }
}

/// Estado observable del circuito.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CircuitState {
    Closed,
    Open,
    HalfOpen,
}

pub struct CircuitBreaker {
    cfg: BreakerConfig,
    state: CircuitState,
    /// Racha de fallos consecutivos en Closed.
    consecutive_failures: u32,
    /// Probes HalfOpen actualmente en vuelo (sin resolver).
    half_open_active: u32,
    /// Éxitos consecutivos en HalfOpen.
    half_open_successes: u32,
    /// `now` en que se abrió (para cooldown).
    opened_at: Option<Duration>,
    // ── métricas ──
    pub total_calls: u64,
    pub total_failures: u64,
    pub total_short_circuits: u64,
    /// Transiciones de estado (para alertas: un CB que oscila es señal).
    pub transitions: u64,
}

impl CircuitBreaker {
    pub fn new(cfg: BreakerConfig) -> Self {
        Self {
            cfg,
            state: CircuitState::Closed,
            consecutive_failures: 0,
            half_open_active: 0,
            half_open_successes: 0,
            opened_at: None,
            total_calls: 0,
            total_failures: 0,
            total_short_circuits: 0,
            transitions: 0,
        }
    }

    pub fn state(&self) -> CircuitState {
        self.state
    }

    pub fn config(&self) -> BreakerConfig {
        self.cfg
    }

    /// ¿Cuánto falta para que Open pueda transicionar a HalfOpen?
    /// `None` si no está Open o el cooldown ya venció.
    pub fn retry_after(&self, now: Duration) -> Option<Duration> {
        if self.state != CircuitState::Open {
            return None;
        }
        let opened = self.opened_at?;
        let elapsed = now.saturating_sub(opened);
        (elapsed < self.cfg.cooldown).then(|| self.cfg.cooldown - elapsed)
    }

    /// Gate de admisión. Devuelve `true` si la llamada puede proceder.
    ///
    /// - Closed → admite siempre.
    /// - Open → deniega (`short_circuits += 1`); si `cooldown` venció,
    ///   transiciona a HalfOpen y evalúa como HalfOpen en la misma llamada.
    /// - HalfOpen → admite mientras `half_open_active < max_probes`.
    pub fn allow(&mut self, now: Duration) -> bool {
        match self.state {
            CircuitState::Closed => {
                self.total_calls += 1;
                true
            }
            CircuitState::Open => {
                if self.retry_after(now).is_some() {
                    self.total_short_circuits += 1;
                    return false;
                }
                // Cooldown vencido → HalfOpen y admitir como probe.
                self.transition_to(CircuitState::HalfOpen);
                self.admit_half_open()
            }
            CircuitState::HalfOpen => self.admit_half_open(),
        }
    }

    fn admit_half_open(&mut self) -> bool {
        if self.half_open_active >= self.cfg.half_open_max_probes {
            self.total_short_circuits += 1;
            return false;
        }
        self.half_open_active += 1;
        self.total_calls += 1;
        true
    }

    /// La llamada admitida terminó OK.
    pub fn record_success(&mut self, _now: Duration) {
        match self.state {
            CircuitState::Closed => {
                self.consecutive_failures = 0;
            }
            CircuitState::HalfOpen => {
                self.half_open_active = self.half_open_active.saturating_sub(1);
                self.half_open_successes += 1;
                if self.half_open_successes >= self.cfg.success_threshold {
                    self.transition_to(CircuitState::Closed);
                    self.consecutive_failures = 0;
                }
            }
            // Un éxito tardío con el circuito Open no lo cura: el
            // cooldown y los probes HalfOpen son la única vía de salida.
            CircuitState::Open => {}
        }
    }

    /// La llamada admitida falló.
    pub fn record_failure(&mut self, now: Duration) {
        self.total_failures += 1;
        match self.state {
            CircuitState::Closed => {
                self.consecutive_failures += 1;
                if self.consecutive_failures >= self.cfg.failure_threshold {
                    self.transition_to(CircuitState::Open);
                    self.opened_at = Some(now);
                }
            }
            CircuitState::HalfOpen => {
                // Un fallo en probe re-abre inmediato — el recurso ya
                // demostró no estar sano; no se espera al threshold.
                self.half_open_active = self.half_open_active.saturating_sub(1);
                self.transition_to(CircuitState::Open);
                self.opened_at = Some(now);
            }
            CircuitState::Open => {}
        }
    }

    fn transition_to(&mut self, next: CircuitState) {
        if self.state != next {
            self.state = next;
            self.transitions += 1;
        }
        // Reset de contadores half-open al entrar/salir de HalfOpen.
        match next {
            CircuitState::HalfOpen => {
                self.half_open_active = 0;
                self.half_open_successes = 0;
            }
            CircuitState::Open | CircuitState::Closed => {
                self.half_open_active = 0;
                self.half_open_successes = 0;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg() -> BreakerConfig {
        BreakerConfig::new(3, Duration::from_secs(60), 2, 2)
    }

    #[test]
    fn closed_admits_and_success_resets_streak() {
        let mut cb = CircuitBreaker::new(cfg());
        assert!(cb.allow(Duration::ZERO));
        cb.record_failure(Duration::ZERO);
        cb.record_failure(Duration::ZERO);
        cb.record_success(Duration::ZERO); // resetea racha
        cb.record_failure(Duration::ZERO);
        cb.record_failure(Duration::ZERO);
        assert_eq!(cb.state(), CircuitState::Closed); // solo 2 seguidos
    }

    #[test]
    fn opens_after_threshold_and_short_circuits() {
        let mut cb = CircuitBreaker::new(cfg());
        for _ in 0..3 {
            assert!(cb.allow(Duration::ZERO));
            cb.record_failure(Duration::ZERO);
        }
        assert_eq!(cb.state(), CircuitState::Open);
        // Cooldown 60s: a los 30s sigue denegando sin llamar al recurso.
        assert!(!cb.allow(Duration::from_secs(30)));
        assert_eq!(cb.total_short_circuits, 1);
    }

    #[test]
    fn half_open_probe_success_closes() {
        let mut cb = CircuitBreaker::new(cfg());
        for _ in 0..3 {
            cb.allow(Duration::ZERO);
            cb.record_failure(Duration::ZERO);
        }
        // Cooldown vencido → HalfOpen; success_threshold=2 → 2 éxitos cierran.
        assert!(cb.allow(Duration::from_secs(61)));
        assert_eq!(cb.state(), CircuitState::HalfOpen);
        cb.record_success(Duration::from_secs(61));
        assert_eq!(cb.state(), CircuitState::HalfOpen); // falta 1
        assert!(cb.allow(Duration::from_secs(62)));
        cb.record_success(Duration::from_secs(62));
        assert_eq!(cb.state(), CircuitState::Closed);
        assert!(cb.allow(Duration::from_secs(63)));
    }

    #[test]
    fn half_open_failure_reopens() {
        let mut cb = CircuitBreaker::new(cfg());
        for _ in 0..3 {
            cb.allow(Duration::ZERO);
            cb.record_failure(Duration::ZERO);
        }
        assert!(cb.allow(Duration::from_secs(61)));
        cb.record_failure(Duration::from_secs(61));
        assert_eq!(cb.state(), CircuitState::Open);
        // Re-abierto: nuevo cooldown desde t=61.
        assert!(!cb.allow(Duration::from_secs(90)));
        assert!(cb.allow(Duration::from_secs(122))); // 61+60=121 < 122
    }

    #[test]
    fn half_open_probe_limit() {
        let mut cb = CircuitBreaker::new(cfg()); // max_probes=2
        for _ in 0..3 {
            cb.allow(Duration::ZERO);
            cb.record_failure(Duration::ZERO);
        }
        assert!(cb.allow(Duration::from_secs(61))); // probe 1
        assert!(cb.allow(Duration::from_secs(61))); // probe 2
        assert!(!cb.allow(Duration::from_secs(61))); // probe 3 → short-circuit
        cb.record_success(Duration::from_secs(61));
        cb.record_success(Duration::from_secs(61));
        assert_eq!(cb.state(), CircuitState::Closed);
    }

    #[test]
    fn retry_after_reports_remaining_cooldown() {
        let mut cb = CircuitBreaker::new(cfg());
        for _ in 0..3 {
            cb.allow(Duration::ZERO);
            cb.record_failure(Duration::ZERO);
        }
        assert_eq!(cb.retry_after(Duration::from_secs(10)), Some(Duration::from_secs(50)));
        assert_eq!(cb.retry_after(Duration::from_secs(70)), None);
    }

    #[test]
    fn metrics_count_calls_failures_short_circuits() {
        let mut cb = CircuitBreaker::new(cfg());
        // 3 fallos consecutivos → abre en el 3ro (threshold=3).
        for _ in 0..3 {
            cb.allow(Duration::ZERO);
            cb.record_failure(Duration::ZERO);
        }
        // Cooldown vigente → 2 short-circuits (no cuentan como calls).
        cb.allow(Duration::from_secs(10));
        cb.allow(Duration::from_secs(20));
        assert_eq!(cb.total_calls, 3); // solo las admitidas en Closed
        assert_eq!(cb.total_failures, 3);
        assert_eq!(cb.total_short_circuits, 2);
        assert_eq!(cb.transitions, 1); // Closed→Open
    }
}
