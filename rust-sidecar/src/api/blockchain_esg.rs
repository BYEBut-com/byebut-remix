//! Blockchain ESG On-Chain API — wires previously orphaned modules to HTTP:
//! `EsgOnchain`, `CarbonCreditsEngine`, `ImpactVerificationEngine`, `ZkProvingSystem`.
//!
//! Mounted under `/api/v1/esg-onchain` in `main.rs`.
//!
//! ## Honesty note
//!
//! `ZkProvingSystem` proof generation is **simulated** (placeholder bytes pending
//! halo2/bellman/libsnark integration). All `/zk/*` proof endpoints return
//! `"simulated": true` explicitly — do NOT present them as production ZK proofs.
//! Everything else (ESG report hashes, Merkle proofs, carbon credits, impact
//! verification) uses real SHA-256/HMAC logic against `StateDb`.

use crate::modules::blockchain::{
    carbon_credits::{CarbonCreditsEngine, CarbonStandard},
    esg_onchain::{EsgOnchain, EsgReport},
    impact_proof::BlockImpactProof,
    impact_verification::ImpactVerificationEngine,
    state_db::StateDb,
    zk_proving_system::{StateTransition, ZkCircuit, ZkProvingSystem},
};
use crate::modules::esg_reporting_engine::ReportStandard;
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use tracing::{info, warn};

/// Shared state for the ESG on-chain API surface.
pub struct BlockchainEsgState {
    pub esg_onchain: Arc<EsgOnchain>,
    pub carbon_engine: Arc<CarbonCreditsEngine>,
    pub impact_engine: Arc<tokio::sync::Mutex<ImpactVerificationEngine>>,
    pub zk_system: Arc<tokio::sync::Mutex<ZkProvingSystem>>,
    pub state_db: Arc<StateDb>,
}

// ─── Helpers ────────────────────────────────────────────────────────────

fn parse_carbon_standard(s: &str) -> CarbonStandard {
    match s.to_lowercase().as_str() {
        "verra" | "verra_vcs" | "vcs" => CarbonStandard::VerraVcs,
        "gold" | "gold_standard" | "gs" => CarbonStandard::GoldStandard,
        "cdm" => CarbonStandard::Cdm,
        other => CarbonStandard::Custom(other.to_string()),
    }
}

fn parse_report_standard(s: &str) -> Option<ReportStandard> {
    match s.to_lowercase().as_str() {
        "gri305" | "gri" | "gri_305" => Some(ReportStandard::Gri305),
        "sasb" => Some(ReportStandard::SasbSoftware),
        "tcfd" => Some(ReportStandard::TcfdClimate),
        "esrs" | "esrs_e1" => Some(ReportStandard::EsrsE1),
        "consolidated" => Some(ReportStandard::Consolidated),
        _ => None,
    }
}

fn hash_hex(hash: &[u8; 32]) -> String {
    hash.iter().map(|b| format!("{:02x}", b)).collect()
}

fn db_err(e: anyhow::Error) -> HttpResponse {
    HttpResponse::InternalServerError().json(serde_json::json!({
        "error": "state_db_error",
        "message": e.to_string(),
    }))
}

// ─── ESG Reports ────────────────────────────────────────────────────────

/// POST /report — publish an ESG report on-chain (SHA-256 hash + persistence).
#[actix_web::post("/report")]
async fn publish_report(
    state: web::Data<Arc<BlockchainEsgState>>,
    report: web::Json<EsgReport>,
) -> impl Responder {
    let report = report.into_inner();
    let report_id = report.report_id().to_string();
    let standard = format!("{:?}", report.standard());
    match state.esg_onchain.publish_esg_report(report) {
        Ok(hash) => {
            info!(report_id, standard, "ESG report published on-chain");
            HttpResponse::Ok().json(serde_json::json!({
                "report_id": report_id,
                "standard": standard,
                "report_hash": hash_hex(&hash),
                "published": true,
            }))
        }
        Err(e) => db_err(e),
    }
}

/// GET /reports/{entity_id} — list on-chain ESG reports for an entity.
#[actix_web::get("/reports/{entity_id}")]
async fn get_reports(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    let entity_id = path.into_inner();
    match state.esg_onchain.get_esg_reports_by_entity(&entity_id) {
        Ok(reports) => HttpResponse::Ok().json(serde_json::json!({
            "entity_id": entity_id,
            "count": reports.len(),
            "reports": reports,
        })),
        Err(e) => db_err(e),
    }
}

