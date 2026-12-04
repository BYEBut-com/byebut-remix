//! Configuración del LLM sidecar — todo por variables de entorno.

use std::env;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_host: String,
    /// Puerto del sidecar (API Ollama-compat). Default 8092 — fuera del
    /// rango reservado 8080-8091 del service bridge.
    pub port: u16,
    /// Binario llama-server. Default: el que Ollama ya trae en
    /// %LOCALAPPDATA%\Programs\Ollama\lib\ollama\llama-server.exe
    pub llama_bin: PathBuf,
    /// Raíz de modelos Ollama (~/.ollama/models). Override: OLLAMA_MODELS.
    pub ollama_models_dir: PathBuf,
    /// Directorio extra de .gguf sueltos (nombre = file_stem).
    pub extra_models_dir: Option<PathBuf>,
    /// Máximo de runners llama-server simultáneos (LRU unload).
    pub max_runners: usize,
    /// Context size por runner.
    pub ctx_size: u32,
    /// Puerto base para runners internos.
    pub runner_port_base: u16,
    /// Segundos máximos esperando a que un runner esté healthy.
    pub runner_ready_secs: u64,
    /// Segundos sin uso antes de evictar un runner (0 = nunca).
    pub idle_secs: u64,
    /// DB SQLite para keys/usage/log.
    pub db_path: String,
    /// Keys bootstrap `key:plan` separadas por coma (BYEBUT_LLM_API_KEYS).
    /// Vacío + DB vacía = modo abierto (dev).
    pub env_api_keys: Vec<(String, String)>,
    /// Admin key para gestión de keys (BYEBUT_LLM_ADMIN_KEY).
    pub admin_key: Option<String>,
    /// Si true, NUNCA spawnear llama-server local (BYEBUT_LLM_DISABLE_LOCAL).
    /// Los modelos remotos (provider=remote, ej. DeepSeek) siguen funcionando.
    pub disable_local_llm: bool,
    /// Slots paralelos por runner llama-server (`--parallel N`).
    pub parallel_slots: u32,
}

fn env_or(key: &str, default: &str) -> String {
    env::var(key).unwrap_or_else(|_| default.to_string())
}

fn env_parse<T: std::str::FromStr>(key: &str, default: T) -> T {
    env::var(key)
        .ok()
        .and_then(|v| v.parse::<T>().ok())
        .unwrap_or(default)
}

/// Localiza llama-server: env explícita → binario bundled de Ollama → PATH.
fn detect_llama_bin() -> PathBuf {
    if let Ok(p) = env::var("LLAMA_SERVER_BIN") {
        let p = p.trim();
        if !p.is_empty() {
            return PathBuf::from(p);
        }
    }
    if let Ok(local) = env::var("LOCALAPPDATA") {
        let candidate = PathBuf::from(local)
            .join("Programs")
            .join("Ollama")
            .join("lib")
            .join("ollama")
            .join("llama-server.exe");
        if candidate.exists() {
            return candidate;
        }
    }
    PathBuf::from("llama-server")
}

fn default_ollama_models_dir() -> PathBuf {
    if let Ok(p) = env::var("OLLAMA_MODELS") {
        return PathBuf::from(p);
    }
    if let Ok(home) = env::var("USERPROFILE").or_else(|_| env::var("HOME")) {
        return PathBuf::from(home).join(".ollama").join("models");
    }
    PathBuf::from(".ollama/models")
}

impl Config {
    pub fn from_env() -> Self {
        let env_api_keys = env::var("BYEBUT_LLM_API_KEYS")
            .unwrap_or_default()
            .split(',')
            .filter_map(|pair| {
                let pair = pair.trim();
                let (k, p) = pair.split_once(':')?;
                let k = k.trim();
                if k.is_empty() {
                    return None;
                }
                Some((k.to_string(), p.trim().to_string()))
            })
            .collect();

        Self {
            bind_host: env_or("BYEBUT_LLM_SIDECAR_HOST", "127.0.0.1"),
            port: env_parse("BYEBUT_LLM_SIDECAR_PORT", 8092u16),
            llama_bin: detect_llama_bin(),
            ollama_models_dir: default_ollama_models_dir(),
            extra_models_dir: env::var("BYEBUT_LLM_MODELS_DIR")
                .ok()
                .map(PathBuf::from)
                .filter(|p| p.is_dir()),
            max_runners: env_parse("BYEBUT_LLM_MAX_RUNNERS", 2usize),
            ctx_size: env_parse("BYEBUT_LLM_CTX", 8192u32),
            runner_port_base: env_parse("BYEBUT_LLM_RUNNER_PORT_BASE", 19100u16),
            runner_ready_secs: env_parse("BYEBUT_LLM_RUNNER_READY_SECS", 300u64),
            idle_secs: env_parse("BYEBUT_LLM_IDLE_SECS", 1800u64),
            db_path: env_or("BYEBUT_LLM_DB", "llm_sidecar.db"),
            env_api_keys,
            admin_key: env::var("BYEBUT_LLM_ADMIN_KEY")
                .ok()
                .map(|k| k.trim().to_string())
                .filter(|k| !k.is_empty()),
            disable_local_llm: env::var("BYEBUT_LLM_DISABLE_LOCAL")
                .map(|v| matches!(v.trim(), "1" | "true" | "on" | "yes"))
                .unwrap_or(false),
            parallel_slots: env_parse("BYEBUT_LLM_PARALLEL", 4u32).max(1),
        }
    }
}
