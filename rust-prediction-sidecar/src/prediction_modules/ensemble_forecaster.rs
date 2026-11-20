//! Ensemble Forecaster — fusión de predicciones con pesos aprendidos online.
//!
//! Reemplaza la media ponderada fija de `EnsembleValidator` por pesos por
//! (dominio, método) aprendidos con el algoritmo **exponential weights (Hedge)**:
//! cada vez que llega un `PredictionExecutionRecord` con `ensemble_members`,
//! el peso logarítmico de cada método se ajusta según su accuracy real.
//!
//! - Cold-start: pesos uniformes (todos los log-weights en 0) hasta que haya
//!   suficientes muestras — la fusión degenera a media simple, igual que antes.
//! - Persistencia: `with_store(path)` guarda los log-weights en JSON y los
//!   replaya al arranque (mismo patrón que `PredictionLearningEngine`).
//! - Honestidad: si los miembros divergen más allá de los umbrales del
//!   `EnsembleValidator` (CV > 0.30 o divergencia > 20% en cualquier dimensión),
//!   la salida se marca `contradictory: true`.

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::{EnsembleMember, PredictionExecutionRecord};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, RwLock};

// ============================================================================
// CONSTANTES (intervalos + drift)
// ============================================================================

/// Mínimo de residuos históricos para emitir intervalos (con menos, None —
/// honestidad: no calibrar sin datos).
const MIN_INTERVAL_SAMPLES: usize = 20;
/// Cap del historial de residuos por clave (dominio:método:dimensión).
const RESIDUAL_CAP: usize = 500;
/// Ventana reciente para drift detection (últimos N residuos).
const DRIFT_WINDOW: usize = 20;
/// Drift si media |error| reciente > DRIFT_RATIO × baseline histórica.
const DRIFT_RATIO: f64 = 1.5;
/// Mínimo de residuos baseline (anteriores a la ventana) para comparar.
const DRIFT_MIN_BASELINE: usize = 20;

// ============================================================================
// TIPOS
// ============================================================================

/// Contexto de entrada para los backends del ensemble.
#[derive(Debug, Clone, Default)]
pub struct PredictionContext {
    pub domain: Option<DomainType>,
    pub features: HashMap<String, f64>,
    /// Momento de la predicción (los modelos ML derivan features
    /// cíclicas de tiempo de acá). None → Utc::now().
    pub timestamp: Option<chrono::DateTime<chrono::Utc>>,
}

/// Backend de predicción registrable en el forecaster.
///
/// Cada método (estadístico, ML, LLM) implementa este trait y devuelve su
/// propia estimación del triple impacto/costo/tiempo.
pub trait PredictorBackend: Send + Sync {
    fn method_id(&self) -> &'static str;
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember>;
}

/// Intervalo de predicción para una dimensión: el valor ± cuantil del
/// error absoluto histórico. p50 = estrecho, p95 = conservador.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionInterval {
    pub p50: f64,
    pub p80: f64,
    pub p95: f64,
}

/// Intervalos por dimensión (None donde no hay suficientes residuos).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnsembleIntervals {
    pub impact: Option<PredictionInterval>,
    pub cost: Option<PredictionInterval>,
    pub time_hours: Option<PredictionInterval>,
}

/// Predicción fusionada del ensemble.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FusedPrediction {
    pub predicted_impact: f64,
    pub predicted_cost: f64,
    pub predicted_time_hours: f64,
    /// Confianza = promedio ponderado de las confianzas de los miembros.
    pub confidence_pct: f64,
    pub member_count: usize,
    /// true si algún miembro diverge de la media más allá del umbral —
    /// misma semántica que `ValidationStatus::ContradictoryEvidence`.
    pub contradictory: bool,
    /// Intervalos calibrados por dimensión (residuos históricos del método
    /// "ensemble" en ese dominio). None si < MIN_INTERVAL_SAMPLES residuos.
    #[serde(default)]
    pub intervals: Option<EnsembleIntervals>,
    /// Dimensiones con drift detectado en el dominio ("impact", "cost",
    /// "time_hours") — el error reciente es >1.5× el histórico.
    #[serde(default)]
    pub drifted_dims: Vec<String>,
    /// method_id → peso normalizado usado en la fusión (debug/inspección).
    pub weights_used: HashMap<String, f64>,
}

/// Estado serializable de los pesos (log-scale) para persistencia.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EnsembleWeightsState {
    /// key: "{domain:?}:{method_id}" → log-weight (Hedge).
    pub log_weights: HashMap<String, f64>,
    /// Cuántas actualizaciones recibió cada clave (para diagnóstico).
    #[serde(default)]
    pub update_counts: HashMap<String, u64>,
}

// ============================================================================
// ENSEMBLE FORECASTER
// ============================================================================

