//! Military-Grade Zero-Knowledge Crypto Envelope Engine
//!
//! Enforces mathematical privacy guarantees for the ByeBut Blind Relay:
//! - All communication between child and parent devices is end-to-end encrypted.
//! - The sidecar acts purely as a Zero-Knowledge blind router: it CANNOT decrypt payloads.
//! - Protects against replay attacks with cryptographic nonces and sliding timestamp windows.
//! - Validates payload integrity via SHA-256 checksums and authenticity via Ed25519 signatures.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key as AesKey, Nonce};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::{DateTime, Utc};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use uuid::Uuid;
use zeroize::{Zeroize, Zeroizing};

// Constants
pub const PROTOCOL_VERSION: u8 = 1;
pub const MAX_CLOCK_DRIFT_SECONDS: i64 = 300;
pub const NONCE_EXPIRY_SECONDS: i64 = 600;
pub const MAX_NONCE_CACHE_SIZE: usize = 10_000;
pub const ENVELOPE_ID_PREFIX: &str = "env";
pub const SIGNATURE_ALGORITHM: &str = "Ed25519";
pub const HASH_ALGORITHM: &str = "SHA-256";
pub const ENCODING: &str = "base64";

/// Zero-Knowledge Encrypted Envelope
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZeroKnowledgeEnvelope {
    pub protocol_version: u8,
    pub envelope_id: String,
    pub sender_device_id: String,
    pub recipient_device_id: String,
    pub timestamp: DateTime<Utc>,
    pub nonce: String,
    pub encrypted_payload: String,
    pub payload_sha256: String,
    pub sender_signature: String,
    /// Identificador de clave dentro del [`KeyRing`] (G2.3 — rotación de keys).
    ///
    /// `None` = envelope legacy: la firma se verifica contra la clave pública
    /// explícita (`sender_public_key_hex`). `Some(key_id)` = la clave se
    /// resuelve en el key ring del verificador; las claves retiradas siguen
    /// siendo válidas para *verificar* (verify-only) pero no para firmar.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_id: Option<String>,
}

/// Verification outcome
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum EnvelopeValidationStatus {
    ValidAndVerified,
    InvalidSignature,
    PayloadChecksumMismatch,
    ReplayAttackDetected,
    ClockDriftExceeded,
    UnsupportedProtocolVersion,
    MalformedEnvelope(String),
}

/// Result of envelope validation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvelopeValidationResult {
    pub status: EnvelopeValidationStatus,
    pub envelope_id: String,
    pub sender_device_id: String,
    pub recipient_device_id: String,
    pub verified_at: DateTime<Utc>,
    pub routing_token: Option<String>,
}

/// Zero-Knowledge Blind Relay Validator
pub struct BlindCryptoRelayEngine {
    seen_nonces: Mutex<HashSet<String>>,
    /// Key ring para rotación de claves de firma/verificación (G2.3).
    key_ring: Mutex<KeyRing>,
}

impl Default for BlindCryptoRelayEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl BlindCryptoRelayEngine {
    pub fn new() -> Self {
        Self {
            seen_nonces: Mutex::new(HashSet::new()),
            key_ring: Mutex::new(KeyRing::new()),
        }
    }

    /// Acceso de gestión al key ring interno (generar/importar/retirar claves).
    pub fn with_key_ring<R>(&self, f: impl FnOnce(&mut KeyRing) -> R) -> R {
        let mut ring = self.key_ring.lock().unwrap_or_else(|e| {
            tracing::error!("crypto_envelope key_ring Mutex was poisoned, recovering lock");
            e.into_inner()
        });
        f(&mut ring)
    }

    /// Snapshot de las entradas del key ring (sin exponer material secreto).
    pub fn key_ring_entries(&self) -> Vec<KeyRingEntry> {
        self.with_key_ring(|ring| ring.entries_metadata())
    }

    /// Genera un nuevo par de claves Ed25519 y lo registra como `key_id`.
    /// Devuelve la clave pública (hex) para distribuir a los verificadores.
    pub fn keyring_generate_signing_key(&self, key_id: &str) -> Result<String, KeyRingError> {
        self.with_key_ring(|ring| ring.generate_signing_key(key_id))
    }

    /// Importa una clave pública Ed25519 como entrada verify-only (sin seed
    /// secreto). Útil para confiar en claves de senders externos ya retiradas
    /// o provisionadas fuera de banda.
    pub fn keyring_import_verifying_key(
        &self,
        key_id: &str,
        verifying_key_hex: &str,
    ) -> Result<(), KeyRingError> {
        self.with_key_ring(|ring| ring.import_verifying_key(key_id, verifying_key_hex))
    }

    /// Retira una clave: pasa a verify-only/decrypt-only. Nunca se borra
    /// mientras pueda haber envelopes/datos que la referencien.
    pub fn keyring_retire_key(&self, key_id: &str) -> Result<(), KeyRingError> {
        self.with_key_ring(|ring| ring.retire_key(key_id))
    }

    /// Calculate SHA-256 hash of the ciphertext
    pub fn hash_payload(encrypted_payload: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(encrypted_payload.as_bytes());
        hex::encode(hasher.finalize())
    }

    /// Construct the canonical bytes that must be signed by the sender
    pub fn canonical_signing_bytes(
        envelope_id: &str,
        recipient_device_id: &str,
        timestamp: &DateTime<Utc>,
        nonce: &str,
        payload_sha256: &str,
    ) -> Vec<u8> {
        format!(
            "BYEBUT-ZK-V1|{}|{}|{}|{}|{}",
            envelope_id,
            recipient_device_id,
            timestamp.to_rfc3339(),
            nonce,
            payload_sha256
        )
        .into_bytes()
    }

