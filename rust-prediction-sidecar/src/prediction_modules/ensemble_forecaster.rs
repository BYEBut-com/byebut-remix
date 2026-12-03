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
use crate::prediction_modules::learning_engine::{
    is_core_dim, is_valid_extra_dim, EnsembleMember, PredictionExecutionRecord,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap, VecDeque};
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
/// Las 3 canónicas son campos; las dims extra se inlinean vía flatten.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnsembleIntervals {
    pub impact: Option<PredictionInterval>,
    pub cost: Option<PredictionInterval>,
    pub time_hours: Option<PredictionInterval>,
    /// Intervalos de dimensiones extra (lcoe_usd_mwh, etc.) — serializan
    /// inline junto a las canónicas. Vacío = solo triple.
    #[serde(flatten, default)]
    pub extra: BTreeMap<String, PredictionInterval>,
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
    /// "time_hours" y cualquier dim extra con residuos) — el error
    /// reciente es >1.5× el histórico.
    #[serde(default)]
    pub drifted_dims: Vec<String>,
    /// Dimensiones extra fusionadas (excluye las 3 canónicas, que van en
    /// sus campos). Presencia = el ensemble tiene datos para esa dim.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub outcomes: BTreeMap<String, f64>,
    /// dim → method_id → peso normalizado usado en la fusión de ESA dim
    /// (debug/inspección). Los pesos Hedge son por (dominio, método, dim)
    /// desde el refactor de outcomes — dos dims pueden tener pesos
    /// distintos para el mismo método.
    pub weights_used: BTreeMap<String, HashMap<String, f64>>,
}

