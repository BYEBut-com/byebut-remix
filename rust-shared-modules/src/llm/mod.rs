//! LLM Integration - Ollama client
//!
//! Cliente que usa Ollama para ejecutar Mistral 7B Q4_K_M en CPU
//! sin requerir GPU.

pub mod adaptive_memory;
#[cfg(feature = "sqlite")]
pub mod canonical_fts;
pub mod canonical_rag;
pub mod external;
pub mod ollama;
#[cfg(feature = "sqlite")]
pub mod semantic_store;

pub use canonical_rag::{CanonicalDataset, CanonicalExample, BYEBUT_SYSTEM_PROMPT};
pub use external::ExternalLlmClient;
pub use ollama::{ModelInfo, OllamaClient, OllamaConfig, MAX_GENERATION_TOKENS};

/// Alias canonicos post-Ollama: el backend real es rust-llm-sidecar (:8092).
/// `OllamaClient`/`OllamaConfig` quedan como nombres legacy del protocolo.
pub type LlmClient = OllamaClient;
pub type LlmConfig = OllamaConfig;