pub struct EnsembleForecaster {
    backends: RwLock<HashMap<String, Arc<dyn PredictorBackend>>>,
    /// Log-weights por "{domain:?}:{method}". Log-scale evita underflow.
    state: RwLock<EnsembleWeightsState>,
    /// Residuos |predicho − real| por "{domain:?}:{method}:{dim}"
    /// (dim ∈ impact|cost|time_hours). Alimentan intervalos + drift.
    /// Se reconstruyen solos al restart vía el replay del learning engine.
    residuals: RwLock<HashMap<String, VecDeque<f64>>>,
    store_path: Option<PathBuf>,
    /// Tasa de aprendizaje de Hedge (η). Default 0.5 — moderado: con ~20
    /// observaciones por método ya separa claramente al mejor del peor.
    eta: f64,
    /// Umbral de divergencia relativa máxima por dimensión (igual que
    /// `EnsembleValidator::max_divergence_threshold`).
    max_divergence: f64,
    /// Umbral de coeficiente de variación por dimensión.
    max_cv: f64,
    /// Overrides de estrategias `promoted` por dominio (key: `{:?}` de
    /// DomainType). methods = subset permitido; weights = pesos explícitos
    /// (vacío = seguir usando Hedge). Los aplica `fuse`/`predict`.
    strategy_overrides: RwLock<HashMap<String, StrategyOverride>>,
}

/// Override de una estrategia promovida: restringe qué métodos votan y
/// opcionalmente fija pesos explícitos (normalizados a suma 1 en fuse).
#[derive(Debug, Clone)]
pub struct StrategyOverride {
    pub methods: Vec<String>,
    pub weights: HashMap<String, f64>,
}

impl EnsembleForecaster {
    pub fn new() -> Self {
        Self {
            backends: RwLock::new(HashMap::new()),
            state: RwLock::new(EnsembleWeightsState::default()),
            residuals: RwLock::new(HashMap::new()),
            store_path: None,
            eta: 0.5,
            max_divergence: 0.20,
            max_cv: 0.30,
            strategy_overrides: RwLock::new(HashMap::new()),
        }
    }

    /// Inyecta (o reemplaza) el override de una estrategia `promoted` para
    /// un dominio. methods vacío = todos los métodos siguen votando;
    /// weights vacío = se siguen usando los pesos Hedge aprendidos.
    pub fn set_strategy_override(
        &self,
        domain_key: &str,
        methods: Vec<String>,
        weights: HashMap<String, f64>,
    ) {
        self.strategy_overrides
            .write()
            .expect("invariant")
            .insert(
                domain_key.to_string(),
                StrategyOverride { methods, weights },
            );
    }

    /// Quita el override de un dominio (retire de la estrategia).
    pub fn clear_strategy_override(&self, domain_key: &str) {
        self.strategy_overrides
            .write()
            .expect("invariant")
            .remove(domain_key);
    }

    /// Dominios con override activo (para sincronizar contra el registry).
    pub fn strategy_override_keys(&self) -> Vec<String> {
        self.strategy_overrides
            .read()
            .expect("invariant")
            .keys()
            .cloned()
            .collect()
    }

    /// Override vigente para un dominio (None = Hedge puro).
    fn strategy_override_for(&self, domain: Option<DomainType>) -> Option<StrategyOverride> {
        let d = domain?;
        self.strategy_overrides
            .read()
            .expect("invariant")
            .get(&format!("{:?}", d))
            .cloned()
    }

    /// Con persistencia JSON de pesos (sobrevive restarts).
    pub fn with_store(path: PathBuf) -> Self {
        let mut f = Self::new();
        f.store_path = Some(path);
        f.load_persisted();
        f
    }

    pub fn with_eta(mut self, eta: f64) -> Self {
        self.eta = eta;
        self
    }

    /// Registra (o reemplaza) un backend de predicción.
    pub fn register_backend(&self, backend: Arc<dyn PredictorBackend>) {
        self.backends
            .write()
            .expect("invariant")
            .insert(backend.method_id().to_string(), backend);
    }

    // ------------------------------------------------------------------
    // PREDICCIÓN
    // ------------------------------------------------------------------

    /// Reúne las predicciones de todos los backends registrados para el
    /// dominio del contexto y las fusiona con los pesos aprendidos.
    ///
    /// - 0 miembros → None (el caller decide el fallback).
    /// - 1 miembro → pasa directo (sin fusión, sin aprendizaje extra).
    /// - ≥2 → media ponderada por dimensión + flag de contradicción.
    pub fn predict(&self, ctx: &PredictionContext) -> Option<FusedPrediction> {
        let members = self.collect_members(ctx);
        self.fuse(ctx.domain, &members)
    }

    /// Solo la fase de colección: cada backend vota su EnsembleMember.
    /// Público para endpoints que quieren exponer los votos crudos.
    pub fn collect_members(&self, ctx: &PredictionContext) -> Vec<EnsembleMember> {
        let backends = self.backends.read().expect("invariant");
        backends.values().filter_map(|b| b.predict(ctx)).collect()
    }

