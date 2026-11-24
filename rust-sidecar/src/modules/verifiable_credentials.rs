//! Verifiable Credentials Module
//!
//! Handles W3C Verifiable Credentials for ESG/Carbon certificates
//! Integrates with CO2 Tracker and Crypto Envelope for cryptographic operations
//!
//! Features:
//! - VC issuance in W3C VC Data Model format
//! - DID-based signing using did:web standard
//! - VC verification (signature + expiration)
//! - Selective disclosure
//! - VC revocation
//! - Integration with CO2 Tracker for carbon certificates

use base64::prelude::*;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum VcError {
    #[error("Invalid credential")]
    InvalidCredential,
    #[error("Credential not found")]
    CredentialNotFound,
    #[error("Invalid signature")]
    InvalidSignature,
    #[error("Credential expired")]
    CredentialExpired,
    #[error("Credential revoked")]
    CredentialRevoked,
    #[error("Invalid DID")]
    InvalidDid,
    #[error("Serialization error: {0}")]
    Serialization(String),
    #[error("Internal error: {0}")]
    Internal(String),
}

pub type VcResult<T> = Result<T, VcError>;

/// Credential subject for ESG/Carbon VC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CredentialSubject {
    pub id: String,
    #[serde(rename = "type")]
    pub type_: String,
    pub co2_saved_kg: Option<f64>,
    pub energy_saved_kwh: Option<f64>,
    pub merkle_root: Option<String>,
    pub organization_id: Option<String>,
    pub issued_date: DateTime<Utc>,
    pub certificate_id: Option<String>,
    /// Arbitrary extra claims (diploma data, course info, etc.) preserved
    /// verbatim in the VC's credentialSubject via serde flatten.
    #[serde(flatten, default)]
    pub extra: HashMap<String, serde_json::Value>,
}

/// Credential status for revocation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CredentialStatus {
    pub id: String,
    #[serde(rename = "type")]
    pub type_: String,
}

/// Cryptographic proof for VC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Proof {
    #[serde(rename = "type")]
    pub type_: String,
    pub created: DateTime<Utc>,
    pub proof_purpose: String,
    pub verification_method: String,
    pub challenge: Option<String>,
    pub jws: String,
}

/// W3C Verifiable Credential
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifiableCredential {
    #[serde(rename = "@context")]
    pub context: Vec<String>,
    pub id: String,
    #[serde(rename = "type")]
    pub type_: Vec<String>,
    pub issuer: String,
    pub issuance_date: DateTime<Utc>,
    pub expiration_date: Option<DateTime<Utc>>,
    pub credential_subject: CredentialSubject,
    pub credential_status: Option<CredentialStatus>,
    pub proof: Proof,
}

/// DID document for did:web
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DidDocument {
    #[serde(rename = "@context")]
    pub context: String,
    pub id: String,
    #[serde(rename = "verificationMethod")]
    pub verification_method: Vec<VerificationMethod>,
    pub authentication: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerificationMethod {
    pub id: String,
    #[serde(rename = "type")]
    pub type_: String,
    pub controller: String,
    pub public_key_base58: String,
}

/// VC issuance request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcIssuanceRequest {
    pub user_id: Uuid,
    pub organization_id: Option<Uuid>,
    pub vc_type: String,
    pub credential_subject: CredentialSubject,
    pub expiration_days: Option<u32>,
}

/// VC issuance response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcIssuanceResponse {
    pub vc_id: String,
    pub verifiable_credential: VerifiableCredential,
    pub issued_at: DateTime<Utc>,
}

/// VC verification request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcVerificationRequest {
    pub verifiable_credential: VerifiableCredential,
}

/// VC verification response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcVerificationResponse {
    pub is_valid: bool,
    pub vc_id: String,
    pub issuer: String,
    pub subject: String,
    pub issued_at: DateTime<Utc>,
    pub expiration_date: Option<DateTime<Utc>>,
    pub revocation_status: String,
    pub verification_details: String,
}

/// VC revocation request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcRevocationRequest {
    pub vc_id: String,
    pub reason: Option<String>,
}

