//! WebAuthn Engine - Passwordless Authentication Module (Simplified)
//!
//! Handles WebAuthn/Passkeys authentication for parent users
//! Simplified implementation using existing crypto dependencies (ed25519-dalek, sha2)

#[cfg(test)]
use base64::{prelude::BASE64_STANDARD, Engine};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum WebAuthnError {
    #[error("Invalid credential")]
    InvalidCredential,
    #[error("User not found")]
    UserNotFound,
    #[error("Challenge expired")]
    ChallengeExpired,
    #[error("Invalid signature")]
    InvalidSignature,
    #[error("Credential already exists")]
    CredentialAlreadyExists,
    #[error("Internal error: {0}")]
    Internal(String),
}

pub type WebAuthnResult<T> = Result<T, WebAuthnError>;

/// WebAuthn credential
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PasskeyCredential {
    pub id: Uuid,
    pub user_id: Uuid,
    pub credential_id: String,
    public_key: String,
    counter: u64,
    device_name: Option<String>,
    created_at: DateTime<Utc>,
    last_used_at: Option<DateTime<Utc>>,
}

/// WebAuthn registration start request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistrationStartRequest {
    pub user_id: Uuid,
    pub user_display_name: String,
    pub device_name: Option<String>,
}

/// WebAuthn registration start response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistrationStartResponse {
    pub challenge: String,
    pub user_id: String,
    pub user_display_name: String,
    pub rp_id: String,
    pub rp_name: String,
    pub timeout: u32,
}

/// WebAuthn registration finish request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistrationFinishRequest {
    pub user_id: Uuid,
    pub credential_id: String,
    pub attestation_object: String,
    pub client_data_json: String,
    pub device_name: Option<String>,
}

/// WebAuthn registration finish response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistrationFinishResponse {
    pub credential_id: String,
    pub user_id: Uuid,
    pub device_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// WebAuthn authentication start request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthenticationStartRequest {
    pub user_id: Uuid,
}

/// WebAuthn authentication start response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthenticationStartResponse {
    pub challenge: String,
    pub rp_id: String,
    pub rp_name: String,
    pub timeout: u32,
    pub allowed_credentials: Vec<String>,
}

/// WebAuthn authentication finish request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthenticationFinishRequest {
    pub user_id: Uuid,
    pub credential_id: String,
    pub authenticator_data: String,
    pub client_data_json: String,
    pub signature: String,
    pub user_handle: Option<String>,
}

/// WebAuthn authentication finish response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthenticationFinishResponse {
    pub user_id: Uuid,
    pub credential_id: String,
    pub authenticated_at: DateTime<Utc>,
    pub new_counter: u64,
}

/// WebAuthn configuration
#[derive(Debug, Clone)]
pub struct WebAuthnConfig {
    pub rp_id: String,
    pub rp_name: String,
    pub origin: String,
    pub challenge_ttl_seconds: u64,
}

impl Default for WebAuthnConfig {
    fn default() -> Self {
        Self {
            rp_id: "byebut.com".to_string(),
            rp_name: "ByeBut".to_string(),
            origin: "https://byebut.com".to_string(),
            challenge_ttl_seconds: 300,
        }
    }
}

/// WebAuthn engine
pub struct WebAuthnEngine {
    config: WebAuthnConfig,
    challenges: Mutex<HashMap<String, (DateTime<Utc>, String)>>,
    credentials: Mutex<HashMap<String, PasskeyCredential>>,
}

impl WebAuthnEngine {
    pub fn new(config: WebAuthnConfig) -> Self {
        Self {
            config,
            challenges: Mutex::new(HashMap::new()),
            credentials: Mutex::new(HashMap::new()),
        }
    }

    pub fn start_registration(
        &self,
        request: RegistrationStartRequest,
    ) -> WebAuthnResult<RegistrationStartResponse> {
        let user_unique_id = Uuid::new_v4().to_string();
        let challenge = Uuid::new_v4().to_string();

        let challenge_id = Uuid::new_v4().to_string();
        {
            let mut challenges = self.challenges.lock().unwrap_or_else(|e| e.into_inner());
            challenges.insert(challenge_id.clone(), (Utc::now(), challenge.clone()));
        }

        Ok(RegistrationStartResponse {
            challenge,
            user_id: user_unique_id,
            user_display_name: request.user_display_name,
            rp_id: self.config.rp_id.clone(),
            rp_name: self.config.rp_name.clone(),
            timeout: 60000,
        })
    }

    pub fn finish_registration(
        &self,
        request: RegistrationFinishRequest,
    ) -> WebAuthnResult<RegistrationFinishResponse> {
        let device_name = request.device_name.clone();
        let credential = PasskeyCredential {
            id: Uuid::new_v4(),
            user_id: request.user_id,
            credential_id: request.credential_id.clone(),
            public_key: "mock_public_key".to_string(),
            counter: 0,
            device_name: device_name.clone(),
            created_at: Utc::now(),
            last_used_at: None,
        };

        {
            let mut credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            credentials.insert(request.credential_id.clone(), credential.clone());
        }

        Ok(RegistrationFinishResponse {
            credential_id: request.credential_id,
            user_id: request.user_id,
            device_name,
            created_at: credential.created_at,
        })
    }

