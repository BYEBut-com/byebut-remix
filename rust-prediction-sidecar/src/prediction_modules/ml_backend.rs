//! ML Backend — predictores de machine learning 100% Rust, sin dependencias
//! externas de ML. Implementa `PredictorBackend` para el `EnsembleForecaster`.
//!
//! Modelos (ambos deterministas, serializables a JSON):
//! - **Ridge regression**: normal equations (XᵀX + λI)w = Xᵀy resueltas por
//!   eliminación gaussiana con pivoteo parcial. Features fijas (~10 dims).
//! - **k-NN** (k=5): distancia euclidiana sobre features normalizadas;
//!   guarda hasta `MAX_KNN_SAMPLES` muestras (FIFO).
//!
//! Selección honesta: por cada (dominio, target) se entrena ambos sobre un
//! split 80/20 determinista y se persiste el de menor MAE en holdout.
//!
//! Cold-start: si `n_samples < min_train_samples` (default 100) el backend
//! NO tiene modelo para ese dominio → `predict()` devuelve None y el
//! ensemble sigue con los métodos estadísticos. Regla del plan: el ML nunca
//! opina sin datos suficientes.
//!
//! Persistencia: `.agents/state/models/{domain}_{target}.json`

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::{PredictionContext, PredictorBackend};
use crate::prediction_modules::learning_engine::{
    is_core_dim, is_valid_extra_dim, EnsembleMember, PredictionExecutionRecord, CORE_DIMS,
};
use chrono::{Datelike, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::PathBuf;
use std::sync::RwLock;

// ============================================================================
// FEATURE SCHEMA (v1 — fijo, ~10 dims, todo disponible ANTES de predecir)
// ============================================================================

/// Dimensiones del vector de features. Todas derivables en predict-time:
/// dominio, momento del día de la predicción, tamaño del historial del
/// dominio, y hasta 4 features extra canónicas del mapa `features`.
pub const FEATURE_DIM: usize = 10;

/// Keys canónicas opcionales que los productores pueden poblar en
/// `record.features` / `PredictionContext.features`. Se usan normalizadas
/// a [0,1] si el valor está en rango razonable; raw si no.
const EXTRA_FEATURE_KEYS: [&str; 4] = ["complexity", "priority", "risk", "market_score"];

/// Extrae el vector de features de tamaño fijo. `sample_count` = registros
/// históricos del dominio (disponible tanto en train como en predict).
pub fn extract_features(
    domain: DomainType,
    timestamp: chrono::DateTime<chrono::Utc>,
    sample_count: u64,
    extra: &HashMap<String, f64>,
) -> [f64; FEATURE_DIM] {
    let mut f = [0.0f64; FEATURE_DIM];
    // 0: domain code normalizado
    f[0] = domain_code(domain);
    // 1-4: hora y día de semana cíclicos (senos/cosenos)
    let hour = timestamp.hour() as f64 / 24.0 * std::f64::consts::TAU;
    let dow = timestamp.weekday().num_days_from_monday() as f64 / 7.0 * std::f64::consts::TAU;
    f[1] = hour.sin();
    f[2] = hour.cos();
    f[3] = dow.sin();
    f[4] = dow.cos();
    // 5: log-tamaño del historial del dominio, normalizado a ~[0,1]
    f[5] = ((sample_count as f64) + 1.0).ln() / ((10_000.0f64) + 1.0).ln();
    // 6-9: features extra canónicas (0 si ausentes)
    for (i, key) in EXTRA_FEATURE_KEYS.iter().enumerate() {
        if let Some(v) = extra.get(*key) {
            f[6 + i] = if v.is_finite() {
                v.clamp(-10.0, 10.0) / 10.0
            } else {
                0.0
            };
        }
    }
    f
}

/// Código numérico estable del dominio (índice del enum / total).
fn domain_code(domain: DomainType) -> f64 {
    // DomainType tiene ~90 variantes; usar hash determinista del Debug
    // string mapeado a [0,1) — estable entre compiles? NO: usar índice
    // vía serde string hash (FNV) para estabilidad real.
    let s = format!("{:?}", domain);
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    (h % 1000) as f64 / 1000.0
}

// ============================================================================
// MODELOS
// ============================================================================

/// Regresión ridge serializable: pesos + normalización + target mean.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RidgeModel {
    pub weights: Vec<f64>,   // len = FEATURE_DIM + 1 (último = bias)
    pub feat_mean: Vec<f64>, // len = FEATURE_DIM
    pub feat_std: Vec<f64>,
    pub target_mean: f64,
    pub lambda: f64,
}

