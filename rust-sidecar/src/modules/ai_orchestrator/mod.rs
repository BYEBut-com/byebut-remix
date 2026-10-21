//! AI Orchestrator Core — Motor Unificado de Inteligencia ByeBut
//!
//! Cohesiona e interconecta:
//! 1. Intelligence Engine (NLP determinístico <50μs, Safety, Sentimiento)
//! 2. Hybrid RAG (Conocimiento local y recuperación semántica)
//! 3. Neural Media Studio (Video soberano 100% Rust y generación procedural de imágenes)
//! 4. Prediction Engine & Learning Loop (Auto-tuning continuo y calibración de confianza)
//! 5. Sistema Semi-Autónomo con Aprobación Humana

pub mod approval_system;
pub mod decision_engine;
pub mod subagent_integration; // FASE 5 - Integración con SubagentOrchestrator
pub mod workflow_manager;

pub use approval_system::{ApprovalAction, ApprovalQueue, ApprovalStatus};
pub use decision_engine::{DecisionEngine, DecisionIntent, IntentClassification};
pub use subagent_integration::{SubagentDelegationResult, SubagentIntegration};
pub use workflow_manager::{OrchestratorExecutionResult, WorkflowManager, WorkflowStep};

use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::autonomous::subagents::SubagentOrchestrator;

/// Estado global del AI Orchestrator
#[derive(Clone)]
pub struct AiOrchestratorState {
    pub decision_engine: Arc<DecisionEngine>,
    pub workflow_manager: Arc<WorkflowManager>,
    pub approval_queue: Arc<ApprovalQueue>,
    pub subagent_integration: Option<Arc<SubagentIntegration>>,
}

impl Default for AiOrchestratorState {
    fn default() -> Self {
        Self::new()
    }
}

impl AiOrchestratorState {
    pub fn new() -> Self {
        let approval_queue = Arc::new(ApprovalQueue::new());
        let decision_engine = Arc::new(DecisionEngine::new());
        let workflow_manager = Arc::new(WorkflowManager::new(
            decision_engine.clone(),
            approval_queue.clone(),
        ));

        Self {
            decision_engine,
            workflow_manager,
            approval_queue,
            subagent_integration: None,
        }
    }

    /// Crear con integración de subagentes (FASE 5)
    pub fn new_with_subagent_integration(
        subagent_orchestrator: Arc<SubagentOrchestrator>,
    ) -> Self {
        let approval_queue = Arc::new(ApprovalQueue::new());
        let decision_engine = Arc::new(DecisionEngine::new());
        let subagent_integration = Arc::new(SubagentIntegration::new(subagent_orchestrator));
        let workflow_manager = Arc::new(WorkflowManager::new_with_subagent_integration(
            decision_engine.clone(),
            approval_queue.clone(),
            subagent_integration.clone(),
        ));

        Self {
            decision_engine,
            workflow_manager,
            approval_queue,
            subagent_integration: Some(subagent_integration),
        }
    }
}

/// Solicitud de interacción al AI Orchestrator (Chat / Prompt / Instrucción de Agente)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestratorRequest {
    pub prompt: String,
    pub session_id: Option<String>,
    pub domain: Option<String>,
    pub require_approval: Option<bool>,
    pub metadata: Option<serde_json::Value>,
}

/// Respuesta estructurada generada por el orquestador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestratorResponse {
    pub session_id: String,
    pub intent: IntentClassification,
    pub execution_result: OrchestratorExecutionResult,
    pub pending_approval_id: Option<String>,
    pub latency_ms: f64,
    pub sovereign_local: bool,
}
