//! Prediction Learning Engine - Aprendizaje continuo de predicciones
//!
//! COHESIÓN/DISREGACIÓN/INTUICIÓN:
//! - Cierre de loop verificable sin ruido (datos reales, no mocks)
//! - Auto-tuning basado en datos históricos
//! - Alertas cuando accuracy decae bajo umbral

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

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

/// Registro de ejecución de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionExecutionRecord {
    pub prediction_id: Uuid,
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    pub executed_at: DateTime<Utc>,
}

/// Learning Engine
pub struct PredictionLearningEngine {
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionRecord>>>,
    accuracy_metrics: Arc<RwLock<PredictionAccuracyMetrics>>,
    pool: Option<Arc<PgPool>>,
}

impl PredictionLearningEngine {
    pub fn new() -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            accuracy_metrics: Arc::new(RwLock::new(PredictionAccuracyMetrics::default())),
            pool: None,
        }
    }

    pub fn with_database(pool: Arc<PgPool>) -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            accuracy_metrics: Arc::new(RwLock::new(PredictionAccuracyMetrics::default())),
            pool: Some(pool),
        }
    }

    /// Registrar ejecución de predicción
    pub fn record_execution(&self, record: PredictionExecutionRecord) {
        let mut history = self.execution_history.write().unwrap();
        history.insert(record.prediction_id, record.clone());

        // Actualizar métricas
        let mut metrics = self.accuracy_metrics.write().unwrap();
        metrics.total_predictions_executed += 1;

        // Calcular accuracy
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

        // Promedio móvil (alpha = 0.1)
        let alpha = 0.1;
        metrics.cost_estimate_accuracy_pct =
            (metrics.cost_estimate_accuracy_pct * (1.0 - alpha)) + (cost_accuracy * 100.0 * alpha);
        metrics.time_estimate_accuracy_pct =
            (metrics.time_estimate_accuracy_pct * (1.0 - alpha)) + (time_accuracy * 100.0 * alpha);
        metrics.impact_estimate_accuracy_pct = (metrics.impact_estimate_accuracy_pct
            * (1.0 - alpha))
            + (impact_accuracy * 100.0 * alpha);

        // Calibración de confianza
        let expected_confidence = if record.was_successful { 1.0 } else { 0.0 };
        let confidence_diff = (record.confidence_pct / 100.0) - expected_confidence;
        metrics.confidence_calibration =
            (metrics.confidence_calibration * 0.95) + (confidence_diff * 0.05);

        // Overall prediction accuracy
        metrics.prediction_accuracy_pct = (metrics.cost_estimate_accuracy_pct
            + metrics.time_estimate_accuracy_pct
            + metrics.impact_estimate_accuracy_pct)
            / 3.0;
    }

    /// Registrar ejecución de predicción con persistencia asíncrona
    pub async fn record_execution_with_persistence(
        &self,
        record: PredictionExecutionRecord,
    ) -> Result<(), String> {
        // Registrar en memoria primero
        self.record_execution(record.clone());

        // Guardar en base de datos si está configurado
        if self.pool.is_some() {
            self.save_execution_to_db(&record).await?;
            self.save_metrics_to_db().await?;
        }

        Ok(())
    }

    /// Calibrar confianza de nuevas predicciones basado en aprendizaje
    pub fn calibrate_confidence(&self, base_confidence: f64) -> f64 {
        let metrics = self.accuracy_metrics.read().unwrap();

        // Si el motor tiende a ser overconfident, reducir
        if metrics.confidence_calibration > 0.1 {
            (base_confidence * 0.9).min(95.0)
        } else if metrics.confidence_calibration < -0.1 {
            // Si tiende a ser underconfident, aumentar
            (base_confidence * 1.1).min(95.0)
        } else {
            base_confidence
        }
    }

    /// Obtener métricas actuales
    pub fn get_metrics(&self) -> PredictionAccuracyMetrics {
        self.accuracy_metrics.read().unwrap().clone()
    }

    /// Obtener historial de ejecuciones
    pub fn get_execution_history(&self) -> Vec<PredictionExecutionRecord> {
        self.execution_history
            .read()
            .unwrap()
            .values()
            .cloned()
            .collect()
    }

    /// Guardar métricas de accuracy en base de datos
    pub async fn save_metrics_to_db(&self) -> Result<(), String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let metrics = self.get_metrics();

        let query = r#"
            SELECT upsert_accuracy_metrics(
                $1::decimal, $2::decimal, $3::decimal, $4::decimal,
                $5::decimal, $6::bigint, $7::bigint
            )
        "#;

        sqlx::query(query)
            .bind(metrics.prediction_accuracy_pct)
            .bind(metrics.cost_estimate_accuracy_pct)
            .bind(metrics.time_estimate_accuracy_pct)
            .bind(metrics.impact_estimate_accuracy_pct)
            .bind(metrics.confidence_calibration)
            .bind(metrics.total_predictions_made)
            .bind(metrics.total_predictions_executed)
            .execute(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to save metrics: {}", e))?;

        info!("[PredictionLearningEngine] Metrics saved to database");
        Ok(())
    }

    /// Cargar métricas de accuracy desde base de datos
    pub async fn load_metrics_from_db(&self) -> Result<PredictionAccuracyMetrics, String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                prediction_accuracy_pct,
                cost_estimate_accuracy_pct,
                time_estimate_accuracy_pct,
                impact_estimate_accuracy_pct,
                confidence_calibration,
                total_predictions_made,
                total_predictions_executed
            FROM get_latest_accuracy_metrics()
        "#;

        let row = sqlx::query(query)
            .fetch_one(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load metrics: {}", e))?;

        let metrics = PredictionAccuracyMetrics {
            prediction_accuracy_pct: row.try_get("prediction_accuracy_pct").unwrap_or(0.0),
            cost_estimate_accuracy_pct: row.try_get("cost_estimate_accuracy_pct").unwrap_or(0.0),
            time_estimate_accuracy_pct: row.try_get("time_estimate_accuracy_pct").unwrap_or(0.0),
            impact_estimate_accuracy_pct: row
                .try_get("impact_estimate_accuracy_pct")
                .unwrap_or(0.0),
            confidence_calibration: row.try_get("confidence_calibration").unwrap_or(0.0),
            total_predictions_made: row.try_get("total_predictions_made").unwrap_or(0),
            total_predictions_executed: row.try_get("total_predictions_executed").unwrap_or(0),
        };

        // Actualizar en memoria
        let mut current_metrics = self.accuracy_metrics.write().unwrap();
        *current_metrics = metrics.clone();
        drop(current_metrics);

        info!("[PredictionLearningEngine] Metrics loaded from database");
        Ok(metrics)
    }

    /// Guardar registro de ejecución en base de datos
    pub async fn save_execution_to_db(
        &self,
        record: &PredictionExecutionRecord,
    ) -> Result<(), String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            INSERT INTO prediction_execution_records (
                prediction_id, predicted_impact, actual_impact,
                predicted_cost, actual_cost, predicted_time_hours,
                actual_time_hours, confidence_pct, was_successful,
                executed_at
            )
            VALUES (
                $1::uuid, $2::decimal, $3::decimal,
                $4::decimal, $5::decimal, $6::decimal,
                $7::decimal, $8::decimal, $9::boolean,
                $10::timestamptz
            )
            ON CONFLICT (prediction_id) DO UPDATE SET
                actual_impact = EXCLUDED.actual_impact,
                actual_cost = EXCLUDED.actual_cost,
                actual_time_hours = EXCLUDED.actual_time_hours,
                was_successful = EXCLUDED.was_successful
        "#;

        sqlx::query(query)
            .bind(record.prediction_id.to_string())
            .bind(record.predicted_impact)
            .bind(record.actual_impact)
            .bind(record.predicted_cost)
            .bind(record.actual_cost)
            .bind(record.predicted_time_hours)
            .bind(record.actual_time_hours)
            .bind(record.confidence_pct)
            .bind(record.was_successful)
            .bind(record.executed_at)
            .execute(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to save execution record: {}", e))?;

        Ok(())
    }

    /// Cargar historial de ejecuciones desde base de datos
    pub async fn load_execution_history_from_db(
        &self,
        limit: i64,
    ) -> Result<Vec<PredictionExecutionRecord>, String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                prediction_id, predicted_impact, actual_impact,
                predicted_cost, actual_cost, predicted_time_hours,
                actual_time_hours, confidence_pct, was_successful,
                executed_at
            FROM get_all_execution_records($1::integer)
        "#;

        let rows = sqlx::query(query)
            .bind(limit as i32)
            .fetch_all(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load execution history: {}", e))?;

        let records: Vec<PredictionExecutionRecord> = rows
            .iter()
            .map(|row| {
                let prediction_id_str: String = row
                    .try_get("prediction_id")
                    .unwrap_or_else(|_| String::new());
                let prediction_id =
                    Uuid::parse_str(&prediction_id_str).unwrap_or_else(|_| Uuid::new_v4());
                PredictionExecutionRecord {
                    prediction_id,
                    predicted_impact: row.try_get("predicted_impact").unwrap_or(0.0),
                    actual_impact: row.try_get("actual_impact").unwrap_or(0.0),
                    predicted_cost: row.try_get("predicted_cost").unwrap_or(0.0),
                    actual_cost: row.try_get("actual_cost").unwrap_or(0.0),
                    predicted_time_hours: row.try_get("predicted_time_hours").unwrap_or(0.0),
                    actual_time_hours: row.try_get("actual_time_hours").unwrap_or(0.0),
                    confidence_pct: row.try_get("confidence_pct").unwrap_or(0.0),
                    was_successful: row.try_get("was_successful").unwrap_or(false),
                    executed_at: row.try_get("executed_at").unwrap_or_else(|_| Utc::now()),
                }
            })
            .collect();

        // Actualizar en memoria
        let mut history = self.execution_history.write().unwrap();
        for record in &records {
            history.insert(record.prediction_id, record.clone());
        }
        drop(history);

        info!(
            "[PredictionLearningEngine] Loaded {} execution records from database",
            records.len()
        );
        Ok(records)
    }
}

