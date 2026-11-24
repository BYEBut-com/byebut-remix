//! Service Bridge - Inter-Service Communication Layer
//!
//! Permite que los microservicios de Rust se comuniquen entre sí de forma cohesiva.
//! Por ejemplo: rust-prediction-sidecar puede llamar a rust-sidecar-core
//! cuando necesita funcionalidad core.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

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

impl ServiceRegistry {
    pub fn new() -> Self {
        let mut services = HashMap::new();

        // Inicializar con configuración desde variables de entorno
        services.insert(
            "rust-sidecar-core".to_string(),
            ServiceConfig {
                name: "rust-sidecar-core".to_string(),
                url: std::env::var("RUST_SIDECAR_CORE_URL")
                    .unwrap_or_else(|_| "http://localhost:8080".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        services.insert(
            "rust-media-sidecar".to_string(),
            ServiceConfig {
                name: "rust-media-sidecar".to_string(),
                url: std::env::var("RUST_MEDIA_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8083".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

        services.insert(
            "rust-autonomous-sidecar".to_string(),
            ServiceConfig {
                name: "rust-autonomous-sidecar".to_string(),
                url: std::env::var("RUST_AUTONOMOUS_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8084".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

        services.insert(
            "rust-biological-sidecar".to_string(),
            ServiceConfig {
                name: "rust-biological-sidecar".to_string(),
                url: std::env::var("RUST_BIOLOGICAL_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8085".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

        services.insert(
            "rust-energy-sidecar".to_string(),
            ServiceConfig {
                name: "rust-energy-sidecar".to_string(),
                url: std::env::var("RUST_ENERGY_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8086".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

        services.insert(
            "rust-prediction-sidecar".to_string(),
            ServiceConfig {
                name: "rust-prediction-sidecar".to_string(),
                url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8087".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
            },
        );

        services.insert(
            "rust-blockchain-sidecar".to_string(),
            ServiceConfig {
                name: "rust-blockchain-sidecar".to_string(),
                url: std::env::var("RUST_BLOCKCHAIN_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8088".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

        services.insert(
            "rust-knowledge-sidecar".to_string(),
            ServiceConfig {
                name: "rust-knowledge-sidecar".to_string(),
                url: std::env::var("RUST_KNOWLEDGE_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8089".to_string()),
                version: "0.1.0".to_string(),
                enabled: false,
            },
        );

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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn service_registry_has_one_entry_per_service_and_disables_simulated_services() {
        let registry = ServiceRegistry::new();

        assert_eq!(registry.services.len(), 8);
        assert!(
            !registry
                .get_service("rust-media-sidecar")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .enabled
        );
        assert!(
            !registry
                .get_service("rust-autonomous-sidecar")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .enabled
        );
        assert!(
            registry
                .get_service("rust-prediction-sidecar")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .enabled
        );
    }
}

impl ServiceBridge {
    pub fn new() -> Self {
        Self {
            registry: Arc::new(RwLock::new(ServiceRegistry::new())),
            client: Client::default(),
        }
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

        let response = if let Some(payload) = payload {
            self.client
                .post(&url)
                .json(payload)
                .send()
                .await
                .map_err(|e| ServiceBridgeError::RequestFailed(e.to_string()))?
        } else {
            self.client
                .get(&url)
                .send()
                .await
                .map_err(|e| ServiceBridgeError::RequestFailed(e.to_string()))?
        };

        let status = response.status();
        let body = response
            .bytes()
            .await
            .map_err(|e| ServiceBridgeError::RequestFailed(e.to_string()))?;

        if !status.is_success() {
            return Err(ServiceBridgeError::ServiceError(
                status.as_u16(),
                String::from_utf8_lossy(&body).to_string(),
            ));
        }

        let result: R = serde_json::from_slice(&body)
            .map_err(|e| ServiceBridgeError::ParseError(e.to_string()))?;

        Ok(result)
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
