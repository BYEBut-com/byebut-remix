//! Configuración del sidecar — todo por env, defaults seguros.

use std::path::PathBuf;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    /// Solo observa y diagnostica — nunca escribe código.
    Observe,
    /// Diagnostica y genera patches en dry-run (reporta, no aplica).
    Propose,
    /// Aplica patches que pasan verificación (cargo check). Default.
    Auto,
}

impl Mode {
    pub fn parse(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "observe" | "off" | "report" => Mode::Observe,
            "propose" | "dry-run" | "dryrun" => Mode::Propose,
            _ => Mode::Auto,
        }
    }
    pub fn as_str(&self) -> &'static str {
        match self {
            Mode::Observe => "observe",
            Mode::Propose => "propose",
            Mode::Auto => "auto",
        }
    }
    /// ¿Este modo permite escribir archivos?
    pub fn can_write(&self) -> bool {
        matches!(self, Mode::Auto)
    }
}

#[derive(Debug, Clone)]
pub struct Config {
    pub host: String,
    pub port: u16,
    /// Raíz del monorepo (donde vive Cargo.toml workspace + .agents/).
    pub root: PathBuf,
    pub mode: Mode,
    /// Intervalo del ciclo de mejora en segundos (default 1800 = 30min).
    pub cycle_interval_secs: u64,
    /// Warmup antes del primer ciclo (default 120s — deja levantar el swarm).
    pub first_cycle_delay_secs: u64,
    /// Modelo para diagnóstico (rápido/barato — audit tier).
    pub diagnose_model: String,
    /// Modelo para generación de patches (code tier).
    pub code_model: String,
    /// Timeout del `cargo check` de verificación (segundos).
    pub check_timeout_secs: u64,
    /// Máximo de agentes mejorados por ciclo.
    pub max_agents_per_cycle: usize,
    /// Máximo de archivos tocados por agente por ciclo.
    pub max_files_per_agent: usize,
    /// Máximo de edits (search/replace) por archivo.
    pub max_edits_per_file: usize,
    /// Máximo de bytes de un archivo fuente elegible.
    pub max_source_bytes: u64,
    /// Máximo de mejoras aplicadas por agente por día (freeze anti-thrash).
    pub daily_cap_per_agent: u32,
    /// Máximo global de mejoras aplicadas por día.
    pub daily_cap_total: u32,
    /// Si `auto`, dispara rebuild-sidecar.mjs tras aplicar (default off —
    /// el rebuild blue-green lo decide el operador o un cron aparte).
    pub autodeploy: bool,
    /// Path del JSONL de métricas de agentes.
    pub agent_perf_path: PathBuf,
    /// Ventana de análisis de agent_perf en horas.
    pub perf_window_hours: u64,
    /// URL del mesh LLM (:8092).
    pub llm_url: String,
    /// URL del prediction sidecar para battery records (:8087).
    pub battery_url: String,
    /// Sidecars del swarm que exponen `/api/v1/subagents/patch-edits`
    /// (oráculo generando edits). Se prueban en orden; el primero que
    /// responda gana. Default: green :9084 → blue :8084.
    pub swarm_urls: Vec<String>,
    /// Crate(s) Rust cuyos agentes se pueden mejorar (allowlist de roots).
    pub allowed_roots: Vec<String>,
}

fn env(key: &str) -> Option<String> {
    std::env::var(key).ok().filter(|v| !v.trim().is_empty())
}