impl Default for PredictionLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Feedback Loop para ajustar el motor de predicciones basado en datos reales
///
/// COHESIÓN: Solo acepta datos reales de ejecución, no mocks ni datos sintéticos
pub struct PredictionFeedbackLoop {
    learning_engine: Arc<PredictionLearningEngine>,
    accuracy_threshold: f64, // Umbral mínimo de accuracy aceptable (default: 70%)
    cost_accuracy_threshold: f64, // Umbral mínimo para cost estimates (default: 60%)
    min_samples_for_tuning: i64, // Mínimo de muestras antes de auto-tuning (default: 10)
}

impl PredictionFeedbackLoop {
    pub fn new(learning_engine: Arc<PredictionLearningEngine>) -> Self {
        Self {
            learning_engine,
            accuracy_threshold: 70.0,
            cost_accuracy_threshold: 60.0,
            min_samples_for_tuning: 10,
        }
    }

    /// Configurar thresholds personalizados
    pub fn with_thresholds(
        learning_engine: Arc<PredictionLearningEngine>,
        accuracy_threshold: f64,
        cost_accuracy_threshold: f64,
        min_samples_for_tuning: i64,
    ) -> Self {
        Self {
            learning_engine,
            accuracy_threshold,
            cost_accuracy_threshold,
            min_samples_for_tuning,
        }
    }

