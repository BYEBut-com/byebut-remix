//! Self-play con política aprendida — bandido UCB1 por juego.
//!
//! Para juegos de azar puros no existe "habilidad" que un agente pueda
//! explotar: el edge de la casa es matemático. Lo que SÍ se puede
//! aprender es qué parametrización de estrategia maximiza el retorno
//! esperado — cashout óptimo en crash, target en dice, riesgo en
//! plinko, cantidad de minas + cuántas fichas destapar en mines.
//!
//! UCB1 (Upper Confidence Bound) por juego: cada brazo es una
//! estrategia, el reward es el neto medio por ronda (returned - bet).
//! La política se persiste en JSON y hace warm-start en cada /learn —
//! el sistema mejora con más datos en vez de reiniciar.
//!
//! Honestidad: para la mayoría de los juegos los brazos tienen EV
//! teóricamente idéntico (ruleta: todas las apuestas simples) o casi
//! (baccarat banker vs player). El bandido converge a "todos
//! iguales" o al mínimo edge — que ES la respuesta correcta:
//! no hay estrategia que venza al casino, y el sistema lo demuestra
//! midiendo en vez de afirmarlo.

use rand::seq::SliceRandom;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use super::games::{baccarat, crash, dice, mines, plinko, roulette, slots};
use super::rng;
use super::self_play::{sim_rng, BET, SELF_PLAY_SEED};

/// Un brazo de estrategia dentro de un juego.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "g", rename_all = "snake_case")]
pub enum Arm {
    /// kind + target (2-98). EV varía por la tabla de payouts del engine.
    Dice { kind: dice::DiceKind, target: u32 },
    /// Tipo de apuesta roulette (todas pagan distinto, EV casi igual).
    Roulette { bet: roulette::RouletteBet },
    /// Variante de riesgo del plinko (3 payouts tables distintas).
    Plinko { risk: plinko::PlinkoRisk },
    /// Player/Banker/Tie — banker tiene comisión, EVs distintos.
    Baccarat { kind: baccarat::BaccaratBetKind },
    /// Cashout fijo en centi-multiplicador (150=1.5x ... 5000=50x).
    Crash { cashout_centimult: u64 },
    /// Minas configuradas + cuántas fichas seguras destapar antes de cobrar.
    Mines { mines: u32, cashout_after: u32 },
    /// Slots con la config clásica (sin dimensión estratégica).
    Slots,
}

impl Arm {
    /// Id compacto y estable para logs/persistencia.
    pub fn id(&self) -> String {
        match self {
            Arm::Dice { kind, target } => format!("dice:{kind:?}:{target}"),
            Arm::Roulette { bet } => format!("roulette:{bet:?}"),
            Arm::Plinko { risk } => format!("plinko:{risk:?}"),
            Arm::Baccarat { kind } => format!("baccarat:{kind:?}"),
            Arm::Crash { cashout_centimult } => format!("crash:{cashout_centimult}"),
            Arm::Mines { mines, cashout_after } => format!("mines:{mines}:{cashout_after}"),
            Arm::Slots => "slots".to_string(),
        }
    }
}

/// Estadísticas de un brazo: pulls y reward acumulado (neto por ronda).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ArmStats {
    pub pulls: u64,
    pub reward_sum: f64,
}

