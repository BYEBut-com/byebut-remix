//! Prediction Learning Engine — migrado desde
//! `rust-sidecar/src/modules/unified_prediction_engine.rs` (líneas ~2663-3092).
//!
//! Feedback loop de predicciones: accuracy metrics por dominio (DomainType),
//! calibración dinámica de confianza (`calibrate_confidence`), alpha dinámico.

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::EnsembleForecaster;
use crate::prediction_modules::validation::{
    ConfidenceInterval, DataSource, ErrorMargin, Methodology, PredictionDomain,
    PredictionValidator, ValidationResult,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, VecDeque};
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tracing::{debug, info, warn};
use uuid::Uuid;

// ============================================================================
// PREDICTION LEARNING ENGINE
// ============================================================================

/// Dimensiones canónicas del triple legado. Los nombres de `outcomes`
/// extra no pueden colisionar con estas (ver `is_core_dim`).
pub const CORE_DIMS: [&str; 3] = ["impact", "cost", "time_hours"];

/// ¿El nombre es una dimensión canónica del triple?
pub fn is_core_dim(dim: &str) -> bool {
    CORE_DIMS.contains(&dim)
}

/// ¿Nombre de dimensión extra válido? snake_case ascii, no vacío,
/// no reservado. Se valida al escribir (`set_outcome`) — lecturas
/// defensivas filtran con la misma regla.
pub fn is_valid_extra_dim(dim: &str) -> bool {
    !dim.is_empty()
        && !is_core_dim(dim)
        && dim.len() <= 64
        && dim
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
        && !dim.as_bytes()[0].is_ascii_digit()
}

/// Tolerancia relativa para declarar una predicción exitosa — misma
/// convención que business_oracle (desvío ≤ 25% del actual).
pub const PREDICTION_SUCCESS_TOLERANCE: f64 = 0.25;

/// Piso absoluto de la tolerancia (100ms en horas). Los probes de
/// milisegundos tienen jitter de decenas de ms: exigir ±25% de un actual
/// de 2ms (±0.5ms) es imposible por ruido de medición, no por mala
/// predicción. 100ms cubre el jitter sin dejar pasar misses de segundos.
pub const PREDICTION_SUCCESS_ABS_TOLERANCE_HOURS: f64 = 0.1 / 3600.0;

/// ¿La predicción de tiempo acertó dentro de tolerancia? `None` cuando
/// el par es el centinela "sin outcome" (pred<=0 && actual==0): no hay
/// ground truth que evaluar y el caller decide qué hacer.
pub fn time_prediction_success(predicted: f64, actual: f64) -> Option<bool> {
    if predicted <= 0.0 && actual == 0.0 {
        return None;
    }
    if actual <= 0.0 {
        return Some(predicted <= 0.0);
    }
    let abs_err = (predicted - actual).abs();
    Some(
        abs_err <= PREDICTION_SUCCESS_ABS_TOLERANCE_HOURS
            || abs_err / actual <= PREDICTION_SUCCESS_TOLERANCE,
    )
}

/// ¿El record viene del stream SelfPlay? `outcome_bus` estampa
/// `features["source_stream_code"]` en todos los envelopes — es el
/// marcador canónico (el method_id puede venir con o sin prefijo).
fn is_selfplay_outcome(record: &PredictionExecutionRecord) -> bool {
    record
        .features
        .get("source_stream_code")
        .copied()
        .unwrap_or(0.0)
        == crate::prediction_modules::outcome_bus::OutcomeStream::SelfPlay.code()
}

/// Suma `dimension_votes` entre dominios (agregados globales).
fn merge_dimension_votes<'a>(
    maps: impl Iterator<Item = &'a BTreeMap<String, u64>>,
) -> BTreeMap<String, u64> {
    let mut sums: BTreeMap<String, u64> = BTreeMap::new();
    for m in maps {
        for (dim, n) in m {
            *sums.entry(dim.clone()).or_insert(0) += n;
        }
    }
    sums
}

/// ¿method_id sintético de smoke/test? Los emiten
/// `scripts/smoke-ensemble.mjs` y los tests unitarios — nunca son
/// métodos productivos del ensemble. Se excluyen de strategy search,
/// pesos Hedge, residuos y registry para que un smoke run no
/// contamine el aprendizaje (hubo 88 estrategias smoke/test en
/// strategies.json y weights smoke_* en ensemble_weights.json).
pub fn is_synthetic_method_id(method_id: &str) -> bool {
    let m = method_id.trim().to_ascii_lowercase();
    m.starts_with("smoke_") || m.starts_with("test_")
}

/// ¿Record de smoke/sintético? Dos señales:
/// - `features.smoke_test == 1.0` — flag explícito que puede mandar el
///   caller (features es el único mapa numérico que persiste el record).
/// - Todos los `ensemble_members` con method_id sintético — la firma
///   del smoke-ensemble (smoke_good/smoke_bad) en records viejos que
///   no traen el flag.
/// Un record smoke NO se ingiere: no toca métricas, pesos Hedge,
/// residuos ni el jsonl — el smoke test sigue recibiendo 200 pero no
/// ensucia el ground truth.
pub fn is_smoke_record(record: &PredictionExecutionRecord) -> bool {
    if record
        .features
        .get("smoke_test")
        .copied()
        .unwrap_or(0.0)
        == 1.0
    {
        return true;
    }
    if let Some(method_id) = &record.method_id {
        if is_synthetic_method_id(method_id) {
            return true;
        }
    }
    !record.ensemble_members.is_empty()
        && record
            .ensemble_members
            .iter()
            .all(|m| is_synthetic_method_id(&m.method_id))
}

/// Par predicho/real de una dimensión de outcome nombrada (ej.
/// `"lcoe_usd_mwh"`, `"payback_years"`, `"capacity_factor"`).
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct OutcomePair {
    pub predicted: f64,
    pub actual: f64,
}

/// Métricas de accuracy de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionAccuracyMetrics {
    pub prediction_accuracy_pct: f64,
    pub cost_estimate_accuracy_pct: f64,
    pub time_estimate_accuracy_pct: f64,
    pub impact_estimate_accuracy_pct: f64,
    /// Accuracy por dimensión nombrada (incluye las 3 canónicas +
    /// todas las dims extra vistas en records). Escala 0-100 como los
    /// campos legacy. Vacío en métricas de antes del schema generalizado.
    #[serde(default)]
    pub dimension_accuracies: BTreeMap<String, f64>,
    /// Registros que aportaron outcome real a cada dimensión. Sin esto
    /// no se puede distinguir "dim sin votos" (EMA en 0 por omisión) de
    /// "dim votada con accuracy 0" — `prediction_accuracy_pct` promedia
    /// solo las dims core con votos>0.
    #[serde(default)]
    pub dimension_votes: BTreeMap<String, u64>,
    pub confidence_calibration: f64,
    pub total_predictions_made: i64,
    pub total_predictions_executed: i64,
}

impl Default for PredictionAccuracyMetrics {
    fn default() -> Self {
        Self {
            prediction_accuracy_pct: 0.0,
            cost_estimate_accuracy_pct: 0.0,
            time_estimate_accuracy_pct: 0.0,
            impact_estimate_accuracy_pct: 0.0,
            dimension_accuracies: BTreeMap::new(),
            dimension_votes: BTreeMap::new(),
            confidence_calibration: 0.0,
            total_predictions_made: 0,
            total_predictions_executed: 0,
        }
    }
}