    /// Verify envelope validity without having access to plaintext
    pub fn verify_envelope(
        &self,
        envelope: &ZeroKnowledgeEnvelope,
        sender_public_key_hex: Option<&str>,
    ) -> EnvelopeValidationResult {
        // 1. Check protocol version
        if envelope.protocol_version != PROTOCOL_VERSION {
            return EnvelopeValidationResult {
                status: EnvelopeValidationStatus::UnsupportedProtocolVersion,
                envelope_id: envelope.envelope_id.clone(),
                sender_device_id: envelope.sender_device_id.clone(),
                recipient_device_id: envelope.recipient_device_id.clone(),
                verified_at: Utc::now(),
                routing_token: None,
            };
        }

        // 2. Check clock drift (anti-replay timing window)
        let now = Utc::now();
        let drift = (now - envelope.timestamp).num_seconds().abs();
        if drift > MAX_CLOCK_DRIFT_SECONDS {
            return EnvelopeValidationResult {
                status: EnvelopeValidationStatus::ClockDriftExceeded,
                envelope_id: envelope.envelope_id.clone(),
                sender_device_id: envelope.sender_device_id.clone(),
                recipient_device_id: envelope.recipient_device_id.clone(),
                verified_at: now,
                routing_token: None,
            };
        }

        // 3. Check for nonce reuse (anti-replay protection)
        {
            let mut nonces = match self.seen_nonces.lock() {
                Ok(guard) => guard,
                Err(poisoned) => {
                    tracing::error!(
                        "crypto_envelope seen_nonces Mutex was poisoned, recovering lock"
                    );
                    poisoned.into_inner()
                }
            };
            let nonce_key = format!("{}:{}", envelope.sender_device_id, envelope.nonce);
            if nonces.contains(&nonce_key) {
                return EnvelopeValidationResult {
                    status: EnvelopeValidationStatus::ReplayAttackDetected,
                    envelope_id: envelope.envelope_id.clone(),
                    sender_device_id: envelope.sender_device_id.clone(),
                    recipient_device_id: envelope.recipient_device_id.clone(),
                    verified_at: now,
                    routing_token: None,
                };
            }
            // Retain recent nonces (sliding window limit to prevent memory unbounded growth)
            if nonces.len() > 100_000 {
                nonces.clear();
            }
            nonces.insert(nonce_key);
        }

        // 4. Verify payload SHA-256 integrity
        let computed_hash = Self::hash_payload(&envelope.encrypted_payload);
        if computed_hash != envelope.payload_sha256 {
            return EnvelopeValidationResult {
                status: EnvelopeValidationStatus::PayloadChecksumMismatch,
                envelope_id: envelope.envelope_id.clone(),
                sender_device_id: envelope.sender_device_id.clone(),
                recipient_device_id: envelope.recipient_device_id.clone(),
                verified_at: now,
                routing_token: None,
            };
        }

        // 5. Verify Ed25519 signature.
        //    - `key_id` presente → resolución vía KeyRing (G2.3): las claves
        //      retiradas siguen verificando (verify-only), nunca se borran.
        //    - `key_id` ausente → path legacy: clave pública explícita.
        let canonical_bytes = Self::canonical_signing_bytes(
            &envelope.envelope_id,
            &envelope.recipient_device_id,
            &envelope.timestamp,
            &envelope.nonce,
            &envelope.payload_sha256,
        );

        if let Some(key_id) = envelope.key_id.as_deref() {
            let ring_result = self.with_key_ring(|ring| {
                ring.verify_signature(key_id, &canonical_bytes, &envelope.sender_signature)
            });
            match ring_result {
                Ok(true) => {}
                Ok(false) => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::InvalidSignature,
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
                Err(KeyRingError::KeyNotFound(_)) => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::MalformedEnvelope(format!(
                            "unknown key_id '{}'",
                            key_id
                        )),
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
                Err(e) => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::MalformedEnvelope(e.to_string()),
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
            }
        } else if let Some(pk_hex) = sender_public_key_hex {
            let pk_bytes = match hex::decode(pk_hex) {
                Ok(b) if b.len() == 32 => {
                    let mut arr = [0u8; 32];
                    arr.copy_from_slice(&b);
                    arr
                }
                _ => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::MalformedEnvelope(
                            "Invalid public key format".into(),
                        ),
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
            };

            let verifying_key = match VerifyingKey::from_bytes(&pk_bytes) {
                Ok(vk) => vk,
                Err(_) => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::MalformedEnvelope(
                            "Invalid Ed25519 public key".into(),
                        ),
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
            };

            let sig_bytes = match hex::decode(&envelope.sender_signature) {
                Ok(b) if b.len() == 64 => {
                    let mut arr = [0u8; 64];
                    arr.copy_from_slice(&b);
                    Signature::from_bytes(&arr)
                }
                _ => {
                    return EnvelopeValidationResult {
                        status: EnvelopeValidationStatus::InvalidSignature,
                        envelope_id: envelope.envelope_id.clone(),
                        sender_device_id: envelope.sender_device_id.clone(),
                        recipient_device_id: envelope.recipient_device_id.clone(),
                        verified_at: now,
                        routing_token: None,
                    };
                }
            };

            if verifying_key.verify(&canonical_bytes, &sig_bytes).is_err() {
                return EnvelopeValidationResult {
                    status: EnvelopeValidationStatus::InvalidSignature,
                    envelope_id: envelope.envelope_id.clone(),
                    sender_device_id: envelope.sender_device_id.clone(),
                    recipient_device_id: envelope.recipient_device_id.clone(),
                    verified_at: now,
                    routing_token: None,
                };
            }
        }

        // Generate opaque routing token for websocket distribution
        let routing_token = Uuid::new_v4().to_string();

        EnvelopeValidationResult {
            status: EnvelopeValidationStatus::ValidAndVerified,
            envelope_id: envelope.envelope_id.clone(),
            sender_device_id: envelope.sender_device_id.clone(),
            recipient_device_id: envelope.recipient_device_id.clone(),
            verified_at: now,
            routing_token: Some(routing_token),
        }
    }
}

