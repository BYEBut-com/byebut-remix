//! Slots 5x3 — motor determinista config-driven.
//!
//! Modelo: 5 rodillos × 3 filas, símbolos ponderados, N paylines,
//! wild (comodín) y scatter (paga por cantidad en cualquier posición).
//! Toda la matemática es entera (u64) — sin floats en payouts.
//!
//! RTP: lo fija el diseño de la paytable. Validar con simulación
//! (ver tests: `rtp_simulation_within_target`).

use rand::RngCore;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};

use crate::modules::casino::rng::{self, weighted_index};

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
    /// v3: mecánicas alternativas (ways/cluster) + pesos de wild/scatter.
    /// None = paylines clásico (comportamiento v1/v2 intacto).
    #[serde(default)]
    pub mechanics: Option<MechanicsConfig>,
    /// v4: Hold & Win (Money Respin) — coins que se pegan + respins.
    /// Ortogonal a la mecánica base: se evalúa sobre el grid inicial,
    /// después de cascadas y antes de free spins (orden RNG documentado).
    #[serde(default)]
    pub hold_win: Option<HoldWinConfig>,
    /// v4.3: bonus wheel — ruleta de multiplicadores por scatters.
    /// Se evalúa después de hold_win y antes de free spins.
    #[serde(default)]
    pub wheel: Option<WheelConfig>,
    /// v4.3: pick bonus — mesa de premios ocultos + elección del
    /// jugador (multi-step, mismo nonce). Se baraja AL FINAL del spin
    /// (después de free spins) en posición RNG fija.
    #[serde(default)]
    pub pick_bonus: Option<PickBonusConfig>,
    /// v4.3: hold columns — retención de rodillos entre spins declarada
    /// por el cliente en cada play. None = feature deshabilitada (los
    /// `held_cols` del request se ignoran).
    #[serde(default)]
    pub hold_cols: Option<HoldColsConfig>,
}

/// v4 — Hold & Win / Money Respin (estilo Pragmatic "Money Respin").
///
/// Al caer `trigger_count`+ símbolos coin en el grid inicial, esos coins
/// se "pegan" y el resto del grid se limpia. Cada respin sortea el valor
/// de las celdas vacías (coins con peso de `symbols` o blank con
/// `blank_weight`); cada coin nueva resetea el contador a `respins`.
/// El premio final = Σ valores de coins × (bet / bet_divisor).
///
/// Determinismo: consume el mismo ChaCha20Rng en orden fijo — el grid
/// post-respin de cada ronda queda en `HoldWinResult.spins` para verify.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HoldWinConfig {
    /// Símbolos que actúan como coins (deben estar en `symbols`).
    pub coin_symbols: Vec<String>,
    /// Coins mínimos en el grid inicial para disparar.
    pub trigger_count: usize,
    /// Respins iniciales y reset por coin nueva.
    pub respins: u32,
    /// Valor de cada coin: (symbol_id, multiplicador del unit bet).
    /// unit bet = bet / bet_divisor. Orden indiferente.
    pub coin_values: Vec<(String, u64)>,
    /// Divisor del unit bet para valores de coin (default 10).
    #[serde(default = "default_hw_bet_divisor")]
    pub bet_divisor: u64,
    /// Peso del blank (celda vacía) en los refills de respin.
    /// Los coins sortean con el peso que tengan en `symbols`.
    #[serde(default = "default_hw_blank_weight")]
    pub blank_weight: u32,
    /// Tope de rondas de respin (seguridad anti-loop, default 100).
    #[serde(default = "default_hw_max_rounds")]
    pub max_rounds: u32,
}

fn default_hw_bet_divisor() -> u64 {
    10
}
fn default_hw_blank_weight() -> u32 {
    40
}
fn default_hw_max_rounds() -> u32 {
    100
}

/// Resultado del Hold & Win dentro de un spin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HoldWinResult {
    /// Coins que dispararon el bonus (del grid inicial).
    pub initial_coins: usize,
    /// Rondas de respin ejecutadas (≤ max_rounds).
    pub respins_used: u32,
    /// Grid inicial ya "limpiado": solo coins quedan, el resto es "".
    /// Cada `HoldWinSpin.grid` es el board post-respin de esa ronda.
    pub spins: Vec<HoldWinSpin>,
    /// Premio total del bonus (suma de valores × unit bet).
    pub total_win: u64,
}

/// Una ronda de respin: board resultante + coins nuevas + win acumulado.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HoldWinSpin {
    /// Board post-respin: coin id o "" (blank).
    pub grid: Vec<Vec<String>>,
    /// Coins nuevas que cayeron en ESTA ronda (resetearon el contador).
    pub coins_landed: usize,
    /// Win acumulado del bonus hasta esta ronda.
    pub round_win: u64,
}

/// v4.3 — Bonus wheel: ruleta de multiplicadores disparada por scatters
/// (la mecánica "hold-wheel" de Aurelia Cosmos, version slots).
///
/// Al llegar a `trigger_scatters` scatters en el grid inicial, se sortea
/// UN segmento por peso y paga `mult × bet` (apuesta total). El resultado
/// queda en `SlotsSpin.wheel` para verify — consume el mismo stream RNG
/// después de hold_win y antes de free spins (orden fijo documentado).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WheelSegment {
    pub label: String,
    /// Peso relativo (no necesita suma fija).
    pub weight: u32,
    /// Multiplicador de apuesta TOTAL que paga el segmento.
    pub mult: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WheelConfig {
    /// Scatters mínimos en el grid inicial para disparar la rueda.
    pub trigger_scatters: u32,
    /// Segmentos de la ruleta (orden = orden visual de la rueda).
    pub segments: Vec<WheelSegment>,
}

/// Resultado de la rueda dentro de un spin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WheelResult {
    pub label: String,
    pub mult: u64,
    /// Ganancia = mult × bet efectiva del spin.
    pub win: u64,
}

/// v4.3 — Pick bonus: mesa de premios ocultos + elección del jugador
/// (skill-layer, patrón multi-step como `mines`).
///
/// Al llegar a `trigger_scatters` scatters, el engine baraja
/// `prize_table` (Fisher-Yates sobre el stream RNG, posición fija:
/// después de free spins) y deja `PickBonusPending` en el spin — los
/// valores NO se serializan (solo `prizes_commit` = blake3 de la tabla).
/// El jugador elige `picks` índices y los manda en un segundo /play con
/// el MISMO nonce + `slots_pick.indices` → `resolve_pick_bonus`
/// reproduce el spin completo (mismo stream → mismas prizes) y revela.
///
/// Determinismo: idéntico a verify — mismas seeds+nonce → misma mesa.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PickBonusConfig {
    /// Scatters mínimos en el grid inicial para disparar el pick.
    pub trigger_scatters: u32,
    /// Premios por opción: multiplicador de apuesta TOTAL. Se barajan —
    /// el orden de `prize_table` no importa (se shufflea siempre).
    pub prize_table: Vec<u64>,
    /// Picks que hace el jugador (sin repetir, ≤ prize_table.len()).
    pub picks: usize,
}

/// Estado del pick bonus dentro de un spin (fase "pending").
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PickBonusPending {
    /// Opciones en la mesa (= largo de la tabla barajada).
    pub options: usize,
    /// Picks que debe elegir el jugador.
    pub picks: usize,
    /// blake3 de la tabla barajada serializada — compromiso público:
    /// tras el reveal, cualquiera hashea `prizes` y compara.
    pub prizes_commit: String,
    /// Premios por opción en orden de mesa (mult × bet).
    /// `skip` en serde: NUNCA sale en el JSON del spin — el reveal es
    /// solo vía resolve_pick_bonus con el mismo nonce.
    #[serde(skip)]
    pub prizes: Vec<u64>,
}

/// Resultado del reveal (segundo /play con mismo nonce + indices).
#[derive(Debug, Clone, Serialize)]
pub struct PickBonusResolution {
    pub options: usize,
    pub picks: usize,
    /// Índices elegidos (validados: distintos, < options).
    pub chosen: Vec<usize>,
    /// Tabla completa revelada (orden de opción).
    pub prizes: Vec<u64>,
    /// Multiplicador de cada opción elegida.
    pub picked_mults: Vec<u64>,
    /// Win del bonus = Σ picked_mults × bet efectiva.
    pub win: u64,
}

/// v4.3 — Hold columns: el jugador retiene rodillos entre spins
/// (skill-layer estilo Aurelia Cosmos). El estado NO vive en el engine:
/// el cliente declara las columnas a retener en cada /play (como
/// `pot_before` o los `revealed` de mines) — mismas seeds + mismo
/// input → mismo resultado, verificable por /verify.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeldColumn {
    /// Índice de rodillo (0-based, < reel_count).
    pub reel: usize,
    /// Símbolos de la columna, fila 0 (arriba) → row_count-1.
    /// Deben ser ids válidos de la tabla de símbolos.
    pub symbols: Vec<String>,
}

/// Config del hold columns: solo habilita la feature y fija el tope.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HoldColsConfig {
    /// Máximo de rodillos retenibles por spin.
    pub max_holds: usize,
}

/// v3 — mecánica de evaluación de wins del slots.
///
/// Portado del patrón `EngineMechanic` de Aurelia XR Casino
/// (docs/CASINO_SLOT_MECHANICS_AURELIA.md), adaptado a matemática entera.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SlotMechanic {
    /// Paylines fijas (v1/v2).
    #[default]
    Paylines,
    /// Ways: símbolos adyacentes desde la izquierda, `ways` = producto de
    /// matches por rodillo. Cascada opcional vía `config.cascade`.
    Ways,
    /// Cluster: grupos conexos (4-dir) de ≥ `min_size` celdas del mismo
    /// símbolo; el wild puentea clusters. Cascada opcional.
    Cluster,
}

/// Config del bloque `mechanics` (v3). Todos los campos tienen default
/// serde → un JSON viejo sin `mechanics` sigue deserializando igual.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MechanicsConfig {
    #[serde(default)]
    pub kind: SlotMechanic,
    #[serde(default)]
    pub ways: Option<WaysConfig>,
    #[serde(default)]
    pub cluster: Option<ClusterConfig>,
    /// Peso del wild en la tabla de símbolos (default 3, como antes).
    #[serde(default = "default_wild_weight")]
    pub wild_weight: u32,
    /// Peso del scatter (default 2, como antes).
    #[serde(default = "default_scatter_weight")]
    pub scatter_weight: u32,
}

fn default_wild_weight() -> u32 {
    3
}
fn default_scatter_weight() -> u32 {
    2
}

impl Default for MechanicsConfig {
    fn default() -> Self {
        Self {
            kind: SlotMechanic::Paylines,
            ways: None,
            cluster: None,
            wild_weight: default_wild_weight(),
            scatter_weight: default_scatter_weight(),
        }
    }
}

/// Config de la mecánica `ways` (v3).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaysConfig {
    /// Divisor del stake total: unit bet = bet / bet_divisor. Los payouts
    /// de `paytable` multiplican este unit por `ways` y por el multiplicador
    /// de cascada. Default 20 (243 ways ≈ bet/20 por vía).
    #[serde(default = "default_ways_bet_divisor")]
    pub bet_divisor: u64,
    /// Divisor extra sobre el monto final del win ways
    /// (amount = unit × mult × ways / mult_divisor). Permite payouts
    /// fraccionarios con matemática entera — Aurelia usa floats, acá se
    /// calibra con este divisor. Default 1.
    #[serde(default = "one_u64")]
    pub mult_divisor: u64,
}

fn default_ways_bet_divisor() -> u64 {
    20
}

/// Config de la mecánica `cluster` (v3).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClusterConfig {
    /// Tamaño mínimo de cluster para pagar (default 4).
    #[serde(default = "default_cluster_min_size")]
    pub min_size: usize,
    /// Divisor del stake total: unit bet = bet / bet_divisor.
    #[serde(default = "default_cluster_bet_divisor")]
    pub bet_divisor: u64,
    /// Pagos por tamaño de cluster: pares (cantidad mínima de celdas,
    /// multiplicador de unit bet), ordenados ascendente. El engine toma
    /// el mayor umbral cumplido (como `scatter_pays`).
    #[serde(default)]
    pub size_pays: Vec<(u32, u64)>,
    /// "Meteoritos" (Aurelia): por spin se sortean 1–2 celdas del MISMO
    /// stream RNG que reciben multiplicador x2/x3 y lo conservan mientras
    /// la celda sobreviva cascadas. Default false.
    #[serde(default)]
    pub cell_multipliers: bool,
    /// Divisor extra sobre el monto final del win cluster
    /// (amount = unit × mult × cell_mult / mult_divisor). Mismo propósito
    /// que en ways: payouts finos sin floats. Default 1.
    #[serde(default = "one_u64")]
    pub mult_divisor: u64,
}

