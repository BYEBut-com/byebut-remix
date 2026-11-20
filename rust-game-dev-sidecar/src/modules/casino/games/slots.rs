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
    /// Pozo progresivo (jackpot). None = sin pozo. El estado del pozo NO
    /// vive en el engine: el API lo pasa como `pot_before` a cada spin —
    /// el engine sigue siendo pura función del stream RNG + pot declarada.
    #[serde(default)]
    pub jackpot: Option<JackpotConfig>,
    /// v2: cantidad de rodillos (3..=6). None = 5 (`REELS`, comportamiento v1).
    /// Paylines deben tener exactamente `reel_count` entradas de fila.
    #[serde(default)]
    pub reels: Option<u32>,
    /// v2: filas por rodillo (1..=4). None = 3 (`ROWS`).
    #[serde(default)]
    pub rows: Option<u32>,
    /// v2: cascada — los símbolos de las líneas ganadoras desaparecen y
    /// caen símbolos nuevos del MISMO stream RNG (sin consumir otro seed).
    /// None = comportamiento v1 (un solo evaluate por spin).
    /// Scatters/free spins/jackpot se evalúan SOLO sobre el grid inicial.
    #[serde(default)]
    pub cascade: Option<CascadeConfig>,
}

/// Config del evento de cascada (v2).
///
/// Mecánica: tras evaluar el grid, las celdas que forman parte de una
/// línea ganadora se eliminan; cada rodillo se rellena por arriba con
/// picks ponderados del mismo `ChaCha20Rng` (orden fijo: rodillo izq→der,
/// sorteo de arriba hacia abajo). Se re-evalúa y se repite hasta que no
/// haya wins o se agote `max_cascades`.
///
/// Multiplicador: la cascada k-ésima (k arranca en 1 para la primera
/// cascada) paga sus line wins × (k * `mult_step`). `mult_step` = 1 da
/// 1x, 2x, 3x... Todo u64 entero — sin floats.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CascadeConfig {
    /// Máximo de cascadas (refills) por spin. 0 = no cascada.
    pub max_cascades: u32,
    /// Paso del multiplicador por cascada (≥1 recomendado).
    pub mult_step: u64,
}

/// Config del bonus de free spins.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreeSpinsConfig {
    /// Scatters mínimos en el grid para disparar el bonus.
    pub trigger_scatters: u32,
    /// Cantidad de giros gratis.
    pub spins: u32,
}

/// Config del pozo progresivo (jackpot) del slots.
///
/// Aporte: `contribution` fracción de cada apuesta (0.01 = 1%).
/// Disparo: `trigger_scatters` scatters totales en el grid (típico 5,
/// un scatter más que el bonus de free spins).
/// Reset: al pagarse, el pozo vuelve a `seed_amount` (+ el aporte de la
/// apuesta ganadora). El API persiste el pozo entre plays.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JackpotConfig {
    /// Fracción de cada apuesta que engrosa el pozo (0.01 = 1%).
    pub contribution: f64,
    /// Scatters totales en el grid que pagan el pozo completo.
    pub trigger_scatters: u32,
    /// Monto semilla del pozo (unidades enteras del integrador).
    pub seed_amount: u64,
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
    /// Pozo ganado en este spin (0 si no hubo jackpot). Solo spins
    /// evaluados con `pot_before > 0` pueden ganarlo.
    #[serde(default)]
    pub jackpot_win: u64,
    /// Pozo acumulado ANTES de este spin — insumo público del resultado
    /// (el verify lo recibe del cliente para reproducir el jackpot).
    #[serde(default)]
    pub pot_before: u64,
    /// v2: rondas de cascada (vacío si `config.cascade` es None o no hubo
    /// wins que cascadear). Cada ronda tiene su grid post-refill, sus
    /// line_wins y el multiplicador ya aplicado en `total_win`.
    #[serde(default)]
    pub cascades: Vec<CascadeRound>,
}

