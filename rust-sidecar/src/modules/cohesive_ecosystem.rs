//! Cohesive Ecosystem — Integración del Ecosistema Cohesivo ByeBut
//!
//! Conecta AI Orchestrator con SubagentOrchestrator, CohesionBridge y Unified Prediction Engine
//! para crear un ecosistema autónomo con razonamiento, coherencia, lógica, predicción, análisis,
//! concatenación, cohesión, investigación y validación.
//!
//! Arquitectura:
//! - AI Orchestrator (Razonamiento + LLM) coordina los 43 subagentes
//! - CohesionBridge conecta todos los subsistemas (Swarm, Autonomous, Biological, Blockchain, etc.)
//! - Unified Prediction Engine proporciona predicciones coherentes
//! - Meta-Orchestrator gestiona todos los orquestadores (5 plugins)
//! - Self-Play Training entrena continuamente el sistema

use crate::autonomous::subagents::SubagentOrchestrator;
use crate::modules::ai_orchestrator::{AiOrchestratorState, SubagentIntegration};
use crate::modules::cohesion_bridge::CohesionBridge;
use crate::modules::meta_orchestrator::MetaOrchestrator;
use crate::modules::multi_agent_capture::AgentType;
use crate::modules::unified_prediction_engine::{PredictionEngine, PredictionOrchestrator};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::info;

/// Estado del ecosistema cohesivo
#[derive(Clone)]
pub struct CohesiveEcosystemState {
    pub ai_orchestrator: Arc<AiOrchestratorState>,
    pub subagent_orchestrator: Arc<SubagentOrchestrator>,
    pub cohesion_bridge: Arc<CohesionBridge>,
    pub prediction_engine: Arc<PredictionEngine>,
    pub prediction_orchestrator: Arc<PredictionOrchestrator>,
    pub meta_orchestrator: Arc<MetaOrchestrator>,
    pub is_healthy: bool,
    pub metrics: EcosystemMetrics,
}

/// Métricas del ecosistema
#[derive(Clone, Serialize, Deserialize)]
pub struct EcosystemMetrics {
    pub total_tasks_processed: u64,
    pub successful_predictions: u64,
    pub coherence_score: f64,
    pub learning_events: u64,
    pub cross_agent_transfers: u64,
}

impl Default for EcosystemMetrics {
    fn default() -> Self {
        Self {
            total_tasks_processed: 0,
            successful_predictions: 0,
            coherence_score: 1.0,
            learning_events: 0,
            cross_agent_transfers: 0,
        }
    }
}

/// Ecosistema cohesivo ByeBut
pub struct CohesiveEcosystem {
    state: Arc<tokio::sync::RwLock<CohesiveEcosystemState>>,
}

impl CohesiveEcosystem {
    /// Crear nuevo ecosistema cohesivo
    pub fn new(
        ai_orchestrator: Arc<AiOrchestratorState>,
        subagent_orchestrator: Arc<SubagentOrchestrator>,
        cohesion_bridge: Arc<CohesionBridge>,
        prediction_engine: Arc<PredictionEngine>,
        prediction_orchestrator: Arc<PredictionOrchestrator>,
        meta_orchestrator: Arc<MetaOrchestrator>,
    ) -> Self {
        info!("[CohesiveEcosystem] Initializing cohesive ecosystem");

        let state = CohesiveEcosystemState {
            ai_orchestrator,
            subagent_orchestrator,
            cohesion_bridge,
            prediction_engine,
            prediction_orchestrator,
            meta_orchestrator,
            is_healthy: true,
            metrics: EcosystemMetrics::default(),
        };

        Self {
            state: Arc::new(tokio::sync::RwLock::new(state)),
        }
    }

    /// Iniciar el ecosistema cohesivo
    pub async fn start(&self) -> Result<(), String> {
        info!("[CohesiveEcosystem] Starting cohesive ecosystem");

        let mut state = self.state.write().await;

        // 1. Conectar AI Orchestrator con SubagentOrchestrator
        let subagent_integration = Arc::new(SubagentIntegration::new(
            state.subagent_orchestrator.clone(),
        ));

        // Actualizar AI Orchestrator con SubagentIntegration
        let mut ai_state = (*state.ai_orchestrator).clone();
        ai_state.subagent_integration = Some(subagent_integration);
        state.ai_orchestrator = Arc::new(ai_state);

        // 2. Iniciar SubagentOrchestrator
        info!("[CohesiveEcosystem] Starting SubagentOrchestrator");
        state.subagent_orchestrator.start().await;

        // 3. Iniciar CohesionBridge (ya está inicializado, solo confirmar)
        info!("[CohesiveEcosystem] CohesionBridge active");

        // 4. Iniciar PredictionOrchestrator
        info!("[CohesiveEcosystem] PredictionOrchestrator active");

        // 5. Iniciar Meta-Orchestrator
        info!("[CohesiveEcosystem] Meta-Orchestrator active");

        state.is_healthy = true;

        info!("[CohesiveEcosystem] Cohesive ecosystem started successfully");
        Ok(())
    }

