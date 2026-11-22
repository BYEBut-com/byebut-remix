//! Mines — el clásico "destapá casillas sin pisar una mina" de Stake.
//!
//! Grid 5×5 (25 casillas). El jugador elige `mines` ∈ [1,24] y revela
//! casillas de a una. Cada casilla segura sube el multiplicador; el
//! jugador puede hacer cashout en cualquier momento o seguir hasta
//! pisar una mina (pierde la stake completa).
//!
//! Provably-fair multi-step: el campo de minas se deriva de UN nonce
//! ("minefield nonce") — el primer /play usa nonce automático, la
//! respuesta lo devuelve y las revelaciones/cashout siguientes reenvían
//! el MISMO nonce explícito. Layout = Fisher-Yates parcial determinista:
//! mismas seeds + mismo nonce → mismo campo, siempre verificable.
//!
//! Multiplicador por k casillas seguras destapadas:
//!   chance(k)  = C(25-mines, k) / C(25, k)   (prob. de k seguidas)
//!   mult(k)    = 0.99 / chance(k)            (fair × 0.99 → edge ~1%)
//! Ganancia = bet × mult / 100 en centi-multiplos enteros.
//!
//! Fail-soft como dice.rs: parámetros inválidos → `valid=false`,
//! `win=0`, determinismo total (verify reproduce idéntico).

use rand::RngCore;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

/// Casillas totales del grid.
pub const GRID: u32 = 25;
/// Minas mínimas permitidas.
pub const MIN_MINES: u32 = 1;
/// Minas máximas permitidas (24 deja 1 sola casilla segura).
pub const MAX_MINES: u32 = 24;
/// Cashout mínimo exige al menos una casilla segura.
pub const MIN_SAFE_CASHOUT: u32 = 1;
/// Edge de la casa en el multiplicador (0.99 = 1% house edge).
const EDGE: f64 = 0.99;

/// Parámetros de una acción de mines. Cada /play es UNA acción:
/// `reveal` (destapar `tile`) o `cashout` (cobrar multiplicador actual).
/// `revealed` = casillas ya destapadas y seguras en esta ronda — el
/// servidor las re-valida contra el layout (nunca confía en el cliente).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MinesPick {
    /// Minas del campo: 1..=24.
    pub mines: u32,
    /// Casillas ya reveladas (0..24), sin duplicados.
    #[serde(default)]
    pub revealed: Vec<u32>,
    /// Acción: "reveal" | "cashout".
    pub action: String,
    /// Casilla a destapar (solo action="reveal").
    #[serde(default)]
    pub tile: Option<u32>,
}

impl MinesPick {
    pub fn validate(&self) -> Result<(), String> {
        if !(MIN_MINES..=MAX_MINES).contains(&self.mines) {
            return Err(format!(
                "mines must be {MIN_MINES}-{MAX_MINES}, got {}",
                self.mines
            ));
        }
        if self.revealed.len() as u32 >= GRID {
            return Err("revealed covers the whole grid".into());
        }
        let mut seen = std::collections::HashSet::with_capacity(self.revealed.len());
        for &t in &self.revealed {
            if t >= GRID {
                return Err(format!("revealed tile {t} out of 0..{GRID}"));
            }
            if !seen.insert(t) {
                return Err(format!("revealed tile {t} duplicated"));
            }
        }
        match self.action.as_str() {
            "reveal" => {
                let t = self.tile.ok_or("reveal requires tile")?;
                if t >= GRID {
                    return Err(format!("tile {t} out of 0..{GRID}"));
                }
                if seen.contains(&t) {
                    return Err(format!("tile {t} already revealed"));
                }
            }
            "cashout" => {}
            other => return Err(format!("unknown action '{other}'")),
        }
        Ok(())
    }
}

/// Layout del campo: `true` = mina. Fisher-Yates parcial — consume
/// exactamente `mines` u64 del stream (determinista por nonce).
pub fn layout(rng: &mut ChaCha20Rng, mines: u32) -> Vec<bool> {
    let n = mines.min(GRID);
    let mut idx: Vec<u32> = (0..GRID).collect();
    for i in 0..n {
        let j = i + (rng.next_u64() % (GRID - i) as u64) as u32;
        idx.swap(i as usize, j as usize);
    }
    let mut is_mine = vec![false; GRID as usize];
    for &p in idx.iter().take(n as usize) {
        is_mine[p as usize] = true;
    }
    is_mine
}