impl ArmStats {
    fn mean(&self) -> f64 {
        if self.pulls == 0 {
            0.0
        } else {
            self.reward_sum / self.pulls as f64
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArmEntry {
    pub arm: Arm,
    pub stats: ArmStats,
}

/// Política aprendida de un juego: brazos + stats UCB1.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GamePolicy {
    pub arms: Vec<ArmEntry>,
}

/// Política global persistida.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearnedPolicy {
    pub version: u32,
    /// Semilla monótona — los streams RNG nunca se repiten entre learns.
    pub next_seed: u64,
    pub updated_at: String,
    pub games: HashMap<String, GamePolicy>,
}

impl Default for LearnedPolicy {
    fn default() -> Self {
        Self {
            version: 1,
            next_seed: 1_000_000,
            updated_at: String::new(),
            games: HashMap::new(),
        }
    }
}

/// Juegos con dimensión estratégica real (slots queda fuera: 1 solo
/// brazo, no hay nada que aprender — se cubre en el reporte Monte Carlo).
const LEARN_GAMES: &[&str] = &["dice", "roulette", "plinko", "baccarat", "crash", "mines"];

/// Brazo del space de estrategias por juego.
fn arms_for(game: &str) -> Vec<Arm> {
    match game {
        "dice" => [dice::DiceKind::Under, dice::DiceKind::Over]
            .into_iter()
            .flat_map(|kind| {
                [10u32, 25, 50, 75, 90]
                    .into_iter()
                    .map(move |target| Arm::Dice { kind, target })
            })
            .collect(),
        "roulette" => [
            roulette::RouletteBet::Red,
            roulette::RouletteBet::Black,
            roulette::RouletteBet::Even,
            roulette::RouletteBet::Odd,
            roulette::RouletteBet::Low,
            roulette::RouletteBet::High,
            roulette::RouletteBet::Dozen { dozen: 1 },
            roulette::RouletteBet::Column { column: 1 },
        ]
        .into_iter()
        .map(|bet| Arm::Roulette { bet })
        .collect(),
        "plinko" => [
            plinko::PlinkoRisk::Low,
            plinko::PlinkoRisk::Medium,
            plinko::PlinkoRisk::High,
        ]
        .into_iter()
        .map(|risk| Arm::Plinko { risk })
        .collect(),
        "baccarat" => [
            baccarat::BaccaratBetKind::Player,
            baccarat::BaccaratBetKind::Banker,
            baccarat::BaccaratBetKind::Tie,
        ]
        .into_iter()
        .map(|kind| Arm::Baccarat { kind })
        .collect(),
        "crash" => [150u64, 200, 300, 500, 1_000, 2_000, 5_000]
            .into_iter()
            .map(|cashout_centimult| Arm::Crash { cashout_centimult })
            .collect(),
        "mines" => [1u32, 3, 10]
            .into_iter()
            .flat_map(|mines| {
                [1u32, 2, 4]
                    .into_iter()
                    .map(move |cashout_after| Arm::Mines { mines, cashout_after })
            })
            .collect(),
        _ => Vec::new(),
    }
}

fn policy_path() -> PathBuf {
    std::env::var("BYEBUT_CASINO_SELFPLAY_POLICY_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("reports/casino-self-play-policy.json"))
}

fn load_policy(path: &Path) -> LearnedPolicy {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_policy(path: &Path, policy: &LearnedPolicy) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    std::fs::write(
        path,
        serde_json::to_string_pretty(policy).unwrap_or_default(),
    )
}

// ── Simulación de un brazo ──────────────────────────────────────────

fn field_rng(arm_id: &str, seed: u64) -> ChaCha20Rng {
    rng::game_rng(SELF_PLAY_SEED, &format!("mines|{arm_id}|{seed}"), 0)
}

/// Una ronda completa de mines bajo la política "revelar `cashout_after`
/// fichas seguras (orden aleatorio) y cobrar". El layout se re-deriva
/// del nonce en cada play() — hay que recrear el MISMO rng por paso.
fn mines_episode(mines_count: u32, cashout_after: u32, seed: u64) -> f64 {
    let arm_id = format!("mines:{mines_count}:{cashout_after}");
    // Orden de tiles desde un rng "chooser" distinto (no consume el del layout).
    let mut chooser = rng::game_rng(
        SELF_PLAY_SEED,
        &format!("mines-tiles|{arm_id}|{seed}"),
        1,
    );
    let mut order: Vec<u32> = (0..25).collect();
    order.shuffle(&mut chooser);

    let mut revealed: Vec<u32> = Vec::with_capacity(cashout_after as usize);
    for step in 0..cashout_after {
        let t = order[step as usize];
        let mut r = field_rng(&arm_id, seed);
        let pick = mines::MinesPick {
            mines: mines_count,
            revealed: revealed.clone(),
            action: "reveal".to_string(),
            tile: Some(t),
        };
        let res = mines::play(&mut r, BET, &pick);
        if res.bust || res.is_mine {
            return -(BET as f64);
        }
        revealed.push(t);
    }
    // Cobrar el multiplicador acumulado.
    let mut r = field_rng(&arm_id, seed);
    let pick = mines::MinesPick {
        mines: mines_count,
        revealed,
        action: "cashout".to_string(),
        tile: None,
    };
    let res = mines::play(&mut r, BET, &pick);
    res.win as f64 - res.bet as f64
}

/// Juega UNA ronda con el brazo dado. Devuelve neto (returned - bet).
/// `seed` identifica la ronda (único por pull/round) — los streams son
/// deterministas y no se repiten entre pulls.
fn play_arm_round(game: &str, arm: &Arm, seed: u64) -> f64 {
    let _ = game;
    match arm {
        Arm::Dice { kind, target } => {
            let pick = dice::DicePick {
                kind: *kind,
                target: *target,
            };
            let mut r = sim_rng(&format!("learn-dice-{}", arm.id()), seed);
            let res = dice::play(&mut r, BET, &pick);
            res.win as f64 - res.bet as f64
        }
        Arm::Roulette { bet } => {
            let bets = vec![roulette::PlacedBet {
                bet: bet.clone(),
                amount: BET,
            }];
            let mut r = sim_rng(&format!("learn-roulette-{}", arm.id()), seed);
            let res = roulette::spin(&mut r, &bets);
            res.total_return as f64 - res.total_bet as f64
        }
        Arm::Plinko { risk } => {
            let pick = plinko::PlinkoPick { risk: *risk };
            let mut r = sim_rng(&format!("learn-plinko-{}", arm.id()), seed);
            let res = plinko::play(&mut r, BET, &pick);
            res.win as f64 - res.bet as f64
        }
        Arm::Baccarat { kind } => {
            let bets = vec![baccarat::BaccaratBet {
                kind: *kind,
                amount: BET,
            }];
            let mut r = sim_rng(&format!("learn-baccarat-{}", arm.id()), seed);
            let res = baccarat::play(&mut r, &bets);
            res.total_return as f64 - res.total_bet as f64
        }
        Arm::Crash { cashout_centimult } => {
            let cfg = crash::CrashConfig::default();
            let mut r = sim_rng(&format!("learn-crash-{}", arm.id()), seed);
            let res = crash::play(&cfg, &mut r, BET, Some(*cashout_centimult));
            let ret = match &res.outcome {
                crash::CrashOutcome::CashedOut { win, .. } => *win,
                crash::CrashOutcome::Busted { .. } => 0,
            };
            ret as f64 - res.bet as f64
        }
        Arm::Mines { mines, cashout_after } => {
            mines_episode(*mines, *cashout_after, seed)
        }
        Arm::Slots => {
            let cfg = slots::SlotsConfig::default_classic();
            let mut r = sim_rng("learn-slots", seed);
            let res = slots::spin(&cfg, &mut r, BET);
            res.total_win as f64 - res.bet as f64
        }
    }
}

/// Juega `rounds` rondas del brazo y devuelve el neto medio por ronda.
fn play_arm_pull(game: &str, arm: &Arm, seed_base: u64, rounds: u64) -> f64 {
    let mut total = 0.0;
    for i in 0..rounds {
        total += play_arm_round(game, arm, seed_base + i);
    }
    total / rounds as f64
}

// ── Bandidos UCB1 ───────────────────────────────────────────────────

/// Mínimo de pulls por brazo antes de confiar en su media. Un pull =
/// `rounds_per_pull` rondas; para juegos de alta varianza (baccarat,
/// crash) una sola ventana puede dar una media basura (ej. -41.5 en
/// banker por 20 rondas malas) y UCB1 condenaría al brazo para siempre.
const MIN_INIT_PULLS: u64 = 5;

/// Selección UCB1: brazos bajo el mínimo de exploración primero (el de
/// menos pulls); después max mean + sqrt(2 ln N / n_i).
fn ucb1_pick(entries: &[ArmEntry], total_pulls: u64) -> usize {
    if let Some((i, _)) = entries
        .iter()
        .enumerate()
        .filter(|(_, e)| e.stats.pulls < MIN_INIT_PULLS)
        .min_by_key(|(_, e)| e.stats.pulls)
    {
        return i;
    }
    let ln_n = (total_pulls.max(2) as f64).ln();
    let mut best = 0usize;
    let mut best_score = f64::NEG_INFINITY;
    for (i, e) in entries.iter().enumerate() {
        let n = e.stats.pulls as f64;
        let score = e.stats.mean() + (2.0 * ln_n / n).sqrt();
        if score > best_score {
            best_score = score;
            best = i;
        }
    }
    best
}

/// Resultado del aprendizaje por juego.
#[derive(Debug, Serialize)]
pub struct GameLearnResult {
    pub game: String,
    pub arms: usize,
    pub pulls_this_run: u64,
    /// Top-3 brazos por reward medio (neto por ronda).
    pub top_arms: Vec<ArmRank>,
    /// Reward medio del mejor brazo vs el peor — dispersión del space.
    pub spread: f64,
}

#[derive(Debug, Serialize)]
pub struct ArmRank {
    pub arm: Arm,
    pub pulls: u64,
    pub mean_net_per_round: f64,
}

#[derive(Debug, Serialize)]
pub struct LearnReport {
    pub pulls_per_game: u64,
    pub rounds_per_pull: u64,
    pub games: Vec<GameLearnResult>,
    pub policy_path: String,
}

/// Corre el aprendizaje UCB1 sobre todos los juegos con estrategia.
/// `pulls` = pulls por juego en ESTA corrida; `rounds_per_pull` =
/// rondas promediadas por pull (más rondas = menos varianza, menos pulls
/// efectivos por unidad de cómputo).
pub fn learn(pulls: u64, rounds_per_pull: u64) -> LearnReport {
    let pulls = pulls.clamp(10, 5_000);
    let rounds_per_pull = rounds_per_pull.clamp(1, 500);
    let path = policy_path();
    let mut policy = load_policy(&path);
    let mut results = Vec::new();

    for game in LEARN_GAMES {
        // Si el space de brazos cambió (deploy nuevo), re-inicializar ese juego.
        let expected = arms_for(game);
        let needs_init = policy
            .games
            .get(*game)
            .map(|gp| {
                gp.arms.len() != expected.len()
                    || gp
                        .arms
                        .iter()
                        .zip(expected.iter())
                        .any(|(e, a)| e.arm.id() != a.id())
            })
            .unwrap_or(true);
        if needs_init {
            policy.games.insert(
                game.to_string(),
                GamePolicy {
                    arms: expected
                        .iter()
                        .cloned()
                        .map(|arm| ArmEntry {
                            arm,
                            stats: ArmStats::default(),
                        })
                        .collect(),
                },
            );
        }
        let gp = policy.games.get_mut(*game).expect("policy just initialized");
        for _ in 0..pulls {
            let total_now: u64 = gp.arms.iter().map(|e| e.stats.pulls).sum();
            let idx = ucb1_pick(&gp.arms, total_now);
            // Cada pull consume `rounds_per_pull` semillas consecutivas —
            // avanzar el contador completo para que las ventanas de
            // rondas NUNCA se solapen entre pulls (si no, el bandido
            // "memoriza" outcomes repetidos en vez de explorar).
            let seed = policy.next_seed;
            policy.next_seed += rounds_per_pull;
            let mean_net = play_arm_pull(game, &gp.arms[idx].arm, seed, rounds_per_pull);
            gp.arms[idx].stats.pulls += 1;
            gp.arms[idx].stats.reward_sum += mean_net;
        }

        let mut ranked: Vec<&ArmEntry> = gp.arms.iter().collect();
        ranked.sort_by(|a, b| {
            b.stats
                .mean()
                .partial_cmp(&a.stats.mean())
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let top_arms = ranked
            .iter()
            .take(3)
            .map(|e| ArmRank {
                arm: e.arm.clone(),
                pulls: e.stats.pulls,
                mean_net_per_round: e.stats.mean(),
            })
            .collect();
        let spread = if let (Some(best), Some(worst)) = (ranked.first(), ranked.last()) {
            best.stats.mean() - worst.stats.mean()
        } else {
            0.0
        };
        results.push(GameLearnResult {
            game: game.to_string(),
            arms: gp.arms.len(),
            pulls_this_run: pulls,
            top_arms,
            spread,
        });
    }

    policy.updated_at = now_unix();
    let _ = save_policy(&path, &policy);

    LearnReport {
        pulls_per_game: pulls,
        rounds_per_pull,
        games: results,
        policy_path: path.display().to_string(),
    }
}

/// Devuelve la política persistida (o vacía si nunca corrió learn).
pub fn current_policy() -> LearnedPolicy {
    load_policy(&policy_path())
}

fn now_unix() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}