    /// Procesar solicitud cohesiva
    ///
    /// Este método coordina:
    /// 1. AI Orchestrator clasifica la intención
    /// 2. Predicción del impacto (Prediction Engine)
    /// 3. Delegación a subagentes (SubagentOrchestrator)
    /// 4. Captura de learning (CohesionBridge)
    /// 5. Feedback loop (Cross-Agent Learning)
    pub async fn process_request(
        &self,
        prompt: &str,
        domain_hint: Option<&str>,
    ) -> Result<CohesiveResponse, String> {
        let start = std::time::Instant::now();

        let state = self.state.read().await;

        // 1. AI Orchestrator clasifica la intención
        let classification = state
            .ai_orchestrator
            .decision_engine
            .classify(prompt, domain_hint);

        // 2. Prediction Engine: Generar predicción simple por ahora
        // TODO: Conectar con el método correcto de PredictionEngine cuando esté disponible
        let prediction_str = format!("Prediction for domain: {}", classification.detected_domain);

        // 3. Delegar a subagentes si es necesario
        let subagent_result =
            if let Some(ref integration) = state.ai_orchestrator.subagent_integration {
                Some(
                    integration
                        .delegate_to_subagent(&classification, prompt)
                        .await?,
                )
            } else {
                None
            };

        // 4. Capturar evento en CohesionBridge y route prediction results
        // Route prediction results through CohesionBridge for cross-agent learning
        if let Err(e) = self
            .route_prediction_to_cohesion(&classification, &prediction_str)
            .await
        {
            tracing::warn!(
                "[CohesiveEcosystem] Failed to route prediction to CohesionBridge: {}",
                e
            );
        }

        // 5. Actualizar métricas
        let mut write_state = self.state.write().await;
        write_state.metrics.total_tasks_processed += 1;
        // TODO: Calcular confidence cuando se conecte con PredictionEngine real
        write_state.metrics.successful_predictions += 1;

        Ok(CohesiveResponse {
            classification,
            prediction: prediction_str,
            subagent_result,
            execution_time_ms: start.elapsed().as_millis() as u64,
            coherence_score: write_state.metrics.coherence_score,
        })
    }

    /// Obtener estado del ecosistema
    pub async fn get_state(&self) -> CohesiveEcosystemState {
        self.state.read().await.clone()
    }

    /// Route prediction results through CohesionBridge for cross-agent learning
    async fn route_prediction_to_cohesion(
        &self,
        classification: &crate::modules::ai_orchestrator::decision_engine::IntentClassification,
        prediction: &str,
    ) -> Result<(), String> {
        let state = self.state.read().await;

        // Route prediction insight through CohesionBridge to Swarm
        let insight = format!(
            "AI Orchestrator prediction: intent={:?}, domain={}, confidence={:.2}, prediction={}",
            classification.intent,
            classification.detected_domain,
            classification.confidence,
            prediction
        );

        info!(
            "[CohesiveEcosystem] Routing prediction to CohesionBridge: intent={:?}, domain={}",
            classification.intent, classification.detected_domain
        );

        // 1. Route through CohesionBridge using route_autonomous_to_swarm
        // This makes predictions available to all agents via the bridge
        state
            .cohesion_bridge
            .route_autonomous_to_swarm(
                &insight,
                classification.confidence,
                AgentType::ExtraordinaryOrchestrator,
            )
            .await;

        // 2. Feed into CrossAgentLearning for continuous feedback loop
        // Create a learning event from the prediction outcome
        use crate::modules::neural_learning_types::{
            AgentLearningDomain, AgentLearningEvent, LearningDomain,
        };
        let learning_event = AgentLearningEvent::new(
            "ai_orchestrator",
            AgentLearningDomain::MetaSystem,
            LearningDomain::SystemOptimization,
            format!(
                "AI Orchestrator prediction: intent={:?}, domain={}",
                classification.intent, classification.detected_domain
            ),
        )
        .with_insight(prediction)
        .with_confidence(classification.confidence)
        .with_tags(vec![
            format!("{:?}", classification.intent),
            classification.detected_domain.to_string(),
        ]);

        state
            .cohesion_bridge
            .submit_learning_event(learning_event)
            .await;

        // 3. Capture insights and patterns from prediction outcomes
        // The CohesionBridge automatically captures this via MultiAgentCapture

        // Increment cross-agent transfers metric
        drop(state); // Release read lock before write
        let mut write_state = self.state.write().await;
        write_state.metrics.cross_agent_transfers += 1;
        write_state.metrics.learning_events += 1;

        Ok(())
    }
}

/// Respuesta cohesiva
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CohesiveResponse {
    pub classification: crate::modules::ai_orchestrator::decision_engine::IntentClassification,
    pub prediction: String, // Simplificado a String por ahora, se puede cambiar al tipo correcto de PredictionEngine
    pub subagent_result:
        Option<crate::modules::ai_orchestrator::subagent_integration::SubagentDelegationResult>,
    pub execution_time_ms: u64,
    pub coherence_score: f64,
}
