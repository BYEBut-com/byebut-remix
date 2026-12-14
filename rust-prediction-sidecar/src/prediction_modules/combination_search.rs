//! Combination Search — "MCTS-lite" offline sobre el historial de ejecución.
//!
//! Idea AlphaZero aplicada a predicción: en vez de esperar a que el Hedge
//! online converja, este módulo **juega el pasado hacia adelante** —
//! walk-forward sobre `PredictionExecutionRecord` — probando qué SUBSET de
//! métodos del ensemble, con qué pesos, minimiza el error real observado.
//!
//! Diseño honesto:
//! - Los pesos de cada candidato se aprenden con el MISMO algoritmo que
//!   producción (Hedge/exponential weights, η configurable) pero en replay
//!   cronológico: para evaluar el fold i solo se usan records de folds < i.
//!   Nada de leakage: el pasado entrena, el futuro evalúa.
//! - Un candidato solo es "eligible_for_promotion" si gana en ≥60% de los
//!   folds Y mejora el baseline ≥5% — umbral anti-overfit explícito.
//! - Baselines de comparación: `uniform_all` (media simple) y
//!   `current_hedge` (los pesos que el forecaster tiene hoy en producción).
//! - Read-only: este módulo NUNCA adopta estrategias. Solo reporta
//!   `StrategyCandidate`s con evidencia para que una capa superior decida.
//!
//! Datos: usa `ensemble_members` cuando existe (votos por método) y cae al
//! record-level (method_id único) cuando no — así dominios sin ensemble
//! también se pueden comparar (p.ej. "timing_stats" vs "ml_v1" sueltos).

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::{is_valid_extra_dim, PredictionExecutionRecord};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::path::PathBuf;

// ============================================================================
// CONSTANTES (umbrales anti-overfit — mismos criterios que battery/legitimacy)
// ============================================================================

/// Mínimo de records para correr la búsqueda (por debajo → insufficient_data).
pub const MIN_SAMPLES: usize = 30;
/// Mínimo de métodos distintos observados.
pub const MIN_METHODS: usize = 2;
/// Folds walk-forward por defecto.
pub const DEFAULT_FOLDS: usize = 5;
/// η de Hedge para el replay offline (mismo default que EnsembleForecaster).
pub const REPLAY_ETA: f64 = 0.5;
/// Cap del subset ganador en greedy forward selection.
pub const MAX_SUBSET_SIZE: usize = 6;
/// Cuántos rounds de bootstrap de residuos corre el robustness check por
/// candidato (0 = desactivado). 25 es suficiente para una win-rate estable.
pub const DEFAULT_ROBUSTNESS_ROUNDS: usize = 25;
/// Seed fija del PRNG → reportes reproducibles entre runs.
const ROBUSTNESS_SEED: u64 = 0x9E3779B97F4A7C15;

/// Umbral de mejora mínima vs baseline para promoción (%).
pub const PROMOTION_MIN_DELTA_PCT: f64 = 5.0;
/// Fracción mínima de folds ganados para promoción.
pub const PROMOTION_MIN_FOLD_WIN_RATE: f64 = 0.60;
/// Cobertura mínima: fracción de records del fold donde la estrategia
/// produjo al menos una predicción (si no, score = None/descartado).
pub const MIN_COVERAGE: f64 = 0.30;
/// λ default para `robust_score = mean(fold_scores) − λ·stddev(fold_scores)`
/// (override: env `BYEBUT_SEARCH_RISK_LAMBDA`). 0.5 penaliza ~media desviación.
pub const DEFAULT_RISK_LAMBDA: f64 = 0.5;
/// Rango válido para `BYEBUT_SEARCH_FOLDS` (override de DEFAULT_FOLDS).
pub const FOLDS_ENV_MIN: usize = 3;
pub const FOLDS_ENV_MAX: usize = 10;
/// Error relativo máximo por celda (|p-a|/max(|p|,|a|)) — clampea outliers.
const MAX_CELL_ERROR: f64 = 1.0;
const EPS: f64 = 1e-6;

// ============================================================================
// TIPOS
// ============================================================================

/// Una observación walk-forward: UN record histórico evaluado en UNA
/// dimensión de outcome ("impact"/"cost"/"time_hours" o una dim extra como
/// "lcoe_usd_mwh"). Es el "estado del tablero" de una partida.
#[derive(Debug, Clone)]
struct RecordObservation {
    executed_at: DateTime<Utc>,
    /// Outcome real en la dimensión buscada.
    actual: f64,
    /// Predicción del predictor deployado en esa dimensión (None = no
    /// votó) — insumo del residual bootstrap del robustness check.
    record_pred: Option<f64>,
    /// (method_id, predicción en la dim | None=no votó) — un método
    /// aparece una sola vez por record.
    votes: Vec<(String, Option<f64>)>,
}

/// Estrategia candidata: subset de métodos + pesos aprendidos por replay.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyCandidate {
    /// ID determinista: "{Domain:?}:method1+method2+..." — estable entre runs.
    pub strategy_id: String,
    pub methods: Vec<String>,
    /// Pesos normalizados (suman 1) aprendidos por replay Hedge sobre TODO
    /// el historial del dominio (no solo el learn window).
    pub weights: HashMap<String, f64>,
    /// Score walk-forward global OOS (media de los fold scores; menor = mejor).
    /// Este ES el score out-of-sample de la métrica WFE.
    pub walkforward_score: f64,
    /// Score por fold (mismo orden cronológico que los datos).
    pub fold_scores: Vec<f64>,
    /// Score IN-SAMPLE walk-forward (WFE): media de los fold-scores IS — los
    /// pesos aprendidos en train_i evaluados sobre el MISMO train_i (el fit).
    /// `None` si ningún fold tuvo entrenamiento (p.ej. folds=1) o si la
    /// cobertura IS no alcanzó MIN_COVERAGE en ningún fold.
    #[serde(default)]
    pub is_score: Option<f64>,
    /// Walk-Forward Efficiency adaptada a métricas de error (menor=mejor):
    /// `wfe = is_score / walkforward_score` — 1.0 = cero degradación OOS,
    /// →0 = overfit severo, >1 posible si el régimen futuro favorece al
    /// modelo (se reporta tal cual). `None` cuando no es computable
    /// honestamente (ver `walkforward_efficiency`). Nunca se fabrica.
    #[serde(default)]
    pub walkforward_efficiency: Option<f64>,
    /// Score robusto risk-adjusted: `mean(fold_scores) − λ·stddev(fold_scores)`
    /// (stddev poblacional, λ de `SearchConfig::risk_lambda`). Se reporta
    /// AL LADO de `walkforward_score` — no lo reemplaza (backward compat) —
    /// y se usa como tiebreaker en el ranking final de candidatos.
    #[serde(default)]
    pub robust_score: Option<f64>,
    /// Fold scores del baseline `uniform_all` para comparación por fold.
    pub baseline_fold_scores: Vec<f64>,
    /// Fold scores del baseline `current_hedge` (pesos productivos actuales).
    pub current_hedge_fold_scores: Vec<f64>,
    /// Folds donde el candidato batió a uniform_all.
    pub folds_won_vs_uniform: usize,
    /// Folds donde el candidato batió a current_hedge.
    pub folds_won_vs_current: usize,
    /// Mejora relativa vs uniform_all (%): (baseline - score)/baseline * 100.
    pub delta_pct_vs_uniform: f64,
    /// Mejora relativa vs current_hedge (%).
    pub delta_pct_vs_current: f64,
    /// records × folds evaluados (tamaño del fold más chico × n folds).
    pub records_used: usize,
    /// true si pasa los umbrales de promoción (≥60% folds + ≥5% mejora).
    pub eligible_for_promotion: bool,
    /// Robustness check por bootstrap de residuos (None si desactivado o
    /// el candidato no es evaluable). Responde: ¿la estrategia aguanta si
    /// los outcomes tienen el ruido que el predictor cometió históricamente?
    #[serde(default)]
    pub robustness: Option<RobustnessReport>,
    /// Qué learner produjo los pesos: "hedge_replay" (default histórico) o
    /// "genetic_ga" (rust-math-engine). None en reportes viejos.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub learner: Option<String>,
}

/// Resultado del robustness check: el candidato vs baseline uniform_all
/// sobre `rounds` mundos sintéticos donde cada outcome fue perturbado por
/// un residuo firmado sampleado del pool empírico del dominio.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RobustnessReport {
    pub rounds: usize,
    /// Rounds donde el candidato ganó al baseline uniform_all.
    pub candidate_wins: usize,
    pub baseline_wins: usize,
    pub ties: usize,
    /// candidate_wins / rounds.
    pub win_rate: f64,
    /// Score walk-forward medio del candidato sobre los mundos sintéticos.
    pub candidate_score_mean: f64,
    /// Score walk-forward medio del baseline.
    pub baseline_score_mean: f64,
    /// Semilla usada (reproducibilidad).
    pub seed: u64,
}