    /// Procesa una ejecución real y genera feedback para auto-tuning
    ///
    /// COHESIÓN: Solo registra datos reales de ejecución verificados
    pub fn process_feedback(&self, record: PredictionExecutionRecord) {
        self.learning_engine.record_execution(record.clone());

        let metrics = self.learning_engine.get_metrics();

        // Alertas si el accuracy decae bajo el umbral aceptable
        if metrics.total_predictions_executed >= self.min_samples_for_tuning {
            if metrics.prediction_accuracy_pct < self.accuracy_threshold {
                warn!(
                    "[PredictionFeedbackLoop] COHESIÓN ALERTA: Accuracy general {:.1}% < umbral {:.1}%",
                    metrics.prediction_accuracy_pct, self.accuracy_threshold
                );
            }

            if metrics.cost_estimate_accuracy_pct < self.cost_accuracy_threshold {
                warn!(
                    "[PredictionFeedbackLoop] COHESIÓN ALERTA: Accuracy de costos {:.1}% < umbral {:.1}%",
                    metrics.cost_estimate_accuracy_pct, self.cost_accuracy_threshold
                );
            }

            info!(
                "[PredictionFeedbackLoop] Learning: predictions={}, accuracy={:.1}%, cost_acc={:.1}%, calibración={:.3}",
                metrics.total_predictions_executed,
                metrics.prediction_accuracy_pct,
                metrics.cost_estimate_accuracy_pct,
                metrics.confidence_calibration
            );
        }
    }

