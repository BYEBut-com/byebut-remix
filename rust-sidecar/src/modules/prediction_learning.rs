//! Prediction Learning Engine - Aprendizaje continuo de predicciones

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use serde::{Deserialize, Serialize};

/// Métricas de accuracy de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionAccuracyMetrics {
    pub prediction_accuracy_pct: f64,
    pub cost_estimate_accuracy_pct: f64,
    pub time_estimate_accuracy_pct: f64,
    pub impact_estimate_accuracy_pct: f64,
    pub confidence_calibration: f64,
    pub total_predictions_made: u64,
    pub total_predictions_executed: u64,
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
}

impl PredictionLearningEngine {
    pub fn new() -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            accuracy_metrics: Arc::new(RwLock::new(PredictionAccuracyMetrics::default())),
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
            1.0 - (record.predicted_time_hours - record.actual_time_hours).abs() / record.predicted_time_hours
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
        metrics.cost_estimate_accuracy_pct = (metrics.cost_estimate_accuracy_pct * (1.0 - alpha)) + (cost_accuracy * 100.0 * alpha);
        metrics.time_estimate_accuracy_pct = (metrics.time_estimate_accuracy_pct * (1.0 - alpha)) + (time_accuracy * 100.0 * alpha);
        metrics.impact_estimate_accuracy_pct = (metrics.impact_estimate_accuracy_pct * (1.0 - alpha)) + (impact_accuracy * 100.0 * alpha);
        
        // Calibración de confianza
        let expected_confidence = if record.was_successful { 1.0 } else { 0.0 };
        let confidence_diff = (record.confidence_pct / 100.0) - expected_confidence;
        metrics.confidence_calibration = (metrics.confidence_calibration * 0.95) + (confidence_diff * 0.05);
        
        // Overall prediction accuracy
        metrics.prediction_accuracy_pct = (
            metrics.cost_estimate_accuracy_pct +
            metrics.time_estimate_accuracy_pct +
            metrics.impact_estimate_accuracy_pct
        ) / 3.0;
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
        self.execution_history.read().unwrap().values().cloned().collect()
    }
}

impl Default for PredictionLearningEngine {
    fn default() -> Self {
        Self::new()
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
}
