//! Dice Under/Over — el clásico "adivina el número" de los casinos crypto.
//!
//! El servidor sortea `roll` ∈ [0, 9999] (10_000 resultados equiprobables)
//! desde el stream ChaCha20Rng seeded. El jugador elige:
//!
//! - `under { target }`: gana si `roll < target * 100`  (prob = target/100)
//! - `over  { target }`: gana si `roll >= target * 100` (prob = (100-target)/100)
//!
//! `target` ∈ [2, 98] — los extremos dan probabilidades 2%/98% y payouts
//! máximos/mínimos del juego.
//!
//! Payout con house edge ~1% (estilo Bustabit dice):
//!   under t → multiplier = 99/t        → en centi-mult: 9900/t
//!   over  t → multiplier = 99/(100-t)  → en centi-mult: 9900/(100-t)
//! `win` = bet * centi_mult / 100 con matemática entera (u128 intermedio,
//! sin floats). RTP teórico ≈ 0.99 menos el truncamiento entero.
//!
//! Pick inválido (target fuera de rango): fail-soft — `valid=false`,
//! `win=0`, el roll se consume igual (determinismo total, verify lo
//! reproduce idéntico). El handler puede rechazar antes si prefiere.

use rand::RngCore;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

/// Resultados posibles del roll: 0..=9999.
pub const ROLL_SPACE: u32 = 10_000;
/// Target mínimo permitido (2%).
pub const MIN_TARGET: u32 = 2;
/// Target máximo permitido (98%).
pub const MAX_TARGET: u32 = 98;
/// Centi-multiplicador base: 100 = 1.00x.
const CENTI: u64 = 100;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiceKind {
    /// Gana si roll < target*100.
    Under,
    /// Gana si roll >= target*100.
    Over,
}

/// La elección del jugador: dirección + target 2-98.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct DicePick {
    pub kind: DiceKind,
    /// 2..=98. En `under` es la barrera baja; en `over` la barrera alta.
    pub target: u32,
}

impl DicePick {
    pub fn validate(&self) -> Result<(), String> {
        if !(MIN_TARGET..=MAX_TARGET).contains(&self.target) {
            return Err(format!(
                "target must be {MIN_TARGET}-{MAX_TARGET}, got {}",
                self.target
            ));
        }
        Ok(())
    }

    /// Probabilidad de ganar en centésimas de porcentaje (target=50 → 5000).
    pub fn win_chance_centipct(&self) -> u32 {
        match self.kind {
            DiceKind::Under => self.target * 100,
            DiceKind::Over => (100 - self.target) * 100,
        }
    }

    /// Multiplicador de pago en centi-mult (9900/t para under, etc.).
    /// División entera — trunca a favor de la casa (edge real ≥ 1%).
    pub fn payout_centimult(&self) -> u64 {
        let denom = match self.kind {
            DiceKind::Under => self.target,
            DiceKind::Over => 100 - self.target,
        };
        9_900 / denom as u64
    }

