//! Agent HTTP Client - Cliente HTTP para comunicación con el agente
//!
//! Este módulo implementa el cliente HTTP para comunicarse con el agente
//! (Devin, Kiro, etc.) vía REST API.

use crate::modules::neural_learning_types::{LearningError, LearningRequest, LearningResponse};
use reqwest::Client;
use std::sync::Arc;
use std::time::Duration;
use tracing::{debug, error, info, warn};

/// Configuración del cliente HTTP
#[derive(Debug, Clone)]
pub struct AgentHttpClientConfig {
    pub endpoint: String,
    pub timeout_seconds: u64,
    pub api_key: Option<String>,
    pub max_retries: u32,
}

impl Default for AgentHttpClientConfig {
    fn default() -> Self {
        Self {
            endpoint: "http://localhost:3102/api/v1/agent/learn".to_string(),
            timeout_seconds: 30,
            api_key: std::env::var("AGENT_API_KEY").ok(),
            max_retries: 3,
        }
    }
}

/// Cliente HTTP para comunicación con el agente
pub struct AgentHttpClient {
    client: Client,
    config: AgentHttpClientConfig,
}

impl AgentHttpClient {
    /// Crear un nuevo cliente HTTP
    pub fn new(config: AgentHttpClientConfig) -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(config.timeout_seconds))
            .build()
            .expect("Failed to create HTTP client");

        Self { client, config }
    }

    /// Crear cliente con configuración por defecto
    pub fn default_client() -> Self {
        Self::new(AgentHttpClientConfig::default())
    }

    /// Enviar una request de aprendizaje al agente
    pub async fn learn(&self, request: LearningRequest) -> Result<LearningResponse, LearningError> {
        let start = std::time::Instant::now();

        info!(
            "[AgentHttpClient] Sending learning request: {} (domain: {:?}, urgency: {:?})",
            request.request_id, request.domain, request.urgency
        );

        let mut last_error = None;

        for attempt in 0..=self.config.max_retries {
            let response = self.send_request(&request).await;

            match response {
                Ok(resp) => {
                    let latency = start.elapsed().as_millis() as u64;
                    debug!(
                        "[AgentHttpClient] Request {} completed in {}ms",
                        request.request_id, latency
                    );

                    return Ok(resp.with_latency(latency));
                }
                Err(e) => {
                    last_error = Some(e.clone());
                    warn!(
                        "[AgentHttpClient] Request {} attempt {} failed: {}",
                        request.request_id, attempt, e
                    );

                    if attempt < self.config.max_retries {
                        tokio::time::sleep(Duration::from_millis(100 * (attempt + 1) as u64)).await;
                    }
                }
            }
        }

        error!(
            "[AgentHttpClient] Request {} failed after {} retries",
            request.request_id, self.config.max_retries
        );

        Err(last_error.unwrap_or(LearningError::NetworkError("Unknown error".to_string())))
    }

    /// Enviar la request HTTP
    async fn send_request(
        &self,
        request: &LearningRequest,
    ) -> Result<LearningResponse, LearningError> {
        let url = &self.config.endpoint;

        let mut req_builder = self.client.post(url).json(request);

        // Agregar API key si está configurada
        if let Some(ref api_key) = self.config.api_key {
            req_builder = req_builder.header("Authorization", format!("Bearer {}", api_key));
        }

        let response = req_builder
            .send()
            .await
            .map_err(|e| LearningError::NetworkError(format!("HTTP request failed: {}", e)))?;

        let status = response.status();

        if !status.is_success() {
            let body = response
                .text()
                .await
                .unwrap_or_else(|_| "Unable to read response body".to_string());

            return Err(LearningError::AgentError(format!(
                "HTTP {}: {}",
                status, body
            )));
        }

        let learning_response: LearningResponse = response
            .json()
            .await
            .map_err(|e| LearningError::AgentError(format!("Failed to parse response: {}", e)))?;

        debug!(
            "[AgentHttpClient] Received response for request {} with confidence {:.2}",
            request.request_id, learning_response.confidence
        );

        Ok(learning_response)
    }

    /// Verificar si el endpoint está disponible
    pub async fn health_check(&self) -> Result<bool, LearningError> {
        let health_url = format!("{}/health", self.config.endpoint.trim_end_matches("/learn"));

        // Un health check reporta disponibilidad: si el endpoint no responde,
        // el resultado es "no saludable" (Ok(false)), no un error de la
        // operación. Solo errores de construcción de request propagan Err.
        match self
            .client
            .get(&health_url)
            .timeout(Duration::from_secs(5))
            .send()
            .await
        {
            Ok(response) => Ok(response.status().is_success()),
            Err(e) => {
                debug!("[AgentHttpClient] Health check unreachable: {}", e);
                Ok(false)
            }
        }
    }

    /// Obtener configuración actual
    pub fn config(&self) -> &AgentHttpClientConfig {
        &self.config
    }
}

/// Wrapper Arc para compartir entre threads
pub type SharedAgentHttpClient = Arc<AgentHttpClient>;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::neural_learning_types::{
        LearningContext, LearningDomain, Modality, UrgencyLevel,
    };

    #[tokio::test]
    async fn test_client_creation() {
        let config = AgentHttpClientConfig::default();
        let client = AgentHttpClient::new(config);
        assert_eq!(
            client.config().endpoint,
            "http://localhost:3102/api/v1/agent/learn"
        );
    }

    #[tokio::test]
    async fn test_request_creation() {
        let request = LearningRequest::new(
            LearningDomain::RoadmapBlockchain,
            "How to implement Proof-of-Impact?".to_string(),
        )
        .with_urgency(UrgencyLevel::High)
        .with_context(LearningContext::from_roadmap(
            "blockchain-roadmap".to_string(),
            "consensus-engine".to_string(),
        ));

        assert_eq!(request.domain, LearningDomain::RoadmapBlockchain);
        assert_eq!(request.urgency, UrgencyLevel::High);
        assert!(request.context.roadmap_id.is_some());
    }

    #[test]
    fn test_modality_string_conversion() {
        assert_eq!(Modality::Http.as_str(), "http");
        assert_eq!(Modality::WebSocket.as_str(), "websocket");
        assert_eq!(Modality::Queue.as_str(), "queue");
        assert_eq!(Modality::LocalScraper.as_str(), "local_scraper");
    }
}
