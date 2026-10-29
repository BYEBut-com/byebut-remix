//! Prediction Optimizer - Integración con Prediction Engine para optimización
//!
//! Este módulo integra el Prediction Engine existente para optimizar las decisiones
//! de modalidad de aprendizaje, usando predicciones de costo, riesgo y esfuerzo.

use crate::modules::neural_learning_types::{LearningContext, LearningDomain, Modality};
use crate::modules::unified_prediction_engine::OptimizationPrediction;
use std::collections::HashMap;
use std::sync::Arc;
use tracing::debug;

/// Optimizador basado en predicciones
pub struct PredictionOptimizer {
    // Cache de predicciones por dominio
    prediction_cache: Arc<tokio::sync::RwLock<HashMap<String, CachedPrediction>>>,
}

/// Predicción cacheada con timestamp
#[derive(Debug, Clone)]
struct CachedPrediction {
    prediction: OptimizationPrediction,
    cached_at: chrono::DateTime<chrono::Utc>,
    ttl_seconds: u64,
}

impl CachedPrediction {
    fn is_expired(&self) -> bool {
        let now = chrono::Utc::now();
        let elapsed = (now - self.cached_at).num_seconds() as u64;
        elapsed > self.ttl_seconds
    }
}

impl PredictionOptimizer {
    /// Crear un nuevo optimizador
    pub fn new() -> Self {
        Self {
            prediction_cache: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
        }
    }

    /// Calcular costo estimado basado en modalidad y urgencia
    ///
    /// Costos base por modalidad (USD por request):
    /// - WebSocket: $0.005 (conexión persistente, alto overhead)
    /// - HTTP: $0.002 (request-response estándar)
    /// - Queue: $0.001 (batch processing, más eficiente)
    /// - LocalScraper: $0.0 (sin egress, costo cero)
    ///
    /// Multiplicador por urgencia:
    /// - urgencia > 0.8: 1.5x (prioridad alta)
    /// - urgencia > 0.5: 1.0x (normal)
    /// - urgencia <= 0.5: 0.8x (puede esperar)
    fn calculate_estimated_cost(modality: &Modality, urgency: f64) -> f64 {
        let base_cost = match modality {
            Modality::WebSocket => 0.005,
            Modality::Http => 0.002,
            Modality::Queue => 0.001,
            Modality::LocalScraper => 0.0,
        };

        let urgency_multiplier = if urgency > 0.8 {
            1.5
        } else if urgency > 0.5 {
            1.0
        } else {
            0.8
        };

        base_cost * urgency_multiplier
    }

    /// Optimizar decisión de modalidad basado en predicción
    pub async fn optimize_modality(
        &self,
        domain: LearningDomain,
        _context: &LearningContext,
        current_urgency: f64,
    ) -> ModalityDecision {
        debug!(
            "[PredictionOptimizer] Optimizing modality for domain: {:?}",
            domain
        );

        // Fase 1: Simple heuristic basado en dominio
        // Fase 5: Usar predicciones reales del Prediction Engine

        let decision = match domain {
            LearningDomain::RoadmapBlockchain => {
                // Roadmap Blockchain: crítico, usar HTTP o WebSocket
                if current_urgency > 0.8 {
                    ModalityDecision {
                        recommended: Modality::WebSocket,
                        fallback: vec![Modality::Http, Modality::Queue],
                        confidence: 0.9,
                        reasoning: vec![
                            "Roadmap Blockchain es crítico para el producto".to_string(),
                            "Urgencia alta requiere respuesta inmediata".to_string(),
                        ],
                        estimated_cost: Self::calculate_estimated_cost(&Modality::WebSocket, current_urgency),
                        estimated_latency_ms: 500,
                    }
                } else {
                    ModalityDecision {
                        recommended: Modality::Http,
                        fallback: vec![Modality::Queue],
                        confidence: 0.8,
                        reasoning: vec![
                            "Roadmap Blockchain prioridad media".to_string(),
                            "HTTP balancea velocidad y costo".to_string(),
                        ],
                        estimated_cost: Self::calculate_estimated_cost(&Modality::Http, current_urgency),
                        estimated_latency_ms: 1000,
                    }
                }
            }
            LearningDomain::RoadmapCO2 => {
                // Roadmap CO2: puede usar Queue para batch
                ModalityDecision {
                    recommended: Modality::Queue,
                    fallback: vec![Modality::Http],
                    confidence: 0.85,
                    reasoning: vec![
                        "Roadmap CO2 permite procesamiento batch".to_string(),
                        "Queue optimiza costo para learning masivo".to_string(),
                    ],
                    estimated_cost: Self::calculate_estimated_cost(&Modality::Queue, current_urgency),
                    estimated_latency_ms: 5000,
                }
            }
            LearningDomain::RoadmapEcosystem => {
                // Roadmap Ecosystem: similar a CO2
                ModalityDecision {
                    recommended: Modality::Queue,
                    fallback: vec![Modality::Http],
                    confidence: 0.8,
                    reasoning: vec![
                        "Roadmap Ecosystem permite procesamiento batch".to_string(),
                        "Queue optimiza costo para learning masivo".to_string(),
                    ],
                    estimated_cost: Self::calculate_estimated_cost(&Modality::Queue, current_urgency),
                    estimated_latency_ms: 5000,
                }
            }
            LearningDomain::CodebasePatterns => {
                // Codebase patterns: local scraping primero
                ModalityDecision {
                    recommended: Modality::LocalScraper,
                    fallback: vec![Modality::Http],
                    confidence: 0.7,
                    reasoning: vec![
                        "Patrones de código pueden obtenerse localmente".to_string(),
                        "Local scraping reduce egress y costo".to_string(),
                    ],
                    estimated_cost: Self::calculate_estimated_cost(&Modality::LocalScraper, current_urgency),
                    estimated_latency_ms: 200,
                }
            }
            LearningDomain::TechnicalKnowledge => {
                // Technical knowledge: HTTP por defecto
                ModalityDecision {
                    recommended: Modality::Http,
                    fallback: vec![Modality::Queue, Modality::LocalScraper],
                    confidence: 0.75,
                    reasoning: vec![
                        "Conocimiento técnico requiere contexto externo".to_string(),
                        "HTTP balancea velocidad y costo".to_string(),
                    ],
                    estimated_cost: Self::calculate_estimated_cost(&Modality::Http, current_urgency),
                    estimated_latency_ms: 1000,
                }
            }
            _ => {
                // Default: HTTP
                ModalityDecision {
                    recommended: Modality::Http,
                    fallback: vec![Modality::Queue],
                    confidence: 0.6,
                    reasoning: vec!["Dominio genérico, usar HTTP por defecto".to_string()],
                    estimated_cost: Self::calculate_estimated_cost(&Modality::Http, current_urgency),
                    estimated_latency_ms: 1000,
                }
            }
        };

        debug!(
            "[PredictionOptimizer] Optimized decision: recommended={:?}, confidence={:.2}",
            decision.recommended, decision.confidence
        );

        decision
    }

