//! Context Engine - Memoria Conversacional
//!
//! Sistema de memoria de conversaciones previas, conocimiento compartido,
//! y estado de relación.

use crate::error::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Context Engine
pub struct ContextEngine {
    conversation_history: Arc<RwLock<Vec<ConversationTurn>>>,
    shared_knowledge: Arc<RwLock<SharedKnowledge>>,
    product_context: Arc<RwLock<ProductContext>>,
    relationship_state: Arc<RwLock<RelationshipState>>,
}

/// Turno de conversación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationTurn {
    pub speaker: Speaker,
    pub timestamp: DateTime<Utc>,
    pub content: String,
    pub emotional_state: EmotionalState,
    pub engagement_level: f64, // [0.0, 1.0]
}

/// Hablante
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Speaker {
    Andres,
    Agent,
}

/// Estado emocional
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmotionalState {
    pub confidence: f64,
    pub excitement: f64,
    pub skepticism: f64,
    pub confusion: f64,
    pub interest: f64,
}

/// Conocimiento compartido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharedKnowledge {
    pub codebase_knowledge: Vec<CodeKnowledge>,
    pub business_knowledge: Vec<BusinessKnowledge>,
    pub presentation_history: Vec<PresentationHistory>,
}

/// Conocimiento del código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeKnowledge {
    pub module: String,
    pub description: String,
    pub last_updated: DateTime<Utc>,
}

/// Conocimiento de negocio
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusinessKnowledge {
    pub category: String,
    pub content: String,
    pub last_updated: DateTime<Utc>,
}

/// Historial de presentaciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PresentationHistory {
    pub presentation_id: String,
    pub product: String,
    pub audience: String,
    pub date: DateTime<Utc>,
    pub success_score: f64,
}

/// Contexto del producto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductContext {
    pub product_name: String,
    pub product_type: String,
    pub characteristics: Vec<String>,
}

/// Estado de relación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipState {
    pub trust_level: f64, // [0.0, 1.0]
    pub rapport_score: f64, // [0.0, 1.0]
    pub communication_style: CommunicationStyle,
}

/// Estilo de comunicación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CommunicationStyle {
    Formal,
    Casual,
    Persuasive,
    Technical,
}

impl Default for ContextEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl ContextEngine {
    /// Crear nuevo Context Engine
    pub fn new() -> Self {
        Self {
            conversation_history: Arc::new(RwLock::new(Vec::new())),
            shared_knowledge: Arc::new(RwLock::new(SharedKnowledge::default())),
            product_context: Arc::new(RwLock::new(ProductContext::default())),
            relationship_state: Arc::new(RwLock::new(RelationshipState::default())),
        }
    }
    
    /// Agregar turno de conversación
    pub async fn add_conversation_turn(&self, turn: ConversationTurn) -> Result<()> {
        let mut history = self.conversation_history.write().await;
        history.push(turn);
        Ok(())
    }
    
    /// Obtener historial de conversaciones
    pub async fn get_conversation_history(&self) -> Vec<ConversationTurn> {
        let history = self.conversation_history.read().await;
        history.clone()
    }
    
    /// Agregar conocimiento del código
    pub async fn add_code_knowledge(&self, knowledge: CodeKnowledge) -> Result<()> {
        let mut shared = self.shared_knowledge.write().await;
        shared.codebase_knowledge.push(knowledge);
        Ok(())
    }
    
    /// Obtener conocimiento del código
    pub async fn get_code_knowledge(&self) -> Vec<CodeKnowledge> {
        let shared = self.shared_knowledge.read().await;
        shared.codebase_knowledge.clone()
    }
    
    /// Establecer contexto del producto
    pub async fn set_product_context(&self, context: ProductContext) -> Result<()> {
        let mut product = self.product_context.write().await;
        *product = context;
        Ok(())
    }
    
    /// Obtener contexto del producto
    pub async fn get_product_context(&self) -> ProductContext {
        let product = self.product_context.read().await;
        product.clone()
    }
    
    /// Actualizar estado de relación
    pub async fn update_relationship_state(&self, state: RelationshipState) -> Result<()> {
        let mut relationship = self.relationship_state.write().await;
        *relationship = state;
        Ok(())
    }
    
    /// Obtener estado de relación
    pub async fn get_relationship_state(&self) -> RelationshipState {
        let relationship = self.relationship_state.read().await;
        relationship.clone()
    }
}

impl Default for SharedKnowledge {
    fn default() -> Self {
        Self {
            codebase_knowledge: Vec::new(),
            business_knowledge: Vec::new(),
            presentation_history: Vec::new(),
        }
    }
}

impl Default for ProductContext {
    fn default() -> Self {
        Self {
            product_name: String::new(),
            product_type: String::new(),
            characteristics: Vec::new(),
        }
    }
}

impl Default for RelationshipState {
    fn default() -> Self {
        Self {
            trust_level: 0.5,
            rapport_score: 0.5,
            communication_style: CommunicationStyle::Casual,
        }
    }
}

impl Default for EmotionalState {
    fn default() -> Self {
        Self {
            confidence: 0.5,
            excitement: 0.5,
            skepticism: 0.5,
            confusion: 0.5,
            interest: 0.5,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[tokio::test]
    async fn test_context_engine_creation() {
        let engine = ContextEngine::new();
        
        let turn = ConversationTurn {
            speaker: Speaker::Andres,
            timestamp: Utc::now(),
            content: "Hola, soy Andrés".to_string(),
            emotional_state: EmotionalState::default(),
            engagement_level: 0.8,
        };
        
        engine.add_conversation_turn(turn).await.unwrap();
        
        let history = engine.get_conversation_history().await;
        assert_eq!(history.len(), 1);
    }
    
    #[tokio::test]
    async fn test_code_knowledge() {
        let engine = ContextEngine::new();
        
        let knowledge = CodeKnowledge {
            module: "rust-sidecar".to_string(),
            description: "Sidecar en Rust".to_string(),
            last_updated: Utc::now(),
        };
        
        engine.add_code_knowledge(knowledge).await.unwrap();
        
        let code_knowledge = engine.get_code_knowledge().await;
        assert_eq!(code_knowledge.len(), 1);
    }
    
    #[tokio::test]
    async fn test_product_context() {
        let engine = ContextEngine::new();
        
        let context = ProductContext {
            product_name: "ByeBut".to_string(),
            product_type: "Wellness Platform".to_string(),
            characteristics: vec!["Screen time".to_string(), "CO2 tracking".to_string()],
        };
        
        engine.set_product_context(context).await.unwrap();
        
        let product = engine.get_product_context().await;
        assert_eq!(product.product_name, "ByeBut");
    }
}