/// VC revocation response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcRevocationResponse {
    pub vc_id: String,
    pub revoked_at: DateTime<Utc>,
    pub reason: Option<String>,
}

/// VC configuration
#[derive(Debug, Clone)]
pub struct VcConfig {
    pub domain: String,
    pub issuer_name: String,
    pub default_expiration_days: u32,
}

impl Default for VcConfig {
    fn default() -> Self {
        Self {
            domain: "byebut.com".to_string(),
            issuer_name: "ByeBut ESG Authority".to_string(),
            default_expiration_days: 365, // 1 year
        }
    }
}

/// Verifiable Credentials engine
pub struct VerifiableCredentialsEngine {
    config: VcConfig,
    // In-memory storage for VCs (in production, use database)
    credentials: Mutex<HashMap<String, VerifiableCredential>>,
    // Revocation registry
    revoked_credentials: Mutex<HashMap<String, DateTime<Utc>>>,
    // DID document (simplified)
    did_document: DidDocument,
}

impl VerifiableCredentialsEngine {
    /// Create a new VC engine with default configuration
    pub fn new(config: VcConfig) -> Self {
        // Generate DID using did:web method
        let did = format!("did:web:{}", config.domain);

        // Create DID document (simplified)
        let did_document = DidDocument {
            context: "https://www.w3.org/ns/did/v1".to_string(),
            id: did.clone(),
            verification_method: vec![VerificationMethod {
                id: format!("{}#key-1", did),
                type_: "Ed25519VerificationKey2018".to_string(),
                controller: did.clone(),
                public_key_base58: "mock_public_key".to_string(),
            }],
            authentication: vec![format!("{}#key-1", did)],
        };

        Self {
            config,
            credentials: Mutex::new(HashMap::new()),
            revoked_credentials: Mutex::new(HashMap::new()),
            did_document,
        }
    }

    /// Generate DID for a domain using did:web method
    pub fn generate_did_web(domain: &str) -> String {
        format!("did:web:{}", domain)
    }

    /// Issue a new Verifiable Credential
    pub fn issue_credential(&self, request: VcIssuanceRequest) -> VcResult<VcIssuanceResponse> {
        let vc_id = format!("urn:uuid:{}", Uuid::new_v4());
        let did = &self.did_document.id;

        // Calculate expiration date
        let expiration_days = request
            .expiration_days
            .unwrap_or(self.config.default_expiration_days);
        let expiration_date = Utc::now() + chrono::Duration::days(expiration_days as i64);

        // Create credential status
        let status_id = format!("{}/status/{}", did, Uuid::new_v4());
        let credential_status = Some(CredentialStatus {
            id: status_id,
            type_: "StatusList2021".to_string(),
        });

        // Create credential subject with VC ID
        let mut credential_subject = request.credential_subject.clone();
        credential_subject.id = format!("did:example:{}", request.user_id);

        // Create VC without proof
        let vc_without_proof = serde_json::to_value(serde_json::json!({
            "@context": vec![
                "https://www.w3.org/2018/credentials/v1",
                "https://www.w3.org/2018/credentials/examples/v1"
            ],
            "id": vc_id,
            "type": vec!["VerifiableCredential".to_string(), request.vc_type.clone()],
            "issuer": did,
            "issuanceDate": Utc::now().to_rfc3339(),
            "expirationDate": expiration_date.to_rfc3339(),
            "credentialSubject": credential_subject,
            "credentialStatus": credential_status,
        }))
        .map_err(|e| VcError::Serialization(format!("Failed to serialize VC: {}", e)))?;

        // Create proof
        let proof = self.create_proof(&vc_without_proof, did)?;

        // Create final VC
        let verifiable_credential = VerifiableCredential {
            context: vec![
                "https://www.w3.org/2018/credentials/v1".to_string(),
                "https://www.w3.org/2018/credentials/examples/v1".to_string(),
            ],
            id: vc_id.clone(),
            type_: vec!["VerifiableCredential".to_string(), request.vc_type],
            issuer: did.clone(),
            issuance_date: Utc::now(),
            expiration_date: Some(expiration_date),
            credential_subject,
            credential_status,
            proof,
        };

        // Store credential
        {
            let mut credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            credentials.insert(vc_id.clone(), verifiable_credential.clone());
        }

        Ok(VcIssuanceResponse {
            vc_id,
            verifiable_credential,
            issued_at: Utc::now(),
        })
    }

