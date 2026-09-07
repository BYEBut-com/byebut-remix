//! Zero-Knowledge Crypto Envelope REST API endpoints
//!
//! Handles envelope validation and blind relay routing token generation.

use actix_web::{web, HttpResponse, Responder, Scope};
use crate::modules::crypto_envelope::{BlindCryptoRelayEngine, ZeroKnowledgeEnvelope};
use serde::Deserialize;
use std::sync::Mutex;

#[derive(Debug, Deserialize)]
pub struct VerifyEnvelopeRequest {
    pub envelope: ZeroKnowledgeEnvelope,
    pub sender_public_key_hex: Option<String>,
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
    let engine = state.engine.lock().unwrap();
    let result = engine.verify_envelope(
        &req.envelope,
        req.sender_public_key_hex.as_deref(),
    );

    HttpResponse::Ok().json(result)
}

pub fn crypto_routes() -> Scope {
    web::scope("/crypto")
        .route("/verify-envelope", web::post().to(verify_envelope))
}
