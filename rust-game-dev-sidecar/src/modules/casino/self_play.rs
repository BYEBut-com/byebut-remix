//! Self-play Monte Carlo del motor de casino.
//!
//! Juega N rondas por juego invocando las MISMAS funciones puras que el
//! endpoint /play (slots::spin, roulette::spin, crash::play, etc.) con
//! RNG provably-fair determinista — no es telemetría simulada: cada
//! round ejecuta la matemática real del juego.
//!
//! Qué verifica:
//!   - RTP empírico (total_return / total_wagered) por juego y por
//!     estrategia de cashout en crash — la casa siempre debería ganar
//!     a largo plazo; un RTP > ~1.0 sostenido indica bug de payouts.
//!   - Uniformidad del layout de mines (tasa de mina por casilla).
//!   - Crash: torneo de estrategias de cashout (fixed multipliers).
//!
//! Determinista: mismo `server_seed` + `rounds` → mismo reporte.

use rand_chacha::ChaCha20Rng;
use serde::Serialize;

use super::games::{baccarat, crash, dice, mines, plinko, roulette, slots};
use super::rng;

/// Stake fijo por ronda — unidades del integrador (play-money).
const BET: u64 = 100;
/// Server seed dedicado del self-play (distinto del de paquetes reales).
const SELF_PLAY_SEED: &[u8] = b"byebut-selfplay-casino-v1-seed-32b";

fn sim_rng(game: &str, round: u64) -> ChaCha20Rng {
    rng::game_rng(SELF_PLAY_SEED, game, round)
}

#[derive(Debug, Serialize)]
pub struct GameStats {
    pub game: String,
    pub rounds: u64,
    pub total_wagered: u64,
    /// Suma de retornos (incluye stake en wins).
    pub total_returned: u64,
    /// RTP empírico = returned / wagered. <1 = la casa gana.
    pub rtp: f64,
    /// % de rondas con retorno > 0.
    pub win_rate_pct: f64,
}

#[derive(Debug, Serialize)]
pub struct CrashStrategyResult {
    pub cashout_centimult: u64,
    pub cashout_mult: f64,
    pub rtp: f64,
    pub win_rate_pct: f64,
}

#[derive(Debug, Serialize)]
pub struct MinesUniformity {
    pub game: String,
    pub mines: u32,
    pub rounds_per_tile: u64,
    /// Tasa empírica de mina por casilla (promedio) vs teórica mines/25.
    pub empirical_mine_rate: f64,
    pub theoretical_mine_rate: f64,
    /// Máxima desviación por casilla vs teórica (detección de bias).
    pub max_tile_deviation: f64,
}

#[derive(Debug, Serialize)]
pub struct SelfPlayReport {
    pub server_seed: String,
    pub rounds_per_game: u64,
    pub games: Vec<GameStats>,
    pub crash_strategies: Vec<CrashStrategyResult>,
    pub mines_uniformity: Option<MinesUniformity>,
    /// true si TODOS los RTPs observados son < 1.01 — saneamiento básico:
    /// ningún juego debería regalar dinero de forma sistemática.
    pub house_edge_holds: bool,
}

fn finalize(game: &str, rounds: u64, wagered: u64, returned: u64, wins: u64) -> GameStats {
    GameStats {
        game: game.to_string(),
        rounds,
        total_wagered: wagered,
        total_returned: returned,
        rtp: if wagered > 0 {
            returned as f64 / wagered as f64
        } else {
            0.0
        },
        win_rate_pct: if rounds > 0 {
            wins as f64 / rounds as f64 * 100.0
        } else {
            0.0
        },
    }
}

