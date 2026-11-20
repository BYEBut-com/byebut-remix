//! Ruleta europea — 37 pockets (0 verde + 18 rojos + 18 negros).
//!
//! Apuestas inside/outside con payout estándar de casino:
//! el `payout_mult` devuelto es el TOTAL que vuelve (stake incluido):
//! straight=36x, dozen/column=3x, even-money=2x.
//!
//! Todo entero: pocket u8, payouts u64. Sin floats.

use rand::Rng;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

/// Orden real de la rueda europea (para animación fiel en el frontend).
pub const WHEEL_ORDER: [u8; 37] = [
    0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1,
    20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const REDS: [u8; 18] = [
    1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
];

/// Columnas de la ruleta (layout europeo):
/// col 1 = {3,6,...,36}, col 2 = {2,5,...,35}, col 3 = {1,4,...,34}.
fn column_of(n: u8) -> Option<u8> {
    if n == 0 {
        return None;
    }
    Some(((n - 1) % 3) + 1)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RouletteBet {
    /// Número exacto 0-36. Paga 35:1 (retorna 36x total).
    Straight { number: u8 },
    Red,
    Black,
    Even,
    Odd,
    /// 1-18
    Low,
    /// 19-36
    High,
    /// Docenas: 1=1-12, 2=13-24, 3=25-36. Paga 2:1 (retorna 3x).
    Dozen { dozen: u8 },
    /// Columnas: 1,2,3. Paga 2:1 (retorna 3x).
    Column { column: u8 },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlacedBet {
    pub bet: RouletteBet,
    /// Monto apostado (unidades del integrador).
    pub amount: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BetResult {
    /// Índice en el array de apuestas del request.
    pub bet_index: usize,
    pub matched: bool,
    /// Total retornado si matcheó (0 si no). Incluye el stake.
    pub payout: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RouletteSpin {
    /// Número ganador 0-36.
    pub pocket: u8,
    /// Posición en WHEEL_ORDER (para animación).
    pub wheel_position: usize,
    pub color: String,
    pub results: Vec<BetResult>,
    /// Suma total retornada (incluye stakes de bets ganadas).
    pub total_return: u64,
    /// Total apostado.
    pub total_bet: u64,
}

impl RouletteBet {
    /// Valida que la apuesta sea legal. Err con razón legible.
    pub fn validate(&self) -> Result<(), String> {
        match self {
            RouletteBet::Straight { number } => {
                if *number > 36 {
                    return Err("straight number must be 0-36".into());
                }
            }
            RouletteBet::Dozen { dozen } => {
                if !(1..=3).contains(dozen) {
                    return Err("dozen must be 1-3".into());
                }
            }
            RouletteBet::Column { column } => {
                if !(1..=3).contains(column) {
                    return Err("column must be 1-3".into());
                }
            }
            _ => {}
        }
        Ok(())
    }

    /// Multiplicador total de retorno si gana (stake incluido).
    fn payout_mult(&self) -> u64 {
        match self {
            RouletteBet::Straight { .. } => 36,
            RouletteBet::Dozen { .. } | RouletteBet::Column { .. } => 3,
            _ => 2,
        }
    }

    fn matches(&self, pocket: u8) -> bool {
        match self {
            RouletteBet::Straight { number } => pocket == *number,
            RouletteBet::Red => REDS.contains(&pocket),
            RouletteBet::Black => pocket != 0 && !REDS.contains(&pocket),
            RouletteBet::Even => pocket != 0 && pocket % 2 == 0,
            RouletteBet::Odd => pocket % 2 == 1,
            RouletteBet::Low => (1..=18).contains(&pocket),
            RouletteBet::High => (19..=36).contains(&pocket),
            RouletteBet::Dozen { dozen } => {
                if pocket == 0 {
                    return false;
                }
                let d = ((pocket - 1) / 12) + 1;
                d == *dozen
            }
            RouletteBet::Column { column } => column_of(pocket) == Some(*column),
        }
    }
}

/// Juega una ronda: sortea el pocket y evalúa todas las apuestas.
/// Apuestas inválidas se reportan en `results` con matched=false, payout=0
/// y NO abortan la ronda (fail-soft por apuesta, no por request).
pub fn spin(rng: &mut ChaCha20Rng, bets: &[PlacedBet]) -> RouletteSpin {
    let pocket = rng.gen_range(0u8..37);
    let wheel_position = WHEEL_ORDER.iter().position(|&p| p == pocket).unwrap_or(0);
    let color = if pocket == 0 {
        "green"
    } else if REDS.contains(&pocket) {
        "red"
    } else {
        "black"
    };

    let mut results = Vec::with_capacity(bets.len());
    let mut total_return = 0u64;
    let mut total_bet = 0u64;

    for (i, pb) in bets.iter().enumerate() {
        total_bet = total_bet.saturating_add(pb.amount);
        let valid = pb.bet.validate().is_ok();
        let matched = valid && pb.bet.matches(pocket);
        let payout = if matched {
            pb.amount.saturating_mul(pb.bet.payout_mult())
        } else {
            0
        };
        total_return = total_return.saturating_add(payout);
        results.push(BetResult {
            bet_index: i,
            matched,
            payout,
        });
    }

    RouletteSpin {
        pocket,
        wheel_position,
        color: color.to_string(),
        results,
        total_return,
        total_bet,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    #[test]
    fn wheel_has_37_unique_pockets() {
        assert_eq!(WHEEL_ORDER.len(), 37);
        let mut sorted = WHEEL_ORDER;
        sorted.sort();
        for (i, &p) in sorted.iter().enumerate() {
            assert_eq!(p as usize, i);
        }
    }

    #[test]
    fn spin_is_deterministic() {
        let bets = vec![PlacedBet { bet: RouletteBet::Red, amount: 10 }];
        let mut r1 = game_rng(b"s", "c", 3);
        let mut r2 = game_rng(b"s", "c", 3);
        let a = spin(&mut r1, &bets);
        let b = spin(&mut r2, &bets);
        assert_eq!(a.pocket, b.pocket);
        assert_eq!(a.total_return, b.total_return);
    }

    #[test]
    fn straight_pays_36x() {
        // Forzar pocket: seed conocida no garantiza número — testear la
        // lógica de payout directamente via matches+payout_mult.
        let bet = RouletteBet::Straight { number: 17 };
        assert_eq!(bet.payout_mult(), 36);
        assert!(bet.matches(17));
        assert!(!bet.matches(18));
    }

    #[test]
    fn zero_only_matches_straight() {
        for b in [
            RouletteBet::Red,
            RouletteBet::Black,
            RouletteBet::Even,
            RouletteBet::Odd,
            RouletteBet::Low,
            RouletteBet::High,
            RouletteBet::Dozen { dozen: 1 },
            RouletteBet::Column { column: 1 },
        ] {
            assert!(!b.matches(0), "{b:?} should not match 0");
        }
        assert!(RouletteBet::Straight { number: 0 }.matches(0));
    }

    #[test]
    fn invalid_bet_doesnt_abort_round() {
        let bets = vec![
            PlacedBet { bet: RouletteBet::Straight { number: 99 }, amount: 10 },
            PlacedBet { bet: RouletteBet::Red, amount: 10 },
        ];
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&mut rng, &bets);
        assert_eq!(s.results.len(), 2);
        assert!(!s.results[0].matched);
        assert_eq!(s.results[0].payout, 0);
    }
}