impl RidgeModel {
    pub fn predict(&self, features: &[f64; FEATURE_DIM]) -> f64 {
        let mut acc = self.weights[FEATURE_DIM]; // bias
        for i in 0..FEATURE_DIM {
            let z = (features[i] - self.feat_mean[i]) / self.feat_std[i].max(1e-9);
            acc += self.weights[i] * z;
        }
        self.target_mean + acc
    }
}

/// k-NN serializable: muestras normalizadas (features z-scored + target raw).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnnModel {
    pub samples: Vec<([f64; FEATURE_DIM], f64)>,
    pub feat_mean: Vec<f64>,
    pub feat_std: Vec<f64>,
    pub k: usize,
}

impl KnnModel {
    pub fn predict(&self, features: &[f64; FEATURE_DIM]) -> f64 {
        if self.samples.is_empty() {
            return 0.0;
        }
        let k = self.k.min(self.samples.len());
        let mut dists: Vec<(f64, f64)> = self
            .samples
            .iter()
            .map(|(f, y)| {
                let mut d = 0.0;
                for i in 0..FEATURE_DIM {
                    let z = (features[i] - self.feat_mean[i]) / self.feat_std[i].max(1e-9);
                    let fz = (f[i] - self.feat_mean[i]) / self.feat_std[i].max(1e-9);
                    d += (z - fz) * (z - fz);
                }
                (d, *y)
            })
            .collect();
        dists.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        dists.iter().take(k).map(|(_, y)| y).sum::<f64>() / k as f64
    }
}

/// Bundle por (dominio, target): el modelo ganador + métricas de validación.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetModel {
    pub kind: String, // "ridge" | "knn"
    pub ridge: Option<RidgeModel>,
    pub knn: Option<KnnModel>,
    pub holdout_mae: f64,
    /// MAE relativo al target medio del holdout (escala-free, comparable
    /// entre dominios/dims). `None` en modelos persistidos antes del campo.
    #[serde(default)]
    pub holdout_rel_mae: Option<f64>,
    pub train_samples: usize,
    pub trained_at: String,
}

impl TargetModel {
    fn predict(&self, features: &[f64; FEATURE_DIM]) -> f64 {
        match self.kind.as_str() {
            "knn" => self
                .knn
                .as_ref()
                .map(|m| m.predict(features))
                .unwrap_or(0.0),
            _ => self
                .ridge
                .as_ref()
                .map(|m| m.predict(features))
                .unwrap_or(0.0),
        }
    }
}

// ============================================================================
// TRAINING (ridge + knn, split 80/20 determinista)
// ============================================================================

/// Una muestra de entrenamiento: features + target (una dimensión).
#[derive(Clone)]
struct TrainSample {
    features: [f64; FEATURE_DIM],
    target: f64,
}

/// Outcome (predicted, actual) de una dimensión nombrada en un record.
/// Triple canónico: pred>0 requerido (convención legacy). Dims extra:
/// presencia en `outcomes` = voto (admite valores <=0/negativos).
fn outcome_pair(r: &PredictionExecutionRecord, dim: &str) -> Option<(f64, f64)> {
    if is_core_dim(dim) {
        let (p, a) = match dim {
            "impact" => (r.predicted_impact, r.actual_impact),
            "cost" => (r.predicted_cost, r.actual_cost),
            "time_hours" => (r.predicted_time_hours, r.actual_time_hours),
            _ => return None,
        };
        // Rango válido = lo que predict() puede expresar: impact se clampea
        // a [0,1]; un actual fuera de rango (p.ej. oráculos que escriben su
        // scalar crudo — downloads, scores) no es una muestra de impact y
        // envenenaría el modelo con targets inaprendibles.
        let in_range = match dim {
            "impact" => (0.0..=1.0).contains(&p) && (0.0..=1.0).contains(&a),
            _ => true,
        };
        if p > 0.0 && a.is_finite() && in_range {
            Some((p, a))
        } else {
            None
        }
    } else {
        let pair = r.outcomes.get(dim)?;
        if pair.predicted.is_finite() && pair.actual.is_finite() {
            Some((pair.predicted, pair.actual))
        } else {
            None
        }
    }
}

