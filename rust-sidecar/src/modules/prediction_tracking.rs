//! Prediction Tracking System - Sistema de Tracking de Predicciones
//!
//! Este módulo rastrea todas las predicciones, calcula métricas de error,
//! y habilita recalibración continua del sistema de predicciones.
//!
//! Funcionalidades:
//! - Guardar cada predicción con ID único
//! - Registrar valor actual cuando se conozca
//! - Calcular MAE, RMSE, calibration error
//! - Recalibrar si error > 10%
//! - Tracking cross-domain de todos los predictores

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Registro de predicción individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionRecord {
    pub prediction_id: Uuid,
    pub predictor_name: String,
    pub prediction_type: String,
    pub predicted_value: f64,
    pub predicted_confidence: f64,
    pub prediction_timestamp: DateTime<Utc>,
    pub actual_value: Option<f64>,
    pub actual_timestamp: Option<DateTime<Utc>>,
    pub error: Option<f64>,
    pub error_pct: Option<f64>,
    pub is_calibrated: bool,
}

/// Métricas de error por predictor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictorMetrics {
    pub predictor_name: String,
    pub total_predictions: u64,
    pub total_actualized: u64,
    pub mae: f64,  // Mean Absolute Error
    pub rmse: f64, // Root Mean Square Error
    pub mape: f64, // Mean Absolute Percentage Error
    pub calibration_error: f64,
    pub last_updated: DateTime<Utc>,
}

/// Sistema de tracking de predicciones
pub struct PredictionTrackingSystem {
    records: Arc<RwLock<HashMap<Uuid, PredictionRecord>>>,
    metrics: Arc<RwLock<HashMap<String, PredictorMetrics>>>,
    recalibration_threshold: f64, // 10% error threshold
}

impl PredictionTrackingSystem {
    pub fn new() -> Self {
        // Umbral de recalibración como hiperparámetro (efecto Zenón:
        // medir/calibrar demasiado seguido induce ruido; tunable por env).
        // BYEBUT_RECALIBRATION_THRESHOLD = fracción de error (default 0.10).
        let recalibration_threshold = std::env::var("BYEBUT_RECALIBRATION_THRESHOLD")
            .ok()
            .and_then(|v| v.trim().parse::<f64>().ok())
            .filter(|v| *v > 0.0 && *v <= 1.0)
            .unwrap_or(0.10);
        Self {
            records: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            recalibration_threshold,
        }
    }

    /// Registrar una nueva predicción
    pub fn record_prediction(
        &self,
        predictor_name: String,
        prediction_type: String,
        predicted_value: f64,
        predicted_confidence: f64,
    ) -> Uuid {
        let prediction_id = Uuid::new_v4();
        let record = PredictionRecord {
            prediction_id,
            predictor_name: predictor_name.clone(),
            prediction_type,
            predicted_value,
            predicted_confidence,
            prediction_timestamp: Utc::now(),
            actual_value: None,
            actual_timestamp: None,
            error: None,
            error_pct: None,
            is_calibrated: false,
        };

        let mut records = self.records.write().unwrap_or_else(|e| e.into_inner());
        records.insert(prediction_id, record);

        tracing::info!(
            "[PredictionTracking] Recorded prediction {} from {}",
            prediction_id,
            predictor_name
        );

        prediction_id
    }

    /// Actualizar con valor actual (cuando se conozca el resultado)
    pub fn actualize_prediction(
        &self,
        prediction_id: Uuid,
        actual_value: f64,
    ) -> Result<(), String> {
        // Scope del write lock: update_metrics toma records.read() y un
        // RwLock de std no permite read mientras el mismo thread tiene write
        // (deadlock). Hay que liberar el guard ANTES de actualizar métricas.
        let (predictor_name, error_pct, is_calibrated) = {
            let mut records = self.records.write().unwrap_or_else(|e| e.into_inner());

            let record = records
                .get_mut(&prediction_id)
                .ok_or_else(|| format!("Prediction {} not found", prediction_id))?;

            record.actual_value = Some(actual_value);
            record.actual_timestamp = Some(Utc::now());

            let error = (record.predicted_value - actual_value).abs();
            let error_pct = if record.predicted_value != 0.0 {
                error / record.predicted_value.abs() * 100.0
            } else {
                0.0
            };

            record.error = Some(error);
            record.error_pct = Some(error_pct);
            record.is_calibrated = error_pct < self.recalibration_threshold * 100.0;

            (
                record.predictor_name.clone(),
                error_pct,
                record.is_calibrated,
            )
        };

        // Actualizar métricas del predictor (ya sin el write lock tomado)
        self.update_metrics(&predictor_name);

        tracing::info!(
            "[PredictionTracking] Actualized prediction {}: error={:.2}%, calibrated={}",
            prediction_id,
            error_pct,
            is_calibrated
        );

        Ok(())
    }

