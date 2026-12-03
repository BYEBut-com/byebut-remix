//! Service Bridge - Inter-Service Communication Layer
//!
//! Permite que los microservicios de Rust se comuniquen entre sí de forma cohesiva.
//! Por ejemplo: rust-prediction-sidecar puede llamar a rust-sidecar-core
//! cuando necesita funcionalidad core.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{RwLock, Semaphore};

/// Service Registry - Registro de todos los microservicios disponibles
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceRegistry {
    services: HashMap<String, ServiceConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceConfig {
    pub name: String,
    pub url: String,
    pub version: String,
    pub enabled: bool,
}

impl Default for ServiceRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl ServiceRegistry {
    pub fn new() -> Self {
        let mut services = HashMap::new();

        // Inicializar con configuración desde variables de entorno
        // 8091 es rust-sidecar-core; :8080 es el monolito byebut-sidecar
        // (blockchain L1) — no confundir.
        services.insert(
            "rust-sidecar-core".to_string(),
            ServiceConfig {
                name: "rust-sidecar-core".to_string(),
                url: std::env::var("RUST_SIDECAR_CORE_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:8091".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        // Servicios vivos del stack (ecosystem.config.cjs): media:8083,
        // autonomous:8084, prediction:8087, game-dev:8090.
        services.insert(
            "rust-media-sidecar".to_string(),
            ServiceConfig {
                name: "rust-media-sidecar".to_string(),
                url: std::env::var("RUST_MEDIA_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:8083".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        services.insert(
            "rust-game-dev-sidecar".to_string(),
            ServiceConfig {
                name: "rust-game-dev-sidecar".to_string(),
                url: std::env::var("RUST_GAME_DEV_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:8090".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        services.insert(
            "rust-autonomous-sidecar".to_string(),
            ServiceConfig {
                name: "rust-autonomous-sidecar".to_string(),
                url: std::env::var("RUST_AUTONOMOUS_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:8084".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        services.insert(
            "rust-prediction-sidecar".to_string(),
            ServiceConfig {
                name: "rust-prediction-sidecar".to_string(),
                url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        // NOTA: rust-biological-sidecar, rust-energy-sidecar,
        // rust-blockchain-sidecar y rust-knowledge-sidecar NO existen como
        // crates — entradas fantasma eliminadas del registry.

        Self { services }
    }

    pub fn get_service(&self, name: &str) -> Option<&ServiceConfig> {
        self.services.get(name)
    }

    pub fn get_enabled_services(&self) -> Vec<&ServiceConfig> {
        self.services.values().filter(|s| s.enabled).collect()
    }

    pub fn get_service_url(&self, name: &str) -> Option<String> {
        self.services
            .get(name)
            .filter(|s| s.enabled)
            .map(|s| s.url.clone())
    }
}

/// Service Bridge - Cliente para comunicación inter-servicios
pub struct ServiceBridge {
    registry: Arc<RwLock<ServiceRegistry>>,
    client: Client,
    /// Cap de concurrencia saliente — evita ráfagas simultáneas contra
    /// los sidecars internos cuando varias predictions corren en paralelo.
    semaphore: Arc<Semaphore>,
}

/// Reintentos para fallos transitorios (connect/timeout y 429/5xx).
const MAX_ATTEMPTS: u32 = 3;
/// Backoff base exponencial entre reintentos.
const RETRY_BASE_MS: u64 = 250;
/// Techo de espera por `Retry-After`/backoff — no frenar callers más de 5s.
const MAX_RETRY_DELAY: Duration = Duration::from_secs(5);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn service_registry_has_one_entry_per_live_service() {
        let registry = ServiceRegistry::new();

        // core:8091 + media:8083 + game-dev:8090 + autonomous:8084 +
        // prediction:8087 — todos vivos y habilitados.
        assert_eq!(registry.services.len(), 5);
        for name in [
            "rust-sidecar-core",
            "rust-media-sidecar",
            "rust-game-dev-sidecar",
            "rust-autonomous-sidecar",
            "rust-prediction-sidecar",
        ] {
            let svc = registry
                .get_service(name)
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                );
            assert!(svc.enabled, "{} should be enabled", name);
            assert!(registry.get_service_url(name).is_some());
        }
        // Entradas fantasma eliminadas.
        assert!(registry.get_service("rust-biological-sidecar").is_none());
        assert!(registry.get_service("rust-energy-sidecar").is_none());
        assert!(registry.get_service("rust-blockchain-sidecar").is_none());
        assert!(registry.get_service("rust-knowledge-sidecar").is_none());
    }
}

impl Default for ServiceBridge {
    fn default() -> Self {
        Self::new()
    }
}

impl ServiceBridge {
    pub fn new() -> Self {
        Self {
            registry: Arc::new(RwLock::new(ServiceRegistry::new())),
            client: Client::default(),
            semaphore: Arc::new(Semaphore::new(50)),
        }
    }

    /// `Retry-After` del response en segundos (delta-seconds; HTTP-date
    /// no se parsea — los providers internos usan delta). Cap a MAX_RETRY_DELAY.
    fn retry_after_delay(resp: &reqwest::Response) -> Option<Duration> {
        resp.headers()
            .get(reqwest::header::RETRY_AFTER)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.trim().parse::<u64>().ok())
            .map(|secs| Duration::from_secs(secs).min(MAX_RETRY_DELAY))
    }

    /// Llamar a un endpoint de otro servicio
    pub async fn call_service<T: Serialize, R: for<'de> Deserialize<'de>>(
        &self,
        service_name: &str,
        endpoint: &str,
        payload: Option<&T>,
    ) -> Result<R, ServiceBridgeError> {
        let registry = self.registry.read().await;
        let service_url = registry
            .get_service_url(service_name)
            .ok_or_else(|| ServiceBridgeError::ServiceNotFound(service_name.to_string()))?;

        let url = format!("{}{}", service_url, endpoint);
        // Wake-on-demand: si el servicio destino está asleep (power
        // governor :8084), ensure lo despierta antes del request.
        rust_shared_modules::power::ensure_url(&service_url).await;

        // X-Correlation-ID por llamada: permite correlacionar logs entre
        // prediction-sidecar → sidecar destino → sus upstreams.
        let correlation_id = uuid::Uuid::new_v4().to_string();

        let mut last_err: Option<ServiceBridgeError> = None;
        for attempt in 0..MAX_ATTEMPTS {
            // Semaphore: acota requests salientes simultáneos.
            let _permit = self
                .semaphore
                .acquire()
                .await
                .map_err(|e| ServiceBridgeError::RequestFailed(e.to_string()))?;

            let request = if let Some(payload) = payload {
                self.client
                    .post(&url)
                    .header("x-correlation-id", &correlation_id)
                    .json(payload)
            } else {
                self.client
                    .get(&url)
                    .header("x-correlation-id", &correlation_id)
            };

            let response = match request.send().await {
                Ok(resp) => resp,
                Err(e) => {
                    last_err = Some(ServiceBridgeError::RequestFailed(format!(
                        "{e} [correlation_id={correlation_id}]"
                    )));
                    if attempt + 1 < MAX_ATTEMPTS {
                        tokio::time::sleep(Duration::from_millis(
                            RETRY_BASE_MS * 2u64.pow(attempt),
                        ))
                        .await;
                        continue;
                    }
                    break;
                }
            };

            let status = response.status();
            // Reintentable: rate-limit y errores transitorios del upstream.
            // Retry-After tiene prioridad sobre el backoff exponencial.
            let retryable = status.as_u16() == 429
                || status.is_server_error();
            if retryable && attempt + 1 < MAX_ATTEMPTS {
                let delay = Self::retry_after_delay(&response).unwrap_or_else(|| {
                    Duration::from_millis(RETRY_BASE_MS * 2u64.pow(attempt))
                });
                tokio::time::sleep(delay).await;
                continue;
            }

            let body = response
                .bytes()
                .await
                .map_err(|e| ServiceBridgeError::RequestFailed(e.to_string()))?;

            if !status.is_success() {
                return Err(ServiceBridgeError::ServiceError(
                    status.as_u16(),
                    format!(
                        "{} [correlation_id={correlation_id}]",
                        String::from_utf8_lossy(&body)
                    ),
                ));
            }

            let result: R = serde_json::from_slice(&body).map_err(|e| {
                ServiceBridgeError::ParseError(format!(
                    "{e} [correlation_id={correlation_id}]"
                ))
            })?;

            return Ok(result);
        }

        Err(last_err.unwrap_or_else(|| {
            ServiceBridgeError::RequestFailed(format!(
                "all {MAX_ATTEMPTS} attempts failed [correlation_id={correlation_id}]"
            ))
        }))
    }

    /// Obtener el health check de un servicio
    pub async fn health_check(
        &self,
        service_name: &str,
    ) -> Result<ServiceHealth, ServiceBridgeError> {
        #[derive(Deserialize)]
        struct HealthResponse {
            status: String,
            version: Option<String>,
            timestamp: Option<String>,
        }

        let health: HealthResponse = self
            .call_service::<(), _>(service_name, "/health", None)
            .await?;

        Ok(ServiceHealth {
            name: service_name.to_string(),
            status: health.status,
            version: health.version.unwrap_or_else(|| "unknown".to_string()),
            timestamp: health
                .timestamp
                .unwrap_or_else(|| chrono::Utc::now().to_rfc3339()),
        })
    }

    /// Verificar si un servicio está disponible
    pub async fn is_service_available(&self, service_name: &str) -> bool {
        self.health_check(service_name).await.is_ok()
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ServiceHealth {
    pub name: String,
    pub status: String,
    pub version: String,
    pub timestamp: String,
}

#[derive(Debug, thiserror::Error)]
pub enum ServiceBridgeError {
    #[error("Service not found: {0}")]
    ServiceNotFound(String),

    #[error("Request failed: {0}")]
    RequestFailed(String),

    #[error("Service returned error: {0} - {1}")]
    ServiceError(u16, String),

    #[error("Parse error: {0}")]
    ParseError(String),
}

/// Actix-web helper para inyectar ServiceBridge
pub fn service_bridge_config(cfg: &mut actix_web::web::ServiceConfig) {
    cfg.app_data(actix_web::web::Data::new(ServiceBridge::new()));
}
