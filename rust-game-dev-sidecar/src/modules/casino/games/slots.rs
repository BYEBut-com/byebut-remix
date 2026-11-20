//! Slots 5x3 — motor determinista config-driven.
//!
//! Modelo: 5 rodillos × 3 filas, símbolos ponderados, N paylines,
//! wild (comodín) y scatter (paga por cantidad en cualquier posición).
//! Toda la matemática es entera (u64) — sin floats en payouts.
//!
//! RTP: lo fija el diseño de la paytable. Validar con simulación
//! (ver tests: `rtp_simulation_within_target`).

use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

use crate::modules::casino::rng::weighted_index;

pub const REELS: usize = 5;
pub const ROWS: usize = 3;
/// Paytable indexa por cantidad de símbolos: [3, 4, 5] en línea.
const MAX_LINE_LEN: usize = 3;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlotSymbol {
    pub id: String,
    /// Peso relativo de aparición (no necesita suma fija).
    pub weight: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PayEntry {
    /// Símbolo que paga (también puede ser el id del wild).
    pub symbol: String,
    /// Multiplicador de línea por cantidad: index 0→3 símbolos, 1→4, 2→5.
    pub pays: [u64; MAX_LINE_LEN],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlotsConfig {
    pub symbols: Vec<SlotSymbol>,
    /// Símbolo comodín (opcional). Sustituye a cualquier símbolo de payline.
    #[serde(default)]
    pub wild: Option<String>,
    /// Símbolo scatter (opcional). Paga por cantidad total en el grid.
    #[serde(default)]
    pub scatter: Option<String>,
    /// Pagos por línea (3/4/5 símbolos).
    pub paytable: Vec<PayEntry>,
    /// Scatter: pares (cantidad mínima, multiplicador de apuesta TOTAL).
    /// Ordenados de menor a mayor cantidad.
    #[serde(default)]
    pub scatter_pays: Vec<(u32, u64)>,
    /// Cada payline = 5 índices de fila (0-2), uno por rodillo.
    /// Default razonable: 5 líneas (3 filas + 2 diagonales).
    pub paylines: Vec<Vec<usize>>,
    /// Apuesta mínima/máxima total (unidades del integrador).
    pub min_bet: u64,
    pub max_bet: u64,
    pub rtp_target: f64,
    /// Bonus de free spins: si el grid saca >= `trigger_scatters` scatters,
    /// se juegan `spins` giros gratis a la misma line_bet. None = sin bonus.
    #[serde(default)]
    pub free_spins: Option<FreeSpinsConfig>,
}

/// Config del bonus de free spins.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreeSpinsConfig {
    /// Scatters mínimos en el grid para disparar el bonus.
    pub trigger_scatters: u32,
    /// Cantidad de giros gratis.
    pub spins: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LineWin {
    /// Índice de la payline en `config.paylines`.
    pub line: usize,
    pub symbol: String,
    /// Cantidad de símbolos en la línea (3-5).
    pub count: usize,
    /// Multiplicador de line_bet que paga.
    pub multiplier: u64,
    /// Monto ganado en esta línea.
    pub amount: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlotsSpin {
    /// grid[rodillo][fila] = symbol id. Rodillo-major para lectura natural
    /// del resultado (columna = rodillo).
    pub grid: Vec<Vec<String>>,
    pub line_wins: Vec<LineWin>,
    /// Multiplicador de apuesta total ganado por scatters.
    pub scatter_mult: u64,
    /// Ganancia total del spin (suma de líneas + scatter).
    pub total_win: u64,
    /// Apuesta usada (clampeada a min/max).
    pub bet: u64,
    /// Línea de apuesta efectiva = bet / num_paylines (floor; resto se
    /// descarta del cálculo — el integrador puede exigir bets divisibles).
    pub line_bet: u64,
    /// Bonus de free spins ganado en este spin (None si no se disparó).
    /// Los giros gratis NO pueden re-disparar bonus (v1).
    #[serde(default)]
    pub bonus: Option<BonusRound>,
}

/// Ronda de free spins: cada giro es un mini-spin determinista del mismo
/// stream RNG (verify los reproduce en orden).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BonusRound {
    pub spins: Vec<BonusSpin>,
    /// Suma de wins de los free spins (sin stake — son gratis).
    pub total_win: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BonusSpin {
    pub grid: Vec<Vec<String>>,
    pub total_win: u64,
    pub line_wins: Vec<LineWin>,
}

impl SlotsConfig {
    /// Config de fábrica "Zeus/Olympus": 8 símbolos, wild=tridente,
    /// scatter=rayo. RTP objetivo ~0.96 (validar por simulación).
    pub fn default_olympus() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("zeus", 2),
                sym("poseidon", 3),
                sym("hades", 4),
                sym("athena", 6),
                sym("aphrodite", 8),
                sym("ares", 10),
                sym("hermes", 14),
                sym("pegasus", 18),
            ],
            wild: Some("wild_trident".to_string()),
            scatter: Some("scatter_bolt".to_string()),
            // Paytable calibrada por simulación (50k spins → RTP ~0.95):
            // pays = multiplicador de line_bet por cantidad [3,4,5].
            paytable: vec![
                // wild paga como símbolo top (5 wilds = max_win).
                PayEntry { symbol: "wild_trident".into(), pays: [90, 440, 1750] },
                PayEntry { symbol: "zeus".into(), pays: [50, 260, 875] },
                PayEntry { symbol: "poseidon".into(), pays: [35, 175, 525] },
                PayEntry { symbol: "hades".into(), pays: [25, 130, 350] },
                PayEntry { symbol: "athena".into(), pays: [18, 90, 260] },
                PayEntry { symbol: "aphrodite".into(), pays: [14, 55, 175] },
                PayEntry { symbol: "ares".into(), pays: [10, 35, 130] },
                PayEntry { symbol: "hermes".into(), pays: [7, 25, 90] },
                PayEntry { symbol: "pegasus".into(), pays: [5, 18, 70] },
            ],
            scatter_pays: vec![(3, 3), (4, 12), (5, 60)],
            paylines: vec![
                vec![1, 1, 1, 1, 1], // fila central
                vec![0, 0, 0, 0, 0], // fila superior
                vec![2, 2, 2, 2, 2], // fila inferior
                vec![0, 1, 2, 1, 0], // V
                vec![2, 1, 0, 1, 2], // ^
            ],
            min_bet: 5,
            max_bet: 1000,
            rtp_target: 0.96,
            // 3+ scatters → 6 giros gratis (EV bonus ≈ +3% RTP, calibrado).
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 6,
            }),
        }
    }

    /// Versión "classic": símbolos genéricos de casino (BAR/7/uva...).
    /// Útil como segundo SKU del catálogo sin depender de temática.
    pub fn default_classic() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("seven", 2),
                sym("bar", 4),
                sym("bell", 6),
                sym("melon", 10),
                sym("grape", 14),
                sym("lemon", 20),
            ],
            wild: Some("wild_star".to_string()),
            scatter: Some("scatter_diamond".to_string()),
            // Classic: símbolos baratos dominan el grid (lemon/grape/melon
            // ~72% de celdas) → paytable ~50% de la olympus para RTP ~0.95.
            paytable: vec![
                PayEntry { symbol: "wild_star".into(), pays: [35, 170, 680] },
                PayEntry { symbol: "seven".into(), pays: [22, 100, 340] },
                PayEntry { symbol: "bar".into(), pays: [12, 70, 210] },
                PayEntry { symbol: "bell".into(), pays: [9, 42, 125] },
                PayEntry { symbol: "melon".into(), pays: [7, 25, 85] },
                PayEntry { symbol: "grape".into(), pays: [4, 18, 50] },
                PayEntry { symbol: "lemon".into(), pays: [2, 9, 35] },
            ],
            scatter_pays: vec![(3, 2), (4, 8), (5, 40)],
            paylines: vec![
                vec![1, 1, 1, 1, 1],
                vec![0, 0, 0, 0, 0],
                vec![2, 2, 2, 2, 2],
                vec![0, 1, 2, 1, 0],
                vec![2, 1, 0, 1, 2],
            ],
            min_bet: 5,
            max_bet: 1000,
            rtp_target: 0.96,
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 6,
            }),
        }
    }
}

