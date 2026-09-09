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
    let llm_api_url = env::var("LLM_API_URL").expect("LLM_API_URL must be set");
    let llm_api_key = env::var("LLM_API_KEY").expect("LLM_API_KEY must be set");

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