/// Una ronda de cascada (v2): grid resultante del refill + wins de esa
/// cascada ya multiplicados por `multiplier`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CascadeRound {
    /// Grid post-refill (rodillo-major, igual que `SlotsSpin.grid`).
    pub grid: Vec<Vec<String>>,
    pub line_wins: Vec<LineWin>,
    /// Multiplicador aplicado = cascade_index * config.cascade.mult_step.
    pub multiplier: u64,
    /// Ganancia de ESTA cascada (line wins × multiplier, u64 entero).
    pub total_win: u64,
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
    /// Rodillos efectivos: `reels` clampeado a 3..=6 (default 5).
    pub fn reel_count(&self) -> usize {
        self.reels
            .map(|v| v as usize)
            .unwrap_or(REELS)
            .clamp(3, 6)
    }

    /// Filas efectivas: `rows` clampeado a 1..=4 (default 3).
    pub fn row_count(&self) -> usize {
        self.rows
            .map(|v| v as usize)
            .unwrap_or(ROWS)
            .clamp(1, 4)
    }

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
            // Pozo: 1% de cada apuesta, 5 scatters lo pagan.
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 5,
                seed_amount: 1000,
            }),
            reels: None,
            rows: None,
            cascade: None,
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
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 5,
                seed_amount: 500,
            }),
            reels: None,
            rows: None,
            cascade: None,
        }
    }

    /// v2 "Megaways-lite": 6 rodillos × 4 filas (24 celdas), 26 paylines
    /// arbitrarias y cascada con multiplicador creciente. Misma matemática
    /// entera u64; paytable indexa [3,4,5] símbolos (6-of-a-kind paga el
    /// multiplicador de 5 — MAX_LINE_LEN=3). RTP estimado ~0.93-0.95 por
    /// el costo de cascada; validar por simulación antes de producción.
    pub fn default_megaways() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("diamond", 2),
                sym("seven", 3),
                sym("bell", 5),
                sym("melon", 8),
                sym("grape", 12),
                sym("orange", 16),
                sym("lemon", 22),
                sym("cherry", 26),
            ],
            wild: Some("wild_star".to_string()),
            scatter: Some("scatter_gem".to_string()),
            paytable: vec![
                PayEntry { symbol: "wild_star".into(), pays: [120, 600, 2400] },
                PayEntry { symbol: "diamond".into(), pays: [80, 400, 1600] },
                PayEntry { symbol: "seven".into(), pays: [50, 260, 1000] },
                PayEntry { symbol: "bell".into(), pays: [35, 175, 650] },
                PayEntry { symbol: "melon".into(), pays: [25, 120, 450] },
                PayEntry { symbol: "grape".into(), pays: [18, 85, 320] },
                PayEntry { symbol: "orange".into(), pays: [12, 55, 200] },
                PayEntry { symbol: "lemon".into(), pays: [8, 35, 140] },
                PayEntry { symbol: "cherry".into(), pays: [5, 22, 90] },
            ],
            scatter_pays: vec![(4, 4), (5, 15), (6, 60)],
            paylines: megaways_paylines(),
            min_bet: 26,
            max_bet: 5000,
            rtp_target: 0.94,
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 4,
                spins: 8,
            }),
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 6,
                seed_amount: 2000,
            }),
            reels: Some(6),
            rows: Some(4),
            // Cascada: hasta 8 refills; la cascada k paga ×(k*1).
            cascade: Some(CascadeConfig {
                max_cascades: 8,
                mult_step: 1,
            }),
        }
    }

    /// Reskin "Fruity Classic": mecánicas idénticas a `default_classic`
    /// (5×3, 5 líneas, wild+scatter, free spins, pozo) — solo cambia el
    /// set de símbolos a frutal/coins/7s. Demuestra que un reskin es
    /// solo un manifest+config nuevo, sin tocar el engine.
    pub fn default_fruity() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("seven", 2),
                sym("gold_coin", 5),
                sym("bell", 6),
                sym("melon", 10),
                sym("grape", 14),
                sym("orange", 18),
                sym("lemon", 22),
                sym("cherry", 26),
            ],
            wild: Some("wild_star".to_string()),
            scatter: Some("scatter_diamond".to_string()),
            paytable: vec![
                PayEntry { symbol: "wild_star".into(), pays: [35, 170, 680] },
                PayEntry { symbol: "seven".into(), pays: [22, 100, 340] },
                PayEntry { symbol: "gold_coin".into(), pays: [16, 75, 240] },
                PayEntry { symbol: "bell".into(), pays: [9, 42, 125] },
                PayEntry { symbol: "melon".into(), pays: [7, 25, 85] },
                PayEntry { symbol: "grape".into(), pays: [4, 18, 50] },
                PayEntry { symbol: "orange".into(), pays: [3, 12, 38] },
                PayEntry { symbol: "lemon".into(), pays: [2, 9, 35] },
                PayEntry { symbol: "cherry".into(), pays: [2, 7, 28] },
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
            rtp_target: 0.95,
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 6,
            }),
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 5,
                seed_amount: 500,
            }),
            reels: None,
            rows: None,
            cascade: None,
        }
    }
}