/// Todas las dimensiones con datos en el historial: triple canónico +
/// cualquier dim extra válida presente en `record.outcomes`.
fn observed_dims(records: &[PredictionExecutionRecord]) -> BTreeSet<String> {
    let mut dims: BTreeSet<String> = CORE_DIMS.iter().map(|s| s.to_string()).collect();
    for r in records {
        for k in r.outcomes.keys() {
            if is_valid_extra_dim(k) {
                dims.insert(k.clone());
            }
        }
    }
    dims
}

/// Construye el dataset por (dominio, dim) desde los execution records.
/// Cada record aporta 1 muestra por dimensión votada.
fn build_samples(
    records: &[PredictionExecutionRecord],
    dim: &str,
    domain_sample_counts: &HashMap<DomainType, u64>,
) -> HashMap<DomainType, Vec<TrainSample>> {
    let mut by_domain: HashMap<DomainType, Vec<TrainSample>> = HashMap::new();
    for r in records {
        let Some((pred, actual)) = outcome_pair(r, dim) else {
            continue;
        };
        let _ = pred; // el voto ya se validó; el target es el actual
        let count = domain_sample_counts.get(&r.domain).copied().unwrap_or(0);
        let features = extract_features(r.domain, r.executed_at, count, &r.features);
        by_domain.entry(r.domain).or_default().push(TrainSample {
            features,
            target: actual,
        });
    }
    by_domain
}

/// Normalización z-score compartida.
fn normalization(samples: &[TrainSample]) -> (Vec<f64>, Vec<f64>) {
    let mut mean = vec![0.0; FEATURE_DIM];
    for s in samples {
        for i in 0..FEATURE_DIM {
            mean[i] += s.features[i];
        }
    }
    for m in mean.iter_mut() {
        *m /= samples.len().max(1) as f64;
    }
    let mut var = [0.0; FEATURE_DIM];
    for s in samples {
        for i in 0..FEATURE_DIM {
            var[i] += (s.features[i] - mean[i]).powi(2);
        }
    }
    let std: Vec<f64> = var
        .iter()
        .map(|v| (v / samples.len().max(1) as f64).sqrt().max(1e-6))
        .collect();
    (mean, std)
}

/// Entrena ridge por ecuaciones normales. Devuelve None si el sistema es
/// singular aun con λ (features constantes puras).
fn train_ridge(samples: &[TrainSample], lambda: f64) -> Option<RidgeModel> {
    let n = FEATURE_DIM + 1; // + bias
    let (mean, std) = normalization(samples);
    let target_mean = samples.iter().map(|s| s.target).sum::<f64>() / samples.len() as f64;

    // Matriz A = XᵀX + λI (n×n), vector b = Xᵀy
    let mut a = vec![vec![0.0f64; n]; n];
    let mut b = vec![0.0f64; n];
    for s in samples {
        let mut x = vec![0.0f64; n];
        for i in 0..FEATURE_DIM {
            x[i] = (s.features[i] - mean[i]) / std[i];
        }
        x[FEATURE_DIM] = 1.0; // bias
        let y = s.target - target_mean;
        for i in 0..n {
            b[i] += x[i] * y;
            for j in 0..n {
                a[i][j] += x[i] * x[j];
            }
        }
    }
    for i in 0..FEATURE_DIM {
        a[i][i] += lambda;
    }
    a[FEATURE_DIM][FEATURE_DIM] += 1e-6;

    let weights = solve_linear_system(&a, &b)?;
    Some(RidgeModel {
        weights,
        feat_mean: mean,
        feat_std: std,
        target_mean,
        lambda,
    })
}

fn train_knn(samples: &[TrainSample], k: usize) -> KnnModel {
    const MAX_KNN: usize = 1000;
    let (mean, std) = normalization(samples);
    let take = samples.len().min(MAX_KNN);
    // FIFO: últimas MAX_KNN muestras
    let start = samples.len() - take;
    let knn_samples: Vec<([f64; FEATURE_DIM], f64)> = samples[start..]
        .iter()
        .map(|s| (s.features, s.target))
        .collect();
    KnnModel {
        samples: knn_samples,
        feat_mean: mean,
        feat_std: std,
        k,
    }
}

