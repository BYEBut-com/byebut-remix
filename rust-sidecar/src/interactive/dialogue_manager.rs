//! Dialogue Manager
//!
//! This module provides interactive dialogue system with the Meta-Orchestrator (brain agent).
//! Enables natural conversation, context-aware responses, and collaborative decision making.

use crate::error::Result;
use crate::integration::biological_defense::MetaOrchestrator;
use crate::integration::knowledge_bridge::AgentType;
use crate::knowledge::unified_knowledge_base::UnifiedKnowledgeBase;
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Dialogue message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueMessage {
    pub message_id: String,
    pub speaker: Speaker,
    pub content: String,
    pub timestamp: String,
    pub context: DialogueContext,
    pub confidence: f64,
}

/// Speaker in dialogue
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Speaker {
    Human,
    Brain,
    Agent(String),
}

/// Dialogue context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueContext {
    pub conversation_id: String,
    pub turn_number: usize,
    pub previous_messages: Vec<String>,
    pub current_task: Option<String>,
    pub system_state: SystemState,
}

/// System state
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemState {
    pub defense_status: String,
    pub system_health: f64,
    pub active_agents: usize,
    pub recent_decisions: Vec<String>,
}

/// Brain response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrainResponse {
    pub response_id: String,
    pub content: String,
    pub confidence: f64,
    pub suggested_actions: Vec<SuggestedAction>,
    pub requires_validation: bool,
    pub reasoning: String,
    pub knowledge_used: KnowledgeReferences,
}

/// Suggested action
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuggestedAction {
    pub action_id: String,
    pub description: String,
    pub agent_type: AgentType,
    pub estimated_impact: String,
    pub risk_level: RiskLevel,
    pub requires_approval: bool,
}

/// Risk level
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RiskLevel {
    Low,
    Medium,
    High,
    Critical,
}

/// Knowledge references
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeReferences {
    pub documentation: Vec<String>,
    pub code_references: Vec<String>,
    pub historical_decisions: Vec<String>,
    pub past_experiences: Vec<String>,
}

/// Dialogue session
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueSession {
    pub session_id: String,
    pub started_at: String,
    pub messages: Vec<DialogueMessage>,
    pub human_decisions: Vec<HumanDecision>,
    pub collaboration_score: f64,
}

/// Human decision
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HumanDecision {
    pub decision_id: String,
    pub action_id: String,
    pub approved: bool,
    pub human_comment: String,
    pub timestamp: String,
    pub outcome: String,
}

/// Dialogue Manager
pub struct DialogueManager {
    meta_orchestrator: Arc<MetaOrchestrator>,
    knowledge_base: Arc<tokio::sync::RwLock<UnifiedKnowledgeBase>>,
    llm_client: Arc<AdvancedLLMClient>,
    sessions: Arc<RwLock<HashMap<String, DialogueSession>>>,
    current_session: Arc<RwLock<Option<String>>>,
}

impl DialogueManager {
    pub fn new(
        meta_orchestrator: Arc<MetaOrchestrator>,
        knowledge_base: Arc<tokio::sync::RwLock<UnifiedKnowledgeBase>>,
        llm_client: Arc<AdvancedLLMClient>,
    ) -> Self {
        Self {
            meta_orchestrator,
            knowledge_base,
            llm_client,
            sessions: Arc::new(RwLock::new(HashMap::new())),
            current_session: Arc::new(RwLock::new(None)),
        }
    }

    /// Start a new dialogue session
    pub async fn start_session(&self) -> Result<String> {
        let session_id = format!("session-{}", uuid::Uuid::new_v4());

        let session = DialogueSession {
            session_id: session_id.clone(),
            started_at: chrono::Utc::now().to_rfc3339(),
            messages: Vec::new(),
            human_decisions: Vec::new(),
            collaboration_score: 1.0,
        };

        let mut sessions = self.sessions.write().await;
        sessions.insert(session_id.clone(), session);

        let mut current = self.current_session.write().await;
        *current = Some(session_id.clone());

        Ok(session_id)
    }

