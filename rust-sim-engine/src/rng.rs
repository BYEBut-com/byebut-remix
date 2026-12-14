//! Generador pseudoaleatorio determinístico (xorshift64*).
//!
//! Mismo patrón que `rust-math-engine`: todo lo aleatorio del mundo sale de
//! acá con seed explícita → mismo input, mismo output bit a bit.
//! No usa `rand` para no arrastrar dependencias — xorshift64* tiene período
//! 2^64-1 y es suficiente para decisiones de leyes (drop, jitter, fallos).

use crate::types::Seed;

#[derive(Debug, Clone)]
pub struct DeterministicRng {
    state: u64,
}

impl DeterministicRng {
    pub fn new(seed: Seed) -> Self {
        // seed=0 es degenerado para xorshift → constante impar no nula.
        Self {
            state: if seed == 0 {
                0x9E37_79B9_7F4A_7C15
            } else {
                seed
            },
        }
    }

    /// xorshift64* — cada llamada avanza el estado y devuelve u64.
    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    /// Uniforme en [0,1) — 53 bits de mantisa como manda IEEE.
    pub fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / ((1u64 << 53) as f64)
    }

    /// Mezcla dos seeds (ley base + id de universo) para que ramas con la
    /// misma seed no compartan stream (spec §2.9).
    pub fn for_universe(seed: Seed, universe_raw: u64) -> Self {
        let mixed = seed
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .wrapping_add(universe_raw.wrapping_mul(0xBF58_476D_1CE4_E5B9));
        Self::new(mixed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_same_seed() {
        let mut a = DeterministicRng::new(42);
        let mut b = DeterministicRng::new(42);
        for _ in 0..1000 {
            assert_eq!(a.next_u64(), b.next_u64());
        }
    }

    #[test]
    fn different_seed_diverges() {
        let mut a = DeterministicRng::new(42);
        let mut b = DeterministicRng::new(43);
        assert_ne!(a.next_u64(), b.next_u64());
    }

    #[test]
    fn f64_in_unit_range() {
        let mut rng = DeterministicRng::new(7);
        for _ in 0..10_000 {
            let v = rng.next_f64();
            assert!((0.0..1.0).contains(&v));
        }
    }

    #[test]
    fn zero_seed_not_degenerate() {
        let mut rng = DeterministicRng::new(0);
        let mut rng2 = DeterministicRng::new(0);
        for _ in 0..100 {
            let v = rng.next_u64();
            assert_ne!(v, 0);
            assert_eq!(v, rng2.next_u64());
        }
    }
}
