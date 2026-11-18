//! ZKP Relay Auth — Autenticación Zero-Knowledge para Blind Relay (Pilar 2)
//!
//! Permite que un cliente obtenga autorización de sesión para el Blind Relay
//! demostrando posesión de su clave/identidad mediante una prueba ZKP,
//! sin revelar jamás su identidad real ni credenciales en texto plano al servidor.

use actix_web::{web, HttpResponse, Responder};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use std::env;
use swarm_harness::{ZkpGate, ZkpProof};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ZkpRelayAuthRequest {
    pub proof: ZkpProof,
    pub session_nonce: String,
}

#[derive(Debug, Serialize)]
pub struct ZkpRelayAuthResponse {
    pub verified: bool,
    pub relay_token: String,
    pub expires_at: String,
    pub scope: String,
}

#[derive(Debug, Serialize)]
pub struct ZkpAuthErrorResponse {
    pub error: String,
    pub verified: bool,
}

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: String,
    pub module: String,
    pub version: String,
}

fn relay_scope() -> String {
    "blind_relay_ephemeral_session".to_string()
}

/// POST /api/v1/zkp/relay-auth
pub async fn authenticate_relay_session(
    req: web::Json<ZkpRelayAuthRequest>,
) -> impl Responder {
    let is_valid = ZkpGate::verify_proof(&req.proof);

    if !is_valid {
        return HttpResponse::Unauthorized().json(ZkpAuthErrorResponse {
            error: "invalid_zkp_proof".to_string(),
            verified: false,
        });
    }

    let ttl_secs = env::var("BYEBUT_ZKP_RELAY_TTL")
        .ok()
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(300);

    let expires_at = (Utc::now() + Duration::seconds(ttl_secs)).to_rfc3339();
    let relay_token = Uuid::new_v4().to_string();

    HttpResponse::Ok().json(ZkpRelayAuthResponse {
        verified: true,
        relay_token,
        expires_at,
        scope: relay_scope(),
    })
}

/// GET /api/v1/zkp/relay-auth/health
pub async fn relay_auth_health() -> impl Responder {
    HttpResponse::Ok().json(HealthResponse {
        status: "ok".to_string(),
        module: "zkp-relay-auth".to_string(),
        version: "1.0.0".to_string(),
    })
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/zkp/relay-auth")
            .route("", web::post().to(authenticate_relay_session))
            .route("/health", web::get().to(relay_auth_health)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_relay_scope_string() {
        assert_eq!(relay_scope(), "blind_relay_ephemeral_session");
    }
}