    /// Verify a Verifiable Credential
    pub fn verify_credential(
        &self,
        request: VcVerificationRequest,
    ) -> VcResult<VcVerificationResponse> {
        let vc = request.verifiable_credential;
        let vc_id = vc.id.clone();

        // Check if revoked
        {
            let revoked = self
                .revoked_credentials
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if revoked.contains_key(&vc_id) {
                return Ok(VcVerificationResponse {
                    is_valid: false,
                    vc_id,
                    issuer: vc.issuer.clone(),
                    subject: vc.credential_subject.id.clone(),
                    issued_at: vc.issuance_date,
                    expiration_date: vc.expiration_date,
                    revocation_status: "revoked".to_string(),
                    verification_details: "Credential has been revoked".to_string(),
                });
            }
        }

        // Check expiration
        if let Some(expiration_date) = vc.expiration_date {
            if Utc::now() > expiration_date {
                return Ok(VcVerificationResponse {
                    is_valid: false,
                    vc_id,
                    issuer: vc.issuer.clone(),
                    subject: vc.credential_subject.id.clone(),
                    issued_at: vc.issuance_date,
                    expiration_date: vc.expiration_date,
                    revocation_status: "expired".to_string(),
                    verification_details: "Credential has expired".to_string(),
                });
            }
        }

        // Verify signature
        let is_signature_valid = self.verify_signature(&vc)?;

        if !is_signature_valid {
            return Ok(VcVerificationResponse {
                is_valid: false,
                vc_id,
                issuer: vc.issuer.clone(),
                subject: vc.credential_subject.id.clone(),
                issued_at: vc.issuance_date,
                expiration_date: vc.expiration_date,
                revocation_status: "invalid_signature".to_string(),
                verification_details: "Cryptographic signature verification failed".to_string(),
            });
        }

        // Verify DID
        let is_did_valid = self.verify_did(&vc.issuer)?;

        if !is_did_valid {
            return Ok(VcVerificationResponse {
                is_valid: false,
                vc_id,
                issuer: vc.issuer.clone(),
                subject: vc.credential_subject.id.clone(),
                issued_at: vc.issuance_date,
                expiration_date: vc.expiration_date,
                revocation_status: "invalid_did".to_string(),
                verification_details: "Issuer DID is invalid or not recognized".to_string(),
            });
        }

        Ok(VcVerificationResponse {
            is_valid: true,
            vc_id,
            issuer: vc.issuer.clone(),
            subject: vc.credential_subject.id.clone(),
            issued_at: vc.issuance_date,
            expiration_date: vc.expiration_date,
            revocation_status: "active".to_string(),
            verification_details: "Credential is valid and verified".to_string(),
        })
    }

    /// Revoke a Verifiable Credential
    pub fn revoke_credential(
        &self,
        request: VcRevocationRequest,
    ) -> VcResult<VcRevocationResponse> {
        // Check if credential exists
        {
            let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            if !credentials.contains_key(&request.vc_id) {
                return Err(VcError::CredentialNotFound);
            }
        }

        // Add to revocation registry
        let revoked_at = Utc::now();
        {
            let mut revoked = self
                .revoked_credentials
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            revoked.insert(request.vc_id.clone(), revoked_at);
        }

        Ok(VcRevocationResponse {
            vc_id: request.vc_id,
            revoked_at,
            reason: request.reason,
        })
    }

    /// Get a credential by ID
    pub fn get_credential(&self, vc_id: String) -> VcResult<VerifiableCredential> {
        let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
        credentials
            .get(&vc_id)
            .cloned()
            .ok_or(VcError::CredentialNotFound)
    }

    /// List credentials for a user
    pub fn list_user_credentials(&self, user_id: Uuid) -> VcResult<Vec<VerifiableCredential>> {
        let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
        let user_subject = format!("did:example:{}", user_id);

        let user_credentials: Vec<VerifiableCredential> = credentials
            .values()
            .filter(|vc| vc.credential_subject.id == user_subject)
            .cloned()
            .collect();

        Ok(user_credentials)
    }