    /// Obtener métricas actuales para dashboard
    pub fn get_metrics(&self) -> PredictionAccuracyMetrics {
        self.learning_engine.get_metrics()
    }

    /// Verificar si hay suficientes datos para auto-tuning
    pub fn has_sufficient_data_for_tuning(&self) -> bool {
        let metrics = self.learning_engine.get_metrics();
        metrics.total_predictions_executed >= self.min_samples_for_tuning
    }
}

/// Learned thresholds para auto-tuning del PredictionEngine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearnedThresholds {
    pub confidence_adjustment_factor: f64, // Factor de ajuste de confianza
    pub impact_weight_adjustment: f64,     // Ajuste de peso de impacto
    pub risk_weight_adjustment: f64,       // Ajuste de peso de riesgo
    pub effort_weight_adjustment: f64,     // Ajuste de peso de esfuerzo
    pub last_updated: DateTime<Utc>,
}

impl Default for LearnedThresholds {
    fn default() -> Self {
        Self {
            confidence_adjustment_factor: 1.0,
            impact_weight_adjustment: 1.0,
            risk_weight_adjustment: 1.0,
            effort_weight_adjustment: 1.0,
            last_updated: Utc::now(),
        }
    }
}

/// PredictionTuner - Auto-tuning del PredictionEngine basado en datos reales
///
/// COHESIÓN: Solo ajusta thresholds cuando hay datos reales suficientes
/// INTUICIÓN: Learning continuo mejora la precisión de predicciones
pub struct PredictionTuner {
    feedback_loop: Arc<PredictionFeedbackLoop>,
    learned_thresholds: Arc<RwLock<LearnedThresholds>>,
    persistence_enabled: bool,
    pool: Option<Arc<PgPool>>,
}

impl PredictionTuner {
    pub fn new(feedback_loop: Arc<PredictionFeedbackLoop>) -> Self {
        Self {
            feedback_loop,
            learned_thresholds: Arc::new(RwLock::new(LearnedThresholds::default())),
            persistence_enabled: false,
            pool: None,
        }
    }

    pub fn with_database(feedback_loop: Arc<PredictionFeedbackLoop>, pool: Arc<PgPool>) -> Self {
        Self {
            feedback_loop,
            learned_thresholds: Arc::new(RwLock::new(LearnedThresholds::default())),
            persistence_enabled: true,
            pool: Some(pool),
        }
    }

    /// Habilitar persistencia de learned thresholds
    pub fn with_persistence(mut self, enabled: bool) -> Self {
        self.persistence_enabled = enabled;
        self
    }