fn env_u64(key: &str, default: u64) -> u64 {
    env(key).and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn env_usize(key: &str, default: usize) -> usize {
    env(key).and_then(|v| v.parse().ok()).unwrap_or(default)
}

/// Sube directorios desde `start` buscando el que contiene
/// `rust-autonomous-sidecar/Cargo.toml` — la raíz del monorepo.
pub fn find_repo_root(start: &std::path::Path) -> PathBuf {
    let mut dir = Some(start.to_path_buf());
    while let Some(d) = dir {
        if d.join("rust-autonomous-sidecar").join("Cargo.toml").exists()
            && d.join("Cargo.toml").exists()
        {
            return d;
        }
        dir = d.parent().map(|p| p.to_path_buf());
    }
    // Fallback: cwd
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

impl Config {
    pub fn from_env() -> Self {
        let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
        let root = env("BYEBUT_TECHLEAD_ROOT")
            .map(PathBuf::from)
            .unwrap_or_else(|| find_repo_root(&cwd));
        let root = root.canonicalize().unwrap_or(root);

        let mode = env("BYEBUT_TECHLEAD_MODE")
            .or_else(|| env("BYEBUT_TECHLEAD"))
            .map(|v| {
                if matches!(v.trim().to_ascii_lowercase().as_str(), "off" | "0" | "false" | "no") {
                    Mode::Observe
                } else {
                    Mode::parse(&v)
                }
            })
            .unwrap_or(Mode::Auto);

        let llm_url = env("BYEBUT_LLM_URL")
            .or_else(|| env("BYEBUT_OLLAMA_URL"))
            .unwrap_or_else(|| "http://127.0.0.1:8092".to_string());

        let allowed_roots = env("BYEBUT_TECHLEAD_ROOTS")
            .map(|v| {
                v.split(';')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_else(|| {
                vec![
                    "rust-autonomous-sidecar".to_string(),
                    "rust-shared-modules".to_string(),
                    "rust-prediction-sidecar".to_string(),
                    "rust-llm-sidecar".to_string(),
                    "rust-sidecar-core".to_string(),
                ]
            });

        Self {
            host: env("BYEBUT_TECHLEAD_HOST").unwrap_or_else(|| "127.0.0.1".to_string()),
            port: env_u64("BYEBUT_TECHLEAD_PORT", 8094) as u16,
            root,
            mode,
            cycle_interval_secs: env_u64("BYEBUT_TECHLEAD_INTERVAL_SECS", 1800),
            first_cycle_delay_secs: env_u64("BYEBUT_TECHLEAD_FIRST_DELAY_SECS", 120),
            diagnose_model: env("BYEBUT_TECHLEAD_DIAG_MODEL")
                .unwrap_or_else(|| "gemini-flash-lite-latest".to_string()),
            code_model: env("BYEBUT_TECHLEAD_CODE_MODEL")
                .unwrap_or_else(|| "gemini-flash-lite-latest".to_string()),
            check_timeout_secs: env_u64("BYEBUT_TECHLEAD_CHECK_TIMEOUT_SECS", 900),
            max_agents_per_cycle: env_usize("BYEBUT_TECHLEAD_MAX_AGENTS", 3),
            max_files_per_agent: env_usize("BYEBUT_TECHLEAD_MAX_FILES", 3),
            max_edits_per_file: env_usize("BYEBUT_TECHLEAD_MAX_EDITS", 4),
            max_source_bytes: env_u64("BYEBUT_TECHLEAD_MAX_SOURCE_BYTES", 400_000),
            daily_cap_per_agent: env_u64("BYEBUT_TECHLEAD_DAILY_CAP_AGENT", 3) as u32,
            daily_cap_total: env_u64("BYEBUT_TECHLEAD_DAILY_CAP_TOTAL", 10) as u32,
            autodeploy: env("BYEBUT_TECHLEAD_AUTODEPLOY")
                .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "on" | "1" | "true" | "yes"))
                .unwrap_or(false),
            agent_perf_path: env("BYEBUT_AGENT_PERF_PATH")
                .map(PathBuf::from)
                .unwrap_or_else(|| {
                    // agent_perf.jsonl vive en rust-prediction-sidecar/data/
                    // (default del prediction sidecar). Override con env.
                    PathBuf::from("rust-prediction-sidecar/data/agent_perf.jsonl")
                }),
            perf_window_hours: env_u64("BYEBUT_TECHLEAD_PERF_WINDOW_HOURS", 168), // 7 días
            llm_url,
            battery_url: env("BYEBUT_TECHLEAD_BATTERY_URL")
                .unwrap_or_else(|| "http://127.0.0.1:8087".to_string()),
            swarm_urls: env("BYEBUT_TECHLEAD_SWARM_URLS")
                .map(|v| {
                    v.split(';')
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_else(|| {
                    vec![
                        "http://127.0.0.1:9084".to_string(),
                        "http://127.0.0.1:8084".to_string(),
                    ]
                }),
            allowed_roots,
        }
    }

    /// Path absoluto del agent_perf (resuelve relativo contra root).
    pub fn agent_perf_abs(&self) -> PathBuf {
        if self.agent_perf_path.is_absolute() {
            self.agent_perf_path.clone()
        } else {
            self.root.join(&self.agent_perf_path)
        }
    }
}
