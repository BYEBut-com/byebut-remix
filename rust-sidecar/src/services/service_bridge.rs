//! Service Bridge - Inter-Service Communication Layer
//!
//! Permite que los microservicios de Rust se comuniquen entre sí de forma cohesiva.
//! Por ejemplo: rust-biological-sidecar puede llamar a rust-autonomous-sidecar
//! cuando necesita funcionalidad de orquestación.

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
        // rust-sidecar-core microservice runs on :8091 (this monolith is :8080).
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
            "rust-biological-sidecar".to_string(),
            ServiceConfig {
                name: "rust-biological-sidecar".to_string(),
                url: std::env::var("RUST_BIOLOGICAL_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8085".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
            },
        );

        services.insert(
            "rust-energy-sidecar".to_string(),
            ServiceConfig {
                name: "rust-energy-sidecar".to_string(),
                url: std::env::var("RUST_ENERGY_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8086".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
            },
        );

        services.insert(
            "rust-autonomous-sidecar".to_string(),
            ServiceConfig {
                name: "rust-autonomous-sidecar".to_string(),
                url: std::env::var("RUST_AUTONOMOUS_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8084".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
            },
        );

        services.insert(
            "rust-prediction-sidecar".to_string(),
            ServiceConfig {
                name: "rust-prediction-sidecar".to_string(),
                url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8087".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
            },
        );

        services.insert(
            "rust-blockchain-sidecar".to_string(),
            ServiceConfig {
                name: "rust-blockchain-sidecar".to_string(),
                url: std::env::var("RUST_BLOCKCHAIN_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8088".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
            },
        );

        services.insert(
            "rust-knowledge-sidecar".to_string(),
            ServiceConfig {
                name: "rust-knowledge-sidecar".to_string(),
                url: std::env::var("RUST_KNOWLEDGE_SIDECAR_URL")
                    .unwrap_or_else(|_| "http://localhost:8089".to_string()),
                version: "0.1.0".to_string(),
                enabled: false, // No implementado aún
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

impl ServiceBridge {
    pub fn new() -> Self {
        Self {
            registry: Arc::new(RwLock::new(ServiceRegistry::new())),
            client: Client::new(),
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
        let url = format!("{}{}", service_url.trim_end_matches('/'), endpoint);

        let response = if let Some(payload) = payload {
            self.client
                .post(&url)
                .json(payload)
                .send()
                .await
                .map_err(|error| ServiceBridgeError::RequestFailed(error.to_string()))?
        } else {
            self.client
                .get(&url)
                .send()
                .await
                .map_err(|error| ServiceBridgeError::RequestFailed(error.to_string()))?
        };

        let status = response.status();
        let body = response
            .bytes()
            .await
            .map_err(|error| ServiceBridgeError::RequestFailed(error.to_string()))?;

        if !status.is_success() {
            return Err(ServiceBridgeError::ServiceError(
                status.as_u16(),
                String::from_utf8_lossy(&body).into_owned(),
            ));
        }

        serde_json::from_slice(&body)
            .map_err(|error| ServiceBridgeError::ParseError(error.to_string()))
    }

    /// List all configured services (enabled and disabled), sorted by name
    pub async fn list_services(&self) -> Vec<ServiceConfig> {
        let mut services: Vec<ServiceConfig> = self
            .registry
            .read()
            .await
            .services
            .values()
            .cloned()
            .collect();
        services.sort_by(|a, b| a.name.cmp(&b.name));
        services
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_service_registry() {
        let registry = ServiceRegistry::new();
        assert!(registry.get_service("rust-media-sidecar").is_some());
        assert!(registry.get_service("nonexistent").is_none());
    }

    #[test]
    fn test_get_enabled_services() {
        let registry = ServiceRegistry::new();
        let enabled = registry.get_enabled_services();
        // Only the live monolith is enabled until split services are functional.
        assert_eq!(enabled.len(), 1);
        assert_eq!(enabled[0].name, "rust-sidecar-core");
        assert!(!registry.get_service("rust-media-sidecar").unwrap().enabled);
    }
}