/// Corre el self-play completo. `rounds` por juego (default 2000).
pub fn run(rounds: u64, seed_label: &str) -> SelfPlayReport {
    let rounds = rounds.clamp(100, 100_000);
    let _ = seed_label; // el seed efectivo es fijo (determinismo del reporte)
    let mut games = Vec::new();

    // ── Dice: pick Under target=50 (win chance 50%, payout ~1.98x) ──
    {
        let pick = dice::DicePick {
            kind: dice::DiceKind::Under,
            target: 50,
        };
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng("dice", i);
            let res = dice::play(&mut r, BET, &pick);
            wagered += res.bet;
            returned += res.win;
            if res.win > 0 {
                wins += 1;
            }
        }
        games.push(finalize("dice", rounds, wagered, returned, wins));
    }

    // ── Roulette: apuesta simple Red (paga 1:1) ──
    {
        let bets = vec![roulette::PlacedBet {
            bet: roulette::RouletteBet::Red,
            amount: BET,
        }];
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng("roulette", i);
            let res = roulette::spin(&mut r, &bets);
            wagered += res.total_bet;
            returned += res.total_return;
            if res.total_return > res.total_bet {
                wins += 1;
            }
        }
        games.push(finalize("roulette_red", rounds, wagered, returned, wins));
    }

    // ── Plinko: las 3 variantes de riesgo ──
    for (name, risk) in [
        ("plinko_low", plinko::PlinkoRisk::Low),
        ("plinko_medium", plinko::PlinkoRisk::Medium),
        ("plinko_high", plinko::PlinkoRisk::High),
    ] {
        let pick = plinko::PlinkoPick { risk };
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng(name, i);
            let res = plinko::play(&mut r, BET, &pick);
            wagered += res.bet;
            returned += res.win;
            if res.win > 0 {
                wins += 1;
            }
        }
        games.push(finalize(name, rounds, wagered, returned, wins));
    }

    // ── Baccarat: apuesta Player (comisión estándar del engine) ──
    {
        let bets = vec![baccarat::BaccaratBet {
            kind: baccarat::BaccaratBetKind::Player,
            amount: BET,
        }];
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng("baccarat", i);
            let res = baccarat::play(&mut r, &bets);
            wagered += res.total_bet;
            returned += res.total_return;
            if res.total_return > res.total_bet {
                wins += 1;
            }
        }
        games.push(finalize("baccarat_player", rounds, wagered, returned, wins));
    }

    // ── Slots: config clásica default ──
    {
        let cfg = slots::SlotsConfig::default_classic();
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng("slots", i);
            let res = slots::spin(&cfg, &mut r, BET);
            wagered += res.bet;
            returned += res.total_win;
            if res.total_win > 0 {
                wins += 1;
            }
        }
        games.push(finalize("slots_classic", rounds, wagered, returned, wins));
    }

    // ── Crash: torneo de estrategias de cashout (centi-mult) ──
    let cfg = crash::CrashConfig::default();
    let mut crash_strategies = Vec::new();
    for cashout in [150u64, 200, 300, 500, 1_000, cfg.max_cashout] {
        let (mut wagered, mut returned, mut wins) = (0u64, 0u64, 0u64);
        for i in 0..rounds {
            let mut r = sim_rng("crash", i);
            let res = crash::play(&cfg, &mut r, BET, Some(cashout));
            wagered += res.bet;
            let ret = match &res.outcome {
                crash::CrashOutcome::CashedOut { win, .. } => *win,
                crash::CrashOutcome::Busted { .. } => 0,
            };
            returned += ret;
            if ret > 0 {
                wins += 1;
            }
        }
        crash_strategies.push(CrashStrategyResult {
            cashout_centimult: cashout,
            cashout_mult: cashout as f64 / 100.0,
            rtp: if wagered > 0 {
                returned as f64 / wagered as f64
            } else {
                0.0
            },
            win_rate_pct: if rounds > 0 {
                wins as f64 / rounds as f64 * 100.0
            } else {
                0.0
            },
        });
        // El crash base (sin estrategia) también va a games con cashout
        // "nunca retirar" = RTP 0 — se reporta solo vía estrategias.
    }
    // RTP agregado del crash = promedio de estrategias (mismo outcome
    // de crash_point; difiere solo el cashout).
    if !crash_strategies.is_empty() {
        let avg_rtp =
            crash_strategies.iter().map(|s| s.rtp).sum::<f64>() / crash_strategies.len() as f64;
        games.push(GameStats {
            game: "crash_strategies_avg".to_string(),
            rounds: rounds * crash_strategies.len() as u64,
            total_wagered: BET * rounds * crash_strategies.len() as u64,
            total_returned: 0, // agregado por estrategia — ver crash_strategies
            rtp: avg_rtp,
            win_rate_pct: 0.0,
        });
    }

    // ── Mines: uniformidad del layout (tasa de mina por casilla) ──
    let mines_report = {
        let mines_count = 3u32;
        let per_tile = (rounds / 25).max(1);
        let mut hits = vec![0u64; 25];
        let mut total_hits = 0u64;
        let total_trials = per_tile * 25;
        for tile in 0..25u32 {
            for j in 0..per_tile {
                let mut r = sim_rng("mines", tile as u64 * 1_000_000 + j);
                let pick = mines::MinesPick {
                    mines: mines_count,
                    revealed: vec![],
                    action: "reveal".to_string(),
                    tile: Some(tile),
                };
                let res = mines::play(&mut r, BET, &pick);
                if res.is_mine {
                    hits[tile as usize] += 1;
                    total_hits += 1;
                }
            }
        }
        let empirical = total_hits as f64 / total_trials as f64;
        let theoretical = mines_count as f64 / 25.0;
        let max_dev = hits
            .iter()
            .map(|h| (*h as f64 / per_tile as f64 - theoretical).abs())
            .fold(0.0f64, f64::max);
        Some(MinesUniformity {
            game: "mines_uniformity".to_string(),
            mines: mines_count,
            rounds_per_tile: per_tile,
            empirical_mine_rate: empirical,
            theoretical_mine_rate: theoretical,
            max_tile_deviation: max_dev,
        })
    };

    // Sanity: ningún juego debería tener RTP sistemáticamente > 1.
    // Margen 1% por varianza del sample.
    let house_edge_holds = games.iter().all(|g| g.rtp < 1.01)
        && crash_strategies.iter().all(|s| s.rtp < 1.01);

    SelfPlayReport {
        server_seed: "selfplay-v1".to_string(),
        rounds_per_game: rounds,
        games,
        crash_strategies,
        mines_uniformity: mines_report,
        house_edge_holds,
    }
}