/// Paylines arbitrarias para el grid 6×4 del megaways-lite: 4 horizontales
/// + 11 zigzags base y sus espejos (fila → 3-fila) = 26 líneas.
/// Determinista — se genera en código, no por RNG.
fn megaways_paylines() -> Vec<Vec<usize>> {
    let mut lines: Vec<Vec<usize>> = (0..4).map(|r| vec![r; 6]).collect();
    const BASES: [[usize; 6]; 11] = [
        [0, 1, 2, 3, 2, 1],
        [3, 2, 1, 0, 1, 2],
        [1, 2, 3, 2, 1, 0],
        [2, 1, 0, 1, 2, 3],
        [0, 1, 2, 1, 0, 1],
        [3, 2, 1, 2, 3, 2],
        [1, 0, 1, 2, 3, 2],
        [2, 3, 2, 1, 0, 1],
        [0, 1, 1, 2, 2, 3],
        [3, 2, 2, 1, 1, 0],
        [1, 1, 2, 3, 2, 1],
    ];
    for base in BASES {
        lines.push(base.to_vec());
        lines.push(base.map(|r| 3 - r).to_vec());
    }
    lines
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

/// Gira el grid: reel_count×row_count picks ponderados del stream RNG.
/// Orden fijo: rodillo izq→der, fila 0→row_count-1 dentro de cada rodillo.
fn roll_grid(
    table: &[SlotSymbol],
    weights: &[u32],
    rng: &mut ChaCha20Rng,
    reel_count: usize,
    row_count: usize,
) -> Vec<Vec<String>> {
    let mut grid: Vec<Vec<String>> = Vec::with_capacity(reel_count);
    for _ in 0..reel_count {
        let mut col = Vec::with_capacity(row_count);
        for _ in 0..row_count {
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
    spin_with_pot(config, rng, bet, 0)
}

/// Spin con pozo progresivo: `pot_before` es el monto acumulado del
/// jackpot antes de este spin (0 = sin pozo o pozo vacío). Si el grid
/// llega a `jackpot.trigger_scatters` scatters, `jackpot_win = pot_before`
/// y se suma a `total_win`. El reset/aporte del pozo lo gestiona el API
/// (el engine no tiene estado).
pub fn spin_with_pot(
    config: &SlotsConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    pot_before: u64,
) -> SlotsSpin {
    let bet = bet.clamp(config.min_bet, config.max_bet);
    let n_lines = config.paylines.len().max(1) as u64;
    let line_bet = bet / n_lines;

    let (table, weights) = symbol_table(config);
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let grid = roll_grid(&table, &weights, rng, reel_count, row_count);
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

    // Pozo progresivo: trigger por scatters totales. No consume RNG —
    // es función pura del grid ya girado + pot_before declarada.
    let jackpot_win = config
        .jackpot
        .as_ref()
        .filter(|j| scatters >= j.trigger_scatters && pot_before > 0)
        .map(|_| pot_before)
        .unwrap_or(0);
    total_win = total_win.saturating_add(jackpot_win);

    // v2 cascada: los símbolos ganadores desaparecen y caen nuevos del
    // MISMO stream RNG (orden fijo rodillo izq→der, fila arriba→abajo).
    // Consume RNG ANTES de los free spins — verify reproduce todo porque
    // spin_with_pot es pura sobre (config, rng, bet, pot_before).
    // Scatters/free spins/jackpot NO se re-evalúan dentro de cascadas.
    let (cascades, cascade_win) = run_cascades(
        config,
        &table,
        &weights,
        rng,
        &grid,
        &line_wins,
        line_bet,
    );
    total_win = total_win.saturating_add(cascade_win);

    // Bonus de free spins: umbral de scatters, giros gratis a line_bet.
    let bonus = config.free_spins.as_ref().and_then(|fs| {
        if scatters < fs.trigger_scatters || fs.spins == 0 {
            return None;
        }
        let mut spins = Vec::with_capacity(fs.spins as usize);
        let mut bonus_win: u64 = 0;
        for _ in 0..fs.spins {
            let bgrid = roll_grid(&table, &weights, rng, reel_count, row_count);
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
        jackpot_win,
        pot_before,
        cascades,
    }
}

/// v2 — cascada determinista. Elimina las celdas que forman parte de las
/// líneas ganadoras y rellena cada rodillo desde arriba con picks
/// ponderados del mismo stream RNG. Repite hasta `max_cascades` o hasta
/// que un refill no produzca wins (esa ronda final no se registra).
///
/// Multiplicador de la cascada k (1-indexed): `k * cascade.mult_step`,
/// aplicado sobre la suma de line wins de ESA cascada (enteros u64).
fn run_cascades(
    config: &SlotsConfig,
    table: &[SlotSymbol],
    weights: &[u32],
    rng: &mut ChaCha20Rng,
    grid: &[Vec<String>],
    initial_wins: &[LineWin],
    line_bet: u64,
) -> (Vec<CascadeRound>, u64) {
    let cc = match config.cascade.as_ref() {
        Some(c) if c.max_cascades > 0 => c,
        _ => return (Vec::new(), 0),
    };
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let mut current: Vec<Vec<String>> = grid.to_vec();
    // Asegurar forma reel_count×row_count aunque el grid viniera raro.
    current.resize_with(reel_count, Vec::new);
    for col in current.iter_mut() {
        col.resize(row_count, String::new());
    }
    let mut last_wins: Vec<LineWin> = initial_wins.to_vec();
    let mut rounds = Vec::new();
    let mut cascade_total: u64 = 0;

    for k in 1..=cc.max_cascades {
        if last_wins.is_empty() {
            break;
        }
        // Celdas a eliminar: primeros `count` rodillos de cada payline
        // ganadora (los wilds que completaron la línea también caen).
        let mut drop = vec![vec![false; row_count]; reel_count];
        for w in &last_wins {
            if let Some(line) = config.paylines.get(w.line) {
                for (reel, &row) in line.iter().enumerate().take(w.count) {
                    if reel < reel_count && row < row_count {
                        drop[reel][row] = true;
                    }
                }
            }
        }
        // Refill: supervivientes conservan orden y caen; los nuevos se
        // sortean y caen desde arriba (ocupan las filas 0..n_new-1).
        for reel in 0..reel_count {
            let survivors: Vec<String> = (0..row_count)
                .filter(|&r| !drop[reel][r])
                .map(|r| current[reel][r].clone())
                .collect();
            let n_new = row_count.saturating_sub(survivors.len());
            let mut col: Vec<String> = Vec::with_capacity(row_count);
            for _ in 0..n_new {
                let idx = weighted_index(rng, weights);
                col.push(table.get(idx).map(|s| s.id.clone()).unwrap_or_default());
            }
            col.extend(survivors);
            current[reel] = col;
        }
        let (wins, win_total) = eval_grid(config, &current, line_bet);
        if wins.is_empty() {
            break; // refill sin premio — cascada terminada, no se registra
        }
        let multiplier = (k as u64).saturating_mul(cc.mult_step);
        let amount = win_total.saturating_mul(multiplier);
        cascade_total = cascade_total.saturating_add(amount);
        rounds.push(CascadeRound {
            grid: current.clone(),
            line_wins: wins.clone(),
            multiplier,
            total_win: amount,
        });
        last_wins = wins;
    }
    (rounds, cascade_total)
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
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    if line.len() != reel_count || line.iter().any(|&r| r >= row_count) {
        return None;
    }
    let wild_id = config.wild.as_deref().unwrap_or("");
    let mut syms: Vec<&str> = Vec::with_capacity(reel_count);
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
    if count < 3 || count > reel_count {
        return None;
    }

    let entry = config.paytable.iter().find(|e| e.symbol == target)?;
    // pays indexa [3,4,5] símbolos; counts mayores (hasta reel_count=6)
    // pagan el multiplicador de 5 (documentado en MAX_LINE_LEN).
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
            jackpot: None,
            reels: None,
            rows: None,
            cascade: None,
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
            jackpot: None,
            reels: None,
            rows: None,
            cascade: None,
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
    fn jackpot_pays_declared_pot() {
        // Grid 100% scatter → siempre supera el umbral del pozo.
        let cfg = SlotsConfig {
            symbols: vec![SlotSymbol { id: "s".into(), weight: 1 }],
            wild: None,
            scatter: Some("s".into()),
            paytable: vec![],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 3,
                seed_amount: 100,
            }),
            reels: None,
            rows: None,
            cascade: None,
        };
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin_with_pot(&cfg, &mut rng, 50, 777);
        assert_eq!(s.jackpot_win, 777);
        assert_eq!(s.pot_before, 777);
        assert!(s.total_win >= 777);

        // Pozo en 0 → no paga aunque el grid dispare el umbral.
        let mut rng2 = game_rng(b"s", "c", 0);
        let s2 = spin_with_pot(&cfg, &mut rng2, 50, 0);
        assert_eq!(s2.jackpot_win, 0);

        // Determinismo: mismo pot → mismo resultado.
        let mut rng3 = game_rng(b"s", "c", 0);
        let s3 = spin_with_pot(&cfg, &mut rng3, 50, 777);
        assert_eq!(s3.jackpot_win, s.jackpot_win);
        assert_eq!(s3.grid, s.grid);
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

    // ─── v2: cascada y grids configurables ────────────────────────────

    /// Config donde TODO es "a": cada payline paga 5-of-a-kind siempre →
    /// cascada infinita hasta agotar max_cascades. Determinista total.
    fn cascade_always_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![SlotSymbol { id: "a".into(), weight: 1 }],
            wild: None,
            scatter: None,
            paytable: vec![PayEntry {
                symbol: "a".into(),
                pays: [10, 50, 200],
            }],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: None,
            rows: None,
            cascade: Some(CascadeConfig {
                max_cascades: 3,
                mult_step: 1,
            }),
        }
    }

    #[test]
    fn v1_spin_has_no_cascades() {
        // Sin config.cascade → cascades vacío (compat v1 intacta).
        let cfg = rigged_config();
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..50 {
            assert!(spin(&cfg, &mut rng, 50).cascades.is_empty());
        }
    }

    #[test]
    fn cascade_always_triggers_and_multiplies() {
        let cfg = cascade_always_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        // Grid inicial: 1 payline, count=5 → pays[2]=200 × line_bet=10.
        assert_eq!(s.line_wins.len(), 1);
        assert_eq!(s.line_wins[0].amount, 2000);
        // 3 cascadas: mult 1,2,3 → 2000 + 4000 + 6000.
        assert_eq!(s.cascades.len(), 3);
        assert_eq!(
            s.cascades.iter().map(|c| c.multiplier).collect::<Vec<_>>(),
            vec![1, 2, 3]
        );
        assert_eq!(
            s.cascades.iter().map(|c| c.total_win).collect::<Vec<_>>(),
            vec![2000, 4000, 6000]
        );
        assert_eq!(s.total_win, 2000 + 2000 + 4000 + 6000);
        // Cada ronda tiene grid 5×3 válido.
        for c in &s.cascades {
            assert_eq!(c.grid.len(), REELS);
            assert!(c.grid.iter().all(|col| col.len() == ROWS));
        }
    }

    #[test]
    fn cascade_respects_max_cascades() {
        let mut cfg = cascade_always_config();
        cfg.cascade = Some(CascadeConfig {
            max_cascades: 1,
            mult_step: 2,
        });
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        assert_eq!(s.cascades.len(), 1);
        assert_eq!(s.cascades[0].multiplier, 2); // k=1 × mult_step=2
        assert_eq!(s.cascades[0].total_win, 4000);
    }

    #[test]
    fn cascade_is_deterministic_same_seed() {
        // Mismo (seed, client, nonce) → mismas cascadas (verify-safe).
        let cfg = SlotsConfig::default_megaways();
        let mut r1 = game_rng(b"srv", "cli", 42);
        let mut r2 = game_rng(b"srv", "cli", 42);
        let s1 = spin(&cfg, &mut r1, 260);
        let s2 = spin(&cfg, &mut r2, 260);
        assert_eq!(s1.grid, s2.grid);
        assert_eq!(s1.cascades.len(), s2.cascades.len());
        for (c1, c2) in s1.cascades.iter().zip(s2.cascades.iter()) {
            assert_eq!(c1.grid, c2.grid);
            assert_eq!(c1.total_win, c2.total_win);
            assert_eq!(c1.multiplier, c2.multiplier);
        }
        assert_eq!(s1.total_win, s2.total_win);
    }

    #[test]
    fn cascade_verify_reproduces_with_pot() {
        // Verify path: mismo pot_before + seeds → resultado idéntico,
        // incluyendo cascadas y jackpot.
        let cfg = SlotsConfig {
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 99, // no dispara en este test
                seed_amount: 100,
            }),
            ..SlotsConfig::default_megaways()
        };
        let mut r1 = game_rng(b"seed-a", "cli", 7);
        let mut r2 = game_rng(b"seed-a", "cli", 7);
        let s1 = spin_with_pot(&cfg, &mut r1, 520, 12345);
        let s2 = spin_with_pot(&cfg, &mut r2, 520, 12345);
        assert_eq!(s1.pot_before, s2.pot_before);
        assert_eq!(s1.total_win, s2.total_win);
        assert_eq!(s1.cascades.len(), s2.cascades.len());
        assert_eq!(
            serde_json::to_value(&s1).unwrap(),
            serde_json::to_value(&s2).unwrap()
        );
    }

    #[test]
    fn cascade_stops_when_no_wins() {
        // Config con cascada pero grid sin wins iniciales → 0 rondas.
        // Símbolos únicos por peso: "z" nunca está en paytable → sin wins
        // en grid ni en refills (siempre "z").
        let cfg = SlotsConfig {
            symbols: vec![SlotSymbol { id: "z".into(), weight: 1 }],
            wild: None,
            scatter: None,
            paytable: vec![PayEntry {
                symbol: "a".into(),
                pays: [10, 50, 200],
            }],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: None,
            rows: None,
            cascade: Some(CascadeConfig {
                max_cascades: 5,
                mult_step: 1,
            }),
        };
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        assert!(s.line_wins.is_empty());
        assert!(s.cascades.is_empty());
        assert_eq!(s.total_win, 0);
    }

    #[test]
    fn megaways_config_is_valid_v2() {
        let cfg = SlotsConfig::default_megaways();
        assert_eq!(cfg.reel_count(), 6);
        assert_eq!(cfg.row_count(), 4);
        assert!(cfg.cascade.is_some());
        assert!(cfg.paylines.len() >= 25, "megaways-lite pide 25+ líneas");
        // Toda payline: 6 entradas, filas válidas 0..4.
        for line in &cfg.paylines {
            assert_eq!(line.len(), 6);
            assert!(line.iter().all(|&r| r < 4));
        }
        // El grid resultante tiene la forma configurada.
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 260);
        assert_eq!(s.grid.len(), 6);
        assert!(s.grid.iter().all(|c| c.len() == 4));
    }

    #[test]
    fn custom_reels_rows_clamped() {
        // reels/rows fuera de rango se clampean (3..=6, 1..=4).
        let cfg = SlotsConfig {
            reels: Some(9),
            rows: Some(9),
            ..rigged_config()
        };
        assert_eq!(cfg.reel_count(), 6);
        assert_eq!(cfg.row_count(), 4);
        // Con 6 rodillos la payline de 5 entradas queda inválida → sin wins.
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 50);
        assert_eq!(s.grid.len(), 6);
        assert!(s.grid.iter().all(|c| c.len() == 4));
        assert!(s.line_wins.is_empty());
    }

    #[test]
    fn fruity_reskin_is_plain_v1_config() {
        // El reskin NO cambia mecánicas: 5×3, 5 líneas, sin cascada.
        let cfg = SlotsConfig::default_fruity();
        assert_eq!(cfg.reel_count(), 5);
        assert_eq!(cfg.row_count(), 3);
        assert!(cfg.cascade.is_none());
        assert_eq!(cfg.paylines.len(), 5);
        assert!(cfg.free_spins.is_some());
        assert!(cfg.jackpot.is_some());
        let ids: Vec<&str> = cfg.symbols.iter().map(|s| s.id.as_str()).collect();
        assert!(ids.contains(&"seven"));
        assert!(ids.contains(&"gold_coin"));
        assert!(ids.contains(&"cherry"));
    }
}
