//! Sovereign Identity Module — capa de identidad soberana de ByeBut.
//!
//! Integra el motor de Verifiable Credentials (`verifiable_credentials`) con:
//! - Identidades de usuario con llaves Ed25519 propias (vault_seed → SigningKey)
//! - Sub-identidades / personas con DID propio
//! - Selective Disclosure: presentations derivadas firmadas por el issuer que
//!   exponen solo los claims pedidos + holder_nullifier anti-sybil
//! - Auth Requests: flujo ZK-SSO donde una app pide claims y el holder
//!   responde con una presentación ligada a nonce+domain
//! - Recuperación: Shamir k-of-n (modules::recovery) + escrow con timelock
//! - Atestaciones web: convierte AttestationResult en VC firmada
//!
//! Nada se simula: las firmas son Ed25519 reales, los nullifiers son
//! sha256 determinísticos, la recuperación usa Shamir GF(2^8) real.
//!
//! Persistencia: `BYEBUT_IDENTITY_STATE_PATH` (default `data/identity_state.json`).

use crate::modules::recovery::{self, RecoveryPackage, Share};
use crate::modules::verifiable_credentials::{
    CredentialStatus, CredentialSubject, DidDocument, Proof, VcError, VcResult,
    VerifiableCredential, VerifiableCredentialsEngine,
};
use chrono::{DateTime, Duration, Utc};
use ed25519_dalek::{Signer, SigningKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

// ---------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------

/// Config de recuperación asociada a una identidad.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryConfig {
    pub threshold: u8,
    pub total: u8,
    /// sha256 de cada share (índice + data) — permite verificar shares sin
    /// almacenarlos en claro.
    pub share_commitments: Vec<String>,
}

/// Identidad soberana de un usuario. La `vault_seed` NUNCA se almacena:
/// solo su commitment y la clave pública derivada.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserIdentity {
    pub user_id: Uuid,
    pub did: String,
    /// Hex de la clave pública Ed25519 derivada de vault_seed.
    pub public_key_hex: String,
    /// sha256(vault_seed) — prueba de posesión sin revelar el secreto.
    pub vault_commitment: String,
    pub recovery: Option<RecoveryConfig>,
    pub created_at: DateTime<Utc>,
}

/// Sub-identidad / persona vinculada a una identidad raíz.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Persona {
    pub id: Uuid,
    pub user_id: Uuid,
    pub alias: String,
    pub purpose: String,
    pub did: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum AuthRequestStatus {
    Pending,
    Fulfilled,
    Expired,
}

/// Solicitud de claims de una app (ZK-SSO / selective disclosure).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthRequest {
    pub id: Uuid,
    pub app_name: String,
    pub domain: String,
    pub required_claims: Vec<String>,
    pub nonce: String,
    pub status: AuthRequestStatus,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    /// Presentation result una vez fulfilled.
    pub presentation: Option<VerifiableCredential>,
    pub holder_nullifier: Option<String>,
}

/// Escrow de shares con liberación retardada (timelock social).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryEscrow {
    pub user_id: Uuid,
    pub shares: Vec<Share>,
    pub unlock_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub claimed: bool,
}

/// Estado completo persistido.
#[derive(Debug, Default, Serialize, Deserialize)]
struct IdentityState {
    identities: HashMap<Uuid, UserIdentity>,
    personas: HashMap<Uuid, Persona>,
    auth_requests: HashMap<Uuid, AuthRequest>,
    escrows: HashMap<Uuid, RecoveryEscrow>,
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

pub struct IdentityEngine {
    vc: Arc<VerifiableCredentialsEngine>,
    state: Mutex<IdentityState>,
    state_path: PathBuf,
}

/// Deriva la SigningKey Ed25519 desde la vault_seed de 32 bytes.
/// Determinístico: sha256("byebut-identity-v1" || seed) → seed de la clave.
fn derive_signing_key(vault_seed: &[u8; 32]) -> SigningKey {
    let mut hasher = Sha256::new();
    hasher.update(b"byebut-identity-v1");
    hasher.update(vault_seed);
    let derived = hasher.finalize();
    let mut key_seed = [0u8; 32];
    key_seed.copy_from_slice(&derived[..32]);
    SigningKey::from_bytes(&key_seed)
}

fn vault_commitment(seed: &[u8; 32]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"byebut-vault-commitment-v1");
    hasher.update(seed);
    format!("{:x}", hasher.finalize())
}

