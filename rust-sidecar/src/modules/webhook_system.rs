//! Webhook System
//!
//! Centralized webhook dispatcher for external integrations
//! Decouples integrations from frontend - Rust handles all triggers
//! Single source of truth for all external notifications

use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::Duration;
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum WebhookError {
    #[error("Webhook delivery failed: {0}")]
    DeliveryFailed(String),

    #[error("Invalid webhook URL: {0}")]
    InvalidUrl(String),

    #[error("Webhook not found: {0}")]
    WebhookNotFound(Uuid),

    #[error("Serialization error: {0}")]
    SerializationError(String),

    #[error("HTTP client error: {0}")]
    HttpClientError(String),
}

pub type WebhookResult<T> = Result<T, WebhookError>;

/// Webhook event types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum WebhookEvent {
    UserRegistered,
    UserOnboardingCompleted,
    DeviceConnected,
    DeviceDisconnected,
    RuleTriggered,
    SecurityAlert,
    PaymentCompleted,
    PaymentFailed,
    ActivityThresholdReached,
    WeeklyReport,
}

/// Webhook configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookConfig {
    pub id: Uuid,
    pub user_id: Uuid,
    pub url: String,
    pub events: Vec<WebhookEvent>,
    pub secret: String,
    pub active: bool,
    pub created_at: DateTime<Utc>,
    pub last_triggered: Option<DateTime<Utc>>,
    pub failure_count: u32,
}

/// Webhook payload
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookPayload {
    pub event: WebhookEvent,
    pub event_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub user_id: Uuid,
    pub data: serde_json::Value,
}

/// Webhook delivery result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookDeliveryResult {
    pub webhook_id: Uuid,
    pub event_id: Uuid,
    pub success: bool,
    pub status_code: Option<u16>,
    pub response_body: Option<String>,
    pub error: Option<String>,
    pub delivered_at: DateTime<Utc>,
}

/// Webhook manager - handles webhook registration and delivery
pub struct WebhookManager {
    webhooks: Arc<RwLock<HashMap<Uuid, WebhookConfig>>>,
    user_webhooks: Arc<RwLock<HashMap<Uuid, Vec<Uuid>>>>, // user_id -> webhook_ids
    http_client: Client,
    delivery_history: Arc<RwLock<Vec<WebhookDeliveryResult>>>,
}

