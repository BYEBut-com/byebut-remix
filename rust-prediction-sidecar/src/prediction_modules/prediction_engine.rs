//! Prediction Engine - Motor de predicciones simplificado para MVP

use crate::prediction_modules::prediction_types::*;
use chrono::Utc;
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Prediction Engine - Motor general de predicciones
pub struct PredictionEngine {
    predictions: Arc<RwLock<HashMap<Uuid, OptimizationPrediction>>>,
    batches: Arc<RwLock<HashMap<Uuid, PredictionBatch>>>,
}

impl PredictionEngine {
    pub fn new() -> Self {
        Self {
            predictions: Arc::new(RwLock::new(HashMap::new())),
            batches: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Generar una predicción desde un request
    pub fn generate_prediction(
        &self,
        request: GeneratePredictionRequest,
    ) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        // Calcular scores basados en la categoría (MVP)
        let (impact_score, risk_score, effort_score) = match request.category {
            PredictionCategory::Security => (90.0, 40.0, 60.0),
            PredictionCategory::Performance => (80.0, 30.0, 50.0),
            PredictionCategory::Cost => (70.0, 20.0, 40.0),
            PredictionCategory::Scalability => (85.0, 35.0, 55.0),
            PredictionCategory::CarbonFootprint => (75.0, 25.0, 45.0),
            _ => (60.0, 30.0, 50.0),
        };

        let priority_score = (impact_score * 0.5) - (risk_score * 0.3) - (effort_score * 0.1);
        let estimated_cost_usd = effort_score * 100.0;
        let estimated_time_hours = effort_score * 0.5;
        let roi_months = if estimated_cost_usd > 0.0 {
            (impact_score * 0.1) / (estimated_cost_usd / 1000.0)
        } else {
            0.0
        };
        let confidence_pct = 75.0;

        let prediction = OptimizationPrediction {
            id,
            timestamp,
            title: format!("{} Optimization", format_category(&request.category)),
            description: request.description,
            category: request.category,
            impact_score,
            risk_score,
            effort_score,
            priority_score,
            estimated_cost_usd,
            estimated_time_hours,
            roi_months,
            confidence_pct,
            source: request.source,
            implementation_steps: vec![
                "Analyze current state".to_string(),
                "Implement solution".to_string(),
                "Test and validate".to_string(),
                "Deploy to production".to_string(),
            ],
            validation_status:
                crate::prediction_modules::validation::ValidationStatus::InsufficientData,
            data_sources: vec![],
            methodology: None,
            confidence_interval: None,
            error_margin: None,
            assumptions: vec![],
        };

        // Guardar predicción
        let mut preds = self
            .predictions
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        preds.insert(id, prediction.clone());

        Ok(prediction)
    }

    /// Generar múltiples predicciones
    pub fn generate_batch(
        &self,
        requests: Vec<GeneratePredictionRequest>,
    ) -> Result<PredictionBatch, String> {
        let mut predictions = Vec::with_capacity(requests.len());
        let mut total_cost = 0.0;
        let mut total_time = 0.0;
        let mut total_confidence = 0.0;

        for request in requests {
            let prediction = self.generate_prediction(request)?;
            total_cost += prediction.estimated_cost_usd;
            total_time += prediction.estimated_time_hours;
            total_confidence += prediction.confidence_pct;
            predictions.push(prediction);
        }

        let batch_id = Uuid::new_v4();
        let average_confidence = if predictions.is_empty() {
            0.0
        } else {
            total_confidence / predictions.len() as f64
        };

        let batch = PredictionBatch {
            batch_id,
            timestamp: Utc::now(),
            predictions: predictions.clone(),
            total_estimated_cost_usd: total_cost,
            total_estimated_time_hours: total_time,
            average_confidence_pct: average_confidence,
        };

        // Guardar batch
        let mut batches = self
            .batches
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        batches.insert(batch_id, batch.clone());

        Ok(batch)
    }

    /// Obtener todas las predicciones
    pub fn get_all_predictions(&self) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self
            .predictions
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(preds.values().cloned().collect())
    }

    /// Obtener una predicción por ID
    pub fn get_prediction(&self, id: Uuid) -> Option<OptimizationPrediction> {
        let preds = self.predictions.read().ok()?;
        preds.get(&id).cloned()
    }

    /// Obtener predicciones por categoría
    pub fn get_predictions_by_category(
        &self,
        category: PredictionCategory,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self
            .predictions
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(preds
            .values()
            .filter(|p| p.category == category)
            .cloned()
            .collect())
    }
}

impl Default for PredictionEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn format_category(category: &PredictionCategory) -> String {
    match category {
        PredictionCategory::Performance => "Performance".to_string(),
        PredictionCategory::Security => "Security".to_string(),
        PredictionCategory::Cost => "Cost".to_string(),
        PredictionCategory::UserExperience => "User Experience".to_string(),
        PredictionCategory::Scalability => "Scalability".to_string(),
        PredictionCategory::RevenueGrowth => "Revenue Growth".to_string(),
        PredictionCategory::CustomerRetention => "Customer Retention".to_string(),
        PredictionCategory::CarbonFootprint => "Carbon Footprint".to_string(),
        other => format!("{:?}", other),
    }
}