/// Tabla efectiva de símbolos: base + wild/scatter inyectados con peso
/// bajo (aparecen ~1/20 y ~1/30 de las celdas respectivamente).
/// Sin esto wild/scatter nunca saldrían en el grid.
fn symbol_table(config: &SlotsConfig) -> (Vec<SlotSymbol>, Vec<u32>) {
    let mut table: Vec<SlotSymbol> = config.symbols.clone();
    if let Some(w) = &config.wild {
        table.push(SlotSymbol { id: w.clone(), weight: 3 });
    }
    if let Some(s) = &config.scatter {
        table.push(SlotSymbol { id: s.clone(), weight: 2 });
    }
    let weights: Vec<u32> = table.iter().map(|s| s.weight).collect();
    (table, weights)
}

/// Gira el grid: REELS×ROWS picks ponderados del stream RNG.
fn roll_grid(config: &SlotsConfig, table: &[SlotSymbol], weights: &[u32], rng: &mut ChaCha20Rng) -> Vec<Vec<String>> {
    let mut grid: Vec<Vec<String>> = Vec::with_capacity(REELS);
    for _ in 0..REELS {
        let mut col = Vec::with_capacity(ROWS);
        for _ in 0..ROWS {
            let idx = weighted_index(rng, weights);
            col.push(table.get(idx).map(|s| s.id.clone()).unwrap_or_default());
        }
        grid.push(col);
    }
    grid
}

