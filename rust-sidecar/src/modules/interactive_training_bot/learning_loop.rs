//! Learning Loop - Loop de aprendizaje continuo

use super::response_processor::ValidationResult;
use super::{KnowledgeGraph, TrainingResponse};
use std::sync::Arc;

/// Loop de aprendizaje
pub struct LearningLoop {
    knowledge_graph: Arc<tokio::sync::RwLock<KnowledgeGraph>>,
    learning_rate: f64,
}

impl LearningLoop {
    pub fn new(knowledge_graph: Arc<tokio::sync::RwLock<KnowledgeGraph>>) -> Self {
        Self {
            knowledge_graph,
            learning_rate: 0.1, // 10% incremento por feedback positivo
        }
    }

    /// Aprender de la respuesta de Devin
    pub async fn learn_from_response(
        &self,
        response: &TrainingResponse,
        validation: &ValidationResult,
    ) -> Result<(), String> {
        tracing::info!(
            "[LearningLoop] Learning from response, confidence: {}, valid: {}",
            response.confidence,
            validation.is_valid
        );

        // Si la respuesta es válida, incrementar confianza
        if validation.is_valid {
            self.increment_confidence(&response.question_id, response.confidence)
                .await?;
        }

        // Si hay issues, ajustar conceptos
        if !validation.issues.is_empty() {
            self.adjust_for_issues(&response.question_id, &validation.issues)
                .await?;
        }

        // Aplicar suggestions
        if !validation.suggestions.is_empty() {
            self.apply_suggestions(&response.question_id, &validation.suggestions)
                .await?;
        }

        Ok(())
    }

    /// Incrementar confianza de un nodo
    async fn increment_confidence(
        &self,
        node_id: &str,
        current_confidence: f64,
    ) -> Result<(), String> {
        let mut graph = self.knowledge_graph.write().await;

        // Incrementar confianza con learning rate
        let new_confidence = (current_confidence + self.learning_rate).min(1.0);
        graph.update_node_confidence(node_id, new_confidence);
        graph.increment_node_usage(node_id);

        tracing::info!(
            "[LearningLoop] Incremented confidence for node {} to {}",
            node_id,
            new_confidence
        );

        Ok(())
    }

    /// Ajustar por issues encontrados
    async fn adjust_for_issues(&self, node_id: &str, issues: &[String]) -> Result<(), String> {
        let mut graph = self.knowledge_graph.write().await;

        // Reducir confianza si hay issues
        let current_confidence = graph
            .nodes
            .get(node_id)
            .map(|n| n.confidence)
            .unwrap_or(1.0);
        let new_confidence = (current_confidence - (issues.len() as f64 * 0.05)).max(0.0);
        graph.update_node_confidence(node_id, new_confidence);

        tracing::warn!(
            "[LearningLoop] Adjusted confidence for node {} due to issues: {:?}",
            node_id,
            issues
        );

        Ok(())
    }

    /// Aplicar suggestions
    async fn apply_suggestions(&self, node_id: &str, suggestions: &[String]) -> Result<(), String> {
        tracing::info!(
            "[LearningLoop] Applying suggestions for node {}: {:?}",
            node_id,
            suggestions
        );

        // En una implementación completa, esto podría:
        // - Agregar nuevos conceptos relacionados
        // - Expandir la explicación
        // - Mejorar el code pattern

        Ok(())
    }

    /// Consolidar conocimiento periódicamente
    pub async fn consolidate_knowledge(&self) -> Result<(), String> {
        let _graph = self.knowledge_graph.read().await;

        // En una implementación completa:
        // - Combinar nodos similares
        // - Eliminar nodos duplicados
        // - Optimizar relaciones

        tracing::info!("[LearningLoop] Knowledge consolidation completed");

        Ok(())
    }
}