/// Predicción de un miembro individual del ensemble.
///
/// Cuando una predicción sale del `EnsembleForecaster`, cada backend que
/// participó deja su propia estimación acá — permite atribuir accuracy por
/// método (`method_id`) y entrenar meta-learners después.
///
/// Convención de voting: un miembro "vota" en una dimensión sii su valor
/// predicho > 0. Los predictores parciales (ej. uno que solo estima tiempo)
/// dejan las demás dimensiones en 0 y no contaminan la fusión ni el cálculo
/// de accuracy del método.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnsembleMember {
    /// Identificador del método: "timing_stats", "fatigue_ema", "ml_lgbm_v1", etc.
    pub method_id: String,
    pub predicted_impact: f64,
    #[serde(default)]
    pub predicted_cost: f64,
    #[serde(default)]
    pub predicted_time_hours: f64,
    #[serde(default)]
    pub confidence: f64,
    /// Predicciones en dimensiones extra (lcoe_usd_mwh, payback_years...).
    /// PRESENCIA de la clave = el método vota esa dimensión — a diferencia
    /// del triple, el valor puede ser <=0 o negativo (retornos %).
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub outcomes: BTreeMap<String, f64>,
}

impl EnsembleMember {
    /// (dim, predicted) de todas las dimensiones que el miembro vota:
    /// triple canónico con `predicted > 0` (convención legacy) + extras
    /// por presencia de clave en `outcomes`.
    pub fn voted_predictions(&self) -> Vec<(&str, f64)> {
        let mut out: Vec<(&str, f64)> = Vec::with_capacity(3 + self.outcomes.len());
        if self.predicted_impact > 0.0 {
            out.push(("impact", self.predicted_impact));
        }
        if self.predicted_cost > 0.0 {
            out.push(("cost", self.predicted_cost));
        }
        if self.predicted_time_hours > 0.0 {
            out.push(("time_hours", self.predicted_time_hours));
        }
        for (dim, v) in &self.outcomes {
            if is_valid_extra_dim(dim) {
                out.push((dim.as_str(), *v));
            }
        }
        out
    }

    /// Predicción del miembro en una dimensión concreta (None = no votó).
    pub fn prediction_for(&self, dim: &str) -> Option<f64> {
        match dim {
            "impact" if self.predicted_impact > 0.0 => Some(self.predicted_impact),
            "cost" if self.predicted_cost > 0.0 => Some(self.predicted_cost),
            "time_hours" if self.predicted_time_hours > 0.0 => Some(self.predicted_time_hours),
            _ => self
                .outcomes
                .get(dim)
                .copied()
                .filter(|_| is_valid_extra_dim(dim)),
        }
    }
}

/// Registro de ejecución de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionExecutionRecord {
    pub prediction_id: Uuid,
    pub domain: DomainType,
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    pub executed_at: DateTime<Utc>,
    /// Método que generó la predicción final ("ensemble", "timing_stats", ...).
    /// None en registros históricos previos a la atribución por método.
    #[serde(default)]
    pub method_id: Option<String>,
    /// Features de entrada que produjeron la predicción (domain, complexity,
    /// hora, día, sample_count...). Clave del dataset de entrenamiento ML.
    #[serde(default)]
    pub features: HashMap<String, f64>,
    /// Predicciones individuales de cada miembro del ensemble (vacío si la
    /// predicción vino de un solo método).
    #[serde(default)]
    pub ensemble_members: Vec<EnsembleMember>,
    /// Outcomes en dimensiones nombradas (predicho+real). El triple
    /// canónico sigue en sus campos legacy; `outcomes` lleva dims extra
    /// (lcoe_usd_mwh, payback_years, capacity_factor...). Las claves
    /// inválidas o reservadas se ignoran al leer.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub outcomes: BTreeMap<String, OutcomePair>,
}

impl PredictionExecutionRecord {
    /// (dim, predicted, actual) de todas las dimensiones con outcome:
    /// el triple canónico siempre + extras válidos del mapa.
    pub fn iter_outcomes(&self) -> impl Iterator<Item = (&str, f64, f64)> + '_ {
        [
            ("impact", self.predicted_impact, self.actual_impact),
            ("cost", self.predicted_cost, self.actual_cost),
            (
                "time_hours",
                self.predicted_time_hours,
                self.actual_time_hours,
            ),
        ]
        .into_iter()
        .chain(
            self.outcomes
                .iter()
                .filter(|(k, _)| is_valid_extra_dim(k))
                .map(|(k, v)| (k.as_str(), v.predicted, v.actual)),
        )
    }

    /// Actual observado en una dimensión (None si el record no la tiene).
    ///
    /// Dims core: `predicted <= 0 && actual == 0` es el centinela de "sin
    /// outcome" que usan los producers (self_play, dim-mode, oráculos).
    /// Devolver Some(0.0) ahí hacía que los miembros del ensemble puntúen
    /// sus votos cost/time contra un actual fabricado — el bug que
    /// inundó unknown_unknowns con desviaciones del 100%.
    pub fn outcome_actual(&self, dim: &str) -> Option<f64> {
        match dim {
            "impact" if self.predicted_impact > 0.0 || self.actual_impact != 0.0 => {
                Some(self.actual_impact)
            }
            "cost" if self.predicted_cost > 0.0 || self.actual_cost != 0.0 => {
                Some(self.actual_cost)
            }
            "time_hours" if self.predicted_time_hours > 0.0 || self.actual_time_hours != 0.0 => {
                Some(self.actual_time_hours)
            }
            "impact" | "cost" | "time_hours" => None,
            _ => self.outcomes.get(dim).map(|p| p.actual),
        }
    }

    /// Valor predicho a nivel record en una dimensión (None si no existe).
    /// Para dims extra requiere que el nombre sea válido.
    pub fn outcome_predicted(&self, dim: &str) -> Option<f64> {
        match dim {
            "impact" => Some(self.predicted_impact),
            "cost" => Some(self.predicted_cost),
            "time_hours" => Some(self.predicted_time_hours),
            _ => self
                .outcomes
                .get(dim)
                .map(|p| p.predicted)
                .filter(|_| is_valid_extra_dim(dim)),
        }
    }

    /// Registra un outcome extra. No-op si el nombre es inválido o
    /// reservado (el triple canónico se escribe en sus campos).
    pub fn set_outcome(&mut self, dim: &str, predicted: f64, actual: f64) {
        if is_valid_extra_dim(dim) {
            self.outcomes
                .insert(dim.to_string(), OutcomePair { predicted, actual });
        }
    }
}

/// Promedia `dimension_accuracies` entre dominios: cada dim reporta la
/// media de los dominios que la observaron (no penaliza dominios sin data).
fn merge_dimension_accuracies<'a>(
    maps: impl Iterator<Item = &'a BTreeMap<String, f64>>,
) -> BTreeMap<String, f64> {
    let mut sums: BTreeMap<String, (f64, u64)> = BTreeMap::new();
    for m in maps {
        for (dim, acc) in m {
            let e = sums.entry(dim.clone()).or_insert((0.0, 0));
            e.0 += *acc;
            e.1 += 1;
        }
    }
    sums.into_iter()
        .map(|(dim, (sum, n))| (dim, sum / n as f64))
        .collect()
}

/// Registro de Unknown Unknown
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnknownUnknownRecord {
    pub id: Uuid,
    pub prediction_id: Uuid,
    pub domain: DomainType,
    pub error_type: String,
    pub predicted_value: f64,
    pub actual_value: f64,
    pub deviation_pct: f64,
    pub severity: String,
    pub detected_at: DateTime<Utc>,
    pub context: String,
}

/// Índice por dominio para `calculate_dynamic_alpha`: total de records
/// únicos + los últimos N ids (cronológico real — el HashMap no ordena).
/// Sin esto, cada `ingest` escaneaba TODO el historial → O(N²) en el
/// replay de ~30K records del arranque.
#[derive(Default)]
struct DomainRecentIndex {
    total: usize,
    recent: VecDeque<Uuid>,
}

/// Cuántos records recientes por dominio necesita el alpha dinámico.
const ALPHA_RECENT_WINDOW: usize = 25;

