//! Ollama LLM client (blocking) for Code Clone Army.
//!
//! Talks directly to the local Ollama HTTP API — the CLI is a standalone
//! crate and must not depend on rust-shared-modules.
//!
//! Configuration via environment variables:
//! - CCA_OLLAMA_URL      (default: http://localhost:11434)
//! - CCA_OLLAMA_MODEL    (default: qwen2.5-coder:7b — benchmark 2026-11-10: 3/3 verified vs 0/3 byebut-mistral)
//! - CCA_MAX_TOKENS      (default: 4096)
//! - CCA_OLLAMA_TIMEOUT  (seconds, default: 300)

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct OllamaConfig {
    pub base_url: String,
    pub model: String,
    pub max_tokens: usize,
    pub timeout: Duration,
}

impl Default for OllamaConfig {
    fn default() -> Self {
        Self {
            base_url: std::env::var("CCA_OLLAMA_URL")
                .unwrap_or_else(|_| "http://localhost:11434".to_string())
                .trim_end_matches('/')
                .to_string(),
            model: std::env::var("CCA_OLLAMA_MODEL")
                .unwrap_or_else(|_| "qwen2.5-coder:7b".to_string()),
            max_tokens: std::env::var("CCA_MAX_TOKENS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(4096),
            timeout: Duration::from_secs(
                std::env::var("CCA_OLLAMA_TIMEOUT")
                    .ok()
                    .and_then(|v| v.parse().ok())
                    .unwrap_or(300),
            ),
        }
    }
}

#[derive(Debug, Clone)]
pub struct OllamaClient {
    config: OllamaConfig,
    http: reqwest::blocking::Client,
}

#[derive(Debug, Serialize)]
struct GenerateRequest {
    model: String,
    prompt: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<String>,
    stream: bool,
    options: GenerationOptions,
}

#[derive(Debug, Serialize)]
struct GenerationOptions {
    temperature: f64,
    top_p: f64,
    num_predict: usize,
}

#[derive(Debug, Deserialize)]
struct GenerateResponse {
    response: String,
    done: bool,
}

impl OllamaClient {
    pub fn new(config: OllamaConfig) -> Result<Self> {
        let http = reqwest::blocking::Client::builder()
            .timeout(config.timeout)
            .build()
            .context("Failed to build HTTP client")?;
        Ok(Self { config, http })
    }

    pub fn config(&self) -> &OllamaConfig {
        &self.config
    }

    /// Check that Ollama is reachable.
    pub fn health_check(&self) -> Result<bool> {
        let url = format!("{}/api/tags", self.config.base_url);
        let resp = self
            .http
            .get(&url)
            .send()
            .context("Cannot reach Ollama")?;
        Ok(resp.status().is_success())
    }

    /// Check that the configured model is pulled.
    pub fn check_model(&self) -> Result<bool> {
        let url = format!("{}/api/tags", self.config.base_url);
        let body: serde_json::Value = self
            .http
            .get(&url)
            .send()
            .context("Cannot reach Ollama")?
            .json()
            .context("Failed to parse /api/tags")?;
        let exists = body
            .get("models")
            .and_then(|m| m.as_array())
            .map(|models| {
                models.iter().any(|m| {
                    m.get("name")
                        .and_then(|n| n.as_str())
                        .map(|n| n == self.config.model || n.starts_with(&format!("{}:", self.config.model)))
                        .unwrap_or(false)
                })
            })
            .unwrap_or(false);
        Ok(exists)
    }

    /// Generate text with an explicit system prompt.
    pub fn generate_with_system(
        &self,
        system: &str,
        prompt: &str,
        temperature: f64,
    ) -> Result<String> {
        let url = format!("{}/api/generate", self.config.base_url);
        let request = GenerateRequest {
            model: self.config.model.clone(),
            prompt: prompt.to_string(),
            system: Some(system.to_string()),
            stream: false,
            options: GenerationOptions {
                temperature,
                top_p: 0.9,
                num_predict: self.config.max_tokens,
            },
        };

        let resp = self
            .http
            .post(&url)
            .json(&request)
            .send()
            .context("Failed to send request to Ollama")?;

        if !resp.status().is_success() {
            anyhow::bail!("Ollama error: {}", resp.status());
        }

        let body: GenerateResponse = resp
            .json()
            .context("Failed to parse Ollama response")?;
        if !body.done {
            anyhow::bail!("Ollama response truncated (done=false)");
        }
        Ok(body.response)
    }
}

/// Extract source code from an LLM response.
///
/// Handles markdown fences (```rust ... ```), surrounding prose, and raw code.
/// Returns the best-effort code block.
pub fn extract_code(response: &str) -> String {
    let trimmed = response.trim();

    // Look for fenced code blocks and pick the largest one
    let mut best: Option<&str> = None;
    let mut rest = trimmed;
    while let Some(start) = rest.find("```") {
        let after_open = &rest[start + 3..];
        // Skip optional language tag on the same line
        let content_start = after_open.find('\n').map(|i| i + 1).unwrap_or(0);
        let after_tag = &after_open[content_start..];
        if let Some(end) = after_tag.find("```") {
            let block = after_tag[..end].trim();
            if best.map_or(true, |b| block.len() > b.len()) {
                best = Some(block);
            }
            rest = &after_tag[end + 3..];
        } else {
            break;
        }
    }

    if let Some(code) = best {
        return code.to_string();
    }

    // No fences: if the response looks like prose around code, still return it
    // trimmed — the verifier will catch garbage.
    trimmed.to_string()
}