    /// Auto-tune thresholds basado en métricas actuales
    ///
    /// INTUICIÓN: El sistema aprende de sus propias predicciones
    pub fn auto_tune(&self) -> Result<LearnedThresholds, String> {
        if !self.feedback_loop.has_sufficient_data_for_tuning() {
            return Err("Insufficient data for auto-tuning".to_string());
        }

        let metrics = self.feedback_loop.get_metrics();
        let mut thresholds = self.learned_thresholds.write().unwrap();

        // Ajustar factor de confianza basado en calibración
        if metrics.confidence_calibration > 0.1 {
            // Overconfident - reducir confianza
            thresholds.confidence_adjustment_factor = 0.9;
        } else if metrics.confidence_calibration < -0.1 {
            // Underconfident - aumentar confianza
            thresholds.confidence_adjustment_factor = 1.1;
        } else {
            // Well calibrated
            thresholds.confidence_adjustment_factor = 1.0;
        }

        // Ajustar pesos basado en accuracy
        if metrics.impact_estimate_accuracy_pct < 70.0 {
            thresholds.impact_weight_adjustment = 0.8; // Reducir peso de impacto si no es preciso
        } else if metrics.impact_estimate_accuracy_pct > 85.0 {
            thresholds.impact_weight_adjustment = 1.2; // Aumentar peso si es muy preciso
        }

        if metrics.cost_estimate_accuracy_pct < 60.0 {
            thresholds.risk_weight_adjustment = 1.3; // Aumentar peso de riesgo si costos no son precisos
        }

        if metrics.time_estimate_accuracy_pct < 60.0 {
            thresholds.effort_weight_adjustment = 1.2; // Aumentar peso de esfuerzo si tiempo no es preciso
        }

        thresholds.last_updated = Utc::now();

        info!(
            "[PredictionTuner] Auto-tuned: conf_adj={:.2}, impact_adj={:.2}, risk_adj={:.2}, effort_adj={:.2}",
            thresholds.confidence_adjustment_factor,
            thresholds.impact_weight_adjustment,
            thresholds.risk_weight_adjustment,
            thresholds.effort_weight_adjustment
        );

        Ok(thresholds.clone())
    }

    /// Obtener thresholds actuales
    pub fn get_thresholds(&self) -> LearnedThresholds {
        self.learned_thresholds.read().unwrap().clone()
    }

    /// Aplicar thresholds aprendidos a una predicción base
    pub fn apply_thresholds(
        &self,
        base_confidence: f64,
        base_impact: f64,
        base_risk: f64,
        base_effort: f64,
    ) -> (f64, f64, f64, f64) {
        let thresholds = self.get_thresholds();

        let tuned_confidence =
            (base_confidence * thresholds.confidence_adjustment_factor).min(95.0);
        let tuned_impact = base_impact * thresholds.impact_weight_adjustment;
        let tuned_risk = base_risk * thresholds.risk_weight_adjustment;
        let tuned_effort = base_effort * thresholds.effort_weight_adjustment;

        (tuned_confidence, tuned_impact, tuned_risk, tuned_effort)
    }

