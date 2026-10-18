//! Neural Learning Bridge - Orquestador inteligente de aprendizaje multi-modal
//!
//! Este módulo implementa el orquestador que decide qué modalidad usar según
//! el contexto, integrando el Prediction Engine para máxima eficiencia.

use crate::agent_interface::agent_http_client::SharedAgentHttpClient;
use crate::modules::cohesion_bridge::CohesionBridge;
use crate::modules::context_analyzer::ContextAnalyzer;
use crate::modules::neural_learning_types::{
    AgentLearningDomain, AgentLearningEvent, ContextScore, LearningContext, LearningError,
    LearningRequest, LearningResponse, Modality,
};
use crate::modules::prediction_engine::OptimizationPrediction;
use crate::modules::prediction_optimizer::PredictionOptimizer;
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{debug, info, warn};

/// Neural Learning Bridge - Orquestador inteligente
pub struct NeuralLearningBridge {
    http_client: SharedAgentHttpClient,
    // Estos se agregarán en fases posteriores
    // websocket_client: Option<Arc<AgentWebSocket>>,
    // queue_processor: Option<Arc<QueueProcessor>>,
    // local_scraper: Option<Arc<LocalScraper>>,

    // Prediction integration
    modality_performance: Arc<tokio::sync::RwLock<HashMap<Modality, ModalityPerformance>>>,
    prediction_optimizer: Arc<PredictionOptimizer>,
    context_analyzer: ContextAnalyzer,

    // Cohesion Layer integration
    cohesion_bridge: Option<Arc<CohesionBridge>>,
}

/// Performance metrics por modalidad
#[derive(Debug, Clone)]
pub struct ModalityPerformance {
    avg_latency_ms: f64,
    /// Success rate (reserved for future reliability monitoring)
    #[allow(dead_code)]
    success_rate: f64,
    confidence_avg: f64,
    total_requests: u64,
}

impl Default for ModalityPerformance {
    fn default() -> Self {
        Self {
            avg_latency_ms: 1000.0,
            success_rate: 1.0,
            confidence_avg: 0.5,
            total_requests: 0,
        }
    }
}

impl NeuralLearningBridge {
    /// Crear un nuevo Neural Learning Bridge
    pub fn new(http_client: SharedAgentHttpClient) -> Self {
        let mut modality_performance = HashMap::new();
        modality_performance.insert(Modality::Http, ModalityPerformance::default());
        modality_performance.insert(Modality::WebSocket, ModalityPerformance::default());
        modality_performance.insert(Modality::Queue, ModalityPerformance::default());
        modality_performance.insert(Modality::LocalScraper, ModalityPerformance::default());

        Self {
            http_client,
            modality_performance: Arc::new(tokio::sync::RwLock::new(modality_performance)),
            prediction_optimizer: Arc::new(PredictionOptimizer::new()),
            context_analyzer: ContextAnalyzer::new(),
            cohesion_bridge: None,
        }
    }

    /// Inyectar CohesionBridge (llamar desde main.rs)
    pub fn with_cohesion_bridge(mut self, bridge: Arc<CohesionBridge>) -> Self {
        self.cohesion_bridge = Some(bridge);
        self
    }

    /// Procesar una request de aprendizaje (Fase 1: solo HTTP)
    pub async fn learn(&self, request: LearningRequest) -> Result<LearningResponse, LearningError> {
        info!(
            "[NeuralLearningBridge] Processing learning request: {} (domain: {:?})",
            request.request_id, request.domain
        );

        // Fase 1: Analizar contexto (básico)
        let context_score = self.analyze_context(&request).await;

        debug!(
            "[NeuralLearningBridge] Context score: urgency={:.2}, complexity={:.2}, cost={:.2}",
            context_score.urgency, context_score.complexity, context_score.cost_sensitivity
        );

        // Fase 1: Decidir modalidad (solo HTTP disponible)
        let modality = self.decide_modality(&request, &context_score).await;

        debug!(
            "[NeuralLearningBridge] Selected modality: {:?} (fallback from {:?})",
            modality, context_score.recommended_modality
        );

        // Fase 1: Ejecutar con modalidad seleccionada
        let response = match modality {
            Modality::Http => self.execute_http(&request).await,
            _ => {
                warn!(
                    "[NeuralLearningBridge] Modality {:?} not yet implemented, falling back to HTTP",
                    modality
                );
                self.execute_http(&request).await
            }
        }?;

        // Actualizar métricas de performance
        self.update_modality_performance(modality, &response).await;

        // Emitir evento de aprendizaje multi-agente al Cohesion Layer
        if let Some(bridge) = &self.cohesion_bridge {
            self.emit_learning_event(&request, &response, bridge).await;
        }

        info!(
            "[NeuralLearningBridge] Request {} completed with confidence {:.2} in {}ms",
            request.request_id, response.confidence, response.latency_ms
        );

        Ok(response)
    }

    /// Analizar el contexto de la request (Fase 2: usa ContextAnalyzer)
    async fn analyze_context(&self, request: &LearningRequest) -> ContextScore {
        self.context_analyzer.analyze(request)
    }

