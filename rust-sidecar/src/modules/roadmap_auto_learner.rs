//! Roadmap Auto-Learner - Motor de aprendizaje especializado en roadmaps
//!
//! Este módulo implementa el motor de aprendizaje específico para roadmaps
//! (Blockchain, CO2, Ecosystem), permitiendo que el código Rust aprenda
//! cómo continuar ejecutando roadmaps autónomamente.

use crate::modules::neural_learning_bridge::NeuralLearningBridge;
use crate::modules::neural_learning_types::{
    LearningContext, LearningDomain, LearningError, LearningInsight, LearningRequest,
    LearningResponse, Modality, RoadmapContext, RoadmapGuidance, UrgencyLevel,
};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::info;

/// Roadmap Auto-Learner
pub struct RoadmapAutoLearner {
    neural_bridge: Arc<NeuralLearningBridge>,
    knowledge_graph: Arc<tokio::sync::RwLock<RoadmapKnowledgeGraph>>,
}

/// Knowledge Graph para roadmaps
#[derive(Debug, Default)]
struct RoadmapKnowledgeGraph {
    insights: HashMap<String, Vec<RoadmapInsight>>,
    roadmap_states: HashMap<String, RoadmapState>,
}

#[derive(Debug, Clone)]
pub struct RoadmapInsight {
    /// Unique ID (reserved for future insight tracking)
    #[allow(dead_code)]
    id: String,
    roadmap_id: String,
    step: String,
    guidance: RoadmapGuidance,
    /// Confidence score (reserved for future insight quality filtering)
    #[allow(dead_code)]
    confidence: f64,
    /// Learned timestamp (reserved for future temporal analysis)
    #[allow(dead_code)]
    learned_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Clone)]
struct RoadmapState {
    current_step: String,
    completed_steps: Vec<String>,
    execution_count: u64,
    last_execution: chrono::DateTime<chrono::Utc>,
}

impl RoadmapAutoLearner {
    /// Crear un nuevo Roadmap Auto-Learner
    pub fn new(neural_bridge: Arc<NeuralLearningBridge>) -> Self {
        Self {
            neural_bridge,
            knowledge_graph: Arc::new(tokio::sync::RwLock::new(RoadmapKnowledgeGraph::default())),
        }
    }

    /// El código Rust pregunta: "¿Cómo continúo ByeBut Chain?"
    pub async fn ask_roadmap_guidance(
        &self,
        roadmap_id: &str,
        current_step: &str,
        context: &RoadmapContext,
    ) -> Result<RoadmapGuidance, LearningError> {
        info!(
            "[RoadmapAutoLearner] Asking guidance for roadmap '{}', step '{}'",
            roadmap_id, current_step
        );

        // Primero, buscar en knowledge graph local
        if let Some(cached_guidance) = self.get_cached_guidance(roadmap_id, current_step).await {
            info!(
                "[RoadmapAutoLearner] Using cached guidance for roadmap '{}', step '{}'",
                roadmap_id, current_step
            );
            return Ok(cached_guidance);
        }

        // Si no hay cache, preguntar al agente
        let question = format!(
            "Estoy ejecutando el roadmap '{}'. Estoy en el paso '{}'. Contexto: {}. ¿Cómo continúo?",
            roadmap_id,
            current_step,
            context.summary()
        );

        let request = LearningRequest::new(LearningDomain::RoadmapBlockchain, question)
            .with_urgency(UrgencyLevel::High)
            .with_context(LearningContext::from_roadmap(
                roadmap_id.to_string(),
                current_step.to_string(),
            ))
            .with_modality(Modality::Http);

        // Neural Bridge decide mejor modalidad
        let response = self.neural_bridge.learn(request).await?;

        // Extraer guidance específico para roadmap
        let guidance = self
            .extract_roadmap_guidance(&response, roadmap_id, current_step)
            .await?;

        // Guardar en knowledge graph
        self.knowledge_graph.write().await.add_insight(
            roadmap_id,
            current_step,
            &guidance,
            response.confidence,
        );

        info!(
            "[RoadmapAutoLearner] Guidance received for roadmap '{}', step '{}' with confidence {:.2}",
            roadmap_id, current_step, guidance.confidence
        );

        Ok(guidance)
    }