/// Estado serializable de los pesos (log-scale) para persistencia.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EnsembleWeightsState {
    /// key: "{domain:?}:{method_id}" → log-weight (Hedge). Prior global
    /// del método en el dominio — se actualiza con la accuracy promedio
    /// y sirve de fallback para dims sin historial propio.
    pub log_weights: HashMap<String, f64>,
    /// key: "{domain:?}:{method_id}:{dim}" → log-weight por dimensión.
    /// Cada dim aprende por separado: un método puede ser excelente en
    /// "impact" y malo en "lcoe_usd_mwh" — sus pesos divergen.
    #[serde(default)]
    pub dim_log_weights: HashMap<String, f64>,
    /// Cuántas actualizaciones recibió cada clave (para diagnóstico).
    #[serde(default)]
    pub update_counts: HashMap<String, u64>,
    /// Idem `update_counts` para las claves por dim.
    #[serde(default)]
    pub dim_update_counts: HashMap<String, u64>,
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
    /// Overrides de estrategias `promoted`. Dos niveles de key:
    ///   - `"{domain:?}"`          → aplica a TODAS las dims (legacy/manual).
    ///   - `"{domain:?}:{dim}"`    → aplica solo a esa dim (estrategias del
    ///     CombinationSearcher, que son per-dim desde el refactor de
    ///     outcomes). Una estrategia de "lcoe_usd_mwh" NUNCA filtra la
    ///     fusión de "impact"/"cost".
    /// methods = subset permitido; weights = pesos explícitos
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

    /// Inyecta (o reemplaza) el override de una estrategia `promoted`.
    /// `override_key` es `"{domain:?}"` para un override de dominio
    /// (todas las dims) o `"{domain:?}:{dim}"` para uno específico de dim
    /// (ver `set_strategy_override_dim`). methods vacío = todos los
    /// métodos siguen votando; weights vacío = Hedge aprendido.
    pub fn set_strategy_override(
        &self,
        override_key: &str,
        methods: Vec<String>,
        weights: HashMap<String, f64>,
    ) {
        self.strategy_overrides.write().expect("invariant").insert(
            override_key.to_string(),
            StrategyOverride { methods, weights },
        );
    }

    /// Override específico de dimensión: key `"{domain_key}:{dim}"`.
    /// `domain_key` es el `{:?}` del DomainType (ej. "Technology").
    pub fn set_strategy_override_dim(
        &self,
        domain_key: &str,
        dim: &str,
        methods: Vec<String>,
        weights: HashMap<String, f64>,
    ) {
        self.set_strategy_override(&format!("{}:{}", domain_key, dim), methods, weights);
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

    /// Override vigente para una dim concreta: busca la key
    /// `"{domain:?}:{dim}"`. NO cae al override de dominio — la
    /// precedencia la decide `fuse` (dim-específico > dominio).
    fn dim_override_for(
        &self,
        domain: Option<DomainType>,
        dim: &str,
    ) -> Option<StrategyOverride> {
        let d = domain?;
        self.strategy_overrides
            .read()
            .expect("invariant")
            .get(&format!("{:?}:{}", d, dim))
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

        // Override de DOMINIO (legacy/manual): restringe el subset de
        // métodos que votan en TODAS las dims. Los overrides por dim
        // (estrategias del CombinationSearcher) se resuelven dentro del
        // loop por dim y tienen precedencia. Si un filtro dejara el
        // conjunto vacío se cae al ensemble completo — una estrategia
        // nunca debe apagar la predicción entera.
        let domain_override = self.strategy_override_for(domain);
        let base_members: Vec<EnsembleMember> = match &domain_override {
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

        if base_members.len() == 1 {
            let m = &base_members[0];
            let (intervals, drifted) = self.calibration_for(domain, &m.method_id);
            let mut weights_used = BTreeMap::new();
            for (dim, _) in m.voted_predictions() {
                weights_used.insert(
                    dim.to_string(),
                    HashMap::from([(m.method_id.clone(), 1.0)]),
                );
            }
            return Some(FusedPrediction {
                predicted_impact: m.predicted_impact,
                predicted_cost: m.predicted_cost,
                predicted_time_hours: m.predicted_time_hours,
                confidence_pct: m.confidence * 100.0,
                member_count: 1,
                contradictory: false,
                intervals,
                drifted_dims: drifted,
                weights_used,
                outcomes: extra_outcomes_map(m),
            });
        }

        // Universo de dimensiones: las que algún miembro votó — triple
        // canónico (pred>0, convención legacy) + extras por presencia de
        // clave en `outcomes`. La fusión corre por dim de forma idéntica
        // pero con SUS pesos y SU override.
        let mut dim_set: BTreeSet<&str> = BTreeSet::new();
        for m in &base_members {
            for (dim, _) in m.voted_predictions() {
                dim_set.insert(dim);
            }
        }
        let dims: Vec<&str> = dim_set.into_iter().collect();

        let mut fused_values: HashMap<String, f64> = HashMap::new();
        let mut weights_by_dim: BTreeMap<String, HashMap<String, f64>> = BTreeMap::new();
        let mut conf_num = 0.0;
        let mut conf_den = 0.0;
        for dim in &dims {
            // Override específico de la dim (estrategias per-dim del
            // searcher): filtra métodos y/o fija pesos SOLO para esta dim.
            let dim_override = self.dim_override_for(domain, dim);
            let eff_members: Vec<EnsembleMember> = match &dim_override {
                Some(o) if !o.methods.is_empty() => {
                    let f: Vec<EnsembleMember> = base_members
                        .iter()
                        .filter(|m| o.methods.iter().any(|s| s == &m.method_id))
                        .cloned()
                        .collect();
                    if f.is_empty() {
                        base_members.clone()
                    } else {
                        f
                    }
                }
                _ => base_members.clone(),
            };
            if eff_members.is_empty() {
                continue;
            }

            // Pesos: explícitos del override de dim > explícitos del
            // override de dominio > Hedge aprendido POR DIM (con fallback
            // al prior de dominio para dims sin historial).
            let explicit = dim_override
                .as_ref()
                .and_then(|o| normalize_explicit_weights(&o.weights))
                .or_else(|| {
                    domain_override
                        .as_ref()
                        .and_then(|o| normalize_explicit_weights(&o.weights))
                });
            let weights = match explicit {
                Some(w) => w,
                None => self.normalized_weights(domain, &eff_members, dim),
            };

            let mut num = 0.0;
            let mut den = 0.0;
            for m in &eff_members {
                if let Some(v) = m.prediction_for(*dim) {
                    let w = weights.get(&m.method_id).copied().unwrap_or(0.0);
                    num += w * v;
                    den += w;
                    conf_num += w * m.confidence;
                    conf_den += w;
                }
            }
            if den > f64::EPSILON {
                fused_values.insert((*dim).to_string(), num / den);
                weights_by_dim.insert((*dim).to_string(), weights);
            }
        }
        let confidence_pct = if conf_den > f64::EPSILON {
            conf_num / conf_den * 100.0
        } else {
            0.0
        };

        let (intervals, drifted) = self.calibration_for(domain, "ensemble");
        let mut extra = BTreeMap::new();
        for (dim, v) in &fused_values {
            if is_valid_extra_dim(dim) {
                extra.insert(dim.clone(), *v);
            }
        }

        Some(FusedPrediction {
            predicted_impact: fused_values.get("impact").copied().unwrap_or(0.0),
            predicted_cost: fused_values.get("cost").copied().unwrap_or(0.0),
            predicted_time_hours: fused_values.get("time_hours").copied().unwrap_or(0.0),
            confidence_pct,
            member_count: base_members.len(),
            contradictory: self.is_contradictory(&base_members),
            intervals,
            drifted_dims: drifted,
            weights_used: weights_by_dim,
            outcomes: extra,
        })
    }

    // ------------------------------------------------------------------
    // CALIBRACIÓN: intervalos conformales + drift detection
    // ------------------------------------------------------------------

    /// Intervalos (p50/p80/p95 de |error| histórico) + dims con drift para
    /// un método concreto en el dominio. Cubre el triple canónico y
    /// cualquier dim extra con residuos. Devuelve (intervals, drifted_dims).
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

        // Dims con residuos para este (dominio, método): prefijo de key.
        let prefix = format!("{:?}:{}:", d, method);
        let mut dims: BTreeSet<String> = BTreeSet::new();
        for key in residuals.keys() {
            if let Some(dim) = key.strip_prefix(&prefix) {
                dims.insert(dim.to_string());
            }
        }

        let mut impact = None;
        let mut cost = None;
        let mut time_hours = None;
        let mut extra = BTreeMap::new();
        for dim in &dims {
            if let Some(iv) = interval_for(dim) {
                match dim.as_str() {
                    "impact" => impact = Some(iv),
                    "cost" => cost = Some(iv),
                    "time_hours" => time_hours = Some(iv),
                    _ => {
                        extra.insert(dim.clone(), iv);
                    }
                }
            }
        }
        let intervals = if impact.is_some() || cost.is_some() || time_hours.is_some() || !extra.is_empty() {
            Some(EnsembleIntervals {
                impact,
                cost,
                time_hours,
                extra,
            })
        } else {
            None
        };

        let mut drifted = Vec::new();
        for dim in &dims {
            if let Some(dq) = residuals.get(&format!("{:?}:{}:{}", d, method, dim)) {
                if detect_drift(dq) {
                    drifted.push(dim.clone());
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

    /// Peso normalizado por método para UNA dimensión del dominio:
    /// softmax sobre log-weights. La dim resuelve su log-weight así:
    /// `dim_log_weights["{d}:{m}:{dim}"]` si existe historial en esa dim;
    /// si no, cae al prior de dominio `log_weights["{d}:{m}"]` (transfer
    /// learning — un método probado en el dominio es un prior razonable
    /// para una dim nueva; se autocorrige cuando llegan outcomes de la
    /// dim). Sin ninguno de los dos → optimismo inicial (max_log).
    fn normalized_weights(
        &self,
        domain: Option<DomainType>,
        members: &[EnsembleMember],
        dim: &str,
    ) -> HashMap<String, f64> {
        let state = self.state.read().expect("invariant");
        let resolved = |m: &EnsembleMember| -> Option<f64> {
            let d = domain?;
            let base = self.key(d, &m.method_id);
            state
                .dim_log_weights
                .get(&format!("{}:{}", base, dim))
                .or_else(|| state.log_weights.get(&base))
                .copied()
        };
        let max_log = members
            .iter()
            .filter_map(resolved)
            .fold(0.0f64, f64::max);

        let mut raw: HashMap<String, f64> = HashMap::new();
        let mut sum = 0.0;
        for m in members {
            let logw = resolved(m).unwrap_or(max_log); // unseen → optimismo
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
    /// Persiste el estado al final (una escritura por record).
    pub fn update_from_record(&self, record: &PredictionExecutionRecord) {
        self.update_from_record_inner(record, true);
    }

    /// Variante sin persistencia — para replays masivos (load_persisted
    /// replaya ~30K records; persistir por record eran ~30K escrituras
    /// de ensemble_weights.json en cada restart). El caller debe llamar
    /// `persist_now()` una vez al terminar el lote.
    pub(crate) fn update_from_record_unpersisted(
        &self,
        record: &PredictionExecutionRecord,
    ) {
        self.update_from_record_inner(record, false);
    }

    /// Persiste el estado de pesos actual (fin de un lote de updates
    /// unpersisted, o flush manual).
    pub fn persist_now(&self) {
        self.persist();
    }

    fn update_from_record_inner(&self, record: &PredictionExecutionRecord, persist: bool) {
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
        // Residuales record-level para TODAS las dims con outcome:
        // triple canónico (pred>0 = voto, convención legacy) + extras
        // por presencia en `outcomes` (admite valores <=0/negativos).
        for (dim, predicted, actual) in record.iter_outcomes() {
            let positive_only = is_core_dim(dim);
            self.push_residual(
                record.domain,
                &record_method,
                dim,
                predicted,
                actual,
                positive_only,
            );
        }

        if record.ensemble_members.is_empty() {
            return;
        }
        for member in &record.ensemble_members {
            let accuracy = self.member_accuracy(member, record);
            let key = self.key(record.domain, &member.method_id);
            // Accuracies por dim votada (triple + extras) — cada dim
            // alimenta SU log-weight; el promedio alimenta el prior de
            // dominio (fallback para dims sin historial).
            let mut dim_updates: Vec<(String, f64)> = Vec::new();
            for (dim, p) in member.voted_predictions() {
                let Some(a) = record.outcome_actual(dim) else {
                    continue;
                };
                if !a.is_finite() {
                    continue;
                }
                dim_updates.push((
                    dim.to_string(),
                    dim_accuracy(p, a, is_core_dim(dim)),
                ));
            }
            let mut state = self.state.write().expect("invariant");
            *state.log_weights.entry(key.clone()).or_insert(0.0) += self.eta * accuracy;
            *state.update_counts.entry(key.clone()).or_insert(0) += 1;
            for (dim, acc) in dim_updates {
                let k = format!("{}:{}", key, dim);
                *state.dim_log_weights.entry(k.clone()).or_insert(0.0) += self.eta * acc;
                *state.dim_update_counts.entry(k).or_insert(0) += 1;
            }
        }
        // Renormalizar CADA mapa por su propio máximo del dominio UNA vez
        // por record (no por miembro — el softmax es invariante a shifts
        // constantes, renormalizar por miembro era O(members×keys) al
        // pedo). Restar el máximo de log_weights a dim_log_weights
        // rompería la escala (las dims acumulan menos updates que el prior).
        {
            let mut state = self.state.write().expect("invariant");
            let prefix = format!("{:?}:", record.domain);
            renormalize_domain(&mut state.log_weights, &prefix);
            renormalize_domain(&mut state.dim_log_weights, &prefix);
        }

        // Residuos por miembro votante (todas las dims que votó y para
        // las que el record tiene actual).
        for m in &record.ensemble_members {
            for (dim, predicted) in m.voted_predictions() {
                if let Some(actual) = record.outcome_actual(dim) {
                    // voted_predictions ya aplicó la regla de voto —
                    // positive_only=false para todas (extras pueden ser <=0).
                    self.push_residual(
                        record.domain,
                        &m.method_id,
                        dim,
                        predicted,
                        actual,
                        false,
                    );
                }
            }
        }

        if persist {
            self.persist();
        }
    }

    /// Agrega un residuo |predicho − real|. `positive_only` aplica la
    /// convención legacy del triple (predicted > 0 = votó); las dims
    /// extra pasan `false` porque la presencia en `outcomes` ya es el
    /// voto (el valor puede ser <=0 o negativo).
    fn push_residual(
        &self,
        domain: DomainType,
        method: &str,
        dim: &str,
        predicted: f64,
        actual: f64,
        positive_only: bool,
    ) {
        if (positive_only && predicted <= 0.0)
            || !predicted.is_finite()
            || !actual.is_finite()
        {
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
    /// (triple pred>0 + extras por presencia). Sin votos → 0.0.
    /// Se usa como prior de dominio; el aprendizaje fino es por dim en
    /// `dim_log_weights`.
    fn member_accuracy(&self, m: &EnsembleMember, r: &PredictionExecutionRecord) -> f64 {
        let mut accs: Vec<f64> = Vec::new();
        for (dim, p) in m.voted_predictions() {
            let Some(a) = r.outcome_actual(dim) else {
                continue;
            };
            if !a.is_finite() {
                continue;
            }
            accs.push(dim_accuracy(p, a, is_core_dim(dim)));
        }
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

    /// Pesos softmax resueltos para (dominio, dim): prefiere
    /// `dim_log_weights`, cae a `log_weights` de dominio para métodos sin
    /// historial en la dim (mismo transfer-prior que `normalized_weights`,
    /// pero sin la restricción por members — incluye todo método con
    /// historial en el dominio). Devuelve {method: peso}.
    pub fn dim_weights(&self, domain: DomainType, dim: &str) -> HashMap<String, f64> {
        let state = self.state.read().expect("invariant");
        let prefix = format!("{:?}:", domain);
        // Base: log-weights de dominio (prior).
        let mut resolved: HashMap<String, f64> = HashMap::new();
        for (k, v) in state
            .log_weights
            .iter()
            .filter(|(k, _)| k.starts_with(&prefix))
        {
            resolved.insert(k[prefix.len()..].to_string(), *v);
        }
        // Override por dim donde hay historial específico.
        for (k, v) in state
            .dim_log_weights
            .iter()
            .filter(|(k, _)| k.starts_with(&prefix))
        {
            if let Some((method, d)) = k[prefix.len()..].rsplit_once(':') {
                if d == dim {
                    resolved.insert(method.to_string(), *v);
                }
            }
        }
        if resolved.is_empty() {
            return HashMap::new();
        }
        let max_log = resolved.values().copied().fold(f64::NEG_INFINITY, f64::max);
        let mut out = HashMap::new();
        let mut sum = 0.0;
        for (m, lw) in &resolved {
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

    /// {"Domain": {"dim": {"method": peso}}} para todas las dims con
    /// historial propio (dim_log_weights). Lo consume el CombinationSearcher
    /// como baseline `current_hedge` PER-DIM — comparar un subset contra
    /// los pesos productivos de SU dimensión, no del promedio del dominio.
    /// La resolución es la misma que `dim_weights`/`normalized_weights`:
    /// dim-specific > prior de dominio > (softmax sobre lo resuelto).
    /// Keys de dominio = `{:?}` de DomainType (sin ':' — el parseo por
    /// primer ':' es seguro; la dim es el ÚLTIMO segmento).
    pub fn all_domain_dim_weights(
        &self,
    ) -> HashMap<String, HashMap<String, HashMap<String, f64>>> {
        let state = self.state.read().expect("invariant");
        // domain → method → logw (prior)
        let mut domain_priors: HashMap<String, HashMap<String, f64>> = HashMap::new();
        for (k, v) in &state.log_weights {
            if let Some((domain, method)) = k.split_once(':') {
                domain_priors
                    .entry(domain.to_string())
                    .or_default()
                    .insert(method.to_string(), *v);
            }
        }
        // (domain, dim) → method → logw (específico)
        let mut dim_entries: HashMap<(String, String), HashMap<String, f64>> = HashMap::new();
        for (k, v) in &state.dim_log_weights {
            if let Some((domain, rest)) = k.split_once(':') {
                if let Some((method, dim)) = rest.rsplit_once(':') {
                    dim_entries
                        .entry((domain.to_string(), dim.to_string()))
                        .or_default()
                        .insert(method.to_string(), *v);
                }
            }
        }
        let mut out: HashMap<String, HashMap<String, HashMap<String, f64>>> = HashMap::new();
        for ((domain, dim), dim_map) in dim_entries {
            // Resolved = prior de dominio sobreescrito por lo específico.
            let mut resolved = domain_priors.get(&domain).cloned().unwrap_or_default();
            for (m, lw) in dim_map {
                resolved.insert(m, lw);
            }
            if resolved.is_empty() {
                continue;
            }
            let max_log = resolved.values().copied().fold(f64::NEG_INFINITY, f64::max);
            let mut sum = 0.0;
            let mut weights = HashMap::new();
            for (m, lw) in &resolved {
                let w = (lw - max_log).exp();
                weights.insert(m.clone(), w);
                sum += w;
            }
            if sum > f64::EPSILON {
                for v in weights.values_mut() {
                    *v /= sum;
                }
            }
            out.entry(domain).or_default().insert(dim, weights);
        }
        out
    }

    // ------------------------------------------------------------------
    // DIVERGENCIA (misma semántica que EnsembleValidator)
    // ------------------------------------------------------------------

    fn is_contradictory(&self, members: &[EnsembleMember]) -> bool {
        // Universo de dims votadas por algún miembro.
        let mut dim_set: BTreeSet<&str> = BTreeSet::new();
        for m in members {
            for (dim, _) in m.voted_predictions() {
                dim_set.insert(dim);
            }
        }
        dim_set.iter().copied().any(|dim| {
            // Solo miembros que votaron en esta dimensión.
            let values: Vec<f64> = members
                .iter()
                .filter_map(|m| m.prediction_for(dim))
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

/// Accuracy de UNA dimensión: 1 - |predicho − real| / |predicho|,
/// clampeada a [0,1]. Core dims (impact/cost/time_hours): denominador =
/// predicted (convención legacy pred>0). Extras: denominador =
/// |predicted| (admite negativos); pred≈0 puntúa 1.0 solo si actual=0.
fn dim_accuracy(predicted: f64, actual: f64, core: bool) -> f64 {
    let denom = if core { predicted } else { predicted.abs() };
    if denom <= f64::EPSILON {
        if actual == 0.0 {
            1.0
        } else {
            0.0
        }
    } else {
        (1.0 - (predicted - actual).abs() / denom).clamp(0.0, 1.0)
    }
}

/// Normaliza pesos explícitos de un StrategyOverride a suma 1.
/// Devuelve None si el mapa está vacío o la suma es ~0 (el caller cae
/// a Hedge en ese caso).
fn normalize_explicit_weights(weights: &HashMap<String, f64>) -> Option<HashMap<String, f64>> {
    let sum: f64 = weights.values().sum();
    if sum <= f64::EPSILON {
        return None;
    }
    Some(
        weights
            .iter()
            .map(|(k, v)| (k.clone(), v / sum))
            .collect(),
    )
}

/// Resta el máximo log-weight del prefijo de dominio a todas las claves
/// que matchean — mantiene los exponentes acotados sin cambiar los pesos
/// relativos (softmax es invariante a shifts constantes).
fn renormalize_domain(map: &mut HashMap<String, f64>, prefix: &str) {
    let max_log = map
        .iter()
        .filter(|(k, _)| k.starts_with(prefix))
        .map(|(_, v)| *v)
        .fold(f64::NEG_INFINITY, f64::max);
    if max_log.is_finite() {
        for (k, v) in map.iter_mut() {
            if k.starts_with(prefix) {
                *v -= max_log;
            }
        }
    }
}

/// Extrae las predicciones de dims extra válidas de un miembro como mapa
/// para `FusedPrediction.outcomes` (excluye el triple canónico).
fn extra_outcomes_map(m: &EnsembleMember) -> BTreeMap<String, f64> {
    m.outcomes
        .iter()
        .filter(|(k, _)| is_valid_extra_dim(k))
        .map(|(k, v)| (k.clone(), *v))
        .collect()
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
            outcomes: BTreeMap::new(),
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
            outcomes: BTreeMap::new(),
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
        assert!((out.weights_used["impact"]["a"] - 0.5).abs() < 1e-9);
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
        std::fs::create_dir_all(&dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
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
            outcomes: BTreeMap::new(),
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

    // ── Outcomes multi-dimensión ──────────────────────────────────────

    fn member_with_outcomes(
        method: &str,
        impact: f64,
        cost: f64,
        time: f64,
        conf: f64,
        extras: &[(&str, f64)],
    ) -> EnsembleMember {
        let mut m = member(method, impact, cost, time, conf);
        m.outcomes = extras
            .iter()
            .map(|(k, v)| (k.to_string(), *v))
            .collect();
        m
    }

    #[test]
    fn fuse_merges_extra_dims() {
        let f = EnsembleForecaster::new();
        let members = vec![
            member_with_outcomes("a", 0.5, 10.0, 5.0, 0.9, &[("lcoe_usd_mwh", 40.0)]),
            member_with_outcomes("b", 0.7, 12.0, 6.0, 0.8, &[("lcoe_usd_mwh", 60.0)]),
        ];
        let out = f.fuse(Some(DomainType::EnergySystems), &members).unwrap();
        assert!(
            (out.outcomes["lcoe_usd_mwh"] - 50.0).abs() < 1e-9,
            "lcoe fusionado = media 50: {:?}",
            out.outcomes
        );
        // Triple intacto.
        assert!((out.predicted_impact - 0.6).abs() < 1e-9);
    }

    #[test]
    fn member_with_only_extra_dims_votes_them() {
        // Miembro parcial: no vota triple (todo 0) pero sí una dim extra.
        let f = EnsembleForecaster::new();
        let members = vec![
            member("full", 0.5, 10.0, 5.0, 0.9),
            member_with_outcomes("energy", 0.0, 0.0, 0.0, 0.7, &[("capacity_factor", 0.31)]),
        ];
        let out = f.fuse(Some(DomainType::EnergySystems), &members).unwrap();
        assert_eq!(out.outcomes.get("capacity_factor"), Some(&0.31));
        // El miembro "energy" no diluye el triple (no votó esas dims).
        assert!((out.predicted_impact - 0.5).abs() < 1e-9);
    }

    #[test]
    fn extra_dim_residuals_feed_intervals_and_drift() {
        let f = EnsembleForecaster::new();
        for i in 0..25 {
            let mut record = record_predicted(
                DomainType::EnergySystems,
                0.5,
                10.0,
                5.0,
                0.5,
                10.0,
                5.0,
            );
            // error constante en lcoe: pred 50, actual 55 → |err|=5
            record.set_outcome("lcoe_usd_mwh", 50.0, 55.0);
            let _ = i;
            f.update_from_record(&record);
        }
        // ≥2 miembros → fused path → calibration_for(domain, "ensemble"),
        // que es donde quedaron los residuos record-level.
        let members = vec![
            member_with_outcomes("a", 0.5, 10.0, 5.0, 0.9, &[("lcoe_usd_mwh", 50.0)]),
            member_with_outcomes("b", 0.6, 11.0, 5.5, 0.8, &[("lcoe_usd_mwh", 52.0)]),
        ];
        let out = f
            .fuse(Some(DomainType::EnergySystems), &members)
            .unwrap();
        let iv = out.intervals.expect("debería haber intervalos");
        let lcoe = iv.extra.get("lcoe_usd_mwh").expect("intervalo lcoe");
        assert!((lcoe.p50 - 5.0).abs() < 1e-6, "p50={}", lcoe.p50);
    }

    #[test]
    fn hedge_update_uses_extra_dim_accuracy() {
        let f = EnsembleForecaster::new();
        for _ in 0..30 {
            let mut good = member("good", 0.0, 0.0, 0.0, 0.9);
            good.outcomes.insert("lcoe_usd_mwh".to_string(), 50.0);
            let mut bad = member("bad", 0.0, 0.0, 0.0, 0.3);
            bad.outcomes.insert("lcoe_usd_mwh".to_string(), 500.0);
            let mut record = record_predicted(
                DomainType::EnergySystems,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0,
            );
            record.ensemble_members = vec![good, bad];
            record.set_outcome("lcoe_usd_mwh", 50.0, 50.0);
            f.update_from_record(&record);
        }
        // Pesos por (dominio, método) — no por dim: "good" debe dominar.
        let weights = f.domain_weights(DomainType::EnergySystems);
        assert!(
            weights["good"] > weights["bad"],
            "good debería ganar por accuracy en lcoe: {:?}",
            weights
        );
    }

    // ── Pesos y overrides por dimensión ───────────────────────────────

    /// "a" es perfecta en el triple pero pésima en lcoe; "b" es mediocre
    /// en el triple pero perfecta en lcoe. Tras aprender, los pesos por
    /// dim deben divergir: impact → a, lcoe → b.
    #[test]
    fn dim_weights_diverge_between_dimensions() {
        let f = EnsembleForecaster::new();
        for _ in 0..30 {
            let members = vec![
                member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
                member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
            ];
            let mut record = record_with_members(
                DomainType::Technology,
                0.8,
                100.0,
                5.0,
                members,
            );
            record.set_outcome("lcoe_usd_mwh", 50.0, 50.0);
            f.update_from_record(&record);
        }
        let members = vec![
            member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
            member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        let w_impact_a = out.weights_used["impact"]["a"];
        let w_impact_b = out.weights_used["impact"]["b"];
        let w_lcoe_a = out.weights_used["lcoe_usd_mwh"]["a"];
        let w_lcoe_b = out.weights_used["lcoe_usd_mwh"]["b"];
        assert!(
            w_impact_a > w_impact_b,
            "en impact 'a' debe dominar: a={w_impact_a} b={w_impact_b}"
        );
        assert!(
            w_lcoe_b > w_lcoe_a,
            "en lcoe 'b' debe dominar: a={w_lcoe_a} b={w_lcoe_b}"
        );
        // La fusión misma refleja la divergencia: impact≈0.8 (gana a),
        // lcoe≈50 (gana b).
        assert!(
            (out.predicted_impact - 0.8).abs() < 0.15,
            "impact={}",
            out.predicted_impact
        );
        let lcoe = out.outcomes.get("lcoe_usd_mwh").copied().unwrap_or(0.0);
        assert!(
            (lcoe - 50.0).abs() < 15.0,
            "lcoe={lcoe} debería acercarse al voto de 'b'"
        );
    }

    /// Un override de estrategia per-dim filtra/pesa SOLO su dim — las
    /// demás dims del dominio siguen con el ensemble completo.
    #[test]
    fn dim_strategy_override_only_affects_its_dim() {
        let f = EnsembleForecaster::new();
        f.set_strategy_override_dim(
            "Technology",
            "lcoe_usd_mwh",
            vec!["b".to_string()],
            HashMap::new(),
        );
        let members = vec![
            member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
            member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        // lcoe: solo vota "b" → 50.0 exacto.
        assert_eq!(out.outcomes.get("lcoe_usd_mwh"), Some(&50.0));
        // impact: ambos votan (sin override) → media 0.5.
        assert!(
            (out.predicted_impact - 0.5).abs() < 1e-9,
            "impact no debe ser filtrado por el override de lcoe: {}",
            out.predicted_impact
        );
    }

    /// El override de DOMINIO (legacy) sigue aplicando a todas las dims.
    #[test]
    fn domain_override_still_filters_all_dims() {
        let f = EnsembleForecaster::new();
        f.set_strategy_override(
            "Technology",
            vec!["a".to_string()],
            HashMap::new(),
        );
        let members = vec![
            member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
            member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
        ];
        let out = f.fuse(Some(DomainType::Technology), &members).unwrap();
        assert_eq!(out.predicted_impact, 0.8);
        assert_eq!(out.outcomes.get("lcoe_usd_mwh"), Some(&500.0));
        assert_eq!(out.member_count, 1);
    }

    /// Los dim_log_weights persisten igual que los de dominio.
    #[test]
    fn dim_weights_persist_across_instances() {
        let dir = std::env::temp_dir().join(format!("byebut_ef_dim_{}", std::process::id()));
        std::fs::create_dir_all(&dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let path = dir.join("weights.json");
        let _ = std::fs::remove_file(&path);
        {
            let f = EnsembleForecaster::with_store(path.clone());
            for _ in 0..20 {
                let members = vec![
                    member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
                    member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
                ];
                let mut record = record_with_members(
                    DomainType::Technology,
                    0.8,
                    100.0,
                    5.0,
                    members,
                );
                record.set_outcome("lcoe_usd_mwh", 50.0, 50.0);
                f.update_from_record(&record);
            }
        }
        let f2 = EnsembleForecaster::with_store(path.clone());
        let members = vec![
            member_with_outcomes("a", 0.8, 100.0, 5.0, 0.9, &[("lcoe_usd_mwh", 500.0)]),
            member_with_outcomes("b", 0.2, 300.0, 20.0, 0.3, &[("lcoe_usd_mwh", 50.0)]),
        ];
        let out = f2.fuse(Some(DomainType::Technology), &members).unwrap();
        assert!(
            out.weights_used["lcoe_usd_mwh"]["b"] > out.weights_used["lcoe_usd_mwh"]["a"],
            "dim weights debieron persistir: {:?}",
            out.weights_used
        );
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }
}
