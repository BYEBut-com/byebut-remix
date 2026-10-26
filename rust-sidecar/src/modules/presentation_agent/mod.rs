//! Presentation Agent - Socio Fundador Local Cerrado
//!
//! Sistema de IA local cerrado que actúa como socio fundador en presentaciones,
//! con memoria contextual, RAG + Fine-tuning, detección emocional en tiempo real,
//! y capacidad de persuasión. 100% local, sin dependencia de OpenAI/Anthropic.
//!
//! Componentes:
//! - llm_client: Cliente LLM local (Candle + Mistral 7B)
//! - rag_engine: RAG Engine (Embeddings + LanceDB)
//! - context_engine: Memoria conversacional
//! - emotional_engine: Detección emocional en tiempo real
//! - presentation_generator: Generación de slides y speeches
//! - realtime_orchestrator: Coordinador en tiempo real

pub mod llm_client;
pub mod rag_engine;
pub mod context_engine;
pub mod emotional_engine;
pub mod presentation_generator;
pub mod realtime_orchestrator;

pub use llm_client::PresentationLLMClient;
pub use rag_engine::RAGEngine;
pub use context_engine::ContextEngine;
pub use emotional_engine::EmotionalIntelligenceEngine;
pub use presentation_generator::PresentationGenerator;
pub use realtime_orchestrator::RealTimeOrchestrator;