/// Multiplicador en centi-mult (100 = 1.00x) tras `safe` casillas
/// seguras destapadas con `mines` minas en el campo.
///
/// chance = Π_{i<safe} (GRID-mines-i)/(GRID-i) — prob. de que las
/// `safe` primeras revelaciones hubieran sido todas seguras.
/// mult = 0.99 / chance. safe=0 → 100 (1.00x, sin premio todavía).
pub fn multiplier_centimult(mines: u32, safe: u32) -> u64 {
    if safe == 0 {
        return 100;
    }
    let max_safe = GRID.saturating_sub(mines);
    let mut chance = 1.0f64;
    for i in 0..safe.min(max_safe) {
        chance *= (GRID - mines - i) as f64 / (GRID - i) as f64;
    }
    if chance <= 0.0 {
        return u64::MAX;
    }
    ((EDGE / chance) * 100.0) as u64
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MinesRound {
    /// Minas configuradas (1..=24).
    pub mines: u32,
    /// Tamaño del grid (siempre 25).
    pub grid: u32,
    /// Acción ejecutada: "reveal" | "cashout".
    pub action: String,
    /// Casilla destapada en reveal (null en cashout).
    pub tile: Option<u32>,
    /// true si la casilla destapada era mina (round terminado, pierdes).
    pub is_mine: bool,
    /// Casillas seguras acumuladas tras esta acción.
    pub safe_count: u32,
    /// Multiplicador actual en centi-mult (100 = 1.00x).
    pub multiplier_centimult: u64,
    /// La ronda terminó en derrota.
    pub bust: bool,
    /// Se cobró el multiplicador (solo cashout con safe_count ≥ 1).
    pub cashed_out: bool,
    /// Parámetros válidos (si false, win=0 siempre).
    pub valid: bool,
    pub bet: u64,
    /// Total retornado (incluye stake) solo en cashout ganador. 0 resto.
    pub win: u64,
}

/// Ejecuta UNA acción de mines. Determinista por (seeds, nonce, pick, bet).
/// El layout se re-deriva del mismo nonce en cada llamada — por eso el
/// cliente debe reenviar el nonce del primer play.
pub fn play(rng: &mut ChaCha20Rng, bet: u64, pick: &MinesPick) -> MinesRound {
    let valid = pick.validate().is_ok();
    let mines = pick.mines.min(MAX_MINES);
    let field = layout(rng, mines);

    // safe_count "declarado" = revealed que NO son minas. Si el cliente
    // mandó una mina como revealed, la ronda ya habría bustado — input
    // inválido encubierto → valid=false (defensa, no se premia).
    let mut declared_safe: u32 = 0;
    let mut revealed_is_mine = false;
    for &t in &pick.revealed {
        if field[t as usize] {
            revealed_is_mine = true;
        } else {
            declared_safe += 1;
        }
    }

    let mut is_mine = false;
    let mut tile_out = pick.tile;
    let mut safe_count = declared_safe;
    let mut bust = false;
    let mut cashed_out = false;
    let mut win = 0u64;

    if valid && !revealed_is_mine {
        match pick.action.as_str() {
            "reveal" => {
                let t = pick.tile.unwrap_or(GRID);
                if field[t as usize] {
                    is_mine = true;
                    bust = true;
                } else {
                    safe_count += 1;
                }
            }
            "cashout" => {
                if safe_count >= MIN_SAFE_CASHOUT {
                    let cm = multiplier_centimult(mines, safe_count);
                    let raw = (bet as u128) * (cm as u128) / 100;
                    win = u64::try_from(raw).unwrap_or(u64::MAX);
                    cashed_out = win > 0;
                }
            }
            _ => {}
        }
    }

    // Multiplicador mostrado: tras reveal-safe usa safe_count nuevo;
    // tras bust/cashout muestra el acumulado (bust → último conocido).
    let shown_safe = if pick.action == "reveal" && !is_mine {
        safe_count
    } else {
        declared_safe
    };

    MinesRound {
        mines,
        grid: GRID,
        action: pick.action.clone(),
        tile: tile_out.take(),
        is_mine,
        safe_count: if pick.action == "reveal" && !is_mine {
            safe_count
        } else {
            declared_safe
        },
        multiplier_centimult: if bust || pick.action == "cashout" {
            multiplier_centimult(mines, declared_safe)
        } else {
            multiplier_centimult(mines, shown_safe)
        },
        bust,
        cashed_out,
        valid: valid && !revealed_is_mine,
        bet,
        win,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    fn pick(mines: u32, revealed: Vec<u32>, action: &str, tile: Option<u32>) -> MinesPick {
        MinesPick {
            mines,
            revealed,
            action: action.into(),
            tile,
        }
    }

    #[test]
    fn layout_is_deterministic_and_counts_mines() {
        let mut r1 = game_rng(b"s", "c", 9);
        let mut r2 = game_rng(b"s", "c", 9);
        let a = layout(&mut r1, 5);
        let b = layout(&mut r2, 5);
        assert_eq!(a, b);
        assert_eq!(a.iter().filter(|&&m| m).count(), 5);
    }

    #[test]
    fn different_nonce_different_layout() {
        let mut r1 = game_rng(b"s", "c", 1);
        let mut r2 = game_rng(b"s", "c", 2);
        assert_ne!(layout(&mut r1, 5), layout(&mut r2, 5));
    }

    #[test]
    fn multiplier_grows_with_safe_and_scales_with_mines() {
        // safe=1, mines=3: chance=22/25 → mult≈1.125 → 112 centimult.
        assert_eq!(multiplier_centimult(3, 1), 112);
        // Más minas → menor chance → multiplicador mayor.
        assert!(multiplier_centimult(10, 2) > multiplier_centimult(3, 2));
        // safe=0 → 1.00x.
        assert_eq!(multiplier_centimult(3, 0), 100);
    }

    #[test]
    fn reveal_safe_increments_safe_count() {
        // Encontrar nonce donde tile 0 es segura con 3 minas.
        let mut nonce = 0u64;
        let r = loop {
            let mut rng = game_rng(b"s", "c", nonce);
            let round = play(&mut rng, 100, &pick(3, vec![], "reveal", Some(0)));
            if round.valid && !round.is_mine {
                break round;
            }
            nonce += 1;
            assert!(nonce < 500);
        };
        assert_eq!(r.safe_count, 1);
        assert!(!r.bust);
        assert!(!r.cashed_out);
        assert_eq!(r.win, 0);
    }

    #[test]
    fn reveal_mine_busts() {
        let mut nonce = 0u64;
        let r = loop {
            let mut rng = game_rng(b"s", "c", nonce);
            let round = play(&mut rng, 100, &pick(3, vec![], "reveal", Some(0)));
            if round.valid && round.is_mine {
                break round;
            }
            nonce += 1;
            assert!(nonce < 500);
        };
        assert!(r.bust);
        assert_eq!(r.win, 0);
    }

    #[test]
    fn cashout_pays_multiplier_times_bet() {
        // 1 casilla segura, 3 minas → mult 112 centimult → bet 100 → win 112.
        let mut nonce = 0u64;
        let r = loop {
            let mut rng = game_rng(b"s", "c", nonce);
            let mut rng2 = game_rng(b"s", "c", nonce);
            // reveal tile 0 → si es segura, revealed=[0]
            let first = play(&mut rng, 100, &pick(3, vec![], "reveal", Some(0)));
            if first.valid && !first.is_mine {
                let cash = play(&mut rng2, 100, &pick(3, vec![0], "cashout", None));
                break cash;
            }
            nonce += 1;
            assert!(nonce < 500);
        };
        assert!(r.cashed_out);
        assert_eq!(r.safe_count, 1);
        // win = 100 * 112 / 100 = 112
        assert_eq!(r.win, 112);
    }

    #[test]
    fn invalid_params_never_pay() {
        let bad = [
            pick(0, vec![], "reveal", Some(0)),
            pick(25, vec![], "reveal", Some(0)),
            pick(3, vec![0, 0], "reveal", Some(1)),
            pick(3, vec![], "reveal", None),
            pick(3, vec![], "reveal", Some(25)),
            pick(3, vec![0], "reveal", Some(0)),
            pick(3, vec![], "bogus", None),
            pick(3, vec![0], "cashout", None), // revealed=[0] pero... wait tile0 puede ser mina
        ];
        for p in bad {
            let mut rng = game_rng(b"s", "c", 4);
            let r = play(&mut rng, 100, &p);
            // revealed=[0]+cashout puede ser válido si tile0 no es mina —
            // solo verificamos que NUNCA paga sin cashout válido.
            if p.action == "cashout" && p.revealed == vec![0] {
                continue;
            }
            assert!(!r.valid || r.win == 0, "invalid pick paid: {p:?}");
        }
    }

    #[test]
    fn verify_reproduces_identical_round() {
        let p = pick(3, vec![0, 5], "reveal", Some(7));
        let server = [7u8; 32];
        let mut a = game_rng(&server, "p1", 11);
        let mut b = game_rng(&server, "p1", 11);
        let ra = play(&mut a, 250, &p);
        let rb = play(&mut b, 250, &p);
        assert_eq!(ra.is_mine, rb.is_mine);
        assert_eq!(ra.safe_count, rb.safe_count);
        assert_eq!(ra.multiplier_centimult, rb.multiplier_centimult);
        assert_eq!(ra.win, rb.win);
    }

    #[test]
    fn cashout_with_mine_in_revealed_is_invalid() {
        // Encontrar nonce donde tile 0 ES mina con 5 minas.
        let mut nonce = 0u64;
        loop {
            let mut rng = game_rng(b"s", "c", nonce);
            let field = layout(&mut rng, 5);
            if field[0] {
                let mut rng2 = game_rng(b"s", "c", nonce);
                let r = play(&mut rng2, 100, &pick(5, vec![0], "cashout", None));
                assert!(!r.valid);
                assert_eq!(r.win, 0);
                break;
            }
            nonce += 1;
            assert!(nonce < 500);
        }
    }
}
