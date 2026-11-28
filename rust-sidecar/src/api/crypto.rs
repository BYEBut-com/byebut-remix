//! Zero-Knowledge Crypto Envelope REST API endpoints
//!
//! Handles envelope validation and blind relay routing token generation.
//! Incluye gestión del KeyRing (G2.3 — rotación de claves de envelope).

use crate::modules::crypto_envelope::{
    BlindCryptoRelayEngine, KeyRingEntry, KeyRingError, ZeroKnowledgeEnvelope,
};
use actix_web::{web, HttpResponse, Responder, Scope};
use serde::Deserialize;
use std::sync::Mutex;

#[derive(Debug, Deserialize)]
pub struct VerifyEnvelopeRequest {
    pub envelope: ZeroKnowledgeEnvelope,
    pub sender_public_key_hex: Option<String>,
}

// ---- KeyRing management (G2.3) -------------------------------------------

#[derive(Debug, Deserialize)]
pub struct GenerateSigningKeyRequest {
    pub key_id: String,
}

#[derive(Debug, Deserialize)]
pub struct ImportVerifyingKeyRequest {
    pub key_id: String,
    pub verifying_key_hex: String,
}

pub struct CryptoRelayState {
    pub engine: Mutex<BlindCryptoRelayEngine>,
}

impl Default for CryptoRelayState {
    fn default() -> Self {
        Self {
            engine: Mutex::new(BlindCryptoRelayEngine::new()),
        }
    }
}

pub async fn verify_envelope(
    state: web::Data<CryptoRelayState>,
    req: web::Json<VerifyEnvelopeRequest>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let result = engine.verify_envelope(&req.envelope, req.sender_public_key_hex.as_deref());

    HttpResponse::Ok().json(result)
}

/// Lista las entradas del key ring (metadatos públicos, sin secretos).
pub async fn keyring_list(state: web::Data<CryptoRelayState>) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let entries: Vec<KeyRingEntry> = engine.key_ring_entries();
    HttpResponse::Ok().json(entries)
}

/// Genera un nuevo par Ed25519 y lo registra como `key_id` (estado Active).
/// Devuelve la clave pública hex para distribuir a los verificadores.
pub async fn keyring_generate_signing_key(
    state: web::Data<CryptoRelayState>,
    req: web::Json<GenerateSigningKeyRequest>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    match engine.keyring_generate_signing_key(&req.key_id) {
        Ok(verifying_key_hex) => HttpResponse::Ok().json(serde_json::json!({
            "key_id": req.key_id,
            "verifying_key_hex": verifying_key_hex,
        })),
        Err(e) => keyring_error(e),
    }
}

/// Importa una clave pública Ed25519 como entrada verify-only (sin seed).
pub async fn keyring_import_verifying_key(
    state: web::Data<CryptoRelayState>,
    req: web::Json<ImportVerifyingKeyRequest>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    match engine.keyring_import_verifying_key(&req.key_id, &req.verifying_key_hex) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "key_id": req.key_id,
            "state": "verify_only",
        })),
        Err(e) => keyring_error(e),
    }
}

/// Retira una clave: pasa a verify-only/decrypt-only. Nunca se borra.
pub async fn keyring_retire_key(
    state: web::Data<CryptoRelayState>,
    path: web::Path<String>,
) -> impl Responder {
    let key_id = path.into_inner();
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    match engine.keyring_retire_key(&key_id) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "key_id": key_id,
            "state": "retired",
        })),
        Err(e) => keyring_error(e),
    }
}

fn keyring_error(e: KeyRingError) -> HttpResponse {
    let status = match e {
        KeyRingError::KeyNotFound(_) => actix_web::http::StatusCode::NOT_FOUND,
        KeyRingError::DuplicateKeyId(_) => actix_web::http::StatusCode::CONFLICT,
        _ => actix_web::http::StatusCode::BAD_REQUEST,
    };
    HttpResponse::build(status).json(serde_json::json!({ "error": e.to_string() }))
}

pub fn crypto_routes() -> Scope {
    web::scope("/crypto")
        .route("/verify-envelope", web::post().to(verify_envelope))
        .route("/keyring", web::get().to(keyring_list))
        .route(
            "/keyring/signing-keys/generate",
            web::post().to(keyring_generate_signing_key),
        )
        .route(
            "/keyring/signing-keys/import",
            web::post().to(keyring_import_verifying_key),
        )
        .route(
            "/keyring/keys/{key_id}/retire",
            web::post().to(keyring_retire_key),
        )
}