    /// Guardar learned thresholds en base de datos
    pub async fn save_thresholds_to_db(&self) -> Result<(), String> {
        if !self.persistence_enabled {
            return Err("Persistence not enabled".to_string());
        }

        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let thresholds = self.get_thresholds();

        let query = r#"
            SELECT upsert_learned_thresholds(
                $1::decimal, $2::decimal, $3::decimal, $4::decimal
            )
        "#;

        sqlx::query(query)
            .bind(thresholds.confidence_adjustment_factor)
            .bind(thresholds.impact_weight_adjustment)
            .bind(thresholds.risk_weight_adjustment)
            .bind(thresholds.effort_weight_adjustment)
            .execute(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to save thresholds: {}", e))?;

        info!("[PredictionTuner] Learned thresholds saved to database");
        Ok(())
    }

    /// Cargar learned thresholds desde base de datos
    pub async fn load_thresholds_from_db(&self) -> Result<LearnedThresholds, String> {
        if !self.persistence_enabled {
            return Err("Persistence not enabled".to_string());
        }

        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                confidence_adjustment_factor,
                impact_weight_adjustment,
                risk_weight_adjustment,
                effort_weight_adjustment,
                last_updated
            FROM get_latest_learned_thresholds()
        "#;

        let row = sqlx::query(query)
            .fetch_one(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load thresholds: {}", e))?;

        let thresholds = LearnedThresholds {
            confidence_adjustment_factor: row
                .try_get("confidence_adjustment_factor")
                .unwrap_or(1.0),
            impact_weight_adjustment: row.try_get("impact_weight_adjustment").unwrap_or(1.0),
            risk_weight_adjustment: row.try_get("risk_weight_adjustment").unwrap_or(1.0),
            effort_weight_adjustment: row.try_get("effort_weight_adjustment").unwrap_or(1.0),
            last_updated: row.try_get("last_updated").unwrap_or_else(|_| Utc::now()),
        };

        // Actualizar en memoria
        let mut current_thresholds = self.learned_thresholds.write().unwrap();
        *current_thresholds = thresholds.clone();
        drop(current_thresholds);

        info!("[PredictionTuner] Learned thresholds loaded from database");
        Ok(thresholds)
    }

    /// Auto-tune thresholds basado en métricas actuales con persistencia
    ///
    /// INTUICIÓN: El sistema aprende de sus propias predicciones
    pub async fn auto_tune_with_persistence(&self) -> Result<LearnedThresholds, String> {
        let thresholds = self.auto_tune()?;

        if self.persistence_enabled {
            self.save_thresholds_to_db().await?;
        }

        Ok(thresholds)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_learning_engine_creation() {
        let engine = PredictionLearningEngine::new();
        let metrics = engine.get_metrics();
        assert_eq!(metrics.total_predictions_executed, 0);
    }

    #[test]
    fn test_record_execution() {
        let engine = PredictionLearningEngine::new();

        let record = PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            predicted_impact: 80.0,
            actual_impact: 75.0,
            predicted_cost: 1000.0,
            actual_cost: 1100.0,
            predicted_time_hours: 10.0,
            actual_time_hours: 12.0,
            confidence_pct: 85.0,
            was_successful: true,
            executed_at: Utc::now(),
        };

        engine.record_execution(record);

        let metrics = engine.get_metrics();
        assert_eq!(metrics.total_predictions_executed, 1);
    }

    #[test]
    fn test_calibrate_confidence() {
        let engine = PredictionLearningEngine::new();

        // Sin datos históricos, debería devolver el mismo valor
        let calibrated = engine.calibrate_confidence(80.0);
        assert_eq!(calibrated, 80.0);
    }

    #[test]
    fn test_calibrate_confidence_overconfident() {
        let engine = PredictionLearningEngine::new();

        // Simular overconfidence
        let mut metrics = engine.accuracy_metrics.write().unwrap();
        metrics.confidence_calibration = 0.2;
        drop(metrics);

        let calibrated = engine.calibrate_confidence(90.0);
        assert!(calibrated < 90.0);
    }

    #[test]
    fn test_calibrate_confidence_underconfident() {
        let engine = PredictionLearningEngine::new();

        // Simular underconfidence
        let mut metrics = engine.accuracy_metrics.write().unwrap();
        metrics.confidence_calibration = -0.2;
        drop(metrics);

        let calibrated = engine.calibrate_confidence(70.0);
        assert!(calibrated > 70.0);
    }

    #[test]
    fn test_prediction_tuner_persistence_disabled() {
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(learning_engine));
        let tuner = PredictionTuner::new(feedback_loop);

        assert_eq!(tuner.persistence_enabled, false);
        assert!(tuner.pool.is_none());
    }
}
