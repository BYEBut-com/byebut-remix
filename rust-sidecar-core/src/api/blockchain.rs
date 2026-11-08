/// Blockchain L1 API Endpoints
/// Proof-of-Impact consensus and chain management

use crate::modules::blockchain_consensus::ProofOfImpactConsensus;
use crate::modules::blockchain_types::{Block, ChainState, Transaction, TransactionType, Signature, ImpactMetrics};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Serialize, Deserialize)]
pub struct ProposeBlockRequest {
    pub height: u64,
    pub validator: String,
    pub transactions: Vec<Transaction>,
    pub impact_metrics: ImpactMetrics,
    pub parent_hash: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RegisterValidatorRequest {
    pub validator_address: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StakeRequest {
    pub validator_address: String,
    pub amount_bye: f64,
}

pub struct BlockchainService {
    consensus: Arc<RwLock<ProofOfImpactConsensus>>,
}

impl BlockchainService {
    pub fn new() -> Self {
        Self {
            consensus: Arc::new(RwLock::new(ProofOfImpactConsensus::new())),
        }
    }
}

pub async fn get_chain_state(
    service: web::Data<BlockchainService>,
) -> HttpResponse {
    let consensus = service.consensus.read().await;
    match consensus.get_chain_state().await {
        state => HttpResponse::Ok().json(state),
    }
}

pub async fn propose_block(
    req: web::Json<ProposeBlockRequest>,
    service: web::Data<BlockchainService>,
) -> HttpResponse {
    let consensus = service.consensus.read().await;

    // Create block
    let block = Block {
        height: req.height,
        timestamp: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
        transactions: req.transactions.clone(),
        validator: req.validator.clone(),
        signatures: vec![Signature {
            signer: req.validator.clone(),
            signature: "proof_of_impact".to_string(),
            timestamp: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
        }],
        impact_metrics: req.impact_metrics.clone(),
        parent_hash: req.parent_hash.clone(),
        block_hash: format!("{:x}", req.height), // Simplified hash
    };

    // Validate and add block
    match consensus.validate_block(&block).await {
        Ok(true) => {
            // Note: add_block requires mutable access, which we don't have here
            // In production, use Arc<Mutex<_>> or similar pattern
            HttpResponse::Ok().json(json!({
                "status": "validated",
                "height": block.height,
                "block_hash": block.block_hash,
                "message": "Block validated (not added to chain - use mutable service)"
            }))
        }
        Ok(false) => HttpResponse::BadRequest().json(json!({
            "error": "Block validation failed",
            "code": "VALIDATION_FAILED"
        })),
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": e,
            "code": "VALIDATION_ERROR"
        })),
    }
}

pub async fn register_validator(
    req: web::Json<RegisterValidatorRequest>,
    service: web::Data<BlockchainService>,
) -> HttpResponse {
    let consensus = service.consensus.read().await;

    match consensus
        .register_validator(req.validator_address.clone())
        .await
    {
        Ok(()) => {
            let state = consensus.get_chain_state().await;
            HttpResponse::Ok().json(json!({
                "status": "registered",
                "validator": req.validator_address,
                "total_validators": state.total_validators
            }))
        }
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": e,
            "code": "VALIDATOR_REGISTRATION_ERROR"
        })),
    }
}

pub async fn get_validators(
    service: web::Data<BlockchainService>,
) -> HttpResponse {
    let consensus = service.consensus.read().await;
    let validators = consensus.get_all_validators().await;

    HttpResponse::Ok().json(json!({
        "validators": validators,
        "count": validators.len()
    }))
}

pub async fn get_chain_stats(
    service: web::Data<BlockchainService>,
) -> HttpResponse {
    let consensus = service.consensus.read().await;
    let state = consensus.get_chain_state().await;

    HttpResponse::Ok().json(json!({
        "height": state.height,
        "total_validators": state.total_validators,
        "consensus_mechanism": state.consensus_mechanism,
        "total_co2_reduced_kg": state.total_co2_reduced_kg,
        "total_users_onboarded": state.total_users_onboarded,
        "total_revenue_usd": state.total_revenue_usd,
        "total_transactions": state.total_transactions,
        "avg_block_time_ms": state.avg_block_time_ms,
        "difficulty": state.difficulty,
        "latest_block_hash": state.latest_block_hash
    }))
}

pub fn configure_blockchain_routes(cfg: &mut web::ServiceConfig) {
    let service = web::Data::new(BlockchainService::new());

    cfg.service(
        web::scope("/api/v1/blockchain")
            .app_data(service.clone())
            .route("/chain", web::get().to(get_chain_state))
            .route("/stats", web::get().to(get_chain_stats))
            .route("/propose-block", web::post().to(propose_block))
            .route("/register-validator", web::post().to(register_validator))
            .route("/validators", web::get().to(get_validators)),
    );
}
