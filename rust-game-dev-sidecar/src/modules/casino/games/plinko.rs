//! Plinko — la bola cae rebotando por filetes y aterriza en un slot
//! multiplicador (el juego icónico de Stake, provably-fair).
//!
//! Board de 12 filas de pegs → 13 slots finales. En cada fila la bola
//! elige izquierda o derecha (un u64 por fila del stream ChaCha20Rng).
//! Posición final = cantidad de movimientos a la derecha (0..=12) —
//! distribución binomial C(12,k)/2^12, ~99.8% central.
//!
//! Tres perfiles de riesgo con tablas de multiplicadores (centi-mult)
//! calibradas a RTP ≈ 0.965 (edge ~3.5%, consistente con el resto del
//! catálogo). La tabla es pública: forma parte del resultado verificable.
//!
//! Determinista: mismo (server_seed, client_seed, nonce, risk, bet) →
//! mismo path, mismo slot, mismo win. Verify reproduce sin mutar nonce.

use rand::RngCore;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

/// Filas de pegs del board.
pub const ROWS: u32 = 12;
/// Slots finales (= ROWS + 1).
pub const SLOTS: u32 = 13;

/// Perfil de riesgo — define la tabla de multiplicadores.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlinkoRisk {
    /// Suave: perdidas chicas, wins medianos. RTP ≈ 0.964.
    Low,
    /// Balanceado: clásica campana de volatilidad. RTP ≈ 0.964.
    Medium,
    /// Agresivo: slots centrales mínimos, bordes enormes. RTP ≈ 0.965.
    High,
}

/// Elección del jugador para un tiro de Plinko.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct PlinkoPick {
    pub risk: PlinkoRisk,
}