/// Reporte por dominio × dimensión de outcome.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomainSearchReport {
    pub domain: String,
    /// Dimensión de outcome evaluada: "impact"/"cost"/"time_hours" o una
    /// dim extra ("lcoe_usd_mwh"...). Cada reporte mide UNA dimensión —
    /// los scores no se promedian entre dims (evita mezclar escalas).
    #[serde(default = "default_dimension")]
    pub dimension: String,
    pub status: String, // "ok" | "insufficient_data"
    pub records_total: usize,
    pub records_with_votes: usize,
    pub methods_available: Vec<String>,
    pub folds: usize,
    /// Ventana de entrenamiento usada en el replay (`0` = todo el historial;
    /// `N>0` = últimos N records antes de cada fold — regime adaptation).
    #[serde(default)]
    pub train_window: usize,
    pub min_samples_required: usize,
    pub candidates: Vec<StrategyCandidate>,
    /// Nota metodológica para el consumidor.
    pub methodology: String,
}

// ============================================================================
// CONSTRUCCIÓN DE OBSERVACIONES
// ============================================================================

/// Convierte un `PredictionExecutionRecord` en una `RecordObservation`
/// para la dimensión `dim`. Devuelve None si el record no tiene outcome
/// en esa dim (un record sin `outcomes[dim]` no participa de su búsqueda).
/// - Con `ensemble_members`: cada miembro es un voto vía `prediction_for`
///   (triple: `predicted > 0`; extras: presencia de clave).
/// - Sin members: el record mismo vota con su `method_id` (o "ensemble").
fn to_observation(r: &PredictionExecutionRecord, dim: &str) -> Option<RecordObservation> {
    // Records smoke/sintéticos no participan del search — sus métodos
    // (smoke_*/test_*) no son candidatos de estrategia productiva.
    if crate::prediction_modules::learning_engine::is_smoke_record(r) {
        return None;
    }
    let actual = r.outcome_actual(dim).filter(|v| v.is_finite())?;
    let record_pred = record_dim_prediction(r, dim);
    let mut votes: Vec<(String, Option<f64>)> = Vec::new();

    if !r.ensemble_members.is_empty() {
        for m in &r.ensemble_members {
            // Votos de métodos sintéticos (smoke_*/test_*) se descartan
            // aunque el record no esté flaggeado — defensa extra para
            // records mixtos históricos.
            if crate::prediction_modules::learning_engine::is_synthetic_method_id(&m.method_id) {
                continue;
            }
            votes.push((
                m.method_id.clone(),
                m.prediction_for(dim).filter(|v| v.is_finite()),
            ));
        }
    } else {
        let method = r
            .method_id
            .clone()
            .unwrap_or_else(|| "ensemble".to_string());
        if crate::prediction_modules::learning_engine::is_synthetic_method_id(&method) {
            return None;
        }
        votes.push((method, record_pred));
    }

    Some(RecordObservation {
        executed_at: r.executed_at,
        actual,
        record_pred,
        votes,
    })
}

/// Predicción del record completo en `dim` con la convención de voto:
/// el triple canónico exige `predicted > 0` (legacy — 0 = "no predije
/// esto"); las dims extra votan por presencia de clave en `outcomes`
/// (el valor puede ser ≤0: retornos %, LCOE negativo no existe pero
/// variaciones sí).
fn record_dim_prediction(r: &PredictionExecutionRecord, dim: &str) -> Option<f64> {
    let p = r.outcome_predicted(dim)?;
    if matches!(dim, "impact" | "cost" | "time_hours") {
        positive(p)
    } else {
        p.is_finite().then_some(p)
    }
}

fn positive(v: f64) -> Option<f64> {
    if v > 0.0 && v.is_finite() {
        Some(v)
    } else {
        None
    }
}

// ============================================================================
// SCORING
// ============================================================================

/// Error relativo de una celda: |p − a| / max(|p|, |a|), clampeado a [0,1].
/// Denominador simétrico: no castiga más a quien sobreestima que a quien
/// subestima (a diferencia del accuracy del learning engine que usa |p|).
fn cell_error(predicted: f64, actual: f64) -> f64 {
    let denom = predicted.abs().max(actual.abs()).max(EPS);
    ((predicted - actual).abs() / denom).min(MAX_CELL_ERROR)
}

/// Score de una estrategia (subset + pesos) sobre un slice de observaciones.
/// Devuelve None si la cobertura es < MIN_COVERAGE (la estrategia no puede
/// opinar sobre la mayoría de los casos → no es evaluable honestamente).
fn score_slice(obs: &[RecordObservation], weights: &HashMap<String, f64>) -> Option<f64> {
    let mut errs: Vec<f64> = Vec::new();
    let mut covered = 0usize;

    for o in obs {
        // Votos de la estrategia en la dimensión de la observación.
        let mut num = 0.0;
        let mut den = 0.0;
        for (m, vote) in &o.votes {
            if let (Some(w), Some(p)) = (weights.get(m), vote) {
                if *w > 0.0 {
                    num += w * p;
                    den += w;
                }
            }
        }
        if den > f64::EPSILON {
            let fused = num / den;
            covered += 1;
            errs.push(cell_error(fused, o.actual));
        }
    }

    if obs.is_empty() || (covered as f64 / obs.len() as f64) < MIN_COVERAGE {
        return None;
    }
    if errs.is_empty() {
        return None;
    }
    Some(errs.iter().sum::<f64>() / errs.len() as f64)
}

// ============================================================================
// REPLAY HEDGE (aprendizaje de pesos offline — mismo algoritmo que prod)
// ============================================================================

/// Accuracy de un voto en un record: `1 − error_relativo` clampeado a
/// [0,1]. Misma filosofía que `EnsembleForecaster::member_accuracy` pero
/// con denominador simétrico. `None` si el método no votó la dimensión.
fn vote_accuracy(vote: Option<f64>, actual: f64) -> Option<f64> {
    let p = vote?;
    let err = cell_error(p, actual);
    Some((1.0 - err).clamp(0.0, 1.0))
}

/// Replay cronológico de Hedge sobre `train_obs` restringido a `methods`.
/// Devuelve pesos softmax normalizados (todos los métodos del subset,
/// incluidos los que nunca votaron → peso base e^0).
fn replay_weights(
    train_obs: &[RecordObservation],
    methods: &BTreeSet<String>,
    eta: f64,
) -> HashMap<String, f64> {
    let mut logw: HashMap<String, f64> = methods.iter().map(|m| (m.clone(), 0.0)).collect();

    for o in train_obs {
        for (m, vote) in &o.votes {
            if !methods.contains(m) {
                continue;
            }
            if let Some(acc) = vote_accuracy(*vote, o.actual) {
                *logw.entry(m.clone()).or_insert(0.0) += eta * acc;
            }
        }
    }

    // Softmax con max-subtract (mismo patrón que normalized_weights).
    let max_log = logw.values().copied().fold(f64::NEG_INFINITY, f64::max);
    let mut out = HashMap::new();
    let mut sum = 0.0;
    for (m, lw) in &logw {
        let w = (lw - max_log).exp();
        out.insert(m.clone(), w);
        sum += w;
    }
    if sum > f64::EPSILON {
        for v in out.values_mut() {
            *v /= sum;
        }
    }
    out
}

fn uniform_weights(methods: &BTreeSet<String>) -> HashMap<String, f64> {
    if methods.is_empty() {
        return HashMap::new();
    }
    let w = 1.0 / methods.len() as f64;
    methods.iter().map(|m| (m.clone(), w)).collect()
}

// ============================================================================
// LEARNER GENÉTICO (rust-math-engine) — pesos por algoritmo genético
// ============================================================================
//
// Misma disciplina walk-forward que Hedge: el GA corre SOLO sobre train_i y
// sus pesos se evalúan congelados en fold i. La fitness es el negativo del
// `score_slice` (error walk-forward menor = mejor). Sin leakage.

/// GA acotado: población/generaciones chicas — corre una vez por fold por
/// candidato refinado, no en el greedy loop.
const GA_POPULATION: usize = 32;
const GA_GENERATIONS: usize = 40;

/// Genes [0..1] → pesos normalizados (negativos clampean a 0; todo-cero →
/// uniforme, nunca NaN).
fn weights_from_genes(methods: &[String], genes: &[f64]) -> HashMap<String, f64> {
    let mut out = HashMap::with_capacity(methods.len());
    let mut sum = 0.0;
    for (m, g) in methods.iter().zip(genes.iter()) {
        let w = g.max(0.0);
        out.insert(m.clone(), w);
        sum += w;
    }
    if sum <= EPS {
        return uniform_weights(&methods.iter().cloned().collect());
    }
    for v in out.values_mut() {
        *v /= sum;
    }
    out
}

