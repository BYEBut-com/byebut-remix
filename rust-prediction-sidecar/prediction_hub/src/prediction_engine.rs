//! Prediction Engine - Motor de predicciones con LRU cache y DashMap
//! Migrado desde rust-prediction-sidecar/src/prediction_modules/prediction_engine.rs

use crate::prediction_types::*;
use chrono::Utc;
use dashmap::DashMap;
use lru::LruCache;
use std::num::NonZeroUsize;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

/// Tamaño del LRU cache (predicciones recientes)
const LRU_CACHE_SIZE: usize = 512;
/// TTL por defecto de una predicción cacheada (5 minutos)
const DEFAULT_TTL_SECS: u64 = 300;

/// Prediction Engine con LRU cache + DashMap para concurrencia sin bloqueos globales
pub struct PredictionEngine {
    /// DashMap permite writes concurrentes sin RwLock global
    predictions: Arc<DashMap<Uuid, OptimizationPrediction>>,
    batches: Arc<DashMap<Uuid, PredictionBatch>>,
    /// LRU cache de predicciones recientes (envuelto en Mutex para acceso exclusivo)
    lru_cache: Arc<Mutex<LruCache<Uuid, CachedPrediction>>>,
}

impl PredictionEngine {
    pub fn new() -> Self {
        let cache_size = NonZeroUsize::new(LRU_CACHE_SIZE).expect("LRU_CACHE_SIZE > 0");
        Self {
            predictions: Arc::new(DashMap::new()),
            batches: Arc::new(DashMap::new()),
            lru_cache: Arc::new(Mutex::new(LruCache::new(cache_size))),
        }
    }

    /// Generar una predicción desde un request
    pub fn generate_prediction(
        &self,
        request: GeneratePredictionRequest,
    ) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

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
            confidence_pct: 75.0,
            source: request.source,
            implementation_steps: vec![
                "Analyze current state".to_string(),
                "Implement solution".to_string(),
                "Test and validate".to_string(),
                "Deploy to production".to_string(),
            ],
        };

        // Guardar en DashMap
        self.predictions.insert(id, prediction.clone());

        // Guardar en LRU cache
        if let Ok(mut cache) = self.lru_cache.lock() {
            cache.put(
                id,
                CachedPrediction {
                    prediction: prediction.clone(),
                    cached_at: Utc::now(),
                    ttl_secs: DEFAULT_TTL_SECS,
                    hit_count: 0,
                },
            );
        }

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

        let average_confidence = if predictions.is_empty() {
            0.0
        } else {
            total_confidence / predictions.len() as f64
        };

        let batch = PredictionBatch {
            batch_id: Uuid::new_v4(),
            timestamp: Utc::now(),
            predictions: predictions.clone(),
            total_estimated_cost_usd: total_cost,
            total_estimated_time_hours: total_time,
            average_confidence_pct: average_confidence,
        };

        self.batches.insert(batch.batch_id, batch.clone());

        Ok(batch)
    }

    /// Obtener todas las predicciones
    pub fn get_all_predictions(&self) -> Result<Vec<OptimizationPrediction>, String> {
        Ok(self.predictions.iter().map(|e| e.value().clone()).collect())
    }

    /// Obtener una predicción por ID (LRU-first)
    pub fn get_prediction(&self, id: Uuid) -> Option<OptimizationPrediction> {
        // Intentar LRU cache primero
        if let Ok(mut cache) = self.lru_cache.lock() {
            if let Some(cached) = cache.get_mut(&id) {
                // Verificar TTL
                let age = Utc::now()
                    .signed_duration_since(cached.cached_at)
                    .num_seconds() as u64;
                if age < cached.ttl_secs {
                    cached.hit_count += 1;
                    return Some(cached.prediction.clone());
                }
                // TTL expirado: invalidar
                cache.pop(&id);
            }
        }
        // Fallback a DashMap
        self.predictions.get(&id).map(|e| e.value().clone())
    }

    /// Obtener predicciones por categoría
    pub fn get_predictions_by_category(
        &self,
        category: PredictionCategory,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        Ok(self
            .predictions
            .iter()
            .filter(|e| e.value().category == category)
            .map(|e| e.value().clone())
            .collect())
    }

    /// Estadísticas del LRU cache (para el endpoint de métricas)
    pub fn cache_stats(&self) -> serde_json::Value {
        if let Ok(cache) = self.lru_cache.lock() {
            serde_json::json!({
                "lru_capacity": LRU_CACHE_SIZE,
                "lru_len": cache.len(),
                "dashmap_len": self.predictions.len(),
                "batches_len": self.batches.len(),
            })
        } else {
            serde_json::json!({
                "lru_capacity": LRU_CACHE_SIZE,
                "error": "lock poisoned",
            })
        }
    }
}

impl Default for PredictionEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn format_category(category: &PredictionCategory) -> &'static str {
    match category {
        PredictionCategory::Performance => "Performance",
        PredictionCategory::Security => "Security",
        PredictionCategory::Cost => "Cost",
        PredictionCategory::UserExperience => "User Experience",
        PredictionCategory::Scalability => "Scalability",
        PredictionCategory::RevenueGrowth => "Revenue Growth",
        PredictionCategory::CustomerRetention => "Customer Retention",
        PredictionCategory::CarbonFootprint => "Carbon Footprint",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_types::{PredictionCategory, PredictionSource};

    #[test]
    fn engine_generates_and_retrieves_prediction() {
        let engine = PredictionEngine::new();
        let req = GeneratePredictionRequest {
            category: PredictionCategory::Performance,
            description: "Optimize DB queries".to_string(),
            source: PredictionSource::CodeAnalysis,
        };
        let pred = engine
            .generate_prediction(req)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(pred.impact_score, 80.0);
        // Debe estar en LRU cache
        let fetched = engine
            .get_prediction(pred.id)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(fetched.id, pred.id);
    }

    #[test]
    fn engine_batch_generates_multiple_predictions() {
        let engine = PredictionEngine::new();
        let reqs = vec![
            GeneratePredictionRequest {
                category: PredictionCategory::Security,
                description: "Hardened auth".to_string(),
                source: PredictionSource::Manual,
            },
            GeneratePredictionRequest {
                category: PredictionCategory::Cost,
                description: "Reduce cloud spend".to_string(),
                source: PredictionSource::TrendAnalysis,
            },
        ];
        let batch = engine
            .generate_batch(reqs)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(batch.predictions.len(), 2);
        assert!(batch.average_confidence_pct > 0.0);
    }

    #[test]
    fn cache_stats_returns_valid_json() {
        let engine = PredictionEngine::new();
        let stats = engine.cache_stats();
        assert_eq!(stats["lru_capacity"], LRU_CACHE_SIZE);
        assert_eq!(stats["lru_len"], 0);
    }
}