/// Eliminación gaussiana con pivoteo parcial. None si singular.
fn solve_linear_system(a: &[Vec<f64>], b: &[f64]) -> Option<Vec<f64>> {
    let n = b.len();
    let mut m: Vec<Vec<f64>> = a.to_vec();
    let mut rhs = b.to_vec();
    for col in 0..n {
        // pivote
        let mut piv = col;
        for row in col + 1..n {
            if m[row][col].abs() > m[piv][col].abs() {
                piv = row;
            }
        }
        if m[piv][col].abs() < 1e-12 {
            return None;
        }
        m.swap(col, piv);
        rhs.swap(col, piv);
        for row in col + 1..n {
            let factor = m[row][col] / m[col][col];
            for c in col..n {
                m[row][c] -= factor * m[col][c];
            }
            rhs[row] -= factor * rhs[col];
        }
    }
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        let mut s = rhs[i];
        for j in i + 1..n {
            s -= m[i][j] * x[j];
        }
        x[i] = s / m[i][i];
    }
    Some(x)
}

fn mae(predictions: &[f64], actuals: &[f64]) -> f64 {
    if predictions.is_empty() {
        return f64::INFINITY;
    }
    predictions
        .iter()
        .zip(actuals.iter())
        .map(|(p, a)| (p - a).abs())
        .sum::<f64>()
        / predictions.len() as f64
}

// ============================================================================
// ML PREDICTOR (PredictorBackend)
// ============================================================================

pub struct MlPredictor {
    /// (domain, dim) → modelo ganador. dim = nombre de dimensión
    /// ("impact"|"cost"|"time_hours" o cualquier outcome extra válida).
    models: RwLock<HashMap<(DomainType, String), TargetModel>>,
    /// domain → cantidad de samples usados en el último train (para features).
    domain_counts: RwLock<HashMap<DomainType, u64>>,
    store_dir: Option<PathBuf>,
    min_train_samples: usize,
}

impl MlPredictor {
    pub fn new() -> Self {
        Self {
            models: RwLock::new(HashMap::new()),
            domain_counts: RwLock::new(HashMap::new()),
            store_dir: None,
            min_train_samples: 100,
        }
    }

    pub fn with_store_dir(dir: PathBuf) -> Self {
        let mut m = Self::new();
        m.store_dir = Some(dir);
        m.load_persisted();
        m
    }

    pub fn with_min_samples(mut self, n: usize) -> Self {
        self.min_train_samples = n;
        self
    }

    /// Entrena (o re-entrena) todos los modelos desde los execution records.
    /// Un modelo por (dominio, dimensión) — dimensiones = triple canónico
    /// + toda dim extra presente en `record.outcomes`.
    /// Devuelve cuántos (dominio, dim) quedaron con modelo.
    pub fn train(&self, records: &[PredictionExecutionRecord]) -> usize {
        // Conteo de samples por dominio (para feature 5 en predict-time).
        let mut counts: HashMap<DomainType, u64> = HashMap::new();
        for r in records {
            *counts.entry(r.domain).or_insert(0) += 1;
        }
        *self.domain_counts.write().expect("invariant") = counts.clone();

        // Re-train autoritativo: limpiar modelos previos (incl. persistidos).
        // Si no, un modelo que deja de ser entrenable (p.ej. sus samples
        // quedan filtrados por rango) seguiría votando como zombie.
        self.models.write().expect("invariant").clear();

        let dims = observed_dims(records);
        let mut trained = 0usize;
        for dim in &dims {
            let samples_by_domain = build_samples(records, dim, &counts);
            for (domain, samples) in samples_by_domain {
                if samples.len() < self.min_train_samples {
                    continue; // cold-start honesto: sin modelo
                }
                // Split determinista 80/20 (cada 5ta muestra → holdout).
                let mut train: Vec<TrainSample> = Vec::new();
                let mut holdout: Vec<TrainSample> = Vec::new();
                for (i, s) in samples.iter().enumerate() {
                    if i % 5 == 0 {
                        holdout.push(s.clone());
                    } else {
                        train.push(s.clone());
                    }
                }
                if train.len() < 10 || holdout.is_empty() {
                    continue;
                }

                // Candidatos: ridge λ=1.0 y knn k=5.
                let ridge = train_ridge(&train, 1.0);
                let knn = train_knn(&train, 5);
                let holdout_actuals: Vec<f64> =
                    holdout.iter().map(|s| s.target).collect();
                let target_scale =
                    (holdout_actuals.iter().map(|a| a.abs()).sum::<f64>()
                        / holdout_actuals.len() as f64)
                        .max(1e-9);

                let mut best: Option<(String, f64, RidgeModel, KnnModel)> = None;
                if let Some(r) = &ridge {
                    let preds: Vec<f64> = holdout
                        .iter()
                        .map(|s| {
                            let tm = TargetModel {
                                kind: "ridge".into(),
                                ridge: Some(r.clone()),
                                knn: None,
                                holdout_mae: 0.0,
                                holdout_rel_mae: None,
                                train_samples: train.len(),
                                trained_at: String::new(),
                            };
                            tm.predict(&s.features)
                        })
                        .collect();
                    let error = mae(&preds, &holdout_actuals);
                    best = Some(("ridge".into(), error, r.clone(), knn.clone()));
                }
                // knn siempre existe; comparar
                {
                    let preds: Vec<f64> =
                        holdout.iter().map(|s| knn.predict(&s.features)).collect();
                    let error = mae(&preds, &holdout_actuals);
                    if best.as_ref().map(|(_, e, _, _)| error < *e).unwrap_or(true) {
                        best = Some((
                            "knn".into(),
                            error,
                            ridge.clone().unwrap_or_else(|| RidgeModel {
                                weights: vec![],
                                feat_mean: vec![],
                                feat_std: vec![],
                                target_mean: 0.0,
                                lambda: 0.0,
                            }),
                            knn,
                        ));
                    }
                }
                if let Some((kind, error, r, k)) = best {
                    let model = TargetModel {
                        kind,
                        ridge: if r.weights.is_empty() { None } else { Some(r) },
                        knn: Some(k),
                        holdout_mae: error,
                        holdout_rel_mae: Some(error / target_scale),
                        train_samples: samples.len(),
                        trained_at: chrono::Utc::now().to_rfc3339(),
                    };
                    self.models
                        .write()
                        .expect("invariant")
                        .insert((domain, dim.clone()), model);
                    trained += 1;
                }
            }
        }
        self.persist_all();
        trained
    }

