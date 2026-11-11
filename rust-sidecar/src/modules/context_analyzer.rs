//! Context Analyzer - Motor de análisis de contexto para decisiones adaptativas
//!
//! Este módulo implementa el análisis de contexto para decidir qué modalidad
//! usar, usando análisis de urgencia, complejidad y sensibilidad al costo.

use crate::modules::neural_learning_types::{
    ContextScore, LearningContext, LearningDomain, Modality,
};
use std::collections::HashMap;
use tracing::debug;

/// Analizador de contexto
pub struct ContextAnalyzer {
    // Cache de decisiones por contexto (Fase 5: ML model)
    decision_cache: HashMap<String, CachedDecision>,
}

/// Decisión cacheada
#[derive(Debug, Clone)]
struct CachedDecision {
    /// Context score (reserved for future cache validation)
    #[allow(dead_code)]
    context_score: ContextScore,
    cached_at: chrono::DateTime<chrono::Utc>,
    ttl_seconds: u64,
}

impl ContextAnalyzer {
    /// Crear un nuevo analizador de contexto
    pub fn new() -> Self {
        Self {
            decision_cache: HashMap::new(),
        }
    }

    /// Analizar el contexto de una request
    pub fn analyze(
        &self,
        request: &crate::modules::neural_learning_types::LearningRequest,
    ) -> ContextScore {
        let urgency = self.calculate_urgency(request);
        let complexity = self.calculate_complexity(&request.context);
        let cost_sensitivity = self.calculate_cost_sensitivity(request);

        let recommended_modality =
            self.recommend_modality(urgency, complexity, cost_sensitivity, request.domain);

        let confidence = self.calculate_confidence(urgency, complexity, cost_sensitivity);

        ContextScore {
            urgency,
            complexity,
            cost_sensitivity,
            recommended_modality,
            confidence,
        }
    }

    /// Calcular urgencia basado en múltiples factores
    fn calculate_urgency(
        &self,
        request: &crate::modules::neural_learning_types::LearningRequest,
    ) -> f64 {
        let mut urgency = request.urgency.score();

        // Ajustar por dominio
        match request.domain {
            LearningDomain::RoadmapBlockchain => {
                urgency += 0.1; // Roadmap Blockchain es más urgente
            }
            LearningDomain::Security => {
                urgency += 0.15; // Security es crítico
            }
            _ => {}
        }

        // Ajustar por presencia de error
        if request.context.error_message.is_some() {
            urgency += 0.2; // Error presente = más urgente
        }

        // Ajustar por execution state
        if let Some(ref state) = request.context.execution_state {
            if state.contains("blocked") || state.contains("stuck") {
                urgency += 0.25; // Bloqueado = muy urgente
            }
        }

        urgency.min(1.0)
    }

    /// Calcular complejidad del contexto
    fn calculate_complexity(&self, context: &LearningContext) -> f64 {
        let mut complexity: f64 = 0.0;

        // Código snippet presente
        if context.code_snippet.is_some() {
            complexity += 0.25;
        }

        // Error message presente
        if context.error_message.is_some() {
            complexity += 0.2;
        }

        // Roadmap context
        if context.roadmap_id.is_some() {
            complexity += 0.2;
        }

        // Metrics presentes
        if !context.metrics.is_empty() {
            complexity += 0.15;
        }

        // Related files
        if !context.related_files.is_empty() {
            complexity += 0.1;
        }

        // Current function
        if context.current_function.is_some() {
            complexity += 0.1;
        }

        complexity.min(1.0)
    }

    /// Calcular sensibilidad al costo
    fn calculate_cost_sensitivity(
        &self,
        request: &crate::modules::neural_learning_types::LearningRequest,
    ) -> f64 {
        let mut cost_sensitivity = 0.5; // Default

        // Ajustar por dominio
        match request.domain {
            LearningDomain::RoadmapBlockchain => {
                cost_sensitivity = 0.3; // Menor sensibilidad, es crítico
            }
            LearningDomain::RoadmapCO2 | LearningDomain::RoadmapEcosystem => {
                cost_sensitivity = 0.7; // Mayor sensibilidad, puede usar batch
            }
            LearningDomain::CodebasePatterns => {
                cost_sensitivity = 0.9; // Máxima sensibilidad, local scraping
            }
            LearningDomain::TechnicalKnowledge => {
                cost_sensitivity = 0.6; // Sensibilidad media
            }
            _ => {}
        }

        // Ajustar por urgencia (más urgente = menos sensible al costo)
        cost_sensitivity -= request.urgency.score() * 0.2;

        cost_sensitivity.max(0.0).min(1.0)
    }