/// Seed determinista por (subset, train): hash simple de nombres + largo +
/// timestamp del último record — mismo input → mismo GA → mismo resultado.
fn ga_seed(methods: &BTreeSet<String>, train: &[RecordObservation]) -> u64 {
    let mut h: u64 = 0xCBF29CE484222325;
    for m in methods {
        for b in m.bytes() {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001B3);
        }
    }
    h ^= train.len() as u64;
    if let Some(last) = train.last() {
        h ^= last.executed_at.timestamp_millis() as u64;
    }
    h | 1
}

/// Aprende pesos por algoritmo genético sobre `train`. Devuelve pesos
/// normalizados; si el GA no produce nada válido → uniform (cold-start
/// honesto, igual que fold 0 del Hedge).
fn ga_learn_weights(
    train: &[RecordObservation],
    methods: &BTreeSet<String>,
) -> HashMap<String, f64> {
    let ms: Vec<String> = methods.iter().cloned().collect();
    if ms.len() < 2 || train.len() < MIN_SAMPLES {
        return uniform_weights(methods);
    }
    let cfg = rust_math_engine::GeneticConfig {
        gene_dim: ms.len(),
        bounds: (0.0, 1.0),
        population: GA_POPULATION,
        generations: GA_GENERATIONS,
        tournament_size: 3,
        mutation_rate: 0.15,
        mutation_sigma: 0.25,
        seed: ga_seed(methods, train),
        elite_fraction: 0.1,
    };
    let result = rust_math_engine::genetic_optimize(&cfg, |genes| {
        let w = weights_from_genes(&ms, genes);
        // score_slice: error menor = mejor → fitness = -error; None
        // (cobertura insuficiente) = -inf para que el GA lo evite.
        match score_slice(train, &w) {
            Some(s) if s.is_finite() => -s,
            _ => f64::NEG_INFINITY,
        }
    });
    match result {
        Ok(r) if r.best_fitness.is_finite() => weights_from_genes(&ms, &r.best_genes),
        _ => uniform_weights(methods),
    }
}

/// Learner GA como WeightLearner (firma uniforme para walkforward_scores).
fn ga_learner(train: &[RecordObservation], methods: &BTreeSet<String>) -> HashMap<String, f64> {
    ga_learn_weights(train, methods)
}

// ============================================================================
// WALK-FORWARD
// ============================================================================

/// Divide observaciones ordenadas cronológicamente en `folds` chunks
/// contiguos (último fold absorbe el resto si no divide parejo).
fn split_folds(obs: &[RecordObservation], folds: usize) -> Vec<&[RecordObservation]> {
    let n = obs.len();
    let folds = folds.max(2).min(n);
    let base = n / folds;
    let mut out = Vec::with_capacity(folds);
    let mut start = 0;
    for i in 0..folds {
        let end = if i == folds - 1 { n } else { start + base };
        out.push(&obs[start..end]);
        start = end;
    }
    out
}

/// Slice de entrenamiento que precede al fold que termina en `end`.
/// `window == 0` → TODO el historial previo (comportamiento original).
/// `window > 0` → solo los últimos `window` records antes del fold
/// (rolling training window / regime adaptation: los pesos dejan de
/// arrastrar regímenes que ya no aplican — clave cuando llegan oráculos
/// de dominios/regímenes distintos). Nunca devuelve slice vacío si
/// `end > 0` (`saturating_sub` garantiza inicio 0 como piso).
fn train_slice(obs: &[RecordObservation], end: usize, window: usize) -> &[RecordObservation] {
    if window == 0 {
        &obs[..end]
    } else {
        &obs[end.saturating_sub(window)..end]
    }
}

/// Evalúa una estrategia con walk-forward: para cada fold i, los pesos se
/// aprenden con replay Hedge sobre el slice de entrenamiento previo al fold
/// (`train_window == 0` → todos los records anteriores; `>0` → últimos N)
/// y se evalúan congelados sobre el fold i. Fold 0 usa pesos uniformes
/// (cold-start honesto).
///
/// Devuelve los scores por fold (None donde la estrategia no cubre).
fn walkforward_fold_scores(
    obs_sorted: &[RecordObservation],
    methods: &BTreeSet<String>,
    folds: usize,
    eta: f64,
    train_window: usize,
) -> Vec<Option<f64>> {
    walkforward_scores(obs_sorted, methods, folds, eta, train_window, false).0
}

/// Walk-forward completo: devuelve `(oos_scores, is_scores)`.
/// - `oos[i]`: pesos aprendidos en train_i, evaluados congelados sobre fold i
///   (fuera de muestra — el `walkforward_score` de siempre).
/// - `is[i]`: los MISMOS pesos_i evaluados sobre train_i (dentro de muestra —
///   el "fit" contra el que se mide la degradación OOS para WFE). Fold 0 →
///   None (pesos uniformes, no hay entrenamiento que medir). Con
///   `with_is = false` el scoring IS se saltea (robustness bootstrap no lo
///   necesita — ahorra folds−1 `score_slice` sobre slices grandes).
/// Learner de pesos plugable: dado el slice de entrenamiento y el subset de
/// métodos, devuelve pesos normalizados. Default productivo = Hedge replay;
/// `genetic_ga` = algoritmo genético de rust-math-engine (misma disciplina
/// walk-forward: aprende solo en train_i, evalúa congelado en fold i).
type WeightLearner<'a> =
    &'a dyn Fn(&[RecordObservation], &BTreeSet<String>) -> HashMap<String, f64>;

fn learner_with_eta(
    eta: f64,
) -> impl Fn(&[RecordObservation], &BTreeSet<String>) -> HashMap<String, f64> {
    move |train, methods| replay_weights(train, methods, eta)
}

fn walkforward_scores(
    obs_sorted: &[RecordObservation],
    methods: &BTreeSet<String>,
    folds: usize,
    eta: f64,
    train_window: usize,
    with_is: bool,
) -> (Vec<Option<f64>>, Vec<Option<f64>>) {
    walkforward_scores_with_learner(
        obs_sorted,
        methods,
        folds,
        train_window,
        with_is,
        &learner_with_eta(eta),
    )
}

/// Variante con learner inyectable (Hedge o GA).
fn walkforward_scores_with_learner(
    obs_sorted: &[RecordObservation],
    methods: &BTreeSet<String>,
    folds: usize,
    train_window: usize,
    with_is: bool,
    learn: WeightLearner,
) -> (Vec<Option<f64>>, Vec<Option<f64>>) {
    let chunks = split_folds(obs_sorted, folds);
    let mut oos = Vec::with_capacity(chunks.len());
    let mut is = Vec::with_capacity(chunks.len());
    let mut train_end = 0usize;

    for (i, chunk) in chunks.iter().enumerate() {
        let train = train_slice(obs_sorted, train_end, train_window);
        let (weights, learned) = if i == 0 || train_end == 0 {
            (uniform_weights(methods), false)
        } else {
            (learn(train, methods), true)
        };
        oos.push(score_slice(chunk, &weights));
        is.push(if with_is && learned {
            score_slice(train, &weights)
        } else {
            None
        });
        train_end += chunk.len();
    }
    (oos, is)
}

/// Fold scores de una estrategia con pesos FIJOS (sin replay): para baselines
/// estáticos como uniform_all o current_hedge.
fn static_fold_scores(
    obs_sorted: &[RecordObservation],
    weights: &HashMap<String, f64>,
    folds: usize,
) -> Vec<Option<f64>> {
    split_folds(obs_sorted, folds)
        .iter()
        .map(|chunk| score_slice(chunk, weights))
        .collect()
}

/// Score global = media de los fold scores disponibles (ponderada por nada —
/// folds ya son contiguos; si un fold no cubre se excluye y se reporta).
fn aggregate(scores: &[Option<f64>]) -> Option<f64> {
    let vals: Vec<f64> = scores.iter().flatten().copied().collect();
    if vals.is_empty() {
        None
    } else {
        Some(vals.iter().sum::<f64>() / vals.len() as f64)
    }
}

/// Walk-Forward Efficiency adaptada a métricas de ERROR (menor = mejor).
///
/// En quant-finance clásico WFE = performance_OOS / performance_IS con
/// performance tipo retorno/Sharpe (mayor = mejor). Acá `score_slice`
/// devuelve ERROR, así que "performance" se invierte y la fórmula honesta
/// es:
///
/// `wfe = is_error / oos_error`
///
/// - `1.0` → el error out-of-sample iguala al in-sample: cero degradación.
/// - `→0`  → overfit severo (IS casi perfecto, OOS mucho peor).
/// - `>1`  → OOS mejora al IS (cambio de régimen favorable); se reporta
///   tal cual, no se clampea — es evidencia, no un bug.
/// - Umbral sano sugerido: ≥ 0.6 (el error OOS no supera ~1.67× el IS).
///
/// Guards (nunca fabrica): scores no finitos → None; ambos ≈0 → Some(1.0)
/// (perfecto en ambas muestras); IS≈0 con OOS>0 → Some(0.0) (overfit
/// total); OOS≈0 con IS>0 → None (no interpretable como ratio).
fn walkforward_efficiency(is_score: f64, oos_score: f64) -> Option<f64> {
    if !is_score.is_finite() || !oos_score.is_finite() {
        return None;
    }
    match (is_score > EPS, oos_score > EPS) {
        (true, true) => Some(is_score / oos_score),
        (false, false) => Some(1.0),
        (false, true) => Some(0.0),
        (true, false) => None,
    }
}

