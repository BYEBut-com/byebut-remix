//! Prediction Learning Engine — migrado desde
//! `rust-sidecar/src/modules/unified_prediction_engine.rs` (líneas ~2663-3092).
//!
//! Feedback loop de predicciones: accuracy metrics por dominio (DomainType),
//! calibración dinámica de confianza (`calibrate_confidence`), alpha dinámico.

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::EnsembleForecaster;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tracing::{debug, warn};
use uuid::Uuid;

// ============================================================================
// PREDICTION LEARNING ENGINE
// ============================================================================

/// Métricas de accuracy de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionAccuracyMetrics {
    pub prediction_accuracy_pct: f64,
    pub cost_estimate_accuracy_pct: f64,
    pub time_estimate_accuracy_pct: f64,
    pub impact_estimate_accuracy_pct: f64,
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

/// Learning Engine
pub struct PredictionLearningEngine {
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionRecord>>>,
    accuracy_metrics: Arc<RwLock<HashMap<DomainType, PredictionAccuracyMetrics>>>,
    unknown_unknowns: Arc<RwLock<Vec<UnknownUnknownRecord>>>,
    /// Path JSONL append-only donde se persisten los execution records.
    /// None = solo memoria (tests, engines efímeros).
    store_path: Option<PathBuf>,
    /// Ensemble forecaster opcional: cada `record_execution` con
    /// `ensemble_members` actualiza sus pesos por (dominio, método).
    ensemble_forecaster: Option<Arc<EnsembleForecaster>>,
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
            accuracy_metrics: Arc::new(RwLock::new(HashMap::new())),
            unknown_unknowns: Arc::new(RwLock::new(Vec::new())),
            store_path: None,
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
    pub fn load_persisted(&self) -> usize {
        let Some(path) = &self.store_path else {
            return 0;
        };
        let Ok(content) = std::fs::read_to_string(path) else {
            return 0;
        };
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

    fn ingest(&self, record: PredictionExecutionRecord, persist: bool) {
        {
            let mut history = self.execution_history.write().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            history.insert(record.prediction_id, record.clone());
        }

        let domain = record.domain;
        let mut metrics_map = self
            .accuracy_metrics
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let metrics = metrics_map
            .entry(domain)
            .or_insert_with(PredictionAccuracyMetrics::default);
        metrics.total_predictions_executed += 1;

        let cost_accuracy = if record.predicted_cost > 0.0 {
            1.0 - (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost
        } else {
            0.0
        };

        let time_accuracy = if record.predicted_time_hours > 0.0 {
            1.0 - (record.predicted_time_hours - record.actual_time_hours).abs()
                / record.predicted_time_hours
        } else {
            0.0
        };

        let impact_accuracy = if record.predicted_impact > 0.0 {
            1.0 - (record.predicted_impact - record.actual_impact).abs() / record.predicted_impact
        } else {
            0.0
        };

        let alpha = self.calculate_dynamic_alpha(domain);
        metrics.cost_estimate_accuracy_pct =
            (metrics.cost_estimate_accuracy_pct * (1.0 - alpha)) + (cost_accuracy * 100.0 * alpha);
        metrics.time_estimate_accuracy_pct =
            (metrics.time_estimate_accuracy_pct * (1.0 - alpha)) + (time_accuracy * 100.0 * alpha);
        metrics.impact_estimate_accuracy_pct = (metrics.impact_estimate_accuracy_pct
            * (1.0 - alpha))
            + (impact_accuracy * 100.0 * alpha);

        let expected_confidence = if record.was_successful { 1.0 } else { 0.0 };
        let confidence_diff = (record.confidence_pct / 100.0) - expected_confidence;
        metrics.confidence_calibration =
            (metrics.confidence_calibration * 0.95) + (confidence_diff * 0.05);

        metrics.prediction_accuracy_pct = (metrics.cost_estimate_accuracy_pct
            + metrics.time_estimate_accuracy_pct
            + metrics.impact_estimate_accuracy_pct)
            / 3.0;

        self.detect_unknown_unknowns(&record);

        // Hedge update del ensemble: los miembros del record compiten por
        // accuracy real — el mejor método gana peso en su dominio.
        if let Some(forecaster) = &self.ensemble_forecaster {
            forecaster.update_from_record(&record);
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

    fn calculate_dynamic_alpha(&self, domain: DomainType) -> f64 {
        let history = self
            .execution_history
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let domain_records: Vec<_> = history.values().filter(|r| r.domain == domain).collect();

        if domain_records.len() < 5 {
            return 0.1;
        }

        let recent_records: Vec<_> = domain_records.iter().rev().take(20).collect();

        let mut cost_errors: Vec<f64> = Vec::new();
        let mut time_errors: Vec<f64> = Vec::new();
        let mut impact_errors: Vec<f64> = Vec::new();

        for record in recent_records {
            if record.predicted_cost > 0.0 {
                let error =
                    (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost;
                cost_errors.push(error);
            }
            if record.predicted_time_hours > 0.0 {
                let error = (record.predicted_time_hours - record.actual_time_hours).abs()
                    / record.predicted_time_hours;
                time_errors.push(error);
            }
            if record.predicted_impact > 0.0 {
                let error = (record.predicted_impact - record.actual_impact).abs()
                    / record.predicted_impact;
                impact_errors.push(error);
            }
        }

        let variance = self.calculate_variance(&cost_errors, &time_errors, &impact_errors);

        let alpha = if variance < 0.1 {
            0.2
        } else if variance < 0.3 {
            0.1
        } else {
            0.05
        };

        alpha
    }

    fn calculate_variance(
        &self,
        cost_errors: &[f64],
        time_errors: &[f64],
        impact_errors: &[f64],
    ) -> f64 {
        let all_errors: Vec<f64> = cost_errors
            .iter()
            .chain(time_errors.iter())
            .chain(impact_errors.iter())
            .cloned()
            .collect();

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

        if record.predicted_cost > 0.0 {
            let cost_deviation =
                (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost;
            if cost_deviation > threshold {
                let error_type = if record.actual_cost > record.predicted_cost {
                    "cost_overflow"
                } else {
                    "cost_underestimate"
                };

                let unknown_unknown = UnknownUnknownRecord {
                    id: Uuid::new_v4(),
                    prediction_id: record.prediction_id,
                    domain: record.domain,
                    error_type: error_type.to_string(),
                    predicted_value: record.predicted_cost,
                    actual_value: record.actual_cost,
                    deviation_pct: cost_deviation * 100.0,
                    severity: self.calculate_severity(cost_deviation),
                    detected_at: Utc::now(),
                    context: format!(
                        "Cost prediction error: predicted={:.2}, actual={:.2}",
                        record.predicted_cost, record.actual_cost
                    ),
                };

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
                drop(unknowns);

                // debug! (no warn!): esto dispara por CADA execution
                // record con desviación >50% — el predictor está
                // descalibrado y son miles por segundo. A nivel warn
                // inundaba el log (400K+ líneas) y el I/O de logging
                // bloqueaba workers hasta tumbar /health. Los datos
                // siguen accesibles vía get_unknown_unknowns() y las
                // métricas de accuracy.
                debug!(
                    "[UnknownUnknown] Detected cost error: domain={:?}, deviation={:.1}%, severity={}",
                    record.domain, cost_deviation * 100.0, error_type
                );
            }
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
            .total_predictions_executed as i64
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
            }],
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
}
