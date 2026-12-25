// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.

//! Gateway configuration

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::env;
use std::path::PathBuf;

/// Default port for the Dev-Core Gateway
pub const DEFAULT_PORT: u16 = 4040;
pub const DEFAULT_HOST: &str = "127.0.0.1";

/// Upstream service target for the reverse proxy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpstreamTarget {
    pub name: String,
    pub url: String,
    pub health_path: String,
    pub enabled: bool,
}

/// Modo de enforcement del filtro GUARDIAN:
/// - `off`: no se escanea nada.
/// - `audit` (default): escanea y loguea findings, nunca bloquea.
/// - `enforce`: findings con severidad HIGH/CRITICAL → 403.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EnforceMode {
    Off,
    Audit,
    Enforce,
}

impl EnforceMode {
    fn from_env_value(raw: Option<String>) -> Self {
        match raw.as_deref().map(|s| s.trim().to_lowercase()) {
            Some(v) if v == "off" || v == "0" || v == "false" => Self::Off,
            Some(v) if v == "enforce" || v == "block" || v == "1" => Self::Enforce,
            _ => Self::Audit,
        }
    }
}

/// Complete gateway configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GatewayConfig {
    /// Host to bind the gateway
    pub host: String,
    /// Port to bind the gateway
    pub port: u16,
    /// Root directory of the workspace to monitor
    pub workspace_root: PathBuf,
    /// Upstream services the proxy can forward to
    pub upstreams: HashMap<String, UpstreamTarget>,
    /// Memory threshold in bytes for OOM prevention (default: 4GB)
    pub memory_threshold_bytes: u64,
    /// Interval in seconds for memory sentinel checks
    pub sentinel_interval_secs: u64,
    /// Interval in seconds for route inspector scans
    pub inspector_interval_secs: u64,
    /// Interval in seconds between DIANA debt scans of the workspace
    pub debt_interval_secs: u64,
    /// Enable the DIANA debt watcher file system monitoring
    pub debt_watcher_enabled: bool,
    /// Enable the BICC response cache
    pub response_cache_enabled: bool,
    /// Enable GUARDIAN transit security scanning
    pub security_scanning_enabled: bool,
    /// Enforcement mode for transit findings (off|audit|enforce)
    pub enforce_mode: EnforceMode,
    /// Max requests per minute per client IP through the proxy.
    /// 0 = disabled (default). Ojo: en dev todo entra por 127.0.0.1,
    /// así que un límite >0 actúa como tope GLOBAL de la API.
    pub rate_limit_per_min: u32,
    /// Puerto del edge público (solo proxy transparente, sin API interna
    /// ni health propio). cloudflared api.byebut.com apunta acá para que
    /// TODO el tráfico prod pase por la Aduana sin exponer
    /// /api/v1/gateway/* ni el health del gateway. None = deshabilitado.
    pub public_edge_port: Option<u16>,
    /// Tasa de inyección de honeytokens (0.0–1.0): fracción de responses
    /// que llevan `X-Byebu-Canary: bbcanary_<uuid>`. Si el token reaparece
    /// en un request posterior → finding HONEYTOKEN_REPLAY (HIGH).
    /// 0 = deshabilitado. Default 0.02 (~1 cada 50 responses).
    pub canary_rate: f64,
    /// Process names to monitor for OOM prevention
    pub monitored_processes: Vec<String>,
}