/// GET /compliance/{entity_id}/{standard} — compliance score for entity+standard.
#[actix_web::get("/compliance/{entity_id}/{standard}")]
async fn get_compliance(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<(String, String)>,
) -> impl Responder {
    let (entity_id, standard_str) = path.into_inner();
    let Some(standard) = parse_report_standard(&standard_str) else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "unknown_standard",
            "message": format!("Unknown ESG standard '{}'. Valid: gri305, sasb, tcfd, esrs, consolidated", standard_str),
        }));
    };
    match state.esg_onchain.verify_esg_compliance(&entity_id, standard) {
        Ok(score) => HttpResponse::Ok().json(serde_json::json!({
            "entity_id": entity_id,
            "standard": standard_str,
            "compliance_score": score,
        })),
        Err(e) => db_err(e),
    }
}

/// GET /merkle-proof/{report_id} — generate Merkle proof for an ESG report.
#[actix_web::get("/merkle-proof/{report_id}")]
async fn get_merkle_proof(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    match state.esg_onchain.generate_merkle_proof(&path.into_inner()) {
        Ok(proof) => HttpResponse::Ok().json(proof),
        Err(e) => {
            if let Some(crate::modules::blockchain::esg_onchain::EsgOnchainError::NotFound(msg)) =
                e.downcast_ref::<crate::modules::blockchain::esg_onchain::EsgOnchainError>()
            {
                HttpResponse::NotFound().json(serde_json::json!({
                    "error": "report_not_found",
                    "message": msg,
                }))
            } else {
                db_err(e)
            }
        }
    }
}

// ─── Carbon Credits ─────────────────────────────────────────────────────

#[derive(Deserialize)]
struct MintCreditRequest {
    standard: String,
    amount_tonnes: f64,
    project_id: String,
    verifier_id: String,
    owner_address: String,
}

/// POST /carbon/mint — mint a carbon credit (real StateDb persistence).
#[actix_web::post("/carbon/mint")]
async fn mint_credit(
    state: web::Data<Arc<BlockchainEsgState>>,
    req: web::Json<MintCreditRequest>,
) -> impl Responder {
    let standard = parse_carbon_standard(&req.standard);
    match state.carbon_engine.mint_carbon_credit(
        standard,
        req.amount_tonnes,
        &req.project_id,
        &req.verifier_id,
        &req.owner_address,
    ) {
        Ok(credit) => HttpResponse::Ok().json(credit),
        Err(e) => {
            warn!("carbon mint failed: {}", e);
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "mint_failed",
                "message": e.to_string(),
            }))
        }
    }
}

#[derive(Deserialize)]
struct TransferCreditRequest {
    credit_id: String,
    from_address: String,
    to_address: String,
}

/// POST /carbon/transfer — transfer a carbon credit between addresses.
#[actix_web::post("/carbon/transfer")]
async fn transfer_credit(
    state: web::Data<Arc<BlockchainEsgState>>,
    req: web::Json<TransferCreditRequest>,
) -> impl Responder {
    match state.carbon_engine.transfer_carbon_credit(
        &req.credit_id,
        &req.from_address,
        &req.to_address,
    ) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "credit_id": req.credit_id,
            "transferred": true,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "transfer_failed",
            "message": e.to_string(),
        })),
    }
}

#[derive(Deserialize)]
struct RetireCreditRequest {
    credit_id: String,
    owner_address: String,
    reason: String,
}

/// POST /carbon/retire — retire (offset) a carbon credit.
#[actix_web::post("/carbon/retire")]
async fn retire_credit(
    state: web::Data<Arc<BlockchainEsgState>>,
    req: web::Json<RetireCreditRequest>,
) -> impl Responder {
    match state.carbon_engine.retire_carbon_credit(
        &req.credit_id,
        &req.owner_address,
        &req.reason,
    ) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "credit_id": req.credit_id,
            "retired": true,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "retire_failed",
            "message": e.to_string(),
        })),
    }
}

/// GET /carbon/credit/{credit_id} — fetch a single carbon credit.
#[actix_web::get("/carbon/credit/{credit_id}")]
async fn get_credit(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    match state.carbon_engine.get_carbon_credit(&path.into_inner()) {
        Ok(Some(credit)) => HttpResponse::Ok().json(credit),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "credit_not_found",
        })),
        Err(e) => db_err(e),
    }
}

/// GET /carbon/owner/{owner_address} — list credits owned by an address.
#[actix_web::get("/carbon/owner/{owner_address}")]
async fn get_credits_by_owner(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    let owner_address = path.into_inner();
    match state.carbon_engine.get_carbon_credits_by_owner(&owner_address) {
        Ok(credits) => HttpResponse::Ok().json(serde_json::json!({
            "owner_address": owner_address,
            "count": credits.len(),
            "credits": credits,
        })),
        Err(e) => db_err(e),
    }
}

/// GET /carbon/standard/{standard} — total valid tonnes by standard.
#[actix_web::get("/carbon/standard/{standard}")]
async fn get_total_by_standard(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    let standard_str = path.into_inner();
    let standard = parse_carbon_standard(&standard_str);
    match state.carbon_engine.get_total_credits_by_standard(standard) {
        Ok(total) => HttpResponse::Ok().json(serde_json::json!({
            "standard": standard_str,
            "total_tonnes_co2e": total,
        })),
        Err(e) => db_err(e),
    }
}

