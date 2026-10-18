//! Interactive Training Bot - Sistema de Mentoría Interactiva
//!
//! El bot se configura con Devin, pregunta a Devin, y aprende de Devin.
//! Devin configura las preguntas, Devin responde, el bot aprende.
//! El usuario solo observa el proceso de entrenamiento.

pub mod knowledge_graph;
pub mod learning_loop;
pub mod question_generator;
pub mod response_processor;
pub mod self_questioning_engine;
pub mod training_session;

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

pub use knowledge_graph::{KnowledgeGraph, KnowledgeNode};
pub use learning_loop::LearningLoop;
pub use question_generator::QuestionGenerator;
pub use response_processor::{ResponseProcessor, ValidationResult};
pub use training_session::TrainingSession;

/// Configuración del Interactive Training Bot
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingBotConfig {
    /// Dominio de entrenamiento (ej: "rust", "blockchain", "consensus")
    pub domain: String,
    /// Nivel de profundidad (1=básico, 2=intermedio, 3=avanzado, 4=experto)
    pub depth_level: u8,
    /// Número de preguntas por sesión
    pub questions_per_session: usize,
    /// Si el bot debe escribir código automáticamente
    pub auto_write_code: bool,
    /// Si el bot debe validar su propio código antes de preguntar
    pub self_validate: bool,
    /// Ruta del knowledge base
    pub knowledge_base_path: String,
}

impl Default for TrainingBotConfig {
    fn default() -> Self {
        Self {
            domain: "rust".to_string(),
            depth_level: 3,
            questions_per_session: 10,
            auto_write_code: true,
            self_validate: true,
            knowledge_base_path: "./data/training_knowledge".to_string(),
        }
    }
}

/// Pregunta de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingQuestion {
    pub id: String,
    pub topic: String,
    pub question: String,
    pub context: Option<String>,
    pub expected_concepts: Vec<String>,
    pub difficulty: u8,
    pub code_template: Option<String>,
}

/// Respuesta de entrenamiento (de Devin)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingResponse {
    pub question_id: String,
    pub answer: String,
    pub code: Option<String>,
    pub explanation: String,
    pub concepts_covered: Vec<String>,
    pub confidence: f64,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Interactive Training Bot
pub struct InteractiveTrainingBot {
    config: TrainingBotConfig,
    knowledge_graph: Arc<RwLock<KnowledgeGraph>>,
    question_generator: Arc<QuestionGenerator>,
    response_processor: Arc<ResponseProcessor>,
    learning_loop: Arc<LearningLoop>,
    current_session: Arc<RwLock<Option<TrainingSession>>>,
}

impl InteractiveTrainingBot {
    pub fn new(config: TrainingBotConfig) -> Self {
        let knowledge_graph = Arc::new(RwLock::new(KnowledgeGraph::new(
            &config.knowledge_base_path,
        )));
        let question_generator = Arc::new(QuestionGenerator::new(
            config.domain.clone(),
            config.depth_level,
        ));
        let response_processor = Arc::new(ResponseProcessor::new(knowledge_graph.clone()));
        let learning_loop = Arc::new(LearningLoop::new(knowledge_graph.clone()));

        Self {
            config,
            knowledge_graph,
            question_generator,
            response_processor,
            learning_loop,
            current_session: Arc::new(RwLock::new(None)),
        }
    }

    /// Iniciar una nueva sesión de entrenamiento (configurada por Devin)
    pub async fn start_session(&self, topics: Vec<String>) -> Result<String, String> {
        tracing::info!(
            "[TrainingBot] Starting training session for topics: {:?}",
            topics
        );

        let session = TrainingSession::new(
            uuid::Uuid::new_v4().to_string(),
            topics,
            self.config.questions_per_session,
        );

        *self.current_session.write().await = Some(session.clone());

        Ok(session.id)
    }

    /// Obtener la siguiente pregunta (el bot pregunta a Devin)
    pub async fn get_next_question(&self) -> Result<TrainingQuestion, String> {
        let session = self.current_session.read().await;
        let session = session.as_ref().ok_or("No active session")?;

        if session.questions_asked >= session.max_questions {
            return Err("Session completed".to_string());
        }

        let topic = session.current_topic().ok_or("No topics remaining")?;
        let question = self.question_generator.generate_question(&topic).await?;

        Ok(question)
    }

    /// Procesar respuesta de Devin (el bot aprende)
    pub async fn process_response(&self, response: TrainingResponse) -> Result<(), String> {
        tracing::info!(
            "[TrainingBot] Processing response from Devin for question: {}",
            response.question_id
        );

        // Validar respuesta
        let validation = self.response_processor.validate_response(&response).await?;

        // Guardar en knowledge graph
        self.response_processor.store_response(&response).await?;

        // Ejecutar learning loop
        self.learning_loop
            .learn_from_response(&response, &validation)
            .await?;

        // Actualizar sesión
        let mut session = self.current_session.write().await;
        if let Some(ref mut s) = *session {
            s.mark_question_answered();
        }

        Ok(())
    }

    /// Generar código basado en conocimiento entrenado
    pub async fn generate_code(&self, prompt: &str) -> Result<String, String> {
        tracing::info!(
            "[TrainingBot] Generating code from trained knowledge for: {}",
            prompt
        );

        let knowledge = self.knowledge_graph.read().await;
        knowledge.generate_code(prompt).await
    }

    /// Obtener estadísticas de entrenamiento
    pub async fn get_training_stats(&self) -> TrainingStats {
        let knowledge = self.knowledge_graph.read().await;
        let session = self.current_session.read().await;

        TrainingStats {
            total_concepts_learned: knowledge.concept_count(),
            total_code_patterns: knowledge.pattern_count(),
            session_progress: session.as_ref().map(|s| s.progress()).unwrap_or(0.0),
            knowledge_coverage: knowledge.coverage(&self.config.domain),
        }
    }
}

/// Estadísticas de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingStats {
    pub total_concepts_learned: usize,
    pub total_code_patterns: usize,
    pub session_progress: f64,
    pub knowledge_coverage: f64,
}
