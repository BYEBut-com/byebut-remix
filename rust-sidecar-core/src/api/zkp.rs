use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use swarm_harness::{ZkpGate, ZkpProof};

#[derive(Debug, Deserialize)]
pub struct VerifyProofRequest {
    pub proof: ZkpProof,
}

#[derive(Debug, Serialize)]
pub struct VerifyProofResponse {
    pub verified: bool,
    pub scope: String,
    pub proof_hash: String,
}

fn verification_scope() -> String {
    "proof_of_knowledge_only_no_policy_or_authorization".to_string()
}

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: String,
    pub module: String,
    pub version: String,
}

/// POST /api/v1/zkp/verify
pub async fn verify_proof(req: web::Json<VerifyProofRequest>) -> impl Responder {
    let is_valid = ZkpGate::verify_proof(&req.proof);
    HttpResponse::Ok().json(VerifyProofResponse {
        verified: is_valid,
        scope: verification_scope(),
        proof_hash: req.proof.proof_hash.clone(),
    })
}

/// GET /api/v1/zkp/health
pub async fn health() -> impl Responder {
    HttpResponse::Ok().json(HealthResponse {
        status: "ok".to_string(),
        module: "zkp-gate".to_string(),
        version: "1.0.0".to_string(),
    })
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/zkp")
            .route("/verify", web::post().to(verify_proof))
            .route("/health", web::get().to(health)),
    );
}

#[cfg(test)]
mod tests {
    use super::verification_scope;

    #[test]
    fn proof_verification_never_claims_to_authorize_dispatch() {
        assert_eq!(
            verification_scope(),
            "proof_of_knowledge_only_no_policy_or_authorization"
        );
    }
}