// ─── Impact Verification ────────────────────────────────────────────────

#[derive(Deserialize)]
struct VerifyImpactRequest {
    proof: BlockImpactProof,
    verifier_id: String,
}

/// POST /impact/verify — verify a BlockImpactProof (merkle + anti-sybil + signature).
#[actix_web::post("/impact/verify")]
async fn verify_impact(
    state: web::Data<Arc<BlockchainEsgState>>,
    req: web::Json<VerifyImpactRequest>,
) -> impl Responder {
    let mut engine = state.impact_engine.lock().await;
    match engine.verify_impact_proof(&req.proof, &req.verifier_id) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "verification_failed",
            "message": e.to_string(),
        })),
    }
}

/// GET /impact/verifiers — list registered verifiers and reputations.
#[actix_web::get("/impact/verifiers")]
async fn list_verifiers(
    state: web::Data<Arc<BlockchainEsgState>>,
) -> impl Responder {
    let engine = state.impact_engine.lock().await;
    let verifiers: Vec<_> = engine.get_all_verifiers().into_iter().cloned().collect();
    HttpResponse::Ok().json(serde_json::json!({
        "count": verifiers.len(),
        "verifiers": verifiers,
    }))
}

// ─── ZK Proving (SIMULATED proofs — see module docs) ────────────────────

/// GET /zk/stats — ZK system statistics.
#[actix_web::get("/zk/stats")]
async fn zk_stats(
    state: web::Data<Arc<BlockchainEsgState>>,
) -> impl Responder {
    let system = state.zk_system.lock().await;
    HttpResponse::Ok().json(system.get_stats())
}

/// GET /zk/circuits — list registered ZK circuits.
#[actix_web::get("/zk/circuits")]
async fn zk_circuits(
    state: web::Data<Arc<BlockchainEsgState>>,
) -> impl Responder {
    let system = state.zk_system.lock().await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": system.list_circuits().len(),
        "circuits": system.list_circuits(),
    }))
}

/// POST /zk/circuits — register a ZK circuit.
#[actix_web::post("/zk/circuits")]
async fn zk_register_circuit(
    state: web::Data<Arc<BlockchainEsgState>>,
    circuit: web::Json<ZkCircuit>,
) -> impl Responder {
    let mut system = state.zk_system.lock().await;
    match system.register_circuit(circuit.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "registered": true,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "register_failed",
            "message": e.to_string(),
        })),
    }
}

#[derive(Deserialize)]
struct ProveRequest {
    circuit_id: String,
    transition: StateTransition,
}

/// POST /zk/prove/snark — generate a proof (sigma protocol Schnorr real).
#[actix_web::post("/zk/prove/snark")]
async fn zk_prove_snark(
    state: web::Data<Arc<BlockchainEsgState>>,
    req: web::Json<ProveRequest>,
) -> impl Responder {
    let mut system = state.zk_system.lock().await;
    match system
        .generate_snark_proof(&req.circuit_id, req.transition.clone())
        .await
    {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "result": result,
            "simulated": false,
            "zk_protocol": "schnorr-sigma-ristretto255",
            "note": "Real sigma protocol (Schnorr ZK proof-of-knowledge, Fiat-Shamir). NOT a SNARK/STARK — no arithmetic circuit constraints exist.",
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "prove_failed",
            "message": e.to_string(),
        })),
    }
}

/// POST /zk/verify/{proof_id} — verify a stored proof (real sigma verification).
#[actix_web::post("/zk/verify/{proof_id}")]
async fn zk_verify_proof(
    state: web::Data<Arc<BlockchainEsgState>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut system = state.zk_system.lock().await;
    match system.verify_proof(&path.into_inner()).await {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "result": result,
            "simulated": false,
            "zk_protocol": "schnorr-sigma-ristretto255",
            "note": "Real sigma verification — forged/tampered proofs are rejected",
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "verify_failed",
            "message": e.to_string(),
        })),
    }
}

// ─── Router configuration ───────────────────────────────────────────────

/// Register all ESG on-chain routes under the scope they're mounted in.
pub fn configure_blockchain_esg_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(publish_report)
        .service(get_reports)
        .service(get_compliance)
        .service(get_merkle_proof)
        .service(mint_credit)
        .service(transfer_credit)
        .service(retire_credit)
        .service(get_credit)
        .service(get_credits_by_owner)
        .service(get_total_by_standard)
        .service(verify_impact)
        .service(list_verifiers)
        .service(zk_stats)
        .service(zk_circuits)
        .service(zk_register_circuit)
        .service(zk_prove_snark)
        .service(zk_verify_proof);
}