    /// ¿Gana este pick con un roll dado?
    pub fn wins(&self, roll: u32) -> bool {
        let barrier = self.target * 100;
        match self.kind {
            DiceKind::Under => roll < barrier,
            DiceKind::Over => roll >= barrier,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiceRound {
    /// Número sorteado 0-9999.
    pub roll: u32,
    pub target: u32,
    pub kind: DiceKind,
    /// true si el pick era legal (target 2-98).
    pub valid: bool,
    /// Total retornado si ganó (incluye stake). 0 si perdió o pick inválido.
    pub win: u64,
    pub bet: u64,
    /// Probabilidad de ganar del pick en centésimas de % (5050 = 50.50%).
    /// 0 si el pick es inválido.
    pub win_chance_centipct: u32,
}

/// Juega una ronda de dice. Consume UN u64 del stream (roll = % 10_000).
/// Determinista: mismo (server_seed, client_seed, nonce, pick, bet) →
/// mismo resultado.
pub fn play(rng: &mut ChaCha20Rng, bet: u64, pick: &DicePick) -> DiceRound {
    let roll = (rng.next_u64() % ROLL_SPACE as u64) as u32;
    let valid = pick.validate().is_ok();
    let won = valid && pick.wins(roll);
    let win = if won {
        // win = bet * payout_centimult / 100 — u128 para no overflow;
        // si el resultado excede u64 se satura (nunca wrappea).
        let raw = (bet as u128) * (pick.payout_centimult() as u128) / CENTI as u128;
        u64::try_from(raw).unwrap_or(u64::MAX)
    } else {
        0
    };
    DiceRound {
        roll,
        target: pick.target,
        kind: pick.kind,
        valid,
        win,
        bet,
        win_chance_centipct: if valid {
            pick.win_chance_centipct()
        } else {
            0
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    fn pick(kind: DiceKind, target: u32) -> DicePick {
        DicePick { kind, target }
    }

    #[test]
    fn roll_is_deterministic() {
        let p = pick(DiceKind::Under, 50);
        let mut r1 = game_rng(b"s", "c", 7);
        let mut r2 = game_rng(b"s", "c", 7);
        let a = play(&mut r1, 100, &p);
        let b = play(&mut r2, 100, &p);
        assert_eq!(a.roll, b.roll);
        assert_eq!(a.win, b.win);
        assert_eq!(a.valid, b.valid);
    }

    #[test]
    fn different_nonce_different_roll() {
        let p = pick(DiceKind::Over, 50);
        let mut r1 = game_rng(b"s", "c", 1);
        let mut r2 = game_rng(b"s", "c", 2);
        assert_ne!(play(&mut r1, 10, &p).roll, play(&mut r2, 10, &p).roll);
    }

    #[test]
    fn roll_within_0_9999() {
        let p = pick(DiceKind::Under, 50);
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..10_000 {
            assert!(play(&mut rng, 1, &p).roll < ROLL_SPACE);
        }
    }

    #[test]
    fn under_50_wins_on_low_rolls() {
        let p = pick(DiceKind::Under, 50);
        assert!(p.wins(0));
        assert!(p.wins(4999));
        assert!(!p.wins(5000));
        assert!(!p.wins(9999));
    }

    #[test]
    fn over_50_wins_on_high_rolls() {
        let p = pick(DiceKind::Over, 50);
        assert!(!p.wins(4999));
        assert!(p.wins(5000));
        assert!(p.wins(9999));
    }

    #[test]
    fn edge_targets_valid_and_pay_correctly() {
        // target=2 under: prob 2%, payout 99/2 = 49.5x → centimult 4950.
        let p2 = pick(DiceKind::Under, 2);
        assert!(p2.validate().is_ok());
        assert_eq!(p2.payout_centimult(), 4950);
        assert!(p2.wins(199));
        assert!(!p2.wins(200));

        // target=98 over: prob 2%, payout 99/2 = 49.5x.
        let p98 = pick(DiceKind::Over, 98);
        assert!(p98.validate().is_ok());
        assert_eq!(p98.payout_centimult(), 4950);
        assert!(p98.wins(9800));
        assert!(!p98.wins(9799));
    }

    #[test]
    fn target_out_of_range_is_invalid_but_deterministic() {
        for t in [0u32, 1, 99, 100, 1000] {
            let p = pick(DiceKind::Under, t);
            assert!(p.validate().is_err());
            let mut r1 = game_rng(b"s", "c", 3);
            let mut r2 = game_rng(b"s", "c", 3);
            let a = play(&mut r1, 100, &p);
            let b = play(&mut r2, 100, &p);
            assert!(!a.valid);
            assert_eq!(a.win, 0);
            assert_eq!(a.roll, b.roll);
        }
    }

    #[test]
    fn payout_math_is_integer_and_house_edge() {
        // under 50: centimult = 9900/50 = 198 → bet 100 gana 198 total.
        // EV = 0.5 * 198 = 99 → RTP 0.99.
        let p = pick(DiceKind::Under, 50);
        assert_eq!(p.payout_centimult(), 198);
        // win_chance_centipct: under 50 → 5000 (50.00%).
        assert_eq!(p.win_chance_centipct(), 5000);
        // Forzar un roll ganador: buscar nonce con roll < 5000.
        let mut nonce = 0u64;
        let round = loop {
            let mut r = game_rng(b"ev", "seed", nonce);
            let d = play(&mut r, 100, &p);
            if d.win > 0 {
                break d;
            }
            nonce += 1;
            assert!(nonce < 100);
        };
        assert_eq!(round.win, 198);
    }

    #[test]
    fn win_uses_u128_no_overflow() {
        // bet gigante × payout máximo no debe wrappear.
        let p = pick(DiceKind::Under, 2);
        // Forzar roll < 200 para ganar.
        let mut nonce = 0u64;
        let round = loop {
            let mut r = game_rng(b"big", "seed", nonce);
            let d = play(&mut r, u64::MAX / 4, &p);
            if d.win > 0 {
                break d;
            }
            nonce += 1;
            assert!(nonce < 100);
        };
        // u64::MAX/4 * 4950/100 ≈ 2.3e20 > u64::MAX → satura, no wrappea.
        assert_eq!(round.win, u64::MAX);
    }

    #[test]
    fn verify_reproduces_identical_round() {
        // Simula el flujo /play → /verify: mismo seed+client+nonce+pick+bet.
        let p = pick(DiceKind::Over, 73);
        let server = [9u8; 32];
        let mut play_rng = game_rng(&server, "player-1", 42);
        let played = play(&mut play_rng, 250, &p);

        let mut verify_rng = game_rng(&server, "player-1", 42);
        let verified = play(&mut verify_rng, 250, &p);

        assert_eq!(played.roll, verified.roll);
        assert_eq!(played.win, verified.win);
        assert_eq!(played.valid, verified.valid);
        assert_eq!(played.target, verified.target);
        assert_eq!(played.kind, verified.kind);
    }
}