    /// Calcular métricas de error para un predictor
    fn update_metrics(&self, predictor_name: &str) {
        let records = self.records.read().unwrap_or_else(|e| e.into_inner());

        let predictor_records: Vec<_> = records
            .values()
            .filter(|r| r.predictor_name == predictor_name && r.actual_value.is_some())
            .collect();

        if predictor_records.is_empty() {
            return;
        }

        let total_predictions = predictor_records.len() as u64;
        let total_actualized = predictor_records.len() as u64;

        let errors: Vec<f64> = predictor_records
            .iter()
            .map(|r| r.error.unwrap_or(0.0))
            .collect();

        let mae = errors.iter().sum::<f64>() / errors.len() as f64;

        let squared_errors: Vec<f64> = errors.iter().map(|e| e * e).collect();
        let rmse = (squared_errors.iter().sum::<f64>() / squared_errors.len() as f64).sqrt();

        let error_pcts: Vec<f64> = predictor_records
            .iter()
            .map(|r| r.error_pct.unwrap_or(0.0))
            .collect();

        let mape = error_pcts.iter().sum::<f64>() / error_pcts.len() as f64;

        // Calibration error: diferencia entre confianza promedio y accuracy promedio
        let avg_confidence = predictor_records
            .iter()
            .map(|r| r.predicted_confidence)
            .sum::<f64>()
            / predictor_records.len() as f64;

        let avg_accuracy = predictor_records
            .iter()
            .map(|r| if r.is_calibrated { 1.0 } else { 0.0 })
            .sum::<f64>()
            / predictor_records.len() as f64;

        let calibration_error = (avg_confidence - avg_accuracy).abs();

        let metrics = PredictorMetrics {
            predictor_name: predictor_name.to_string(),
            total_predictions,
            total_actualized,
            mae,
            rmse,
            mape,
            calibration_error,
            last_updated: Utc::now(),
        };

        let mut all_metrics = self.metrics.write().unwrap_or_else(|e| e.into_inner());
        all_metrics.insert(predictor_name.to_string(), metrics);

        tracing::info!(
            "[PredictionTracking] Updated metrics for {}: MAE={:.2}, RMSE={:.2}, MAPE={:.2}%, CalibrationError={:.2}",
            predictor_name,
            mae,
            rmse,
            mape,
            calibration_error
        );
    }

    /// Obtener métricas de un predictor
    pub fn get_metrics(&self, predictor_name: &str) -> Option<PredictorMetrics> {
        let metrics = self.metrics.read().unwrap_or_else(|e| e.into_inner());
        metrics.get(predictor_name).cloned()
    }

    /// Obtener todas las métricas
    pub fn get_all_metrics(&self) -> HashMap<String, PredictorMetrics> {
        let metrics = self.metrics.read().unwrap_or_else(|e| e.into_inner());
        metrics.clone()
    }

    /// Verificar si un predictor necesita recalibración
    pub fn needs_recalibration(&self, predictor_name: &str) -> bool {
        if let Some(metrics) = self.get_metrics(predictor_name) {
            metrics.mape > self.recalibration_threshold * 100.0 || metrics.calibration_error > 0.15
        } else {
            false
        }
    }

    /// Obtener predicciones pendientes de actualización
    pub fn get_pending_actualizations(&self) -> Vec<PredictionRecord> {
        let records = self.records.read().unwrap_or_else(|e| e.into_inner());
        records
            .values()
            .filter(|r| r.actual_value.is_none())
            .cloned()
            .collect()
    }

    /// Limpiar registros antiguos (mantener últimos 10,000)
    pub fn cleanup_old_records(&self) {
        let mut records = self.records.write().unwrap_or_else(|e| e.into_inner());

        if records.len() > 10_000 {
            let mut sorted: Vec<_> = records.iter().collect();
            sorted.sort_by(|a, b| b.1.prediction_timestamp.cmp(&a.1.prediction_timestamp));

            let to_remove: Vec<Uuid> = sorted.iter().skip(10_000).map(|(id, _)| **id).collect();

            for id in to_remove {
                records.remove(&id);
            }

            tracing::info!(
                "[PredictionTracking] Cleaned up old records, remaining: {}",
                records.len()
            );
        }
    }
}

impl Default for PredictionTrackingSystem {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_record_prediction() {
        let tracker = PredictionTrackingSystem::new();
        let id = tracker.record_prediction(
            "test_predictor".to_string(),
            "test_type".to_string(),
            100.0,
            0.95,
        );

        let records = tracker.records.read().unwrap_or_else(|e| e.into_inner());
        assert!(records.contains_key(&id));
    }

    #[test]
    fn test_actualize_prediction() {
        let tracker = PredictionTrackingSystem::new();
        let id = tracker.record_prediction(
            "test_predictor".to_string(),
            "test_type".to_string(),
            100.0,
            0.95,
        );

        let result = tracker.actualize_prediction(id, 105.0);
        assert!(result.is_ok());

        let records = tracker.records.read().unwrap_or_else(|e| e.into_inner());
        let record = records.get(&id).unwrap();
        assert_eq!(record.actual_value, Some(105.0));
        assert_eq!(record.error, Some(5.0));
        assert_eq!(record.error_pct, Some(5.0));
    }

    #[test]
    fn test_metrics_calculation() {
        let tracker = PredictionTrackingSystem::new();

        let id1 = tracker.record_prediction("test".to_string(), "type".to_string(), 100.0, 0.95);
        let id2 = tracker.record_prediction("test".to_string(), "type".to_string(), 200.0, 0.90);

        tracker.actualize_prediction(id1, 105.0).unwrap();
        tracker.actualize_prediction(id2, 190.0).unwrap();

        let metrics = tracker.get_metrics("test");
        assert!(metrics.is_some());

        let metrics = metrics.unwrap();
        assert_eq!(metrics.total_predictions, 2);
        assert_eq!(metrics.total_actualized, 2);
        assert!(metrics.mae > 0.0);
    }

    #[test]
    fn test_recalibration_threshold() {
        let tracker = PredictionTrackingSystem::new();

        let id = tracker.record_prediction("test".to_string(), "type".to_string(), 100.0, 0.95);
        tracker.actualize_prediction(id, 115.0).unwrap(); // 15% error > 10% threshold

        assert!(tracker.needs_recalibration("test"));
    }
}
