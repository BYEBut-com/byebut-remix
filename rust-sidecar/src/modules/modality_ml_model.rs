//! Modality ML Model - Modelo ML para decisiones óptimas de modalidad
//!
//! Este módulo implementa un modelo ML simple usando Candle para optimizar
//! las decisiones de modalidad basado en datos históricos (Fase 5).

use crate::modules::neural_learning_types::{LearningContext, LearningDomain, Modality};
use std::collections::HashMap;
use tracing::debug;

/// Características para el modelo ML
#[derive(Debug, Clone)]
pub struct ModalityFeatures {
    pub urgency: f64,
    pub complexity: f64,
    pub cost_sensitivity: f64,
    pub domain_encoded: f64, // One-hot encoding del dominio
    pub has_error: f64,
    pub has_code_snippet: f64,
    pub is_roadmap: f64,
}

/// Predicción del modelo ML
#[derive(Debug, Clone)]
pub struct ModalityPrediction {
    pub modality: Modality,
    pub confidence: f64,
    pub expected_latency_ms: f64,
    pub expected_cost: f64,
}

/// Modelo ML para decisiones de modalidad
pub struct ModalityMLModel {
    // Fase 5: Integrar modelo Candle real
    // Por ahora, usar un modelo heurístico basado en pesos aprendidos
    weights: HashMap<String, f64>,
    is_trained: bool,
}

impl ModalityMLModel {
    /// Crear un nuevo modelo ML
    pub fn new() -> Self {
        let mut weights = HashMap::new();

        // Pesos iniciales (serán aprendidos con datos)
        weights.insert("urgency_weight".to_string(), 0.4);
        weights.insert("complexity_weight".to_string(), 0.3);
        weights.insert("cost_weight".to_string(), 0.3);

        Self {
            weights,
            is_trained: false,
        }
    }

    /// Entrenar el modelo con datos históricos
    pub fn train(&mut self, training_data: Vec<TrainingSample>) {
        debug!(
            "[ModalityMLModel] Training with {} samples",
            training_data.len()
        );

        // Fase 5: Implementar entrenamiento real con Candle
        // Por ahora, ajustar pesos basado en accuracy

        let mut correct_predictions = 0;
        let total_predictions = training_data.len();

        for sample in &training_data {
            let prediction = self.predict_features(&sample.features);
            if prediction.modality == sample.actual_modality {
                correct_predictions += 1;
            }
        }

        let accuracy = correct_predictions as f64 / total_predictions as f64;

        debug!("[ModalityMLModel] Training accuracy: {:.2}", accuracy);

        // Ajustar pesos simple
        if accuracy < 0.7 {
            // Si accuracy baja, ajustar pesos
            if let Some(w) = self.weights.get_mut("urgency_weight") {
                *w *= 1.1;
            }
            if let Some(w) = self.weights.get_mut("complexity_weight") {
                *w *= 1.05;
            }
            if let Some(w) = self.weights.get_mut("cost_weight") {
                *w *= 1.05;
            }
        }

        self.is_trained = true;
    }

    /// Predecir modalidad basado en características
    pub fn predict(
        &self,
        request: &crate::modules::neural_learning_types::LearningRequest,
    ) -> ModalityPrediction {
        let features = self.extract_features(request);
        self.predict_features(&features)
    }

    /// Predecir basado en características
    fn predict_features(&self, features: &ModalityFeatures) -> ModalityPrediction {
        let urgency_weight = *self.weights.get("urgency_weight").unwrap_or(&0.4);
        let complexity_weight = *self.weights.get("complexity_weight").unwrap_or(&0.3);
        let cost_weight = *self.weights.get("cost_weight").unwrap_or(&0.3);

        // Calcular score para cada modalidad
        let websocket_score = features.urgency * urgency_weight * 2.0;
        let http_score =
            (features.urgency * urgency_weight + features.complexity * complexity_weight) * 1.5;
        let queue_score = features.cost_sensitivity * cost_weight * 2.0;
        let local_score = features.cost_sensitivity * cost_weight * 1.8;

        // Seleccionar modalidad con mayor score
        let scores = vec![
            (Modality::WebSocket, websocket_score),
            (Modality::Http, http_score),
            (Modality::Queue, queue_score),
            (Modality::LocalScraper, local_score),
        ];

        let (modality, score) = scores
            .into_iter()
            .max_by(|a, b| a.1.total_cmp(&b.1))
            .unwrap_or((Modality::Http, 0.0));

        let confidence = (score / 2.0).min(1.0);

        // Estimar latency y costo
        let (expected_latency_ms, expected_cost) = match modality {
            Modality::WebSocket => (500.0, 0.0),
            Modality::Http => (1000.0, 0.002),
            Modality::Queue => (5000.0, 0.001),
            Modality::LocalScraper => (200.0, 0.0),
        };

        ModalityPrediction {
            modality,
            confidence,
            expected_latency_ms,
            expected_cost,
        }
    }