    /// Calcular complejidad del contexto (reserved for future context complexity analysis)
    #[allow(dead_code)]
    fn calculate_complexity(&self, context: &LearningContext) -> f64 {
        let mut complexity: f64 = 0.0;

        // Código snippet presente = más complejo
        if context.code_snippet.is_some() {
            complexity += 0.3;
        }

        // Error message presente = más complejo
        if context.error_message.is_some() {
            complexity += 0.2;
        }

        // Roadmap context = más complejo
        if context.roadmap_id.is_some() {
            complexity += 0.3;
        }

        // Metrics presentes = más complejo
        if !context.metrics.is_empty() {
            complexity += 0.2;
        }

        complexity.min(1.0)
    }

    /// Decidir modalidad a usar (Fase 2: usa PredictionOptimizer + fallback a HTTP)
    async fn decide_modality(&self, request: &LearningRequest, context: &ContextScore) -> Modality {
        // Usar PredictionOptimizer para decisión optimizada
        let optimized_decision = self
            .prediction_optimizer
            .optimize_modality(request.domain, &request.context, context.urgency)
            .await;

        debug!(
            "[NeuralLearningBridge] PredictionOptimizer decision: recommended={:?}, confidence={:.2}",
            optimized_decision.recommended, optimized_decision.confidence
        );

        // Si la modalidad recomendada está permitida, usarla
        if request
            .modalities_allowed
            .contains(&optimized_decision.recommended)
        {
            return optimized_decision.recommended;
        }

        // Si no, intentar con fallbacks en orden
        for fallback in &optimized_decision.fallback {
            if request.modalities_allowed.contains(fallback) {
                debug!(
                    "[NeuralLearningBridge] Using fallback modality: {:?}",
                    fallback
                );
                return *fallback;
            }
        }

        // Fase 2: Si todo falla, usar HTTP si está permitido
        if request.modalities_allowed.contains(&Modality::Http) {
            return Modality::Http;
        }

        // Último fallback: usar la primera modalidad permitida
        request
            .modalities_allowed
            .first()
            .copied()
            .unwrap_or(Modality::Http)
    }

    /// Ejecutar vía HTTP
    async fn execute_http(
        &self,
        request: &LearningRequest,
    ) -> Result<LearningResponse, LearningError> {
        self.http_client.learn(request.clone()).await
    }

    /// Actualizar métricas de performance de la modalidad
    async fn update_modality_performance(&self, modality: Modality, response: &LearningResponse) {
        let mut perf = self.modality_performance.write().await;

        if let Some(perf) = perf.get_mut(&modality) {
            // Update average latency (exponential moving average)
            let alpha = 0.1;
            perf.avg_latency_ms =
                alpha * response.latency_ms as f64 + (1.0 - alpha) * perf.avg_latency_ms;

            // Update confidence average
            perf.confidence_avg = alpha * response.confidence + (1.0 - alpha) * perf.confidence_avg;

            // Increment total requests
            perf.total_requests += 1;

            debug!(
                "[NeuralLearningBridge] Updated performance for {:?}: latency={:.2}ms, confidence={:.2}",
                modality, perf.avg_latency_ms, perf.confidence_avg
            );
        }
    }

    /// Obtener métricas de performance
    pub async fn get_performance_metrics(&self) -> HashMap<Modality, ModalityPerformance> {
        self.modality_performance.read().await.clone()
    }

    /// Integrar con Prediction Engine (Fase 2: usa PredictionOptimizer)
    ///
    /// Esta función será expandida en fases posteriores para usar las predicciones
    /// del Prediction Engine para optimizar decisiones de modalidad.
    pub async fn integrate_prediction(&self, prediction: &OptimizationPrediction) {
        self.prediction_optimizer
            .integrate_prediction(prediction.clone())
            .await;
        debug!("[NeuralLearningBridge] Prediction integrated via PredictionOptimizer");
    }

    /// Verificar health del bridge
    pub async fn health_check(&self) -> Result<bool, LearningError> {
        self.http_client.health_check().await
    }

    /// Emitir evento de aprendizaje al Cohesion Layer
    async fn emit_learning_event(
        &self,
        request: &LearningRequest,
        response: &LearningResponse,
        bridge: &Arc<CohesionBridge>,
    ) {
        let event = AgentLearningEvent::new(
            "neural_learning_bridge",
            AgentLearningDomain::MetaSystem,
            request.domain,
            format!("Learned: {:?}", request.context),
        )
        .with_confidence(response.confidence)
        .with_metric("latency_ms", response.latency_ms as f64)
        .with_metric("modality_score", response.modality_score)
        .with_tags(vec!["neural_learning".to_string(), "bridge".to_string()]);

        // Enviar al Cohesion Layer
        bridge.submit_learning_event(event).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::AgentHttpClient;
    use crate::modules::neural_learning_types::{LearningContext, LearningDomain, LearningRequest};

    #[tokio::test]
    async fn test_bridge_creation() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = NeuralLearningBridge::new(http_client);
        assert!(bridge.health_check().await.is_ok());
    }

    #[tokio::test]
    async fn test_context_analysis() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = NeuralLearningBridge::new(http_client);

        let request = LearningRequest::new(
            LearningDomain::RoadmapBlockchain,
            "Test question".to_string(),
        )
        .with_context(LearningContext::from_roadmap(
            "test".to_string(),
            "step1".to_string(),
        ));

        let context_score = bridge.analyze_context(&request).await;
        assert!(context_score.urgency > 0.0);
        assert!(context_score.complexity > 0.0);
    }
}