    /// Fusión pura: dado un dominio y una lista de miembros, produce la
    /// predicción combinada con los pesos aprendidos para ese dominio.
    ///
    /// Los métodos sin historial en el dominio pesan igual (log-weight 0) —
    /// exploration gratis en cold-start.
    pub fn fuse(
        &self,
        domain: Option<DomainType>,
        members: &[EnsembleMember],
    ) -> Option<FusedPrediction> {
        if members.is_empty() {
            return None;
        }

        // Override de estrategia promovida: restringe el subset de métodos
        // que votan. Si el filtro dejara el conjunto vacío se cae al
        // ensemble completo (degradación graceful — una estrategia nunca
        // debe apagar la predicción entera).
        let strategy_override = self.strategy_override_for(domain);
        let filtered: Vec<EnsembleMember> = match &strategy_override {
            Some(o) if !o.methods.is_empty() => {
                let f: Vec<EnsembleMember> = members
                    .iter()
                    .filter(|m| o.methods.iter().any(|s| s == &m.method_id))
                    .cloned()
                    .collect();
                if f.is_empty() {
                    members.to_vec()
                } else {
                    f
                }
            }
            _ => members.to_vec(),
        };
        let members = filtered.as_slice();

        if members.len() == 1 {
            let m = &members[0];
            let (intervals, drifted) = self.calibration_for(domain, &m.method_id);
            return Some(FusedPrediction {
                predicted_impact: m.predicted_impact,
                predicted_cost: m.predicted_cost,
                predicted_time_hours: m.predicted_time_hours,
                confidence_pct: m.confidence * 100.0,
                member_count: 1,
                contradictory: false,
                intervals,
                drifted_dims: drifted,
                weights_used: HashMap::from([(m.method_id.clone(), 1.0)]),
            });
        }

        // Pesos: si la estrategia promovida trae pesos explícitos se
        // normalizan a suma 1 y reemplazan a Hedge; si no, Hedge aprendió.
        let weights = match &strategy_override {
            Some(o) if !o.weights.is_empty() => {
                let sum: f64 = o.weights.values().sum();
                if sum > f64::EPSILON {
                    o.weights
                        .iter()
                        .map(|(k, v)| (k.clone(), v / sum))
                        .collect()
                } else {
                    self.normalized_weights(domain, members)
                }
            }
            _ => self.normalized_weights(domain, members),
        };

        // Voting por dimensión: un miembro "vota" en una dimensión sii su
        // valor predicho > 0. Convención: 0 = "no predije esto" (miembros
        // parciales como un predictor de solo-tiempo no arrastran las otras
        // dimensiones hacia cero). Documentado en EnsembleMember.
        let dims: [(&str, fn(&EnsembleMember) -> f64); 3] = [
            ("impact", |m| m.predicted_impact),
            ("cost", |m| m.predicted_cost),
            ("time_hours", |m| m.predicted_time_hours),
        ];

        let mut fused_values = [0.0f64; 3];
        let mut conf_num = 0.0;
        let mut conf_den = 0.0;
        for (di, (_, get)) in dims.iter().enumerate() {
            let mut num = 0.0;
            let mut den = 0.0;
            for m in members {
                let v = get(m);
                if v > 0.0 {
                    let w = weights.get(&m.method_id).copied().unwrap_or(0.0);
                    num += w * v;
                    den += w;
                    conf_num += w * m.confidence;
                    conf_den += w;
                }
            }
            fused_values[di] = if den > f64::EPSILON { num / den } else { 0.0 };
        }
        let confidence_pct = if conf_den > f64::EPSILON {
            conf_num / conf_den * 100.0
        } else {
            0.0
        };

        let (intervals, drifted) = self.calibration_for(domain, "ensemble");

        Some(FusedPrediction {
            predicted_impact: fused_values[0],
            predicted_cost: fused_values[1],
            predicted_time_hours: fused_values[2],
            confidence_pct,
            member_count: members.len(),
            contradictory: self.is_contradictory(members),
            intervals,
            drifted_dims: drifted,
            weights_used: weights,
        })
    }

    // ------------------------------------------------------------------
    // CALIBRACIÓN: intervalos conformales + drift detection
    // ------------------------------------------------------------------