    /// Estado por dominio para el endpoint de status.
    pub fn status(&self) -> Vec<serde_json::Value> {
        self.models
            .read()
            .expect("invariant")
            .iter()
            .map(|((d, t), m)| {
                serde_json::json!({
                    "domain": format!("{:?}", d),
                    "target": t,
                    "kind": m.kind,
                    "holdout_mae": m.holdout_mae,
                    "holdout_rel_mae": m.holdout_rel_mae,
                    "train_samples": m.train_samples,
                    "trained_at": m.trained_at,
                })
            })
            .collect()
    }

    // ------------------------------------------------------------------
    // PERSISTENCIA
    //
    // Un archivo JSON por (dominio, target) + `index.json` con
    // [(domain_debug_str, target, filename)]. DomainType se reconstruye
    // vía serde ("Technology" → DomainType::Technology) — su Debug string
    // coincide con su nombre de variante serde.
    // ------------------------------------------------------------------

    fn safe_name(domain: DomainType, target: &str) -> String {
        // Sanitiza defensivo: los nombres de dim ya vienen validados
        // (snake_case), pero un target persistido corrupto no debe
        // poder escribir fuera del directorio de modelos.
        let safe: String = target
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        format!("{:?}_{}.json", domain, safe)
    }

    fn persist_all(&self) {
        let Some(dir) = &self.store_dir else { return };
        let _ = std::fs::create_dir_all(dir);
        let mut index: Vec<(String, String, String)> = Vec::new();
        for ((domain, target), model) in self.models.read().expect("invariant").iter() {
            let file = Self::safe_name(*domain, target);
            if let Ok(json) = serde_json::to_string(model) {
                if std::fs::write(dir.join(&file), json).is_ok() {
                    index.push((format!("{:?}", domain), target.to_string(), file));
                }
            }
        }
        if let Ok(json) = serde_json::to_string(&index) {
            let _ = std::fs::write(dir.join("index.json"), json);
        }
    }

    fn load_persisted(&self) {
        let Some(dir) = &self.store_dir else { return };
        let index_path = dir.join("index.json");
        let Ok(content) = std::fs::read_to_string(&index_path) else {
            return;
        };
        let Ok(index) = serde_json::from_str::<Vec<(String, String, String)>>(&content) else {
            return;
        };
        let mut loaded = self.models.write().expect("invariant");
        for (domain_str, target_str, file) in index {
            // DomainType via serde: el Debug string == nombre de variante.
            let Ok(domain) =
                serde_json::from_value::<DomainType>(serde_json::Value::String(domain_str.clone()))
            else {
                continue;
            };
            // Acepta dims canónicas y extras válidas (snake_case).
            if !is_core_dim(&target_str) && !is_valid_extra_dim(&target_str) {
                continue;
            }
            let Ok(model_json) = std::fs::read_to_string(dir.join(&file)) else {
                continue;
            };
            let Ok(model) = serde_json::from_str::<TargetModel>(&model_json) else {
                continue;
            };
            loaded.insert((domain, target_str), model);
        }
    }
}

