// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

// src/config.rs
use once_cell::sync::Lazy;
use std::env;

/// Configuración central del sidecar.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub default_cmd_timeout_ms: u64,
    pub max_refinement_iterations: u32,
    pub llm_api_url: String,
    pub llm_api_key: String,
}

/// Carga la configuración una sola vez.
pub static APP_CONFIG: Lazy<AppConfig> = Lazy::new(|| {
    let default_cmd_timeout_ms = env::var("DEFAULT_CMD_TIMEOUT_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(60_000);
    let max_refinement_iterations = env::var("MAX_REFINEMENT_ITERATIONS")
        .ok()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(5);
    let llm_api_url = env::var("LLM_API_URL")
        .or_else(|_| {
            env::var("GROQ_API_KEY")
                .map(|_| "https://api.groq.com/openai/v1".to_string())
        })
        .or_else(|_| {
            env::var("OPENAI_API_KEY")
                .map(|_| "https://api.openai.com/v1".to_string())
        })
        .unwrap_or_else(|_| "".to_string());
    let llm_api_key = env::var("LLM_API_KEY")
        .or_else(|_| env::var("GROQ_API_KEY"))
        .or_else(|_| env::var("OPENAI_API_KEY"))
        .unwrap_or_else(|_| "".to_string());

    AppConfig {
        default_cmd_timeout_ms,
        max_refinement_iterations,
        llm_api_url,
        llm_api_key,
    }
});

/// Helper para obtener la configuración.
pub fn get_config() -> &'static AppConfig {
    &APP_CONFIG
}
