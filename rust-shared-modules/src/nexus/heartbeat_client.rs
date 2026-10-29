//! NEXUS - Heartbeat Client for Sidecars
//!
//! Provides a simple client for sidecars to send heartbeat updates
//! to the Dev-Core Gateway.

use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Serialize)]
pub struct HeartbeatUpdate {
    pub agent_id: String,
    pub current_load_pct: f64,
    pub avg_latency_ms: u64,
}

#[derive(Debug, Deserialize)]
pub struct HeartbeatResponse {
    pub message: String,
    pub agent_id: String,
}

pub struct HeartbeatClient {
    gateway_url: String,
    client: reqwest::Client,
}

impl HeartbeatClient {
    pub fn new(gateway_url: String) -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();

        Self {
            gateway_url,
            client,
        }
    }

    pub async fn send_heartbeat(&self, update: HeartbeatUpdate) -> Result<HeartbeatResponse, String> {
        let url = format!("{}/api/gateway/nexus/agents/heartbeat", self.gateway_url);

        match self.client
            .post(&url)
            .json(&update)
            .send()
            .await
        {
            Ok(response) => {
                if response.status().is_success() {
                    match response.json().await {
                        Ok(resp) => Ok(resp),
                        Err(e) => Err(format!("Failed to parse response: {}", e)),
                    }
                } else {
                    Err(format!("Gateway returned error: {}", response.status()))
                }
            }
            Err(e) => Err(format!("Failed to send heartbeat: {}", e)),
        }
    }
}

impl Default for HeartbeatClient {
    fn default() -> Self {
        Self::new("http://127.0.0.1:4040".to_string())
    }
}
