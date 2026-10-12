//! LocalLlamaProvider — adaptador HTTP para motores locales compatibles con Ollama o OpenAI.
//!
//! Variables de entorno:
//!   LOCAL_AI_URL     default http://127.0.0.1:11434
//!   LOCAL_AI_MODEL   default bye-but-local
//!   LOCAL_AI_DIALECT default ollama  (opciones: ollama | openai)
//!
//! Dialect ollama  → POST {url}/api/chat
//! Dialect openai  → POST {url}/v1/chat/completions
//!
//! Timeout fijo: 120 s.

use std::time::Duration;

use async_trait::async_trait;
use serde_json::json;

use super::model_provider::{
    CompletionRequest, CompletionResponse, ModelProvider, ProviderError, ReviewBackend,
};

const DEFAULT_URL: &str = "http://127.0.0.1:11434";
const DEFAULT_MODEL: &str = "bye-but-local";
const DEFAULT_DIALECT: &str = "ollama";
const TIMEOUT_SECS: u64 = 120;

#[derive(Debug, Clone, PartialEq, Eq)]
enum Dialect {
    Ollama,
    OpenAI,
}

/// Provider HTTP para un motor de IA local (Ollama-compatible o OpenAI-compatible).
pub struct LocalLlamaProvider {
    url: String,
    model: String,
    dialect: Dialect,
    http: reqwest::Client,
}

impl LocalLlamaProvider {
    /// Construye el provider leyendo las variables de entorno.
    /// Nunca falla: si las variables no están usa los defaults.
    pub fn from_env() -> Self {
        let url = std::env::var("LOCAL_AI_URL").unwrap_or_else(|_| DEFAULT_URL.to_string());
        let model = std::env::var("LOCAL_AI_MODEL").unwrap_or_else(|_| DEFAULT_MODEL.to_string());
        let dialect_str =
            std::env::var("LOCAL_AI_DIALECT").unwrap_or_else(|_| DEFAULT_DIALECT.to_string());

        let dialect = match dialect_str.to_lowercase().as_str() {
            "openai" => Dialect::OpenAI,
            _ => Dialect::Ollama,
        };

        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(TIMEOUT_SECS))
            .build()
            .expect("Failed to build reqwest client for LocalLlamaProvider");

        LocalLlamaProvider {
            url,
            model,
            dialect,
            http,
        }
    }

    async fn call_ollama(
        &self,
        req: &CompletionRequest,
    ) -> Result<CompletionResponse, ProviderError> {
        let endpoint = format!("{}/api/chat", self.url);

        let mut body = json!({
            "model": self.model,
            "messages": [
                { "role": "system", "content": req.system },
                { "role": "user",   "content": req.user }
            ],
            "stream": false
        });

        if req.json_mode {
            body["format"] = json!("json");
        }

        let resp = self
            .http
            .post(&endpoint)
            .json(&body)
            .send()
            .await
            .map_err(|e| ProviderError::Unreachable(e.to_string()))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let text = resp.text().await.unwrap_or_default();
            return Err(ProviderError::Unreachable(format!("HTTP {status}: {text}")));
        }

        let json: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| ProviderError::Other(format!("Failed to parse Ollama response: {e}")))?;

        let content = json["message"]["content"]
            .as_str()
            .ok_or_else(|| {
                ProviderError::Other("Missing message.content in Ollama response".to_string())
            })?
            .to_string();

        Ok(CompletionResponse { content })
    }

    async fn call_openai_compat(
        &self,
        req: &CompletionRequest,
    ) -> Result<CompletionResponse, ProviderError> {
        let endpoint = format!("{}/v1/chat/completions", self.url);

        let mut body = json!({
            "model": self.model,
            "messages": [
                { "role": "system", "content": req.system },
                { "role": "user",   "content": req.user }
            ],
            "temperature": req.temperature,
            "max_tokens": req.max_tokens
        });

        if req.json_mode {
            body["response_format"] = json!({ "type": "json_object" });
        }

        let resp = self
            .http
            .post(&endpoint)
            .json(&body)
            .send()
            .await
            .map_err(|e| ProviderError::Unreachable(e.to_string()))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let text = resp.text().await.unwrap_or_default();
            return Err(ProviderError::Unreachable(format!("HTTP {status}: {text}")));
        }

        let json: serde_json::Value = resp.json().await.map_err(|e| {
            ProviderError::Other(format!("Failed to parse OpenAI-compat response: {e}"))
        })?;

        let content = json["choices"][0]["message"]["content"]
            .as_str()
            .ok_or_else(|| {
                ProviderError::Other("Missing choices[0].message.content in response".to_string())
            })?
            .to_string();

        Ok(CompletionResponse { content })
    }
}

#[async_trait]
impl ModelProvider for LocalLlamaProvider {
    fn backend(&self) -> ReviewBackend {
        ReviewBackend::Local
    }

    fn model_id(&self) -> &str {
        &self.model
    }

    async fn complete(&self, req: CompletionRequest) -> Result<CompletionResponse, ProviderError> {
        match self.dialect {
            Dialect::Ollama => self.call_ollama(&req).await,
            Dialect::OpenAI => self.call_openai_compat(&req).await,
        }
    }
}