    /// Aprende de ejecuciones pasadas para predecir próximos pasos
    pub async fn learn_from_execution(
        &self,
        execution: &RoadmapExecution,
    ) -> Result<(), LearningError> {
        info!(
            "[RoadmapAutoLearner] Learning from execution of roadmap '{}'",
            execution.roadmap_id
        );

        // Analizar qué funcionó, qué falló
        let mut insights = self.analyze_execution(execution).await?;

        // Si hay incertidumbres, preguntar al agente
        if insights.has_uncertainty() {
            let clarification = self.ask_clarification(&insights).await?;
            insights.apply_clarification(clarification);
        }

        // Actualizar roadmap state
        self.update_roadmap_state(execution).await;

        // Guardar insights en knowledge graph
        let insights_count = insights.insights.len();
        for insight in &insights.insights {
            self.knowledge_graph.write().await.add_insight(
                &execution.roadmap_id,
                &execution.step,
                &insight.guidance,
                insight.confidence,
            );
        }

        info!(
            "[RoadmapAutoLearner] Learned {} insights from execution",
            insights_count
        );

        Ok(())
    }

    /// Obtener guidance cacheado
    async fn get_cached_guidance(&self, roadmap_id: &str, step: &str) -> Option<RoadmapGuidance> {
        let graph = self.knowledge_graph.read().await;
        graph
            .insights
            .get(roadmap_id)?
            .iter()
            .find(|insight| insight.step == step)
            .map(|insight| insight.guidance.clone())
    }

    /// Extraer roadmap guidance de la respuesta del agente
    async fn extract_roadmap_guidance(
        &self,
        response: &LearningResponse,
        roadmap_id: &str,
        current_step: &str,
    ) -> Result<RoadmapGuidance, LearningError> {
        // Fase 1: Simple parsing de la respuesta
        // Fase 5: Usar NLP para extracción estructurada

        let next_steps = response
            .action_items
            .iter()
            .map(|item| item.description.clone())
            .collect();

        let recommendations = response.reasoning.clone();

        Ok(RoadmapGuidance {
            roadmap_id: roadmap_id.to_string(),
            current_step: current_step.to_string(),
            next_steps,
            code_examples: Vec::new(),    // Fase 1: placeholder
            potential_issues: Vec::new(), // Fase 1: placeholder
            recommendations,
            estimated_effort: None, // Fase 1: placeholder
            confidence: response.confidence,
        })
    }

    /// Analizar ejecución de roadmap
    async fn analyze_execution(
        &self,
        execution: &RoadmapExecution,
    ) -> Result<ExecutionInsights, LearningError> {
        let mut insights = ExecutionInsights::default();

        // Si la ejecución fue exitosa, extraer insights positivos
        if execution.success {
            insights.add_insight(Insight {
                description: format!(
                    "Step '{}' executed successfully in {}ms",
                    execution.step, execution.duration_ms
                ),
                confidence: 0.9,
                guidance: RoadmapGuidance {
                    roadmap_id: execution.roadmap_id.clone(),
                    current_step: execution.step.clone(),
                    next_steps: vec![],
                    code_examples: vec![],
                    potential_issues: vec![],
                    recommendations: vec!["Continue with similar approach".to_string()],
                    estimated_effort: None,
                    confidence: 0.9,
                },
            });
        } else {
            // Si falló, marcar incertidumbre
            let error_msg = execution
                .error_message
                .as_ref()
                .map(|s| s.as_str())
                .unwrap_or("Unknown error");
            insights.mark_uncertainty(format!("Step '{}' failed: {}", execution.step, error_msg));
        }

        Ok(insights)
    }

    /// Pedir clarificación al agente
    async fn ask_clarification(
        &self,
        insights: &ExecutionInsights,
    ) -> Result<String, LearningError> {
        let question = format!(
            "Tengo incertidumbres en la ejecución del roadmap: {}. ¿Cómo procedo?",
            insights.uncertainties.join(", ")
        );

        let request = LearningRequest::new(LearningDomain::RoadmapBlockchain, question)
            .with_urgency(UrgencyLevel::High);

        let response = self.neural_bridge.learn(request).await?;
        Ok(response.answer)
    }

    /// Actualizar estado del roadmap
    async fn update_roadmap_state(&self, execution: &RoadmapExecution) {
        let mut graph = self.knowledge_graph.write().await;

        let state = graph
            .roadmap_states
            .entry(execution.roadmap_id.clone())
            .or_insert_with(|| RoadmapState {
                current_step: execution.step.clone(),
                completed_steps: Vec::new(),
                execution_count: 0,
                last_execution: chrono::Utc::now(),
            });

        if execution.success {
            state.completed_steps.push(execution.step.clone());
            state.current_step = execution.next_step.clone().unwrap_or_default();
        }

        state.execution_count += 1;
        state.last_execution = chrono::Utc::now();
    }

