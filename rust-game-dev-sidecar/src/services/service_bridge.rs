//! Service Bridge - Client for communication with other sidecars
//!
//! This module provides HTTP client to communicate with:
//! - rust-media-sidecar:8083 (Sovereign Render)
//! - rust-sidecar-core:8080 (main orchestrator)

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum ServiceBridgeError {
    #[error("Service not found: {0}")]
    ServiceNotFound(String),

    #[error("Request failed: {0}")]
    RequestFailed(String),

    #[error("Service error: {0}")]
    ServiceError(u16, String),

    #[error("Parse error: {0}")]
    ParseError(String),
}

pub type ServiceBridgeResult<T> = Result<T, ServiceBridgeError>;

#[derive(Debug, Clone)]
pub struct ServiceRegistry {
    services: HashMap<String, String>, // service_name -> base_url
}

impl ServiceRegistry {
    pub fn new() -> Self {
        let mut services = HashMap::new();

        // Register known services (env-overridable; defaults = mapa de puertos
        // unificado 2026-11-12: 8080 monolito rust-sidecar, 8083 media,
        // 8091 rust-sidecar-core)
        services.insert(
            "rust-sidecar".to_string(),
            std::env::var("RUST_SIDECAR_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string()),
        );
        services.insert(
            "rust-media-sidecar".to_string(),
            std::env::var("RUST_MEDIA_SIDECAR_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8083".to_string()),
        );
        services.insert(
            "rust-sidecar-core".to_string(),
            std::env::var("RUST_SIDECAR_CORE_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8091".to_string()),
        );

        Self { services }
    }

    pub fn service_names(&self) -> Vec<String> {
        self.services.keys().cloned().collect()
    }

    pub fn get_service_url(&self, name: &str) -> Option<&String> {
        self.services.get(name)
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
        Self {
            registry: Arc::new(RwLock::new(ServiceRegistry::new())),
            client: Client::new(),
        }
    }

    /// Nombres de servicios registrados (para status/diagnóstico).
    pub fn service_names(&self) -> Vec<String> {
        self.registry
            .read()
            .map(|r| r.service_names())
            .unwrap_or_default()
    }

    /// Llamar a un endpoint de otro servicio
    pub async fn call_service<T: Serialize, R: for<'de> Deserialize<'de>>(
        &self,
        service_name: &str,
        endpoint: &str,
        payload: Option<&T>,
    ) -> ServiceBridgeResult<R> {
        let registry = self.registry.read().unwrap_or_else(|e| e.into_inner());
        let service_url = registry
            .get_service_url(service_name)
            .ok_or_else(|| ServiceBridgeError::ServiceNotFound(service_name.to_string()))?;
        let url = format!("{}{}", service_url.trim_end_matches('/'), endpoint);
        // Wake-on-demand: servicio destino asleep → ensure vía governor.
        rust_shared_modules::power::ensure_url(service_url).await;

        // Sidecars del stack exigen x-sidecar-key cuando SIDECAR_API_KEY
        // está seteada — propagarla para llamadas service-to-service.
        let api_key = std::env::var("SIDECAR_API_KEY")
            .ok()
            .filter(|k| !k.is_empty());

        // Path firmado = pathname del request final (sin query ni host),
        // que es lo que ve el guard del sidecar destino.
        let sign_path = reqwest::Url::parse(&url)
            .map(|u| u.path().to_string())
            .unwrap_or_default();

        let response = if let Some(payload) = payload {
            let mut rb = self.client.post(&url);
            if let Some(k) = api_key.as_deref() {
                rb = rb.header("x-sidecar-key", k);
            }
            let rb = rust_shared_modules::sidecar_auth::sign_reqwest(rb.json(payload), "POST", &sign_path);
            rb.send()
                .await
                .map_err(|error| ServiceBridgeError::RequestFailed(error.to_string()))?
        } else {
            let mut rb = self.client.get(&url);
            if let Some(k) = api_key.as_deref() {
                rb = rb.header("x-sidecar-key", k);
            }
            let rb = rust_shared_modules::sidecar_auth::sign_reqwest(rb, "GET", &sign_path);
            rb.send()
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

    /// Obtener el health check de un servicio
    pub async fn health_check(&self, service_name: &str) -> ServiceBridgeResult<HealthStatus> {
        self.call_service::<(), HealthStatus>(service_name, "/health", None)
            .await
    }
}

impl Default for ServiceBridge {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Deserialize)]
pub struct HealthStatus {
    pub status: String,
    /// No todos los sidecars lo informan (:8080 no lo emite) — default "".
    #[serde(default)]
    pub service: String,
    pub version: String,
}
