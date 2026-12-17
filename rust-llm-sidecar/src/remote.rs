//! Provider remoto — APIs LLM OpenAI-compatible (DeepSeek, Groq, xAI/Grok,
//! OpenAI, Mistral).
//!
//! Modelos con `source == "remote:<provider>"` en el registry NO spawnean
//! runners llama-server: las llamadas se forwardean a la API remota y se
//! traducen al protocolo Ollama. Política: cero llama.cpp — si el remoto
//! falla, error honesto, nunca fallback local.
//!
//! Env por provider: `{PREFIX}_API_KEY` (requerida para listar/usar sus
//! modelos), `{PREFIX}_API_BASE_URL` (override del default), `{PREFIX}_MODEL`.

use serde_json::{json, Value};

#[derive(Debug, Clone)]
pub struct RemoteProvider {
    /// Id interno: deepseek | groq | xai | openai | mistral
    pub id: &'static str,
    /// Prefijo de env vars.
    pub env_prefix: &'static str,
    /// Base URL default (OpenAI-compatible, sin /chat/completions).
    pub default_base_url: &'static str,
    /// Modelos remotos que se registran cuando hay API key.
    pub models: &'static [&'static str],
}

/// Tabla de providers remotos soportados. Agregar uno = una línea acá
/// + env vars; el resto del pipeline (api.rs, billing, streaming) es genérico.
pub fn providers() -> Vec<RemoteProvider> {
    vec![
        RemoteProvider {
            id: "deepseek",
            env_prefix: "DEEPSEEK",
            default_base_url: "https://api.deepseek.com",
            models: &["deepseek-chat", "deepseek-reasoner"],
        },
        RemoteProvider {
            id: "groq",
            env_prefix: "GROQ",
            default_base_url: "https://api.groq.com/openai/v1",
            models: &[
                "openai/gpt-oss-120b",
                "openai/gpt-oss-20b",
                "qwen/qwen3.8-27b",
            ],
        },
        RemoteProvider {
            id: "xai",
            env_prefix: "XAI",
            default_base_url: "https://api.x.ai/v1",
            models: &["grok-4", "grok-3", "grok-3-mini"],
        },
        RemoteProvider {
            id: "openai",
            env_prefix: "OPENAI",
            default_base_url: "https://api.openai.com/v1",
            models: &[
                // Astra (flagship 2026-12): reasoning persistente, audio/video
                // nativo, 1M ctx. Solo si OPENAI_API_KEY existe — es pago
                // ($8/$40), nunca entra a route_table por default.
                "gpt-6.3-astra",
                "gpt-6.2-astra",
                "gpt-4o",
                "gpt-4o-mini",
            ],
        },
        RemoteProvider {
            id: "mistral",
            env_prefix: "MISTRAL",
            default_base_url: "https://api.mistral.ai/v1",
            models: &["mistral-large-latest", "mistral-small-latest"],
        },
        RemoteProvider {
            id: "gemini",
            env_prefix: "GEMINI",
            // Endpoint OpenAI-compatible de Google AI Studio.
            default_base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
            models: &[
                "gemini-3.6-flash",
                "gemini-3.5-flash",
                "gemini-flash-latest",
                "gemini-flash-lite-latest",
                "gemini-3.1-flash-lite",
                "gemini-embedding-001",
            ],
        },
        RemoteProvider {
            id: "openrouter",
            env_prefix: "OPENROUTER",
            default_base_url: "https://openrouter.ai/api/v1",
            models: &[
                "meta-llama/llama-3.3-70b-instruct:free",
                "google/gemini-2.0-flash-exp:free",
                "deepseek/deepseek-chat-v3-0324:free",
            ],
        },
        RemoteProvider {
            id: "sambanova",
            env_prefix: "SAMBANOVA",
            default_base_url: "https://api.sambanova.ai/v1",
            models: &[
                "GLM-5.3",
                "gemma-4-31B-it",
                "gpt-oss-120b",
                "MiniMax-M3.1-Flash",
            ],
        },
        // Kaggle Model Proxy (benchmarks): $10/día + $100/mes gratis de
        // inferencia frontera. Token de desarrollo dura ~2h — refrescar con
        // `kaggle benchmarks auth` y reiniciar el sidecar (o script cron).
        // Endpoint OpenAI-compatible en /openapi (descubierto vía SDK).
        RemoteProvider {
            id: "kaggle",
            env_prefix: "MODEL_PROXY",
            default_base_url: "https://mp-staging.kaggle.net/models/openapi",
            models: &[
                "anthropic/claude-sonnet-5@default",
                "deepseek-ai/deepseek-r1-0528",
                "google/gemini-3-flash-preview",
                "google/gemini-3.1-flash-lite-preview",
                "ibm/granite-4.0-h-small",
                "openai/gpt-5.4-nano-2026-03-17",
                "openai/gpt-oss-120b",
                "qwen/qwen3-next-80b-a3b-instruct",
            ],
        },
    ]
}