    /// Intervalos (p50/p80/p95 de |error| histórico) + dims con drift para
    /// un método concreto en el dominio. Devuelve (intervals, drifted_dims).
    fn calibration_for(
        &self,
        domain: Option<DomainType>,
        method: &str,
    ) -> (Option<EnsembleIntervals>, Vec<String>) {
        let Some(d) = domain else {
            return (None, Vec::new());
        };
        let residuals = self.residuals.read().expect("invariant");

        // Los campos p50/p80/p95 son semianchos: el intervalo real es
        // [predicho − pXX, predicho + pXX] con predicho ± cuantil de |error|.
        let interval_for = |dim: &str| -> Option<PredictionInterval> {
            let dq = residuals.get(&format!("{:?}:{}:{}", d, method, dim))?;
            if dq.len() < MIN_INTERVAL_SAMPLES {
                return None;
            }
            let mut sorted: Vec<f64> = dq.iter().copied().collect();
            sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
            Some(PredictionInterval {
                p50: quantile(&sorted, 0.50),
                p80: quantile(&sorted, 0.80),
                p95: quantile(&sorted, 0.95),
            })
        };

        let impact = interval_for("impact");
        let cost = interval_for("cost");
        let time = interval_for("time_hours");
        let intervals = if impact.is_some() || cost.is_some() || time.is_some() {
            Some(EnsembleIntervals {
                impact,
                cost,
                time_hours: time,
            })
        } else {
            None
        };

        let mut drifted = Vec::new();
        for dim in ["impact", "cost", "time_hours"] {
            if let Some(dq) = residuals.get(&format!("{:?}:{}:{}", d, method, dim)) {
                if detect_drift(dq) {
                    drifted.push(dim.to_string());
                }
            }
        }
        (intervals, drifted)
    }

    /// Reporte de drift para todos los (dominio, método, dim) con datos —
    /// para el endpoint de inspección.
    pub fn drift_report(&self) -> Vec<serde_json::Value> {
        let residuals = self.residuals.read().expect("invariant");
        let mut out = Vec::new();
        for (key, dq) in residuals.iter() {
            if dq.len() < DRIFT_MIN_BASELINE + DRIFT_WINDOW {
                continue;
            }
            let (recent, baseline) = split_recent_baseline(dq);
            if let (Some(rm), Some(bm)) = (mean(&recent), mean(&baseline)) {
                if bm > 0.0 {
                    out.push(serde_json::json!({
                        "key": key,
                        "n": dq.len(),
                        "recent_mae": rm,
                        "baseline_mae": bm,
                        "ratio": rm / bm,
                        "drifted": rm > DRIFT_RATIO * bm,
                    }));
                }
            }
        }
        out
    }

    /// Peso normalizado por método para el dominio: softmax sobre log-weights.
    /// Métodos sin historial reciben el máximo log-weight del dominio
    /// (optimismo inicial — si nunca probaron, se les da el beneficio de la duda).
    fn normalized_weights(
        &self,
        domain: Option<DomainType>,
        members: &[EnsembleMember],
    ) -> HashMap<String, f64> {
        let state = self.state.read().expect("invariant");
        let max_log = members
            .iter()
            .filter_map(|m| {
                domain
                    .map(|d| self.key(d, &m.method_id))
                    .and_then(|k| state.log_weights.get(&k).copied())
            })
            .fold(0.0f64, f64::max);

        let mut raw: HashMap<String, f64> = HashMap::new();
        let mut sum = 0.0;
        for m in members {
            let logw = domain
                .map(|d| self.key(d, &m.method_id))
                .and_then(|k| state.log_weights.get(&k).copied())
                .unwrap_or(max_log); // unseen → optimismo
            let w = (logw - max_log).exp();
            raw.insert(m.method_id.clone(), w);
            sum += w;
        }
        if sum > f64::EPSILON {
            for v in raw.values_mut() {
                *v /= sum;
            }
        }
        raw
    }

    // ------------------------------------------------------------------
    // APRENDIZAJE (Hedge update)
    // ------------------------------------------------------------------

