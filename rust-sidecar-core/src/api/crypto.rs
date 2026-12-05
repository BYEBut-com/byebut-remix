//! Crypto Envelope & KeyRing API en `rust-sidecar-core` (:8091).
//!
//! Expone el superpoder Crypto Envelope sin depender del monolito :8080.
//! Regla de seguridad: `/keyring` NUNCA devuelve `secret_hex` en la respuesta
//! HTTP — solo metadatos públicos y claves de verificación.

use crate::modules::crypto_envelope::{
    BlindCryptoRelayEngine, KeyKind, KeyRingEntry, KeyRingError, KeyState, ZeroKnowledgeEnvelope,
};
use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::{Arc, OnceLock};

#[derive(Debug, Serialize)]
pub struct PublicKeyRingEntry {
    pub key_id: String,
    pub kind: KeyKind,
    pub state: KeyState,
    pub verifying_key_hex: String,
    pub created_at: DateTime<Utc>,
    pub retired_at: Option<DateTime<Utc>>,
}

impl From<KeyRingEntry> for PublicKeyRingEntry {
    fn from(e: KeyRingEntry) -> Self {
        Self {
            key_id: e.key_id,
            kind: e.kind,
            state: e.state,
            verifying_key_hex: e.verifying_key_hex,
            created_at: e.created_at,
            retired_at: e.retired_at,
        }
    }
}

pub fn shared_crypto_engine() -> &'static Arc<BlindCryptoRelayEngine> {
    static ENGINE: OnceLock<Arc<BlindCryptoRelayEngine>> = OnceLock::new();
    ENGINE.get_or_init(|| Arc::new(BlindCryptoRelayEngine::new()))
}

#[derive(Debug, Deserialize)]
pub struct VerifyEnvelopeRequest {
    pub envelope: ZeroKnowledgeEnvelope,
    pub sender_public_key_hex: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateSigningKeyRequest {
    pub key_id: String,
}

#[derive(Debug, Deserialize)]
pub struct ImportVerifyingKeyRequest {
    pub key_id: String,
    pub verifying_key_hex: String,
}

pub async fn crypto_status() -> impl Responder {
    let entries = shared_crypto_engine().key_ring_entries();
    let active = entries
        .iter()
        .filter(|e| e.state == KeyState::Active)
        .count();
    let retired = entries
        .iter()
        .filter(|e| e.state == KeyState::Retired)
        .count();
    HttpResponse::Ok().json(json!({
        "status": "ready",
        "algorithms": ["Ed25519", "AES-256-GCM", "SHA-256"],
        "keys_total": entries.len(),
        "keys_active": active,
        "keys_retired": retired,
        "timestamp": Utc::now().to_rfc3339(),
    }))
}

pub async fn verify_envelope(body: web::Json<VerifyEnvelopeRequest>) -> impl Responder {
    let result = shared_crypto_engine()
        .verify_envelope(&body.envelope, body.sender_public_key_hex.as_deref());
    HttpResponse::Ok().json(result)
}

pub async fn keyring_list() -> impl Responder {
    let entries: Vec<PublicKeyRingEntry> = shared_crypto_engine()
        .key_ring_entries()
        .into_iter()
        .map(PublicKeyRingEntry::from)
        .collect();
    HttpResponse::Ok().json(json!({
        "count": entries.len(),
        "entries": entries,
    }))
}

pub async fn keyring_generate_signing_key(
    body: web::Json<GenerateSigningKeyRequest>,
) -> impl Responder {
    if body.key_id.trim().is_empty() {
        return HttpResponse::BadRequest().json(json!({"error": "key_id_required"}));
    }
    match shared_crypto_engine().keyring_generate_signing_key(body.key_id.trim()) {
        Ok(verifying_key_hex) => HttpResponse::Ok().json(json!({
            "key_id": body.key_id.trim(),
            "verifying_key_hex": verifying_key_hex,
            "state": "active",
        })),
        Err(e) => keyring_error(e),
    }
}

pub async fn keyring_import_verifying_key(
    body: web::Json<ImportVerifyingKeyRequest>,
) -> impl Responder {
    match shared_crypto_engine()
        .keyring_import_verifying_key(body.key_id.trim(), body.verifying_key_hex.trim())
    {
        Ok(()) => HttpResponse::Ok().json(json!({
            "key_id": body.key_id.trim(),
            "state": "verify_only",
        })),
        Err(e) => keyring_error(e),
    }
}

pub async fn keyring_retire_key(path: web::Path<String>) -> impl Responder {
    let key_id = path.into_inner();
    match shared_crypto_engine().keyring_retire_key(&key_id) {
        Ok(()) => HttpResponse::Ok().json(json!({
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
    HttpResponse::build(status).json(json!({ "error": e.to_string() }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/crypto")
            .route("/status", web::get().to(crypto_status))
            .route("/verify-envelope", web::post().to(verify_envelope))
            .route("/keyring", web::get().to(keyring_list))
            .route("/keyring/status", web::get().to(crypto_status))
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
            ),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn keyring_endpoints_never_expose_secret_hex() {
        let app = test::init_service(App::new().configure(configure)).await;
        let gen = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/crypto/keyring/signing-keys/generate")
                .set_json(json!({ "key_id": "core-test-key-1" }))
                .to_request(),
        )
        .await;
        assert_eq!(gen.status(), StatusCode::OK);

        let list = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/crypto/keyring")
                .to_request(),
        )
        .await;
        assert_eq!(list.status(), StatusCode::OK);
        let body = test::read_body(list).await;
        let text = String::from_utf8_lossy(&body);
        assert!(!text.contains("secret_hex"));
        assert!(text.contains("core-test-key-1"));
    }
}