/// Score robusto risk-adjusted sobre los fold scores (errores, menor=mejor):
/// `mean(scores) − λ·stddev_poblacional(scores)`.
/// Se reporta AL LADO de `walkforward_score` (no lo reemplaza). Con un solo
/// fold el stddev es 0 → equivale a la media. `None` solo si no hay scores.
fn robust_fold_score(scores: &[f64], lambda: f64) -> Option<f64> {
    if scores.is_empty() {
        return None;
    }
    let mean = scores.iter().sum::<f64>() / scores.len() as f64;
    if scores.len() < 2 || lambda <= 0.0 {
        return Some(mean);
    }
    let var = scores.iter().map(|s| (s - mean).powi(2)).sum::<f64>() / scores.len() as f64; // stddev poblacional: los folds SON la población
    Some(mean - lambda * var.sqrt())
}

// ============================================================================
// ROBUSTNESS BOOTSTRAP (Fase 2 — escenarios plausibles por residuos reales)
// ============================================================================

/// PRNG determinista xorshift64* — sin dependencia `rand`, seed fija para
/// reportes reproducibles.
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Self(seed | 1)
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545F4914F6CDD1D)
    }
    fn below(&mut self, n: usize) -> usize {
        if n == 0 {
            0
        } else {
            (self.next_u64() % n as u64) as usize
        }
    }
}

/// Pool de residuos firmados de la dimensión: `record_pred − actual` de
/// cada observación donde el predictor deployado votó. Es la distribución
/// empírica del error del sistema — el "ruido del mundo".
fn residual_pool(obs: &[RecordObservation]) -> Vec<f64> {
    obs.iter()
        .filter_map(|o| o.record_pred.map(|p| p - o.actual))
        .collect()
}

/// Clona las observaciones perturbando cada `actual` con un residuo
/// sampleado del pool empírico (con reemplazo — bootstrap clásico).
fn perturb_outcomes(
    obs: &[RecordObservation],
    pool: &[f64],
    rng: &mut Rng,
) -> Vec<RecordObservation> {
    obs.iter()
        .map(|o| {
            let mut p = o.clone();
            if !pool.is_empty() {
                p.actual += pool[rng.below(pool.len())];
            }
            p
        })
        .collect()
}

/// Robustness check: corre `rounds` mundos sintéticos (outcomes perturbados
/// por bootstrap de residuos) y cuenta cuántas veces el candidato gana al
/// baseline uniform_all en score walk-forward global.
fn robustness_check(
    obs_sorted: &[RecordObservation],
    candidate_methods: &BTreeSet<String>,
    all_methods: &BTreeSet<String>,
    folds: usize,
    _eta: f64,
    train_window: usize,
    rounds: usize,
    seed: u64,
    learn: WeightLearner,
) -> Option<RobustnessReport> {
    if rounds == 0 || obs_sorted.len() < 2 {
        return None;
    }
    let pool = residual_pool(obs_sorted);
    if pool.is_empty() {
        return None;
    }
    let baseline_w = uniform_weights(all_methods);
    let mut rng = Rng::new(seed);

    let mut wins = 0usize;
    let mut ties = 0usize;
    let mut cand_sum = 0.0;
    let mut base_sum = 0.0;
    let mut n_scored = 0usize;

    for _ in 0..rounds {
        let perturbed = perturb_outcomes(obs_sorted, &pool, &mut rng);
        let cand = aggregate(&walkforward_scores_with_learner(
            &perturbed,
            candidate_methods,
            folds,
            train_window,
            false,
            learn,
        ).0);
        let base = aggregate(&static_fold_scores(&perturbed, &baseline_w, folds));
        match (cand, base) {
            (Some(c), Some(b)) => {
                n_scored += 1;
                cand_sum += c;
                base_sum += b;
                if c < b - 1e-9 {
                    wins += 1;
                } else if (c - b).abs() <= 1e-9 {
                    ties += 1;
                }
            }
            _ => ties += 1,
        }
    }

    if n_scored == 0 {
        return None;
    }
    Some(RobustnessReport {
        rounds,
        candidate_wins: wins,
        baseline_wins: rounds - wins - ties,
        ties,
        win_rate: wins as f64 / rounds as f64,
        candidate_score_mean: cand_sum / n_scored as f64,
        baseline_score_mean: base_sum / n_scored as f64,
        seed,
    })
}

// ============================================================================
// BÚSQUEDA GREEDY FORWARD
// ============================================================================

/// Evalúa un subset: walk-forward + score global.
/// `learn` = learner de pesos (Hedge replay o GA); `learner_tag` se graba
/// en `StrategyCandidate.learner` para trazabilidad.
fn eval_subset(
    domain: DomainType,
    dim: &str,
    obs_sorted: &[RecordObservation],
    subset: &BTreeSet<String>,
    folds: usize,
    eta: f64,
    baseline_uniform: &[Option<f64>],
    baseline_current: &[Option<f64>],
    train_window: usize,
    risk_lambda: f64,
) -> Option<StrategyCandidate> {
    let eta_l = learner_with_eta(eta);
    eval_subset_with_learner(
        domain, dim, obs_sorted, subset, folds, baseline_uniform, baseline_current,
        train_window, risk_lambda, &eta_l, "hedge_replay",
    )
}

#[allow(clippy::too_many_arguments)]
fn eval_subset_with_learner(
    domain: DomainType,
    dim: &str,
    obs_sorted: &[RecordObservation],
    subset: &BTreeSet<String>,
    folds: usize,
    baseline_uniform: &[Option<f64>],
    baseline_current: &[Option<f64>],
    train_window: usize,
    risk_lambda: f64,
    learn: WeightLearner,
    learner_tag: &str,
) -> Option<StrategyCandidate> {
    // OOS = walkforward_score de siempre; IS = mismos pesos sobre su train.
    let (fold_scores_opt, is_fold_scores) =
        walkforward_scores_with_learner(obs_sorted, subset, folds, train_window, true, learn);
    let global = aggregate(&fold_scores_opt)?;
    let is_score = aggregate(&is_fold_scores);
    let wfe = is_score.and_then(|i| walkforward_efficiency(i, global));

    // Pesos finales: mismo learner sobre el slice de entrenamiento que la
    // política de la búsqueda (ventana rolling si está activa) — la
    // estrategia promovida debe nacer con la misma ventana con la que fue
    // validada, no con un historial distinto.
    let weights = learn(
        train_slice(obs_sorted, obs_sorted.len(), train_window),
        subset,
    );
    // Si el subset es singleton y nunca aprendió, weights ya es uniforme.

    // Folds ganados vs baselines (solo donde ambos scores existen).
    let wins_vs = |base: &[Option<f64>]| -> usize {
        fold_scores_opt
            .iter()
            .zip(base.iter())
            .filter(|(c, b)| matches!((c, b), (Some(c), Some(b)) if *c < *b))
            .count()
    };

    // Baselines globales para delta.
    let base_uniform = aggregate(baseline_uniform).unwrap_or(f64::NAN);
    let base_current = aggregate(baseline_current).unwrap_or(f64::NAN);

    let delta_pct = |base: f64| {
        if base.is_finite() && base > EPS {
            (base - global) / base * 100.0
        } else {
            0.0
        }
    };

    let folds_won_u = wins_vs(baseline_uniform);
    let folds_won_c = wins_vs(baseline_current);
    let folds_total = fold_scores_opt.iter().filter(|s| s.is_some()).count();
    // Flat scores para robust_score y el campo fold_scores del candidate.
    let flat_scores: Vec<f64> = fold_scores_opt.iter().flatten().copied().collect();
    let robust_score = robust_fold_score(&flat_scores, risk_lambda);
    let win_rate = if folds_total > 0 {
        folds_won_u as f64 / folds_total as f64
    } else {
        0.0
    };
    let delta_u = delta_pct(base_uniform);
    let delta_c = delta_pct(base_current);

    let methods: Vec<String> = subset.iter().cloned().collect();
    // Sufijo de learner en el id solo cuando NO es el default histórico —
    // mantiene IDs estables para hedge_replay (consumers/reportes viejos).
    let suffix = if learner_tag == "hedge_replay" { "" } else { "|ga" };
    let strategy_id = format!("{:?}:{}:{}{}", domain, dim, methods.join("+"), suffix);

    Some(StrategyCandidate {
        strategy_id,
        methods,
        weights,
        walkforward_score: global,
        fold_scores: flat_scores,
        is_score,
        walkforward_efficiency: wfe,
        robust_score,
        baseline_fold_scores: baseline_uniform.iter().flatten().copied().collect(),
        current_hedge_fold_scores: baseline_current.iter().flatten().copied().collect(),
        folds_won_vs_uniform: folds_won_u,
        folds_won_vs_current: folds_won_c,
        delta_pct_vs_uniform: delta_u,
        delta_pct_vs_current: delta_c,
        records_used: obs_sorted.len(),
        eligible_for_promotion: win_rate >= PROMOTION_MIN_FOLD_WIN_RATE
            && delta_u >= PROMOTION_MIN_DELTA_PCT
            && folds_total >= 2,
        robustness: None,
        learner: Some(learner_tag.to_string()),
    })
}