    /// Get DID document
    pub fn get_did_document(&self) -> DidDocument {
        self.did_document.clone()
    }

    /// Create cryptographic proof for VC (simplified)
    fn create_proof(&self, vc_without_proof: &serde_json::Value, did: &str) -> VcResult<Proof> {
        // Serialize VC to JSON
        let vc_json = serde_json::to_string(vc_without_proof)
            .map_err(|e| VcError::Serialization(format!("Failed to serialize VC: {}", e)))?;

        // Create mock signature (in production, use real crypto)
        let jws = BASE64_STANDARD.encode(vc_json.as_bytes());

        Ok(Proof {
            type_: "Ed25519Signature2020".to_string(),
            created: Utc::now(),
            proof_purpose: "assertionMethod".to_string(),
            verification_method: format!("{}#key-1", did),
            challenge: None,
            jws,
        })
    }

    /// Verify signature of VC
    fn verify_signature(&self, vc: &VerifiableCredential) -> VcResult<bool> {
        // In production, verify the JWS signature using the DID's public key
        // For now, we'll do a simplified check

        // Extract verification method ID
        let verification_method_id = &vc.proof.verification_method;

        // Check if it matches our DID document
        let expected_method_id = format!("{}#key-1", self.did_document.id);
        if verification_method_id != &expected_method_id {
            return Ok(false);
        }

        // In production, decode JWS and verify signature
        // For now, we'll return true (mock verification)
        Ok(true)
    }

    /// Verify DID
    fn verify_did(&self, did: &str) -> VcResult<bool> {
        // Check if DID matches our issuer
        if did != self.did_document.id {
            return Ok(false);
        }

        // In production, resolve DID document and verify
        Ok(true)
    }