/// Ventana de records recientes para `recent_history` — los backends
/// globales (media/EMA) no necesitan clonar los ~30K records por predict.
const RECENT_HISTORY_WINDOW: usize = 5000;
/// Cap de `execution_history` en RAM. El JSONL en disco sigue siendo
/// la fuente completa (append-only); la memoria guarda solo la ventana
/// de recencia — con ~400K records el engine pesaba ~1.6GB RSS y
/// contribuía a la presión de host que colgaba otros sidecars.
/// Ningún consumidor hace lookup por id (solo bulk: recent/domain/
/// execution_history + métricas ya agregadas), así que evictar es
/// seguro — los backends estadísticos usan ventanas ≤ EMA_WINDOW=20
/// y medias por dominio sobre la ventana reciente.
const EXECUTION_HISTORY_CAP: usize = 50_000;
/// Bytes de cola del JSONL a replayar en `load_persisted` — ~73K
/// records de margen sobre el cap (avg ~1.1KB/record).
const LOAD_TAIL_BYTES: u64 = 80 * 1024 * 1024;
/// Tamaño máximo del JSONL activo antes de rotar a un archive
/// timestamped en el mismo directorio (`{stem}.<UTC ts>.jsonl` —
/// orden lexicográfico = cronológico). Sin cota el archivo llegó a
/// 458MB en ~6 semanas; los archives quedan inmutables para
/// forense/analytics y `load_persisted` backfillea desde el más nuevo.
const MAX_STORE_BYTES: u64 = 512 * 1024 * 1024;

/// Learning Engine
pub struct PredictionLearningEngine {
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionRecord>>>,
    domain_index: Arc<RwLock<HashMap<DomainType, DomainRecentIndex>>>,
    /// Ids de los últimos RECENT_HISTORY_WINDOW records (cualquier
    /// dominio), en orden de ingest — para `recent_history`.
    recent_ids: Arc<RwLock<VecDeque<Uuid>>>,
    accuracy_metrics: Arc<RwLock<HashMap<DomainType, PredictionAccuracyMetrics>>>,
    unknown_unknowns: Arc<RwLock<Vec<UnknownUnknownRecord>>>,
    /// Path JSONL append-only donde se persisten los execution records.
    /// None = solo memoria (tests, engines efímeros).
    store_path: Option<PathBuf>,
    /// Orden de primera aparición de los ids en `execution_history` —
    /// permite evictar los más viejos cuando se supera EXECUTION_HISTORY_CAP.
    history_order: Arc<RwLock<VecDeque<Uuid>>>,
    /// Ensemble forecaster opcional: cada `record_execution` con
    /// `ensemble_members` actualiza sus pesos por (dominio, método).
    ensemble_forecaster: Option<Arc<EnsembleForecaster>>,
}

/// Lee solo la cola de un archivo (últimos `tail_bytes`), descartando
/// la primera línea parcial. None si el archivo no existe o no se puede
/// leer — el caller trata None como "nada que replayar".
fn read_tail(path: &PathBuf, tail_bytes: u64) -> Option<String> {
    use std::fs::File;
    let mut f = File::open(path).ok()?;
    let len = f.metadata().ok()?.len();
    if len <= tail_bytes {
        let mut s = String::new();
        f.read_to_string(&mut s).ok()?;
        return Some(s);
    }
    f.seek(SeekFrom::Start(len - tail_bytes)).ok()?;
    let mut s = String::new();
    f.read_to_string(&mut s).ok()?;
    // La primera línea del tail puede estar cortada por el seek —
    // descartarla: un record parcial no parsea y se saltea igual,
    // pero cortar por '\n' es más barato que un serde fallido.
    if let Some(pos) = s.find('\n') {
        s.drain(..=pos);
    }
    Some(s)
}

/// Archives rotados del store: `{stem}.<timestamp>.jsonl` en el mismo
/// directorio. El timestamp ordena cronológicamente — el "más nuevo"
/// es el último alfabéticamente. Excluye el archivo activo.
fn newest_archive(path: &PathBuf) -> Option<PathBuf> {
    let dir = path.parent()?;
    let stem = path.file_stem()?.to_str()?;
    let active_name = path.file_name()?.to_str()?;
    let mut archives: Vec<PathBuf> = std::fs::read_dir(dir)
        .ok()?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| {
                    n != active_name
                        && n.starts_with(stem)
                        && n.as_bytes().get(stem.len()) == Some(&b'.')
                        && n.ends_with(".jsonl")
                })
                .unwrap_or(false)
        })
        .collect();
    archives.sort();
    archives.pop()
}

/// Renombra el store activo a `{stem}.<UTC timestamp>.jsonl` (mismo
/// directorio → rename atómico). El archivo nuevo nace vacío en el
/// próximo append — no se crea acá para no dejar un archivo de 0
/// bytes si el proceso muere entre rotate y append.
fn rotate_store(path: &PathBuf) {
    let (Some(dir), Some(stem)) = (path.parent(), path.file_stem().and_then(|s| s.to_str()))
    else {
        return;
    };
    let stamp = Utc::now().format("%Y%m%d-%H%M%S%.3f");
    for attempt in 0..100u32 {
        let suffix = if attempt == 0 {
            String::new()
        } else {
            format!("-{attempt}")
        };
        let archive = dir.join(format!("{stem}.{stamp}{suffix}.jsonl"));
        match std::fs::rename(path, &archive) {
            Ok(()) => {
                info!(
                    "[LearningEngine] store rotado (cap {}MB) → {}",
                    MAX_STORE_BYTES / (1024 * 1024),
                    archive.display()
                );
                return;
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => {
                warn!("[LearningEngine] rotación de {} falló: {}", path.display(), e);
                return;
            }
        }
    }
    warn!(
        "[LearningEngine] rotación de {} abortada: colisión de nombre",
        path.display()
    );
}

/// Path default del store: `<workspace>/.agents/state/prediction_execution_records.jsonl`
/// (`.agents/*` está gitignored — es runtime state, no training data).
pub fn default_store_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("prediction_execution_records.jsonl")
}