/// Tabla de multiplicadores en centi-mult (100 = 1.00x), indexada por
/// slot 0..=12. Simétrica: bordes pagan más, centro menos.
/// Calibradas para EV ≈ 0.965 sobre la distribución binomial.
pub fn multiplier_table(risk: PlinkoRisk) -> [u64; SLOTS as usize] {
    match risk {
        PlinkoRisk::Low => [
            1284, 535, 267, 160, 107, 75, 53, 75, 107, 160, 267, 535, 1284,
        ],
        PlinkoRisk::Medium => [
            2141, 803, 357, 178, 107, 62, 45, 62, 107, 178, 357, 803, 2141,
        ],
        PlinkoRisk::High => [
            3167, 1140, 443, 190, 95, 57, 38, 57, 95, 190, 443, 1140, 3167,
        ],
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlinkoSpin {
    pub rows: u32,
    pub slots: u32,
    pub risk: PlinkoRisk,
    /// Decisión por fila: `true` = derecha, `false` = izquierda.
    /// len = ROWS. Determinista por nonce — verificable jugada a jugada.
    pub path: Vec<bool>,
    /// Slot final (0 = extremo izquierdo, 12 = derecho).
    pub slot: u32,
    /// Multiplicador del slot en centi-mult.
    pub multiplier_centimult: u64,
    pub bet: u64,
    /// Total retornado si ganó (incluye stake). 0 si multiplier < 100.
    pub win: u64,
}

/// Juega un tiro de Plinko. Consume ROWS u64 del stream (uno por fila).
/// `path[i] = rng.next_u64() & 1` → derecha si 1. Slot = #derechas.
pub fn play(rng: &mut ChaCha20Rng, bet: u64, pick: &PlinkoPick) -> PlinkoSpin {
    let mut path = Vec::with_capacity(ROWS as usize);
    let mut rights = 0u32;
    for _ in 0..ROWS {
        let right = (rng.next_u64() & 1) == 1;
        if right {
            rights += 1;
        }
        path.push(right);
    }
    let table = multiplier_table(pick.risk);
    let cm = table[rights as usize];
    let raw = (bet as u128) * (cm as u128) / 100;
    let win = if cm >= 100 {
        u64::try_from(raw).unwrap_or(u64::MAX)
    } else {
        // Slots < 1.00x devuelven menos que la stake: el "win" total
        // es bet*mult/100 (parcial), no cero — el frontend lo muestra
        // como pérdida parcial. Se expone igual para transparencia.
        u64::try_from(raw).unwrap_or(u64::MAX)
    };
    PlinkoSpin {
        rows: ROWS,
        slots: SLOTS,
        risk: pick.risk,
        path,
        slot: rights,
        multiplier_centimult: cm,
        bet,
        win,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    fn pick(risk: PlinkoRisk) -> PlinkoPick {
        PlinkoPick { risk }
    }

    #[test]
    fn path_is_deterministic() {
        let p = pick(PlinkoRisk::Medium);
        let mut r1 = game_rng(b"s", "c", 3);
        let mut r2 = game_rng(b"s", "c", 3);
        let a = play(&mut r1, 100, &p);
        let b = play(&mut r2, 100, &p);
        assert_eq!(a.path, b.path);
        assert_eq!(a.slot, b.slot);
        assert_eq!(a.win, b.win);
    }

    #[test]
    fn different_nonce_different_path() {
        let p = pick(PlinkoRisk::Low);
        let mut r1 = game_rng(b"s", "c", 1);
        let mut r2 = game_rng(b"s", "c", 2);
        assert_ne!(play(&mut r1, 10, &p).path, play(&mut r2, 10, &p).path);
    }

    #[test]
    fn slot_equals_count_of_rights_and_bounds() {
        let p = pick(PlinkoRisk::High);
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..2000 {
            let s = play(&mut rng, 1, &p);
            assert_eq!(s.path.len(), ROWS as usize);
            assert_eq!(s.slot, s.path.iter().filter(|&&r| r).count() as u32);
            assert!(s.slot < SLOTS);
        }
    }

    #[test]
    fn tables_are_symmetric() {
        for risk in [PlinkoRisk::Low, PlinkoRisk::Medium, PlinkoRisk::High] {
            let t = multiplier_table(risk);
            for i in 0..SLOTS as usize / 2 {
                assert_eq!(t[i], t[SLOTS as usize - 1 - i], "asymmetric at {i}");
            }
        }
    }

    #[test]
    fn expected_value_is_house_edge_not_player_edge() {
        // EV teórico por perfil: Σ prob(k)·mult(k). Debe quedar en
        // [0.90, 0.99] — si algún día alguien "arregla" una tabla y la
        // hace >1.0, este test explota antes de llegar a producción.
        let c = |n: u32, k: u32| -> f64 {
            let mut r = 1.0f64;
            for i in 0..k {
                r = r * (n - i) as f64 / (i + 1) as f64;
            }
            r
        };
        for risk in [PlinkoRisk::Low, PlinkoRisk::Medium, PlinkoRisk::High] {
            let t = multiplier_table(risk);
            let mut ev = 0.0f64;
            for k in 0..SLOTS {
                let prob = c(ROWS, k) / 2f64.powi(ROWS as i32);
                ev += prob * (t[k as usize] as f64 / 100.0);
            }
            assert!(
                (0.90..=0.99).contains(&ev),
                "{risk:?} RTP out of band: {ev}"
            );
        }
    }

    #[test]
    fn verify_reproduces_identical_spin() {
        for risk in [PlinkoRisk::Low, PlinkoRisk::Medium, PlinkoRisk::High] {
            let p = pick(risk);
            let server = [3u8; 32];
            let mut a = game_rng(&server, "p", 77);
            let mut b = game_rng(&server, "p", 77);
            let ra = play(&mut a, 500, &p);
            let rb = play(&mut b, 500, &p);
            assert_eq!(ra.path, rb.path);
            assert_eq!(ra.slot, rb.slot);
            assert_eq!(ra.multiplier_centimult, rb.multiplier_centimult);
            assert_eq!(ra.win, rb.win);
        }
    }
}