// ============================================================================
// API PÚBLICA
// ============================================================================

/// Parseo defensivo de usize desde env/texto con clamp a `[min, max]`.
/// Valor ausente o no parseable → `default`. Pura (testeable sin env).
fn parse_usize_clamped(raw: Option<&str>, default: usize, min: usize, max: usize) -> usize {
    match raw {
        Some(v) => v
            .trim()
            .parse::<usize>()
            .map(|n| n.clamp(min, max))
            .unwrap_or(default),
        None => default,
    }
}

/// Parseo defensivo de f64 ≥ 0 y finito; ausente/no parseable/negativo → default.
fn parse_f64_nonneg(raw: Option<&str>, default: f64) -> f64 {
    match raw {
        Some(v) => v
            .trim()
            .parse::<f64>()
            .ok()
            .filter(|f| f.is_finite() && *f >= 0.0)
            .unwrap_or(default),
        None => default,
    }
}

/// `BYEBUT_SEARCH_FOLDS`: override de DEFAULT_FOLDS, clamp a 3..=10.
/// (El handler HTTP `combination-search` sigue permitiendo `folds` por body
/// con su propio clamp 2..20 — este env solo afecta el default.)
fn folds_from_env() -> usize {
    parse_usize_clamped(
        std::env::var("BYEBUT_SEARCH_FOLDS").ok().as_deref(),
        DEFAULT_FOLDS,
        FOLDS_ENV_MIN,
        FOLDS_ENV_MAX,
    )
}

/// `BYEBUT_SEARCH_TRAIN_WINDOW`: ventana rolling de entrenamiento para el
/// replay Hedge. `0` (default) = todo el historial previo a cada fold
/// (comportamiento original); `N>0` = solo los últimos N records antes de
/// cada fold — adapta los pesos al régimen reciente en vez de arrastrar
/// toda la historia (importante con oráculos de dominios/regímenes
/// heterogéneos). El reporte expone `train_window` para trazabilidad.
fn train_window_from_env() -> usize {
    parse_usize_clamped(
        std::env::var("BYEBUT_SEARCH_TRAIN_WINDOW").ok().as_deref(),
        0,
        0,
        usize::MAX,
    )
}

/// `BYEBUT_SEARCH_RISK_LAMBDA`: λ de `robust_score = mean − λ·stddev`.
/// Default DEFAULT_RISK_LAMBDA (0.5); inválido/negativo → default.
fn risk_lambda_from_env() -> f64 {
    parse_f64_nonneg(
        std::env::var("BYEBUT_SEARCH_RISK_LAMBDA").ok().as_deref(),
        DEFAULT_RISK_LAMBDA,
    )
}

/// Config de la búsqueda.
#[derive(Debug, Clone)]
pub struct SearchConfig {
    pub folds: usize,
    pub eta: f64,
    pub min_samples: usize,
    pub top_k: usize,
    /// Rounds de robustness bootstrap por candidato (default 25; 0 = off).
    pub robustness_rounds: usize,
    /// λ para `robust_score = mean(fold_scores) − λ·stddev` (env
    /// `BYEBUT_SEARCH_RISK_LAMBDA`, default 0.5).
    pub risk_lambda: f64,
    /// Ventana rolling de entrenamiento del replay Hedge (env
    /// `BYEBUT_SEARCH_TRAIN_WINDOW`; 0 = todo el historial, default).
    pub train_window: usize,
    /// Refinamiento genético: además del mejor subset Hedge, evalúa el mismo
    /// subset con pesos aprendidos por `rust-math-engine` genetic_optimize
    /// (walk-forward idéntico — GA aprende solo en train_i). Opt-in por env
    /// `BYEBUT_SEARCH_GA=1` (default off: costo acotado pero no trivial).
    pub ga_refine: bool,
}

impl Default for SearchConfig {
    fn default() -> Self {
        Self {
            folds: folds_from_env(),
            eta: REPLAY_ETA,
            min_samples: MIN_SAMPLES,
            top_k: 3,
            robustness_rounds: DEFAULT_ROBUSTNESS_ROUNDS,
            risk_lambda: risk_lambda_from_env(),
            train_window: train_window_from_env(),
            ga_refine: std::env::var("BYEBUT_SEARCH_GA")
                .map(|v| matches!(v.trim(), "1" | "true" | "on"))
                .unwrap_or(false),
        }
    }
}

fn default_dimension() -> String {
    "impact".to_string()
}