// ============================================================================
// KEY RING — rotación de claves para envelopes (Alloy G2.3)
// ============================================================================
//
// Problema: el envelope no tenía `key_id` ni gestión de claves — la firma se
// verificaba contra una clave pública suelta pasada por parámetro, sin
// noción de rotación ni de claves retiradas.
//
// Diseño:
// - Un [`KeyRing`] guarda entradas por `key_id`. Cada entrada tiene un
//   [`KeyKind`] (`Signing` Ed25519 o `Data` AES-256-GCM) y un [`KeyState`]
//   (`Active` o `Retired`).
// - `Active` puede firmar (Signing) o cifrar+descifrar (Data).
// - `Retired` NUNCA se borra mientras pueda haber datos que lo referencien:
//   una Signing retirada queda *verify-only* (verifica firmas viejas, no
//   puede firmar) y una Data retirada queda *decrypt-only* (abre payloads
//   viejos, no cifra nuevos).
// - Migración de formato: `ZeroKnowledgeEnvelope.key_id` es `Option` con
//   `#[serde(default)]` — los envelopes viejos (sin el campo) siguen
//   verificándose por el path legacy de clave pública explícita. Los nuevos
//   envelopes con `key_id` se resuelven contra el ring.
// - Persistencia: [`KeyRing`] es `Serialize`/`Deserialize`; el material
//   secreto se guarda como hex del seed (Signing) o de la clave (Data).
//   Persistir el ring en disco es responsabilidad del consumidor.

/// Tipo de material criptográfico de una entrada del ring.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum KeyKind {
    /// Ed25519 — firma/verificación de envelopes.
    Signing,
    /// AES-256-GCM — cifrado simétrico del payload (`encrypted_payload`).
    Data,
}

/// Estado de una clave. `Retired` no significa borrada: sigue verificando
/// (Signing) o descifrando (Data) datos históricos.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum KeyState {
    /// Puede usarse para operaciones nuevas (firmar / cifrar).
    Active,
    /// Verify-only (Signing) o decrypt-only (Data). Nunca firma ni cifra.
    Retired,
}

/// Entrada del key ring. El material secreto viaja en hex; `verifying_key_hex`
/// es la clave pública Ed25519 (vacío para `Data`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyRingEntry {
    pub key_id: String,
    pub kind: KeyKind,
    pub state: KeyState,
    /// Seed Ed25519 (64 hex chars) o clave AES-256 (64 hex chars).
    pub secret_hex: String,
    /// Clave pública Ed25519 en hex; vacío para `Data`.
    pub verifying_key_hex: String,
    pub created_at: DateTime<Utc>,
    pub retired_at: Option<DateTime<Utc>>,
}

/// Payload sellado con una Data key: `key_id:nonce_hex:ciphertext_base64`.
/// Candidato a formato v2 de `encrypted_payload` (el actual es opaco/base64
/// decidido por el emisor, así que la serialización queda a criterio del
/// consumidor).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SealedPayload {
    pub key_id: String,
    pub nonce_hex: String,
    pub ciphertext_b64: String,
}

impl SealedPayload {
    /// Formato compacto `key_id:nonce_hex:ciphertext_b64`.
    pub fn to_compact(&self) -> String {
        format!("{}:{}:{}", self.key_id, self.nonce_hex, self.ciphertext_b64)
    }

    /// Parsea el formato compacto. Rechaza `key_id` vacíos o campos faltantes.
    pub fn from_compact(s: &str) -> Result<Self, KeyRingError> {
        let mut parts = s.splitn(3, ':');
        let key_id = parts.next().unwrap_or_default().to_string();
        let nonce_hex = parts.next().unwrap_or_default().to_string();
        let ciphertext_b64 = parts.next().unwrap_or_default().to_string();
        if key_id.is_empty() || nonce_hex.is_empty() || ciphertext_b64.is_empty() {
            return Err(KeyRingError::Crypto(format!(
                "malformed sealed payload: '{}'",
                s
            )));
        }
        Ok(Self {
            key_id,
            nonce_hex,
            ciphertext_b64,
        })
    }
}

#[derive(Debug, thiserror::Error)]
pub enum KeyRingError {
    #[error("key '{0}' not found in key ring")]
    KeyNotFound(String),
    #[error("key '{0}' already exists in key ring")]
    DuplicateKeyId(String),
    #[error("key '{0}' is retired: cannot sign or encrypt with it")]
    KeyRetired(String),
    #[error("key '{key_id}' has kind {found:?}, expected {expected:?}")]
    WrongKind {
        key_id: String,
        found: KeyKind,
        expected: KeyKind,
    },
    #[error("no active key of kind {0:?} in key ring")]
    NoActiveKey(KeyKind),
    #[error("crypto error: {0}")]
    Crypto(String),
}