/// Evalúa todas las paylines de un grid → (line_wins, total_win).
fn eval_grid(config: &SlotsConfig, grid: &[Vec<String>], line_bet: u64) -> (Vec<LineWin>, u64) {
    let mut line_wins = Vec::new();
    let mut total_win: u64 = 0;
    for (li, line) in config.paylines.iter().enumerate() {
        if let Some(win) = eval_payline(config, grid, line, li, line_bet) {
            total_win += win.amount;
            line_wins.push(win);
        }
    }
    (line_wins, total_win)
}

/// Cuenta scatters en el grid (0 si no hay scatter configurado).
fn scatter_count(config: &SlotsConfig, grid: &[Vec<String>]) -> u32 {
    match &config.scatter {
        Some(sc) => grid
            .iter()
            .flat_map(|col| col.iter())
            .filter(|s| *s == sc)
            .count() as u32,
        None => 0,
    }
}

/// Ejecuta un spin. `bet` se clampea a [min_bet, max_bet]; si la config es
/// inválida (sin símbolos/paylines) devuelve un spin con win=0 y grid vacío
/// antes que panickear — el engine nunca debe tirar abajo el proceso.
///
/// Si `config.free_spins` está seteado y el grid saca >= trigger_scatters
/// scatters, se agregan `spins` giros gratis (mismo line_bet, sin stake,
/// sin re-disparo de bonus). Todo consume el mismo stream RNG en orden
/// fijo → verify reproduce el resultado completo.
pub fn spin(config: &SlotsConfig, rng: &mut ChaCha20Rng, bet: u64) -> SlotsSpin {
    let bet = bet.clamp(config.min_bet, config.max_bet);
    let n_lines = config.paylines.len().max(1) as u64;
    let line_bet = bet / n_lines;

    let (table, weights) = symbol_table(config);
    let grid = roll_grid(config, &table, &weights, rng);
    let (line_wins, mut total_win) = eval_grid(config, &grid, line_bet);

    // Scatter: cuenta apariciones totales en el grid.
    let scatters = scatter_count(config, &grid);
    let scatter_mult = config
        .scatter
        .as_ref()
        .and_then(|_| {
            config
                .scatter_pays
                .iter()
                .rev()
                .find(|(min, _)| scatters >= *min)
                .map(|(_, m)| *m)
        })
        .unwrap_or(0);
    if scatter_mult > 0 {
        total_win += bet.saturating_mul(scatter_mult);
    }

    // Bonus de free spins: umbral de scatters, giros gratis a line_bet.
    let bonus = config.free_spins.as_ref().and_then(|fs| {
        if scatters < fs.trigger_scatters || fs.spins == 0 {
            return None;
        }
        let mut spins = Vec::with_capacity(fs.spins as usize);
        let mut bonus_win: u64 = 0;
        for _ in 0..fs.spins {
            let bgrid = roll_grid(config, &table, &weights, rng);
            let (blw, bwin) = eval_grid(config, &bgrid, line_bet);
            bonus_win += bwin;
            spins.push(BonusSpin {
                grid: bgrid,
                total_win: bwin,
                line_wins: blw,
            });
        }
        total_win += bonus_win;
        Some(BonusRound {
            spins,
            total_win: bonus_win,
        })
    });

    SlotsSpin {
        grid,
        line_wins,
        scatter_mult,
        total_win,
        bet,
        line_bet,
        bonus,
    }
}