impl PredictionLearningEngine {
    pub fn new() -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            domain_index: Arc::new(RwLock::new(HashMap::new())),
            recent_ids: Arc::new(RwLock::new(VecDeque::new())),
            accuracy_metrics: Arc::new(RwLock::new(HashMap::new())),
            unknown_unknowns: Arc::new(RwLock::new(Vec::new())),
            store_path: None,
            history_order: Arc::new(RwLock::new(VecDeque::new())),
            ensemble_forecaster: None,
        }
    }

    /// Engine con persistencia JSONL: `record_execution` appenda cada
    /// registro al archivo y `load_persisted` lo replaya al arranque.
    pub fn with_store(path: PathBuf) -> Self {
        let mut engine = Self::new();
        engine.store_path = Some(path);
        engine
    }

    /// Conecta el ensemble forecaster: cada execution record con
    /// `ensemble_members` actualiza los pesos por (dominio, método).
    pub fn with_ensemble_forecaster(mut self, forecaster: Arc<EnsembleForecaster>) -> Self {
        self.ensemble_forecaster = Some(forecaster);
        self
    }

    /// Acceso al forecaster conectado (si existe) — para endpoints.
    pub fn ensemble_forecaster(&self) -> Option<Arc<EnsembleForecaster>> {
        self.ensemble_forecaster.clone()
    }

    /// Replay de registros persistidos (sin re-escribir el archivo).
    /// Dedup por prediction_id: queda la ÚLTIMA versión de cada id,
    /// preservando el orden de primera aparición. Devuelve cuántos
    /// registros únicos se cargaron.
    ///
    /// Solo se replaya la COLA del archivo (últimos LOAD_TAIL_BYTES):
    /// el JSONL es append-only y el engine en RAM está capeado a
    /// EXECUTION_HISTORY_CAP — cargar 400K+ records saturaba el heap
    /// (~1.6GB RSS) sin que ningún consumidor use la historia completa.
    /// El disco conserva el archivo entero para forense/auditoría.
    pub fn load_persisted(&self) -> usize {
        let Some(path) = &self.store_path else {
            return 0;
        };
        // Cola del archivo activo. Si el activo es más chico que el
        // tail (p.ej. recién rotado), se prepende la cola del archive
        // más nuevo para no perder la ventana de recencia — el archive
        // es historia más vieja, va primero y el dedup por id prefiere
        // la versión del activo.
        let mut segments: Vec<String> = Vec::new();
        let active_len = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        if active_len < LOAD_TAIL_BYTES {
            if let Some(archive) = newest_archive(path) {
                if let Some(c) = read_tail(&archive, LOAD_TAIL_BYTES) {
                    segments.push(c);
                }
            }
        }
        match read_tail(path, LOAD_TAIL_BYTES) {
            Some(c) => segments.push(c),
            None if segments.is_empty() => return 0,
            None => {}
        }
        let content = segments.join("\n");
        let mut order: Vec<Uuid> = Vec::new();
        let mut by_id: HashMap<Uuid, PredictionExecutionRecord> = HashMap::new();
        for line in content.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let Ok(record) = serde_json::from_str::<PredictionExecutionRecord>(line) else {
                continue;
            };
            if !by_id.contains_key(&record.prediction_id) {
                order.push(record.prediction_id);
            }
            by_id.insert(record.prediction_id, record);
        }
        let count = order.len();
        for id in order {
            // remove en vez de get+clone: el replay mueve cada record
            // una sola vez (con ~50K registros el clone duplicaba el
            // costo de memoria del arranque).
            if let Some(record) = by_id.remove(&id) {
                self.ingest(record, false);
            }
        }
        // Un solo flush del estado Hedge reconstruido por el replay
        // (antes eran ~30K escrituras de ensemble_weights.json).
        if let Some(forecaster) = &self.ensemble_forecaster {
            forecaster.persist_now();
        }
        count
    }

    fn persist_record(&self, record: &PredictionExecutionRecord) {
        let Some(path) = &self.store_path else {
            return;
        };
        if let Some(parent) = path.parent() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                warn!("[LearningEngine] mkdir {} falló: {}", parent.display(), e);
                return;
            }
        }
        let line = match serde_json::to_string(record) {
            Ok(l) => l,
            Err(e) => {
                warn!("[LearningEngine] serialize record falló: {}", e);
                return;
            }
        };
        // Rotación por tamaño antes del append: rename atómico al
        // archive timestamped; el OpenOptions de abajo crea el nuevo.
        if let Ok(meta) = std::fs::metadata(path) {
            if meta
                .len()
                .saturating_add(line.len() as u64 + 1)
                > MAX_STORE_BYTES
            {
                rotate_store(path);
            }
        }
        use std::io::Write;
        match std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)
        {
            Ok(mut f) => {
                if let Err(e) = writeln!(f, "{}", line) {
                    warn!("[LearningEngine] append {} falló: {}", path.display(), e);
                }
            }
            Err(e) => warn!("[LearningEngine] open {} falló: {}", path.display(), e),
        }
    }

    pub fn record_execution(&self, record: PredictionExecutionRecord) {
        self.ingest(record, true);
    }

    fn ingest(&self, mut record: PredictionExecutionRecord, persist: bool) {
        // Records smoke/sintéticos: se aceptan (HTTP 200) pero no se
        // ingieren ni persisten — no son ground truth. Cubre tanto el
        // flag features.smoke_test como los ensemble_members
        // smoke_*/test_* de corridas viejas del smoke-ensemble.
        if is_smoke_record(&record) {
            return;
        }
        // SelfPlay reportaba was_successful = "el probe corrió" (el `ok`
        // de ProbeOutcome: HTTP/TCP/LLM respondieron), NO "la predicción
        // fue exacta" — los probes casi nunca fallan aunque el tiempo
        // predicho erre ×10, así que confidence_calibration quedaba
        // clavada en negativo (~conf − 1.0) en todos los dominios.
        // Se recalcula desde el par time_hours con la tolerancia
        // relativa estándar; otros streams conservan la semántica de
        // su producer (oracle/business ya miden accuracy real).
        if is_selfplay_outcome(&record) {
            if let Some(ok) =
                time_prediction_success(record.predicted_time_hours, record.actual_time_hours)
            {
                record.was_successful = ok;
            }
        }
        let is_new_id = {
            let mut history = self.execution_history.write().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            let is_new = !history.contains_key(&record.prediction_id);
            history.insert(record.prediction_id, record.clone());
            is_new
        };
        // Cap de recencia: ids nuevos entran al final del orden; al
        // superar EXECUTION_HISTORY_CAP se evicta el más viejo. Los
        // updates de ids existentes NO reordenan (primer avistamiento
        // define la posición — O(1), sin scan del deque).
        if is_new_id {
            let evicted: Vec<Uuid> = {
                let mut order = self.history_order.write().expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
                );
                order.push_back(record.prediction_id);
                let mut ev = Vec::new();
                while order.len() > EXECUTION_HISTORY_CAP {
                    if let Some(old) = order.pop_front() {
                        ev.push(old);
                    }
                }
                ev
            };
            if !evicted.is_empty() {
                let mut history = self.execution_history.write().expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
                );
                for old in evicted {
                    history.remove(&old);
                }
            }
        }
        // Índice por dominio (alpha dinámico): O(1) por ingest en vez
        // del scan O(N) que hacía calculate_dynamic_alpha.
        {
            let mut index = self.domain_index.write().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            let entry = index.entry(record.domain).or_default();
            if is_new_id {
                entry.total += 1;
            }
            if let Some(pos) = entry
                .recent
                .iter()
                .position(|id| *id == record.prediction_id)
            {
                entry.recent.remove(pos);
            }
            entry.recent.push_back(record.prediction_id);
            while entry.recent.len() > ALPHA_RECENT_WINDOW {
                entry.recent.pop_front();
            }
        }
        {
            let mut recent = self.recent_ids.write().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            if let Some(pos) = recent.iter().position(|id| *id == record.prediction_id) {
                recent.remove(pos);
            }
            recent.push_back(record.prediction_id);
            while recent.len() > RECENT_HISTORY_WINDOW {
                recent.pop_front();
            }
        }

        let domain = record.domain;
        let mut metrics_map = self
            .accuracy_metrics
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let metrics = metrics_map.entry(domain).or_default();
        metrics.total_predictions_executed += 1;
        metrics.total_predictions_made += 1;

        let alpha = self.calculate_dynamic_alpha(domain);

        // Accuracy acotada [0,1] por dimensión legada. Sentinela
        // (predicted <= 0 && actual == 0) = sin outcome real → la dim
        // no vota y su EMA no se toca (misma convención que
        // outcome_actual). Clamp [0,1]: un predicted≈0 contra un actual
        // grande ya no produce accuracies negativas sin cota (antes un
        // solo record oracle podía arrastrar el EMA a -8M%).
        {
            let fields = [
                (
                    record.predicted_cost,
                    record.actual_cost,
                    &mut metrics.cost_estimate_accuracy_pct,
                ),
                (
                    record.predicted_time_hours,
                    record.actual_time_hours,
                    &mut metrics.time_estimate_accuracy_pct,
                ),
                (
                    record.predicted_impact,
                    record.actual_impact,
                    &mut metrics.impact_estimate_accuracy_pct,
                ),
            ];
            for (predicted, actual, estimate) in fields {
                if predicted <= 0.0 && actual == 0.0 {
                    continue;
                }
                let accuracy = if predicted > 0.0 {
                    (1.0 - (predicted - actual).abs() / predicted).clamp(0.0, 1.0)
                } else {
                    0.0
                };
                *estimate = (*estimate * (1.0 - alpha)) + (accuracy * 100.0 * alpha);
            }
        }

        // Votos por dim core — misma regla sentinel que el loop de
        // accuracy legacy (no vota solo si pred<=0 && actual==0).
        // Alimentan el promedio de prediction_accuracy_pct.
        for (dim, predicted, actual) in [
            ("cost", record.predicted_cost, record.actual_cost),
            (
                "time_hours",
                record.predicted_time_hours,
                record.actual_time_hours,
            ),
            ("impact", record.predicted_impact, record.actual_impact),
        ] {
            if !(predicted <= 0.0 && actual == 0.0) {
                *metrics.dimension_votes.entry(dim.to_string()).or_insert(0) += 1;
            }
        }

        // Accuracy por dimensión nombrada (todas las dims votadas del
        // record). Las canónicas usan la MISMA fórmula que los campos
        // legacy (pred>0, denominador |pred| sin clamp); las extras usan
        // error relativo simétrico clampeado [0,1] — scale-free y segura
        // para valores negativos (retornos %).
        for (dim, predicted, actual) in record.iter_outcomes() {
            if !actual.is_finite() {
                continue;
            }
            let voted = if is_core_dim(dim) {
                predicted > 0.0
            } else {
                true // presencia en `outcomes` = voto
            };
            if !voted {
                continue;
            }
            let acc_pct = if is_core_dim(dim) {
                // Misma cota [0,1] que los campos legacy y que
                // ensemble_forecaster::dim_accuracy — un error relativo
                // >100% puntúa 0, no un negativo sin fondo.
                (1.0 - (predicted - actual).abs() / predicted).clamp(0.0, 1.0) * 100.0
            } else if predicted == 0.0 {
                if actual == 0.0 {
                    100.0
                } else {
                    0.0
                }
            } else {
                (1.0 - (predicted - actual).abs() / predicted.abs()).clamp(0.0, 1.0) * 100.0
            };
            let entry = metrics
                .dimension_accuracies
                .entry(dim.to_string())
                .or_insert(0.0);
            *entry = (*entry * (1.0 - alpha)) + (acc_pct * alpha);
            // Dims core ya votaron en el bloque dedicado (regla legacy
            // p>0||a!=0) — iter_outcomes las encadena de nuevo y sin
            // este filtro contarían doble por record.
            if !is_core_dim(dim) {
                *metrics.dimension_votes.entry(dim.to_string()).or_insert(0) += 1;
            }
        }

        let expected_confidence = if record.was_successful { 1.0 } else { 0.0 };
        let confidence_diff = (record.confidence_pct / 100.0) - expected_confidence;
        metrics.confidence_calibration =
            (metrics.confidence_calibration * 0.95) + (confidence_diff * 0.05);

        // Accuracy global = media de las dims core CON votos. Antes era
        // (cost+time+impact)/3 siempre: un dominio que solo predice
        // time_hours reportaba ~1/3 de su accuracy real (selfplay:
        // ~60% real → ~20% reportado en los 70 dominios).
        let voted_core: Vec<f64> = [
            ("cost", metrics.cost_estimate_accuracy_pct),
            ("time_hours", metrics.time_estimate_accuracy_pct),
            ("impact", metrics.impact_estimate_accuracy_pct),
        ]
        .into_iter()
        .filter(|(dim, _)| {
            metrics
                .dimension_votes
                .get(*dim)
                .copied()
                .unwrap_or(0)
                > 0
        })
        .map(|(_, acc)| acc)
        .collect();
        metrics.prediction_accuracy_pct = if voted_core.is_empty() {
            0.0
        } else {
            voted_core.iter().sum::<f64>() / voted_core.len() as f64
        };

        self.detect_unknown_unknowns(&record);

        // Hedge update del ensemble: los miembros del record compiten por
        // accuracy real — el mejor método gana peso en su dominio.
        // En replay (persist=false) no re-escribir ensemble_weights.json
        // por record — el caller hace persist_now() una vez al final.
        if let Some(forecaster) = &self.ensemble_forecaster {
            if persist {
                forecaster.update_from_record(&record);
            } else {
                forecaster.update_from_record_unpersisted(&record);
            }
        }

        if persist {
            self.persist_record(&record);
        }
    }

    pub fn calibrate_confidence(&self, base_confidence: f64, domain: Option<DomainType>) -> f64 {
        let metrics_map = self
            .accuracy_metrics
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let metrics = if let Some(d) = domain {
            metrics_map.get(&d).cloned().unwrap_or_default()
        } else {
            let all_metrics: Vec<_> = metrics_map.values().collect();
            if all_metrics.is_empty() {
                PredictionAccuracyMetrics::default()
            } else {
                let n = all_metrics.len() as f64;
                PredictionAccuracyMetrics {
                    prediction_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.prediction_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    cost_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.cost_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    time_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.time_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    impact_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.impact_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    dimension_accuracies: merge_dimension_accuracies(
                        all_metrics.iter().map(|m| &m.dimension_accuracies),
                    ),
                    dimension_votes: merge_dimension_votes(
                        all_metrics.iter().map(|m| &m.dimension_votes),
                    ),
                    confidence_calibration: all_metrics
                        .iter()
                        .map(|m| m.confidence_calibration)
                        .sum::<f64>()
                        / n,
                    total_predictions_made: all_metrics
                        .iter()
                        .map(|m| m.total_predictions_made)
                        .sum::<i64>(),
                    total_predictions_executed: all_metrics
                        .iter()
                        .map(|m| m.total_predictions_executed)
                        .sum::<i64>(),
                }
            }
        };

        if metrics.confidence_calibration > 0.1 {
            (base_confidence * 0.9).min(95.0)
        } else if metrics.confidence_calibration < -0.1 {
            (base_confidence * 1.1).min(95.0)
        } else {
            base_confidence
        }
    }

    /// Valida la calibración de confianza contra la política NO ESPECULACIÓN:
    /// verifica que existan suficientes ejecuciones reales registradas antes
    /// de confiar en `calibrate_confidence`. Devuelve `validation_result`
    /// con data_sources/methodology/confidence_interval/error_margin.
    pub fn validate_calibration(&self, domain: Option<DomainType>) -> ValidationResult {
        let metrics = match domain {
            Some(d) => self.get_domain_metrics(d),
            None => self.get_metrics(),
        };
        let validator = PredictionValidator::for_domain(PredictionDomain::Operational);
        let executed = metrics.total_predictions_executed.max(0) as u64;
        let data_sources = vec![DataSource {
            name: "Prediction execution history (self-recorded)".to_string(),
            url: "internal:learning_engine::execution_history".to_string(),
            retrieval_date: Utc::now(),
            data_points: vec![
                format!("total_predictions_made: {}", metrics.total_predictions_made),
                format!("total_predictions_executed: {}", executed),
                format!(
                    "prediction_accuracy_pct: {:.2}",
                    metrics.prediction_accuracy_pct
                ),
                format!(
                    "confidence_calibration: {:.4}",
                    metrics.confidence_calibration
                ),
            ],
            is_validated: executed > 0,
        }];
        let mut input_parameters = HashMap::new();
        input_parameters.insert(
            "total_predictions_executed".to_string(),
            serde_json::json!(executed),
        );
        input_parameters.insert(
            "confidence_calibration".to_string(),
            serde_json::json!(metrics.confidence_calibration),
        );
        let methodology = Methodology {
            formula: "calibrated = base * (1 ∓ 0.1) bounded by historical accuracy".to_string(),
            formula_reference: "learning_engine::calibrate_confidence".to_string(),
            input_parameters,
            is_proven: executed > 0,
        };
        let (lo, hi) = PredictionValidator::wilson_score_interval(
            (metrics.prediction_accuracy_pct.clamp(0.0, 100.0) as u64).min(executed),
            executed.max(1),
            0.95,
        );
        let confidence_interval = ConfidenceInterval {
            value: metrics.prediction_accuracy_pct / 100.0,
            interval: (lo, hi),
            sample_size: executed,
            method: "wilson_score_interval".to_string(),
        };
        let error_margin = ErrorMargin {
            absolute: (100.0 - metrics.prediction_accuracy_pct).abs() / 100.0,
            relative: metrics.confidence_calibration.abs(),
            unit: "accuracy_fraction".to_string(),
        };
        validator.validate_prediction(
            data_sources,
            methodology,
            confidence_interval,
            error_margin,
            vec![
                "Calibration reflects historical outcomes only; regime shifts not modeled"
                    .to_string(),
            ],
        )
    }

    pub fn get_metrics(&self) -> PredictionAccuracyMetrics {
        let metrics_map = self
            .accuracy_metrics
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let all_metrics: Vec<_> = metrics_map.values().collect();
        if all_metrics.is_empty() {
            PredictionAccuracyMetrics::default()
        } else {
            let n = all_metrics.len() as f64;
            PredictionAccuracyMetrics {
                prediction_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.prediction_accuracy_pct)
                    .sum::<f64>()
                    / n,
                cost_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.cost_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                time_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.time_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                impact_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.impact_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                dimension_accuracies: merge_dimension_accuracies(
                    all_metrics.iter().map(|m| &m.dimension_accuracies),
                ),
                dimension_votes: merge_dimension_votes(
                    all_metrics.iter().map(|m| &m.dimension_votes),
                ),
                confidence_calibration: all_metrics
                    .iter()
                    .map(|m| m.confidence_calibration)
                    .sum::<f64>()
                    / n,
                total_predictions_made: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_made)
                    .sum::<i64>(),
                total_predictions_executed: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_executed)
                    .sum::<i64>(),
            }
        }
    }

    pub fn get_domain_metrics(&self, domain: DomainType) -> PredictionAccuracyMetrics {
        let metrics_map = self
            .accuracy_metrics
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        metrics_map.get(&domain).cloned().unwrap_or_default()
    }

    pub fn get_all_domain_metrics(
        &self,
    ) -> std::collections::HashMap<DomainType, PredictionAccuracyMetrics> {
        self.accuracy_metrics
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .clone()
    }

    pub fn get_execution_history(&self) -> Vec<PredictionExecutionRecord> {
        self.execution_history
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .values()
            .cloned()
            .collect()
    }

    /// Records más recientes de CUALQUIER dominio (últimos
    /// RECENT_HISTORY_WINDOW, orden cronológico de ingest). Pensado
    /// para backends que promedian/EMA — estadísticamente equivalente
    /// al historial completo sin el costo de clonarlo entero.
    pub fn recent_history(&self) -> Vec<PredictionExecutionRecord> {
        let ids: Vec<Uuid> = self
            .recent_ids
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .iter()
            .cloned()
            .collect();
        let history = self
            .execution_history
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        ids.iter()
            .filter_map(|id| history.get(id).cloned())
            .collect()
    }

    /// Solo los records de un dominio — evita clonar el historial
    /// completo (~30K records) en cada predict de los backends
    /// estadísticos per-dominio.
    pub fn domain_history(&self, domain: DomainType) -> Vec<PredictionExecutionRecord> {
        self.execution_history
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .values()
            .filter(|r| r.domain == domain)
            .cloned()
            .collect()
    }

    fn calculate_dynamic_alpha(&self, domain: DomainType) -> f64 {
        // Índice O(1): total de records del dominio + ids de los más
        // recientes (antes: scan de TODO el historial por ingest → O(N²)
        // en el replay; y `.rev()` sobre HashMap ni siquiera era
        // cronológico — era una muestra arbitraria).
        let recent_ids: Vec<Uuid> = {
            let index = self.domain_index.read().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            match index.get(&domain) {
                Some(entry) if entry.total >= 5 => {
                    entry.recent.iter().rev().take(20).cloned().collect()
                }
                _ => return 0.1,
            }
        };

        let history = self
            .execution_history
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // Errores relativos de TODAS las dimensiones votadas del record
        // (triple con pred>0 + extras por presencia), no solo las 3
        // canónicas — la varianza alimenta el alpha de TODA la dimensión.
        let mut all_errors: Vec<f64> = Vec::new();
        for id in &recent_ids {
            let Some(record) = history.get(id) else {
                continue;
            };
            for (dim, predicted, actual) in record.iter_outcomes() {
                if !actual.is_finite() {
                    continue;
                }
                let denom = if is_core_dim(dim) {
                    if predicted <= 0.0 {
                        continue;
                    }
                    predicted
                } else {
                    predicted.abs()
                };
                if denom <= f64::EPSILON {
                    continue;
                }
                all_errors.push((predicted - actual).abs() / denom);
            }
        }

        let variance = self.calculate_variance(&all_errors);

        if variance < 0.1 {
            0.2
        } else if variance < 0.3 {
            0.1
        } else {
            0.05
        }
    }

    fn calculate_variance(&self, all_errors: &[f64]) -> f64 {
        if all_errors.is_empty() {
            return 0.0;
        }

        let mean = all_errors.iter().sum::<f64>() / all_errors.len() as f64;
        let variance =
            all_errors.iter().map(|&x| (x - mean).powi(2)).sum::<f64>() / all_errors.len() as f64;

        variance
    }

    fn detect_unknown_unknowns(&self, record: &PredictionExecutionRecord) {
        let threshold = 0.5;

        // Todas las dimensiones votadas del record (triple con pred>0 +
        // extras por presencia). Para "cost" el error_type resultante es
        // idéntico al histórico ("cost_overflow"/"cost_underestimate").
        for (dim, predicted, actual) in record.iter_outcomes() {
            if !actual.is_finite() {
                continue;
            }
            // "scalar" es el bucket sin etiqueta del feedback legacy —
            // mezcla métricas no comparables, así que su desviación no es
            // accionable y no debe evictar unknowns de dims reales del cap.
            if dim == "scalar" {
                continue;
            }
            let voted = if is_core_dim(dim) {
                predicted > 0.0
            } else {
                true
            };
            if !voted {
                continue;
            }
            let denom = if is_core_dim(dim) {
                predicted
            } else {
                predicted.abs()
            };
            if denom <= f64::EPSILON {
                continue;
            }
            let deviation = (predicted - actual).abs() / denom;
            if deviation <= threshold {
                continue;
            }

            let error_type = format!(
                "{}_{}",
                dim,
                if actual > predicted {
                    "overflow"
                } else {
                    "underestimate"
                }
            );

            let unknown_unknown = UnknownUnknownRecord {
                id: Uuid::new_v4(),
                prediction_id: record.prediction_id,
                domain: record.domain,
                error_type: error_type.clone(),
                predicted_value: predicted,
                actual_value: actual,
                deviation_pct: deviation * 100.0,
                severity: self.calculate_severity(deviation),
                detected_at: Utc::now(),
                context: format!(
                    "{} prediction error: predicted={:.2}, actual={:.2}",
                    dim, predicted, actual
                ),
            };

            {
                let mut unknowns = self.unknown_unknowns.write().expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
                );
                // Cap: el Vec era ilimitado — el replay de ~50K records
                // al boot (y self-play continuo) lo inflaba sin techo,
                // y get_unknown_unknowns() clona el Vec entero por
                // request. Se conservan los más recientes.
                const MAX_UNKNOWN_UNKNOWNS: usize = 5_000;
                if unknowns.len() >= MAX_UNKNOWN_UNKNOWNS {
                    let excess = unknowns.len() + 1 - MAX_UNKNOWN_UNKNOWNS;
                    unknowns.drain(..excess);
                }
                unknowns.push(unknown_unknown);
            }

            // debug! (no warn!): esto dispara por CADA execution
            // record con desviación >50% — el predictor está
            // descalibrado y son miles por segundo. A nivel warn
            // inundaba el log (400K+ líneas) y el I/O de logging
            // bloqueaba workers hasta tumbar /health. Los datos
            // siguen accesibles vía get_unknown_unknowns() y las
            // métricas de accuracy.
            debug!(
                "[UnknownUnknown] Detected {} error: domain={:?}, deviation={:.1}%, severity={}",
                dim,
                record.domain,
                deviation * 100.0,
                error_type
            );
        }
    }

    fn calculate_severity(&self, deviation: f64) -> String {
        if deviation > 1.0 {
            "critical".to_string()
        } else if deviation > 0.75 {
            "high".to_string()
        } else if deviation > 0.5 {
            "medium".to_string()
        } else {
            "low".to_string()
        }
    }

    pub fn get_unknown_unknowns(&self) -> Vec<UnknownUnknownRecord> {
        self.unknown_unknowns
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .clone()
    }
}