    /// Integrar una predicción del Prediction Engine
    pub async fn integrate_prediction(&self, prediction: OptimizationPrediction) {
        let key = format!("{:?}", prediction.category);

        let cached = CachedPrediction {
            prediction,
            cached_at: chrono::Utc::now(),
            ttl_seconds: 3600, // 1 hora TTL
        };

        self.prediction_cache.write().await.insert(key, cached);

        debug!("[PredictionOptimizer] Integrated prediction into cache");
    }

    /// Obtener predicción cacheada
    pub async fn get_cached_prediction(&self, key: &str) -> Option<OptimizationPrediction> {
        let cache = self.prediction_cache.read().await;

        if let Some(cached) = cache.get(key) {
            if !cached.is_expired() {
                return Some(cached.prediction.clone());
            }
        }

        None
    }

    /// Limpiar cache de predicciones expiradas
    pub async fn cleanup_expired_cache(&self) {
        let mut cache = self.prediction_cache.write().await;

        cache.retain(|_, cached| !cached.is_expired());

        debug!("[PredictionOptimizer] Cleaned expired predictions from cache");
    }
}

/// Decisión de modalidad optimizada
#[derive(Debug, Clone)]
pub struct ModalityDecision {
    pub recommended: Modality,
    pub fallback: Vec<Modality>,
    pub confidence: f64,
    pub reasoning: Vec<String>,
    pub estimated_cost: f64, // USD
    pub estimated_latency_ms: u64,
}

impl Default for PredictionOptimizer {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_optimizer_creation() {
        let optimizer = PredictionOptimizer::new();
        assert!(optimizer.prediction_cache.read().await.is_empty());
    }

    #[tokio::test]
    async fn test_modality_optimization() {
        let optimizer = PredictionOptimizer::new();

        let decision = optimizer
            .optimize_modality(
                LearningDomain::RoadmapBlockchain,
                &LearningContext::default(),
                0.9,
            )
            .await;

        assert_eq!(decision.recommended, Modality::WebSocket);
        assert!(decision.confidence > 0.8);
    }

    #[tokio::test]
    async fn test_prediction_cache() {
        let optimizer = PredictionOptimizer::new();

        let prediction = OptimizationPrediction {
            id: uuid::Uuid::new_v4(),
            timestamp: chrono::Utc::now(),
            title: "Test".to_string(),
            description: "Test".to_string(),
            category: crate::modules::unified_prediction_engine::PredictionCategory::RoadmapExecution,
            impact_score: 80.0,
            risk_score: 20.0,
            effort_score: 50.0,
            priority_score: 75.0,
            estimated_cost_usd: 1000.0,
            estimated_time_hours: 10.0,
            roi_months: 6.0,
            confidence_pct: 85.0,
            source: crate::modules::unified_prediction_engine::PredictionSource::CodeAnalysis,
            implementation_steps: vec![],
        };

        optimizer.integrate_prediction(prediction.clone()).await;

        let cached = optimizer
            .get_cached_prediction("RoadmapExecution")
            .await
            .unwrap();

        assert_eq!(cached.title, "Test");
    }
}
