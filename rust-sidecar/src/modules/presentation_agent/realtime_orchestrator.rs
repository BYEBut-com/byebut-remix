//! Real-Time Orchestrator - Coordinador en Tiempo Real
//!
//! Sistema que coordina todos los componentes y habilita
//! sincronización vocal dinámica entre Andrés y el Agente.

use crate::error::Result;
use crate::modules::presentation_agent::{
    ContextEngine, EmotionalIntelligenceEngine, PresentationGenerator,
};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Real-Time Orchestrator
pub struct RealTimeOrchestrator {
    context_engine: Arc<ContextEngine>,
    emotional_engine: Arc<EmotionalIntelligenceEngine>,
    presentation_generator: Arc<PresentationGenerator>,
    sync_coordinator: Arc<RwLock<SyncCoordinator>>,
}

/// Coordinador de sincronización
pub struct SyncCoordinator {
    pub mode: SyncMode,
    pub handoff_threshold: f64,
    pub confidence_threshold: f64,
}

/// Modo de sincronización
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum SyncMode {
    AndresLeads, // Andrés habla, Agente escucha y prepara
    AgentLeads,  // Agente presenta, Andrés escucha y complementa
    Hybrid,      // Dinámico según contexto
}

/// Estado de la presentación
#[derive(Debug, Clone)]
pub struct PresentationState {
    pub current_speaker: Speaker,
    pub current_slide: usize,
    pub engagement_level: f64,
    pub emotional_state: EmotionalState,
}

/// Hablante
#[derive(Debug, Clone, PartialEq)]
pub enum Speaker {
    Andres,
    Agent,
}

/// Estado emocional
#[derive(Debug, Clone)]
pub struct EmotionalState {
    pub confidence: f64,
    pub excitement: f64,
    pub skepticism: f64,
    pub confusion: f64,
    pub interest: f64,
}

impl Default for RealTimeOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

impl RealTimeOrchestrator {
    /// Crear nuevo Real-Time Orchestrator
    pub fn new() -> Self {
        Self {
            context_engine: Arc::new(ContextEngine::new()),
            emotional_engine: Arc::new(EmotionalIntelligenceEngine::new()),
            presentation_generator: Arc::new(PresentationGenerator::placeholder()),
            sync_coordinator: Arc::new(RwLock::new(SyncCoordinator::default())),
        }
    }

    /// Iniciar presentación
    pub async fn start_presentation(&self, product_name: &str, audience: &str) -> Result<()> {
        tracing::info!(
            "Iniciando presentación para: {} - Audiencia: {}",
            product_name,
            audience
        );

        // 1. Establecer contexto del producto
        let product_context = crate::modules::presentation_agent::context_engine::ProductContext {
            product_name: product_name.to_string(),
            product_type: "SaaS".to_string(),
            characteristics: vec![],
        };
        self.context_engine
            .set_product_context(product_context)
            .await?;

        // 2. Generar presentación
        let _presentation = self
            .presentation_generator
            .generate_presentation(product_name, audience)
            .await?;

        Ok(())
    }

    /// Procesar audio (durante presentación)
    pub async fn process_audio(&self, audio_data: &[u8]) -> Result<OrchestratorAction> {
        // 1. Analizar voz
        let voice_features = self.emotional_engine.analyze_voice(audio_data).await?;

        // 2. Detectar emoción
        let emotion = self.emotional_engine.detect_emotion("test").await?;

        // 3. Decidir acción
        let coordinator = self.sync_coordinator.read().await;
        let action = coordinator.decide_action(voice_features.confidence, emotion)?;

        Ok(action)
    }

    /// Cambiar modo de sincronización
    pub async fn set_sync_mode(&self, mode: SyncMode) {
        self.sync_coordinator.write().await.mode = mode;
    }

