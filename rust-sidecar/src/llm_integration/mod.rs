//! Advanced LLM Integration Module
//! 
//! Provides multi-provider LLM support for advanced NLP, code generation,
//! and intelligent reasoning capabilities.

pub mod llm_client;
pub mod rag_system;
pub mod model_provider;
pub mod local_llama;

pub use llm_client::{
    AdvancedLLMClient, LLMProvider, ChatMessage, MessageRole,
    GenerationParams, GenerationResult, ToolDefinition, ToolCall,
    CodeAnalysis, LLMConfig, StreamingChunk, TokenUsage
};
pub use rag_system::{RAGSystem, RAGConfig, RetrievalResult, EmbeddingStats, KnowledgeDocument, KnowledgeBase};
