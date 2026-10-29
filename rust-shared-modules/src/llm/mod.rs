//! LLM Integration - Ollama client
//!
//! Cliente que usa Ollama para ejecutar Mistral 7B Q4_K_M en CPU
//! sin requerir GPU.

pub mod ollama;

pub use ollama::{ModelInfo, OllamaClient, OllamaConfig, MAX_GENERATION_TOKENS};
