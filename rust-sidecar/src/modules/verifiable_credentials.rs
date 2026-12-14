//! Verifiable Credentials Module
//!
//! Handles W3C Verifiable Credentials for ESG/Carbon certificates and the
//! sovereign identity layer. Cryptography is REAL: Ed25519 issuer key
//! (ed25519-dalek), compact JWS (EdDSA) proofs, and JSON state persistence.
//!
//! Features:
//! - VC issuance in W3C VC Data Model format
//! - DID-based signing using did:web standard
//! - VC verification (real Ed25519 signature + expiration + revocation)
//! - Selective disclosure (see `modules::identity`)
//! - VC revocation
//! - Integration with CO2 Tracker for carbon certificates
//!
//! State: credentials and the revocation registry persist to
//! `BYEBUT_VC_STATE_PATH` (default `data/vc_state.json`, relative to the
//! sidecar cwd). The issuer seed persists to `data/vc_issuer.key` or comes
//! from `BYEBUT_VC_ISSUER_SEED` (hex). Losing the seed invalidates all
//! previously issued VCs — back it up.

use base64::prelude::*;
use chrono::{DateTime, Utc};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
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
    #[error("Identity not found")]
    IdentityNotFound,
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

/// Cryptographic proof for VC — `jws` is a compact JWS (EdDSA) serialization:
/// `base64url(header).base64url(payload).base64url(signature)`.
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
    /// Hex-encoded 32-byte Ed25519 public key (raw, sin prefijo multibase).
    #[serde(rename = "publicKeyHex")]
    pub public_key_hex: String,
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

/// VC issuance request para documentos/sujetos no-usuario
/// (certificados de calibración, diplomas, attestations).
/// A diferencia de `VcIssuanceRequest`, el `subject_id` es explícito —
/// no se deriva de un user_id ni se reescribe a un user DID.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VcDocumentIssuanceRequest {
    /// Identificador del sujeto (URN, hash, certificate_id…).
    pub subject_id: String,
    /// `credentialSubject.type` (ej. "CalibrationCertificate").
    pub subject_type: String,
    /// Tipo W3C del VC (segundo elemento de `type[]`).
    pub vc_type: String,
    /// Claims arbitrarios que van a `credentialSubject` vía flatten.
    #[serde(default)]
    pub claims: serde_json::Map<String, serde_json::Value>,
    pub certificate_id: Option<String>,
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

/// Snapshot persistido del engine (credentials + revocaciones).
#[derive(Debug, Default, Serialize, Deserialize)]
struct VcEngineState {
    credentials: Vec<VerifiableCredential>,
    revoked: Vec<(String, DateTime<Utc>)>,
}

/// Verifiable Credentials engine
pub struct VerifiableCredentialsEngine {
    config: VcConfig,
    credentials: Mutex<HashMap<String, VerifiableCredential>>,
    revoked_credentials: Mutex<HashMap<String, DateTime<Utc>>>,
    did_document: DidDocument,
    /// Clave privada Ed25519 del issuer. Persistida en disco; NUNCA se expone.
    issuer_key: SigningKey,
    state_path: PathBuf,
}

impl VerifiableCredentialsEngine {
    /// Create a new VC engine with default configuration
    pub fn new(config: VcConfig) -> Self {
        let issuer_key = Self::load_or_generate_issuer_key();
        let verifying = issuer_key.verifying_key().to_bytes();

        // Generate DID using did:web method
        let did = format!("did:web:{}", config.domain);

        // DID document con clave pública REAL del issuer
        let did_document = DidDocument {
            context: "https://www.w3.org/ns/did/v1".to_string(),
            id: did.clone(),
            verification_method: vec![VerificationMethod {
                id: format!("{}#key-1", did),
                type_: "Ed25519VerificationKey2020".to_string(),
                controller: did.clone(),
                public_key_hex: hex_encode(&verifying),
            }],
            authentication: vec![format!("{}#key-1", did)],
        };

        let state_path = std::env::var("BYEBUT_VC_STATE_PATH")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("data/vc_state.json"));

        let (credentials, revoked_credentials) = Self::load_state(&state_path);

