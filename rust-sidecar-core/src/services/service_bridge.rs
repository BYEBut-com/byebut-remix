//! Service Bridge - Inter-Service Communication Layer
//!
//! Permite que los microservicios de Rust se comuniquen entre sí de forma cohesiva.
//! Por ejemplo: rust-biological-sidecar puede llamar a rust-autonomous-sidecar
//! cuando necesita funcionalidad de orquestación.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

const CONNECT_TIMEOUT: Duration = Duration::from_millis(500);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(2);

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
                enabled: true,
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

        services.insert(
            "rust-dev-core-gateway".to_string(),
            ServiceConfig {
                name: "rust-dev-core-gateway".to_string(),
                url: std::env::var("RUST_DEV_CORE_GATEWAY_URL")
                    .unwrap_or_else(|_| "http://localhost:4040".to_string()),
                version: "0.1.0".to_string(),
                enabled: true,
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

impl Default for ServiceRegistry {
    fn default() -> Self {
        Self::new()
    }
}

/// Service Bridge - Cliente para comunicación inter-servicios
pub struct ServiceBridge {
    registry: Arc<RwLock<ServiceRegistry>>,
    client: Client,
}

impl ServiceBridge {
    pub fn new() -> Self {
        let client = Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(REQUEST_TIMEOUT)
            .build()
            .unwrap_or_else(|err| {
                tracing::error!(
                    "ServiceBridge: reqwest client builder failed ({err}); using default client"
                );
                Client::new()
            });

        Self {
            registry: Arc::new(RwLock::new(ServiceRegistry::new())),
            client,
        }
    }

    /// Llamar a un endpoint de otro servicio
    pub async fn call_service<T: Serialize, R: for<'de> Deserialize<'de>>(
        &self,
        service_name: &str,
        endpoint: &str,
        payload: Option<&T>,
    ) -> Result<R, ServiceBridgeError> {
        let service_url = {
            let registry = self.registry.read().await;
            registry
                .get_service_url(service_name)
                .ok_or_else(|| ServiceBridgeError::ServiceNotFound(service_name.to_string()))?
        };

        let url = format!("{}{}", service_url, endpoint);
        // Wake-on-demand: servicio destino asleep → ensure vía governor.
        rust_shared_modules::power::ensure_url(&service_url).await;
        let method = if payload.is_some() { "POST" } else { "GET" };
        let started_at = std::time::Instant::now();

        let response = if let Some(payload) = payload {
            self.client
                .post(&url)
                .json(payload)
                .send()
                .await
                .map_err(|error| request_error(service_name, method, started_at, &error))?
        } else {
            self.client
                .get(&url)
                .send()
                .await
                .map_err(|error| request_error(service_name, method, started_at, &error))?
        };

        let status = response.status();
        if !status.is_success() {
            tracing::warn!(
                service = service_name,
                method,
                status = status.as_u16(),
                duration_ms = started_at.elapsed().as_millis() as u64,
                "Inter-service request returned a non-success status"
            );
            return Err(ServiceBridgeError::ServiceError(
                service_name.to_string(),
                status.as_u16(),
            ));
        }

        let body = response
            .bytes()
            .await
            .map_err(|error| request_error(service_name, method, started_at, &error))?;
        let result: R = serde_json::from_slice(&body).map_err(|_| {
            tracing::warn!(
                service = service_name,
                method,
                duration_ms = started_at.elapsed().as_millis() as u64,
                "Inter-service response contained invalid JSON"
            );
            ServiceBridgeError::InvalidResponse(service_name.to_string())
        })?;

        tracing::debug!(
            service = service_name,
            method,
            status = status.as_u16(),
            duration_ms = started_at.elapsed().as_millis() as u64,
            "Inter-service request completed"
        );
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
        self.health_check(service_name)
            .await
            .is_ok_and(|health| health.status == "healthy")
    }
}

impl Default for ServiceBridge {
    fn default() -> Self {
        Self::new()
    }
}

fn request_error(
    service_name: &str,
    method: &str,
    started_at: std::time::Instant,
    error: &reqwest::Error,
) -> ServiceBridgeError {
    if error.is_timeout() {
        tracing::warn!(
            service = service_name,
            method,
            error_kind = "timeout",
            duration_ms = started_at.elapsed().as_millis() as u64,
            "Inter-service request failed"
        );
        ServiceBridgeError::RequestTimeout(service_name.to_string())
    } else {
        tracing::warn!(
            service = service_name,
            method,
            error_kind = "connection_or_transport",
            duration_ms = started_at.elapsed().as_millis() as u64,
            "Inter-service request failed"
        );
        ServiceBridgeError::RequestFailed(service_name.to_string())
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

    #[error("Request to service {0} timed out")]
    RequestTimeout(String),

    #[error("Request to service {0} failed")]
    RequestFailed(String),

    #[error("Service {0} returned HTTP status {1}")]
    ServiceError(String, u16),

    #[error("Service {0} returned an invalid JSON response")]
    InvalidResponse(String),
}

/// Actix-web helper para inyectar ServiceBridge
pub fn service_bridge_config(cfg: &mut actix_web::web::ServiceConfig) {
    cfg.app_data(actix_web::web::Data::new(ServiceBridge::new()));
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockito::{Matcher, Server};
    use std::time::Duration;

    async fn bridge_with_service_url(service_url: &str) -> ServiceBridge {
        let bridge = ServiceBridge::new();
        let client = Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(REQUEST_TIMEOUT)
            .no_proxy()
            .build()
            .expect("valid test HTTP client configuration");
        let mut bridge = bridge;
        bridge.client = client;
        let mut registry = bridge.registry.write().await;
        let service = registry
            .services
            .get_mut("rust-media-sidecar")
            .expect("media service is registered");
        service.url = service_url.to_string();
        drop(registry);
        bridge
    }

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
        assert_eq!(enabled.len(), 3);
        assert!(enabled
            .iter()
            .any(|service| service.name == "rust-sidecar-core"));
        assert!(enabled
            .iter()
            .any(|service| service.name == "rust-media-sidecar"));
        assert!(enabled
            .iter()
            .any(|service| service.name == "rust-dev-core-gateway"));
        assert!(registry.get_service("rust-media-sidecar").unwrap().enabled);
    }

    #[tokio::test]
    async fn call_service_sends_get_and_decodes_json() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("GET", "/health")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"status":"healthy"}"#)
            .create_async()
            .await;
        let bridge = bridge_with_service_url(&server.url()).await;

        let response: serde_json::Value = bridge
            .call_service("rust-media-sidecar", "/health", None::<&()>)
            .await
            .expect("successful JSON response");

        assert_eq!(response["status"], "healthy");
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn call_service_sends_post_payload() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("POST", "/tasks")
            .match_body(Matcher::Json(serde_json::json!({"task":"inspect"})))
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(r#"{"accepted":true}"#)
            .create_async()
            .await;
        let bridge = bridge_with_service_url(&server.url()).await;

        let response: serde_json::Value = bridge
            .call_service(
                "rust-media-sidecar",
                "/tasks",
                Some(&serde_json::json!({"task":"inspect"})),
            )
            .await
            .expect("successful POST response");

        assert_eq!(response["accepted"], true);
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn call_service_does_not_include_error_body_in_http_failure() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("GET", "/health")
            .with_status(503)
            .with_body("private response details")
            .create_async()
            .await;
        let bridge = bridge_with_service_url(&server.url()).await;

        let error = bridge
            .call_service::<(), serde_json::Value>("rust-media-sidecar", "/health", None)
            .await
            .expect_err("non-success status must fail");

        assert!(matches!(
            error,
            ServiceBridgeError::ServiceError(ref service, 503)
                if service == "rust-media-sidecar"
        ));
        assert!(!error.to_string().contains("private response details"));
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn call_service_reports_invalid_json_without_echoing_response() {
        let mut server = Server::new_async().await;
        let mock = server
            .mock("GET", "/health")
            .with_status(200)
            .with_body("not-json")
            .create_async()
            .await;
        let bridge = bridge_with_service_url(&server.url()).await;

        let error = bridge
            .call_service::<(), serde_json::Value>("rust-media-sidecar", "/health", None)
            .await
            .expect_err("invalid JSON must fail");

        assert!(matches!(
            error,
            ServiceBridgeError::InvalidResponse(ref service)
                if service == "rust-media-sidecar"
        ));
        mock.assert_async().await;
    }

    #[tokio::test]
    async fn call_service_reports_connection_failure_without_echoing_url() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind local test listener");
        let address = listener.local_addr().expect("read local listener address");
        drop(listener);
        let bridge = bridge_with_service_url(&format!("http://{address}")).await;

        let error = bridge
            .call_service::<(), serde_json::Value>("rust-media-sidecar", "/health", None)
            .await
            .expect_err("connection failure must be explicit");

        match &error {
            ServiceBridgeError::RequestFailed(service)
            | ServiceBridgeError::RequestTimeout(service) => {
                assert_eq!(service, "rust-media-sidecar")
            }
            other => panic!("expected explicit connection error, received {other:?}"),
        }
        assert!(!error.to_string().contains(&address.to_string()));
    }

    #[tokio::test]
    async fn call_service_enforces_request_timeout() {
        use tokio::{io::AsyncWriteExt, net::TcpListener, time::sleep};

        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind delayed local response");
        let address = listener.local_addr().expect("read local listener address");
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.expect("accept client connection");
            sleep(Duration::from_millis(100)).await;
            let _ = stream
                .write_all(
                    b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 20\r\nConnection: close\r\n\r\n{\"status\":\"healthy\"}",
                )
                .await;
        });
        let mut bridge = bridge_with_service_url(&format!("http://{address}")).await;
        bridge.client = Client::builder()
            .timeout(Duration::from_millis(20))
            .no_proxy()
            .build()
            .expect("valid test HTTP client configuration");

        let error = bridge
            .call_service::<(), serde_json::Value>("rust-media-sidecar", "/health", None)
            .await
            .expect_err("request must respect the configured timeout");

        assert!(matches!(
            error,
            ServiceBridgeError::RequestTimeout(ref service)
                if service == "rust-media-sidecar"
        ));
        server.await.expect("delayed local response server");
    }
}