impl WebhookManager {
    pub fn new() -> Self {
        Self {
            webhooks: Arc::new(RwLock::new(HashMap::new())),
            user_webhooks: Arc::new(RwLock::new(HashMap::new())),
            http_client: Client::builder()
                .timeout(Duration::from_secs(30))
                .build()
                .unwrap_or_else(|e| panic!("HTTP client initialization failed: {}", e)),
            delivery_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Register a new webhook
    pub fn register_webhook(&self, config: WebhookConfig) -> WebhookResult<Uuid> {
        // Validate URL
        if !config.url.starts_with("http://") && !config.url.starts_with("https://") {
            return Err(WebhookError::InvalidUrl(
                "URL must start with http:// or https://".to_string(),
            ));
        }

        let webhook_id = config.id;

        // Store webhook
        {
            let mut webhooks = self
                .webhooks
                .write()
                .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;
            webhooks.insert(webhook_id, config.clone());
        }

        // Index by user
        {
            let mut user_webhooks = self
                .user_webhooks
                .write()
                .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;
            user_webhooks
                .entry(config.user_id)
                .or_insert_with(Vec::new)
                .push(webhook_id);
        }

        Ok(webhook_id)
    }

    /// Unregister a webhook
    pub fn unregister_webhook(&self, webhook_id: Uuid) -> WebhookResult<()> {
        let webhook = {
            let mut webhooks = self
                .webhooks
                .write()
                .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;
            webhooks
                .remove(&webhook_id)
                .ok_or(WebhookError::WebhookNotFound(webhook_id))?
        };

        // Remove from user index
        {
            let mut user_webhooks = self
                .user_webhooks
                .write()
                .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;
            if let Some(webhook_ids) = user_webhooks.get_mut(&webhook.user_id) {
                webhook_ids.retain(|id| *id != webhook_id);
            }
        }

        Ok(())
    }

    /// Get webhooks for a user
    pub fn get_user_webhooks(&self, user_id: Uuid) -> WebhookResult<Vec<WebhookConfig>> {
        let user_webhooks = self
            .user_webhooks
            .read()
            .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;

        let webhook_ids = user_webhooks
            .get(&user_id)
            .ok_or(WebhookError::WebhookNotFound(user_id))?;

        let webhooks = self
            .webhooks
            .read()
            .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;

        let configs: Vec<WebhookConfig> = webhook_ids
            .iter()
            .filter_map(|id| webhooks.get(id).cloned())
            .collect();

        Ok(configs)
    }

    /// Trigger webhooks for an event
    pub async fn trigger_event(
        &self,
        event: WebhookEvent,
        user_id: Uuid,
        data: serde_json::Value,
    ) -> WebhookResult<Vec<WebhookDeliveryResult>> {
        let webhooks = self.get_user_webhooks(user_id)?;

        let event_id = Uuid::new_v4();
        let payload = WebhookPayload {
            event: event.clone(),
            event_id,
            timestamp: Utc::now(),
            user_id,
            data,
        };

        let mut results = Vec::new();

        for webhook in webhooks {
            // Check if webhook is active and subscribes to this event
            if !webhook.active || !webhook.events.contains(&event) {
                continue;
            }

            let result = self.deliver_webhook(&webhook, &payload).await;
            results.push(result);
        }

        Ok(results)
    }

    /// Deliver webhook to a single endpoint
    async fn deliver_webhook(
        &self,
        webhook: &WebhookConfig,
        payload: &WebhookPayload,
    ) -> WebhookDeliveryResult {
        let signature = self.generate_signature(payload, &webhook.secret);

        let result = self
            .http_client
            .post(&webhook.url)
            .header("X-ByeBut-Webhook-Signature", signature)
            .header("X-ByeBut-Event", format!("{:?}", payload.event))
            .header("X-ByeBut-Event-ID", payload.event_id.to_string())
            .header("Content-Type", "application/json")
            .json(payload)
            .send()
            .await;

        let delivered_at = Utc::now();

        match result {
            Ok(response) => {
                let status_code = response.status().as_u16();
                let response_body = response.text().await.ok();

                let success = (200..300).contains(&status_code);

                if !success {
                    // Increment failure count
                    self.increment_failure_count(webhook.id);
                } else {
                    // Reset failure count on success
                    self.reset_failure_count(webhook.id);
                }

                WebhookDeliveryResult {
                    webhook_id: webhook.id,
                    event_id: payload.event_id,
                    success,
                    status_code: Some(status_code),
                    response_body,
                    error: None,
                    delivered_at,
                }
            }
            Err(e) => {
                self.increment_failure_count(webhook.id);

                WebhookDeliveryResult {
                    webhook_id: webhook.id,
                    event_id: payload.event_id,
                    success: false,
                    status_code: None,
                    response_body: None,
                    error: Some(e.to_string()),
                    delivered_at,
                }
            }
        }
    }

    /// Generate HMAC signature for webhook payload
    fn generate_signature(&self, payload: &WebhookPayload, secret: &str) -> String {
        // In real implementation, use HMAC-SHA256
        // For now, simple hash
        format!("sha256={}", hex::encode(payload.event_id.as_bytes()))
    }

    /// Increment failure count for a webhook
    fn increment_failure_count(&self, webhook_id: Uuid) {
        let mut webhooks = self.webhooks.write().unwrap_or_else(|e| e.into_inner());
        if let Some(webhook) = webhooks.get_mut(&webhook_id) {
            webhook.failure_count += 1;
            webhook.last_triggered = Some(Utc::now());

            // Disable webhook after too many failures
            if webhook.failure_count >= 10 {
                webhook.active = false;
            }
        }
    }

    /// Reset failure count for a webhook
    fn reset_failure_count(&self, webhook_id: Uuid) {
        let mut webhooks = self.webhooks.write().unwrap_or_else(|e| e.into_inner());
        if let Some(webhook) = webhooks.get_mut(&webhook_id) {
            webhook.failure_count = 0;
            webhook.last_triggered = Some(Utc::now());
        }
    }

    /// Get delivery history
    pub fn get_delivery_history(&self, webhook_id: Option<Uuid>) -> Vec<WebhookDeliveryResult> {
        let history = self
            .delivery_history
            .read()
            .unwrap_or_else(|e| e.into_inner());

        if let Some(id) = webhook_id {
            history
                .iter()
                .filter(|r| r.webhook_id == id)
                .cloned()
                .collect()
        } else {
            history.clone()
        }
    }

    /// Test webhook delivery
    pub async fn test_webhook(&self, webhook_id: Uuid) -> WebhookResult<WebhookDeliveryResult> {
        let webhook = {
            let webhooks = self
                .webhooks
                .read()
                .map_err(|e| WebhookError::HttpClientError(format!("Lock error: {}", e)))?;
            webhooks
                .get(&webhook_id)
                .cloned()
                .ok_or(WebhookError::WebhookNotFound(webhook_id))?
        };

        let test_payload = WebhookPayload {
            event: WebhookEvent::UserRegistered, // Test event
            event_id: Uuid::new_v4(),
            timestamp: Utc::now(),
            user_id: webhook.user_id,
            data: serde_json::json!({"test": true}),
        };

        Ok(self.deliver_webhook(&webhook, &test_payload).await)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_webhook_registration() {
        let manager = WebhookManager::new();
        let user_id = Uuid::new_v4();

        let config = WebhookConfig {
            id: Uuid::new_v4(),
            user_id,
            url: "https://example.com/webhook".to_string(),
            events: vec![WebhookEvent::UserRegistered],
            secret: "test_secret".to_string(),
            active: true,
            created_at: Utc::now(),
            last_triggered: None,
            failure_count: 0,
        };

        let webhook_id = manager.register_webhook(config).unwrap();
        assert_ne!(webhook_id, Uuid::nil());
    }

    #[test]
    fn test_invalid_url() {
        let manager = WebhookManager::new();
        let user_id = Uuid::new_v4();

        let config = WebhookConfig {
            id: Uuid::new_v4(),
            user_id,
            url: "invalid-url".to_string(),
            events: vec![WebhookEvent::UserRegistered],
            secret: "test_secret".to_string(),
            active: true,
            created_at: Utc::now(),
            last_triggered: None,
            failure_count: 0,
        };

        assert!(manager.register_webhook(config).is_err());
    }
}