#[derive(Debug, Clone)]
pub struct RemoteConfig {
    pub provider: String,
    pub api_key: String,
    pub base_url: String,
}

/// Config de un provider por id. None si falta API key.
pub fn config_for(provider_id: &str) -> Option<RemoteConfig> {
    let p = providers().into_iter().find(|p| p.id == provider_id)?;
    let api_key = std::env::var(format!("{}_API_KEY", p.env_prefix))
        .ok()
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())?;
    let base_url = std::env::var(format!("{}_API_BASE_URL", p.env_prefix))
        .or_else(|_| std::env::var(format!("{}_BASE_URL", p.env_prefix)))
        .unwrap_or_else(|_| p.default_base_url.to_string())
        .trim_end_matches('/')
        .to_string();
    Some(RemoteConfig {
        provider: p.id.to_string(),
        api_key,
        base_url,
    })
}

/// Compat: config del provider deepseek (usada por callers legacy).
pub fn from_env() -> Option<RemoteConfig> {
    config_for("deepseek")
}

/// Provider id embebido en `ModelEntry.source` ("remote:<id>").
pub fn provider_of(source: &str) -> Option<&str> {
    source.strip_prefix("remote:")
}

/// ¿El modelo es remoto? Acepta "remote" legacy y "remote:<id>".
pub fn is_remote(source: &str) -> bool {
    source == "remote" || source.starts_with("remote:")
}

/// Timeout por request a providers remotos. El client compartido hereda
/// BYEBUT_LLM_REQUEST_TIMEOUT_SECS (hasta 1800s — pensado para runners
/// locales). Un provider remoto que se cuelga no debe poder retener un
/// agente por 30min: default 180s, override BYEBUT_LLM_REMOTE_TIMEOUT_SECS.
fn remote_timeout() -> std::time::Duration {
    std::time::Duration::from_secs(
        std::env::var("BYEBUT_LLM_REMOTE_TIMEOUT_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or(180),
    )
}

/// POST {base}/chat/completions — shape OpenAI. Devuelve la Response cruda
/// (streaming o JSON según `stream` del payload) para que el caller decida
/// traducción.
pub async fn chat_completion(
    http: &reqwest::Client,
    cfg: &RemoteConfig,
    payload: &Value,
) -> Result<reqwest::Response, String> {
    http.post(format!("{}/chat/completions", cfg.base_url))
        .bearer_auth(&cfg.api_key)
        .timeout(remote_timeout())
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("{} request failed: {e}", cfg.provider))
}

/// POST {base}/embeddings — shape OpenAI. Para providers remotos de
/// embedding (hoy: gemini-embedding-001 via OpenAI-compat de Google).
pub async fn embeddings(
    http: &reqwest::Client,
    cfg: &RemoteConfig,
    payload: &Value,
) -> Result<reqwest::Response, String> {
    http.post(format!("{}/embeddings", cfg.base_url))
        .bearer_auth(&cfg.api_key)
        .timeout(remote_timeout())
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("{} embeddings request failed: {e}", cfg.provider))
}

/// Extrae el texto del assistant de una respuesta OpenAI no-stream.
pub fn extract_content(v: &Value) -> String {
    v.pointer("/choices/0/message/content")
        .and_then(|c| c.as_str())
        .unwrap_or("")
        .to_string()
}

/// usage.prompt_tokens / completion_tokens de una respuesta OpenAI.
pub fn extract_usage(v: &Value) -> (i64, i64) {
    let u = v.get("usage").cloned().unwrap_or(json!({}));
    (
        u.get("prompt_tokens").and_then(|t| t.as_i64()).unwrap_or(0),
        u.get("completion_tokens")
            .and_then(|t| t.as_i64())
            .unwrap_or(0),
    )
}

/// Construye el payload OpenAI común a generate/chat remotos.
pub fn openai_payload(
    model: &str,
    messages: Vec<Value>,
    stream: bool,
    max_tokens: u64,
    temperature: f64,
    top_p: f64,
    stop: Option<Value>,
) -> Value {
    let mut p = json!({
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "top_p": top_p,
        "stream": stream,
    });
    if let Some(s) = stop {
        p["stop"] = s;
    }
    p
}
