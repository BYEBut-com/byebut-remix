//! Chat with Sources
//!
//! Implements RAG (Retrieval-Augmented Generation) for chatting with sources.
//! Reuses existing HybridRAG and LocalKnowledgeBase systems.

use super::citations::Citation;
use crate::modules::unified_knowledge_engine::HybridRAG;
use crate::modules::unified_knowledge_engine::{KnowledgeChunk, LocalKnowledgeBase};
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

/// A chat session with sources
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSession {
    pub id: Uuid,
    pub sources: Vec<super::Source>,
    pub messages: Vec<ChatMessage>,
    pub context: ChatContext,
}

/// Context for the chat session
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatContext {
    pub topic: String,
    pub language: String,
    pub last_updated: DateTime<Utc>,
}

/// A message in the chat
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: Uuid,
    pub role: ChatRole,
    pub content: String,
    pub citations: Vec<Citation>,
    pub timestamp: DateTime<Utc>,
}

/// Role of the message sender
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ChatRole {
    User,
    Assistant,
}

/// Engine for chat with sources
/// Wraps existing HybridRAG for research/education use case
pub struct ChatEngine {
    rag_system: HybridRAG,
    knowledge_base: LocalKnowledgeBase,
}

impl ChatEngine {
    pub fn new(rag_system: HybridRAG, knowledge_base: LocalKnowledgeBase) -> Self {
        Self {
            rag_system,
            knowledge_base,
        }
    }

    /// Create a new chat session
    pub async fn create_session(&self, sources: Vec<super::Source>) -> Result<ChatSession> {
        let session_id = Uuid::new_v4();

        // Index sources in knowledge base
        for source in &sources {
            let content = match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            };

            // Split content into chunks (simple approach)
            let chunks: Vec<&str> = content.split("\n\n").filter(|s| !s.is_empty()).collect();

            for (i, chunk_text) in chunks.iter().enumerate() {
                let mut metadata = HashMap::new();
                metadata.insert(
                    "source_type".to_string(),
                    match source {
                        super::Source::Pdf { .. } => "pdf",
                        super::Source::Docx { .. } => "docx",
                        super::Source::Web { .. } => "web",
                        super::Source::Audio { .. } => "audio",
                        super::Source::Video { .. } => "video",
                        super::Source::Text { .. } => "text",
                    }
                    .to_string(),
                );

                let chunk = KnowledgeChunk {
                    id: format!("{}-{}", session_id, i),
                    content: chunk_text.to_string(),
                    chunk_type: "document".to_string(), // Using document as chunk type
                    metadata,
                    embedding: None, // Will be computed by LocalKnowledgeBase if needed
                    created_at: Utc::now(),
                };

                self.knowledge_base.store_chunk(chunk).await?;
            }
        }

        Ok(ChatSession {
            id: session_id,
            sources,
            messages: vec![],
            context: ChatContext {
                topic: String::new(),
                language: "ES".to_string(),
                last_updated: Utc::now(),
            },
        })
    }

    /// Send a message and get response
    /// Delegates to HybridRAGSystem for retrieval and generation
    pub async fn send_message(&self, session_id: Uuid, message: &str) -> Result<ChatMessage> {
        // Use HybridRAG for processing
        let user_id = session_id.to_string();
        let rag_result = self.rag_system.process_message(message, &user_id).await?;

        Ok(ChatMessage {
            id: Uuid::new_v4(),
            role: ChatRole::Assistant,
            content: rag_result.final_response,
            citations: vec![], // Citations extracted from RAGProcessingResult if available
            timestamp: Utc::now(),
        })
    }

    /// Get citations for a message
    pub async fn get_citations(&self, _message: &ChatMessage) -> Result<Vec<Citation>> {
        // For now, return empty citations
        // In the future, this would extract from RAGProcessingResult.retrieved_context
        Ok(vec![])
    }
}