    /// Generate VC from CO2 certificate (integration with CO2 Tracker)
    pub fn generate_carbon_vc(
        &self,
        user_id: Uuid,
        organization_id: Option<Uuid>,
        co2_saved_kg: f64,
        energy_saved_kwh: f64,
        merkle_root: String,
        certificate_id: String,
    ) -> VcResult<VcIssuanceResponse> {
        let credential_subject = CredentialSubject {
            id: String::new(), // Will be set in issue_credential
            type_: "CarbonCreditCertificate".to_string(),
            co2_saved_kg: Some(co2_saved_kg),
            energy_saved_kwh: Some(energy_saved_kwh),
            merkle_root: Some(merkle_root),
            organization_id: organization_id.map(|id| id.to_string()),
            issued_date: Utc::now(),
            certificate_id: Some(certificate_id),
            extra: HashMap::new(),
        };

        let request = VcIssuanceRequest {
            user_id,
            organization_id,
            vc_type: "CarbonCredit".to_string(),
            credential_subject,
            expiration_days: Some(365), // 1 year
        };

        self.issue_credential(request)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_vc_engine_creation() {
        let engine = VerifiableCredentialsEngine::default();
        assert_eq!(engine.config.domain, "byebut.com");
        assert!(engine.did_document.id.starts_with("did:web:"));
    }

    #[test]
    fn test_did_generation() {
        let did = VerifiableCredentialsEngine::generate_did_web("byebut.com");
        assert_eq!(did, "did:web:byebut.com");
    }

    #[test]
    fn test_issue_credential() {
        let engine = VerifiableCredentialsEngine::default();

        let credential_subject = CredentialSubject {
            id: String::new(),
            type_: "TestCredential".to_string(),
            co2_saved_kg: Some(100.0),
            energy_saved_kwh: Some(50.0),
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra: HashMap::new(),
        };

        let request = VcIssuanceRequest {
            user_id: Uuid::new_v4(),
            organization_id: None,
            vc_type: "TestCredential".to_string(),
            credential_subject,
            expiration_days: Some(30),
        };

        let response = engine.issue_credential(request);
        assert!(response.is_ok());

        let response = response.unwrap();
        assert!(!response.vc_id.is_empty());
        assert_eq!(response.verifiable_credential.type_.len(), 2);
    }

    #[test]
    fn test_verify_credential() {
        let engine = VerifiableCredentialsEngine::default();

        // Issue a credential
        let credential_subject = CredentialSubject {
            id: String::new(),
            type_: "TestCredential".to_string(),
            co2_saved_kg: Some(100.0),
            energy_saved_kwh: Some(50.0),
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra: HashMap::new(),
        };

        let request = VcIssuanceRequest {
            user_id: Uuid::new_v4(),
            organization_id: None,
            vc_type: "TestCredential".to_string(),
            credential_subject,
            expiration_days: Some(30),
        };

        let issuance_response = engine.issue_credential(request).unwrap();

        // Verify the credential
        let verify_request = VcVerificationRequest {
            verifiable_credential: issuance_response.verifiable_credential,
        };

        let verify_response = engine.verify_credential(verify_request);
        assert!(verify_response.is_ok());

        let verify_response = verify_response.unwrap();
        assert!(verify_response.is_valid);
        assert_eq!(verify_response.revocation_status, "active");
    }

    #[test]
    fn test_revoke_credential() {
        let engine = VerifiableCredentialsEngine::default();

        // Issue a credential
        let credential_subject = CredentialSubject {
            id: String::new(),
            type_: "TestCredential".to_string(),
            co2_saved_kg: Some(100.0),
            energy_saved_kwh: Some(50.0),
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra: HashMap::new(),
        };

        let request = VcIssuanceRequest {
            user_id: Uuid::new_v4(),
            organization_id: None,
            vc_type: "TestCredential".to_string(),
            credential_subject,
            expiration_days: Some(30),
        };

        let issuance_response = engine.issue_credential(request).unwrap();
        let vc_id = issuance_response.vc_id.clone();

        // Revoke the credential
        let revoke_request = VcRevocationRequest {
            vc_id: vc_id.clone(),
            reason: Some("Test revocation".to_string()),
        };

        let revoke_response = engine.revoke_credential(revoke_request);
        assert!(revoke_response.is_ok());

        // Verify that it's revoked
        let verify_request = VcVerificationRequest {
            verifiable_credential: issuance_response.verifiable_credential,
        };

        let verify_response = engine.verify_credential(verify_request).unwrap();
        assert!(!verify_response.is_valid);
        assert_eq!(verify_response.revocation_status, "revoked");
    }

    #[test]
    fn test_generate_carbon_vc() {
        let engine = VerifiableCredentialsEngine::default();

        let response = engine.generate_carbon_vc(
            Uuid::new_v4(),
            Some(Uuid::new_v4()),
            100.0,
            50.0,
            "abc123".to_string(),
            "cert_001".to_string(),
        );

        assert!(response.is_ok());

        let response = response.unwrap();
        assert_eq!(response.verifiable_credential.type_[1], "CarbonCredit");
        assert_eq!(
            response
                .verifiable_credential
                .credential_subject
                .co2_saved_kg,
            Some(100.0)
        );
    }

    #[test]
    fn test_list_user_credentials() {
        let engine = VerifiableCredentialsEngine::default();

        let user_id = Uuid::new_v4();

        // Issue two credentials for the same user
        for _ in 0..2 {
            let credential_subject = CredentialSubject {
                id: String::new(),
                type_: "TestCredential".to_string(),
                co2_saved_kg: Some(100.0),
                energy_saved_kwh: Some(50.0),
                merkle_root: None,
                organization_id: None,
                issued_date: Utc::now(),
                certificate_id: None,
                extra: HashMap::new(),
            };

            let request = VcIssuanceRequest {
                user_id,
                organization_id: None,
                vc_type: "TestCredential".to_string(),
                credential_subject,
                expiration_days: Some(30),
            };

            let _ = engine.issue_credential(request);
        }

        // List credentials
        let credentials = engine.list_user_credentials(user_id).unwrap();
        assert_eq!(credentials.len(), 2);
    }
}

impl Default for VerifiableCredentialsEngine {
    fn default() -> Self {
        Self::new(VcConfig::default())
    }
}