        Self {
            config,
            credentials: Mutex::new(credentials),
            revoked_credentials: Mutex::new(revoked_credentials),
            did_document,
            issuer_key,
            state_path,
        }
    }

    /// DID soberano determinístico de un usuario: did:web:{domain}:users:{uuid}
    /// (mapea a https://{domain}/users/{uuid}/did.json según la spec did:web).
    pub fn user_did(&self, user_id: Uuid) -> String {
        format!("did:web:{}:users:{}", self.config.domain, user_id)
    }

    /// DID de una persona/sub-identidad.
    pub fn persona_did(&self, persona_id: Uuid) -> String {
        format!("did:web:{}:personas:{}", self.config.domain, persona_id)
    }

    /// DID soberano de un agente/subagente interno:
    /// `did:web:{domain}:agents:{name}` (nombre normalizado a
    /// `[a-z0-9-_]`). Determinístico — mismo name → mismo DID.
    pub fn agent_did(&self, name: &str) -> String {
        let normalized = name
            .chars()
            .map(|c| c.to_ascii_lowercase())
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                    c
                } else {
                    '-'
                }
            })
            .collect::<String>();
        format!("did:web:{}:agents:{}", self.config.domain, normalized)
    }

    /// Clave pública de verificación del issuer (hex, 64 chars).
    pub fn issuer_public_key_hex(&self) -> String {
        hex_encode(&self.issuer_key.verifying_key().to_bytes())
    }

    /// DID del issuer.
    pub fn issuer_did(&self) -> &str {
        &self.did_document.id
    }

    /// Carga el seed del issuer desde env o disco; genera uno nuevo si no existe.
    fn load_or_generate_issuer_key() -> SigningKey {
        if let Ok(seed_hex) = std::env::var("BYEBUT_VC_ISSUER_SEED") {
            if let Ok(seed) = hex_decode_32(&seed_hex) {
                return SigningKey::from_bytes(&seed);
            }
            tracing::warn!("BYEBUT_VC_ISSUER_SEED inválido, se genera uno nuevo");
        }
        let key_path = std::env::var("BYEBUT_VC_ISSUER_KEY_PATH")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("data/vc_issuer.key"));
        if let Ok(content) = std::fs::read_to_string(&key_path) {
            if let Ok(seed) = hex_decode_32(content.trim()) {
                return SigningKey::from_bytes(&seed);
            }
        }
        // Generar seed nuevo y persistirlo
        let mut seed = [0u8; 32];
        use rand::RngCore;
        rand::rng().fill_bytes(&mut seed);
        if let Some(parent) = key_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if let Err(e) = std::fs::write(&key_path, hex_encode(&seed)) {
            tracing::warn!("No se pudo persistir issuer key en {:?}: {}", key_path, e);
        }
        SigningKey::from_bytes(&seed)
    }

    fn load_state(
        path: &PathBuf,
    ) -> (
        HashMap<String, VerifiableCredential>,
        HashMap<String, DateTime<Utc>>,
    ) {
        let mut credentials = HashMap::new();
        let mut revoked = HashMap::new();
        if let Ok(content) = std::fs::read_to_string(path) {
            match serde_json::from_str::<VcEngineState>(&content) {
                Ok(state) => {
                    for vc in state.credentials {
                        credentials.insert(vc.id.clone(), vc);
                    }
                    for (id, ts) in state.revoked {
                        revoked.insert(id, ts);
                    }
                    tracing::info!(
                        "VC engine: restaurados {} credentials, {} revocados",
                        credentials.len(),
                        revoked.len()
                    );
                }
                Err(e) => tracing::warn!("VC state corrupto en {:?}: {}", path, e),
            }
        }
        (credentials, revoked)
    }

    /// Persiste credentials + revocaciones a disco (llamar tras mutaciones).
    fn persist_state(&self) {
        let state = {
            let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
            let revoked = self
                .revoked_credentials
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            VcEngineState {
                credentials: credentials.values().cloned().collect(),
                revoked: revoked.iter().map(|(k, v)| (k.clone(), *v)).collect(),
            }
        };
        if let Some(parent) = self.state_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        match serde_json::to_string(&state) {
            Ok(json) => {
                if let Err(e) = std::fs::write(&self.state_path, json) {
                    tracing::warn!("No se pudo persistir VC state: {}", e);
                }
            }
            Err(e) => tracing::warn!("No se pudo serializar VC state: {}", e),
        }
    }

    /// Generate DID for a domain using did:web method
    pub fn generate_did_web(domain: &str) -> String {
        format!("did:web:{}", domain)
    }

    /// Issue a new Verifiable Credential
    pub fn issue_credential(&self, request: VcIssuanceRequest) -> VcResult<VcIssuanceResponse> {
        // Create credential subject with DID soberano determinístico del usuario
        let mut credential_subject = request.credential_subject.clone();
        credential_subject.id = self.user_did(request.user_id);

        self.issue_signed_vc(request.vc_type, credential_subject, request.expiration_days)
    }

    /// Emite un VC para un sujeto documento (no usuario): subject_id
    /// explícito + claims arbitrarios. Mismo pipeline de firma JWS
    /// Ed25519 y persistencia que `issue_credential`.
    pub fn issue_document_credential(
        &self,
        request: VcDocumentIssuanceRequest,
    ) -> VcResult<VcIssuanceResponse> {
        if request.subject_id.trim().is_empty() || request.subject_id.len() > 512 {
            return Err(VcError::Internal(
                "subject_id must be 1-512 chars".to_string(),
            ));
        }
        if request.vc_type.trim().is_empty() || request.subject_type.trim().is_empty() {
            return Err(VcError::Internal(
                "vc_type and subject_type are required".to_string(),
            ));
        }
        // Las claims no pueden pisar los campos estructurales del subject.
        let mut extra: HashMap<String, serde_json::Value> = request
            .claims
            .into_iter()
            .collect();
        for reserved in ["id", "type", "issued_date", "certificate_id"] {
            extra.remove(reserved);
        }
        let credential_subject = CredentialSubject {
            id: request.subject_id,
            type_: request.subject_type,
            co2_saved_kg: None,
            energy_saved_kwh: None,
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: request.certificate_id,
            extra,
        };
        self.issue_signed_vc(request.vc_type, credential_subject, request.expiration_days)
    }

    /// Núcleo de emisión: arma el VC W3C, firma el JWS EdDSA con la clave
    /// del issuer, lo persiste en el store y devuelve la response.
    /// Compartido por `issue_credential` (usuarios) y
    /// `issue_agent_credential` (agentes internos del swarm).
    fn issue_signed_vc(
        &self,
        vc_type: String,
        credential_subject: CredentialSubject,
        expiration_days: Option<u32>,
    ) -> VcResult<VcIssuanceResponse> {
        let vc_id = format!("urn:uuid:{}", Uuid::new_v4());
        let did = &self.did_document.id;

        // Calculate expiration date
        let expiration_days = expiration_days.unwrap_or(self.config.default_expiration_days);
        let expiration_date = Utc::now() + chrono::Duration::days(expiration_days as i64);

        // Create credential status
        let status_id = format!("{}/status/{}", did, Uuid::new_v4());
        let credential_status = Some(CredentialStatus {
            id: status_id,
            type_: "StatusList2021".to_string(),
        });

        // Create VC without proof — una sola marca de tiempo para que el
        // payload firmado y el envelope serializado sean idénticos.
        let now = Utc::now();
        let vc_without_proof = serde_json::to_value(serde_json::json!({
            "@context": vec![
                "https://www.w3.org/2018/credentials/v1",
                "https://www.w3.org/2018/credentials/examples/v1"
            ],
            "id": vc_id,
            "type": vec!["VerifiableCredential".to_string(), vc_type.clone()],
            "issuer": did,
            "issuanceDate": now.to_rfc3339(),
            "expirationDate": expiration_date.to_rfc3339(),
            "credentialSubject": credential_subject,
            "credentialStatus": credential_status,
        }))
        .map_err(|e| VcError::Serialization(format!("Failed to serialize VC: {}", e)))?;

        // Create proof (JWS EdDSA real sobre el payload canónico)
        let proof = self.create_proof(&vc_without_proof, did, None)?;

        // Create final VC
        let verifiable_credential = VerifiableCredential {
            context: vec![
                "https://www.w3.org/2018/credentials/v1".to_string(),
                "https://www.w3.org/2018/credentials/examples/v1".to_string(),
            ],
            id: vc_id.clone(),
            type_: vec!["VerifiableCredential".to_string(), vc_type],
            issuer: did.clone(),
            issuance_date: now,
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
        self.persist_state();

        Ok(VcIssuanceResponse {
            vc_id,
            verifiable_credential,
            issued_at: Utc::now(),
        })
    }

    /// Emite una AgentCredential para un agente/subagente interno del
    /// swarm. Subject: `did:web:{domain}:agents:{name}` con claims
    /// `agent_name` + `allowed_scopes` en `credentialSubject.extra`
    /// (los sidecars verifican scopes contra el endpoint sensible).
    pub fn issue_agent_credential(
        &self,
        name: &str,
        allowed_scopes: Vec<String>,
        expiration_days: Option<u32>,
    ) -> VcResult<VcIssuanceResponse> {
        let mut extra = HashMap::new();
        extra.insert(
            "agent_name".to_string(),
            serde_json::Value::String(name.to_string()),
        );
        extra.insert(
            "allowed_scopes".to_string(),
            serde_json::Value::Array(
                allowed_scopes
                    .iter()
                    .map(|s| serde_json::Value::String(s.clone()))
                    .collect(),
            ),
        );
        let subject = CredentialSubject {
            id: self.agent_did(name),
            type_: "AgentCredential".to_string(),
            co2_saved_kg: None,
            energy_saved_kwh: None,
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra,
        };
        self.issue_signed_vc("AgentCredential".to_string(), subject, expiration_days)
    }

    /// Devuelve las AgentCredentials activas de un agente (matchea por
    /// `credentialSubject.id == agent_did`).
    pub fn list_agent_credentials(&self, name: &str) -> Vec<VerifiableCredential> {
        let agent_did = self.agent_did(name);
        let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
        credentials
            .values()
            .filter(|vc| vc.credential_subject.id == agent_did)
            .filter(|vc| vc.expiration_date.map(|d| Utc::now() <= d).unwrap_or(true))
            .cloned()
            .collect()
    }

    /// Idempotente: devuelve una AgentCredential vigente si existe;
    /// si no, emite una nueva. Usado por el bootstrap `BYEBUT_AGENT_CREDENTIALS`.
    pub fn ensure_agent_credential(
        &self,
        name: &str,
        allowed_scopes: Vec<String>,
        expiration_days: Option<u32>,
    ) -> VcResult<VcIssuanceResponse> {
        let existing = self.list_agent_credentials(name);
        // Preferir una que aún tenga los scopes pedidos.
        if let Some(vc) = existing.iter().find(|vc| {
            vc.credential_subject
                .extra
                .get("allowed_scopes")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    allowed_scopes
                        .iter()
                        .all(|s| arr.iter().any(|x| x.as_str() == Some(s.as_str())))
                })
                .unwrap_or(false)
        }) {
            return Ok(VcIssuanceResponse {
                vc_id: vc.id.clone(),
                verifiable_credential: vc.clone(),
                issued_at: vc.issuance_date,
            });
        }
        self.issue_agent_credential(name, allowed_scopes, expiration_days)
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

        // Verify signature (Ed25519 real sobre el JWS)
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
            issuer: vc.issuer,
            subject: vc.credential_subject.id,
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
        self.persist_state();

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

    /// List credentials for a user (matchea por DID soberano determinístico).
    pub fn list_user_credentials(&self, user_id: Uuid) -> VcResult<Vec<VerifiableCredential>> {
        let credentials = self.credentials.lock().unwrap_or_else(|e| e.into_inner());
        let user_did = self.user_did(user_id);

        let user_credentials: Vec<VerifiableCredential> = credentials
            .values()
            .filter(|vc| vc.credential_subject.id == user_did)
            .cloned()
            .collect();

        Ok(user_credentials)
    }

    /// Get DID document
    pub fn get_did_document(&self) -> DidDocument {
        self.did_document.clone()
    }

    /// Get the DID document for a specific user (per-user verification method
    /// is populated by the identity layer once the user registers a key).
    pub fn get_user_did_document(&self, user_id: Uuid, public_key_hex: &str) -> DidDocument {
        let did = self.user_did(user_id);
        DidDocument {
            context: "https://www.w3.org/ns/did/v1".to_string(),
            id: did.clone(),
            verification_method: vec![VerificationMethod {
                id: format!("{}#key-1", did),
                type_: "Ed25519VerificationKey2020".to_string(),
                controller: did.clone(),
                public_key_hex: public_key_hex.to_string(),
            }],
            authentication: vec![format!("{}#key-1", did)],
        }
    }

    /// Firma un VerifiableCredential ya armado (sin proof) con la clave del
    /// issuer. Usado por la capa de identidad para emitir presentations
    /// derivadas y credenciales de atestación sin pasar por issue_credential
    /// (que las registraría en el store de credenciales).
    pub fn sign_verifiable_credential(
        &self,
        mut vc: VerifiableCredential,
    ) -> VcResult<VerifiableCredential> {
        let issuer = vc.issuer.clone();
        let vc_without_proof = serde_json::to_value(serde_json::json!({
            "@context": vc.context.clone(),
            "id": vc.id.clone(),
            "type": vc.type_.clone(),
            "issuer": issuer,
            "issuanceDate": vc.issuance_date.to_rfc3339(),
            "expirationDate": vc.expiration_date.map(|d| d.to_rfc3339()),
            "credentialSubject": vc.credential_subject.clone(),
            "credentialStatus": vc.credential_status.clone(),
        }))
        .map_err(|e| VcError::Serialization(format!("Failed to serialize VC: {}", e)))?;

        // Preservar challenge/purpose/type que el caller haya seteado en el proof.
        let challenge = vc.proof.challenge.clone();
        let mut proof = self.create_proof(&vc_without_proof, &vc.issuer, challenge.as_deref())?;
        proof.type_ = vc.proof.type_.clone();
        proof.proof_purpose = vc.proof.proof_purpose.clone();
        vc.proof = proof;
        Ok(vc)
    }

    /// Create cryptographic proof for VC — JWS compacto EdDSA real.
    /// `challenge` queda bound al payload si se provee (usado por presentations).
    fn create_proof(
        &self,
        vc_without_proof: &serde_json::Value,
        did: &str,
        challenge: Option<&str>,
    ) -> VcResult<Proof> {
        let payload_json = serde_json::to_string(vc_without_proof)
            .map_err(|e| VcError::Serialization(format!("Failed to serialize VC: {}", e)))?;

        let header = serde_json::json!({
            "alg": "EdDSA",
            "typ": "vc+jwt",
        });
        let header_b64 = BASE64_URL_SAFE_NO_PAD.encode(header.to_string().as_bytes());
        let payload_b64 = BASE64_URL_SAFE_NO_PAD.encode(payload_json.as_bytes());
        let signing_input = format!("{}.{}", header_b64, payload_b64);

        let signature: Signature = self.issuer_key.sign(signing_input.as_bytes());
        let jws = format!(
            "{}.{}.{}",
            header_b64,
            payload_b64,
            BASE64_URL_SAFE_NO_PAD.encode(signature.to_bytes())
        );

        Ok(Proof {
            type_: "Ed25519Signature2020".to_string(),
            created: Utc::now(),
            proof_purpose: "assertionMethod".to_string(),
            verification_method: format!("{}#key-1", did),
            challenge: challenge.map(|c| c.to_string()),
            jws,
        })
    }

    /// Verify the JWS signature of a VC against the issuer's real public key.
    /// Reconstruye el payload canónico (VC sin `proof`) y lo compara con el
    /// payload decodificado del JWS antes de verificar la firma Ed25519.
    fn verify_signature(&self, vc: &VerifiableCredential) -> VcResult<bool> {
        let parts: Vec<&str> = vc.proof.jws.split('.').collect();
        if parts.len() != 3 {
            return Ok(false);
        }

        // Decode payload segment and check it matches the VC minus proof
        let payload_bytes = match BASE64_URL_SAFE_NO_PAD.decode(parts[1]) {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };
        let payload_value: serde_json::Value = match serde_json::from_slice(&payload_bytes) {
            Ok(v) => v,
            Err(_) => return Ok(false),
        };

        // Bind EVERY claim to the signature: the JWS payload must match the
        // VC envelope field-by-field. If any claim was tampered in transit,
        // the payload comparison fails before we even check the signature.
        let payload_id = payload_value.get("id").and_then(|v| v.as_str());
        let payload_issuer = payload_value.get("issuer").and_then(|v| v.as_str());
        if payload_id != Some(vc.id.as_str()) || payload_issuer != Some(vc.issuer.as_str()) {
            return Ok(false);
        }

        // type array
        let payload_type = payload_value.get("type").and_then(|v| v.as_array());
        let vc_type_json = match serde_json::to_value(&vc.type_) {
            Ok(v) => v,
            Err(_) => return Ok(false),
        };
        if payload_type != vc_type_json.as_array() {
            return Ok(false);
        }

        // credentialSubject — the claims themselves
        let payload_subject = payload_value.get("credentialSubject");
        let vc_subject_json = match serde_json::to_value(&vc.credential_subject) {
            Ok(v) => v,
            Err(_) => return Ok(false),
        };
        if payload_subject != Some(&vc_subject_json) {
            return Ok(false);
        }

        // credentialStatus
        let payload_status = payload_value.get("credentialStatus");
        let vc_status_json = match serde_json::to_value(&vc.credential_status) {
            Ok(v) => v,
            Err(_) => return Ok(false),
        };
        if payload_status != Some(&vc_status_json) {
            return Ok(false);
        }

        // Dates: compare as instants (rfc3339 precision may differ)
        let payload_issued = payload_value
            .get("issuanceDate")
            .and_then(|v| v.as_str())
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|d| d.with_timezone(&Utc));
        if payload_issued != Some(vc.issuance_date) {
            return Ok(false);
        }
        let payload_exp = payload_value
            .get("expirationDate")
            .and_then(|v| v.as_str())
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|d| d.with_timezone(&Utc));
        match (payload_exp, vc.expiration_date) {
            (Some(a), Some(b)) if a == b => {}
            (None, None) => {}
            _ => return Ok(false),
        }

        // Verify Ed25519 signature over "header.payload"
        let signature_bytes = match BASE64_URL_SAFE_NO_PAD.decode(parts[2]) {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };
        let signature_arr: [u8; 64] = match signature_bytes.as_slice().try_into() {
            Ok(a) => a,
            Err(_) => return Ok(false),
        };
        let signature = Signature::from_bytes(&signature_arr);
        let signing_input = format!("{}.{}", parts[0], parts[1]);

        let verifying_key = self.issuer_key.verifying_key();
        Ok(verifying_key
            .verify(signing_input.as_bytes(), &signature)
            .is_ok())
    }

    /// Verify DID
    fn verify_did(&self, did: &str) -> VcResult<bool> {
        // Issuer DID o DIDs soberanos de usuario (did:web:{domain}:users:{uuid})
        // son reconocidos; el resto se considera no autorizado como issuer.
        if did == self.did_document.id {
            return Ok(true);
        }
        let prefix = format!("did:web:{}:users:", self.config.domain);
        if did.starts_with(&prefix) {
            return Ok(Uuid::parse_str(&did[prefix.len()..]).is_ok());
        }
        Ok(false)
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

/// Hex encode bytes (lowercase).
fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn hex_decode_32(s: &str) -> Result<[u8; 32], ()> {
    let clean = s.trim().trim_start_matches("0x");
    if clean.len() != 64 {
        return Err(());
    }
    let mut out = [0u8; 32];
    for (i, chunk) in clean.as_bytes().chunks(2).enumerate() {
        let hi = (chunk[0] as char).to_digit(16).ok_or(())?;
        let lo = (chunk[1] as char).to_digit(16).ok_or(())?;
        out[i] = ((hi << 4) | lo) as u8;
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_engine() -> VerifiableCredentialsEngine {
        // Engine efímero en tests: state path en tempdir para no tocar data/ real.
        std::env::set_var("BYEBUT_VC_STATE_PATH", {
            let dir = std::env::temp_dir().join(format!("vc-test-{}", Uuid::new_v4()));
            dir.join("state.json").to_string_lossy().to_string()
        });
        VerifiableCredentialsEngine::default()
    }

    fn sample_subject() -> CredentialSubject {
        CredentialSubject {
            id: String::new(),
            type_: "TestCredential".to_string(),
            co2_saved_kg: Some(100.0),
            energy_saved_kwh: Some(50.0),
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra: HashMap::new(),
        }
    }

    fn sample_request(user_id: Uuid) -> VcIssuanceRequest {
        VcIssuanceRequest {
            user_id,
            organization_id: None,
            vc_type: "TestCredential".to_string(),
            credential_subject: sample_subject(),
            expiration_days: Some(30),
        }
    }

    #[test]
    fn test_vc_engine_creation() {
        let engine = test_engine();
        assert_eq!(engine.config.domain, "byebut.com");
        assert!(engine.did_document.id.starts_with("did:web:"));
        assert_eq!(
            engine.did_document.verification_method[0]
                .public_key_hex
                .len(),
            64
        );
    }

    #[test]
    fn test_did_generation() {
        let did = VerifiableCredentialsEngine::generate_did_web("byebut.com");
        assert_eq!(did, "did:web:byebut.com");
    }

    #[test]
    fn test_user_did_deterministic() {
        let engine = test_engine();
        let uid = Uuid::new_v4();
        let did = engine.user_did(uid);
        assert!(did.starts_with("did:web:byebut.com:users:"));
        assert_eq!(did, engine.user_did(uid));
        assert_ne!(did, engine.user_did(Uuid::new_v4()));
    }

    #[test]
    fn test_issue_and_verify_credential_real_signature() {
        let engine = test_engine();
        let response = engine.issue_credential(sample_request(Uuid::new_v4()));
        assert!(response.is_ok());

        let response = response.unwrap();
        assert!(!response.vc_id.is_empty());
        assert_eq!(response.verifiable_credential.type_.len(), 2);
        // El JWS debe tener 3 segmentos compact JWS
        assert_eq!(
            response.verifiable_credential.proof.jws.split('.').count(),
            3
        );

        let verify_response = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: response.verifiable_credential.clone(),
            })
            .unwrap();
        assert!(verify_response.is_valid);
        assert_eq!(verify_response.revocation_status, "active");
        // El subject debe ser el DID soberano, no did:example
        assert!(verify_response
            .subject
            .starts_with("did:web:byebut.com:users:"));
    }

    #[test]
    fn test_issue_document_credential() {
        let engine = test_engine();
        let mut claims = serde_json::Map::new();
        claims.insert("canonical_hash".to_string(), serde_json::json!("ab".repeat(32)));
        claims.insert("verdict".to_string(), serde_json::json!("conforme"));
        // Claims reservadas no deben pisar campos estructurales.
        claims.insert("id".to_string(), serde_json::json!("evil"));
        claims.insert("type".to_string(), serde_json::json!("evil"));

        let response = engine
            .issue_document_credential(VcDocumentIssuanceRequest {
                subject_id: "urn:byebut:metrology:mc_test".to_string(),
                subject_type: "CalibrationCertificate".to_string(),
                vc_type: "CalibrationCertificate".to_string(),
                claims,
                certificate_id: Some("mc_test".to_string()),
                expiration_days: Some(30),
            })
            .unwrap();

        let vc = &response.verifiable_credential;
        assert_eq!(vc.type_, vec!["VerifiableCredential".to_string(), "CalibrationCertificate".to_string()]);
        // Subject explícito (NO un user DID) y claims preservadas.
        assert_eq!(vc.credential_subject.id, "urn:byebut:metrology:mc_test");
        assert_eq!(vc.credential_subject.type_, "CalibrationCertificate");
        assert_eq!(
            vc.credential_subject.extra.get("canonical_hash").unwrap(),
            &serde_json::json!("ab".repeat(32))
        );
        assert_eq!(
            vc.credential_subject.certificate_id.as_deref(),
            Some("mc_test")
        );
        // Firma JWS real de 3 segmentos + verificable.
        assert_eq!(vc.proof.jws.split('.').count(), 3);
        let verify = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: vc.clone(),
            })
            .unwrap();
        assert!(verify.is_valid);
    }

    #[test]
    fn test_issue_document_credential_rejects_empty_subject() {
        let engine = test_engine();
        let result = engine.issue_document_credential(VcDocumentIssuanceRequest {
            subject_id: "  ".to_string(),
            subject_type: "CalibrationCertificate".to_string(),
            vc_type: "CalibrationCertificate".to_string(),
            claims: serde_json::Map::new(),
            certificate_id: None,
            expiration_days: None,
        });
        assert!(result.is_err());
    }

    #[test]
    fn test_verify_rejects_tampered_credential() {
        let engine = test_engine();
        let response = engine
            .issue_credential(sample_request(Uuid::new_v4()))
            .unwrap();
        let mut vc = response.verifiable_credential.clone();
        // Tamper: cambiar un claim del subject — el payload bound al JWS
        // ya no matchea el envelope y la verificación debe fallar.
        vc.credential_subject.co2_saved_kg = Some(999999.0);

        let verify_response = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: vc,
            })
            .unwrap();
        assert!(!verify_response.is_valid);
    }

    #[test]
    fn test_revoke_credential() {
        let engine = test_engine();
        let issuance_response = engine
            .issue_credential(sample_request(Uuid::new_v4()))
            .unwrap();
        let vc_id = issuance_response.vc_id.clone();

        let revoke_response = engine
            .revoke_credential(VcRevocationRequest {
                vc_id: vc_id.clone(),
                reason: Some("Test revocation".to_string()),
            })
            .unwrap();
        assert_eq!(revoke_response.vc_id, vc_id);

        let verify_response = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: issuance_response.verifiable_credential,
            })
            .unwrap();
        assert!(!verify_response.is_valid);
        assert_eq!(verify_response.revocation_status, "revoked");
    }

    #[test]
    fn test_generate_carbon_vc() {
        let engine = test_engine();
        let response = engine
            .generate_carbon_vc(
                Uuid::new_v4(),
                Some(Uuid::new_v4()),
                100.0,
                50.0,
                "abc123".to_string(),
                "cert_001".to_string(),
            )
            .unwrap();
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
        let engine = test_engine();
        let user_id = Uuid::new_v4();

        for _ in 0..2 {
            let _ = engine.issue_credential(sample_request(user_id));
        }
        // Otro usuario no debe aparecer
        let _ = engine.issue_credential(sample_request(Uuid::new_v4()));

        let credentials = engine.list_user_credentials(user_id).unwrap();
        assert_eq!(credentials.len(), 2);
    }

    #[test]
    fn test_state_persistence_roundtrip() {
        let dir = std::env::temp_dir().join(format!("vc-persist-{}", Uuid::new_v4()));
        let path = dir.join("state.json");
        std::env::set_var("BYEBUT_VC_STATE_PATH", path.to_string_lossy().to_string());

        let user_id = Uuid::new_v4();
        {
            let engine = VerifiableCredentialsEngine::default();
            let _ = engine.issue_credential(sample_request(user_id));
        }
        // Nuevo engine sobre el mismo path debe restaurar el credential
        {
            let engine = VerifiableCredentialsEngine::default();
            let creds = engine.list_user_credentials(user_id).unwrap();
            assert_eq!(creds.len(), 1);
        }
    }

    #[test]
    fn test_agent_did_deterministic_and_normalized() {
        let engine = test_engine();
        let did = engine.agent_did("DocsVerifier-Agent");
        assert_eq!(did, "did:web:byebut.com:agents:docsverifier-agent");
        assert_eq!(did, engine.agent_did("DocsVerifier-Agent"));
        assert_ne!(did, engine.agent_did("other-agent"));
    }

    #[test]
    fn test_issue_and_verify_agent_credential() {
        let engine = test_engine();
        let response = engine
            .issue_agent_credential(
                "swarm-runner",
                vec!["subagents:execute".to_string(), "power:control".to_string()],
                Some(30),
            )
            .unwrap();

        let vc = &response.verifiable_credential;
        assert_eq!(vc.type_, vec!["VerifiableCredential", "AgentCredential"]);
        assert_eq!(
            vc.credential_subject.id,
            "did:web:byebut.com:agents:swarm-runner"
        );
        assert_eq!(vc.credential_subject.type_, "AgentCredential");
        let scopes = vc
            .credential_subject
            .extra
            .get("allowed_scopes")
            .and_then(|v| v.as_array())
            .unwrap();
        assert_eq!(scopes.len(), 2);

        // La firma verifica igual que una VC de usuario.
        let verify = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: vc.clone(),
            })
            .unwrap();
        assert!(verify.is_valid);
        assert_eq!(verify.revocation_status, "active");
    }

    #[test]
    fn test_list_and_ensure_agent_credential() {
        let engine = test_engine();
        let first = engine
            .ensure_agent_credential("ensured-agent", vec!["subagents:execute".to_string()], None)
            .unwrap();
        // Segundo ensure con mismos scopes reusa la credencial vigente.
        let second = engine
            .ensure_agent_credential("ensured-agent", vec!["subagents:execute".to_string()], None)
            .unwrap();
        assert_eq!(first.vc_id, second.vc_id);
        // Scopes distintos → credencial nueva.
        let third = engine
            .ensure_agent_credential(
                "ensured-agent",
                vec!["subagents:execute".to_string(), "selfplay:run".to_string()],
                None,
            )
            .unwrap();
        assert_ne!(first.vc_id, third.vc_id);

        let creds = engine.list_agent_credentials("ensured-agent");
        assert_eq!(creds.len(), 2);
    }

    #[test]
    fn test_revoke_agent_credential() {
        let engine = test_engine();
        let response = engine
            .issue_agent_credential("revoked-agent", vec![], None)
            .unwrap();
        engine
            .revoke_credential(VcRevocationRequest {
                vc_id: response.vc_id.clone(),
                reason: Some("test".to_string()),
            })
            .unwrap();
        let verify = engine
            .verify_credential(VcVerificationRequest {
                verifiable_credential: response.verifiable_credential,
            })
            .unwrap();
        assert!(!verify.is_valid);
        assert_eq!(verify.revocation_status, "revoked");
    }
}

impl Default for VerifiableCredentialsEngine {
    fn default() -> Self {
        Self::new(VcConfig::default())
    }
}