    /// Actualiza los pesos a partir de un execution record real: cada miembro
    /// del ensemble recibe un log-weight += η · accuracy(método).
    ///
    /// Accuracy por dimensión = 1 - |pred - actual| / |pred| (misma fórmula
    /// que `PredictionLearningEngine::ingest`), clampeada a [0,1] para que un
    /// método consistentemente malo no genere recompensas negativas sin cota.
    pub fn update_from_record(&self, record: &PredictionExecutionRecord) {
        // ── Residuos para intervalos + drift ──────────────────────────
        // Se registran SIEMPRE (incluso sin members): el record-level usa
        // "ensemble" si el record vino del ensemble, si no su method_id.
        let record_method = if !record.ensemble_members.is_empty() {
            "ensemble".to_string()
        } else {
            record
                .method_id
                .clone()
                .unwrap_or_else(|| "unknown".to_string())
        };
        self.push_residual(
            record.domain,
            &record_method,
            "impact",
            record.predicted_impact,
            record.actual_impact,
        );
        self.push_residual(
            record.domain,
            &record_method,
            "cost",
            record.predicted_cost,
            record.actual_cost,
        );
        self.push_residual(
            record.domain,
            &record_method,
            "time_hours",
            record.predicted_time_hours,
            record.actual_time_hours,
        );

        if record.ensemble_members.is_empty() {
            return;
        }
        for member in &record.ensemble_members {
            let accuracy = self.member_accuracy(member, record);
            let key = self.key(record.domain, &member.method_id);
            let mut state = self.state.write().expect("invariant");
            *state.log_weights.entry(key.clone()).or_insert(0.0) += self.eta * accuracy;
            *state.update_counts.entry(key).or_insert(0) += 1;
            // Renormalizar por dominio: restar el máximo log-weight mantiene
            // los exponentes acotados sin cambiar los pesos relativos.
            let prefix = format!("{:?}:", record.domain);
            let max_log = state
                .log_weights
                .iter()
                .filter(|(k, _)| k.starts_with(&prefix))
                .map(|(_, v)| *v)
                .fold(f64::NEG_INFINITY, f64::max);
            if max_log.is_finite() {
                for (k, v) in state.log_weights.iter_mut() {
                    if k.starts_with(&prefix) {
                        *v -= max_log;
                    }
                }
            }
        }

        // Residuos por miembro votante (solo dims que votó, predicted > 0).
        for m in &record.ensemble_members {
            self.push_residual(
                record.domain,
                &m.method_id,
                "impact",
                m.predicted_impact,
                record.actual_impact,
            );
            self.push_residual(
                record.domain,
                &m.method_id,
                "cost",
                m.predicted_cost,
                record.actual_cost,
            );
            self.push_residual(
                record.domain,
                &m.method_id,
                "time_hours",
                m.predicted_time_hours,
                record.actual_time_hours,
            );
        }

        self.persist();
    }

    /// Agrega un residuo |predicho − real| si el miembro votó en esa dim
    /// (predicted > 0 — misma convención que la fusión).
    fn push_residual(
        &self,
        domain: DomainType,
        method: &str,
        dim: &str,
        predicted: f64,
        actual: f64,
    ) {
        if predicted <= 0.0 || !actual.is_finite() {
            return;
        }
        let key = format!("{:?}:{}:{}", domain, method, dim);
        let mut residuals = self.residuals.write().expect("invariant");
        let dq = residuals.entry(key).or_default();
        dq.push_back((predicted - actual).abs());
        while dq.len() > RESIDUAL_CAP {
            dq.pop_front();
        }
    }

    /// Accuracy media de un miembro sobre las dimensiones que SÍ votó
    /// (predicted > 0). Misma fórmula relativa que el learning engine,
    /// clampeada a [0,1]. Sin votos → 0.0.
    fn member_accuracy(&self, m: &EnsembleMember, r: &PredictionExecutionRecord) -> f64 {
        let dim = |p: f64, a: f64| -> Option<f64> {
            if p > 0.0 {
                Some((1.0 - (p - a).abs() / p).clamp(0.0, 1.0))
            } else {
                None
            }
        };
        let accs: Vec<f64> = [
            dim(m.predicted_impact, r.actual_impact),
            dim(m.predicted_cost, r.actual_cost),
            dim(m.predicted_time_hours, r.actual_time_hours),
        ]
        .into_iter()
        .flatten()
        .collect();
        if accs.is_empty() {
            0.0
        } else {
            accs.iter().sum::<f64>() / accs.len() as f64
        }
    }

    // ------------------------------------------------------------------
    // INSPECCIÓN
    // ------------------------------------------------------------------

    /// Pesos normalizados actuales por dominio (para el endpoint de
    /// inspección). Devuelve {"Domain::method": peso} por dominio.
    pub fn weights_snapshot(&self) -> HashMap<String, HashMap<String, f64>> {
        let state = self.state.read().expect("invariant");
        // Agrupar por dominio.
        let mut out: HashMap<String, HashMap<String, f64>> = HashMap::new();
        for (key, logw) in &state.log_weights {
            if let Some((domain, method)) = key.split_once(':') {
                out.entry(domain.to_string())
                    .or_default()
                    .insert(method.to_string(), *logw);
            }
        }
        out
    }

    /// Pesos softmax normalizados para TODOS los dominios con historial.
    /// Devuelve {"DomainDebug": {"method": peso_normalizado}}.
    pub fn all_domain_weights(&self) -> HashMap<String, HashMap<String, f64>> {
        let state = self.state.read().expect("invariant");
        // Agrupar log-weights por dominio.
        let mut by_domain: HashMap<String, Vec<(String, f64)>> = HashMap::new();
        for (key, logw) in &state.log_weights {
            if let Some((domain, method)) = key.split_once(':') {
                by_domain
                    .entry(domain.to_string())
                    .or_default()
                    .push((method.to_string(), *logw));
            }
        }
        let mut out = HashMap::new();
        for (domain, entries) in by_domain {
            let max_log = entries
                .iter()
                .map(|(_, v)| *v)
                .fold(f64::NEG_INFINITY, f64::max);
            let mut sum = 0.0;
            let mut methods = HashMap::new();
            for (m, lw) in &entries {
                let w = (lw - max_log).exp();
                methods.insert(m.clone(), w);
                sum += w;
            }
            if sum > f64::EPSILON {
                for v in methods.values_mut() {
                    *v /= sum;
                }
            }
            out.insert(domain, methods);
        }
        out
    }