impl Default for PredictionLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Feedback Loop para ajustar el motor de predicciones
pub struct PredictionFeedbackLoop {
    learning_engine: Arc<PredictionLearningEngine>,
    min_samples_for_tuning: i64,
}

impl PredictionFeedbackLoop {
    pub fn new(learning_engine: Arc<PredictionLearningEngine>) -> Self {
        Self {
            learning_engine,
            min_samples_for_tuning: 10,
        }
    }

    pub fn process_feedback(&self, record: PredictionExecutionRecord) {
        self.learning_engine.record_execution(record);
    }

    pub fn get_metrics(&self) -> PredictionAccuracyMetrics {
        self.learning_engine.get_metrics()
    }

    pub fn has_sufficient_data_for_tuning(&self) -> bool {
        self.learning_engine
            .get_metrics()
            .total_predictions_executed
            >= self.min_samples_for_tuning
    }

    pub fn get_learning_engine(&self) -> Arc<PredictionLearningEngine> {
        self.learning_engine.clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_record() -> PredictionExecutionRecord {
        PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 0.8,
            actual_impact: 0.75,
            predicted_cost: 100.0,
            actual_cost: 110.0,
            predicted_time_hours: 4.0,
            actual_time_hours: 4.5,
            confidence_pct: 70.0,
            was_successful: true,
            executed_at: Utc::now(),
            method_id: Some("ensemble".to_string()),
            features: HashMap::from([("hour_of_day".to_string(), 14.0)]),
            ensemble_members: vec![EnsembleMember {
                method_id: "timing_stats".to_string(),
                predicted_impact: 0.7,
                predicted_cost: 90.0,
                predicted_time_hours: 3.5,
                confidence: 0.6,
                outcomes: BTreeMap::new(),
            }],
            outcomes: BTreeMap::new(),
        }
    }

