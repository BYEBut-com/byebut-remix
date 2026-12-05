//! Game Dev LLM — wrapper sobre Ollama compartido (rust-shared-modules)
//!
//! Config por env (mismo contrato que rust-prediction-sidecar):
//! - BYEBUT_LLM_URL         (canonical; default http://127.0.0.1:11434)
//! - BYEBUT_LLM_MODEL       (default openai/gpt-oss-120b)
//! - BYEBUT_LLM_TIMEOUT     (default 420s)
//! - BYEBUT_MAX_TOKENS      (default 2000)
//! Legacy aliases (siguen funcionando): BYEBUT_OLLAMA_URL/_MODEL/_TIMEOUT,
//! OLLAMA_URL.

use rust_shared_modules::llm::{OllamaClient, OllamaConfig};
use std::time::Duration;

pub struct GameDevLlm {
    client: OllamaClient,
    model: String,
}

impl GameDevLlm {
    /// Cliente con un modelo explícito (routing por tarea: qwen2.5-coder
    /// para traducción, modelo chico para drafts rápidos, etc.).
    pub fn with_model(model: String) -> Self {
        let timeout_secs = std::env::var("BYEBUT_LLM_TIMEOUT")
            .ok()
            .or_else(|| std::env::var("BYEBUT_OLLAMA_TIMEOUT").ok())
            .and_then(|v| v.parse::<u64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or(420);
        let config = OllamaConfig {
            base_url: std::env::var("BYEBUT_LLM_URL")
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
                .unwrap_or_else(|| "http://127.0.0.1:11434".to_string())
                .trim_end_matches('/')
                .to_string(),
            model: model.trim().to_string(),
            timeout: Duration::from_secs(timeout_secs),
        };
        let model = config.model.clone();
        Self {
            client: OllamaClient::new(config),
            model,
        }
    }

    /// Modelo para drafts rápidos (env BYEBUT_GAME_DEV_FAST_MODEL,
    /// default qwen2.5:1.5b-instruct — el más chico disponible).
    pub fn fast_model() -> String {
        std::env::var("BYEBUT_GAME_DEV_FAST_MODEL")
            .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string())
    }

    /// Modelo por tarea: env_var si está seteada, si no `default`.
    pub fn task_model(env_var: &str, default: &str) -> String {
        std::env::var(env_var)
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| default.to_string())
    }

    pub fn model_name(&self) -> &str {
        &self.model
    }

    pub async fn generate(
        &self,
        system: &str,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<String, String> {
        self.client
            .generate_with_system(system, prompt, max_tokens)
            .await
    }
}