impl GatewayConfig {
    /// Load configuration from environment variables with sensible defaults
    pub fn from_env() -> Self {
        let workspace_root = env::var("GATEWAY_WORKSPACE_ROOT")
            .map(PathBuf::from)
            .unwrap_or_else(|_| {
                // Default: two directories up from the binary
                env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
            });

        let mut upstreams = HashMap::new();

        // Register all known ByeBut services as upstream targets
        let services = vec![
            (
                "next-frontend",
                "NEXT_FRONTEND_URL",
                "http://127.0.0.1:3100",
                "/",
            ),
            (
                "express-backend",
                "EXPRESS_BACKEND_URL",
                "http://127.0.0.1:3102",
                "/api/health",
            ),
            // 8091 es rust-sidecar-core; :8080 es el monolito byebut-sidecar (L1).
            (
                "rust-sidecar-core",
                "RUST_SIDECAR_CORE_URL",
                "http://127.0.0.1:8091",
                "/health",
            ),
            (
                "rust-media-sidecar",
                "RUST_MEDIA_SIDECAR_URL",
                "http://localhost:8083",
                "/health",
            ),
            (
                "rust-autonomous-sidecar",
                "RUST_AUTONOMOUS_SIDECAR_URL",
                "http://localhost:8084",
                "/health",
            ),
            (
                "rust-prediction-sidecar",
                "RUST_PREDICTION_SIDECAR_URL",
                "http://localhost:8087",
                "/health",
            ),
            (
                "rust-game-dev-sidecar",
                "RUST_GAME_DEV_SIDECAR_URL",
                "http://localhost:8090",
                "/health",
            ),
        ];

        for (name, env_key, default_url, health_path) in services {
            let url = env::var(env_key).unwrap_or_else(|_| default_url.to_string());
            upstreams.insert(
                name.to_string(),
                UpstreamTarget {
                    name: name.to_string(),
                    url,
                    health_path: health_path.to_string(),
                    enabled: true,
                },
            );
        }

        Self {
            host: env::var("GATEWAY_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string()),
            port: env::var("GATEWAY_PORT")
                .ok()
                .and_then(|p| p.parse().ok())
                .unwrap_or(DEFAULT_PORT),
            workspace_root,
            upstreams,
            memory_threshold_bytes: env::var("GATEWAY_MEMORY_THRESHOLD_GB")
                .ok()
                .and_then(|g| g.parse::<u64>().ok())
                .map(|g| g * 1024 * 1024 * 1024)
                .unwrap_or(4 * 1024 * 1024 * 1024), // 4GB default
            sentinel_interval_secs: env::var("GATEWAY_SENTINEL_INTERVAL")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(5),
            inspector_interval_secs: env::var("GATEWAY_INSPECTOR_INTERVAL")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(30),
            debt_interval_secs: env::var("GATEWAY_DEBT_INTERVAL_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(3600),
            debt_watcher_enabled: env::var("GATEWAY_DEBT_WATCHER")
                .map(|v| v != "0" && v.to_lowercase() != "false")
                .unwrap_or(true),
            response_cache_enabled: env::var("GATEWAY_RESPONSE_CACHE")
                .map(|v| v != "0" && v.to_lowercase() != "false")
                .unwrap_or(true),
            security_scanning_enabled: env::var("GATEWAY_SECURITY_SCANNING")
                .map(|v| v != "0" && v.to_lowercase() != "false")
                .unwrap_or(true),
            enforce_mode: EnforceMode::from_env_value(env::var("GATEWAY_ENFORCE_MODE").ok()),
            rate_limit_per_min: env::var("GATEWAY_RATE_LIMIT_PER_MIN")
                .ok()
                .and_then(|v| v.parse().ok())
                // Default 0 (off): en dev todo el tráfico entra por loopback
                // (browser local o Next server-side) → "por IP" sería un
                // límite global que puede ahogar ráfagas legítimas.
                .unwrap_or(0),
            public_edge_port: match env::var("GATEWAY_PUBLIC_EDGE_PORT").ok().as_deref() {
                Some("0") | Some("false") | Some("off") => None,
                Some(v) => v.parse::<u16>().ok().filter(|p| *p != 0),
                None => Some(4042),
            },
            canary_rate: env::var("GATEWAY_CANARY_RATE")
                .ok()
                .and_then(|v| v.parse::<f64>().ok())
                .unwrap_or(0.02)
                .clamp(0.0, 1.0),
            monitored_processes: vec![
                "node".to_string(),
                "Code".to_string(),
                "rust-analyzer".to_string(),
                "tsserver".to_string(),
                "next-server".to_string(),
                "cargo".to_string(),
                "rustc".to_string(),
            ],
        }
    }
}

impl Default for GatewayConfig {
    fn default() -> Self {
        Self::from_env()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_uses_port_4040() {
        let config = GatewayConfig::from_env();
        assert_eq!(config.port, DEFAULT_PORT);
        assert_eq!(config.host, DEFAULT_HOST);
    }

    #[test]
    fn default_config_registers_all_upstream_services() {
        let config = GatewayConfig::from_env();
        assert!(config.upstreams.contains_key("rust-sidecar-core"));
        assert!(config.upstreams.contains_key("express-backend"));
        assert!(config.upstreams.contains_key("next-frontend"));
        assert!(config.upstreams.contains_key("rust-prediction-sidecar"));
        assert_eq!(config.upstreams.len(), 7);
    }

    #[test]
    fn memory_threshold_defaults_to_4gb() {
        let config = GatewayConfig::from_env();
        assert_eq!(config.memory_threshold_bytes, 4 * 1024 * 1024 * 1024);
    }

    #[test]
    fn monitored_processes_include_dev_tools() {
        let config = GatewayConfig::from_env();
        assert!(config.monitored_processes.contains(&"node".to_string()));
        assert!(config.monitored_processes.contains(&"Code".to_string()));
        assert!(config
            .monitored_processes
            .contains(&"rust-analyzer".to_string()));
    }
}
