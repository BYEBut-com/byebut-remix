//! JitteredInterval — alloys D1.1 + D1.4 del mining.
//!
//! Intervalo periódico con jitter determinista (LCG sembrado por nombre)
//! y políticas de misfire: qué pasa si el proceso estuvo suspendido y al
//! despertar hay ticks atrasados.
//!
//! - Anti thundering herd: pm2 resurrect levanta los 9 sidecars juntos y
//!   todos dispararían sus ticks en el mismo instante.
//! - Misfire: con scheduling absoluto (`next_fire`), una suspensión larga
//!   acumula períodos perdidos; la política decide si se disparan todos
//!   (CatchUp), se descartan (Skip) o se capan (Burst).
//!
//! `tick()` devuelve cuántas veces correr el cuerpo (normalmente 1).

use std::time::Duration;
use tokio::time::Instant;

/// Qué hacer con ticks perdidos por suspensión/retraso del proceso.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MisfirePolicy {
    /// Dispara una sola vez y salta los períodos atrasados (default).
    Skip,
    /// Dispara por cada período perdido (catch-up completo).
    CatchUp,
    /// Dispara como máximo `n` veces aunque haya más períodos perdidos.
    Burst(u32),
}

/// Intervalo periódico con delay `period ± jitter` y misfire policy.
///
/// La secuencia de jitter es determinista para una misma seed
/// (auditable, testeable sin sleeps).
pub struct JitteredInterval {
    period: Duration,
    jitter: Duration,
    rng: u64,
    policy: MisfirePolicy,
    next_fire: Option<Instant>,
    pending_first: bool,
}

impl JitteredInterval {
    /// Primer `tick()` duerme `period ± jitter` — desincroniza el boot.
    /// Misfire policy default: `Skip`.
    pub fn new(period: Duration, jitter: Duration, seed: u64) -> Self {
        Self { period, jitter, rng: seed, policy: MisfirePolicy::Skip, next_fire: None, pending_first: false }
    }

    /// Primer `tick()` retorna inmediato (preserva semántica de
    /// `tokio::time::interval` para schedulers que esperan baseline al boot).
    pub fn immediate_first(period: Duration, jitter: Duration, seed: u64) -> Self {
        Self { period, jitter, rng: seed, policy: MisfirePolicy::Skip, next_fire: None, pending_first: true }
    }

    /// Setea la política de misfire (builder).
    pub fn with_policy(mut self, policy: MisfirePolicy) -> Self {
        self.policy = policy;
        self
    }

    /// Duérmete hasta el próximo fire y devolvé cuántas veces correr el
    /// cuerpo según la misfire policy (normalmente 1).
    pub async fn tick(&mut self) -> u32 {
        if self.pending_first {
            self.pending_first = false;
            self.next_fire = Some(Instant::now() + self.next_delay());
            return 1;
        }
        let delay = self.next_delay();
        let fire_at = *self.next_fire.get_or_insert_with(|| Instant::now() + delay);
        tokio::time::sleep_until(fire_at).await;
        let late = Instant::now().saturating_duration_since(fire_at);
        let due = 1 + (late.as_nanos() / self.period.as_nanos().max(1)) as u32;
        let fires = self.fires_for(due);
        // Avanza la agenda `due` pasos con jitter; cap evita overflow en
        // suspensiones muy largas (due puede ser enorme).
        let step = self.next_delay();
        let advance = due.min(4096);
        self.next_fire = Some(fire_at + step * advance);
        fires
    }

    /// Cuántas veces disparar dado `due` períodos vencidos — lógica pura.
    fn fires_for(&self, due: u32) -> u32 {
        match self.policy {
            MisfirePolicy::Skip => 1,
            MisfirePolicy::CatchUp => due,
            MisfirePolicy::Burst(max) => due.min(max),
        }
    }

    /// Delay de cada paso: `period ± jitter` vía LCG (Numerical Recipes).
    /// Expuesto para tests deterministas.
    pub fn next_delay(&mut self) -> Duration {
        if self.jitter.is_zero() {
            return self.period;
        }
        self.rng = self
            .rng
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        let span = self.jitter.as_nanos() as i128;
        let unit = ((self.rng >> 11) as f64) / ((1u64 << 53) as f64); // [0,1)
        let offset = ((unit * 2.0) - 1.0) * span as f64;
        let nanos = (self.period.as_nanos() as f64 + offset).max(0.0);
        Duration::from_nanos(nanos as u64)
    }

    /// Seed determinista derivada del nombre del scheduler (FNV-1a).
    /// Dos schedulers con nombres distintos producen secuencias distintas.
    pub fn seed_for(name: &str) -> u64 {
        let mut h: u64 = 0xcbf29ce484222325;
        for &b in name.as_bytes() {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        h | 1 // LCG con seed impar evita ciclos cortos
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const P: Duration = Duration::from_secs(100);
    const J: Duration = Duration::from_secs(10);

    #[test]
    fn deterministic_with_same_seed() {
        let mut a = JitteredInterval::new(P, J, 42);
        let mut b = JitteredInterval::new(P, J, 42);
        for _ in 0..20 {
            assert_eq!(a.next_delay(), b.next_delay());
        }
    }

    #[test]
    fn different_seeds_diverge() {
        let mut a = JitteredInterval::new(P, J, JitteredInterval::seed_for("smoke"));
        let mut b = JitteredInterval::new(P, J, JitteredInterval::seed_for("rag_eval"));
        let mut differ = false;
        for _ in 0..50 {
            if a.next_delay() != b.next_delay() {
                differ = true;
                break;
            }
        }
        assert!(differ);
    }

    #[test]
    fn stays_within_bounds() {
        let mut s = JitteredInterval::new(P, J, 7);
        for _ in 0..500 {
            let d = s.next_delay();
            assert!(d >= P - J && d <= P + J, "delay {d:?} fuera de bounds");
        }
    }

    #[test]
    fn zero_jitter_is_exact_period() {
        let mut s = JitteredInterval::new(P, Duration::ZERO, 1);
        for _ in 0..10 {
            assert_eq!(s.next_delay(), P);
        }
    }

    #[test]
    fn misfire_policies() {
        let skip = JitteredInterval::new(P, J, 1);
        let catchup = JitteredInterval::new(P, J, 1).with_policy(MisfirePolicy::CatchUp);
        let burst = JitteredInterval::new(P, J, 1).with_policy(MisfirePolicy::Burst(3));
        assert_eq!(skip.fires_for(5), 1);
        assert_eq!(catchup.fires_for(5), 5);
        assert_eq!(burst.fires_for(5), 3);
        assert_eq!(catchup.fires_for(1), 1);
        assert_eq!(burst.fires_for(1), 1);
    }

    #[tokio::test]
    async fn immediate_first_returns_one_then_sleeps() {
        let mut s = JitteredInterval::immediate_first(
            Duration::from_millis(50),
            Duration::ZERO,
            1,
        );
        assert_eq!(s.tick().await, 1); // inmediato
        let t0 = std::time::Instant::now();
        assert_eq!(s.tick().await, 1); // duerme ~50ms
        assert!(t0.elapsed() >= Duration::from_millis(40));
    }
}