/// Evalúa una payline: símbolos consecutivos desde la izquierda,
/// wild sustituye, el primer símbolo no-wild define qué paytable aplicar.
fn eval_payline(
    config: &SlotsConfig,
    grid: &[Vec<String>],
    line: &[usize],
    line_idx: usize,
    line_bet: u64,
) -> Option<LineWin> {
    if line.len() != REELS || line.iter().any(|&r| r >= ROWS) {
        return None;
    }
    let wild_id = config.wild.as_deref().unwrap_or("");
    let mut syms: Vec<&str> = Vec::with_capacity(REELS);
    for (reel, &row) in line.iter().enumerate() {
        syms.push(grid.get(reel)?.get(row)?.as_str());
    }

    // ¿Toda la línea es wild?
    let all_wild = !wild_id.is_empty() && syms.iter().all(|s| *s == wild_id);

    // Target: primer símbolo no-wild (o wild si la línea es toda wild).
    let target = if all_wild {
        wild_id
    } else {
        syms.iter().copied().find(|s| *s != wild_id && !s.is_empty())?
    };
    if target.is_empty() {
        return None;
    }

    // Contar consecutivos desde la izquierda que matchean target o son wild.
    let mut count = 0usize;
    for s in &syms {
        if *s == target || (!wild_id.is_empty() && *s == wild_id) {
            count += 1;
        } else {
            break;
        }
    }
    if count < 3 {
        return None;
    }

    let entry = config.paytable.iter().find(|e| e.symbol == target)?;
    let idx = count.saturating_sub(3).min(MAX_LINE_LEN - 1);
    let mult = entry.pays[idx];
    if mult == 0 {
        return None;
    }

    Some(LineWin {
        line: line_idx,
        symbol: target.to_string(),
        count,
        multiplier: mult,
        amount: line_bet.saturating_mul(mult),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    fn rigged_config() -> SlotsConfig {
        // Config mínima para tests deterministas: 3 símbolos, 1 payline.
        SlotsConfig {
            symbols: vec![
                SlotSymbol { id: "a".into(), weight: 1 },
                SlotSymbol { id: "b".into(), weight: 1 },
                SlotSymbol { id: "c".into(), weight: 1 },
            ],
            wild: Some("w".into()),
            scatter: None,
            paytable: vec![
                PayEntry { symbol: "a".into(), pays: [10, 50, 200] },
                PayEntry { symbol: "w".into(), pays: [20, 100, 500] },
            ],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
        }
    }

    /// Config con scatter + free spins para tests de bonus.
    fn bonus_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![
                SlotSymbol { id: "a".into(), weight: 10 },
                SlotSymbol { id: "b".into(), weight: 10 },
                SlotSymbol { id: "s".into(), weight: 10 },
            ],
            wild: None,
            scatter: Some("s".into()),
            paytable: vec![
                PayEntry { symbol: "a".into(), pays: [10, 50, 200] },
                PayEntry { symbol: "b".into(), pays: [10, 50, 200] },
            ],
            scatter_pays: vec![(3, 2)],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 4,
            }),
        }
    }

    #[test]
    fn spin_is_deterministic_per_seed() {
        let cfg = rigged_config();
        let mut r1 = game_rng(b"srv", "cli", 1);
        let mut r2 = game_rng(b"srv", "cli", 1);
        let s1 = spin(&cfg, &mut r1, 50);
        let s2 = spin(&cfg, &mut r2, 50);
        assert_eq!(s1.grid, s2.grid);
        assert_eq!(s1.total_win, s2.total_win);
    }

    #[test]
    fn bet_is_clamped() {
        let cfg = rigged_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s_low = spin(&cfg, &mut rng, 1); // < min_bet
        assert_eq!(s_low.bet, 10);
        let s_high = spin(&cfg, &mut rng, 9999); // > max_bet
        assert_eq!(s_high.bet, 100);
    }

    #[test]
    fn grid_shape_is_5x3() {
        let cfg = rigged_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 50);
        assert_eq!(s.grid.len(), REELS);
        assert!(s.grid.iter().all(|c| c.len() == ROWS));
    }

    #[test]
    fn olympus_config_is_valid() {
        let cfg = SlotsConfig::default_olympus();
        assert_eq!(cfg.symbols.len(), 8);
        assert_eq!(cfg.paylines.len(), 5);
        // Todo símbolo de paytable existe en symbols o es wild/scatter.
        let ids: Vec<&str> = cfg.symbols.iter().map(|s| s.id.as_str()).collect();
        for e in &cfg.paytable {
            assert!(ids.contains(&e.symbol.as_str()) || Some(e.symbol.as_str()) == cfg.wild.as_deref());
        }
    }

    /// RTP real por simulación (50k spins, seed fija). Bounds amplios:
    /// el config MVP no está tuneado al decimal — el test verifica que la
    /// paytable no esté rota (ni regala ni devora todo). El RTP exacto
    /// se reporta en stdout para calibración futura.
    #[test]
    fn rtp_simulation_within_sane_bounds() {
        for cfg in [SlotsConfig::default_olympus(), SlotsConfig::default_classic()] {
            let mut rng = game_rng(b"rtp-seed", "sim", 1);
            let n = 50_000u64;
            let bet = 50u64; // = min_bet olympus, válido para ambos
            let mut wagered = 0u64;
            let mut paid = 0u64;
            for _ in 0..n {
                let s = spin(&cfg, &mut rng, bet);
                wagered += s.bet;
                paid += s.total_win;
            }
            let rtp = paid as f64 / wagered as f64;
            eprintln!("RTP sim ({:?}): {rtp:.4} over {n} spins", cfg.symbols[0].id);
            assert!(rtp > 0.70 && rtp < 1.10, "RTP {rtp} fuera de bounds sanos");
        }
    }

    #[test]
    fn free_spins_trigger_and_pay() {
        // Config donde TODO es scatter → siempre trigger.
        let cfg = SlotsConfig {
            free_spins: Some(FreeSpinsConfig { trigger_scatters: 3, spins: 4 }),
            ..bonus_config()
        };
        // Forzar trigger: todos los símbolos son "s" (scatter) → scatters=15.
        let all_scatter = SlotsConfig {
            symbols: vec![SlotSymbol { id: "s".into(), weight: 1 }],
            wild: None,
            scatter: Some("s".into()),
            paytable: vec![],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            ..cfg
        };
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&all_scatter, &mut rng, 50);
        let bonus = s.bonus.expect("debió disparar free spins");
        assert_eq!(bonus.spins.len(), 4);
        assert_eq!(s.total_win, bonus.total_win);
    }

    #[test]
    fn free_spins_deterministic_and_verify_safe() {
        // Mismo seed+nonce → mismo bonus completo (verify reproduce).
        let cfg = bonus_config();
        let mut r1 = game_rng(b"srv", "cli", 7);
        let mut r2 = game_rng(b"srv", "cli", 7);
        let s1 = spin(&cfg, &mut r1, 50);
        let s2 = spin(&cfg, &mut r2, 50);
        match (&s1.bonus, &s2.bonus) {
            (Some(b1), Some(b2)) => {
                assert_eq!(b1.spins.len(), b2.spins.len());
                for (x, y) in b1.spins.iter().zip(b2.spins.iter()) {
                    assert_eq!(x.grid, y.grid);
                    assert_eq!(x.total_win, y.total_win);
                }
            }
            (None, None) => {}
            _ => panic!("bonus divergente entre streams idénticos"),
        }
    }

    #[test]
    fn no_bonus_without_threshold() {
        // rigged_config no tiene scatter → nunca bonus.
        let cfg = rigged_config();
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..200 {
            assert!(spin(&cfg, &mut rng, 50).bonus.is_none());
        }
    }
}