    /// Recomendar modalidad basado en scores
    fn recommend_modality(
        &self,
        urgency: f64,
        complexity: f64,
        cost_sensitivity: f64,
        domain: LearningDomain,
    ) -> Modality {
        // Roadmap Blockchain crítico = WebSocket
        if domain == LearningDomain::RoadmapBlockchain && urgency > 0.8 {
            return Modality::WebSocket;
        }

        // Security crítico = WebSocket
        if domain == LearningDomain::Security && urgency > 0.8 {
            return Modality::WebSocket;
        }

        // Urgencia muy alta = WebSocket
        if urgency > 0.9 {
            return Modality::WebSocket;
        }

        // Cost sensitivity alta + complejidad baja = LocalScraper
        if cost_sensitivity > 0.8 && complexity < 0.5 {
            return Modality::LocalScraper;
        }

        // Cost sensitivity alta = Queue
        if cost_sensitivity > 0.7 {
            return Modality::Queue;
        }

        // Urgencia alta = HTTP
        if urgency > 0.6 {
            return Modality::Http;
        }

        // Default: HTTP
        Modality::Http
    }

    /// Calcular confianza en la decisión
    fn calculate_confidence(&self, urgency: f64, complexity: f64, cost_sensitivity: f64) -> f64 {
        // Confidence basado en la consistencia de los scores
        let variance =
            ((urgency - 0.5).abs() + (complexity - 0.5).abs() + (cost_sensitivity - 0.5).abs())
                / 3.0;

        // Menor varianza = mayor confianza
        let confidence = 1.0 - variance;

        confidence.max(0.5).min(1.0)
    }

    /// Limpiar cache de decisiones expiradas
    pub fn cleanup_cache(&mut self) {
        let now = chrono::Utc::now();

        self.decision_cache.retain(|_, cached| {
            let elapsed = (now - cached.cached_at).num_seconds() as u64;
            elapsed < cached.ttl_seconds
        });

        debug!("[ContextAnalyzer] Cleaned expired decisions from cache");
    }
}

impl Default for ContextAnalyzer {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::neural_learning_types::{LearningRequest, UrgencyLevel};

    #[test]
    fn test_analyzer_creation() {
        let analyzer = ContextAnalyzer::new();
        assert!(analyzer.decision_cache.is_empty());
    }

    #[test]
    fn test_urgency_calculation() {
        let analyzer = ContextAnalyzer::new();

        let request = LearningRequest::new(LearningDomain::RoadmapBlockchain, "Test".to_string())
            .with_urgency(UrgencyLevel::High);

        let urgency = analyzer.calculate_urgency(&request);
        assert!(urgency > 0.7); // High urgency + blockchain domain = higher
    }

    #[test]
    fn test_complexity_calculation() {
        let analyzer = ContextAnalyzer::new();

        let mut context = LearningContext::default();
        context.code_snippet = Some("code".to_string());
        context.error_message = Some("error".to_string());

        let complexity = analyzer.calculate_complexity(&context);
        assert!(complexity > 0.4);
    }

    #[test]
    fn test_modality_recommendation() {
        let analyzer = ContextAnalyzer::new();

        // Urgencia muy alta = WebSocket
        let modality =
            analyzer.recommend_modality(0.95, 0.5, 0.5, LearningDomain::TechnicalKnowledge);
        assert_eq!(modality, Modality::WebSocket);

        // Cost sensitivity alta = Queue
        let modality =
            analyzer.recommend_modality(0.5, 0.5, 0.8, LearningDomain::TechnicalKnowledge);
        assert_eq!(modality, Modality::Queue);
    }
}