    #[test]
    fn record_roundtrip_with_new_fields() {
        let record = sample_record();
        let json = serde_json::to_string(&record)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let parsed: PredictionExecutionRecord = serde_json::from_str(&json)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(parsed.method_id.as_deref(), Some("ensemble"));
        assert_eq!(parsed.features.get("hour_of_day"), Some(&14.0));
        assert_eq!(parsed.ensemble_members.len(), 1);
        assert_eq!(parsed.ensemble_members[0].method_id, "timing_stats");
    }

    #[test]
    fn legacy_json_without_new_fields_parses() {
        // Formato de líneas JSONL escritas antes de la atribución por método.
        let legacy = serde_json::json!({
            "prediction_id": Uuid::new_v4(),
            "domain": "Technology",
            "predicted_impact": 0.5,
            "actual_impact": 0.6,
            "predicted_cost": 10.0,
            "actual_cost": 12.0,
            "predicted_time_hours": 2.0,
            "actual_time_hours": 2.5,
            "confidence_pct": 60.0,
            "was_successful": true,
            "executed_at": Utc::now(),
        });
        let parsed: PredictionExecutionRecord =
            serde_json::from_value(legacy).expect("legacy record must parse");
        assert!(parsed.method_id.is_none());
        assert!(parsed.features.is_empty());
        assert!(parsed.ensemble_members.is_empty());
    }