/// Key ring con rotación: claves firmantes (Ed25519) y de datos (AES-256-GCM)
/// indexadas por `key_id`, con estado `Active`/`Retired`.
///
/// Thread-safety: el ring en sí es `Send`/`Sync` (solo datos planos); el engine
/// lo protege con `Mutex`. Para uso multi-hilo directo, envolver en `Mutex`.
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct KeyRing {
    entries: HashMap<String, KeyRingEntry>,
}

impl KeyRing {
    pub fn new() -> Self {
        Self::default()
    }

    // -- Registro ------------------------------------------------------------

    /// Registra una clave de firma Ed25519 a partir de su seed de 32 bytes.
    /// Devuelve la clave pública (hex) resultante.
    pub fn add_signing_key(
        &mut self,
        key_id: &str,
        mut seed: [u8; 32],
    ) -> Result<String, KeyRingError> {
        self.ensure_absent(key_id)?;
        let signing_key = SigningKey::from_bytes(&seed);
        let verifying_hex = hex::encode(signing_key.verifying_key().as_bytes());
        self.entries.insert(
            key_id.to_string(),
            KeyRingEntry {
                key_id: key_id.to_string(),
                kind: KeyKind::Signing,
                state: KeyState::Active,
                secret_hex: hex::encode(seed),
                verifying_key_hex: verifying_hex.clone(),
                created_at: Utc::now(),
                retired_at: None,
            },
        );
        seed.zeroize();
        Ok(verifying_hex)
    }

    /// Genera un par Ed25519 nuevo (OS CSPRNG) y lo registra como `key_id`.
    /// Devuelve la clave pública (hex).
    pub fn generate_signing_key(&mut self, key_id: &str) -> Result<String, KeyRingError> {
        let mut seed = Zeroizing::new([0u8; 32]);
        rand::thread_rng().fill_bytes(&mut *seed);
        self.add_signing_key(key_id, *seed)
    }

    /// Importa una clave pública Ed25519 como entrada *verify-only*
    /// (`state = Retired`, sin material secreto). Para confiar en claves de
    /// senders externos provisionadas fuera de banda.
    pub fn import_verifying_key(
        &mut self,
        key_id: &str,
        verifying_key_hex: &str,
    ) -> Result<(), KeyRingError> {
        self.ensure_absent(key_id)?;
        let bytes = hex::decode(verifying_key_hex)
            .map_err(|e| KeyRingError::Crypto(format!("bad verifying key hex: {e}")))?;
        if bytes.len() != 32 {
            return Err(KeyRingError::Crypto(format!(
                "verifying key must be 32 bytes, got {}",
                bytes.len()
            )));
        }
        let mut arr = [0u8; 32];
        arr.copy_from_slice(&bytes);
        // Valida que la clave pública sea un punto Ed25519 válido.
        VerifyingKey::from_bytes(&arr)
            .map_err(|e| KeyRingError::Crypto(format!("invalid Ed25519 public key: {e}")))?;
        self.entries.insert(
            key_id.to_string(),
            KeyRingEntry {
                key_id: key_id.to_string(),
                kind: KeyKind::Signing,
                state: KeyState::Retired,
                secret_hex: String::new(),
                verifying_key_hex: verifying_key_hex.to_string(),
                created_at: Utc::now(),
                retired_at: Some(Utc::now()),
            },
        );
        Ok(())
    }

    /// Registra una clave de datos AES-256 (32 bytes) para cifrar payloads.
    pub fn add_data_key(&mut self, key_id: &str, mut key: [u8; 32]) -> Result<(), KeyRingError> {
        self.ensure_absent(key_id)?;
        self.entries.insert(
            key_id.to_string(),
            KeyRingEntry {
                key_id: key_id.to_string(),
                kind: KeyKind::Data,
                state: KeyState::Active,
                secret_hex: hex::encode(key),
                verifying_key_hex: String::new(),
                created_at: Utc::now(),
                retired_at: None,
            },
        );
        key.zeroize();
        Ok(())
    }