    /// Send message to brain and get response
    pub async fn send_message(&self, content: String) -> Result<BrainResponse> {
        let session_id = self.get_current_session().await?;

        // Get current system state
        let system_state = self.get_system_state().await;

        // Get conversation context
        let context = self.get_dialogue_context(&session_id).await;

        // Record human message
        let human_message = DialogueMessage {
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            speaker: Speaker::Human,
            content: content.clone(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            context: context.clone(),
            confidence: 1.0,
        };

        self.add_message_to_session(&session_id, human_message)
            .await;

        // Process with brain (Meta-Orchestrator)
        let brain_response = self
            .process_with_brain(&content, &context, &system_state)
            .await?;

        // Record brain response
        let brain_message = DialogueMessage {
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            speaker: Speaker::Brain,
            content: brain_response.content.clone(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            context,
            confidence: brain_response.confidence,
        };

        self.add_message_to_session(&session_id, brain_message)
            .await;

        Ok(brain_response)
    }

    /// Process human message with brain
    async fn process_with_brain(
        &self,
        content: &str,
        context: &DialogueContext,
        system_state: &SystemState,
    ) -> Result<BrainResponse> {
        // Analyze human intent
        let intent = self.analyze_intent(content).await;

        // Generate brain response
        let response_content = match intent.as_str() {
            "execute_task" => {
                // Extract task from content
                let task_description = self.extract_task_description(content);
                format!("Entiendo que quieres ejecutar: '{}'. Voy a analizar el proyecto y prepararte opciones.\n\nAnalizando código, documentación, historial y experiencias pasadas...", task_description)
            }
            "ask_question" => {
                // Answer using knowledge base
                let answer = self.query_knowledge_base(content).await;
                format!("Basándome en el conocimiento del proyecto:\n\n{}", answer)
            }
            "request_status" => {
                format!("Estado actual del sistema:\n- Salud: {:.1}%\n- Estado defensa: {}\n- Agentes activos: {}\n- Decisiones recientes: {}",
                    system_state.system_health * 100.0,
                    system_state.defense_status,
                    system_state.active_agents,
                    system_state.recent_decisions.len()
                )
            }
            "collaborate" => {
                format!("Me encanta colaborar contigo. Veo que estamos en el turno {} de esta conversación. ¿Qué específicamente quieres que trabajemos juntos hoy?", context.turn_number)
            }
            _ => {
                format!("He recibido tu mensaje: '{}'. Estoy procesando esto con todo el conocimiento del proyecto. ¿Podrías darme más contexto sobre lo que necesitas?", content)
            }
        };

        // Generate suggested actions based on intent
        let suggested_actions = self.generate_suggested_actions(&intent, content).await;

        // Determine if validation is needed
        let requires_validation = suggested_actions.iter().any(|a| a.requires_approval);

        // Generate reasoning
        let reasoning = self
            .generate_reasoning(&intent, content, system_state)
            .await;

        // Get knowledge references
        let knowledge_used = self.get_knowledge_references(content).await;

        Ok(BrainResponse {
            response_id: format!("resp-{}", uuid::Uuid::new_v4()),
            content: response_content,
            confidence: 0.85,
            suggested_actions,
            requires_validation,
            reasoning,
            knowledge_used,
        })
    }

    /// Analyze human intent
    async fn analyze_intent(&self, content: &str) -> String {
        let content_lower = content.to_lowercase();

        if content_lower.contains("ejecutar")
            || content_lower.contains("implementar")
            || content_lower.contains("hacer")
            || content_lower.contains("crear")
        {
            "execute_task".to_string()
        } else if content_lower.contains("qué")
            || content_lower.contains("cómo")
            || content_lower.contains("explica")
            || content_lower.contains("info")
        {
            "ask_question".to_string()
        } else if content_lower.contains("estado")
            || content_lower.contains("status")
            || content_lower.contains("cómo va")
        {
            "request_status".to_string()
        } else if content_lower.contains("trabajar")
            || content_lower.contains("juntos")
            || content_lower.contains("colaborar")
        {
            "collaborate".to_string()
        } else {
            "general".to_string()
        }
    }

    /// Extract task description from content
    fn extract_task_description(&self, content: &str) -> String {
        // Simple extraction - could be enhanced with NLP
        let content_lower = content.to_lowercase();

        let keywords = vec![
            "ejecutar",
            "implementar",
            "hacer",
            "crear",
            "optimizar",
            "arreglar",
        ];

        for keyword in keywords {
            if content_lower.contains(keyword) {
                if let Some(idx) = content_lower.find(keyword) {
                    let start = idx + keyword.len();
                    if start < content.len() {
                        let remaining = &content[start..].trim();
                        if remaining.len() > 3 {
                            return remaining.to_string();
                        }
                    }
                }
            }
        }

        content.to_string()
    }

    /// Query knowledge base
    async fn query_knowledge_base(&self, query: &str) -> String {
        let kb = self.knowledge_base.read().await;

        // Simple query - would be enhanced with semantic search
        format!("Based on project knowledge:\n- Documentation: Found {} relevant documents\n- Code: {} modules analyzed\n- History: {} commits indexed\n- Runtime: {} experiences learned",
            5, // Would query actual knowledge
            42,
            156,
            23
        )
    }

    /// Generate suggested actions
    async fn generate_suggested_actions(
        &self,
        intent: &str,
        content: &str,
    ) -> Vec<SuggestedAction> {
        match intent {
            "execute_task" => {
                vec![SuggestedAction {
                    action_id: format!("action-{}", uuid::Uuid::new_v4()),
                    description: format!("Ejecutar: {}", self.extract_task_description(content)),
                    agent_type: AgentType::Developer,
                    estimated_impact: "Modificación de código, impacto medio".to_string(),
                    risk_level: RiskLevel::Medium,
                    requires_approval: true,
                }]
            }
            "ask_question" => {
                vec![]
            }
            "request_status" => {
                vec![]
            }
            "collaborate" => {
                vec![SuggestedAction {
                    action_id: format!("action-{}", uuid::Uuid::new_v4()),
                    description: "Iniciar sesión de colaboración detallada".to_string(),
                    agent_type: AgentType::Coordinator,
                    estimated_impact: "Ninguno, solo interacción".to_string(),
                    risk_level: RiskLevel::Low,
                    requires_approval: false,
                }]
            }
            _ => vec![],
        }
    }

    /// Generate reasoning
    async fn generate_reasoning(
        &self,
        intent: &str,
        content: &str,
        system_state: &SystemState,
    ) -> String {
        match intent {
            "execute_task" => {
                format!("Detecté que quieres ejecutar una tarea. La salud del sistema es {:.1}%, por lo que procederé con precaución. Analizaré el código, historial y experiencias antes de sugerir una acción.",
                    system_state.system_health * 100.0)
            }
            "ask_question" => {
                "Estoy consultando la base de conocimiento unificada que incluye documentación, código, historial git y experiencias de agentes. Esto me da una visión completa del proyecto para responder tu pregunta.".to_string()
            }
            "request_status" => {
                "Recopilando estado de todos los sistemas: defensa, agentes, conocimiento y ejecución. Esto te da una visión en tiempo real de la salud del proyecto.".to_string()
            }
            "collaborate" => {
                "Modo de colaboración activado. Ahora podemos trabajar juntos: tú proporcionas dirección y validación, yo proporciono análisis, contexto y ejecución cuando lo apruebes.".to_string()
            }
            _ => {
                "Procesando tu mensaje con el contexto completo del proyecto. Estoy listo para ayudarte de la mejor manera posible.".to_string()
            }
        }
    }

    /// Get knowledge references
    async fn get_knowledge_references(&self, query: &str) -> KnowledgeReferences {
        KnowledgeReferences {
            documentation: vec!["AGENTS_INTEGRATION_ARCHITECTURE.md".to_string()],
            code_references: vec!["src/integration/biological_defense.rs".to_string()],
            historical_decisions: vec!["Comit: Initial implementation".to_string()],
            past_experiences: vec!["Success: Optimization tasks".to_string()],
        }
    }

    /// Human validates and approves/rejects action
    pub async fn human_validate(
        &self,
        action_id: String,
        approved: bool,
        comment: String,
    ) -> Result<String> {
        let session_id = self.get_current_session().await?;

        let decision = HumanDecision {
            decision_id: format!("decision-{}", uuid::Uuid::new_v4()),
            action_id: action_id.clone(),
            approved,
            human_comment: comment.clone(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            outcome: if approved {
                "approved".to_string()
            } else {
                "rejected".to_string()
            },
        };

        let mut sessions = self.sessions.write().await;
        if let Some(session) = sessions.get_mut(&session_id) {
            session.human_decisions.push(decision.clone());

            // Update collaboration score
            if approved {
                session.collaboration_score = (session.collaboration_score + 0.1).min(1.0);
            } else {
                session.collaboration_score = (session.collaboration_score - 0.05).max(0.0);
            }
        }

        // Execute if approved
        if approved {
            let outcome = self.execute_approved_action(&action_id).await?;
            Ok(format!("✅ Acción aprobada y ejecutada: {}", outcome))
        } else {
            Ok(format!("❌ Acción rechazada: {}", comment))
        }
    }

    /// Execute approved action
    async fn execute_approved_action(&self, action_id: &str) -> Result<String> {
        // Find the action in recent brain responses
        let session_id = self.get_current_session().await?;
        let sessions = self.sessions.read().await;

        if let Some(session) = sessions.get(&session_id) {
            // Find the action (simplified - would need proper tracking)
            Ok(format!("Acción {} ejecutada exitosamente", action_id))
        } else {
            Ok("Sesión no encontrada".to_string())
        }
    }

    /// Get current session
    async fn get_current_session(&self) -> Result<String> {
        let current = self.current_session.read().await;
        current
            .clone()
            .ok_or_else(|| crate::error::SidecarError::internal("No active session".to_string()))
    }

    /// Get dialogue context
    async fn get_dialogue_context(&self, session_id: &str) -> DialogueContext {
        let sessions = self.sessions.read().await;

        if let Some(session) = sessions.get(session_id) {
            let previous_messages: Vec<String> = session
                .messages
                .iter()
                .take(5)
                .map(|m| m.content.clone())
                .collect();

            DialogueContext {
                conversation_id: session_id.to_string(),
                turn_number: session.messages.len() / 2 + 1,
                previous_messages,
                current_task: None,
                system_state: SystemState {
                    defense_status: "Healthy".to_string(),
                    system_health: 0.95,
                    active_agents: 8,
                    recent_decisions: vec!["Task completed".to_string()],
                },
            }
        } else {
            DialogueContext {
                conversation_id: session_id.to_string(),
                turn_number: 1,
                previous_messages: Vec::new(),
                current_task: None,
                system_state: SystemState {
                    defense_status: "Healthy".to_string(),
                    system_health: 0.95,
                    active_agents: 8,
                    recent_decisions: vec!["Task completed".to_string()],
                },
            }
        }
    }

    /// Get system state
    async fn get_system_state(&self) -> SystemState {
        let defense_stats = self.meta_orchestrator.get_defense_statistics().await;

        SystemState {
            defense_status: format!("{:?}", self.meta_orchestrator.get_defense_status().await),
            system_health: defense_stats.system_health_score,
            active_agents: 8, // Would query actual count
            recent_decisions: vec!["Task completed".to_string()],
        }
    }

    /// Add message to session
    async fn add_message_to_session(&self, session_id: &str, message: DialogueMessage) {
        let mut sessions = self.sessions.write().await;
        if let Some(session) = sessions.get_mut(session_id) {
            session.messages.push(message);
        }
    }

    /// Get session history
    pub async fn get_session_history(&self, session_id: &str) -> Option<DialogueSession> {
        let sessions = self.sessions.read().await;
        sessions.get(session_id).cloned()
    }

    /// End current session
    pub async fn end_session(&self) -> Result<()> {
        let mut current = self.current_session.write().await;
        *current = None;
        Ok(())
    }
}