    /// Versión "weights" para un dominio concreto: softmax sobre log-weights.
    pub fn domain_weights(&self, domain: DomainType) -> HashMap<String, f64> {
        let state = self.state.read().expect("invariant");
        let prefix = format!("{:?}:", domain);
        let entries: Vec<(String, f64)> = state
            .log_weights
            .iter()
            .filter(|(k, _)| k.starts_with(&prefix))
            .map(|(k, v)| (k[prefix.len()..].to_string(), *v))
            .collect();
        if entries.is_empty() {
            return HashMap::new();
        }
        let max_log = entries
            .iter()
            .map(|(_, v)| *v)
            .fold(f64::NEG_INFINITY, f64::max);
        let mut out = HashMap::new();
        let mut sum = 0.0;
        for (m, lw) in &entries {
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

    // ------------------------------------------------------------------
    // DIVERGENCIA (misma semántica que EnsembleValidator)
    // ------------------------------------------------------------------

    fn is_contradictory(&self, members: &[EnsembleMember]) -> bool {
        let dims: [(&str, fn(&EnsembleMember) -> f64); 3] = [
            ("impact", |m| m.predicted_impact),
            ("cost", |m| m.predicted_cost),
            ("time_hours", |m| m.predicted_time_hours),
        ];
        dims.iter().any(|(_, get)| {
            // Solo miembros que votaron en esta dimensión (valor > 0).
            let values: Vec<f64> = members
                .iter()
                .map(|m| get(m))
                .filter(|v| *v > 0.0)
                .collect();
            if values.len() < 2 {
                return false;
            }
            let mean = values.iter().sum::<f64>() / values.len() as f64;
            if mean.abs() <= f64::EPSILON {
                return false; // dimensión degenerada — no comparable
            }
            let max_div = values
                .iter()
                .map(|v| (v - mean).abs() / mean.abs())
                .fold(0.0, f64::max);
            let var = values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / values.len() as f64;
            let cv = var.sqrt() / mean.abs();
            max_div > self.max_divergence || cv > self.max_cv
        })
    }

    // ------------------------------------------------------------------
    // PERSISTENCIA
    // ------------------------------------------------------------------

    fn key(&self, domain: DomainType, method: &str) -> String {
        format!("{:?}:{}", domain, method)
    }

    fn load_persisted(&self) {
        let Some(path) = &self.store_path else {
            return;
        };
        let Ok(content) = std::fs::read_to_string(path) else {
            return;
        };
        if let Ok(state) = serde_json::from_str::<EnsembleWeightsState>(&content) {
            *self.state.write().expect("invariant") = state;
        }
    }

    fn persist(&self) {
        let Some(path) = &self.store_path else {
            return;
        };
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let state = self.state.read().expect("invariant").clone();
        if let Ok(json) = serde_json::to_string_pretty(&state) {
            let _ = std::fs::write(path, json);
        }
    }
}

impl Default for EnsembleForecaster {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// HELPERS (intervalos conformales + drift)
// ============================================================================

/// Cuantil por interpolación lineal sobre slice ordenado.
fn quantile(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let pos = q * (sorted.len() - 1) as f64;
    let lo = pos.floor() as usize;
    let hi = pos.ceil() as usize;
    let frac = pos - lo as f64;
    sorted[lo] + frac * (sorted[hi] - sorted[lo])
}

fn mean(xs: &[f64]) -> Option<f64> {
    if xs.is_empty() {
        return None;
    }
    Some(xs.iter().sum::<f64>() / xs.len() as f64)
}

/// Parte el historial en (recientes = últimos DRIFT_WINDOW, baseline = resto).
fn split_recent_baseline(dq: &VecDeque<f64>) -> (Vec<f64>, Vec<f64>) {
    let n = dq.len();
    let recent: Vec<f64> = dq
        .iter()
        .skip(n.saturating_sub(DRIFT_WINDOW))
        .copied()
        .collect();
    let baseline: Vec<f64> = dq
        .iter()
        .take(n.saturating_sub(DRIFT_WINDOW))
        .copied()
        .collect();
    (recent, baseline)
}

/// Drift si la media de |error| de los últimos DRIFT_WINDOW residuos supera
/// DRIFT_RATIO × la media del baseline histórico (mínimo DRIFT_MIN_BASELINE).
fn detect_drift(dq: &VecDeque<f64>) -> bool {
    if dq.len() < DRIFT_MIN_BASELINE + DRIFT_WINDOW {
        return false;
    }
    let (recent, baseline) = split_recent_baseline(dq);
    match (mean(&recent), mean(&baseline)) {
        (Some(rm), Some(bm)) if bm > 0.0 => rm > DRIFT_RATIO * bm,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(method: &str, impact: f64, cost: f64, time: f64, conf: f64) -> EnsembleMember {
        EnsembleMember {
            method_id: method.to_string(),
            predicted_impact: impact,
            predicted_cost: cost,
            predicted_time_hours: time,
            confidence: conf,
        }
    }

    fn record_with_members(
        domain: DomainType,
        actual_impact: f64,
        actual_cost: f64,
        actual_time: f64,
        members: Vec<EnsembleMember>,
    ) -> PredictionExecutionRecord {
        PredictionExecutionRecord {
            prediction_id: uuid::Uuid::new_v4(),
            domain,
            predicted_impact: 0.5,
            actual_impact,
            predicted_cost: 50.0,
            actual_cost,
            predicted_time_hours: 5.0,
            actual_time_hours: actual_time,
            confidence_pct: 60.0,
            was_successful: true,
            executed_at: chrono::Utc::now(),
            method_id: Some("ensemble".to_string()),
            features: HashMap::new(),
            ensemble_members: members,
        }
    }

    #[test]
    fn cold_start_uniform_weights_give_simple_mean() {
        let f = EnsembleForecaster::new();
        let members = vec![
            member("a", 0.8, 100.0, 4.0, 0.9),
            member("b", 0.6, 120.0, 6.0, 0.7),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!((out.predicted_impact - 0.7).abs() < 1e-9);
        assert_eq!(out.member_count, 2);
        assert!(!out.contradictory);
        assert!((out.weights_used["a"] - 0.5).abs() < 1e-9);
    }

    #[test]
    fn better_method_gains_weight_over_time() {
        let f = EnsembleForecaster::new();
        // "good" siempre predice exacto; "bad" siempre erra feo.
        for _ in 0..30 {
            let record = record_with_members(
                DomainType::Technology,
                0.75,
                100.0,
                5.0,
                vec![
                    member("good", 0.75, 100.0, 5.0, 0.9),
                    member("bad", 0.1, 400.0, 20.0, 0.3),
                ],
            );
            f.update_from_record(&record);
        }
        let weights = f.domain_weights(DomainType::Technology);
        assert!(weights["good"] > 0.9, "good debería dominar: {:?}", weights);
        assert!(weights["bad"] < 0.1);
    }

    #[test]
    fn weights_are_per_domain() {
        let f = EnsembleForecaster::new();
        for _ in 0..20 {
            f.update_from_record(&record_with_members(
                DomainType::Technology,
                0.5,
                10.0,
                1.0,
                vec![
                    member("a", 0.5, 10.0, 1.0, 0.9),
                    member("b", 0.9, 90.0, 9.0, 0.4),
                ],
            ));
            f.update_from_record(&record_with_members(
                DomainType::Health,
                0.5,
                10.0,
                1.0,
                vec![
                    member("a", 0.9, 90.0, 9.0, 0.4),
                    member("b", 0.5, 10.0, 1.0, 0.9),
                ],
            ));
        }
        let tech = f.domain_weights(DomainType::Technology);
        let health = f.domain_weights(DomainType::Health);
        assert!(tech["a"] > tech["b"]);
        assert!(health["b"] > health["a"]);
    }

    #[test]
    fn divergence_flags_contradictory() {
        let f = EnsembleForecaster::new();
        let members = vec![
            member("a", 0.5, 50.0, 5.0, 0.9),
            member("b", 0.5, 50.0, 50.0, 0.9), // time 10x → divergencia
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!(out.contradictory);
    }

    #[test]
    fn single_member_passes_through() {
        let f = EnsembleForecaster::new();
        let members = vec![member("solo", 0.7, 70.0, 7.0, 0.8)];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert_eq!(out.predicted_impact, 0.7);
        assert_eq!(out.member_count, 1);
    }

    #[test]
    fn weights_persist_across_instances() {
        let dir = std::env::temp_dir().join(format!("byebut_ef_test_{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let path = dir.join("weights.json");
        let _ = std::fs::remove_file(&path);

        {
            let f = EnsembleForecaster::with_store(path.clone());
            for _ in 0..10 {
                f.update_from_record(&record_with_members(
                    DomainType::Technology,
                    0.5,
                    10.0,
                    1.0,
                    vec![
                        member("a", 0.5, 10.0, 1.0, 0.9),
                        member("b", 0.9, 90.0, 9.0, 0.4),
                    ],
                ));
            }
        }
        let f2 = EnsembleForecaster::with_store(path.clone());
        let weights = f2.domain_weights(DomainType::Technology);
        assert!(
            weights["a"] > weights["b"],
            "pesos debieron persistir: {:?}",
            weights
        );

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn partial_member_only_votes_on_its_dimension() {
        // "timing" solo predice tiempo (impact/cost = 0 → no vota).
        // La fusión no debe arrastrar impact/cost hacia 0.
        let f = EnsembleForecaster::new();
        let members = vec![
            member("full", 0.8, 100.0, 4.0, 0.9),
            member("timing_only", 0.0, 0.0, 8.0, 0.6),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!(
            (out.predicted_impact - 0.8).abs() < 1e-9,
            "impact no debe diluirse"
        );
        assert!((out.predicted_cost - 100.0).abs() < 1e-9);
        // time_hours: media de 4 y 8 = 6.0
        assert!((out.predicted_time_hours - 6.0).abs() < 1e-9);
    }

    #[test]
    fn record_without_members_does_not_update() {
        let f = EnsembleForecaster::new();
        let mut record = record_with_members(
            DomainType::Technology,
            0.5,
            10.0,
            1.0,
            vec![member("a", 0.5, 10.0, 1.0, 0.9)],
        );
        record.ensemble_members.clear();
        f.update_from_record(&record);
        assert!(f.domain_weights(DomainType::Technology).is_empty());
    }

    // ── Fase 4: intervalos + drift ────────────────────────────────────

    fn record_predicted(
        domain: DomainType,
        pred_impact: f64,
        pred_cost: f64,
        pred_time: f64,
        act_impact: f64,
        act_cost: f64,
        act_time: f64,
    ) -> PredictionExecutionRecord {
        PredictionExecutionRecord {
            prediction_id: uuid::Uuid::new_v4(),
            domain,
            predicted_impact: pred_impact,
            actual_impact: act_impact,
            predicted_cost: pred_cost,
            actual_cost: act_cost,
            predicted_time_hours: pred_time,
            actual_time_hours: act_time,
            confidence_pct: 80.0,
            was_successful: true,
            executed_at: chrono::Utc::now(),
            method_id: Some("ensemble".to_string()),
            features: HashMap::new(),
            ensemble_members: vec![],
        }
    }

    #[test]
    fn intervals_appear_after_min_samples() {
        let f = EnsembleForecaster::new();
        // 25 records "ensemble" con error constante ±0.1 en impact.
        for _ in 0..25 {
            f.update_from_record(&record_predicted(
                DomainType::Technology,
                0.50,
                10.0,
                5.0,
                0.60,
                10.0,
                5.0, // impact err = 0.10 siempre
            ));
        }
        let members = vec![
            member("a", 0.5, 10.0, 5.0, 0.9),
            member("b", 0.6, 12.0, 6.0, 0.8),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        let iv = out.intervals.expect("debería haber intervalos");
        let impact = iv.impact.expect("impact interval");
        // error constante 0.10 → p50=p80=p95 ≈ 0.10
        assert!((impact.p50 - 0.10).abs() < 1e-6, "p50={}", impact.p50);
        assert!((impact.p80 - 0.10).abs() < 1e-6);
        assert!((impact.p95 - 0.10).abs() < 1e-6);
        // cost/time: predicted==actual → residuo 0 → intervalo 0 (válido)
        assert!(iv.cost.is_some() && iv.time_hours.is_some());
    }

    #[test]
    fn intervals_none_below_min_samples() {
        let f = EnsembleForecaster::new();
        for _ in 0..10 {
            f.update_from_record(&record_predicted(
                DomainType::Technology,
                0.5,
                10.0,
                5.0,
                0.6,
                10.0,
                5.0,
            ));
        }
        let members = vec![
            member("a", 0.5, 10.0, 5.0, 0.9),
            member("b", 0.6, 12.0, 6.0, 0.8),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!(out.intervals.is_none(), "<20 residuos → sin intervalos");
    }

    #[test]
    fn drift_detected_on_error_spike() {
        let f = EnsembleForecaster::new();
        // 30 records baseline con error chico (0.05), luego 20 con error
        // grande (0.5) → la ventana reciente explota el baseline.
        for _ in 0..30 {
            f.update_from_record(&record_predicted(
                DomainType::Technology,
                0.50,
                10.0,
                5.0,
                0.55,
                10.0,
                5.0, // err impact = 0.05
            ));
        }
        for _ in 0..20 {
            f.update_from_record(&record_predicted(
                DomainType::Technology,
                0.50,
                10.0,
                5.0,
                1.00,
                10.0,
                5.0, // err impact = 0.50
            ));
        }
        let members = vec![
            member("a", 0.5, 10.0, 5.0, 0.9),
            member("b", 0.6, 12.0, 6.0, 0.8),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!(
            out.drifted_dims.contains(&"impact".to_string()),
            "impact debería estar en drift: {:?}",
            out.drifted_dims
        );
        // cost/time no driftaron (error constante 0)
        assert!(!out.drifted_dims.contains(&"cost".to_string()));
    }
}