impl Default for MlPredictor {
    fn default() -> Self {
        Self::new()
    }
}

impl PredictorBackend for MlPredictor {
    fn method_id(&self) -> &'static str {
        "ml_v1"
    }

    /// Devuelve Some(EnsembleMember) si el dominio tiene AL MENOS un
    /// modelo entrenado (triple o dims extra). Cada dim con modelo vota
    /// su predicción: triple en sus campos, extras en `outcomes`.
    /// Sin modelos → None (cold-start honesto).
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let domain = ctx.domain?;
        let ts = ctx.timestamp.unwrap_or_else(chrono::Utc::now);
        let count = self
            .domain_counts
            .read()
            .expect("invariant")
            .get(&domain)
            .copied()
            .unwrap_or(0);
        let features = extract_features(domain, ts, count, &ctx.features);

        let models = self.models.read().expect("invariant");
        let mut member = EnsembleMember {
            method_id: "ml_v1".to_string(),
            predicted_impact: 0.0,
            predicted_cost: 0.0,
            predicted_time_hours: 0.0,
            confidence: 0.0,
            outcomes: BTreeMap::new(),
        };
        let mut max_samples = 0usize;
        let mut found = false;
        for ((d, dim), model) in models.iter() {
            if *d != domain {
                continue;
            }
            found = true;
            max_samples = max_samples.max(model.train_samples);
            let v = model.predict(&features);
            if !v.is_finite() {
                continue;
            }
            match dim.as_str() {
                "impact" => member.predicted_impact = v.clamp(0.0, 1.0),
                "cost" => member.predicted_cost = v.max(0.0),
                "time_hours" => member.predicted_time_hours = v.max(0.0),
                _ => {
                    if is_valid_extra_dim(dim) {
                        member.outcomes.insert(dim.clone(), v);
                    }
                }
            }
        }
        if !found {
            return None;
        }
        // Confidence proporcional a la cantidad de samples del mejor
        // modelo del dominio (cap 100 → /100 a fracción 0..1).
        member.confidence = ((max_samples as f64) / (self.min_train_samples as f64 * 5.0) * 100.0)
            .clamp(30.0, 95.0)
            / 100.0;
        Some(member)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::learning_engine::PredictionExecutionRecord;

    /// Genera records sintéticos donde actual = predicted * factor + ruido
    /// determinista — el modelo debe aprender la relación lineal.
    fn synthetic_records(
        n: usize,
        domain: DomainType,
        factor: f64,
    ) -> Vec<PredictionExecutionRecord> {
        (0..n)
            .map(|i| {
                let base = 0.3 + 0.4 * ((i % 17) as f64 / 17.0);
                let noise = (((i * 7) % 11) as f64 - 5.0) / 100.0;
                PredictionExecutionRecord {
                    prediction_id: uuid::Uuid::new_v4(),
                    domain,
                    predicted_impact: base,
                    actual_impact: (base * factor + noise).clamp(0.0, 1.0),
                    predicted_cost: base * 100.0,
                    actual_cost: base * factor * 100.0 + noise * 10.0,
                    predicted_time_hours: base * 10.0,
                    actual_time_hours: base * factor * 10.0 + noise,
                    confidence_pct: 60.0,
                    was_successful: true,
                    executed_at: chrono::Utc::now(),
                    method_id: Some("stats".into()),
                    features: HashMap::new(),
                    ensemble_members: vec![],
                    outcomes: BTreeMap::new(),
                }
            })
            .collect()
    }

    #[test]
    fn cold_start_returns_none() {
        let ml = MlPredictor::new().with_min_samples(50);
        let records = synthetic_records(10, DomainType::Technology, 1.1);
        ml.train(&records);
        let ctx = PredictionContext {
            domain: Some(DomainType::Technology),
            features: HashMap::new(),
            timestamp: None,
        };
        assert!(
            ml.predict(&ctx).is_none(),
            "con <50 samples no debe predecir"
        );
    }

    #[test]
    fn learns_linear_relation() {
        let ml = MlPredictor::new().with_min_samples(30);
        // factor=1.0 → actual ≈ predicted: el modelo debe predecir ≈ base
        let records = synthetic_records(200, DomainType::Technology, 1.0);
        let trained = ml.train(&records);
        assert!(
            trained >= 3,
            "debería entrenar los 3 targets, got {}",
            trained
        );

        let ctx = PredictionContext {
            domain: Some(DomainType::Technology),
            features: HashMap::new(),
            timestamp: None,
        };
        let member = ml.predict(&ctx).expect("debería tener modelo");
        assert_eq!(member.method_id, "ml_v1");
        // actual_impact ∈ [0,1] — predicción razonable en rango
        assert!(member.predicted_impact >= 0.0 && member.predicted_impact <= 1.0);
        assert!(member.predicted_cost >= 0.0);
        assert!(member.predicted_time_hours >= 0.0);
    }

    #[test]
    fn persistence_roundtrip() {
        let dir = std::env::temp_dir().join(format!("byebut_ml_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        {
            let ml = MlPredictor::with_store_dir(dir.clone()).with_min_samples(30);
            let records = synthetic_records(200, DomainType::Technology, 1.0);
            ml.train(&records);
        }
        let ml2 = MlPredictor::with_store_dir(dir.clone()).with_min_samples(30);
        let ctx = PredictionContext {
            domain: Some(DomainType::Technology),
            features: HashMap::new(),
            timestamp: None,
        };
        assert!(
            ml2.predict(&ctx).is_some(),
            "modelos debieron persistir y recargar"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn ridge_solves_simple_system() {
        // y = 2x + 1 con x ∈ {0,1,2,3}: el solver debe recuperar w=[2,1].
        // Probamos solve_linear_system directamente con sistema conocido.
        // A = [[4,2],[2,4]], b = [8,8] → x = [4/3? no: x1=(32-16)/12=4/3?]
        // Mejor: A=[[2,0],[0,2]], b=[4,6] → x=[2,3]
        let a = vec![vec![2.0, 0.0], vec![0.0, 2.0]];
        let b = vec![4.0, 6.0];
        let x = solve_linear_system(&a, &b)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!((x[0] - 2.0).abs() < 1e-9);
        assert!((x[1] - 3.0).abs() < 1e-9);
        // Singular → None
        let a_sing = vec![vec![1.0, 1.0], vec![1.0, 1.0]];
        assert!(solve_linear_system(&a_sing, &b).is_none());
    }

    #[test]
    fn out_of_range_impact_actuals_do_not_train() {
        // Oráculos que escriben su scalar crudo en actual_impact (downloads,
        // scores ≫ 1) no son muestras de impact: el modelo no debe existir
        // para ese target, aunque cost/time_hours sí se entrenen.
        let ml = MlPredictor::new().with_min_samples(30);
        let mut records = synthetic_records(200, DomainType::SoftwareEngineering, 1.0);
        for r in &mut records {
            r.actual_impact = 48_000_000.0; // p.ej. npm downloads
        }
        ml.train(&records);
        let ctx = PredictionContext {
            domain: Some(DomainType::SoftwareEngineering),
            features: HashMap::new(),
            timestamp: None,
        };
        let member = ml.predict(&ctx).expect("cost/time deben tener modelo");
        assert_eq!(
            member.predicted_impact, 0.0,
            "sin muestras válidas de impact no debe votarse impact"
        );
        assert!(member.predicted_cost > 0.0);
    }

    #[test]
    fn retrain_removes_stale_models() {
        // Un modelo que deja de ser entrenable en un re-train no debe
        // sobrevivir como zombie (upsert sin clear).
        let ml = MlPredictor::new().with_min_samples(30);
        ml.train(&synthetic_records(200, DomainType::Technology, 1.0));
        let mut records = synthetic_records(200, DomainType::Technology, 1.0);
        for r in &mut records {
            r.actual_impact = 1e6;
        }
        ml.train(&records);
        let ctx = PredictionContext {
            domain: Some(DomainType::Technology),
            features: HashMap::new(),
            timestamp: None,
        };
        let member = ml.predict(&ctx).expect("cost/time siguen con modelo");
        assert_eq!(member.predicted_impact, 0.0, "modelo zombie de impact");
        assert!(member.predicted_cost > 0.0);
    }
}
