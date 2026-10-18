//! Response Processor - Procesa respuestas de Devin

use super::{KnowledgeGraph, TrainingResponse};
use std::sync::Arc;

/// Procesador de respuestas
pub struct ResponseProcessor {
    knowledge_graph: Arc<tokio::sync::RwLock<KnowledgeGraph>>,
}

impl ResponseProcessor {
    pub fn new(knowledge_graph: Arc<tokio::sync::RwLock<KnowledgeGraph>>) -> Self {
        Self { knowledge_graph }
    }

    /// Validar respuesta de Devin
    pub async fn validate_response(
        &self,
        response: &TrainingResponse,
    ) -> Result<ValidationResult, String> {
        let mut validation = ValidationResult {
            is_valid: true,
            confidence_score: response.confidence,
            issues: Vec::new(),
            suggestions: Vec::new(),
        };

        // Validar que haya código si el topic lo requiere
        if response.code.is_none() {
            validation.issues.push("No code provided".to_string());
            validation.is_valid = false;
        }

        // Validar que la respuesta no esté vacía
        if response.answer.trim().is_empty() {
            validation.issues.push("Empty answer".to_string());
            validation.is_valid = false;
        }

        // Validar confianza mínima
        if response.confidence < 0.5 {
            validation.issues.push("Low confidence".to_string());
            validation
                .suggestions
                .push("Consider adding more context or examples".to_string());
        }

        Ok(validation)
    }

    /// Guardar respuesta en knowledge graph
    pub async fn store_response(&self, response: &TrainingResponse) -> Result<(), String> {
        let code = response.code.clone().unwrap_or_default();

        // Extraer conceptos de la respuesta
        let concepts = self.extract_concepts_from_response(response);

        // Crear nodo de conocimiento
        let node = super::KnowledgeNode {
            id: response.question_id.clone(),
            concept: concepts.first().unwrap_or(&"general".to_string()).clone(),
            code_pattern: code,
            explanation: response.explanation.clone(),
            related_concepts: concepts.iter().skip(1).cloned().collect(),
            confidence: response.confidence,
            usage_count: 0,
            last_used: chrono::Utc::now(),
        };

        // Agregar al knowledge graph
        let mut graph = self.knowledge_graph.write().await;
        graph.add_node(node);

        Ok(())
    }

    /// Extraer conceptos de la respuesta
    fn extract_concepts_from_response(&self, response: &TrainingResponse) -> Vec<String> {
        let mut concepts = response.concepts_covered.clone();

        // Si no hay conceptos cubiertos, extraer del answer
        if concepts.is_empty() {
            concepts = Self::extract_keywords(&response.answer);
        }

        concepts
    }

    /// Extraer keywords del texto
    fn extract_keywords(text: &str) -> Vec<String> {
        let keywords = vec![
            "struct",
            "enum",
            "trait",
            "impl",
            "fn",
            "async",
            "await",
            "ownership",
            "borrow",
            "lifetime",
            "unsafe",
            "mutex",
            "arc",
            "merkle",
            "hash",
            "consensus",
            "block",
            "transaction",
            "p2p",
            "network",
            "peer",
            "swarm",
            "protocol",
        ];

        let text_lower = text.to_lowercase();

        keywords
            .into_iter()
            .filter(|k| text_lower.contains(k))
            .map(|s| s.to_string())
            .collect()
    }
}

/// Resultado de validación
#[derive(Debug, Clone)]
pub struct ValidationResult {
    pub is_valid: bool,
    pub confidence_score: f64,
    pub issues: Vec<String>,
    pub suggestions: Vec<String>,
}