fn default_cluster_min_size() -> usize {
    4
}
fn default_cluster_bet_divisor() -> u64 {
    5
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
    /// v3: tabla explícita de multiplicadores por cascada (índice k-1).
    /// Si está, pisa a `mult_step` — permite la tabla de Aurelia
    /// `[1,2,3,5,5]`. Si falta el índice, usa el último valor.
    #[serde(default)]
    pub mult_table: Option<Vec<u64>>,
}

/// Multiplicador de la cascada k (1-indexed): `mult_table[k-1]` si hay
/// tabla configurada, si no `k * mult_step`.
fn cascade_mult(cc: &CascadeConfig, k: u32) -> u64 {
    if let Some(t) = &cc.mult_table {
        if t.is_empty() {
            return 1;
        }
        let idx = k.saturating_sub(1) as usize;
        return t.get(idx).or_else(|| t.last()).copied().unwrap_or(1).max(1);
    }
    (k as u64).saturating_mul(cc.mult_step)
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

/// Win de las mecánicas v3 (`ways`/`cluster`). `line_wins` queda vacío
/// en esos modos; las celdas ganadoras viajan en `cells` para que la
/// cascada sepa qué eliminar.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MechanicWin {
    /// "ways" | "cluster".
    pub kind: String,
    pub symbol: String,
    /// ways: largo de la corrida de rodillos (3+). cluster: tamaño.
    pub count: usize,
    /// ways: cantidad de formas (producto de matches por rodillo).
    /// cluster: 0.
    #[serde(default)]
    pub ways: u64,
    /// Multiplicador declarado (paytable.pays / cluster.size_pays).
    pub multiplier: u64,
    /// cluster: máximo multiplicador de celda dentro del cluster
    /// (meteoritos x2/x3). ways/paylines: 1.
    #[serde(default = "one_u64")]
    pub cell_mult: u64,
    /// Monto ganado (unit_bet × multiplier × ways × cell_mult, u64).
    pub amount: u64,
    /// Celdas ganadoras como [reel, row] — la cascada elimina su unión.
    #[serde(default)]
    pub cells: Vec<[usize; 2]>,
}

fn one_u64() -> u64 {
    1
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
    /// v3: wins de mecánicas ways/cluster (vacío en modo paylines).
    #[serde(default)]
    pub wins: Vec<MechanicWin>,
    /// v4: Hold & Win disparado en este spin (None si no hubo trigger
    /// o el juego no tiene `hold_win` configurado).
    #[serde(default)]
    pub hold_win: Option<HoldWinResult>,
    /// v4.3: bonus wheel disparada en este spin (None si no hubo
    /// trigger de scatters o el juego no tiene `wheel` configurado).
    #[serde(default)]
    pub wheel: Option<WheelResult>,
    /// v4.3: pick bonus pendiente en este spin — la mesa está
    /// barajada y commiteada (`prizes_commit`) pero los valores NO se
    /// exponen; el reveal es `resolve_pick_bonus` con el mismo nonce.
    #[serde(default)]
    pub pick_bonus: Option<PickBonusPending>,
    /// v4.3: rodillos que quedaron retenidos en ESTE spin (eco del
    /// input validado — vacío si no hubo holds o la feature está off).
    #[serde(default)]
    pub held_reels: Vec<usize>,
}

/// Una ronda de cascada (v2): grid resultante del refill + wins de esa
/// cascada ya multiplicados por `multiplier`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CascadeRound {
    /// Grid post-refill (rodillo-major, igual que `SlotsSpin.grid`).
    pub grid: Vec<Vec<String>>,
    pub line_wins: Vec<LineWin>,
    /// v3: wins ways/cluster de esta ronda (vacío en paylines).
    #[serde(default)]
    pub wins: Vec<MechanicWin>,
    /// Multiplicador aplicado = cascade_index * config.cascade.mult_step
    /// o `mult_table[k-1]` si está configurada.
    pub multiplier: u64,
    /// Ganancia de ESTA cascada (wins × multiplier, u64 entero).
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
    /// v3: wins ways/cluster del free spin (vacío en paylines).
    #[serde(default)]
    pub wins: Vec<MechanicWin>,
}

impl SlotsConfig {
    /// Rodillos efectivos: `reels` clampeado a 3..=6 (default 5).
    pub fn reel_count(&self) -> usize {
        self.reels.map(|v| v as usize).unwrap_or(REELS).clamp(3, 6)
    }

    /// Filas efectivas: `rows` clampeado a 1..=4 (default 3).
    pub fn row_count(&self) -> usize {
        self.rows.map(|v| v as usize).unwrap_or(ROWS).clamp(1, 4)
    }

    /// v3: mecánica efectiva (default paylines si no hay `mechanics`).
    pub fn mechanic_kind(&self) -> SlotMechanic {
        self.mechanics.as_ref().map(|m| m.kind).unwrap_or_default()
    }

    /// Config `ways` efectiva (None si no aplica).
    pub fn ways_cfg(&self) -> Option<&WaysConfig> {
        self.mechanics.as_ref().and_then(|m| m.ways.as_ref())
    }

    /// Config `cluster` efectiva (None si no aplica).
    pub fn cluster_cfg(&self) -> Option<&ClusterConfig> {
        self.mechanics.as_ref().and_then(|m| m.cluster.as_ref())
    }

    /// Peso del wild en la tabla de símbolos (default 3).
    fn wild_weight(&self) -> u32 {
        self.mechanics
            .as_ref()
            .map(|m| m.wild_weight)
            .unwrap_or_else(default_wild_weight)
            .max(1)
    }