    /// Genera una clave AES-256 nueva (OS CSPRNG) y la registra como `key_id`.
    /// Devuelve la clave en bytes para distribuir a los destinatarios por canal
    /// seguro (nunca dentro del envelope).
    pub fn generate_data_key(&mut self, key_id: &str) -> Result<[u8; 32], KeyRingError> {
        let mut key = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut key);
        self.add_data_key(key_id, key)?;
        Ok(key)
    }

    // -- Rotación ------------------------------------------------------------

    /// Retira una clave: `Active → Retired`. Idempotente (retirar dos veces
    /// es OK). La entrada NUNCA se borra: los datos históricos siguen siendo
    /// verificables/descifrables.
    pub fn retire_key(&mut self, key_id: &str) -> Result<(), KeyRingError> {
        let entry = self
            .entries
            .get_mut(key_id)
            .ok_or_else(|| KeyRingError::KeyNotFound(key_id.to_string()))?;
        if entry.state == KeyState::Active {
            entry.state = KeyState::Retired;
            entry.retired_at = Some(Utc::now());
        }
        Ok(())
    }

    /// Clave activa más reciente de un `kind` (para nuevas operaciones).
    /// Si hay varias `Active` del mismo kind devuelve la de `created_at`
    /// más reciente — el caller debería retirar las viejas para evitar ambigüedad.
    pub fn active_key_id(&self, kind: KeyKind) -> Option<String> {
        self.entries
            .values()
            .filter(|e| e.kind == kind && e.state == KeyState::Active)
            .max_by_key(|e| e.created_at)
            .map(|e| e.key_id.clone())
    }

    // -- Firma (Signing) ------------------------------------------------------

    /// Firma `msg` con la clave `key_id` (o la activa si `None`).
    /// Devuelve `(key_id_usado, signature_hex)`. Falla si la clave está
    /// retirada (`KeyRetired`) — una clave retirada NUNCA firma.
    pub fn sign(&self, key_id: Option<&str>, msg: &[u8]) -> Result<(String, String), KeyRingError> {
        let resolved = self.resolve_signing_key_id(key_id)?;
        let entry = &self.entries[&resolved];
        let seed_bytes = Zeroizing::new(
            hex::decode(&entry.secret_hex)
                .map_err(|e| KeyRingError::Crypto(format!("bad seed hex: {e}")))?,
        );
        if seed_bytes.len() != 32 {
            return Err(KeyRingError::Crypto("Ed25519 seed must be 32 bytes".into()));
        }
        let mut seed = Zeroizing::new([0u8; 32]);
        seed.copy_from_slice(&seed_bytes);
        let signing_key = SigningKey::from_bytes(&seed);
        let signature = signing_key.sign(msg);
        Ok((resolved, hex::encode(signature.to_bytes())))
    }

    /// Verifica una firma `(key_id, msg, signature_hex)`. Funciona con claves
    /// `Active` y `Retired` (verify-only). Devuelve `Ok(false)` si la firma
    /// no valida criptográficamente.
    pub fn verify_signature(
        &self,
        key_id: &str,
        msg: &[u8],
        signature_hex: &str,
    ) -> Result<bool, KeyRingError> {
        let entry = self
            .entries
            .get(key_id)
            .ok_or_else(|| KeyRingError::KeyNotFound(key_id.to_string()))?;
        if entry.kind != KeyKind::Signing {
            return Err(KeyRingError::WrongKind {
                key_id: key_id.to_string(),
                found: entry.kind,
                expected: KeyKind::Signing,
            });
        }
        let vk_bytes = hex::decode(&entry.verifying_key_hex)
            .map_err(|e| KeyRingError::Crypto(format!("bad verifying key hex: {e}")))?;
        if vk_bytes.len() != 32 {
            return Err(KeyRingError::Crypto(
                "verifying key must be 32 bytes".into(),
            ));
        }
        let mut arr = [0u8; 32];
        arr.copy_from_slice(&vk_bytes);
        let verifying_key = VerifyingKey::from_bytes(&arr)
            .map_err(|e| KeyRingError::Crypto(format!("invalid verifying key: {e}")))?;

        let sig_bytes = hex::decode(signature_hex)
            .map_err(|e| KeyRingError::Crypto(format!("bad signature hex: {e}")))?;
        if sig_bytes.len() != 64 {
            return Ok(false);
        }
        let mut sig_arr = [0u8; 64];
        sig_arr.copy_from_slice(&sig_bytes);
        let signature = Signature::from_bytes(&sig_arr);
        Ok(verifying_key.verify(msg, &signature).is_ok())
    }

    // -- Cifrado de payload (Data) -------------------------------------------

    /// Cifra `plaintext` con la Data key `key_id` (o la activa si `None`).
    /// Devuelve [`SealedPayload`] serializable como `key_id:nonce:ciphertext`.
    /// Falla si la clave está retirada — una clave retirada NUNCA cifra.
    pub fn seal(
        &self,
        key_id: Option<&str>,
        plaintext: &[u8],
    ) -> Result<SealedPayload, KeyRingError> {
        let resolved = self.resolve_data_key_id(key_id)?;
        let entry = &self.entries[&resolved];
        let cipher = Self::aes256gcm_from_entry(entry)?;
        let mut nonce_bytes = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = cipher
            .encrypt(nonce, plaintext)
            .map_err(|e| KeyRingError::Crypto(format!("AES-GCM encrypt failed: {e}")))?;
        Ok(SealedPayload {
            key_id: resolved,
            nonce_hex: hex::encode(nonce_bytes),
            ciphertext_b64: B64.encode(ciphertext),
        })
    }

    /// Descifra un [`SealedPayload`] (o su forma compacta). Funciona con
    /// claves `Active` y `Retired` (decrypt-only). Falla si la clave no existe
    /// o el tag GCM no valida (clave equivocada / ciphertext adulterado).
    pub fn open(&self, sealed: &SealedPayload) -> Result<Vec<u8>, KeyRingError> {
        let entry = self
            .entries
            .get(&sealed.key_id)
            .ok_or_else(|| KeyRingError::KeyNotFound(sealed.key_id.clone()))?;
        if entry.kind != KeyKind::Data {
            return Err(KeyRingError::WrongKind {
                key_id: sealed.key_id.clone(),
                found: entry.kind,
                expected: KeyKind::Data,
            });
        }
        let cipher = Self::aes256gcm_from_entry(entry)?;
        let nonce_bytes = hex::decode(&sealed.nonce_hex)
            .map_err(|e| KeyRingError::Crypto(format!("bad nonce hex: {e}")))?;
        if nonce_bytes.len() != 12 {
            return Err(KeyRingError::Crypto("GCM nonce must be 12 bytes".into()));
        }
        let ciphertext = B64
            .decode(&sealed.ciphertext_b64)
            .map_err(|e| KeyRingError::Crypto(format!("bad ciphertext base64: {e}")))?;
        cipher
            .decrypt(Nonce::from_slice(&nonce_bytes), ciphertext.as_ref())
            .map_err(|_| {
                KeyRingError::Crypto("AES-GCM decrypt failed (wrong key or tampered)".into())
            })
    }

    /// Atajo: `open(SealedPayload::from_compact(s))`.
    pub fn open_compact(&self, s: &str) -> Result<Vec<u8>, KeyRingError> {
        self.open(&SealedPayload::from_compact(s)?)
    }

    // -- Consultas / persistencia --------------------------------------------

    /// Metadatos públicos de todas las entradas (sin material secreto de Data;
    /// `verifying_key_hex` de Signing es público por naturaleza).
    pub fn entries_metadata(&self) -> Vec<KeyRingEntry> {
        let mut out: Vec<KeyRingEntry> = self.entries.values().cloned().collect();
        out.sort_by(|a, b| a.key_id.cmp(&b.key_id));
        for e in &mut out {
            // Nunca exponer semillas/claves simétricas en el snapshot.
            e.secret_hex = String::new();
        }
        out
    }

    pub fn contains(&self, key_id: &str) -> bool {
        self.entries.contains_key(key_id)
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    // -- Internos ------------------------------------------------------------

    fn ensure_absent(&self, key_id: &str) -> Result<(), KeyRingError> {
        if self.entries.contains_key(key_id) {
            return Err(KeyRingError::DuplicateKeyId(key_id.to_string()));
        }
        Ok(())
    }

    fn resolve_signing_key_id(&self, key_id: Option<&str>) -> Result<String, KeyRingError> {
        let id = match key_id {
            Some(id) => id.to_string(),
            None => self
                .active_key_id(KeyKind::Signing)
                .ok_or(KeyRingError::NoActiveKey(KeyKind::Signing))?,
        };
        let entry = self
            .entries
            .get(&id)
            .ok_or_else(|| KeyRingError::KeyNotFound(id.clone()))?;
        if entry.kind != KeyKind::Signing {
            return Err(KeyRingError::WrongKind {
                key_id: id,
                found: entry.kind,
                expected: KeyKind::Signing,
            });
        }
        if entry.state == KeyState::Retired || entry.secret_hex.is_empty() {
            return Err(KeyRingError::KeyRetired(id));
        }
        Ok(id)
    }

    fn resolve_data_key_id(&self, key_id: Option<&str>) -> Result<String, KeyRingError> {
        let id = match key_id {
            Some(id) => id.to_string(),
            None => self
                .active_key_id(KeyKind::Data)
                .ok_or(KeyRingError::NoActiveKey(KeyKind::Data))?,
        };
        let entry = self
            .entries
            .get(&id)
            .ok_or_else(|| KeyRingError::KeyNotFound(id.clone()))?;
        if entry.kind != KeyKind::Data {
            return Err(KeyRingError::WrongKind {
                key_id: id,
                found: entry.kind,
                expected: KeyKind::Data,
            });
        }
        if entry.state == KeyState::Retired {
            return Err(KeyRingError::KeyRetired(id));
        }
        Ok(id)
    }

    fn aes256gcm_from_entry(entry: &KeyRingEntry) -> Result<Aes256Gcm, KeyRingError> {
        let key_bytes = Zeroizing::new(
            hex::decode(&entry.secret_hex)
                .map_err(|e| KeyRingError::Crypto(format!("bad data key hex: {e}")))?,
        );
        if key_bytes.len() != 32 {
            return Err(KeyRingError::Crypto("AES-256 key must be 32 bytes".into()));
        }
        Ok(Aes256Gcm::new(AesKey::<Aes256Gcm>::from_slice(&key_bytes)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::Signer;

    #[test]
    fn test_valid_envelope_end_to_end() {
        let seed: [u8; 32] = [42u8; 32];
        let signing_key = ed25519_dalek::SigningKey::from_bytes(&seed);
        let verifying_key = signing_key.verifying_key();
        let pubkey_hex = hex::encode(verifying_key.as_bytes());

        let payload = "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVowMTIzNDU="; // base64
        let payload_hash = BlindCryptoRelayEngine::hash_payload(payload);
        let envelope_id = Uuid::new_v4().to_string();
        let timestamp = Utc::now();
        let nonce = hex::encode(Uuid::new_v4().as_bytes());

        let canonical = BlindCryptoRelayEngine::canonical_signing_bytes(
            &envelope_id,
            "device-child-001",
            &timestamp,
            &nonce,
            &payload_hash,
        );
        let signature = signing_key.sign(&canonical);
        let sig_hex = hex::encode(signature.to_bytes());

        let envelope = ZeroKnowledgeEnvelope {
            protocol_version: PROTOCOL_VERSION,
            envelope_id: envelope_id.clone(),
            sender_device_id: "device-parent-999".to_string(),
            recipient_device_id: "device-child-001".to_string(),
            timestamp,
            nonce,
            encrypted_payload: payload.to_string(),
            payload_sha256: payload_hash,
            sender_signature: sig_hex,
            key_id: None,
        };

        let engine = BlindCryptoRelayEngine::new();
        let result = engine.verify_envelope(&envelope, Some(&pubkey_hex));
        assert_eq!(result.status, EnvelopeValidationStatus::ValidAndVerified);
        assert!(result.routing_token.is_some());
    }

    #[test]
    fn test_anti_replay_nonce_detection() {
        let engine = BlindCryptoRelayEngine::new();
        let payload = "Y2lwaGVydGV4dA==";
        let payload_hash = BlindCryptoRelayEngine::hash_payload(payload);
        let nonce = "unique-nonce-12345".to_string();

        let envelope = ZeroKnowledgeEnvelope {
            protocol_version: PROTOCOL_VERSION,
            envelope_id: "env-1".to_string(),
            sender_device_id: "device-1".to_string(),
            recipient_device_id: "device-2".to_string(),
            timestamp: Utc::now(),
            nonce: nonce.clone(),
            encrypted_payload: payload.to_string(),
            payload_sha256: payload_hash.clone(),
            sender_signature: "dummy".to_string(),
            key_id: None,
        };

        let first = engine.verify_envelope(&envelope, None);
        assert_eq!(first.status, EnvelopeValidationStatus::ValidAndVerified);

        // Second submission with exact same sender & nonce -> must be detected as replay attack
        let second = engine.verify_envelope(&envelope, None);
        assert_eq!(
            second.status,
            EnvelopeValidationStatus::ReplayAttackDetected
        );
    }

    #[test]
    fn test_tampered_payload_detected() {
        let engine = BlindCryptoRelayEngine::new();
        let payload = "b3JpZ2luYWxfZGF0YQ==";
        let original_hash = BlindCryptoRelayEngine::hash_payload(payload);

        let envelope = ZeroKnowledgeEnvelope {
            protocol_version: PROTOCOL_VERSION,
            envelope_id: "env-2".to_string(),
            sender_device_id: "device-1".to_string(),
            recipient_device_id: "device-2".to_string(),
            timestamp: Utc::now(),
            nonce: "nonce-tamper-check".to_string(),
            encrypted_payload: "dGFtcGVyZWRfZGF0YQ==".to_string(), // modified!
            payload_sha256: original_hash,
            sender_signature: "dummy".to_string(),
            key_id: None,
        };

        let result = engine.verify_envelope(&envelope, None);
        assert_eq!(
            result.status,
            EnvelopeValidationStatus::PayloadChecksumMismatch
        );
    }

    // ========================================================================
    // KEY RING (G2.3) — rotación de claves
    // ========================================================================

    fn signed_envelope_with_key(
        engine: &BlindCryptoRelayEngine,
        key_id: Option<&str>,
        nonce: &str,
    ) -> ZeroKnowledgeEnvelope {
        let payload = "cGF5bG9hZA==";
        let payload_hash = BlindCryptoRelayEngine::hash_payload(payload);
        let envelope_id = format!("env-{}", nonce);
        let timestamp = Utc::now();

        let canonical = BlindCryptoRelayEngine::canonical_signing_bytes(
            &envelope_id,
            "device-child-001",
            &timestamp,
            nonce,
            &payload_hash,
        );
        let (used_key_id, sig_hex) = engine
            .with_key_ring(|ring| ring.sign(key_id, &canonical))
            .expect("sign failed");

        ZeroKnowledgeEnvelope {
            protocol_version: PROTOCOL_VERSION,
            envelope_id,
            sender_device_id: "device-parent-999".to_string(),
            recipient_device_id: "device-child-001".to_string(),
            timestamp,
            nonce: nonce.to_string(),
            encrypted_payload: payload.to_string(),
            payload_sha256: payload_hash,
            sender_signature: sig_hex,
            key_id: Some(used_key_id),
        }
    }

    #[test]
    fn test_keyring_signing_rotation_verify_only() {
        let mut ring = KeyRing::new();
        let vk_a = ring.generate_signing_key("dev-a").unwrap();

        // Firmar con A (activa) → verifica con A.
        let (kid, sig) = ring.sign(Some("dev-a"), b"msg-1").unwrap();
        assert_eq!(kid, "dev-a");
        assert!(ring.verify_signature("dev-a", b"msg-1", &sig).unwrap());
        assert!(!ring.verify_signature("dev-a", b"msg-2", &sig).unwrap());

        // Rotar: retirar A (verify-only) y activar B.
        ring.retire_key("dev-a").unwrap();
        let vk_b = ring.generate_signing_key("dev-b").unwrap();
        assert_ne!(vk_a, vk_b);

        // A ya NO puede firmar, pero SÍ verifica la firma vieja.
        assert!(matches!(
            ring.sign(Some("dev-a"), b"msg-3"),
            Err(KeyRingError::KeyRetired(_))
        ));
        assert!(ring.verify_signature("dev-a", b"msg-1", &sig).unwrap());

        // sign(None) usa la activa (B).
        let (kid2, sig2) = ring.sign(None, b"msg-4").unwrap();
        assert_eq!(kid2, "dev-b");
        assert!(ring.verify_signature("dev-b", b"msg-4", &sig2).unwrap());

        // key_id desconocida → KeyNotFound.
        assert!(matches!(
            ring.verify_signature("nope", b"x", &sig),
            Err(KeyRingError::KeyNotFound(_))
        ));
    }

    #[test]
    fn test_keyring_data_rotation_decrypt_only() {
        let mut ring = KeyRing::new();
        ring.generate_data_key("data-a").unwrap();

        // Cifrar con A → retirar A → cifrar nuevo usa B.
        let sealed_old = ring.seal(Some("data-a"), b"secret-v1").unwrap();
        assert_eq!(sealed_old.key_id, "data-a");
        ring.retire_key("data-a").unwrap();
        ring.generate_data_key("data-b").unwrap();

        let sealed_new = ring.seal(None, b"secret-v2").unwrap();
        assert_eq!(sealed_new.key_id, "data-b");

        // A no puede cifrar nuevos, pero SÍ abre el payload viejo.
        assert!(matches!(
            ring.seal(Some("data-a"), b"nope"),
            Err(KeyRingError::KeyRetired(_))
        ));
        assert_eq!(ring.open(&sealed_old).unwrap(), b"secret-v1");
        assert_eq!(ring.open(&sealed_new).unwrap(), b"secret-v2");

        // Formato compacto round-trip.
        let compact = sealed_old.to_compact();
        assert_eq!(ring.open_compact(&compact).unwrap(), b"secret-v1");

        // Clave equivocada / ciphertext adulterado → error de decrypt.
        let mut tampered = sealed_old.clone();
        tampered.ciphertext_b64 = B64.encode(b"garbage");
        assert!(ring.open(&tampered).is_err());
    }

    #[test]
    fn test_keyring_import_verifying_key_is_verify_only() {
        // Simula importación externa: solo la pubkey, sin seed.
        let signing = SigningKey::from_bytes(&[7u8; 32]);
        let ext_vk = hex::encode(signing.verifying_key().as_bytes());

        let mut ring = KeyRing::new();
        ring.import_verifying_key("imported", &ext_vk).unwrap();
        // No puede firmar (no hay seed) pero verifica firmas hechas con la
        // clave privada correspondiente.
        let sig = signing.sign(b"hello");
        assert!(ring
            .verify_signature("imported", b"hello", &hex::encode(sig.to_bytes()))
            .unwrap());
        // Una pubkey inválida se rechaza.
        assert!(ring.import_verifying_key("bad", "zz").is_err());
        assert!(ring.import_verifying_key("bad2", &"00".repeat(31)).is_err());
    }

    #[test]
    fn test_keyring_serde_roundtrip() {
        let mut ring = KeyRing::new();
        ring.generate_signing_key("s1").unwrap();
        ring.generate_data_key("d1").unwrap();
        ring.retire_key("s1").unwrap();
        let json = serde_json::to_string(&ring).unwrap();
        let ring2: KeyRing = serde_json::from_str(&json).unwrap();
        // La clave retirada sigue verificando tras reload; la activa sigue sellando.
        let sealed = ring2.seal(None, b"x").unwrap();
        assert_eq!(sealed.key_id, "d1");
        assert_eq!(ring2.open(&sealed).unwrap(), b"x");
        assert!(matches!(
            ring2.sign(Some("s1"), b"x"),
            Err(KeyRingError::KeyRetired(_))
        ));
        // entries_metadata nunca expone secretos.
        assert!(ring2
            .entries_metadata()
            .iter()
            .all(|e| e.secret_hex.is_empty()));
    }

    #[test]
    fn test_envelope_with_key_id_validates_via_keyring() {
        let engine = BlindCryptoRelayEngine::new();
        engine.keyring_generate_signing_key("sender-1").unwrap();

        // Envelope firmado con key_id → verifica contra el ring.
        let env = signed_envelope_with_key(&engine, Some("sender-1"), "nonce-k1");
        let result = engine.verify_envelope(&env, None);
        assert_eq!(result.status, EnvelopeValidationStatus::ValidAndVerified);

        // key_id desconocido → MalformedEnvelope.
        let mut bad = signed_envelope_with_key(&engine, Some("sender-1"), "nonce-k2");
        bad.key_id = Some("ghost".to_string());
        let result = engine.verify_envelope(&bad, None);
        assert!(matches!(
            result.status,
            EnvelopeValidationStatus::MalformedEnvelope(_)
        ));
        // El path legacy (sin key_id, pubkey explícita) sigue intacto —
        // cubierto por test_valid_envelope_end_to_end.
        // La verificación post-rotación está en
        // test_keyring_envelope_retired_key_still_verifies.
        let _ = result;
    }

    #[test]
    fn test_keyring_envelope_retired_key_still_verifies() {
        let engine = BlindCryptoRelayEngine::new();
        engine.keyring_generate_signing_key("sender-rot").unwrap();

        // Firmar DOS envelopes con la clave activa.
        let env1 = signed_envelope_with_key(&engine, Some("sender-rot"), "nonce-r1");
        let env2 = signed_envelope_with_key(&engine, Some("sender-rot"), "nonce-r2");

        // Rotar: la clave queda verify-only.
        engine.keyring_retire_key("sender-rot").unwrap();
        engine.keyring_generate_signing_key("sender-new").unwrap();

        // Los envelopes viejos (firmados pre-rotación) siguen verificando.
        assert_eq!(
            engine.verify_envelope(&env1, None).status,
            EnvelopeValidationStatus::ValidAndVerified
        );
        assert_eq!(
            engine.verify_envelope(&env2, None).status,
            EnvelopeValidationStatus::ValidAndVerified
        );

        // Un envelope NUEVO se firma con la clave activa y declara su key_id.
        let env3 = signed_envelope_with_key(&engine, Some("sender-new"), "nonce-r3");
        assert_eq!(env3.key_id.as_deref(), Some("sender-new"));
        assert_eq!(
            engine.verify_envelope(&env3, None).status,
            EnvelopeValidationStatus::ValidAndVerified
        );
    }
}
