//! API de Salud Criptográfica (Pilar 3 - Radar B2B)
//!
//! Expone el endpoint B2B `/api/v1/predictions/crypto/health-score`
//! para consultar el índice de riesgo criptográfico y obsolescencia algorítmica.

use actix_web::{web, HttpResponse, Responder};
use serde::Serialize;
use std::env;

use crate::prediction_modules::crypto_health_engine::{CryptoHealthEngine, CryptoHealthScore};

#[derive(Debug, Serialize)]
pub struct CryptoHealthStatusResponse {
    pub status: String,
    pub module: String,
    pub version: String,
}

#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub message: String,
}

/// GET /api/v1/predictions/crypto/health-score
pub async fn get_crypto_health_score(
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let enabled = env::var("BYEBUT_CRYPTO_HEALTH_ENABLED")
        .unwrap_or_else(|_| "on".to_string())
        .to_lowercase();

    if enabled == "off" || enabled == "false" {
        return HttpResponse::ServiceUnavailable().json(ErrorResponse {
            error: "crypto_health_disabled".to_string(),
            message: "Crypto Health monitoring is currently disabled by operator policy"
                .to_string(),
        });
    }

    let engine = CryptoHealthEngine::new();
    let live = query
        .get("live")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);

    let score: CryptoHealthScore = if live {
        engine.compute_score_with_live_research().await
    } else {
        engine.compute_score()
    };

    HttpResponse::Ok().json(score)
}

/// GET /api/v1/predictions/crypto/health
pub async fn crypto_health_check() -> impl Responder {
    HttpResponse::Ok().json(CryptoHealthStatusResponse {
        status: "ok".to_string(),
        module: "crypto-health-radar".to_string(),
        version: "1.0.0".to_string(),
    })
}

pub fn configure_crypto_health(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/predictions/crypto")
            .route("/health-score", web::get().to(get_crypto_health_score))
            .route("/health", web::get().to(crypto_health_check)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_health_response_structure() {
        let resp = CryptoHealthStatusResponse {
            status: "ok".to_string(),
            module: "crypto-health-radar".to_string(),
            version: "1.0.0".to_string(),
        };
        assert_eq!(resp.status, "ok");
    }
}