    #[test]
    fn persisted_store_replays_extended_records() {
        let dir = std::env::temp_dir().join(format!("byebut_le_test_{}", std::process::id()));
        std::fs::create_dir_all(&dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let path = dir.join("records.jsonl");
        let _ = std::fs::remove_file(&path);

        let engine = PredictionLearningEngine::with_store(path.clone());
        engine.record_execution(sample_record());

        let engine2 = PredictionLearningEngine::with_store(path.clone());
        assert_eq!(engine2.load_persisted(), 1);
        let history = engine2.get_execution_history();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].ensemble_members.len(), 1);

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn rotate_store_moves_active_to_timestamped_archive() {
        let dir = std::env::temp_dir().join(format!("byebut_le_rot_{}", std::process::id()));
        std::fs::create_dir_all(&dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let active = dir.join("records.jsonl");
        std::fs::write(&active, "{}\n")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        rotate_store(&active);

        assert!(!active.exists());
        let archive = newest_archive(&active).expect("debe existir el archive rotado");
        let name = archive.file_name().unwrap().to_str().unwrap();
        assert!(name.starts_with("records."));
        assert!(name.ends_with(".jsonl"));
        // El activo no puede matchear como su propio archive.
        assert_ne!(archive, active);

        let _ = std::fs::remove_file(&archive);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn rotated_store_backfills_from_newest_archive() {
        let dir = std::env::temp_dir().join(format!("byebut_le_backfill_{}", std::process::id()));
        std::fs::create_dir_all(&dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let active = dir.join("records.jsonl");
        // Activo vacío/inexistente (recién rotado) + archive con data.
        let archive = dir.join("records.20260101-000000.000.jsonl");
        let record = sample_record();
        std::fs::write(
            &archive,
            serde_json::to_string(&record).unwrap() + "\n",
        )
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let engine = PredictionLearningEngine::with_store(active.clone());
        assert_eq!(engine.load_persisted(), 1);
        assert_eq!(engine.get_execution_history().len(), 1);

        let _ = std::fs::remove_file(&archive);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn record_with_named_outcomes_updates_dimension_accuracies() {
        let engine = PredictionLearningEngine::new();
        let base = sample_record();
        // 40 records con ids únicos y outcomes idénticos: el EMA de
        // dimension_accuracies (mismo alpha dinámico que los campos
        // legacy) converge al accuracy estático de cada dimensión.
        // Con <5 records alpha=0.1 y el primer valor sería acc*0.1.
        for _ in 0..40 {
            let mut record = base.clone();
            record.prediction_id = Uuid::new_v4();
            record.set_outcome("lcoe_usd_mwh", 50.0, 55.0);
            record.set_outcome("payback_years", 8.0, 8.0);
            // Nombre reservado → ignorado (el triple es la fuente canónica).
            record.set_outcome("impact", 9.9, 9.9);
            // Nombre inválido → ignorado.
            record.set_outcome("Bad Name!", 1.0, 1.0);
            engine.record_execution(record);
        }
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        let dims = &metrics.dimension_accuracies;
        assert!(dims.contains_key("impact"));
        assert!(dims.contains_key("cost"));
        assert!(dims.contains_key("time_hours"));
        assert!(dims.contains_key("lcoe_usd_mwh"));
        assert!(dims.contains_key("payback_years"));
        // lcoe: |50-55|/50 = 10% error → acc ~90%. payback exacto → 100%.
        assert!(
            (dims["lcoe_usd_mwh"] - 90.0).abs() < 1.0,
            "lcoe={}",
            dims["lcoe_usd_mwh"]
        );
        assert!((dims["payback_years"] - 100.0).abs() < 1.0);
        // Triple fields legacy intactos.
        assert!(metrics.cost_estimate_accuracy_pct > 0.0);
    }

    #[test]
    fn legacy_record_without_outcomes_still_works() {
        let engine = PredictionLearningEngine::new();
        engine.record_execution(sample_record());
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        // Solo dims canónicas en el mapa.
        let dims = &metrics.dimension_accuracies;
        assert_eq!(dims.len(), 3);
        assert!(dims.contains_key("impact"));
    }

    #[test]
    fn member_voted_predictions_covers_triple_and_extras() {
        let m = EnsembleMember {
            method_id: "m".to_string(),
            predicted_impact: 0.5,
            predicted_cost: 0.0, // no vota cost
            predicted_time_hours: 3.0,
            confidence: 0.5,
            outcomes: BTreeMap::from([
                ("lcoe_usd_mwh".to_string(), -2.5), // negativo permitido
                ("impact".to_string(), 9.9),        // reservado → filtrado
            ]),
        };
        let votes = m.voted_predictions();
        assert!(votes.contains(&("impact", 0.5)));
        assert!(!votes.iter().any(|(d, _)| *d == "cost"));
        assert!(votes.contains(&("time_hours", 3.0)));
        assert!(votes.contains(&("lcoe_usd_mwh", -2.5)));
        // "impact" en outcomes está reservado → no duplica el voto triple.
        assert_eq!(votes.iter().filter(|(d, _)| *d == "impact").count(), 1);
        assert_eq!(m.prediction_for("lcoe_usd_mwh"), Some(-2.5));
        assert_eq!(m.prediction_for("cost"), None);
    }

    #[test]
    fn unknown_unknowns_detected_for_extra_dims() {
        let engine = PredictionLearningEngine::new();
        let mut record = sample_record();
        record.set_outcome("lcoe_usd_mwh", 50.0, 200.0); // 300% desviación
        engine.record_execution(record);
        let unknowns = engine.get_unknown_unknowns();
        assert!(
            unknowns
                .iter()
                .any(|u| u.error_type == "lcoe_usd_mwh_overflow"),
            "debería detectar overflow en dim extra: {:?}",
            unknowns.iter().map(|u| &u.error_type).collect::<Vec<_>>()
        );
    }

    #[test]
    fn sentinel_records_do_not_drag_legacy_emas() {
        let engine = PredictionLearningEngine::new();
        // Primero un record con outcome real en cost para levantar el EMA.
        let mut good = sample_record();
        good.predicted_cost = 100.0;
        good.actual_cost = 100.0;
        engine.record_execution(good);
        let after_good = engine
            .get_domain_metrics(DomainType::Technology)
            .cost_estimate_accuracy_pct;
        assert!(after_good > 0.0);
        // Sentinelas (pred=0, actual=0) no deben mover el EMA hacia 0.
        for _ in 0..10 {
            let mut sentinel = sample_record();
            sentinel.prediction_id = Uuid::new_v4();
            sentinel.predicted_cost = 0.0;
            sentinel.actual_cost = 0.0;
            sentinel.predicted_time_hours = 0.0;
            sentinel.actual_time_hours = 0.0;
            sentinel.predicted_impact = 0.0;
            sentinel.actual_impact = 0.0;
            engine.record_execution(sentinel);
        }
        let after_sentinels = engine
            .get_domain_metrics(DomainType::Technology)
            .cost_estimate_accuracy_pct;
        assert!(
            (after_sentinels - after_good).abs() < 1e-9,
            "sentinela movió el EMA: {after_good} → {after_sentinels}"
        );
    }

    #[test]
    fn poisoned_oracle_record_clamps_accuracy_to_bounded_range() {
        let engine = PredictionLearningEngine::new();
        // Réplica del record real que producía -8M%: predicted≈0 vs
        // actual=-0.62 (retorno % de oracle Binance).
        let mut record = sample_record();
        record.predicted_impact = 2.2e-6;
        record.actual_impact = -0.62;
        record.predicted_cost = 0.0;
        record.actual_cost = 0.0;
        record.predicted_time_hours = 0.0;
        record.actual_time_hours = 0.0;
        engine.record_execution(record);
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        for pct in [
            metrics.prediction_accuracy_pct,
            metrics.cost_estimate_accuracy_pct,
            metrics.time_estimate_accuracy_pct,
            metrics.impact_estimate_accuracy_pct,
        ] {
            assert!(
                (0.0..=100.0).contains(&pct),
                "accuracy fuera de [0,100]: {pct}"
            );
        }
        assert!(metrics
            .dimension_accuracies
            .values()
            .all(|v| (0.0..=100.0).contains(v)));
    }

    #[test]
    fn total_predictions_made_tracks_executed() {
        let engine = PredictionLearningEngine::new();
        engine.record_execution(sample_record());
        engine.record_execution(sample_record());
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        assert_eq!(metrics.total_predictions_made, 2);
        assert_eq!(metrics.total_predictions_executed, 2);
    }

    #[test]
    fn selfplay_success_is_recomputed_from_prediction_error() {
        let engine = PredictionLearningEngine::new();
        // Réplica del poison real: probe ok (was_successful=true del
        // producer) pero la predicción de tiempo erró ~700%.
        let mut bad = sample_record();
        bad.predicted_impact = 0.0;
        bad.actual_impact = 0.0;
        bad.predicted_cost = 0.0;
        bad.actual_cost = 0.0;
        bad.predicted_time_hours = 8.5e-5;
        bad.actual_time_hours = 1.08e-5;
        bad.was_successful = true;
        bad.features
            .insert("source_stream_code".to_string(), 4.0);
        engine.record_execution(bad);

        let history = engine.get_execution_history();
        assert_eq!(history.len(), 1);
        assert!(
            !history[0].was_successful,
            "selfplay con error ~700% no puede quedar was_successful"
        );
        // confidence 70% vs success=false → calibration gap positivo
        // (sobre-confianza detectada), no el -0.3 del poison anterior.
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        assert!(
            metrics.confidence_calibration > 0.0,
            "calibration={}",
            metrics.confidence_calibration
        );
    }

    #[test]
    fn selfplay_good_prediction_keeps_success() {
        let engine = PredictionLearningEngine::new();
        let mut good = sample_record();
        good.predicted_impact = 0.0;
        good.actual_impact = 0.0;
        good.predicted_cost = 0.0;
        good.actual_cost = 0.0;
        good.predicted_time_hours = 1.0e-4;
        good.actual_time_hours = 1.1e-4; // ~9% error < 25%
        good.was_successful = false; // producer pesimista: se corrige
        good.features
            .insert("source_stream_code".to_string(), 4.0);
        engine.record_execution(good);
        let history = engine.get_execution_history();
        assert!(history[0].was_successful);
    }

    #[test]
    fn non_selfplay_records_keep_producer_semantics() {
        let engine = PredictionLearningEngine::new();
        // Sin source_stream_code (o de otro stream) el was_successful
        // del producer se respeta aunque la predicción sea mala.
        let mut record = sample_record();
        record.predicted_time_hours = 100.0;
        record.actual_time_hours = 1.0;
        record.was_successful = true;
        engine.record_execution(record);
        let history = engine.get_execution_history();
        assert!(history[0].was_successful);
    }

    #[test]
    fn prediction_accuracy_averages_only_voted_core_dims() {
        let engine = PredictionLearningEngine::new();
        // Solo time_hours tiene outcome real (convención selfplay/oracle:
        // par pred/actual en 0 = "no predije esto" → no vota).
        let mut record = sample_record();
        record.predicted_impact = 0.0;
        record.actual_impact = 0.0;
        record.predicted_cost = 0.0;
        record.actual_cost = 0.0;
        record.predicted_time_hours = 4.0;
        record.actual_time_hours = 2.0; // 100% error → acc 0
        engine.record_execution(record);
        let metrics = engine.get_domain_metrics(DomainType::Technology);
        // Con el /3 viejo: (0+0+time_acc)/3. Ahora: solo time_hours votó.
        assert_eq!(
            metrics.prediction_accuracy_pct, metrics.time_estimate_accuracy_pct,
            "accuracy global debe igualar la única dim votada"
        );
        assert_eq!(metrics.dimension_votes.get("time_hours"), Some(&1));
        assert_eq!(metrics.dimension_votes.get("impact"), None);
    }
}