    /// Extraer características de una request
    fn extract_features(
        &self,
        request: &crate::modules::neural_learning_types::LearningRequest,
    ) -> ModalityFeatures {
        let urgency = request.urgency.score();
        let complexity = self.calculate_complexity(&request.context);
        let cost_sensitivity = self.calculate_cost_sensitivity(request.domain);
        let domain_encoded = self.encode_domain(request.domain);
        let has_error = if request.context.error_message.is_some() {
            1.0
        } else {
            0.0
        };
        let has_code_snippet = if request.context.code_snippet.is_some() {
            1.0
        } else {
            0.0
        };
        let is_roadmap = if request.context.roadmap_id.is_some() {
            1.0
        } else {
            0.0
        };

        ModalityFeatures {
            urgency,
            complexity,
            cost_sensitivity,
            domain_encoded,
            has_error,
            has_code_snippet,
            is_roadmap,
        }
    }

    /// Calcular complejidad
    fn calculate_complexity(&self, context: &LearningContext) -> f64 {
        let mut complexity: f64 = 0.0;

        if context.code_snippet.is_some() {
            complexity += 0.25;
        }
        if context.error_message.is_some() {
            complexity += 0.2;
        }
        if context.roadmap_id.is_some() {
            complexity += 0.2;
        }
        if !context.metrics.is_empty() {
            complexity += 0.15;
        }

        complexity.min(1.0)
    }

    /// Calcular sensibilidad al costo
    fn calculate_cost_sensitivity(&self, domain: LearningDomain) -> f64 {
        match domain {
            LearningDomain::RoadmapBlockchain => 0.3,
            LearningDomain::RoadmapCO2 | LearningDomain::RoadmapEcosystem => 0.7,
            LearningDomain::CodebasePatterns => 0.9,
            _ => 0.6,
        }
    }

    /// Codificar dominio (one-hot simple)
    fn encode_domain(&self, domain: LearningDomain) -> f64 {
        match domain {
            LearningDomain::RoadmapBlockchain => 0.1,
            LearningDomain::RoadmapCO2 => 0.2,
            LearningDomain::RoadmapEcosystem => 0.3,
            LearningDomain::CodebasePatterns => 0.4,
            LearningDomain::TechnicalKnowledge => 0.5,
            _ => 0.6,
        }
    }

    /// Verificar si el modelo está entrenado
    pub fn is_trained(&self) -> bool {
        self.is_trained
    }
}

/// Sample de entrenamiento
#[derive(Debug, Clone)]
pub struct TrainingSample {
    pub features: ModalityFeatures,
    pub actual_modality: Modality,
    pub actual_latency_ms: u64,
    pub actual_cost: f64,
}

impl Default for ModalityMLModel {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::neural_learning_types::LearningRequest;

    #[test]
    fn test_model_creation() {
        let model = ModalityMLModel::new();
        assert!(!model.is_trained());
    }

    #[test]
    fn test_training() {
        let mut model = ModalityMLModel::new();

        let training_data = vec![TrainingSample {
            features: ModalityFeatures {
                urgency: 0.9,
                complexity: 0.5,
                cost_sensitivity: 0.3,
                domain_encoded: 0.1,
                has_error: 0.0,
                has_code_snippet: 1.0,
                is_roadmap: 1.0,
            },
            actual_modality: Modality::WebSocket,
            actual_latency_ms: 500,
            actual_cost: 0.0,
        }];

        model.train(training_data);
        assert!(model.is_trained());
    }

    #[test]
    fn test_prediction() {
        let model = ModalityMLModel::new();

        let request = LearningRequest::new(LearningDomain::RoadmapBlockchain, "Test".to_string());

        let prediction = model.predict(&request);
        assert!(prediction.confidence > 0.0);
    }
}