    /// Obtener todas las insights de un roadmap
    pub async fn get_roadmap_insights(&self, roadmap_id: &str) -> Vec<RoadmapInsight> {
        let graph = self.knowledge_graph.read().await;
        graph.insights.get(roadmap_id).cloned().unwrap_or_default()
    }

    /// Exportar insights como LearningInsight para persistencia
    pub async fn export_insights(&self, roadmap_id: &str) -> Vec<LearningInsight> {
        let insights = self.get_roadmap_insights(roadmap_id).await;

        insights
            .into_iter()
            .map(|insight| {
                LearningInsight::new(
                    LearningDomain::RoadmapBlockchain,
                    format!("Roadmap {} step {}", insight.roadmap_id, insight.step),
                    format!("{:?}", insight.guidance),
                )
                .with_roadmap_context(RoadmapContext {
                    roadmap_id: insight.roadmap_id.clone(),
                    current_step: insight.step.clone(),
                    completed_steps: vec![],
                    pending_steps: vec![],
                    execution_metrics: HashMap::new(),
                    last_execution_result: None,
                })
                .with_tags(vec![
                    insight.roadmap_id.clone(),
                    insight.step.clone(),
                    "roadmap".to_string(),
                ])
            })
            .collect()
    }
}

impl RoadmapKnowledgeGraph {
    fn add_insight(
        &mut self,
        roadmap_id: &str,
        step: &str,
        guidance: &RoadmapGuidance,
        confidence: f64,
    ) {
        let insight = RoadmapInsight {
            id: uuid::Uuid::new_v4().to_string(),
            roadmap_id: roadmap_id.to_string(),
            step: step.to_string(),
            guidance: guidance.clone(),
            confidence,
            learned_at: chrono::Utc::now(),
        };

        self.insights
            .entry(roadmap_id.to_string())
            .or_insert_with(Vec::new)
            .push(insight);
    }
}

/// Ejecución de roadmap
#[derive(Debug, Clone)]
pub struct RoadmapExecution {
    pub roadmap_id: String,
    pub step: String,
    pub next_step: Option<String>,
    pub success: bool,
    pub duration_ms: u64,
    pub error_message: Option<String>,
    pub metadata: HashMap<String, String>,
}

/// Insights de ejecución
#[derive(Debug, Default)]
struct ExecutionInsights {
    insights: Vec<Insight>,
    uncertainties: Vec<String>,
}

#[derive(Debug, Clone)]
struct Insight {
    /// Description (reserved for future insight formatting)
    #[allow(dead_code)]
    description: String,
    confidence: f64,
    guidance: RoadmapGuidance,
}

impl ExecutionInsights {
    fn add_insight(&mut self, insight: Insight) {
        self.insights.push(insight);
    }

    fn mark_uncertainty(&mut self, uncertainty: String) {
        self.uncertainties.push(uncertainty);
    }

    fn has_uncertainty(&self) -> bool {
        !self.uncertainties.is_empty()
    }

    fn apply_clarification(&mut self, _clarification: String) {
        // Fase 1: Placeholder
        // Fase 5: Aplicar clarificación a insights
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::agent_http_client::AgentHttpClient;

    #[tokio::test]
    async fn test_learner_creation() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = Arc::new(NeuralLearningBridge::new(http_client));
        let learner = RoadmapAutoLearner::new(bridge);
        assert!(learner.knowledge_graph.read().await.insights.is_empty());
    }

    #[tokio::test]
    async fn test_roadmap_state_update() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = Arc::new(NeuralLearningBridge::new(http_client));
        let learner = RoadmapAutoLearner::new(bridge);

        let execution = RoadmapExecution {
            roadmap_id: "test-roadmap".to_string(),
            step: "step1".to_string(),
            next_step: Some("step2".to_string()),
            success: true,
            duration_ms: 1000,
            error_message: None,
            metadata: HashMap::new(),
        };

        learner.update_roadmap_state(&execution).await;

        let graph = learner.knowledge_graph.read().await;
        let state = graph.roadmap_states.get("test-roadmap").unwrap();
        assert_eq!(state.current_step, "step2");
        assert!(state.completed_steps.contains(&"step1".to_string()));
    }
}