    /// Peso del scatter en la tabla de símbolos (default 2).
    fn scatter_weight(&self) -> u32 {
        self.mechanics
            .as_ref()
            .map(|m| m.scatter_weight)
            .unwrap_or_else(default_scatter_weight)
            .max(1)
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
                PayEntry {
                    symbol: "wild_trident".into(),
                    pays: [90, 440, 1750],
                },
                PayEntry {
                    symbol: "zeus".into(),
                    pays: [50, 260, 875],
                },
                PayEntry {
                    symbol: "poseidon".into(),
                    pays: [35, 175, 525],
                },
                PayEntry {
                    symbol: "hades".into(),
                    pays: [25, 130, 350],
                },
                PayEntry {
                    symbol: "athena".into(),
                    pays: [18, 90, 260],
                },
                PayEntry {
                    symbol: "aphrodite".into(),
                    pays: [14, 55, 175],
                },
                PayEntry {
                    symbol: "ares".into(),
                    pays: [10, 35, 130],
                },
                PayEntry {
                    symbol: "hermes".into(),
                    pays: [7, 25, 90],
                },
                PayEntry {
                    symbol: "pegasus".into(),
                    pays: [5, 18, 70],
                },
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [35, 170, 680],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [22, 100, 340],
                },
                PayEntry {
                    symbol: "bar".into(),
                    pays: [12, 70, 210],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [9, 42, 125],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [7, 25, 85],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [4, 18, 50],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [2, 9, 35],
                },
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [120, 600, 2400],
                },
                PayEntry {
                    symbol: "diamond".into(),
                    pays: [80, 400, 1600],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [50, 260, 1000],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [35, 175, 650],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [25, 120, 450],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [18, 85, 320],
                },
                PayEntry {
                    symbol: "orange".into(),
                    pays: [12, 55, 200],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [8, 35, 140],
                },
                PayEntry {
                    symbol: "cherry".into(),
                    pays: [5, 22, 90],
                },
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
                mult_table: None,
            }),
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [35, 170, 680],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [22, 100, 340],
                },
                PayEntry {
                    symbol: "gold_coin".into(),
                    pays: [16, 75, 240],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [9, 42, 125],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [7, 25, 85],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [4, 18, 50],
                },
                PayEntry {
                    symbol: "orange".into(),
                    pays: [3, 12, 38],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [2, 9, 35],
                },
                PayEntry {
                    symbol: "cherry".into(),
                    pays: [2, 7, 28],
                },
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// v3 "Ways 243": mecánica `ways` portada de Aurelia (Cleopatra) —
    /// 5×3, formas adyacentes con wild que sustituye, cascada con la tabla
    /// de multiplicadores de Aurelia `[1,2,3,5,5]` vía `mult_table`.
    /// `paytable.pays` multiplica unit_bet (= bet/20) × ways × cascade.
    /// RTP estimado ~0.90-0.97 por simulación — validar antes de producción.
    pub fn default_ways() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("scarab", 3),
                sym("ankh", 5),
                sym("eye_horus", 7),
                sym("cobra", 10),
                sym("lotus", 14),
                sym("pharaoh", 18),
            ],
            wild: Some("wild_viper".to_string()),
            scatter: Some("scatter_papyrus".to_string()),
            // pays = multiplicador de unit_bet (bet/20) por largo [3,4,5].
            paytable: vec![
                PayEntry {
                    symbol: "wild_viper".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "scarab".into(),
                    pays: [2, 10, 50],
                },
                PayEntry {
                    symbol: "ankh".into(),
                    pays: [2, 8, 40],
                },
                PayEntry {
                    symbol: "eye_horus".into(),
                    pays: [3, 12, 60],
                },
                PayEntry {
                    symbol: "cobra".into(),
                    pays: [4, 15, 80],
                },
                PayEntry {
                    symbol: "lotus".into(),
                    pays: [5, 20, 100],
                },
                PayEntry {
                    symbol: "pharaoh".into(),
                    pays: [8, 30, 150],
                },
            ],
            scatter_pays: vec![(3, 3), (4, 12), (5, 60)],
            // Ways no usa paylines; vector vacío es válido (n_lines=1 de
            // fallback solo aplica al modo paylines).
            paylines: vec![],
            min_bet: 20,
            max_bet: 1000,
            rtp_target: 0.95,
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 8,
            }),
            jackpot: Some(JackpotConfig {
                contribution: 0.01,
                trigger_scatters: 5,
                seed_amount: 1500,
            }),
            reels: None,
            rows: None,
            cascade: Some(CascadeConfig {
                max_cascades: 5,
                mult_step: 1,
                // Tabla de Aurelia: cascada 1→x1, 2→x2, 3→x3, 4→x5, 5+→x5.
                mult_table: Some(vec![1, 2, 3, 5, 5]),
            }),
            mechanics: Some(MechanicsConfig {
                kind: SlotMechanic::Ways,
                ways: Some(WaysConfig {
                    bet_divisor: 20,
                    // Payouts ways son fraccionarios: unit(=bet/20) × pays
                    // × ways / 24. Calibrado por RTP sim (~0.95 esperado).
                    mult_divisor: 24,
                }),
                cluster: None,
                wild_weight: 3,
                scatter_weight: 2,
            }),
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// v3 "Cluster 6×4": mecánica `cluster` portada de Aurelia (Dinos) —
    /// grupos conexos ≥4 con wild puenteando, "meteoritos" x2/x3 en celdas
    /// (`cell_multipliers`), payouts por tamaño vía `size_pays`.
    /// RTP estimado ~0.90-0.97 — validar por simulación.
    pub fn default_cluster() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                sym("coin", 8),
                sym("gem", 8),
                sym("skull", 10),
                sym("ankh", 12),
                sym("serpent", 14),
                sym("phoenix", 18),
                sym("crown", 22),
            ],
            wild: Some("wild_idol".to_string()),
            scatter: Some("scatter_mask".to_string()),
            // El cluster paga por size_pays; `pays` queda en 0 (no se usa
            // en modo cluster — paytable solo declara qué símbolos agrupan).
            paytable: vec![
                PayEntry {
                    symbol: "wild_idol".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "coin".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "gem".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "skull".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "ankh".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "serpent".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "phoenix".into(),
                    pays: [0, 0, 0],
                },
                PayEntry {
                    symbol: "crown".into(),
                    pays: [0, 0, 0],
                },
            ],
            scatter_pays: vec![(4, 4), (5, 15), (6, 60)],
            paylines: vec![],
            min_bet: 10,
            max_bet: 1000,
            rtp_target: 0.95,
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
            cascade: Some(CascadeConfig {
                max_cascades: 10,
                mult_step: 1,
                mult_table: None,
            }),
            mechanics: Some(MechanicsConfig {
                kind: SlotMechanic::Cluster,
                ways: None,
                cluster: Some(ClusterConfig {
                    min_size: 4,
                    bet_divisor: 5,
                    // (min celdas, mult de unit_bet). Topes altos para
                    // clusters gigantes (24 celdas máx en 6×4).
                    size_pays: vec![
                        (4, 6),
                        (5, 11),
                        (6, 22),
                        (7, 44),
                        (8, 88),
                        (10, 160),
                        (12, 320),
                        (16, 640),
                        (20, 1280),
                    ],
                    cell_multipliers: true,
                    mult_divisor: 4,
                }),
                wild_weight: 3,
                scatter_weight: 2,
            }),
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// v4 "Money Respins": Hold & Win — 8 símbolos coin con valores
    /// crecientes, trigger 6, respins 3 con reset por coin nueva.
    /// Mecánica base: 5 líneas clásicas (los coins no pagan en líneas —
    /// solo en el bonus). Estilo Pragmatic Money Respin.
    /// RTP estimado alto por el bonus — validar por simulación.
    pub fn default_respins() -> Self {
        let sym = |id: &str, weight: u32| SlotSymbol {
            id: id.to_string(),
            weight,
        };
        SlotsConfig {
            symbols: vec![
                // Símbolos regulares (pagan en líneas).
                sym("cherry", 18),
                sym("lemon", 16),
                sym("melon", 12),
                sym("grape", 10),
                sym("bell", 8),
                sym("seven", 5),
                // Coins (aparecen poco, pegan en Hold & Win).
                sym("coin_copper", 4),
                sym("coin_silver", 3),
                sym("coin_gold", 3),
                sym("coin_gem", 2),
                sym("coin_crown", 2),
                sym("coin_star", 1),
                sym("coin_rainbow", 1),
                sym("coin_void", 1),
            ],
            wild: Some("wild_star".to_string()),
            scatter: None,
            // Coins NO están en paytable → nunca pagan en líneas, solo
            // en Hold & Win (donde mandan sus coin_values).
            paytable: vec![
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [35, 170, 680],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [22, 100, 340],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [14, 65, 200],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [10, 45, 140],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [8, 32, 100],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [6, 22, 70],
                },
                PayEntry {
                    symbol: "cherry".into(),
                    pays: [4, 15, 50],
                },
            ],
            scatter_pays: vec![],
            paylines: vec![
                vec![1, 1, 1, 1, 1],
                vec![0, 0, 0, 0, 0],
                vec![2, 2, 2, 2, 2],
                vec![0, 1, 2, 1, 0],
                vec![2, 1, 0, 1, 2],
            ],
            // min_bet 100: el unit bet de coins = bet/bet_divisor debe
            // ser ≥1 en apuesta mínima (división entera — con bet 10 y
            // divisor 80 el unit quedaba en 0 y los coins no pagaban).
            min_bet: 100,
            max_bet: 1000,
            rtp_target: 0.95,
            free_spins: None,
            jackpot: None,
            reels: None,
            rows: None,
            cascade: None,
            mechanics: None,
            hold_win: Some(HoldWinConfig {
                coin_symbols: vec![
                    "coin_copper".into(),
                    "coin_silver".into(),
                    "coin_gold".into(),
                    "coin_gem".into(),
                    "coin_crown".into(),
                    "coin_star".into(),
                    "coin_rainbow".into(),
                    "coin_void".into(),
                ],
                trigger_count: 6,
                respins: 3,
                // Valores = multiplicador de unit bet (bet/10).
                coin_values: vec![
                    ("coin_copper".into(), 1),
                    ("coin_silver".into(), 2),
                    ("coin_gold".into(), 5),
                    ("coin_gem".into(), 10),
                    ("coin_crown".into(), 25),
                    ("coin_star".into(), 50),
                    ("coin_rainbow".into(), 100),
                    ("coin_void".into(), 500),
                ],
                // bet_divisor 50 con min_bet 100 → unit=2. Calibrado por
                // RTP sim (valores 1-500 × unit).
                bet_divisor: 50,
                blank_weight: 40,
                max_rounds: 100,
            }),
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// v4.3 "Wheel Classic": 5×3 paylines + bonus wheel por 3+ scatters.
    /// La rueda paga mult × bet total; SIN free spins (la rueda ES el
    /// feature — mantiene el RTP calibrable en una sola tabla).
    /// Segmentos: muchos chicos, pocos grandes (estilo Wheel of Fortune).
    pub fn default_wheel() -> Self {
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
            // Paytable ~60% de la classic: la rueda aporta el resto del RTP.
            paytable: vec![
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [20, 100, 400],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [14, 60, 200],
                },
                PayEntry {
                    symbol: "bar".into(),
                    pays: [8, 40, 120],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [6, 28, 85],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [5, 18, 55],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [3, 12, 38],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [2, 8, 28],
                },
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
            free_spins: None,
            jackpot: None,
            reels: None,
            rows: None,
            cascade: None,
            mechanics: None,
            hold_win: None,
            wheel: Some(WheelConfig {
                trigger_scatters: 3,
                // EV por trigger ≈ 24× bet (pesos 30/28/20/15/7).
                // Calibrado por RTP sim — el trigger (3+ scatters ~0.8%)
                // es raro, así que la rueda debe pagar fuerte.
                segments: vec![
                    WheelSegment {
                        label: "x5".into(),
                        weight: 30,
                        mult: 5,
                    },
                    WheelSegment {
                        label: "x10".into(),
                        weight: 28,
                        mult: 10,
                    },
                    WheelSegment {
                        label: "x25".into(),
                        weight: 20,
                        mult: 25,
                    },
                    WheelSegment {
                        label: "x50".into(),
                        weight: 15,
                        mult: 50,
                    },
                    WheelSegment {
                        label: "x100".into(),
                        weight: 7,
                        mult: 100,
                    },
                ],
            }),
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// v4.3 "Pick Bonus": 5×3 paylines + pick bonus por 3+ scatters.
    /// Mesa de 12 cofres (mults de apuesta total), 3 picks del jugador.
    /// La rueda NO está — el pick ES el feature. RTP se calibra por sim.
    pub fn default_pick() -> Self {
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
            paytable: vec![
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [20, 100, 400],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [14, 60, 200],
                },
                PayEntry {
                    symbol: "bar".into(),
                    pays: [8, 40, 120],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [6, 28, 85],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [5, 18, 55],
                },
                PayEntry {
                    symbol: "grape".into(),
                    pays: [3, 12, 38],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [2, 8, 28],
                },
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
            free_spins: None,
            jackpot: None,
            reels: None,
            rows: None,
            cascade: None,
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: Some(PickBonusConfig {
                trigger_scatters: 3,
                // 12 opciones, media ~6× bet → 3 picks ≈ 18× bet por
                // trigger (~0.8% freq → +~0.22 RTP esperado). Calibrado
                // por RTP sim (el win se revela con picks del jugador —
                // la sim suma el EV exacto picks×media×bet por trigger).
                prize_table: vec![1, 1, 2, 2, 3, 4, 5, 6, 8, 10, 12, 18],
                picks: 3,
            }),
            hold_cols: None,
        }
    }

    /// v4.3 "Hold Classic" (Cosmos de Aurelia): 3×3, hold de hasta 2
    /// rodillos entre spins + bonus wheel por 3 scatters. Mecánica base
    /// paylines; el hold es skill-layer declarado por el cliente.
    /// RTP base (sin holds) se calibra por sim — la estrategia de hold
    /// del jugador puede subir el RTP observado (documentado).
    pub fn default_hold() -> Self {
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
                sym("lemon", 14),
            ],
            wild: Some("wild_star".to_string()),
            scatter: Some("scatter_diamond".to_string()),
            // 3×3: solo paga 3-of-a-kind (pays[0]); pays[1..2] en 0.
            // Calibrado por RTP sim (~1.4× la tabla inicial — el juego
            // base era muy corto: líneas 3-kind pagan poco).
            paytable: vec![
                PayEntry {
                    symbol: "wild_star".into(),
                    pays: [45, 0, 0],
                },
                PayEntry {
                    symbol: "seven".into(),
                    pays: [30, 0, 0],
                },
                PayEntry {
                    symbol: "bar".into(),
                    pays: [18, 0, 0],
                },
                PayEntry {
                    symbol: "bell".into(),
                    pays: [12, 0, 0],
                },
                PayEntry {
                    symbol: "melon".into(),
                    pays: [7, 0, 0],
                },
                PayEntry {
                    symbol: "lemon".into(),
                    pays: [4, 0, 0],
                },
            ],
            scatter_pays: vec![(3, 2), (4, 8), (5, 25)],
            paylines: vec![
                vec![1, 1, 1],
                vec![0, 0, 0],
                vec![2, 2, 2],
                vec![0, 1, 2],
                vec![2, 1, 0],
            ],
            min_bet: 5,
            max_bet: 1000,
            rtp_target: 0.93,
            free_spins: None,
            jackpot: None,
            reels: Some(3),
            rows: Some(3),
            cascade: None,
            mechanics: None,
            hold_win: None,
            wheel: Some(WheelConfig {
                trigger_scatters: 3,
                // 3×3: scatters más frecuentes que en 5×3 pero EV por
                // trigger ~19× bet (pesos 35/30/20/12/3). Calibrado por sim.
                segments: vec![
                    WheelSegment {
                        label: "x5".into(),
                        weight: 35,
                        mult: 5,
                    },
                    WheelSegment {
                        label: "x10".into(),
                        weight: 30,
                        mult: 10,
                    },
                    WheelSegment {
                        label: "x25".into(),
                        weight: 20,
                        mult: 25,
                    },
                    WheelSegment {
                        label: "x50".into(),
                        weight: 12,
                        mult: 50,
                    },
                    WheelSegment {
                        label: "x100".into(),
                        weight: 3,
                        mult: 100,
                    },
                ],
            }),
            pick_bonus: None,
            hold_cols: Some(HoldColsConfig { max_holds: 2 }),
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
        table.push(SlotSymbol {
            id: w.clone(),
            weight: config.wild_weight(),
        });
    }
    if let Some(s) = &config.scatter {
        table.push(SlotSymbol {
            id: s.clone(),
            weight: config.scatter_weight(),
        });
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

/// Valida los `held_cols` declarados por el cliente contra la config:
/// - feature off (`hold_cols: None`) → sin holds.
/// - reel duplicado → gana la primera aparición.
/// - reel fuera de rango, largo incorrecto o símbolo inexistente →
///   esa columna se descarta (input inválido no rompe el spin).
/// - tope `max_holds` (si la config lo fija).
/// Devuelve las columnas válidas ya sanitizadas.
fn sanitize_holds(
    config: &SlotsConfig,
    held: &[HeldColumn],
    reel_count: usize,
    row_count: usize,
) -> Vec<HeldColumn> {
    let max = config.hold_cols.as_ref().map(|h| h.max_holds).unwrap_or(0);
    if max == 0 || held.is_empty() {
        return Vec::new();
    }
    let valid_ids: std::collections::HashSet<&str> = config
        .symbols
        .iter()
        .map(|s| s.id.as_str())
        .chain(config.wild.iter().map(|s| s.as_str()))
        .chain(config.scatter.iter().map(|s| s.as_str()))
        .collect();
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::with_capacity(max.min(held.len()));
    for c in held {
        if out.len() >= max {
            break;
        }
        if c.reel >= reel_count || !seen.insert(c.reel) {
            continue;
        }
        if c.symbols.len() != row_count || !c.symbols.iter().all(|s| valid_ids.contains(s.as_str()))
        {
            continue;
        }
        out.push(c.clone());
    }
    out
}

/// Grid con hold columns: los rodillos retenidos usan los símbolos
/// declarados (NO consumen RNG); los demás se sortean con el mismo
/// orden fijo rodillo izq→der, fila arriba→abajo. Orden RNG documentado:
/// un reel held se salta sus `row_count` draws.
fn roll_grid_maybe_held(
    table: &[SlotSymbol],
    weights: &[u32],
    rng: &mut ChaCha20Rng,
    reel_count: usize,
    row_count: usize,
    held: &[HeldColumn],
) -> Vec<Vec<String>> {
    if held.is_empty() {
        return roll_grid(table, weights, rng, reel_count, row_count);
    }
    let mut grid: Vec<Vec<String>> = Vec::with_capacity(reel_count);
    for reel in 0..reel_count {
        if let Some(col) = held.iter().find(|c| c.reel == reel) {
            grid.push(col.symbols.clone());
            continue;
        }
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

// ─── v3: mecánicas ways / cluster ─────────────────────────────────────

/// Evalúa el grid según la mecánica configurada.
/// Devuelve (line_wins, mechanic_wins, total_win). En modos ways/cluster
/// `line_wins` va vacío; en paylines `mechanic_wins` va vacío.
/// `unit_bet` es el stake unitario del modo (bet/n_lines en paylines,
/// bet/bet_divisor en ways/cluster).
fn eval_mechanic(
    config: &SlotsConfig,
    grid: &[Vec<String>],
    unit_bet: u64,
    cell_mults: &[Vec<u64>],
) -> (Vec<LineWin>, Vec<MechanicWin>, u64) {
    match config.mechanic_kind() {
        SlotMechanic::Paylines => {
            let (lw, total) = eval_grid(config, grid, unit_bet);
            (lw, Vec::new(), total)
        }
        SlotMechanic::Ways => {
            let (w, total) = eval_ways(config, grid, unit_bet);
            (Vec::new(), w, total)
        }
        SlotMechanic::Cluster => {
            let (w, total) = eval_cluster(config, grid, unit_bet, cell_mults);
            (Vec::new(), w, total)
        }
    }
}

/// Ways (Aurelia `ways-243-cascade`): por cada símbolo regular de la
/// paytable (no wild ni scatter), cuenta matches por rodillo — celda ==
/// símbolo O wild (si `wild_substitutes`, siempre true en v3) — y toma la
/// corrida consecutiva desde el rodillo 0. `ways` = producto de matches
/// por rodillo de la corrida; paga `unit_bet × pays[len-3] × ways`.
///
/// Un run de puros wilds cuenta como match para TODOS los símbolos
/// (mismo comportamiento que Aurelia — genera wins solapados posibles).
fn eval_ways(config: &SlotsConfig, grid: &[Vec<String>], unit_bet: u64) -> (Vec<MechanicWin>, u64) {
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let wild_id = config.wild.as_deref().unwrap_or("");
    let scatter_id = config.scatter.as_deref().unwrap_or("");
    let mult_divisor = config
        .ways_cfg()
        .map(|w| w.mult_divisor)
        .unwrap_or(1)
        .max(1);
    let mut wins = Vec::new();
    let mut total: u64 = 0;
    for entry in &config.paytable {
        let sym = entry.symbol.as_str();
        if sym.is_empty() || sym == wild_id || sym == scatter_id {
            continue;
        }
        let mut ways: u64 = 1;
        let mut len = 0usize;
        let mut cells: Vec<[usize; 2]> = Vec::new();
        for reel in 0..reel_count {
            let mut reel_cells: Vec<[usize; 2]> = Vec::new();
            if let Some(col) = grid.get(reel) {
                for (row, s) in col.iter().enumerate().take(row_count) {
                    if s == sym || (!wild_id.is_empty() && s == wild_id) {
                        reel_cells.push([reel, row]);
                    }
                }
            }
            if reel_cells.is_empty() {
                break;
            }
            ways = ways.saturating_mul(reel_cells.len() as u64);
            len += 1;
            cells.extend(reel_cells);
        }
        if len < 3 {
            continue;
        }
        let idx = (len - 3).min(MAX_LINE_LEN - 1);
        let mult = entry.pays[idx];
        if mult == 0 {
            continue;
        }
        let amount = unit_bet.saturating_mul(mult).saturating_mul(ways) / mult_divisor;
        total = total.saturating_add(amount);
        wins.push(MechanicWin {
            kind: "ways".to_string(),
            symbol: sym.to_string(),
            count: len,
            ways,
            multiplier: mult,
            cell_mult: 1,
            amount,
            cells,
        });
    }
    (wins, total)
}

/// Cluster (Aurelia `cluster-4x4-cascade`): flood-fill 4-dir por símbolo
/// regular; el wild cuenta como celda del cluster (puentea símbolos
/// iguales a través de wilds, y un mismo wild puede pertenecer a
/// clusters de símbolos distintos — comportamiento Aurelia).
/// Cluster ≥ `min_size` paga `unit_bet × size_mult × max_cell_mult`.
fn eval_cluster(
    config: &SlotsConfig,
    grid: &[Vec<String>],
    unit_bet: u64,
    cell_mults: &[Vec<u64>],
) -> (Vec<MechanicWin>, u64) {
    let cc = match config.cluster_cfg() {
        Some(c) => c,
        None => return (Vec::new(), 0),
    };
    let min_size = cc.min_size.max(2);
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let wild_id = config.wild.as_deref().unwrap_or("");
    let scatter_id = config.scatter.as_deref().unwrap_or("");
    let mut wins = Vec::new();
    let mut total: u64 = 0;

    for entry in &config.paytable {
        let sym = entry.symbol.as_str();
        if sym.is_empty() || sym == wild_id || sym == scatter_id {
            continue;
        }
        // BFS por símbolo: arrancar solo desde celdas == sym; el wild se
        // absorbe como parte del cluster (y puede unir tramos del símbolo).
        let mut visited = vec![vec![false; row_count]; reel_count];
        for r0 in 0..reel_count {
            for w0 in 0..row_count {
                let is_sym = grid
                    .get(r0)
                    .and_then(|c| c.get(w0))
                    .map(|s| s == sym)
                    .unwrap_or(false);
                if !is_sym || visited[r0][w0] {
                    continue;
                }
                // Flood fill 4-dir: incluye sym y wild.
                let mut stack = vec![(r0, w0)];
                visited[r0][w0] = true;
                let mut cells: Vec<[usize; 2]> = Vec::new();
                while let Some((cr, cw)) = stack.pop() {
                    cells.push([cr, cw]);
                    for (dr, dw) in [(1i64, 0i64), (-1, 0), (0, 1), (0, -1)] {
                        let nr = cr as i64 + dr;
                        let nw = cw as i64 + dw;
                        if nr < 0 || nw < 0 {
                            continue;
                        }
                        let (nr, nw) = (nr as usize, nw as usize);
                        if nr >= reel_count || nw >= row_count || visited[nr][nw] {
                            continue;
                        }
                        let matches = grid
                            .get(nr)
                            .and_then(|c| c.get(nw))
                            .map(|s| s == sym || (!wild_id.is_empty() && s == wild_id))
                            .unwrap_or(false);
                        if matches {
                            visited[nr][nw] = true;
                            stack.push((nr, nw));
                        }
                    }
                }
                if cells.len() < min_size {
                    continue;
                }
                // Mayor umbral de size_pays cumplido (orden asc → último match).
                let size = cells.len() as u32;
                let mult = cc
                    .size_pays
                    .iter()
                    .filter(|(min, _)| size >= *min)
                    .max_by_key(|(min, _)| *min)
                    .map(|(_, m)| *m)
                    .unwrap_or(0);
                if mult == 0 {
                    continue;
                }
                let cell_mult = cells
                    .iter()
                    .filter_map(|&[r, w]| cell_mults.get(r).and_then(|c| c.get(w)).copied())
                    .max()
                    .unwrap_or(1);
                let mult_divisor = cc.mult_divisor.max(1);
                let amount = unit_bet.saturating_mul(mult).saturating_mul(cell_mult) / mult_divisor;
                total = total.saturating_add(amount);
                wins.push(MechanicWin {
                    kind: "cluster".to_string(),
                    symbol: sym.to_string(),
                    count: cells.len(),
                    ways: 0,
                    multiplier: mult,
                    cell_mult,
                    amount,
                    cells,
                });
            }
        }
    }
    (wins, total)
}

/// "Meteoritos" de cluster (Aurelia): sortea del MISMO stream RNG, en
/// orden fijo — cantidad (48%→2, si no 1), luego por cada meteorito
/// posición (rodillo, fila) y multiplicador (35%→x3, si no x2).
/// Se llama UNA vez por spin antes del eval inicial; en cascadas el mapa
/// persiste por posición y las celdas nuevas entran con mult 1.
fn draw_cell_mults(rng: &mut ChaCha20Rng, reel_count: usize, row_count: usize) -> Vec<Vec<u64>> {
    let mut map = vec![vec![1u64; row_count]; reel_count];
    let n = if rng.next_u64() % 100 < 48 { 2 } else { 1 };
    for _ in 0..n {
        let reel = (rng.next_u64() % reel_count.max(1) as u64) as usize;
        let row = (rng.next_u64() % row_count.max(1) as u64) as usize;
        if reel < reel_count && row < row_count {
            map[reel][row] = if rng.next_u64() % 100 < 35 { 3 } else { 2 };
        }
    }
    map
}

/// Cascada para mecánicas ways/cluster: elimina la UNIÓN de `cells` de
/// los wins anteriores, rellena cada rodillo (supervivientes compactan
/// hacia abajo, nuevos caen desde arriba con picks ponderados del mismo
/// stream) y re-evalúa hasta `max_cascades` o sin wins.
///
/// `cell_mults` sigue la misma geometría que el grid: las celdas nuevas
/// entran con mult 1, las superviventes conservan el suyo (meteoritos).
#[allow(clippy::too_many_arguments)]
fn run_wins_cascades(
    config: &SlotsConfig,
    table: &[SlotSymbol],
    weights: &[u32],
    rng: &mut ChaCha20Rng,
    grid: &[Vec<String>],
    initial_wins: &[MechanicWin],
    unit_bet: u64,
    mut cell_mults: Vec<Vec<u64>>,
) -> (Vec<CascadeRound>, u64) {
    let cc = match config.cascade.as_ref() {
        Some(c) if c.max_cascades > 0 => c,
        _ => return (Vec::new(), 0),
    };
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let mut current: Vec<Vec<String>> = grid.to_vec();
    current.resize_with(reel_count, Vec::new);
    for col in current.iter_mut() {
        col.resize(row_count, String::new());
    }
    cell_mults.resize_with(reel_count, || vec![1u64; row_count]);
    for col in cell_mults.iter_mut() {
        col.resize(row_count, 1);
    }
    let mut last_wins: Vec<MechanicWin> = initial_wins.to_vec();
    let mut rounds = Vec::new();
    let mut cascade_total: u64 = 0;

    for k in 1..=cc.max_cascades {
        if last_wins.is_empty() {
            break;
        }
        // Unión de celdas ganadoras (varios símbolos pueden solapar).
        let mut drop = vec![vec![false; row_count]; reel_count];
        for w in &last_wins {
            for &[r, w_] in &w.cells {
                if r < reel_count && w_ < row_count {
                    drop[r][w_] = true;
                }
            }
        }
        for reel in 0..reel_count {
            let survivors: Vec<(String, u64)> = (0..row_count)
                .filter(|&r| !drop[reel][r])
                .map(|r| (current[reel][r].clone(), cell_mults[reel][r]))
                .collect();
            let n_new = row_count.saturating_sub(survivors.len());
            let mut col: Vec<String> = Vec::with_capacity(row_count);
            let mut mcol: Vec<u64> = Vec::with_capacity(row_count);
            for _ in 0..n_new {
                let idx = weighted_index(rng, weights);
                col.push(table.get(idx).map(|s| s.id.clone()).unwrap_or_default());
                mcol.push(1);
            }
            for (s, m) in survivors {
                col.push(s);
                mcol.push(m);
            }
            current[reel] = col;
            cell_mults[reel] = mcol;
        }
        let (_lw, wins, win_total) = eval_mechanic(config, &current, unit_bet, &cell_mults);
        if wins.is_empty() {
            break;
        }
        let multiplier = cascade_mult(cc, k);
        let amount = win_total.saturating_mul(multiplier);
        cascade_total = cascade_total.saturating_add(amount);
        rounds.push(CascadeRound {
            grid: current.clone(),
            line_wins: Vec::new(),
            wins: wins.clone(),
            multiplier,
            total_win: amount,
        });
        last_wins = wins;
    }
    (rounds, cascade_total)
}

// ─── v4: Hold & Win ────────────────────────────────────────────────────

/// Re-sortea grids hasta cumplir el umbral de coins de `hold_win`
/// (feature buy). Cada intento consume reel_count×row_count picks del
/// MISMO stream → determinista; máx 500 intentos, si no llega devuelve
/// el último grid (el bonus simplemente no dispara).
fn roll_grid_for_hold_win(
    config: &SlotsConfig,
    table: &[SlotSymbol],
    weights: &[u32],
    rng: &mut ChaCha20Rng,
    reel_count: usize,
    row_count: usize,
) -> Vec<Vec<String>> {
    let Some(hw) = config.hold_win.as_ref() else {
        return roll_grid(table, weights, rng, reel_count, row_count);
    };
    let trigger = hw.trigger_count.max(1);
    let mut grid = roll_grid(table, weights, rng, reel_count, row_count);
    for _ in 0..500 {
        let coins = grid
            .iter()
            .flatten()
            .filter(|s| hw.coin_symbols.iter().any(|c| c == *s))
            .count();
        if coins >= trigger {
            return grid;
        }
        grid = roll_grid(table, weights, rng, reel_count, row_count);
    }
    grid
}

/// Hold & Win (Money Respin): si el grid inicial tiene ≥ trigger_count
/// coins, los pega y juega respins. Cada celda vacía sortea coin (peso
/// de `symbols`) o blank (`blank_weight`); cada coin nueva resetea el
/// contador. Devuelve None si no hubo trigger.
///
/// Orden RNG fijo por ronda: rodillo izq→der, fila arriba→abajo, un pick
/// por celda vacía. El board post-respin de cada ronda queda en `spins`
/// → verify reproduce el bonus completo.
fn run_hold_win(
    config: &SlotsConfig,
    hw: &HoldWinConfig,
    rng: &mut ChaCha20Rng,
    grid: &[Vec<String>],
    bet: u64,
) -> Option<HoldWinResult> {
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    let trigger = hw.trigger_count.max(1);

    // Valor de cada coin (symbol → mult de unit bet). Coin sin valor = 0.
    let coin_value = |sym: &str| -> u64 {
        hw.coin_values
            .iter()
            .find(|(id, _)| id == sym)
            .map(|(_, m)| *m)
            .unwrap_or(0)
    };

    // Board inicial: solo coins quedan pegados; el resto se limpia a "".
    let mut board = vec![vec![String::new(); row_count]; reel_count];
    let mut initial_coins = 0usize;
    for r in 0..reel_count {
        for w in 0..row_count {
            let s = grid
                .get(r)
                .and_then(|c| c.get(w))
                .cloned()
                .unwrap_or_default();
            if hw.coin_symbols.contains(&s) {
                board[r][w] = s;
                initial_coins += 1;
            }
        }
    }
    if initial_coins < trigger {
        return None;
    }

    let unit = bet / hw.bet_divisor.max(1);
    // El premio incluye los coins INICIALES del trigger, no solo los
    // que caen en respins.
    let mut acc: u64 = board
        .iter()
        .flatten()
        .map(|s| coin_value(s).saturating_mul(unit))
        .sum();

    // Tabla de refill: coins con el peso que tengan en `symbols`
    // (default 1 si no están) + blank con `blank_weight`.
    let mut refill: Vec<(String, u32)> = Vec::with_capacity(hw.coin_symbols.len() + 1);
    for coin in &hw.coin_symbols {
        let w = config
            .symbols
            .iter()
            .find(|s| s.id == *coin)
            .map(|s| s.weight)
            .unwrap_or(1)
            .max(1);
        refill.push((coin.clone(), w));
    }
    refill.push((String::new(), hw.blank_weight.max(1)));
    let weights: Vec<u32> = refill.iter().map(|(_, w)| *w).collect();

    let mut respins_left = hw.respins.max(1);
    let mut rounds = 0u32;
    let mut spins = Vec::new();

    loop {
        if respins_left == 0 || rounds >= hw.max_rounds {
            break;
        }
        respins_left -= 1;
        rounds += 1;
        let mut landed = 0usize;
        let mut round_add: u64 = 0;
        for r in 0..reel_count {
            for w in 0..row_count {
                if !board[r][w].is_empty() {
                    continue;
                }
                let idx = weighted_index(rng, &weights);
                let sym = refill.get(idx).map(|(s, _)| s.clone()).unwrap_or_default();
                board[r][w] = sym.clone();
                if !sym.is_empty() {
                    landed += 1;
                    round_add = round_add.saturating_add(coin_value(&sym).saturating_mul(unit));
                }
            }
        }
        acc = acc.saturating_add(round_add);
        spins.push(HoldWinSpin {
            grid: board.clone(),
            coins_landed: landed,
            round_win: acc,
        });
        // Clásico Money Respin: cada coin nueva resetea el contador a
        // `respins`; una ronda seca solo decrementa — el bonus termina
        // tras `respins` rondas secas consecutivas (o max_rounds).
        if landed > 0 {
            respins_left = hw.respins.max(1);
        }
    }

    Some(HoldWinResult {
        initial_coins,
        respins_used: rounds,
        spins,
        total_win: acc,
    })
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

/// Feature Buy (v4): fuerza un feature concreto pagando `cost_mult`× bet
/// (el precio lo define el integrador/API — el engine solo garantiza el
/// trigger). Hoy solo `"hold_win"`: re-sortea el grid hasta cumplir el
/// umbral de coins (máx 500 intentos, cada uno consume RNG del mismo
/// stream → sigue siendo determinista y verificable).
/// Feature desconocido o sin config → spin normal.
pub fn spin_with_feature_buy(
    config: &SlotsConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    pot_before: u64,
    feature: &str,
) -> SlotsSpin {
    let force = feature == "hold_win" && config.hold_win.is_some();
    spin_inner(config, rng, bet, pot_before, force, None)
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
    spin_inner(config, rng, bet, pot_before, false, None)
}

/// Spin con hold columns (v4.3): `held_cols` declara los rodillos a
/// retener — se sanitizan contra config (feature off / inválidos → se
/// ignoran). Los holds aplican SOLO al grid base: cascadas, features y
/// free spins sortean normal (documentado). Mismo stream RNG → mismo
/// resultado ante mismas seeds + mismo input.
pub fn spin_with_holds(
    config: &SlotsConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    pot_before: u64,
    held_cols: &[HeldColumn],
) -> SlotsSpin {
    spin_inner(config, rng, bet, pot_before, false, Some(held_cols))
}

/// Inner del spin — `force_hold_win` lo usa `spin_with_feature_buy`,
/// `held_cols` lo usa `spin_with_holds` (None = sin retención).
fn spin_inner(
    config: &SlotsConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    pot_before: u64,
    force_hold_win: bool,
    held_cols: Option<&[HeldColumn]>,
) -> SlotsSpin {
    let bet = bet.clamp(config.min_bet, config.max_bet);
    let mech = config.mechanic_kind();
    // Unit bet del modo: bet/n_lines en paylines; bet/bet_divisor en
    // ways/cluster (Aurelia usa /10 y /5 respectivamente).
    let unit_divisor = match mech {
        SlotMechanic::Paylines => config.paylines.len().max(1) as u64,
        SlotMechanic::Ways => config
            .ways_cfg()
            .map(|w| w.bet_divisor)
            .unwrap_or_else(default_ways_bet_divisor)
            .max(1),
        SlotMechanic::Cluster => config
            .cluster_cfg()
            .map(|c| c.bet_divisor)
            .unwrap_or_else(default_cluster_bet_divisor)
            .max(1),
    };
    let line_bet = bet / unit_divisor;

    let (table, weights) = symbol_table(config);
    let reel_count = config.reel_count();
    let row_count = config.row_count();
    // Hold columns: sanitiza el input del cliente (feature off o
    // columnas inválidas → ignoradas). Solo aplica al grid base.
    let held = held_cols
        .map(|cols| sanitize_holds(config, cols, reel_count, row_count))
        .unwrap_or_default();
    let held_reels: Vec<usize> = held.iter().map(|c| c.reel).collect();
    let grid = if force_hold_win {
        roll_grid_for_hold_win(config, &table, &weights, rng, reel_count, row_count)
    } else {
        roll_grid_maybe_held(&table, &weights, rng, reel_count, row_count, &held)
    };

    // Meteoritos (solo cluster con cell_multipliers): se sortean UNA vez
    // por spin, después del roll del grid y antes del eval — orden fijo
    // para que verify reproduzca el resultado completo.
    let cell_mults = match mech {
        SlotMechanic::Cluster
            if config
                .cluster_cfg()
                .map(|c| c.cell_multipliers)
                .unwrap_or(false) =>
        {
            draw_cell_mults(rng, reel_count, row_count)
        }
        _ => vec![vec![1u64; row_count]; reel_count],
    };

    let (line_wins, wins, mut total_win) = eval_mechanic(config, &grid, line_bet, &cell_mults);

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
    let (cascades, cascade_win) = match mech {
        SlotMechanic::Paylines => {
            run_cascades(config, &table, &weights, rng, &grid, &line_wins, line_bet)
        }
        _ => run_wins_cascades(
            config, &table, &weights, rng, &grid, &wins, line_bet, cell_mults,
        ),
    };
    total_win = total_win.saturating_add(cascade_win);

    // v4 Hold & Win: se evalúa sobre el grid INICIAL (post-eval, post-
    // cascada en orden de código pero lee `grid`, no los refills) y
    // consume RNG después de las cascadas y antes de los free spins.
    // Scatters/jackpot NO se re-evalúan acá (mismo criterio que cascadas).
    let hold_win = config
        .hold_win
        .as_ref()
        .and_then(|hw| run_hold_win(config, hw, rng, &grid, bet));
    if let Some(hw_res) = &hold_win {
        total_win = total_win.saturating_add(hw_res.total_win);
    }

    // v4.3 Bonus wheel: sortea UN segmento por peso sobre los scatters
    // del grid inicial. Consume RNG después de hold_win y antes de los
    // free spins — orden fijo para verify.
    let wheel = config.wheel.as_ref().and_then(|w| {
        if scatters < w.trigger_scatters || w.segments.is_empty() {
            return None;
        }
        let weights: Vec<u32> = w.segments.iter().map(|s| s.weight.max(1)).collect();
        let idx = weighted_index(rng, &weights);
        let seg = w.segments.get(idx)?;
        let win = bet.saturating_mul(seg.mult);
        total_win = total_win.saturating_add(win);
        Some(WheelResult {
            label: seg.label.clone(),
            mult: seg.mult,
            win,
        })
    });

    // Bonus de free spins: umbral de scatters, giros gratis a line_bet.
    let bonus = config.free_spins.as_ref().and_then(|fs| {
        if scatters < fs.trigger_scatters || fs.spins == 0 {
            return None;
        }
        let mut spins = Vec::with_capacity(fs.spins as usize);
        let mut bonus_win: u64 = 0;
        for _ in 0..fs.spins {
            let bgrid = roll_grid(&table, &weights, rng, reel_count, row_count);
            // Mismo criterio que el spin principal: meteoritos frescos por
            // free spin si el mechanic es cluster con cell_multipliers.
            let bmults = match mech {
                SlotMechanic::Cluster
                    if config
                        .cluster_cfg()
                        .map(|c| c.cell_multipliers)
                        .unwrap_or(false) =>
                {
                    draw_cell_mults(rng, reel_count, row_count)
                }
                _ => vec![vec![1u64; row_count]; reel_count],
            };
            let (blw, bw, bwin) = eval_mechanic(config, &bgrid, line_bet, &bmults);
            bonus_win += bwin;
            spins.push(BonusSpin {
                grid: bgrid,
                total_win: bwin,
                line_wins: blw,
                wins: bw,
            });
        }
        total_win += bonus_win;
        Some(BonusRound {
            spins,
            total_win: bonus_win,
        })
    });

    // v4.3 Pick bonus: ÚLTIMO consumidor de RNG del spin — baraja la
    // tabla de premios (Fisher-Yates) en posición fija. Los valores no
    // se serializan (`prizes` es serde-skip); el reveal es
    // resolve_pick_bonus reproduciendo el spin con el mismo nonce.
    // Scatters se cuentan del grid inicial (igual que wheel/free spins).
    let pick_bonus = config.pick_bonus.as_ref().and_then(|pb| {
        if scatters < pb.trigger_scatters || pb.prize_table.is_empty() || pb.picks == 0 {
            return None;
        }
        let mut prizes = pb.prize_table.clone();
        for i in (1..prizes.len()).rev() {
            let j = (rng.next_u64() % (i as u64 + 1)) as usize;
            prizes.swap(i, j);
        }
        let commit = blake3::hash(
            serde_json::to_string(&prizes)
                .unwrap_or_default()
                .as_bytes(),
        )
        .to_hex()
        .to_string();
        Some(PickBonusPending {
            options: prizes.len(),
            picks: pb.picks.min(prizes.len()),
            prizes_commit: commit,
            prizes,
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
        wins,
        hold_win,
        wheel,
        pick_bonus,
        held_reels,
    }
}

// ─── Math Cert (v4.2) ─────────────────────────────────────────────────

/// Reporte de certificación matemática: simulación de `spins` giros con
/// seed derivada de datos PÚBLICOS (game_id + config + params) — nadie
/// necesita el server_seed para reproducirlo. `cert_hash` es blake3 del
/// reporte canónico: cualquier auditor puede recalcularlo.
#[derive(Debug, Clone, Serialize)]
pub struct MathCertReport {
    pub engine: String,
    pub engine_version: String,
    pub game_id: String,
    /// blake3 de la config serializada — fija la matemática auditada.
    pub config_hash: String,
    /// Seed pública de la simulación (hex). Derivada, no secreta.
    pub cert_seed: String,
    pub spins: u64,
    pub bet: u64,
    pub total_wagered: u64,
    pub total_returned: u64,
    /// total_returned / total_wagered.
    pub rtp: f64,
    /// Desvío estándar del múltiplo devuelto por spin (win/bet).
    pub volatility: f64,
    /// Fracción de spins con ganancia > 0.
    pub hit_freq: f64,
    /// Mayor múltiplo de apuesta observado en la simulación.
    pub max_win_multiple: f64,
    /// true si el juego tiene jackpot configurado: el cert corre con
    /// pot_before=0 → el pozo progresivo NO participa de la simulación
    /// (su aporte depende del pozo vivo, no de la matemática base).
    pub jackpot_excluded: bool,
    /// blake3 del reporte canónico (este struct con cert_hash vacío).
    pub cert_hash: String,
}

/// Corre una simulación certificada de `spins` giros y devuelve métricas
/// + hash reproducible. Determinista: mismos (game_id, config, spins,
/// bet) → mismo reporte bit a bit, en cualquier máquina.
pub fn math_cert(config: &SlotsConfig, game_id: &str, spins: u64, bet: u64) -> MathCertReport {
    let spins = spins.max(1);
    let bet = bet.clamp(config.min_bet, config.max_bet);
    let config_json = serde_json::to_string(config).unwrap_or_default();
    let config_hash = blake3::hash(config_json.as_bytes()).to_hex().to_string();

    // Seed pública: blake3(domain | game_id | config | spins | bet).
    // No usa server_seed ni nonces del paquete → la certificación es
    // reproducible por cualquiera SIN reveal y no contamina el fairness
    // de las rondas reales.
    let mut h = blake3::Hasher::new();
    h.update(b"byebut-math-cert-v1|");
    h.update(game_id.as_bytes());
    h.update(b"|");
    h.update(config_json.as_bytes());
    h.update(b"|");
    h.update(&spins.to_le_bytes());
    h.update(&bet.to_le_bytes());
    let cert_seed_bytes = h.finalize();
    let cert_seed: [u8; 32] = *cert_seed_bytes.as_bytes();
    let mut rng = rng::game_rng(&cert_seed, "math-cert", 0);

    let mut total_win: u128 = 0;
    let mut hits = 0u64;
    let mut max_mult = 0f64;
    let mut sum_x = 0f64;
    let mut sum_x2 = 0f64;
    let bet_f = bet as f64;
    for _ in 0..spins {
        // pot_before=0: el jackpot progresivo no participa del cert.
        let s = spin_with_pot(config, &mut rng, bet, 0);
        let w = s.total_win;
        total_win += w as u128;
        if w > 0 {
            hits += 1;
        }
        let x = w as f64 / bet_f;
        sum_x += x;
        sum_x2 += x * x;
        if x > max_mult {
            max_mult = x;
        }
    }
    let n = spins as f64;
    let mean = sum_x / n;
    let var = (sum_x2 / n - mean * mean).max(0.0);
    let total_bet = bet as u128 * spins as u128;

    let mut report = MathCertReport {
        engine: "byebut-slots".into(),
        engine_version: "v4.2".into(),
        game_id: game_id.to_string(),
        config_hash,
        cert_seed: cert_seed_bytes.to_hex().to_string(),
        spins,
        bet,
        total_wagered: u64::try_from(total_bet).unwrap_or(u64::MAX),
        total_returned: u64::try_from(total_win).unwrap_or(u64::MAX),
        rtp: total_win as f64 / total_bet.max(1) as f64,
        volatility: var.sqrt(),
        hit_freq: hits as f64 / n,
        max_win_multiple: max_mult,
        jackpot_excluded: config.jackpot.is_some(),
        cert_hash: String::new(),
    };
    // Hash sobre la serialización canónica (orden de campos fijo por
    // declaración del struct → estable entre compilaciones).
    let canonical = serde_json::to_string(&report).unwrap_or_default();
    report.cert_hash = blake3::hash(canonical.as_bytes()).to_hex().to_string();
    report
}

/// Reveal del pick bonus (v4.3): reproduce el spin completo con el
/// MISMO stream RNG (mismas seeds+nonce → misma mesa barajada) y aplica
/// los índices elegidos por el jugador.
///
/// `indices`: exactamente `pending.picks` índices distintos < options.
/// Devuelve None si el spin no disparó pick bonus o los picks son
/// inválidos — el API lo traduce a 400.
///
/// NOTA: asume spin normal (sin feature buy). El API nunca expone
/// feature buy todavía; si se expone, el resolver necesita el flag.
pub fn resolve_pick_bonus(
    config: &SlotsConfig,
    rng: &mut ChaCha20Rng,
    bet: u64,
    indices: &[usize],
) -> Option<PickBonusResolution> {
    // Replay completo del spin — mismo consumo de RNG → misma mesa.
    // pot_before=0: el jackpot no afecta la mesa (scatters son del
    // grid, no del pozo) y el spin se descarta igual.
    let spin = spin_inner(config, rng, bet, 0, false, None);
    let pending = spin.pick_bonus?;
    if indices.len() != pending.picks {
        return None;
    }
    let mut seen = std::collections::HashSet::with_capacity(indices.len());
    for &i in indices {
        if i >= pending.options || !seen.insert(i) {
            return None;
        }
    }
    let bet = spin.bet;
    let picked_mults: Vec<u64> = indices.iter().map(|&i| pending.prizes[i]).collect();
    let win = picked_mults
        .iter()
        .fold(0u64, |a, &m| a.saturating_add(bet.saturating_mul(m)));
    Some(PickBonusResolution {
        options: pending.options,
        picks: pending.picks,
        chosen: indices.to_vec(),
        prizes: pending.prizes.clone(),
        picked_mults,
        win,
    })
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
        let multiplier = cascade_mult(cc, k);
        let amount = win_total.saturating_mul(multiplier);
        cascade_total = cascade_total.saturating_add(amount);
        rounds.push(CascadeRound {
            grid: current.clone(),
            line_wins: wins.clone(),
            wins: Vec::new(),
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
        syms.iter()
            .copied()
            .find(|s| *s != wild_id && !s.is_empty())?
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
                SlotSymbol {
                    id: "a".into(),
                    weight: 1,
                },
                SlotSymbol {
                    id: "b".into(),
                    weight: 1,
                },
                SlotSymbol {
                    id: "c".into(),
                    weight: 1,
                },
            ],
            wild: Some("w".into()),
            scatter: None,
            paytable: vec![
                PayEntry {
                    symbol: "a".into(),
                    pays: [10, 50, 200],
                },
                PayEntry {
                    symbol: "w".into(),
                    pays: [20, 100, 500],
                },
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    /// Config con scatter + free spins para tests de bonus.
    fn bonus_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![
                SlotSymbol {
                    id: "a".into(),
                    weight: 10,
                },
                SlotSymbol {
                    id: "b".into(),
                    weight: 10,
                },
                SlotSymbol {
                    id: "s".into(),
                    weight: 10,
                },
            ],
            wild: None,
            scatter: Some("s".into()),
            paytable: vec![
                PayEntry {
                    symbol: "a".into(),
                    pays: [10, 50, 200],
                },
                PayEntry {
                    symbol: "b".into(),
                    pays: [10, 50, 200],
                },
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
            assert!(
                ids.contains(&e.symbol.as_str()) || Some(e.symbol.as_str()) == cfg.wild.as_deref()
            );
        }
    }

    /// RTP real por simulación (50k spins, seed fija). Bounds amplios:
    /// el config MVP no está tuneado al decimal — el test verifica que la
    /// paytable no esté rota (ni regala ni devora todo). El RTP exacto
    /// se reporta en stdout para calibración futura.
    #[test]
    fn rtp_simulation_within_sane_bounds() {
        for cfg in [
            SlotsConfig::default_olympus(),
            SlotsConfig::default_classic(),
        ] {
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
            free_spins: Some(FreeSpinsConfig {
                trigger_scatters: 3,
                spins: 4,
            }),
            ..bonus_config()
        };
        // Forzar trigger: todos los símbolos son "s" (scatter) → scatters=15.
        let all_scatter = SlotsConfig {
            symbols: vec![SlotSymbol {
                id: "s".into(),
                weight: 1,
            }],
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
            symbols: vec![SlotSymbol {
                id: "s".into(),
                weight: 1,
            }],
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
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
            symbols: vec![SlotSymbol {
                id: "a".into(),
                weight: 1,
            }],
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
                mult_table: None,
            }),
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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
            mult_table: None,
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
            symbols: vec![SlotSymbol {
                id: "z".into(),
                weight: 1,
            }],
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
                mult_table: None,
            }),
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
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

    // ─── v3: mecánicas ways / cluster ─────────────────────────────────

    /// Config ways mínima: 1 símbolo "a" que siempre llena el grid →
    /// ways = row_count^reel_count en cada spin (determinista total).
    fn ways_always_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![SlotSymbol {
                id: "a".into(),
                weight: 1,
            }],
            wild: None,
            scatter: None,
            paytable: vec![PayEntry {
                symbol: "a".into(),
                pays: [10, 50, 200],
            }],
            scatter_pays: vec![],
            paylines: vec![],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: Some(3),
            rows: Some(3),
            cascade: None,
            mechanics: Some(MechanicsConfig {
                kind: SlotMechanic::Ways,
                ways: Some(WaysConfig {
                    bet_divisor: 10,
                    mult_divisor: 1,
                }),
                cluster: None,
                wild_weight: 3,
                scatter_weight: 2,
            }),
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    #[test]
    fn ways_pays_product_of_matches() {
        // 3×3 todo "a": ways = 3×3×3 = 27, len=3 → pays[0]=10.
        // unit = bet/10 = 1 (bet=10) → amount = 1×10×27 = 270.
        let cfg = ways_always_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        assert!(s.line_wins.is_empty());
        assert_eq!(s.wins.len(), 1);
        let w = &s.wins[0];
        assert_eq!(w.kind, "ways");
        assert_eq!(w.count, 3);
        assert_eq!(w.ways, 27);
        assert_eq!(w.amount, 270);
        assert_eq!(s.total_win, 270);
        assert_eq!(s.line_bet, 1); // bet / bet_divisor
    }

    #[test]
    fn ways_is_deterministic_same_seed() {
        let cfg = SlotsConfig::default_ways();
        let mut r1 = game_rng(b"srv", "cli", 9);
        let mut r2 = game_rng(b"srv", "cli", 9);
        let s1 = spin(&cfg, &mut r1, 100);
        let s2 = spin(&cfg, &mut r2, 100);
        assert_eq!(s1.grid, s2.grid);
        assert_eq!(s1.wins.len(), s2.wins.len());
        for (a, b) in s1.wins.iter().zip(s2.wins.iter()) {
            assert_eq!(a.amount, b.amount);
            assert_eq!(a.cells, b.cells);
        }
        assert_eq!(s1.total_win, s2.total_win);
        assert_eq!(s1.cascades.len(), s2.cascades.len());
    }

    #[test]
    fn ways_cascade_uses_mult_table() {
        // Config ways+cascada con tabla Aurelia: la 1ra cascada multiplica x1.
        let mut cfg = ways_always_config();
        cfg.cascade = Some(CascadeConfig {
            max_cascades: 3,
            mult_step: 1,
            mult_table: Some(vec![1, 2, 3]),
        });
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        // Grid siempre todo "a" → cada cascada vuelve a ganar 270.
        // mults: k=1→1, k=2→2, k=3→3 → total = 270 + 270+540+810.
        assert_eq!(s.cascades.len(), 3);
        assert_eq!(
            s.cascades.iter().map(|c| c.multiplier).collect::<Vec<_>>(),
            vec![1, 2, 3]
        );
        assert!(s.cascades.iter().all(|c| c.wins.len() == 1));
        assert_eq!(s.total_win, 270 + 270 + 540 + 810);
    }

    /// Config cluster mínima: 3×2 todo "a" → cluster de 6 ≥ min_size 4
    /// (reels clampea a 3..=6 — no se puede hacer 2×2).
    fn cluster_always_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![SlotSymbol {
                id: "a".into(),
                weight: 1,
            }],
            wild: None,
            scatter: None,
            paytable: vec![PayEntry {
                symbol: "a".into(),
                pays: [0, 0, 0],
            }],
            scatter_pays: vec![],
            paylines: vec![],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: Some(3),
            rows: Some(2),
            cascade: None,
            mechanics: Some(MechanicsConfig {
                kind: SlotMechanic::Cluster,
                ways: None,
                cluster: Some(ClusterConfig {
                    min_size: 4,
                    bet_divisor: 5,
                    size_pays: vec![(4, 7)],
                    cell_multipliers: false,
                    mult_divisor: 1,
                }),
                wild_weight: 3,
                scatter_weight: 2,
            }),
            hold_win: None,
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    #[test]
    fn cluster_pays_by_size() {
        // 3×2 todo "a": cluster size=6 → size_pays[(4,7)] → mult 7.
        // unit = bet/5 = 2 (bet=10) → amount = 2×7×1 = 14.
        let cfg = cluster_always_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        assert!(s.line_wins.is_empty());
        assert_eq!(s.wins.len(), 1);
        let w = &s.wins[0];
        assert_eq!(w.kind, "cluster");
        assert_eq!(w.count, 6);
        assert_eq!(w.multiplier, 7);
        assert_eq!(w.amount, 14);
        assert_eq!(s.total_win, 14);
    }

    #[test]
    fn cluster_below_min_size_pays_nothing() {
        // Grid 3×2 = 6 celdas máx → min_size=7 nunca se alcanza.
        let mut cfg = cluster_always_config();
        cfg.mechanics = Some(MechanicsConfig {
            kind: SlotMechanic::Cluster,
            ways: None,
            cluster: Some(ClusterConfig {
                min_size: 7,
                bet_divisor: 5,
                size_pays: vec![(4, 7)],
                cell_multipliers: false,
                mult_divisor: 1,
            }),
            wild_weight: 3,
            scatter_weight: 2,
        });
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..50 {
            assert!(spin(&cfg, &mut rng, 10).wins.is_empty());
        }
    }

    #[test]
    fn cluster_is_deterministic_with_cell_mults() {
        // cell_multipliers consume RNG → mismo seed debe reproducir todo,
        // incluyendo qué celdas quedaron multiplicadas (vía cascades/wins).
        let cfg = SlotsConfig::default_cluster();
        let mut r1 = game_rng(b"srv", "cli", 3);
        let mut r2 = game_rng(b"srv", "cli", 3);
        let s1 = spin(&cfg, &mut r1, 100);
        let s2 = spin(&cfg, &mut r2, 100);
        assert_eq!(s1.grid, s2.grid);
        assert_eq!(s1.total_win, s2.total_win);
        assert_eq!(s1.wins.len(), s2.wins.len());
        for (a, b) in s1.wins.iter().zip(s2.wins.iter()) {
            assert_eq!(a.amount, b.amount);
            assert_eq!(a.cell_mult, b.cell_mult);
        }
    }

    /// RTP simulado de las mecánicas v3/v4 (50k spins c/u). Mismo criterio
    /// que el test v1/v2: bounds amplios, el número real sale por stdout
    /// para calibración de `bet_divisor`/`size_pays`/`coin_values`.
    #[test]
    fn rtp_simulation_v3_mechanics() {
        for cfg in [
            SlotsConfig::default_ways(),
            SlotsConfig::default_cluster(),
            SlotsConfig::default_respins(),
            SlotsConfig::default_wheel(),
            SlotsConfig::default_pick(),
            SlotsConfig::default_hold(),
        ] {
            let mut rng = game_rng(b"rtp-v3-seed", "sim", 1);
            let n = 50_000u64;
            let bet = cfg.min_bet;
            let mut wagered = 0u64;
            let mut paid = 0u64;
            let mut pick_triggers = 0u64;
            for _ in 0..n {
                let s = spin(&cfg, &mut rng, bet);
                wagered += s.bet;
                paid += s.total_win;
                if s.pick_bonus.is_some() {
                    pick_triggers += 1;
                }
            }
            // Pick bonus: el win NO está en total_win (se revela con los
            // picks del jugador vía resolve_pick_bonus). Su EV es exacto
            // e independiente de la elección: picks × media(tabla) × bet
            // por trigger — se suma como contribución esperada.
            if let Some(pb) = &cfg.pick_bonus {
                if pick_triggers > 0 && !pb.prize_table.is_empty() {
                    let mean =
                        pb.prize_table.iter().sum::<u64>() as f64 / pb.prize_table.len() as f64;
                    let picks = pb.picks.min(pb.prize_table.len()) as f64;
                    paid += (pick_triggers as f64 * picks * mean * bet as f64) as u64;
                }
            }
            let rtp = paid as f64 / wagered as f64;
            let label = if cfg.hold_cols.is_some() {
                "Hold"
            } else if cfg.pick_bonus.is_some() {
                "Pick"
            } else if cfg.wheel.is_some() {
                "Wheel"
            } else if cfg.hold_win.is_some() {
                "HoldWin"
            } else {
                match cfg.mechanic_kind() {
                    SlotMechanic::Ways => "Ways",
                    SlotMechanic::Cluster => "Cluster",
                    SlotMechanic::Paylines => "Paylines",
                }
            };
            eprintln!("RTP v3 ({label}): {rtp:.4} over {n} spins");
            assert!(rtp > 0.50 && rtp < 1.50, "RTP {rtp} fuera de bounds sanos");
        }
    }

    // ─── v4: Hold & Win ────────────────────────────────────────────────

    /// Config donde todos los símbolos son coins → siempre trigger.
    /// "x" no es coin → las celdas no-coin quedan "" y los respins
    /// las rellenan (blank_weight 0 → todo refill es coin).
    fn holdwin_always_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![
                SlotSymbol {
                    id: "c1".into(),
                    weight: 1,
                },
                SlotSymbol {
                    id: "c2".into(),
                    weight: 1,
                },
                SlotSymbol {
                    id: "x".into(),
                    weight: 1,
                },
            ],
            wild: None,
            scatter: None,
            paytable: vec![],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: Some(3),
            rows: Some(3),
            cascade: None,
            mechanics: None,
            hold_win: Some(HoldWinConfig {
                coin_symbols: vec!["c1".into(), "c2".into()],
                // "x" no es coin → no cuenta para el trigger ni pega.
                trigger_count: 3,
                respins: 2,
                coin_values: vec![("c1".into(), 2), ("c2".into(), 5)],
                bet_divisor: 10,
                // blank_weight 0 → todo refill es coin → respins infinitos
                // hasta max_rounds.
                blank_weight: 0,
                max_rounds: 4,
            }),
            wheel: None,
            pick_bonus: None,
            hold_cols: None,
        }
    }

    #[test]
    fn hold_win_triggers_and_pays() {
        // Grid 3×3 mezcla coins+"x" → coins ≥ 3 casi siempre. unit = 1.
        // blank_weight=0 → el primer respin llena TODAS las celdas vacías
        // con coins → board lleno → la ronda siguiente no tiene vacías
        // (landed=0) → termina. respins_used ≤ max_rounds=4.
        let cfg = holdwin_always_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        let hw = s.hold_win.expect("debió disparar hold & win");
        assert!(hw.initial_coins >= 3);
        assert_eq!(hw.spins.len() as u32, hw.respins_used);
        assert!(hw.respins_used <= 4);
        for spin_hw in &hw.spins {
            // Celdas: coin o blank — nunca símbolos regulares.
            assert!(spin_hw
                .grid
                .iter()
                .flatten()
                .all(|c| c.is_empty() || c == "c1" || c == "c2"));
        }
        // round_win monótono creciente e incluye coins iniciales.
        for w in hw.spins.windows(2) {
            assert!(w[1].round_win >= w[0].round_win);
        }
        assert_eq!(hw.spins.last().unwrap().round_win, hw.total_win);
        assert!(hw.total_win > 0);
        assert_eq!(s.total_win, hw.total_win); // paytable vacío → solo bonus
    }

    #[test]
    fn hold_win_no_trigger_without_enough_coins() {
        // Grid 100% "x" (no-coin) → nunca trigger. Ojo: pesos en 0 NO
        // sirven (weighted_index hace fallback al último símbolo).
        let cfg = SlotsConfig {
            symbols: vec![SlotSymbol {
                id: "x".into(),
                weight: 1,
            }],
            ..holdwin_always_config()
        };
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..20 {
            assert!(spin(&cfg, &mut rng, 10).hold_win.is_none());
        }
    }

    #[test]
    fn hold_win_is_deterministic_same_seed() {
        let cfg = SlotsConfig::default_respins();
        let mut r1 = game_rng(b"srv", "cli", 11);
        let mut r2 = game_rng(b"srv", "cli", 11);
        let s1 = spin(&cfg, &mut r1, 50);
        let s2 = spin(&cfg, &mut r2, 50);
        match (&s1.hold_win, &s2.hold_win) {
            (Some(a), Some(b)) => {
                assert_eq!(a.initial_coins, b.initial_coins);
                assert_eq!(a.spins.len(), b.spins.len());
                for (x, y) in a.spins.iter().zip(b.spins.iter()) {
                    assert_eq!(x.grid, y.grid);
                    assert_eq!(x.round_win, y.round_win);
                }
                assert_eq!(a.total_win, b.total_win);
            }
            (None, None) => {}
            _ => panic!("hold_win divergente entre streams idénticos"),
        }
        assert_eq!(s1.total_win, s2.total_win);
    }

    #[test]
    fn feature_buy_forces_hold_win() {
        // Con feature buy "hold_win" el trigger es seguro (re-sorteo).
        let cfg = SlotsConfig::default_respins();
        for nonce in 0..5u64 {
            let mut rng = game_rng(b"srv", "cli", nonce);
            let s = spin_with_feature_buy(&cfg, &mut rng, 50, 0, "hold_win");
            assert!(
                s.hold_win.is_some(),
                "feature buy debió forzar hold_win (nonce {nonce})"
            );
        }
        // Feature desconocido → spin normal (puede o no disparar).
        let mut rng = game_rng(b"srv", "cli", 0);
        let _ = spin_with_feature_buy(&cfg, &mut rng, 50, 0, "nonexistent");
    }

    #[test]
    fn respins_factory_is_valid() {
        let cfg = SlotsConfig::default_respins();
        assert!(cfg.hold_win.is_some());
        let hw = cfg.hold_win.as_ref().unwrap();
        // Todo coin_symbol existe en symbols y tiene valor.
        for coin in &hw.coin_symbols {
            assert!(cfg.symbols.iter().any(|s| s.id == *coin));
            assert!(hw.coin_values.iter().any(|(id, _)| id == coin));
        }
        // Coins no están en paytable (no pagan en líneas).
        for e in &cfg.paytable {
            assert!(!hw.coin_symbols.contains(&e.symbol));
        }
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, cfg.min_bet);
        assert_eq!(s.grid.len(), cfg.reel_count());
    }

    #[test]
    fn v3_factories_are_valid() {
        for cfg in [SlotsConfig::default_ways(), SlotsConfig::default_cluster()] {
            // Mecánica seteada + config del modo presente.
            match cfg.mechanic_kind() {
                SlotMechanic::Ways => assert!(cfg.ways_cfg().is_some()),
                SlotMechanic::Cluster => assert!(cfg.cluster_cfg().is_some()),
                SlotMechanic::Paylines => panic!("factory v3 no puede ser paylines"),
            }
            // Símbolos de paytable existen en symbols o son wild/scatter.
            let ids: Vec<&str> = cfg.symbols.iter().map(|s| s.id.as_str()).collect();
            for e in &cfg.paytable {
                assert!(
                    ids.contains(&e.symbol.as_str())
                        || Some(e.symbol.as_str()) == cfg.wild.as_deref()
                        || Some(e.symbol.as_str()) == cfg.scatter.as_deref()
                );
            }
            // Grid respeta reels/rows configurados.
            let mut rng = game_rng(b"s", "c", 0);
            let s = spin(&cfg, &mut rng, cfg.min_bet);
            assert_eq!(s.grid.len(), cfg.reel_count());
            assert!(s.grid.iter().all(|c| c.len() == cfg.row_count()));
        }
    }

    #[test]
    fn math_cert_is_deterministic() {
        let cfg = SlotsConfig::default_ways();
        let a = math_cert(&cfg, "byebut-slots-ways", 5_000, cfg.min_bet);
        let b = math_cert(&cfg, "byebut-slots-ways", 5_000, cfg.min_bet);
        // Mismos inputs → reporte bit a bit idéntico (cert_hash incluido).
        assert_eq!(a.cert_hash, b.cert_hash);
        assert_eq!(a.cert_seed, b.cert_seed);
        assert_eq!(a.rtp, b.rtp);
        assert_eq!(a.cert_hash.len(), 64);
        // Distinto game_id → seed y hash distintos.
        let c = math_cert(&cfg, "otro-juego", 5_000, cfg.min_bet);
        assert_ne!(a.cert_seed, c.cert_seed);
        assert_ne!(a.cert_hash, c.cert_hash);
    }

    #[test]
    fn math_cert_metrics_are_sane() {
        // Ways calibrado ~0.94: el cert debe caer en rango creíble y
        // reportar hit_freq/volatilidad coherentes.
        let cfg = SlotsConfig::default_ways();
        let r = math_cert(&cfg, "byebut-slots-ways", 20_000, cfg.min_bet);
        assert!(
            (0.85..=1.05).contains(&r.rtp),
            "rtp={} fuera de rango",
            r.rtp
        );
        assert!(r.hit_freq > 0.0 && r.hit_freq <= 1.0);
        assert!(r.volatility > 0.0);
        assert!(r.max_win_multiple >= 0.0);
        assert_eq!(r.total_wagered, r.bet * r.spins);
        assert_eq!(r.jackpot_excluded, cfg.jackpot.is_some());

        // Respins tiene jackpot_excluded=false pero jackpot=None →
        // el flag solo se activa si hay jackpot configurado.
        let resp = math_cert(
            &SlotsConfig::default_respins(),
            "byebut-slots-respins",
            2_000,
            100,
        );
        assert!(resp.rtp > 0.0);
        assert!(!resp.jackpot_excluded);
    }

    #[test]
    fn wheel_factory_is_valid() {
        let cfg = SlotsConfig::default_wheel();
        let w = cfg.wheel.as_ref().expect("factory wheel debe tener wheel");
        assert_eq!(w.trigger_scatters, 3);
        assert!(!w.segments.is_empty());
        // Todo segmento tiene peso >0 y mult >0.
        for s in &w.segments {
            assert!(s.weight > 0 && s.mult > 0);
        }
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, cfg.min_bet);
        assert_eq!(s.grid.len(), cfg.reel_count());
    }

    #[test]
    fn wheel_triggers_on_scatters_and_pays_mult() {
        let cfg = SlotsConfig::default_wheel();
        let mut triggered = 0usize;
        let mut wins_ok = true;
        for nonce in 0..300u64 {
            let mut rng = game_rng(b"wheel-seed", "cli", nonce);
            let bet = cfg.min_bet;
            let s = spin(&cfg, &mut rng, bet);
            if let Some(w) = &s.wheel {
                triggered += 1;
                // win = mult × bet efectiva y está sumado al total.
                if w.win != w.mult * s.bet || s.total_win < w.win {
                    wins_ok = false;
                }
            }
        }
        assert!(triggered > 0, "300 spins sin un solo trigger de wheel");
        assert!(wins_ok, "wheel.win inconsistente con mult×bet");
    }

    #[test]
    fn wheel_is_deterministic_same_seed() {
        let cfg = SlotsConfig::default_wheel();
        let mut a = game_rng(b"srv", "cli", 42);
        let mut b = game_rng(b"srv", "cli", 42);
        let sa = spin(&cfg, &mut a, 10);
        let sb = spin(&cfg, &mut b, 10);
        assert_eq!(sa.wheel.is_some(), sb.wheel.is_some());
        if let (Some(wa), Some(wb)) = (&sa.wheel, &sb.wheel) {
            assert_eq!(wa.label, wb.label);
            assert_eq!(wa.mult, wb.mult);
            assert_eq!(wa.win, wb.win);
        }
    }

    // ─── v4.3: pick bonus ─────────────────────────────────────────────

    /// Spin que dispara pick bonus: todos los símbolos son scatter.
    fn pick_always_config() -> SlotsConfig {
        SlotsConfig {
            symbols: vec![
                SlotSymbol {
                    id: "s1".into(),
                    weight: 1,
                },
                SlotSymbol {
                    id: "s2".into(),
                    weight: 1,
                },
            ],
            wild: None,
            scatter: Some("s1".into()),
            paytable: vec![],
            scatter_pays: vec![],
            paylines: vec![vec![1, 1, 1, 1, 1]],
            min_bet: 10,
            max_bet: 100,
            rtp_target: 0.9,
            free_spins: None,
            jackpot: None,
            reels: Some(3),
            rows: Some(3),
            cascade: None,
            mechanics: None,
            hold_win: None,
            wheel: None,
            pick_bonus: Some(PickBonusConfig {
                trigger_scatters: 3,
                prize_table: vec![1, 2, 3, 5, 8, 13],
                picks: 2,
            }),
            hold_cols: None,
        }
    }

    #[test]
    fn pick_bonus_pending_hides_prizes() {
        let cfg = pick_always_config();
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        let pb = s.pick_bonus.as_ref().expect("debió disparar pick bonus");
        assert_eq!(pb.options, 6);
        assert_eq!(pb.picks, 2);
        // Los valores NO salen en el JSON del spin — solo el commit.
        let json = serde_json::to_string(&s).unwrap();
        assert!(json.contains("prizes_commit"));
        assert!(!json.contains("\"prizes\""), "prizes filtradas en JSON");
        // Pero en memoria están (barajadas = permutación de la tabla).
        let mut sorted = pb.prizes.clone();
        sorted.sort_unstable();
        assert_eq!(sorted, vec![1, 2, 3, 5, 8, 13]);
        assert_eq!(pb.prizes_commit.len(), 64);
    }

    #[test]
    fn resolve_pick_bonus_reveals_and_pays() {
        let cfg = pick_always_config();
        // Mismo nonce para spin y reveal → misma mesa.
        let indices = vec![0usize, 3];
        let mut rng1 = game_rng(b"srv", "cli", 7);
        let s = spin(&cfg, &mut rng1, 10);
        assert!(s.pick_bonus.is_some());

        let mut rng2 = game_rng(b"srv", "cli", 7);
        let res = resolve_pick_bonus(&cfg, &mut rng2, 10, &indices).expect("debió resolver");
        assert_eq!(res.chosen, indices);
        assert_eq!(res.options, 6);
        assert_eq!(res.picks, 2);
        // win = (prizes[0] + prizes[3]) × bet(10).
        let expected = (res.prizes[0] + res.prizes[3]) * 10;
        assert_eq!(res.win, expected);
        assert_eq!(res.picked_mults, vec![res.prizes[0], res.prizes[3]]);
        // Determinismo: segundo reveal idéntico.
        let mut rng3 = game_rng(b"srv", "cli", 7);
        let res2 = resolve_pick_bonus(&cfg, &mut rng3, 10, &indices).unwrap();
        assert_eq!(res.prizes, res2.prizes);
        assert_eq!(res.win, res2.win);
    }

    #[test]
    fn resolve_pick_bonus_rejects_bad_picks() {
        let cfg = pick_always_config();
        for bad in [
            vec![0usize],  // falta un pick
            vec![0, 0],    // repetido
            vec![0, 6],    // fuera de rango
            vec![0, 1, 2], // picks de más
        ] {
            let mut rng = game_rng(b"srv", "cli", 7);
            assert!(
                resolve_pick_bonus(&cfg, &mut rng, 10, &bad).is_none(),
                "picks inválidos aceptados: {bad:?}"
            );
        }
    }

    #[test]
    fn resolve_pick_bonus_none_without_trigger() {
        // Config sin pick_bonus → siempre None.
        let cfg = SlotsConfig::default_classic();
        let mut rng = game_rng(b"s", "c", 0);
        assert!(resolve_pick_bonus(&cfg, &mut rng, 10, &[0]).is_none());
    }

    // ─── v4.3: hold columns ───────────────────────────────────────────

    #[test]
    fn hold_columns_keep_declared_symbols() {
        let cfg = SlotsConfig::default_hold();
        // Spin normal para obtener un grid válido, luego hold reel 0.
        let mut rng = game_rng(b"srv", "cli", 3);
        let base = spin(&cfg, &mut rng, 10);
        let held = vec![HeldColumn {
            reel: 0,
            symbols: base.grid[0].clone(),
        }];
        // Mismo nonce → mismo stream; el reel 0 debe salir idéntico.
        let mut rng2 = game_rng(b"srv", "cli", 3);
        let s = spin_with_holds(&cfg, &mut rng2, 10, 0, &held);
        assert_eq!(s.held_reels, vec![0]);
        assert_eq!(s.grid[0], base.grid[0], "reel held debe conservar símbolos");
        // Los otros reels pueden diferir (distinto consumo de RNG).
        assert_eq!(s.grid.len(), 3);
    }

    #[test]
    fn hold_columns_sanitize_invalid_input() {
        let cfg = SlotsConfig::default_hold(); // max_holds = 2
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        let col = s.grid[0].clone();
        let bad = vec![
            HeldColumn {
                reel: 0,
                symbols: col.clone(),
            }, // válido
            HeldColumn {
                reel: 0,
                symbols: col.clone(),
            }, // duplicado → fuera
            HeldColumn {
                reel: 99,
                symbols: col.clone(),
            }, // reel inválido
            HeldColumn {
                reel: 1,
                symbols: vec!["x".into(); 3],
            }, // símbolo inválido
            HeldColumn {
                reel: 2,
                symbols: vec!["seven".into(); 2],
            }, // largo mal
        ];
        let mut rng2 = game_rng(b"s", "c", 0);
        let s2 = spin_with_holds(&cfg, &mut rng2, 10, 0, &bad);
        // Solo el primero sobrevive la sanitización.
        assert_eq!(s2.held_reels, vec![0]);
        assert_eq!(s2.grid[0], col);
    }

    #[test]
    fn hold_columns_ignored_when_feature_off() {
        let cfg = SlotsConfig::default_classic(); // sin hold_cols config
        let mut rng = game_rng(b"s", "c", 0);
        let s = spin(&cfg, &mut rng, 10);
        let held = vec![HeldColumn {
            reel: 0,
            symbols: s.grid[0].clone(),
        }];
        let mut rng2 = game_rng(b"s", "c", 0);
        let s2 = spin_with_holds(&cfg, &mut rng2, 10, 0, &held);
        assert!(s2.held_reels.is_empty(), "feature off debe ignorar holds");
        // Y el resultado es idéntico al spin sin holds (mismo stream).
        assert_eq!(s2.grid, s.grid);
    }

    #[test]
    fn hold_columns_deterministic_same_input() {
        let cfg = SlotsConfig::default_hold();
        let mut rng = game_rng(b"s", "c", 11);
        let s = spin(&cfg, &mut rng, 10);
        let held = vec![
            HeldColumn {
                reel: 0,
                symbols: s.grid[0].clone(),
            },
            HeldColumn {
                reel: 2,
                symbols: s.grid[2].clone(),
            },
        ];
        let mut a = game_rng(b"s", "c", 5);
        let mut b = game_rng(b"s", "c", 5);
        let sa = spin_with_holds(&cfg, &mut a, 10, 0, &held);
        let sb = spin_with_holds(&cfg, &mut b, 10, 0, &held);
        assert_eq!(sa.grid, sb.grid);
        assert_eq!(sa.total_win, sb.total_win);
    }
}