fn random_hex(bytes: usize) -> String {
    use rand::RngCore;
    let mut buf = vec![0u8; bytes];
    rand::rng().fill_bytes(&mut buf);
    buf.iter().map(|b| format!("{:02x}", b)).collect()
}

fn holder_nullifier(user_did: &str, domain: &str, vc_id: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"byebut-holder-nullifier-v1");
    hasher.update(user_did.as_bytes());
    hasher.update(b"|");
    hasher.update(domain.as_bytes());
    hasher.update(b"|");
    hasher.update(vc_id.as_bytes());
    format!("{:x}", hasher.finalize())
}

impl IdentityEngine {
    pub fn new(vc: Arc<VerifiableCredentialsEngine>) -> Self {
        let state_path = std::env::var("BYEBUT_IDENTITY_STATE_PATH")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("data/identity_state.json"));
        let state = Self::load_state(&state_path);
        Self {
            vc,
            state: Mutex::new(state),
            state_path,
        }
    }

    fn load_state(path: &PathBuf) -> IdentityState {
        if let Ok(content) = std::fs::read_to_string(path) {
            match serde_json::from_str::<IdentityState>(&content) {
                Ok(s) => {
                    tracing::info!(
                        "Identity engine: {} identidades, {} personas, {} auth-requests",
                        s.identities.len(),
                        s.personas.len(),
                        s.auth_requests.len()
                    );
                    return s;
                }
                Err(e) => tracing::warn!("Identity state corrupto en {:?}: {}", path, e),
            }
        }
        IdentityState::default()
    }

    fn persist_state(&self) {
        let snapshot = {
            let s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            IdentityState {
                identities: s.identities.clone(),
                personas: s.personas.clone(),
                auth_requests: s.auth_requests.clone(),
                escrows: s.escrows.clone(),
            }
        };
        if let Some(parent) = self.state_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        match serde_json::to_string(&snapshot) {
            Ok(json) => {
                if let Err(e) = std::fs::write(&self.state_path, json) {
                    tracing::warn!("No se pudo persistir identity state: {}", e);
                }
            }
            Err(e) => tracing::warn!("No se pudo serializar identity state: {}", e),
        }
    }

    // -- Identidades ---------------------------------------------------------

    /// Crea (o devuelve) la identidad soberana de un usuario.
    /// Si `recovery` se provee, genera shares Shamir k-of-n de la vault_seed.
    ///
    /// La `vault_seed` y los `shares` se devuelven UNA SOLA VEZ en la respuesta:
    /// el servidor solo persiste la clave pública y los commitments.
    pub fn setup_identity(
        &self,
        user_id: Uuid,
        recovery: Option<(u8, u8)>, // (threshold, total)
    ) -> VcResult<serde_json::Value> {
        {
            let s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(existing) = s.identities.get(&user_id) {
                return Ok(serde_json::json!({
                    "status": "exists",
                    "identity": existing,
                    "did_document": self.vc.get_user_did_document(user_id, &existing.public_key_hex),
                }));
            }
        }

        // vault_seed aleatoria de 32 bytes
        let mut vault_seed = [0u8; 32];
        use rand::RngCore;
        rand::rng().fill_bytes(&mut vault_seed);
        let signing_key = derive_signing_key(&vault_seed);
        let public_key_hex = hex_encode(&signing_key.verifying_key().to_bytes());
        let did = self.vc.user_did(user_id);

        // Recuperación opcional: split Shamir de la vault_seed
        let (recovery_cfg, package) = match recovery {
            Some((threshold, total)) => {
                let pkg = recovery::split_secret(&vault_seed, threshold, total)
                    .map_err(|e| VcError::Internal(format!("recovery split failed: {}", e)))?;
                let cfg = RecoveryConfig {
                    threshold,
                    total,
                    share_commitments: pkg.shares.iter().map(|s| s.commitment.clone()).collect(),
                };
                (Some(cfg), Some(pkg))
            }
            None => (None, None),
        };

        let identity = UserIdentity {
            user_id,
            did: did.clone(),
            public_key_hex: public_key_hex.clone(),
            vault_commitment: vault_commitment(&vault_seed),
            recovery: recovery_cfg,
            created_at: Utc::now(),
        };

        {
            let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            s.identities.insert(user_id, identity.clone());
        }
        self.persist_state();

        Ok(serde_json::json!({
            "status": "created",
            "identity": identity,
            "did_document": self.vc.get_user_did_document(user_id, &public_key_hex),
            // ENTREGADOS UNA SOLA VEZ — el servidor no los persiste.
            "vault_seed_hex": hex_encode(&vault_seed),
            "vault_signing_key_seed_hex": hex_encode(&{
                let mut h = Sha256::new();
                h.update(b"byebut-identity-v1");
                h.update(&vault_seed);
                let d = h.finalize();
                let mut k = [0u8; 32];
                k.copy_from_slice(&d[..32]);
                k
            }),
            "recovery_package": package,
            "warning": "vault_seed_hex y recovery_package.shares se muestran una sola vez. Guardalos en un gestor de contraseñas o distribuí los shares a tus guardianes. ByeBut NO puede recuperarlos."
        }))
    }

    pub fn get_identity(&self, user_id: Uuid) -> Option<UserIdentity> {
        let s = self.state.lock().unwrap_or_else(|e| e.into_inner());
        s.identities.get(&user_id).cloned()
    }

    pub fn get_user_did_document(&self, user_id: Uuid) -> Option<DidDocument> {
        let identity = self.get_identity(user_id)?;
        Some(
            self.vc
                .get_user_did_document(user_id, &identity.public_key_hex),
        )
    }

    // -- Personas ------------------------------------------------------------

    pub fn create_persona(
        &self,
        user_id: Uuid,
        alias: String,
        purpose: String,
    ) -> VcResult<Persona> {
        if self.get_identity(user_id).is_none() {
            return Err(VcError::IdentityNotFound);
        }
        let id = Uuid::new_v4();
        let persona = Persona {
            id,
            user_id,
            alias,
            purpose,
            did: self.vc.persona_did(id),
            created_at: Utc::now(),
        };
        {
            let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            s.personas.insert(persona.id, persona.clone());
        }
        self.persist_state();
        Ok(persona)
    }

    pub fn list_personas(&self, user_id: Uuid) -> Vec<Persona> {
        let s = self.state.lock().unwrap_or_else(|e| e.into_inner());
        s.personas
            .values()
            .filter(|p| p.user_id == user_id)
            .cloned()
            .collect()
    }

    // -- Selective Disclosure ------------------------------------------------

    /// Crea una presentation derivada: solo los claims pedidos, firmada por el
    /// issuer, ligada a domain+nonce. Devuelve la VC derivada + holder_nullifier.
    pub fn create_presentation(
        &self,
        user_id: Uuid,
        vc_id: &str,
        disclosed_fields: &[String],
        domain: &str,
        nonce: Option<String>,
    ) -> VcResult<serde_json::Value> {
        let identity = self
            .get_identity(user_id)
            .ok_or(VcError::IdentityNotFound)?;
        let source_vc = self.vc.get_credential(vc_id.to_string())?;

        // El VC debe pertenecer al usuario
        if source_vc.credential_subject.id != identity.did {
            return Err(VcError::InvalidCredential);
        }

        // Extraer solo los claims pedidos del credentialSubject
        let subject_json = serde_json::to_value(&source_vc.credential_subject)
            .map_err(|e| VcError::Serialization(e.to_string()))?;
        let mut disclosed = serde_json::Map::new();
        for field in disclosed_fields {
            if let Some(val) = subject_json.get(field) {
                disclosed.insert(field.clone(), val.clone());
            }
        }
        // Siempre incluir el tipo de credencial para contexto
        if let Some(t) = subject_json.get("type") {
            disclosed.insert("source_credential_type".to_string(), t.clone());
        }

        let nonce = nonce.unwrap_or_else(|| random_hex(16));
        let derived_id = format!("urn:uuid:{}", Uuid::new_v4());

        let mut extra = HashMap::new();
        extra.insert(
            "derived_from".to_string(),
            serde_json::Value::String(source_vc.id.clone()),
        );
        extra.insert(
            "nonce".to_string(),
            serde_json::Value::String(nonce.clone()),
        );
        extra.insert(
            "domain".to_string(),
            serde_json::Value::String(domain.to_string()),
        );
        extra.insert(
            "disclosed_claims".to_string(),
            serde_json::Value::Object(disclosed.clone()),
        );

        let subject = CredentialSubject {
            id: identity.did.clone(),
            type_: "SelectiveDisclosure".to_string(),
            co2_saved_kg: None,
            energy_saved_kwh: None,
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra,
        };

        let vc = VerifiableCredential {
            context: vec![
                "https://www.w3.org/2018/credentials/v1".to_string(),
                "https://byebut.com/credentials/selective-disclosure/v1".to_string(),
            ],
            id: derived_id.clone(),
            type_: vec![
                "VerifiableCredential".to_string(),
                "SelectiveDisclosurePresentation".to_string(),
            ],
            issuer: self.vc.issuer_did().to_string(),
            issuance_date: Utc::now(),
            expiration_date: None,
            credential_subject: subject,
            credential_status: Some(CredentialStatus {
                id: format!("{}/status/{}", self.vc.issuer_did(), Uuid::new_v4()),
                type_: "StatusList2021".to_string(),
            }),
            proof: Proof {
                type_: "Ed25519Signature2020".to_string(),
                created: Utc::now(),
                proof_purpose: "authentication".to_string(),
                verification_method: format!("{}#key-1", self.vc.issuer_did()),
                challenge: Some(nonce.clone()),
                jws: String::new(), // se completa abajo
            },
        };

        let signed = self.vc.sign_verifiable_credential(vc)?;
        let nullifier = holder_nullifier(&identity.did, domain, &source_vc.id);

        Ok(serde_json::json!({
            "presentation": signed,
            "holder_nullifier": nullifier,
            "nonce": nonce,
            "domain": domain,
            "disclosed_claims": disclosed,
        }))
    }

    /// Verifica una presentation: firma Ed25519 + binding nonce/domain +
    /// devuelve el holder_nullifier para que el relying party valide unicidad.
    pub fn verify_presentation(
        &self,
        presentation: &VerifiableCredential,
    ) -> VcResult<serde_json::Value> {
        let verify = self.vc.verify_credential(
            crate::modules::verifiable_credentials::VcVerificationRequest {
                verifiable_credential: presentation.clone(),
            },
        )?;

        let subject = &presentation.credential_subject;
        let domain = subject
            .extra
            .get("domain")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let user_did = &subject.id;
        let derived_from = subject
            .extra
            .get("derived_from")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let nullifier = holder_nullifier(user_did, domain, derived_from);

        Ok(serde_json::json!({
            "is_valid": verify.is_valid,
            "holder_nullifier": nullifier,
            "domain": domain,
            "derived_from": derived_from,
            "verification_details": verify.verification_details,
        }))
    }

    // -- Auth Requests (ZK-SSO) ----------------------------------------------

    /// Una app solicita claims. Devuelve request_id + nonce para que el holder
    /// responda desde su bóveda soberana.
    pub fn create_auth_request(
        &self,
        app_name: String,
        domain: String,
        required_claims: Vec<String>,
    ) -> AuthRequest {
        let req = AuthRequest {
            id: Uuid::new_v4(),
            app_name,
            domain: domain.clone(),
            required_claims,
            nonce: random_hex(16),
            status: AuthRequestStatus::Pending,
            created_at: Utc::now(),
            expires_at: Utc::now() + Duration::minutes(15),
            presentation: None,
            holder_nullifier: None,
        };
        {
            let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            s.auth_requests.insert(req.id, req.clone());
        }
        self.persist_state();
        req
    }

    pub fn get_auth_request(&self, request_id: Uuid) -> Option<AuthRequest> {
        let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let req = s.auth_requests.get_mut(&request_id)?;
        // Lazy expiry
        if req.status == AuthRequestStatus::Pending && Utc::now() > req.expires_at {
            req.status = AuthRequestStatus::Expired;
            self.persist_state();
        }
        Some(req.clone())
    }

    /// El holder responde un auth request: selecciona su VC con mayor cobertura
    /// de los claims requeridos y genera la presentation ligada al nonce/domain.
    pub fn respond_auth_request(
        &self,
        request_id: Uuid,
        user_id: Uuid,
    ) -> VcResult<serde_json::Value> {
        let request = self
            .get_auth_request(request_id)
            .ok_or(VcError::CredentialNotFound)?;
        if request.status != AuthRequestStatus::Pending {
            return Err(VcError::InvalidCredential);
        }

        // Seleccionar el VC del usuario con mayor cobertura de claims
        let credentials = self.vc.list_user_credentials(user_id)?;
        let mut best: Option<(&VerifiableCredential, usize)> = None;
        for vc in &credentials {
            let subject_json = serde_json::to_value(&vc.credential_subject).unwrap_or_default();
            let coverage = request
                .required_claims
                .iter()
                .filter(|c| subject_json.get(c.as_str()).is_some())
                .count();
            if best.map(|(_, n)| coverage > n).unwrap_or(coverage > 0) {
                best = Some((vc, coverage));
            }
        }
        let (best_vc, _coverage) = best.ok_or(VcError::InvalidCredential)?;

        // Claims a disclosure: los required_claims presentes en el VC + id/type
        let mut fields: Vec<String> = request
            .required_claims
            .iter()
            .filter(|c| {
                serde_json::to_value(&best_vc.credential_subject)
                    .map(|v| v.get(c.as_str()).is_some())
                    .unwrap_or(false)
            })
            .cloned()
            .collect();
        if fields.is_empty() {
            fields.push("type".to_string());
        }

        let presentation = self.create_presentation(
            user_id,
            &best_vc.id,
            &fields,
            &request.domain,
            Some(request.nonce.clone()),
        )?;

        let presentation_vc: VerifiableCredential =
            serde_json::from_value(presentation["presentation"].clone())
                .map_err(|e| VcError::Serialization(e.to_string()))?;
        let nullifier = presentation["holder_nullifier"]
            .as_str()
            .unwrap_or("")
            .to_string();

        {
            let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(req) = s.auth_requests.get_mut(&request_id) {
                req.status = AuthRequestStatus::Fulfilled;
                req.presentation = Some(presentation_vc);
                req.holder_nullifier = Some(nullifier.clone());
            }
        }
        self.persist_state();

        Ok(serde_json::json!({
            "status": "fulfilled",
            "request_id": request_id,
            "holder_nullifier": nullifier,
            "presentation": presentation["presentation"],
            "disclosed_claims": presentation["disclosed_claims"],
        }))
    }

    // -- Atestaciones web ------------------------------------------------------

    /// Convierte un AttestationResult (fetch HTTPS real ya ejecutado) en un VC
    /// firmada por el issuer, con los claims en credentialSubject.extra.
    pub fn issue_web_attestation_vc(
        &self,
        user_id: Uuid,
        template_id: &str,
        claims: serde_json::Value,
        source_url: &str,
        source_hash: &str,
        fetched_at: DateTime<Utc>,
        http_status: u16,
    ) -> VcResult<serde_json::Value> {
        let _identity = self
            .get_identity(user_id)
            .ok_or(VcError::IdentityNotFound)?;

        let mut extra = HashMap::new();
        extra.insert(
            "attestation_source".to_string(),
            serde_json::Value::String(template_id.to_string()),
        );
        extra.insert(
            "source_url".to_string(),
            serde_json::Value::String(source_url.to_string()),
        );
        extra.insert(
            "source_hash".to_string(),
            serde_json::Value::String(source_hash.to_string()),
        );
        extra.insert(
            "http_status".to_string(),
            serde_json::Value::from(http_status),
        );
        extra.insert(
            "fetched_at".to_string(),
            serde_json::Value::String(fetched_at.to_rfc3339()),
        );
        if let serde_json::Value::Object(map) = claims {
            for (k, v) in map {
                extra.insert(k, v);
            }
        }

        let subject = CredentialSubject {
            id: self.vc.user_did(user_id),
            type_: "WebAttestation".to_string(),
            co2_saved_kg: None,
            energy_saved_kwh: None,
            merkle_root: Some(source_hash.to_string()),
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: Some(format!("attest-{}", Uuid::new_v4())),
            extra,
        };

        self.vc.issue_credential(crate::modules::verifiable_credentials::VcIssuanceRequest {
            user_id,
            organization_id: None,
            vc_type: "WebAttestation".to_string(),
            credential_subject: subject,
            expiration_days: Some(365),
        })
        .map(|r| serde_json::json!({ "vc_id": r.vc_id, "verifiable_credential": r.verifiable_credential }))
    }

    /// Convierte un proof zkTLS de Reclaim Protocol (ya verificado por
    /// verifyProof en Express) en una VC firmada `ZkTLSAttestation`.
    /// Los claims vienen de `extractedParameterValues` + metadata del proof.
    pub fn issue_reclaim_vc(
        &self,
        user_id: Uuid,
        provider_id: &str,
        claims: serde_json::Value,
        session_id: &str,
        proof_hash: &str,
        context: &str,
    ) -> VcResult<serde_json::Value> {
        let _identity = self
            .get_identity(user_id)
            .ok_or(VcError::IdentityNotFound)?;

        let mut extra = HashMap::new();
        extra.insert(
            "attestation_source".to_string(),
            serde_json::Value::String("reclaim_zktls".to_string()),
        );
        extra.insert(
            "reclaim_provider_id".to_string(),
            serde_json::Value::String(provider_id.to_string()),
        );
        extra.insert(
            "reclaim_session_id".to_string(),
            serde_json::Value::String(session_id.to_string()),
        );
        extra.insert(
            "reclaim_context".to_string(),
            serde_json::Value::String(context.to_string()),
        );
        if let serde_json::Value::Object(map) = claims {
            for (k, v) in map {
                extra.insert(k, v);
            }
        }

        let subject = CredentialSubject {
            id: self.vc.user_did(user_id),
            type_: "ZkTLSAttestation".to_string(),
            co2_saved_kg: None,
            energy_saved_kwh: None,
            merkle_root: Some(proof_hash.to_string()),
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: Some(format!("reclaim-{}", Uuid::new_v4())),
            extra,
        };

        self.vc.issue_credential(crate::modules::verifiable_credentials::VcIssuanceRequest {
            user_id,
            organization_id: None,
            vc_type: "ZkTLSAttestation".to_string(),
            credential_subject: subject,
            expiration_days: Some(365),
        })
        .map(|r| serde_json::json!({ "vc_id": r.vc_id, "verifiable_credential": r.verifiable_credential }))
    }

    // -- Recuperación ----------------------------------------------------------

    /// Reconstruye la vault_seed desde shares (k-of-n). Verifica threshold,
    /// commitments y secret_hash. Devuelve seed + clave pública derivada para
    /// que el caller verifique que matchea la identidad registrada.
    pub fn reconstruct_vault_seed(
        &self,
        package: &RecoveryPackage,
        shares: &[Share],
    ) -> VcResult<serde_json::Value> {
        let seed_bytes = recovery::reconstruct(package, shares)
            .map_err(|e| VcError::Internal(format!("recovery failed: {}", e)))?;
        if seed_bytes.len() != 32 {
            return Err(VcError::InvalidCredential);
        }
        let mut seed = [0u8; 32];
        seed.copy_from_slice(&seed_bytes);
        let signing_key = derive_signing_key(&seed);
        Ok(serde_json::json!({
            "vault_seed_hex": hex_encode(&seed),
            "public_key_hex": hex_encode(&signing_key.verifying_key().to_bytes()),
            "vault_commitment": vault_commitment(&seed),
        }))
    }

    /// Depósito de shares en escrow con liberación retardada (timelock social).
    pub fn escrow_shares(
        &self,
        user_id: Uuid,
        shares: Vec<Share>,
        delay_secs: u64,
    ) -> VcResult<serde_json::Value> {
        if self.get_identity(user_id).is_none() {
            return Err(VcError::IdentityNotFound);
        }
        let escrow = RecoveryEscrow {
            user_id,
            shares,
            unlock_at: Utc::now() + Duration::seconds(delay_secs as i64),
            created_at: Utc::now(),
            claimed: false,
        };
        {
            let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
            s.escrows.insert(user_id, escrow.clone());
        }
        self.persist_state();
        Ok(serde_json::json!({
            "status": "escrowed",
            "user_id": user_id,
            "unlock_at": escrow.unlock_at,
            "shares_count": escrow.shares.len(),
        }))
    }

    /// Reclama los shares del escrow si ya venció el timelock.
    pub fn claim_escrow(&self, user_id: Uuid) -> VcResult<serde_json::Value> {
        let mut s = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let escrow = s
            .escrows
            .get_mut(&user_id)
            .ok_or(VcError::CredentialNotFound)?;
        if escrow.claimed {
            return Err(VcError::InvalidCredential); // ya reclamado
        }
        if Utc::now() < escrow.unlock_at {
            return Err(VcError::Internal(format!(
                "timelock_not_reached unlock_at={}",
                escrow.unlock_at
            )));
        }
        escrow.claimed = true;
        let shares = escrow.shares.clone();
        drop(s);
        self.persist_state();
        Ok(serde_json::json!({ "status": "released", "shares": shares }))
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::verifiable_credentials::VcConfig;

    fn engine() -> IdentityEngine {
        std::env::set_var("BYEBUT_IDENTITY_STATE_PATH", {
            let dir = std::env::temp_dir().join(format!("id-test-{}", Uuid::new_v4()));
            dir.join("state.json").to_string_lossy().to_string()
        });
        std::env::set_var("BYEBUT_VC_STATE_PATH", {
            let dir = std::env::temp_dir().join(format!("vc-test-{}", Uuid::new_v4()));
            dir.join("state.json").to_string_lossy().to_string()
        });
        IdentityEngine::new(Arc::new(VerifiableCredentialsEngine::new(
            VcConfig::default(),
        )))
    }

    #[test]
    fn test_setup_identity_with_recovery_roundtrip() {
        let engine = engine();
        let user_id = Uuid::new_v4();
        let resp = engine.setup_identity(user_id, Some((2, 3))).unwrap();
        assert_eq!(resp["status"], "created");
        let seed_hex = resp["vault_seed_hex"].as_str().unwrap();
        let shares = resp["recovery_package"]["shares"].as_array().unwrap();
        assert_eq!(shares.len(), 3);

        // Reconstruir con 2 shares
        let pkg: RecoveryPackage =
            serde_json::from_value(resp["recovery_package"].clone()).unwrap();
        let share_objs: Vec<Share> = shares[0..2]
            .iter()
            .map(|v| serde_json::from_value(v.clone()).unwrap())
            .collect();
        let recovered = engine.reconstruct_vault_seed(&pkg, &share_objs).unwrap();
        assert_eq!(recovered["vault_seed_hex"].as_str().unwrap(), seed_hex);
        assert_eq!(
            recovered["vault_commitment"].as_str().unwrap(),
            resp["identity"]["vault_commitment"].as_str().unwrap()
        );
    }

    #[test]
    fn test_setup_identity_idempotent() {
        let engine = engine();
        let user_id = Uuid::new_v4();
        let _ = engine.setup_identity(user_id, None).unwrap();
        let second = engine.setup_identity(user_id, None).unwrap();
        assert_eq!(second["status"], "exists");
    }

    #[test]
    fn test_persona_creation() {
        let engine = engine();
        let user_id = Uuid::new_v4();
        let _ = engine.setup_identity(user_id, None).unwrap();
        let persona = engine
            .create_persona(user_id, "trabajo".into(), "Professional".into())
            .unwrap();
        assert!(persona.did.starts_with("did:web:byebut.com:personas:"));
        assert_eq!(engine.list_personas(user_id).len(), 1);
    }

    #[test]
    fn test_auth_request_flow() {
        let engine = engine();
        let user_id = Uuid::new_v4();
        let _ = engine.setup_identity(user_id, None).unwrap();

        // Emitir un credential con claims
        let subject = CredentialSubject {
            id: String::new(),
            type_: "TestCredential".into(),
            co2_saved_kg: Some(10.0),
            energy_saved_kwh: None,
            merkle_root: None,
            organization_id: None,
            issued_date: Utc::now(),
            certificate_id: None,
            extra: HashMap::from([("ageOver18".to_string(), serde_json::json!(true))]),
        };
        let issued = engine
            .vc
            .issue_credential(crate::modules::verifiable_credentials::VcIssuanceRequest {
                user_id,
                organization_id: None,
                vc_type: "TestCredential".into(),
                credential_subject: subject,
                expiration_days: Some(30),
            })
            .unwrap();

        let req = engine.create_auth_request(
            "TestApp".into(),
            "testapp.com".into(),
            vec!["ageOver18".to_string()],
        );
        let response = engine.respond_auth_request(req.id, user_id).unwrap();
        assert_eq!(response["status"], "fulfilled");
        assert!(response["holder_nullifier"].as_str().unwrap().len() == 64);

        // Verify presentation
        let presentation: VerifiableCredential =
            serde_json::from_value(response["presentation"].clone()).unwrap();
        let verified = engine.verify_presentation(&presentation).unwrap();
        assert_eq!(verified["is_valid"], true);
        assert_eq!(
            verified["holder_nullifier"].as_str().unwrap(),
            response["holder_nullifier"].as_str().unwrap()
        );
    }
}
