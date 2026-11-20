//! Crash game — multiplicador que sube hasta un punto de colisión.
//!
//! Matemática (estilo Bustabit, verificable):
//!   crash = max(1.00, floor((1 - edge) / u * 100) / 100)
//! con `u` uniforme en (0,1] derivado del RNG seeded.
//! Distribución: P(crash >= x) ≈ (1-edge)/x — la mayoría crashea en
//! 1-3x, los crashes grandes son raros (así se sostiene el RTP).
//!
//! Todo en centi-multiplicadores u64 (100 = 1.00x) para no usar floats
//! en payouts. El display decimal se deriva dividiendo por 100.

use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

use crate::modules::casino::rng::uniform01;

/// Punto de colisión en centi-multiplicadores (100 = 1.00x, 250 = 2.50x).
pub type CentiMult = u64;

pub const CENTI: u64 = 100;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrashConfig {
    /// House edge en porcentaje (1.0 = 1%). Default Bustabit-style.
    pub house_edge_pct: f64,
    /// Apuesta mínima/máxima.
    pub min_bet: u64,
    pub max_bet: u64,
    /// Cashout máximo permitido (centi-mult). Default 100_000 = 1000x.
    pub max_cashout: CentiMult,
}

impl Default for CrashConfig {
    fn default() -> Self {
        Self {
            house_edge_pct: 1.0,
            min_bet: 1,
            max_bet: 10_000,
            max_cashout: 100_000,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "result", rename_all = "snake_case")]
pub enum CrashOutcome {
    /// El jugador retiró antes del crash: win = bet * cashout.
    CashedOut {
        cashout: CentiMult,
        /// Monto ganado (incluye stake).
        win: u64,
    },
    /// Crash ocurrió antes del cashout (o no retiró): pierde la apuesta.
    Busted { crash_point: CentiMult },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrashRound {
    /// Punto de colisión real en centi-mult (siempre >= 100).
    pub crash_point: CentiMult,
    /// Resultado para la apuesta/cashout dados.
    pub outcome: CrashOutcome,
    pub bet: u64,
}

/// Calcula el crash point para un RNG dado. Expone la fórmula para tests.
pub fn crash_point_centis(config: &CrashConfig, rng: &mut ChaCha20Rng) -> CentiMult {
    // u en (0,1]: 1.0 - uniform01 ∈ (0,1]. Evita u=0 (crash infinito).
    let u = 1.0 - uniform01(rng);
    let num = 1.0 - config.house_edge_pct / 100.0;
    let raw = num / u; // en unidades de multiplicador
    let centis = (raw * CENTI as f64).floor() as u64;
    centis.max(CENTI)
}

/// Juega una ronda de crash.
///
/// `cashout_centis`: None = sin retiro (siempre busted, se revela el punto);
/// Some(c) = retirar en c× si el crash llega a c. c debe estar en
/// [100, max_cashout]; inválido → Busted (fail-soft).
pub fn play(
    config: &CrashConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    cashout_centis: Option<CentiMult>,
) -> CrashRound {
    let bet = bet.clamp(config.min_bet, config.max_bet);
    let crash_point = crash_point_centis(config, rng);

    let outcome = match cashout_centis {
        Some(c) if c >= CENTI && c <= config.max_cashout && c <= crash_point => {
            let win = ((bet as u128) * (c as u128) / CENTI as u128) as u64;
            CrashOutcome::CashedOut { cashout: c, win }
        }
        _ => CrashOutcome::Busted { crash_point },
    };

    CrashRound {
        crash_point,
        outcome,
        bet,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    #[test]
    fn crash_point_never_below_1x() {
        let cfg = CrashConfig::default();
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..10_000 {
            assert!(crash_point_centis(&cfg, &mut rng) >= CENTI);
        }
    }

    #[test]
    fn distribution_favors_small_crashes() {
        // P(crash >= 2x) debería ser ~ (1-edge)/2 ≈ 0.495. Con 20k sims,
        // esperamos entre 0.45 y 0.55 — sanity check de la fórmula.
        let cfg = CrashConfig::default();
        let mut rng = game_rng(b"dist", "seed", 42);
        let mut ge_2x = 0u64;
        let n = 20_000u64;
        for _ in 0..n {
            if crash_point_centis(&cfg, &mut rng) >= 200 {
                ge_2x += 1;
            }
        }
        let p = ge_2x as f64 / n as f64;
        assert!(p > 0.44 && p < 0.55, "P(crash>=2x)={p} fuera de rango");
    }

    #[test]
    fn cashout_before_crash_wins() {
        let cfg = CrashConfig::default();
        // Buscar un seed cuyo crash >= 2x para forzar CashedOut determinista.
        let mut found = None;
        for nonce in 0..100u64 {
            let mut rng = game_rng(b"srv", "cli", nonce);
            let cp = crash_point_centis(&cfg, &mut rng);
            if cp >= 300 {
                found = Some((nonce, cp));
                break;
            }
        }
        let (nonce, cp) = found.expect("no seed con crash>=3x en 100 tries");
        let mut rng = game_rng(b"srv", "cli", nonce);
        let round = play(&cfg, &mut rng, 100, Some(200)); // cashout 2x
        assert_eq!(round.crash_point, cp);
        match round.outcome {
            CrashOutcome::CashedOut { cashout: 200, win } => {
                assert_eq!(win, 200); // 100 * 2.00
            }
            other => panic!("expected CashedOut, got {other:?}"),
        }
    }

    #[test]
    fn cashout_after_crash_busts() {
        let cfg = CrashConfig::default();
        // cashout altísimo → siempre busted.
        let mut rng = game_rng(b"s", "c", 1);
        let round = play(&cfg, &mut rng, 100, Some(100_000));
        assert!(matches!(round.outcome, CrashOutcome::Busted { .. }));
    }

    #[test]
    fn play_is_deterministic() {
        let cfg = CrashConfig::default();
        let mut r1 = game_rng(b"srv", "cli", 9);
        let mut r2 = game_rng(b"srv", "cli", 9);
        let a = play(&cfg, &mut r1, 50, Some(150));
        let b = play(&cfg, &mut r2, 50, Some(150));
        assert_eq!(a.crash_point, b.crash_point);
    }
}
