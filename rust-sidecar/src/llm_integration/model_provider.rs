//! ModelProvider trait — abstracción sobre backends de LLM para el review semántico.
//!
//! El review path usa este trait directamente; no pasa por AdvancedLLMClient.
//! Groq/OpenAI del producto no cambian.

use async_trait::async_trait;

/// Indica qué tipo de backend usa el provider.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReviewBackend {
    /// Motor local (Ollama, llama.cpp, LM Studio, etc.)
    Local,
    /// LLM de contexto (Groq, OpenAI) — solo como contexto, no como reviewer primario.
    ContextLlm,
}

/// Request hacia un ModelProvider.
#[derive(Debug, Clone)]
pub struct CompletionRequest {
    pub system: String,
    pub user: String,
    pub temperature: f32,
    pub max_tokens: u32,
    /// Si true, le pedimos al modelo que responda JSON puro.
    pub json_mode: bool,
}

/// Respuesta normalizada de un ModelProvider.
#[derive(Debug, Clone)]
pub struct CompletionResponse {
    pub content: String,
}

/// Errores que puede devolver un ModelProvider.
#[derive(Debug, thiserror::Error)]
pub enum ProviderError {
    #[error("Provider unreachable: {0}")]
    Unreachable(String),

    #[error("Response is not valid JSON: {0}")]
    NotJson(String),

    #[error("Provider disabled")]
    Disabled,

    #[error("Other error: {0}")]
    Other(String),
}

/// Trait principal. Implementado por LocalLlamaProvider (y en el futuro por adaptadores de Groq/OpenAI si se quieren usar como contexto).
#[async_trait]
pub trait ModelProvider: Send + Sync {
    fn backend(&self) -> ReviewBackend;
    fn model_id(&self) -> &str;
    async fn complete(&self, req: CompletionRequest) -> Result<CompletionResponse, ProviderError>;
}