/// Corre la búsqueda de combinaciones sobre los execution records de UN
/// dominio para UNA dimensión de outcome (`dim`: "impact"/"cost"/
/// "time_hours" o una dim extra). Solo participan los records que tienen
/// outcome real en esa dimensión. `current_weights` = pesos que el
/// EnsembleForecaster tiene hoy (para el baseline `current_hedge`); vacío
/// → baseline = uniform_all.
pub fn search_domain(
    domain: DomainType,
    records: &[PredictionExecutionRecord],
    current_weights: &HashMap<String, f64>,
    cfg: &SearchConfig,
    dim: &str,
) -> DomainSearchReport {
    // Filtrar + ordenar cronológicamente; solo records con outcome en dim.
    let mut domain_records: Vec<&PredictionExecutionRecord> =
        records.iter().filter(|r| r.domain == domain).collect();
    domain_records.sort_by_key(|a| a.executed_at);

    let mut obs: Vec<RecordObservation> = domain_records
        .iter()
        .filter_map(|r| to_observation(r, dim))
        .collect();
    obs.sort_by_key(|a| a.executed_at);

    // Universo de métodos y conteos.
    let mut method_set: BTreeSet<String> = BTreeSet::new();
    let mut with_votes = 0usize;
    for o in &obs {
        if !o.votes.is_empty() {
            with_votes += 1;
        }
        for (m, _) in &o.votes {
            method_set.insert(m.clone());
        }
    }

    let methods_available: Vec<String> = method_set.iter().cloned().collect();
    let total = obs.len();

    let insufficient = |reason: &str| DomainSearchReport {
        domain: format!("{:?}", domain),
        dimension: dim.to_string(),
        status: "insufficient_data".to_string(),
        records_total: total,
        records_with_votes: with_votes,
        methods_available: methods_available.clone(),
        folds: cfg.folds,
        train_window: cfg.train_window,
        min_samples_required: cfg.min_samples,
        candidates: Vec::new(),
        methodology: reason.to_string(),
    };

    if total < cfg.min_samples {
        return insufficient(&format!(
            "{} records < min_samples {} — el searcher no opina sin datos suficientes",
            total, cfg.min_samples
        ));
    }
    if method_set.len() < MIN_METHODS {
        return insufficient(&format!(
            "{} método(s) distinto(s) < {} — no hay combinación que buscar",
            method_set.len(),
            MIN_METHODS
        ));
    }

    // ── Baselines ────────────────────────────────────────────────────
    let all_methods = method_set.clone();
    let uniform = uniform_weights(&all_methods);
    // current_hedge: pesos productivos si existen para los métodos vistos;
    // métodos sin peso productivo quedan AFUERA del baseline actual (refleja
    // la realidad: el forecaster hoy no los pondera).
    let mut current_w = HashMap::new();
    let mut has_current = false;
    if !current_weights.is_empty() {
        let mut sum = 0.0;
        for (m, w) in current_weights {
            if all_methods.contains(m) && *w > 0.0 {
                current_w.insert(m.clone(), *w);
                sum += w;
            }
        }
        if sum > EPS {
            has_current = true;
            for v in current_w.values_mut() {
                *v /= sum;
            }
        }
    }
    if !has_current {
        // Sin pesos productivos → current_hedge degenera a uniform_all.
        current_w = uniform.clone();
    }

    // Fold scores de baselines con pesos FIJOS (son la vara estática de
    // comparación — no aprenden, evalúan la estrategia tal como está).
    let baseline_uniform_scores = static_fold_scores(&obs, &uniform, cfg.folds);
    let current_fold_scores = static_fold_scores(&obs, &current_w, cfg.folds);

    // ── Greedy forward selection ─────────────────────────────────────
    let mut subset: BTreeSet<String> = BTreeSet::new();
    let mut best_candidate: Option<StrategyCandidate> = None;
    let mut best_score = f64::INFINITY;
    let mut evaluated: HashMap<Vec<String>, f64> = HashMap::new(); // dedup + ranking

    for _ in 0..MAX_SUBSET_SIZE.min(all_methods.len()) {
        let mut round_best: Option<(BTreeSet<String>, f64)> = None;
        for m in &all_methods {
            if subset.contains(m) {
                continue;
            }
            let mut trial = subset.clone();
            trial.insert(m.clone());
            let key: Vec<String> = trial.iter().cloned().collect();
            if evaluated.contains_key(&key) {
                continue;
            }
            // Score del trial = walk-forward global OOS (solo para ranking
            // greedy — el orden final usa walkforward_score con tiebreak
            // robust_score; el greedy prioriza velocidad/simplicidad).
            let fs = walkforward_fold_scores(&obs, &trial, cfg.folds, cfg.eta, cfg.train_window);
            if let Some(s) = aggregate(&fs) {
                evaluated.insert(key, s);
                if s < round_best
                    .as_ref()
                    .map(|(_, bs)| *bs)
                    .unwrap_or(f64::INFINITY)
                {
                    round_best = Some((trial, s));
                }
            }
        }
        let Some((trial, trial_score)) = round_best else {
            break;
        };
        // Aceptar si mejora el mejor score previo (o es el primero).
        if trial_score < best_score - 1e-6 || best_candidate.is_none() {
            subset = trial;
            best_score = trial_score;
            best_candidate = eval_subset(
                domain,
                dim,
                &obs,
                &subset,
                cfg.folds,
                cfg.eta,
                &baseline_uniform_scores,
                &current_fold_scores,
                cfg.train_window,
                cfg.risk_lambda,
            );
        } else {
            break;
        }
    }

    // ── Top-K: reevaluar los K mejores subsets vistos ────────────────
    let mut ranked: Vec<(Vec<String>, f64)> = evaluated.into_iter().collect();
    ranked.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));

    let mut candidates: Vec<StrategyCandidate> = Vec::new();
    for (methods_vec, _) in ranked.into_iter().take(cfg.top_k) {
        let subset: BTreeSet<String> = methods_vec.into_iter().collect();
        if let Some(c) = eval_subset(
            domain,
            dim,
            &obs,
            &subset,
            cfg.folds,
            cfg.eta,
            &baseline_uniform_scores,
            &current_fold_scores,
            cfg.train_window,
            cfg.risk_lambda,
        ) {
            candidates.push(c);
        }
    }
    // El greedy final siempre entra aunque no esté en top-K por score crudo.
    if let Some(bc) = best_candidate {
        if !candidates.iter().any(|c| c.methods == bc.methods) {
            candidates.push(bc);
        }
    }

    // ── Refinamiento GA (opt-in BYEBUT_SEARCH_GA=1): mismo subset ganador
    // del greedy, pesos aprendidos por algoritmo genético de rust-math-engine
    // en vez de Hedge replay. Walk-forward idéntico: el GA corre solo en
    // train_i y se evalúa congelado en fold i — sin leakage. Costo acotado:
    // UNA evaluación extra por dominio/dim (no por subset).
    if cfg.ga_refine {
        // El GA compite por el subset con mejor walkforward_score (el mismo
        // criterio que rankea los candidatos hedge).
        let ga_target = candidates
            .iter()
            .min_by(|a, b| {
                a.walkforward_score
                    .partial_cmp(&b.walkforward_score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|c| c.methods.iter().cloned().collect::<BTreeSet<String>>());
        if let Some(subset) = ga_target {
            if let Some(ga_cand) = eval_subset_with_learner(
                domain,
                dim,
                &obs,
                &subset,
                cfg.folds,
                &baseline_uniform_scores,
                &current_fold_scores,
                cfg.train_window,
                cfg.risk_lambda,
                &ga_learner,
                "genetic_ga",
            ) {
                candidates.push(ga_cand);
            }
        }
    }

    // Ranking final: walkforward_score OOS primero; robust_score (mean −
    // λ·stddev de folds) como tiebreaker — premia consistencia cross-fold
    // sin cambiar el criterio primario (backward compat).
    candidates.sort_by(|a, b| {
        a.walkforward_score
            .partial_cmp(&b.walkforward_score)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                a.robust_score
                    .unwrap_or(f64::INFINITY)
                    .partial_cmp(&b.robust_score.unwrap_or(f64::INFINITY))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });

    // ── Robustness bootstrap (Fase 2): ¿el candidato aguanta un mundo
    // tan ruidoso como nuestros errores históricos? Solo para los top-K
    // devueltos — costo acotado (rounds × walkforward por candidato).
    if cfg.robustness_rounds > 0 {
        let hedge = learner_with_eta(cfg.eta);
        for c in candidates.iter_mut() {
            let subset: BTreeSet<String> = c.methods.iter().cloned().collect();
            // El bootstrap usa el MISMO learner que produjo los pesos del
            // candidato — medir un candidato GA con Hedge sería medir otra
            // estrategia.
            let learn: WeightLearner = match c.learner.as_deref() {
                Some("genetic_ga") => &ga_learner,
                _ => &hedge,
            };
            c.robustness = robustness_check(
                &obs,
                &subset,
                &all_methods,
                cfg.folds,
                cfg.eta,
                cfg.train_window,
                cfg.robustness_rounds,
                ROBUSTNESS_SEED,
                learn,
            );
        }
    }

    DomainSearchReport {
        domain: format!("{:?}", domain),
        dimension: dim.to_string(),
        status: "ok".to_string(),
        records_total: total,
        records_with_votes: with_votes,
        methods_available,
        folds: cfg.folds,
        train_window: cfg.train_window,
        min_samples_required: cfg.min_samples,
        candidates,
        methodology: format!(
            "walk-forward Hedge replay (η=0.5); weights learned on {}evaluated frozen on fold i; \
             promotion requires ≥60% folds won vs uniform_all AND ≥5% MAE improvement; \
             baselines: uniform_all (static) and current_hedge (production weights); \
             metrics: walkforward_score=OOS mean error, is_score=IS fit error, \
             walkforward_efficiency=is/oos (1.0=no degradation, →0=overfit), \
             robust_score=mean−{:.2}·stddev(folds) tiebreaker{}",
            if cfg.train_window == 0 {
                "ALL prior records (train_window=0) ".to_string()
            } else {
                format!("last {} records (rolling window) ", cfg.train_window)
            },
            cfg.risk_lambda,
            if cfg.ga_refine {
                "; GA refinement: best subset re-scored with genetic_ga weights (rust-math-engine, same walk-forward discipline)"
            } else {
                ""
            }
        ),
    }
}

/// Dimensiones de outcome presentes en el historial: las 3 canónicas
/// (todo record las tiene) + cada clave válida de `record.outcomes`.
/// El orden es estable (BTreeSet) para reportes deterministas.
pub fn observed_dimensions(records: &[PredictionExecutionRecord]) -> Vec<String> {
    let mut dims: BTreeSet<String> = ["impact", "cost", "time_hours"]
        .iter()
        .map(|s| s.to_string())
        .collect();
    for r in records {
        for k in r.outcomes.keys() {
            if is_valid_extra_dim(k) {
                dims.insert(k.clone());
            }
        }
    }
    dims.into_iter().collect()
}

/// Corre la búsqueda sobre TODOS los dominios × dimensiones de outcome
/// presentes en el historial (una `DomainSearchReport` por par
/// dominio×dim — los scores nunca se promedian entre dims).
///
/// `dim_weights`: {"Domain": {"dim": {"method": peso}}} — baseline
/// `current_hedge` per-dim (los pesos Hedge aprendidos son por
/// dominio+método+dim). Si una dim no tiene historial propio cae al
/// promedio de dominio (`domain_weights`) — mismo transfer-prior que el
/// forecaster.
pub fn search_all(
    records: &[PredictionExecutionRecord],
    domain_weights: &HashMap<String, HashMap<String, f64>>,
    dim_weights: &HashMap<String, HashMap<String, HashMap<String, f64>>>,
    cfg: &SearchConfig,
) -> Vec<DomainSearchReport> {
    // Dominios presentes (DomainType no implementa Ord — dedup por HashSet
    // y orden estable por nombre Debug para reportes deterministas).
    let mut domains: Vec<DomainType> = {
        let mut seen = std::collections::HashSet::new();
        records
            .iter()
            .map(|r| r.domain)
            .filter(|d| seen.insert(*d))
            .collect()
    };
    domains.sort_by(|a, b| format!("{:?}", a).cmp(&format!("{:?}", b)));
    let dims = observed_dimensions(records);
    let mut reports = Vec::with_capacity(domains.len() * dims.len());
    for d in domains {
        let key = format!("{:?}", d);
        for dim in &dims {
            // Baseline per-dim si existe historial; si no, prior de dominio.
            let current = dim_weights
                .get(&key)
                .and_then(|m| m.get(dim))
                .cloned()
                .or_else(|| domain_weights.get(&key).cloned())
                .unwrap_or_default();
            reports.push(search_domain(d, records, &current, cfg, dim));
        }
    }
    reports
}

// ============================================================================
// PERSISTENCIA DE REPORTES
// ============================================================================

/// Directorio default de reportes: `.agents/state/models/strategy_reports/`
pub fn default_reports_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("models")
        .join("strategy_reports")
}

