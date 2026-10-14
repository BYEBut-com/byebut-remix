//! Training Session - Gestión de sesiones de entrenamiento

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

/// Sesión de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingSession {
    pub id: String,
    pub topics: VecDeque<String>,
    pub questions_asked: usize,
    pub max_questions: usize,
    pub started_at: chrono::DateTime<chrono::Utc>,
    pub completed_at: Option<chrono::DateTime<chrono::Utc>>,
}

impl TrainingSession {
    pub fn new(id: String, topics: Vec<String>, max_questions: usize) -> Self {
        Self {
            id,
            topics: topics.into(),
            questions_asked: 0,
            max_questions,
            started_at: chrono::Utc::now(),
            completed_at: None,
        }
    }

    pub fn current_topic(&self) -> Option<String> {
        self.topics.front().cloned()
    }

    pub fn mark_question_answered(&mut self) {
        self.questions_asked += 1;
        
        // Rotar topic después de ciertas preguntas
        if self.questions_asked % 3 == 0 {
            if let Some(topic) = self.topics.pop_front() {
                self.topics.push_back(topic);
            }
        }

        // Marcar como completado si se alcanzó el máximo
        if self.questions_asked >= self.max_questions {
            self.completed_at = Some(chrono::Utc::now());
        }
    }

    pub fn progress(&self) -> f64 {
        if self.max_questions == 0 {
            return 0.0;
        }
        (self.questions_asked as f64) / (self.max_questions as f64)
    }

    pub fn is_complete(&self) -> bool {
        self.questions_asked >= self.max_questions
    }
}
