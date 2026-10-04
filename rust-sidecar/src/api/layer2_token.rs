//! Layer 2 Token API - REST endpoints for $BYE token operations
//!
//! This module provides REST API endpoints for interacting with the Layer 2 token engine:
//! - Wallet creation and management
//! - Token transfers
//! - Staking operations
//! - Balance queries
//! - Merkle proof generation
//! - Bridge operations

use actix_web::{web, HttpResponse, Result, http::StatusCode};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};
use std::sync::Arc;

use crate::modules::layer2_token_engine::{
    Layer2TokenEngine, WalletAddress, SignedTransition, TransitionType, Layer2Error,
};

// ============================================================================
// REQUEST/RESPONSE SCHEMAS
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct CreateWalletRequest {
    pub user_id: Uuid,
}

#[derive(Debug, Serialize)]
pub struct CreateWalletResponse {
    pub address: String,
    pub user_id: Uuid,
    pub balance: u64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct GetBalanceRequest {
    pub address: String,
}

#[derive(Debug, Serialize)]
pub struct GetBalanceResponse {
    pub address: String,
    pub balance: u64,
    pub staked: u64,
    pub available: u64,
}

#[derive(Debug, Deserialize)]
pub struct TransferRequest {
    pub from_address: String,
    pub to_address: String,
    pub amount: u64,
}

#[derive(Debug, Serialize)]
pub struct TransferResponse {
    pub tx_id: String,
    pub from: String,
    pub to: String,
    pub amount: u64,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct StakeRequest {
    pub address: String,
    pub amount: u64,
}

#[derive(Debug, Serialize)]
pub struct StakeResponse {
    pub position_id: String,
    pub staked_amount: u64,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct MerkleRootResponse {
    pub root_hash: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct MerkleProofRequest {
    pub address: String,
}

#[derive(Debug, Serialize)]
pub struct MerkleProofResponse {
    pub address: String,
    pub proof: Vec<String>,
    pub root_hash: String,
}

#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub code: String,
}

// ============================================================================
// ERROR HANDLING
// ============================================================================

fn handle_layer2_error(err: Layer2Error) -> HttpResponse {
    let (status, code, message) = match err {
        Layer2Error::InvalidTransition(msg) => (400, "INVALID_TRANSITION", msg),
        Layer2Error::InsufficientBalance { required, available } => {
            (400, "INSUFFICIENT_BALANCE", 
             format!("Required: {}, Available: {}", required, available))
        }
        Layer2Error::InvalidSignature => (401, "INVALID_SIGNATURE", "Invalid signature".to_string()),
        Layer2Error::MerkleProofFailed => (400, "MERKLE_PROOF_FAILED", "Merkle proof verification failed".to_string()),
        Layer2Error::WalletNotFound(addr) => (404, "WALLET_NOT_FOUND", format!("Wallet not found: {}", addr)),
        Layer2Error::TreasuryConstraint(msg) => (403, "TREASURY_CONSTRAINT", msg),
        Layer2Error::BridgeSyncFailed(msg) => (500, "BRIDGE_SYNC_FAILED", msg),
        Layer2Error::CryptoError(msg) => (500, "CRYPTO_ERROR", msg),
        Layer2Error::SerializationError(msg) => (500, "SERIALIZATION_ERROR", msg),
    };
    
    HttpResponse::build(StatusCode::from_u16(status).unwrap()).json(ErrorResponse {
        error: message,
        code: code.to_string(),
    })
}

// ============================================================================
// API ENDPOINTS
// ============================================================================

/// POST /api/v1/layer2/wallet/create
/// Create a new wallet for a user
pub async fn create_wallet(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    req: web::Json<CreateWalletRequest>,
) -> Result<HttpResponse> {
    match engine.get_or_create_wallet(req.user_id) {
        Ok(wallet) => Ok(HttpResponse::Ok().json(CreateWalletResponse {
            address: wallet.address.as_hex().to_string(),
            user_id: wallet.user_id,
            balance: wallet.balance,
            created_at: wallet.created_at,
        })),
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// GET /api/v1/layer2/wallet/{address}/balance
/// Get wallet balance
pub async fn get_balance(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    path: web::Path<String>,
) -> Result<HttpResponse> {
    let address = match WalletAddress::from_hex(&path.into_inner()) {
        Ok(addr) => addr,
        Err(err) => return Ok(handle_layer2_error(err)),
    };
    
    match engine.get_balance(&address) {
        Ok(balance) => {
            // Get staked amount from wallet
            let staked = match engine.get_staked(&address) {
                Ok(s) => s,
                Err(_) => 0, // Fallback to 0 if staked query fails
            };
            Ok(HttpResponse::Ok().json(GetBalanceResponse {
                address: address.as_hex().to_string(),
                balance,
                staked,
                available: balance - staked,
            }))
        }
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// POST /api/v1/layer2/transfer
/// Execute a token transfer
pub async fn transfer(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    req: web::Json<TransferRequest>,
) -> Result<HttpResponse> {
    let from_address = match WalletAddress::from_hex(&req.from_address) {
        Ok(addr) => addr,
        Err(err) => return Ok(handle_layer2_error(err)),
    };
    
    let to_address = match WalletAddress::from_hex(&req.to_address) {
        Ok(addr) => addr,
        Err(err) => return Ok(handle_layer2_error(err)),
    };
    
    // Create signed transition (simplified - in production, user signs)
    let transition = TransitionType::Transfer {
        from: from_address.clone(),
        to: to_address.clone(),
        amount: req.amount,
    };

    // NOTE: In production, this would require the user's private key signature
    // For now, we create a transition with a placeholder signature
    // The Layer2TokenEngine.execute_transition() will verify the signature
    // Full signing implementation requires:
    // 1. User's private key (from encrypted storage)
    // 2. Message serialization
    // 3. Ed25519 signature generation
    let signed_tx = SignedTransition {
        transition_type: transition,
        nonce: Utc::now().timestamp_micros() as u64,
        timestamp: Utc::now(),
        signature: vec![], // Placeholder - requires user's private key
        signer: from_address,
    };
    
    match engine.execute_transition(signed_tx) {
        Ok(_) => Ok(HttpResponse::Ok().json(TransferResponse {
            tx_id: Uuid::new_v4().to_string(),
            from: req.from_address.clone(),
            to: req.to_address.clone(),
            amount: req.amount,
            timestamp: Utc::now(),
        })),
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// POST /api/v1/layer2/stake
/// Stake tokens
pub async fn stake(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    req: web::Json<StakeRequest>,
) -> Result<HttpResponse> {
    let address = match WalletAddress::from_hex(&req.address) {
        Ok(addr) => addr,
        Err(err) => return Ok(handle_layer2_error(err)),
    };
    
    let transition = TransitionType::Stake {
        wallet: address.clone(),
        amount: req.amount,
    };
    
    let signed_tx = SignedTransition {
        transition_type: transition,
        nonce: Utc::now().timestamp_micros() as u64,
        timestamp: Utc::now(),
        signature: vec![], // Placeholder
        signer: address,
    };
    
    match engine.execute_transition(signed_tx) {
        Ok(_) => Ok(HttpResponse::Ok().json(StakeResponse {
            position_id: Uuid::new_v4().to_string(),
            staked_amount: req.amount,
            timestamp: Utc::now(),
        })),
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// GET /api/v1/layer2/merkle/root
/// Get current Merkle root hash
pub async fn get_merkle_root(
    engine: web::Data<Arc<Layer2TokenEngine>>,
) -> Result<HttpResponse> {
    match engine.get_merkle_root() {
        Ok(root_hash) => Ok(HttpResponse::Ok().json(MerkleRootResponse {
            root_hash,
            timestamp: Utc::now(),
        })),
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// GET /api/v1/layer2/merkle/proof/{address}
/// Generate Merkle proof for a wallet
pub async fn get_merkle_proof(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    path: web::Path<String>,
) -> Result<HttpResponse> {
    let address = match WalletAddress::from_hex(&path.into_inner()) {
        Ok(addr) => addr,
        Err(err) => return Ok(handle_layer2_error(err)),
    };
    
    match engine.generate_fraud_proof(0) {
        Ok(proof) => {
            let root_hash = engine.get_merkle_root().unwrap_or_default();
            Ok(HttpResponse::Ok().json(MerkleProofResponse {
                address: address.as_hex().to_string(),
                proof,
                root_hash,
            }))
        }
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

/// POST /api/v1/layer2/bridge/{user_id}
/// Bridge wallet state to off-chain Postgres
pub async fn bridge_to_offchain(
    engine: web::Data<Arc<Layer2TokenEngine>>,
    path: web::Path<Uuid>,
) -> Result<HttpResponse> {
    let user_id = path.into_inner();
    
    match engine.bridge_to_offchain(user_id).await {
        Ok(receipt) => Ok(HttpResponse::Ok().json(serde_json::json!({
            "receipt": receipt,
            "user_id": user_id,
            "timestamp": Utc::now(),
        }))),
        Err(err) => Ok(handle_layer2_error(err)),
    }
}

// ============================================================================
// ROUTE CONFIGURATION
// ============================================================================

pub fn configure_layer2_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .service(
            web::resource("/wallet/create")
                .route(web::post().to(create_wallet))
        )
        .service(
            web::resource("/wallet/{address}/balance")
                .route(web::get().to(get_balance))
        )
        .service(
            web::resource("/transfer")
                .route(web::post().to(transfer))
        )
        .service(
            web::resource("/stake")
                .route(web::post().to(stake))
        )
        .service(
            web::resource("/merkle/root")
                .route(web::get().to(get_merkle_root))
        )
        .service(
            web::resource("/merkle/proof/{address}")
                .route(web::get().to(get_merkle_proof))
        )
        .service(
            web::resource("/bridge/{user_id}")
                .route(web::post().to(bridge_to_offchain))
        );
}