/// Persiste un reporte JSON timestamped. Devuelve el path escrito.
pub fn persist_report(reports_dir: &PathBuf, reports: &[DomainSearchReport]) -> Option<PathBuf> {
    let ts = Utc::now().format("%Y%m%dT%H%M%SZ").to_string();
    let path = reports_dir.join(format!("search_{}.json", ts));
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let json = serde_json::to_string_pretty(&serde_json::json!({
        "generated_at": Utc::now().to_rfc3339(),
        "reports": reports,
    }))
    .ok()?;
    std::fs::write(&path, json).ok()?;
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::learning_engine::EnsembleMember;
    use std::collections::BTreeMap;

    fn member(method: &str, impact: f64, cost: f64, time: f64) -> EnsembleMember {
        EnsembleMember {
            method_id: method.to_string(),
            predicted_impact: impact,
            predicted_cost: cost,
            predicted_time_hours: time,
            confidence: 0.8,
            outcomes: BTreeMap::new(),
        }
    }

    fn record(
        domain: DomainType,
        ts: DateTime<Utc>,
        actual: [f64; 3],
        members: Vec<EnsembleMember>,
    ) -> PredictionExecutionRecord {
        PredictionExecutionRecord {
            prediction_id: uuid::Uuid::new_v4(),
            domain,
            predicted_impact: 0.5,
            actual_impact: actual[0],
            predicted_cost: 50.0,
            actual_cost: actual[1],
            predicted_time_hours: 5.0,
            actual_time_hours: actual[2],
            confidence_pct: 70.0,
            was_successful: true,
            executed_at: ts,
            method_id: Some("ensemble".to_string()),
            features: HashMap::new(),
            ensemble_members: members,
            outcomes: BTreeMap::new(),
        }
    }

    /// Genera N records donde "good" predice el actual exacto y "bad" erra
    /// sistemáticamente — el searcher debería encontrar {good} como ganador.
    fn synthetic_series(n: usize, domain: DomainType) -> Vec<PredictionExecutionRecord> {
        let base = Utc::now() - chrono::Duration::hours(n as i64);
        (0..n)
            .map(|i| {
                let actual = [
                    0.5 + 0.01 * (i % 7) as f64,
                    100.0 + 5.0 * (i % 5) as f64,
                    4.0 + 0.5 * (i % 3) as f64,
                ];
                record(
                    domain,
                    base + chrono::Duration::minutes(i as i64),
                    actual,
                    vec![
                        member("good", actual[0], actual[1], actual[2]),
                        member("bad", actual[0] * 2.0, actual[1] * 3.0, actual[2] * 4.0),
                    ],
                )
            })
            .collect()
    }

    #[test]
    fn finds_best_singleton_subset() {
        let records = synthetic_series(60, DomainType::Technology);
        let report = search_domain(
            DomainType::Technology,
            &records,
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        assert_eq!(report.status, "ok");
        assert!(report.candidates.len() >= 1);
        let top = &report.candidates[0];
        assert_eq!(top.methods, vec!["good".to_string()]);
        assert!(
            top.walkforward_score < 0.05,
            "score={}",
            top.walkforward_score
        );
        assert!(top.eligible_for_promotion);
    }

    #[test]
    fn insufficient_data_is_honest() {
        let records = synthetic_series(10, DomainType::Finance);
        let report = search_domain(
            DomainType::Finance,
            &records,
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        assert_eq!(report.status, "insufficient_data");
        assert!(report.candidates.is_empty());
    }

    #[test]
    fn single_method_domain_reports_insufficient() {
        // 60 records pero todos con UN solo método → no hay combinación.
        let base = Utc::now() - chrono::Duration::hours(2);
        let records: Vec<_> = (0..60)
            .map(|i| {
                record(
                    DomainType::Health,
                    base + chrono::Duration::minutes(i),
                    [0.5, 100.0, 5.0],
                    vec![member("solo", 0.5, 100.0, 5.0)],
                )
            })
            .collect();
        let report = search_domain(
            DomainType::Health,
            &records,
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        assert_eq!(report.status, "insufficient_data");
    }

    #[test]
    fn record_level_fallback_works() {
        // Records sin ensemble_members: el method_id vota solo.
        let base = Utc::now() - chrono::Duration::hours(2);
        let mut records = Vec::new();
        for i in 0..60 {
            let mut r = record(
                DomainType::Education,
                base + chrono::Duration::minutes(i),
                [0.6, 80.0, 3.0],
                vec![],
            );
            r.method_id = Some(if i % 2 == 0 { "m_a" } else { "m_b" }.to_string());
            r.predicted_impact = 0.6;
            r.predicted_cost = 80.0;
            r.predicted_time_hours = 3.0;
            records.push(r);
        }
        let report = search_domain(
            DomainType::Education,
            &records,
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        // Cada método solo aparece en la mitad de los records → cobertura
        // ~50% por estrategia, pero el subset {m_a, m_b} cubre todo.
        assert_eq!(report.status, "ok");
        let top = &report.candidates[0];
        assert!(top.methods.len() >= 1);
    }

    #[test]
    fn robustness_check_runs_and_is_deterministic() {
        let records = synthetic_series(60, DomainType::Technology);
        let cfg = SearchConfig {
            robustness_rounds: 10,
            ..SearchConfig::default()
        };
        let report = search_domain(
            DomainType::Technology,
            &records,
            &HashMap::new(),
            &cfg,
            "impact",
        );
        let top = &report.candidates[0];
        let r = top.robustness.as_ref().expect("robustness report");
        assert_eq!(r.rounds, 10);
        assert_eq!(r.candidate_wins + r.baseline_wins + r.ties, 10);
        // "good" predice exacto → incluso con ruido bootstrap debería ganar.
        assert!(r.win_rate >= 0.5, "win_rate={}", r.win_rate);
        // Determinismo: misma seed → mismo resultado.
        let report2 = search_domain(
            DomainType::Technology,
            &records,
            &HashMap::new(),
            &cfg,
            "impact",
        );
        assert_eq!(
            report2.candidates[0]
                .robustness
                .as_ref()
                .unwrap()
                .candidate_wins,
            r.candidate_wins
        );
    }

    #[test]
    fn persist_report_writes_json() {
        let dir = std::env::temp_dir().join("byebut_strategy_reports_test");
        let report = search_domain(
            DomainType::Technology,
            &synthetic_series(60, DomainType::Technology),
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        let path = persist_report(&dir, &[report]).expect("persist");
        assert!(path.exists());
        let content = std::fs::read_to_string(&path).unwrap();
        assert!(content.contains("walkforward_score"));
        assert!(content.contains("walkforward_efficiency"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    // ── WFE (Walk-Forward Efficiency) ────────────────────────────────

    #[test]
    fn wfe_math_error_metric_lower_is_better() {
        // is=0.05, oos=0.10 → 0.5 (OOS el doble de error que IS).
        let w = walkforward_efficiency(0.05, 0.10).unwrap();
        assert!((w - 0.5).abs() < 1e-9);
        // Ambos ~perfectos → 1.0 (cero degradación).
        assert_eq!(walkforward_efficiency(0.0, 0.0), Some(1.0));
        // IS perfecto, OOS imperfecto → 0.0 (overfit total).
        assert_eq!(walkforward_efficiency(0.0, 0.1), Some(0.0));
        // OOS ~0 con IS>0 → None (ratio no interpretable, no se fabrica).
        assert_eq!(walkforward_efficiency(0.1, 0.0), None);
        // No finitos → None.
        assert_eq!(walkforward_efficiency(f64::NAN, 0.1), None);
        assert_eq!(walkforward_efficiency(0.1, f64::INFINITY), None);
        // OOS mejora al IS (régimen favorable) → >1, se reporta tal cual.
        let w2 = walkforward_efficiency(0.2, 0.1).unwrap();
        assert!((w2 - 2.0).abs() < 1e-9);
    }

    #[test]
    fn candidate_exposes_is_score_and_wfe() {
        // "good" predice exacto → IS≈OOS≈0 → WFE=1.0 (sin degradación).
        let records = synthetic_series(60, DomainType::Technology);
        let report = search_domain(
            DomainType::Technology,
            &records,
            &HashMap::new(),
            &SearchConfig::default(),
            "impact",
        );
        let top = &report.candidates[0];
        let is = top.is_score.expect("is_score presente");
        let wfe = top.walkforward_efficiency.expect("wfe presente");
        assert!(is <= 1e-6, "is_score={}", is);
        assert!((wfe - 1.0).abs() < 1e-9, "wfe={}", wfe);
        // robust_score siempre computable cuando hay fold scores.
        assert!(top.robust_score.is_some());
        assert_eq!(report.train_window, 0);
    }

    // ── Robust score (risk-adjusted aggregation) ─────────────────────

    #[test]
    fn robust_score_math() {
        // [0.1, 0.3]: mean=0.2, stddev poblacional=0.1 → 0.2 − 0.5·0.1 = 0.15.
        let s = robust_fold_score(&[0.1, 0.3], 0.5).unwrap();
        assert!((s - 0.15).abs() < 1e-9);
        // λ=0 → media pura.
        assert_eq!(robust_fold_score(&[0.1, 0.3], 0.0).unwrap(), 0.2);
        // Un solo fold → stddev=0 → media.
        assert_eq!(robust_fold_score(&[0.4], 0.5).unwrap(), 0.4);
        // Vacío → None (nunca se fabrica).
        assert_eq!(robust_fold_score(&[], 0.5), None);
        // Consistencia: scores idénticos → robust == walkforward mean.
        assert_eq!(robust_fold_score(&[0.2, 0.2, 0.2], 0.5).unwrap(), 0.2);
    }

    // ── Rolling training window ──────────────────────────────────────

    #[test]
    fn train_slice_truncates_to_last_n() {
        let base = Utc::now() - chrono::Duration::hours(2);
        let records: Vec<_> = (0..10)
            .map(|i| {
                record(
                    DomainType::Health,
                    base + chrono::Duration::minutes(i),
                    [0.5, 100.0, 5.0],
                    vec![member("m", 0.5, 100.0, 5.0)],
                )
            })
            .collect();
        let obs: Vec<RecordObservation> = records
            .iter()
            .filter_map(|r| to_observation(r, "impact"))
            .collect();
        assert_eq!(train_slice(&obs, 8, 0).len(), 8); // window=0 → todo
        assert_eq!(train_slice(&obs, 8, 3).len(), 3); // últimos 3
        assert_eq!(train_slice(&obs, 2, 10).len(), 2); // saturating_sub
        assert_eq!(train_slice(&obs, 8, 3)[0].executed_at, obs[5].executed_at);
    }

    #[test]
    fn rolling_window_adapts_weights_to_recent_regime() {
        // Régimen que cambia a mitad de serie: "early" predice bien los
        // primeros 30 records y mal el resto; "late" al revés. Con ventana
        // 0 el último fold recibe pesos ~parejos (historial mezcla ambos
        // regímenes); con ventana chica el replay solo ve el régimen
        // reciente → el fold OOS debería mejorar claramente.
        let base = Utc::now() - chrono::Duration::hours(2);
        let records: Vec<_> = (0..60)
            .map(|i| {
                let actual = [0.5, 100.0, 5.0];
                let early_pred = if i < 30 { actual } else { [1.5, 300.0, 15.0] };
                let late_pred = if i < 30 { [1.5, 300.0, 15.0] } else { actual };
                record(
                    DomainType::Technology,
                    base + chrono::Duration::minutes(i),
                    actual,
                    vec![
                        member("early", early_pred[0], early_pred[1], early_pred[2]),
                        member("late", late_pred[0], late_pred[1], late_pred[2]),
                    ],
                )
            })
            .collect();
        let mut obs: Vec<RecordObservation> = records
            .iter()
            .filter_map(|r| to_observation(r, "impact"))
            .collect();
        obs.sort_by(|a, b| a.executed_at.cmp(&b.executed_at));
        let methods: BTreeSet<String> = ["early".to_string(), "late".to_string()]
            .into_iter()
            .collect();

        let (oos_all, _) = walkforward_scores(&obs, &methods, 5, REPLAY_ETA, 0, false);
        let (oos_win, _) = walkforward_scores(&obs, &methods, 5, REPLAY_ETA, 10, false);

        let last_all = *oos_all.last().unwrap().as_ref().unwrap();
        let last_win = *oos_win.last().unwrap().as_ref().unwrap();
        assert!(
            last_win < last_all * 0.5,
            "ventana rolling debería mejorar el último fold: all={} win={}",
            last_all,
            last_win
        );
    }

    #[test]
    fn search_config_reports_train_window() {
        let records = synthetic_series(60, DomainType::Technology);
        let cfg = SearchConfig {
            train_window: 10,
            robustness_rounds: 0,
            ..SearchConfig::default()
        };
        let report = search_domain(
            DomainType::Technology,
            &records,
            &HashMap::new(),
            &cfg,
            "impact",
        );
        assert_eq!(report.train_window, 10);
        assert!(report.methodology.contains("rolling window"));
        // Los pesos finales también respetan la ventana (mismo slice de
        // entrenamiento con el que se validó la estrategia).
        assert!(report.candidates[0].weights.values().all(|w| w.is_finite()));
    }

    // ── Dimensiones extra (outcomes nombrados) ───────────────────────

    /// Record con un outcome extra "lcoe_usd_mwh": "good_lcoe" predice el
    /// actual exacto, "bad_lcoe" erra — la búsqueda por dim debe aislar
    /// ese outcome del triple.
    fn lcoe_record(
        domain: DomainType,
        ts: DateTime<Utc>,
        actual_lcoe: f64,
    ) -> PredictionExecutionRecord {
        let mut r = record(domain, ts, [0.5, 100.0, 5.0], vec![]);
        let mut good = member("good_lcoe", 0.0, 0.0, 0.0);
        good.outcomes
            .insert("lcoe_usd_mwh".to_string(), actual_lcoe);
        let mut bad = member("bad_lcoe", 0.0, 0.0, 0.0);
        bad.outcomes
            .insert("lcoe_usd_mwh".to_string(), actual_lcoe * 3.0);
        r.ensemble_members = vec![good, bad];
        r.set_outcome("lcoe_usd_mwh", actual_lcoe * 2.0, actual_lcoe);
        r
    }

    #[test]
    fn extra_dim_search_uses_named_outcomes() {
        let base = Utc::now() - chrono::Duration::hours(2);
        let records: Vec<_> = (0..60)
            .map(|i| {
                lcoe_record(
                    DomainType::EnergySystems,
                    base + chrono::Duration::minutes(i),
                    50.0 + (i % 5) as f64,
                )
            })
            .collect();
        // Dim extra: el ganador debe ser good_lcoe.
        let report = search_domain(
            DomainType::EnergySystems,
            &records,
            &HashMap::new(),
            &SearchConfig {
                robustness_rounds: 0,
                ..SearchConfig::default()
            },
            "lcoe_usd_mwh",
        );
        assert_eq!(report.status, "ok");
        assert_eq!(report.dimension, "lcoe_usd_mwh");
        assert_eq!(report.candidates[0].methods, vec!["good_lcoe".to_string()]);
        assert!(report.candidates[0].walkforward_score < 0.05);
        // Dim canónica sin votos de members (todos en 0) → fallback
        // record-level: el record vota con method "ensemble"… pero el
        // record-level pred para lcoe no aplica al triple; en "impact"
        // los members no votan (pred=0) → insufficient o score bajo.
        let report_impact = search_domain(
            DomainType::EnergySystems,
            &records,
            &HashMap::new(),
            &SearchConfig {
                robustness_rounds: 0,
                ..SearchConfig::default()
            },
            "impact",
        );
        // En "impact" los members no votan (pred=0) → ningún subset es
        // evaluable → reporte ok pero sin candidatos.
        assert!(report_impact.candidates.is_empty());
    }

    #[test]
    fn observed_dimensions_includes_extras() {
        let mut records = synthetic_series(5, DomainType::EnergySystems);
        records[0].set_outcome("lcoe_usd_mwh", 50.0, 48.0);
        let dims = observed_dimensions(&records);
        assert!(dims.contains(&"impact".to_string()));
        assert!(dims.contains(&"lcoe_usd_mwh".to_string()));
    }

    // ── Env parsing (helpers puros, sin mutar env — tests en paralelo) ──

    #[test]
    fn env_parse_helpers_clamp_and_default() {
        // usize con clamp.
        assert_eq!(parse_usize_clamped(Some("7"), 5, 3, 10), 7);
        assert_eq!(parse_usize_clamped(Some("2"), 5, 3, 10), 3);
        assert_eq!(parse_usize_clamped(Some("15"), 5, 3, 10), 10);
        assert_eq!(parse_usize_clamped(Some("abc"), 5, 3, 10), 5);
        assert_eq!(parse_usize_clamped(None, 5, 3, 10), 5);
        assert_eq!(parse_usize_clamped(Some(""), 0, 0, usize::MAX), 0);
        // f64 no-negativo finito.
        assert_eq!(parse_f64_nonneg(Some("0.8"), 0.5), 0.8);
        assert_eq!(parse_f64_nonneg(Some("-1"), 0.5), 0.5);
        assert_eq!(parse_f64_nonneg(Some("nan"), 0.5), 0.5);
        assert_eq!(parse_f64_nonneg(Some("inf"), 0.5), 0.5);
        assert_eq!(parse_f64_nonneg(Some("abc"), 0.5), 0.5);
        assert_eq!(parse_f64_nonneg(None, 0.5), 0.5);
    }
}
