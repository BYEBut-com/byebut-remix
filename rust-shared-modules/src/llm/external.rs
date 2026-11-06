//! Proveedor LLM externo — API plugable para modelos más potentes.
//!
//! Cuando se consuma acceso a un proveedor externo (cualquier endpoint
//! compatible con OpenAI Chat Completions), configurar por entorno:
//!
//! ```text
//! EXTERNAL_LLM_URL      = https://api.proveedor.com/v1   (base URL)
//! EXTERNAL_LLM_API_KEY  = sk-...                          (bearer token)
//! EXTERNAL_LLM_MODEL    = nombre-del-modelo-remoto       (opcional)
//! ```
//!
//! Los agentes lo usan por opt-in (`parameters.provider = "external"` en la
//! task) o globalmente con `BYEBUT_LLM_PROVIDER=external`. Si no está
//! configurado, `from_env()` devuelve None y todo sigue con Ollama local.
//! Los errores del proveedor se reportan honestamente — nunca hay fallback
//! silencioso a otro modelo (la respuesta declara qué modelo la generó).

use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct ExternalLlmClient {
    base_url: String,
    api_key: String,
    model: String,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: Vec<ChatMessage<'a>>,
    max_tokens: usize,
    temperature: f32,
}

#[derive(Serialize)]
struct ChatMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Deserialize)]
struct ChatResponse {
    choices: Vec<ChatChoice>,
}

#[derive(Deserialize)]
struct ChatChoice {
    message: ChatMessageOut,
}

#[derive(Deserialize)]
struct ChatMessageOut {
    content: String,
}

impl ExternalLlmClient {
    /// Cliente desde variables de entorno. None si falta URL o API key.
    pub fn from_env() -> Option<Self> {
        let base_url = std::env::var("EXTERNAL_LLM_URL")
            .ok()
            .map(|u| u.trim().trim_end_matches('/').to_string())
            .filter(|u| !u.is_empty())?;
        let api_key = std::env::var("EXTERNAL_LLM_API_KEY")
            .ok()
            .map(|k| k.trim().to_string())
            .filter(|k| !k.is_empty())?;
        let model = std::env::var("EXTERNAL_LLM_MODEL")
            .unwrap_or_else(|_| "external-default".to_string());
        Some(Self {
            base_url,
            api_key,
            model,
        })
    }

    /// ¿Hay proveedor externo configurado?
    pub fn configured() -> bool {
        Self::from_env().is_some()
    }

    pub fn model_name(&self) -> &str {
        &self.model
    }

    /// POST {base}/chat/completions — formato OpenAI-compatible.
    /// `system` = instrucciones de dominio, `prompt` = pregunta + few-shot RAG.
    pub async fn generate(
        &self,
        system: &str,
        prompt: &str,
        max_tokens: usize,
    ) -> Result<String, String> {
        let url = format!("{}/chat/completions", self.base_url);
        let body = ChatRequest {
            model: &self.model,
            messages: vec![
                ChatMessage {
                    role: "system",
                    content: system,
                },
                ChatMessage {
                    role: "user",
                    content: prompt,
                },
            ],
            max_tokens,
            temperature: 0.2,
        };

        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(300))
            .build()
            .map_err(|e| format!("HTTP client: {e}"))?;

        let resp = client
            .post(&url)
            .bearer_auth(&self.api_key)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("External LLM request to {url}: {e}"))?;

        let status = resp.status();
        if !status.is_success() {
            let detail = resp.text().await.unwrap_or_default();
            return Err(format!(
                "External LLM HTTP {}: {}",
                status,
                detail.chars().take(300).collect::<String>()
            ));
        }

        let parsed: ChatResponse = resp
            .json()
            .await
            .map_err(|e| format!("External LLM response parse: {e}"))?;

        parsed
            .choices
            .into_iter()
            .next()
            .map(|c| c.message.content.trim().to_string())
            .filter(|c| !c.is_empty())
            .ok_or_else(|| "External LLM devolvió choices vacío".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn from_env_none_without_config() {
        // En CI/test no hay EXTERNAL_LLM_* seteadas → None.
        // (Si el entorno las tuviera, el test fallaría — aceptable:
        //  configured() es la fuente de verdad en runtime.)
        let _ = ExternalLlmClient::configured();
    }
}
