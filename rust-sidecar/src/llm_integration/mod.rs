//! Advanced LLM Integration Module
//!
//! Provides multi-provider LLM support for advanced NLP, code generation,
//! and intelligent reasoning capabilities.

pub mod deepseek_provider;
pub mod llm_client;
pub mod local_llama;
pub mod model_provider;
pub mod rag_system;

pub use deepseek_provider::{infer_device_from_config, DeepSeekProvider};
pub use llm_client::{
    AdvancedLLMClient, ChatMessage, CodeAnalysis, GenerationParams, GenerationResult, LLMConfig,
    LLMProvider, MessageRole, StreamingChunk, TokenUsage, ToolCall, ToolDefinition,
};
pub use rag_system::{
    EmbeddingStats, KnowledgeBase, KnowledgeDocument, RAGConfig, RAGSystem, RetrievalResult,
};
