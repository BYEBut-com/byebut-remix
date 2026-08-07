use anyhow::Result;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tracing::{info, error, warn};

use crate::crypto::CryptoService;
use crate::state::{AgentState, Policy};

/// Cliente HTTP para comunicación con el backend
pub struct CommService {
    client: Client,
    backend_url: String,
    crypto: CryptoService,
}

#[derive(Debug, Serialize)]
struct RegisterRequest {
    device_name: String,
    platform: String,
    public_key: String,
}

#[derive(Debug, Deserialize)]
struct RegisterResponse {
    device_id: String,
    device_token: String,
    registration_code: String,
}

#[derive(Debug, Serialize)]
struct HeartbeatRequest {
    device_id: String,
    timestamp: i64,
    signature: String,
    current_status: String,
    pending_commands: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct HeartbeatResponse {
    status: String,
    policy: Option<Policy>,
    commands: Vec<Command>,
    server_time: i64,
}

#[derive(Debug, Deserialize)]
pub struct Command {
    pub id: String,
    pub command_type: String,
    pub payload: serde_json::Value,
    pub created_at: i64,
}

impl CommService {
    pub fn new(backend_url: String, crypto: CryptoService) -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build();
        
        Self {
            client,
            backend_url,
            crypto,
        }
    }
    
    /// Registrar dispositivo con el backend
    pub async fn register(&self, device_name: String, platform: String) -> Result<RegisterResponse> {
        let public_key = hex::encode(self.crypto.public_key());
        
        let request = RegisterRequest {
            device_name,
            platform,
            public_key,
        };
        
        let url = format!("{}/api/child-devices/register", self.backend_url);
        
        info!("Registering device with backend: {}", url);
        
        let response = self.client
            .post(&url)
            .json(&request)
            .send()
            .await?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_else(|_| "Unknown error".to_string());
            return Err(anyhow::anyhow!("Registration failed: {}", error_text));
        }
        
        let register_response: RegisterResponse = response.json().await?;
        
        info!("Device registered successfully. ID: {}", register_response.device_id);
        
        Ok(register_response)
    }
    
    /// Enviar heartbeat firmado al backend
    pub async fn heartbeat(&self, state: &AgentState) -> Result<HeartbeatResponse> {
        let timestamp = chrono::Utc::now().timestamp();
        
        // Crear payload a firmar
        let heartbeat_data = format!("{}|{}|{}", state.device_id, timestamp, state.enforcement_status);
        let signature = hex::encode(self.crypto.sign(heartbeat_data.as_bytes()));
        
        let request = HeartbeatRequest {
            device_id: state.device_id.clone(),
            timestamp,
            signature,
            current_status: format!("{:?}", state.enforcement_status),
            pending_commands: vec![],
        };
        
        let url = format!("{}/api/child-devices/{}/heartbeat", self.backend_url, state.device_id);
        
        // Authorization header con device token
        let auth_header = format!("Bearer {}", state.device_token);
        
        let response = self.client
            .post(&url)
            .header("Authorization", auth_header)
            .json(&request)
            .send()
            .await?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_else(|_| "Unknown error".to_string());
            warn!("Heartbeat failed: {}", error_text);
            return Err(anyhow::anyhow!("Heartbeat failed: {}", error_text));
        }
        
        let heartbeat_response: HeartbeatResponse = response.json().await?;
        
        info!("Heartbeat successful. Status: {}", heartbeat_response.status);
        
        Ok(heartbeat_response)
    }
    
    /// Enviar acknowledgment de comando ejecutado
    pub async fn ack_command(&self, device_token: &str, device_id: &str, command_id: &str, result: serde_json::Value) -> Result<()> {
        let url = format!(
            "{}/api/child-devices/{}/commands/{}/ack",
            self.backend_url, device_id, command_id
        );
        
        let auth_header = format!("Bearer {}", device_token);
        
        let response = self.client
            .post(&url)
            .header("Authorization", auth_header)
            .json(&result)
            .send()
            .await?;
        
        if !response.status().is_success() {
            warn!("Failed to ack command: {}", response.status());
            return Err(anyhow::anyhow!("Failed to ack command"));
        }
        
        info!("Command {} acknowledged successfully", command_id);
        Ok(())
    }
}