    /// Obtener estado actual
    pub async fn get_state(&self) -> PresentationState {
        PresentationState {
            current_speaker: Speaker::Andres,
            current_slide: 1,
            engagement_level: 0.8,
            emotional_state: EmotionalState {
                confidence: 0.8,
                excitement: 0.7,
                skepticism: 0.3,
                confusion: 0.2,
                interest: 0.9,
            },
        }
    }

    /// Accessors for API surface (wired 2026-11-11)
    pub fn context_engine(&self) -> &Arc<ContextEngine> {
        &self.context_engine
    }

    pub fn emotional_engine(&self) -> &Arc<EmotionalIntelligenceEngine> {
        &self.emotional_engine
    }

    pub fn presentation_generator(&self) -> &Arc<PresentationGenerator> {
        &self.presentation_generator
    }
}

impl SyncCoordinator {
    /// Decidir acción basada en confianza y emoción
    pub fn decide_action(
        &self,
        confidence: f64,
        emotion: crate::modules::presentation_agent::emotional_engine::Emotion,
    ) -> Result<OrchestratorAction> {
        match (self.mode, confidence, emotion) {
            (SyncMode::AndresLeads, conf, _) if conf < self.confidence_threshold => {
                Ok(OrchestratorAction::HandoffToAgent)
            }
            (SyncMode::AgentLeads, conf, _) if conf > self.confidence_threshold => {
                Ok(OrchestratorAction::HandoffToAndres)
            }
            (
                SyncMode::Hybrid,
                conf,
                crate::modules::presentation_agent::emotional_engine::Emotion::Confusion,
            ) => Ok(OrchestratorAction::HandoffToAndres),
            _ => Ok(OrchestratorAction::Continue),
        }
    }
}

/// Acción del orchestrator
#[derive(Debug, Clone, PartialEq)]
pub enum OrchestratorAction {
    Continue,        // Continuar con el hablante actual
    HandoffToAndres, // Handoff a Andrés
    HandoffToAgent,  // Handoff al Agente
    AdjustTone,      // Ajustar tono
    NextSlide,       // Pasar al siguiente slide
}

impl Default for SyncCoordinator {
    fn default() -> Self {
        Self {
            mode: SyncMode::Hybrid,
            handoff_threshold: 0.7,
            confidence_threshold: 0.6,
        }
    }
}

impl PresentationGenerator {
    /// Constructor placeholder para testing
    fn placeholder() -> Self {
        use crate::modules::presentation_agent::llm_client::{
            PresentationLLMClient, PresentationLLMConfig,
        };
        use crate::modules::presentation_agent::rag_engine::{RAGConfig, RAGEngine};

        let llm_config = PresentationLLMConfig::default();
        let llm_client = Arc::new(
            PresentationLLMClient::new(llm_config).expect("default LLM config must initialize"),
        );

        let rag_config = RAGConfig::default();
        let rag_engine =
            Arc::new(RAGEngine::new(rag_config).expect("default RAG config must initialize"));

        PresentationGenerator::new(llm_client, rag_engine)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_orchestrator_creation() {
        let orchestrator = RealTimeOrchestrator::new();

        let state = orchestrator.get_state().await;
        assert_eq!(state.current_speaker, Speaker::Andres);
    }

    #[tokio::test]
    async fn test_start_presentation() {
        let orchestrator = RealTimeOrchestrator::new();

        let result = orchestrator.start_presentation("ByeBut", "Investors").await;
        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_process_audio() {
        let orchestrator = RealTimeOrchestrator::new();

        let action = orchestrator.process_audio(&[]).await.unwrap();
        assert_eq!(action, OrchestratorAction::Continue);
    }

    #[tokio::test]
    async fn test_set_sync_mode() {
        let orchestrator = RealTimeOrchestrator::new();

        orchestrator.set_sync_mode(SyncMode::AgentLeads).await;

        let coordinator = orchestrator.sync_coordinator.read().await;
        assert_eq!(coordinator.mode, SyncMode::AgentLeads);
    }
}
