//! Presentation LLM Client - Cliente LLM con RAG
//!
//! Cliente LLM usando Ollama + RAG para conocimiento del código ByeBut.
//! Opera 100% local sin dependencia de APIs externas.
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use crate::error::{Result, SidecarError};
use crate::modules::byebut_rag::ByeButRag;
use crate::modules::ollama_client::OllamaClient;
use std::sync::Arc;

/// Cliente LLM para Presentation Agent con RAG
pub struct PresentationLLMClient {
    ollama_client: OllamaClient,
    rag: Option<Arc<ByeButRag>>,
    use_rag: bool,
}

/// Configuración del LLM
#[derive(Debug, Clone)]
pub struct PresentationLLMConfig {
    pub ollama_url: String,
    pub ollama_model: String,
    pub rag_enabled: bool,
    pub rag_dataset_path: String,
}

impl Default for PresentationLLMConfig {
    fn default() -> Self {
        Self {
            ollama_url: std::env::var("BYEBUT_LLM_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
                .or_else(|| {
                    std::env::var("BYEBUT_OLLAMA_URL")
                        .ok()
                        .filter(|u| !u.trim().is_empty())
                })
                .or_else(|| {
                    std::env::var("OLLAMA_URL")
                        .ok()
                        .filter(|u| !u.trim().is_empty())
                })
                .unwrap_or_else(|| "http://127.0.0.1:11434".to_string()),
            ollama_model: "mistral:7b-instruct-q4_K_M".to_string(),
            rag_enabled: true,
            rag_dataset_path: "byebut_code_dataset.jsonl".to_string(),
        }
    }
}

impl PresentationLLMClient {
    /// Crear nuevo cliente LLM para Presentation Agent
    pub fn new(config: PresentationLLMConfig) -> Result<Self> {
        let ollama_config = crate::modules::ollama_client::OllamaConfig {
            base_url: config.ollama_url,
            model: config.ollama_model,
            timeout: std::time::Duration::from_secs(120),
        };

        let ollama_client = OllamaClient::new(ollama_config);

        // Cargar RAG si está habilitado
        let rag = if config.rag_enabled {
            let mut rag = ByeButRag::new();
            match rag.load_dataset(&config.rag_dataset_path) {
                Ok(_) => Some(Arc::new(rag)),
                Err(e) => {
                    println!("⚠️ No se pudo cargar RAG: {}", e);
                    None
                }
            }
        } else {
            None
        };

        Ok(Self {
            ollama_client,
            rag,
            use_rag: config.rag_enabled,
        })
    }

    /// Generar texto (sin RAG)
    pub async fn generate(&self, prompt: &str) -> Result<String> {
        self.ollama_client
            .generate(prompt)
            .await
            .map_err(|e| SidecarError::Other(e))
    }

    /// Generar texto con RAG (con conocimiento del código ByeBut)
    pub async fn generate_with_rag(&self, query: &str) -> Result<String> {
        if !self.use_rag {
            return self.generate(query).await;
        }
        let Some(rag) = self.rag.as_ref() else {
            return self.generate(query).await;
        };

        rag.generate_with_rag(query, &self.ollama_client)
            .await
            .map_err(|e| SidecarError::Other(e))
    }

    /// Generar texto con streaming
    pub async fn generate_stream<F>(&self, prompt: &str, callback: F) -> Result<String>
    where
        F: FnMut(String),
    {
        self.ollama_client
            .generate_stream(prompt, callback)
            .await
            .map_err(|e| SidecarError::Other(e))
    }

    /// Generar texto con RAG y streaming
    pub async fn generate_with_rag_stream<F>(&self, query: &str, callback: F) -> Result<String>
    where
        F: FnMut(String),
    {
        if !self.use_rag {
            return self.generate_stream(query, callback).await;
        }
        let Some(rag) = self.rag.as_ref() else {
            return self.generate_stream(query, callback).await;
        };

        // Buscar contexto
        let relevant_docs = rag.search(query, 1);

        if relevant_docs.is_empty() {
            return self.generate_stream(query, callback).await;
        }

        // Construir prompt con contexto
        let context = relevant_docs[0].get_content();
        let context_limited = if context.len() > 500 {
            &context[..500]
        } else {
            context
        };

        let prompt = format!(
            "Contexto: {}\n\nPregunta: {}\n\nResponde brevemente.",
            context_limited, query
        );

        self.ollama_client
            .generate_stream(&prompt, callback)
            .await
            .map_err(|e| SidecarError::Other(e))
    }

    /// Verificar si RAG está habilitado
    pub fn is_rag_enabled(&self) -> bool {
        self.use_rag && self.rag.is_some()
    }

    /// Obtener estadísticas del RAG
    pub fn rag_stats(&self) -> Option<crate::modules::byebut_rag::RagStats> {
        self.rag.as_ref().map(|rag| rag.stats())
    }
}