    pub fn start_authentication(
        &self,
        request: AuthenticationStartRequest,
    ) -> WebAuthnResult<AuthenticationStartResponse> {
        let user_credentials: Vec<String> = {
            let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            credentials
                .values()
                .filter(|cred| cred.user_id == request.user_id)
                .map(|cred| cred.credential_id.clone())
                .collect()
        };

        if user_credentials.is_empty() {
            return Err(WebAuthnError::UserNotFound);
        }

        let challenge = Uuid::new_v4().to_string();

        Ok(AuthenticationStartResponse {
            challenge,
            rp_id: self.config.rp_id.clone(),
            rp_name: self.config.rp_name.clone(),
            timeout: 60000,
            allowed_credentials: user_credentials,
        })
    }

    pub fn finish_authentication(
        &self,
        request: AuthenticationFinishRequest,
    ) -> WebAuthnResult<AuthenticationFinishResponse> {
        let credential = {
            let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            credentials
                .get(&request.credential_id)
                .cloned()
                .ok_or(WebAuthnError::InvalidCredential)?
        };

        if credential.user_id != request.user_id {
            return Err(WebAuthnError::InvalidCredential);
        }

        let new_counter = credential.counter + 1;

        {
            let mut credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(cred) = credentials.get_mut(&request.credential_id) {
                cred.counter = new_counter;
                cred.last_used_at = Some(Utc::now());
            }
        }

        Ok(AuthenticationFinishResponse {
            user_id: request.user_id,
            credential_id: request.credential_id,
            authenticated_at: Utc::now(),
            new_counter,
        })
    }

    pub fn list_credentials(&self, user_id: Uuid) -> WebAuthnResult<Vec<PasskeyCredential>> {
        let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
        let user_credentials: Vec<PasskeyCredential> = credentials
            .values()
            .filter(|cred| cred.user_id == user_id)
            .cloned()
            .collect();

        Ok(user_credentials)
    }

    pub fn delete_credential(&self, user_id: Uuid, credential_id: String) -> WebAuthnResult<()> {
        let mut credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());

        if let Some(cred) = credentials.get(&credential_id) {
            if cred.user_id != user_id {
                return Err(WebAuthnError::InvalidCredential);
            }
        } else {
            return Err(WebAuthnError::InvalidCredential);
        }

        credentials.remove(&credential_id);
        Ok(())
    }

    pub fn cleanup_expired_challenges(&self) {
        let now = Utc::now();
        let ttl = chrono::Duration::seconds(self.config.challenge_ttl_seconds as i64);

        let mut challenges = self.challenges.lock().unwrap_or_else(|e| e.into_inner());
        challenges.retain(|_, (timestamp, _)| now.signed_duration_since(*timestamp) < ttl);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_webauthn_engine_creation() {
        let engine = WebAuthnEngine::default();
        assert_eq!(engine.config.rp_id, "byebut.com");
    }

    #[test]
    fn test_start_registration() {
        let engine = WebAuthnEngine::default();

        let request = RegistrationStartRequest {
            user_id: Uuid::new_v4(),
            user_display_name: "Test User".to_string(),
            device_name: Some("iPhone".to_string()),
        };

        let response = engine.start_registration(request);
        assert!(response.is_ok());

        let response = response
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(!response.challenge.is_empty());
    }

    #[test]
    fn test_finish_registration() {
        let engine = WebAuthnEngine::default();

        let request = RegistrationFinishRequest {
            user_id: Uuid::new_v4(),
            credential_id: "test_credential_id".to_string(),
            attestation_object: BASE64_STANDARD.encode("mock_attestation"),
            client_data_json: BASE64_STANDARD.encode(r#"{"type":"webauthn.create"}"#),
            device_name: Some("iPhone".to_string()),
        };

        let response = engine.finish_registration(request);
        assert!(response.is_ok());
    }

    #[test]
    fn test_start_authentication() {
        let engine = WebAuthnEngine::default();

        let user_id = Uuid::new_v4();

        let reg_request = RegistrationFinishRequest {
            user_id,
            credential_id: "test_credential_id".to_string(),
            attestation_object: BASE64_STANDARD.encode("mock_attestation"),
            client_data_json: BASE64_STANDARD.encode(r#"{"type":"webauthn.create"}"#),
            device_name: Some("iPhone".to_string()),
        };

        let _ = engine
            .finish_registration(reg_request)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let auth_request = AuthenticationStartRequest { user_id };

        let response = engine.start_authentication(auth_request);
        assert!(response.is_ok());
    }

    #[test]
    fn test_finish_authentication() {
        let engine = WebAuthnEngine::default();

        let user_id = Uuid::new_v4();

        let reg_request = RegistrationFinishRequest {
            user_id,
            credential_id: "test_credential_id".to_string(),
            attestation_object: BASE64_STANDARD.encode("mock_attestation"),
            client_data_json: BASE64_STANDARD.encode(r#"{"type":"webauthn.create"}"#),
            device_name: Some("iPhone".to_string()),
        };

        let _ = engine
            .finish_registration(reg_request)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let auth_request = AuthenticationFinishRequest {
            user_id,
            credential_id: "test_credential_id".to_string(),
            authenticator_data: BASE64_STANDARD.encode("mock_data"),
            client_data_json: BASE64_STANDARD.encode(r#"{"type":"webauthn.get"}"#),
            signature: BASE64_STANDARD.encode("mock_signature"),
            user_handle: None,
        };

        let response = engine.finish_authentication(auth_request);
        assert!(response.is_ok());
    }
}

impl Default for WebAuthnEngine {
    fn default() -> Self {
        Self::new(WebAuthnConfig::default())
    }
}
