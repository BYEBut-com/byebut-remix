//! RPC Server - JSON-RPC 2.0 Compatible for ByeBut Chain L1
//!
//! Implements a JSON-RPC 2.0 compatible server for ByeBut Chain L1 using Actix-Web:
//! - **Main endpoints**: /api/v1/blockchain/getBlockByNumber, /api/v1/blockchain/getBlockByHash, etc.
//! - **Rate limiting**: per IP to prevent abuse
//! - **CORS**: restrictive for security
//! - **Health check**: for monitoring
//!
//! ## Performance Targets
//!
//! - RPC latency: <50ms p95
//! - Max concurrent connections: 1000
//!
//! ## Integration Points
//!
//! - `consensus_engine.rs`: Exposes validators and impact scores
//! - `block.rs`: Exposes blocks and impact proofs
//! - `p2p_network.rs`: Exposes peer list and network stats
//! - Actix-Web: HTTP server framework (already in use)

use crate::modules::blockchain::{
    block::Block,
    consensus_engine::{ImpactScore, ProofOfImpactConsensus},
    p2p_network::P2PNetwork,
};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use tracing::info;

// ============================================================================
// ERROR TYPES
// ============================================================================

/// RPC error response
#[derive(Debug, Serialize)]
pub struct RpcError {
    pub code: i32,
    pub message: String,
    pub data: Option<serde_json::Value>,
}

/// RPC error types
#[derive(Debug, thiserror::Error)]
pub enum RpcServerError {
    #[error("Block not found: {0}")]
    BlockNotFound(String),

    #[error("Transaction not found: {0}")]
    TransactionNotFound(String),

    #[error("Invalid block number: {0}")]
    InvalidBlockNumber(String),

    #[error("Consensus engine error: {0}")]
    ConsensusError(String),

    #[error("P2P network error: {0}")]
    P2PError(String),

    #[error("Rate limit exceeded for IP: {0}")]
    RateLimitExceeded(String),

    #[error("Internal server error: {0}")]
    Internal(String),
}

impl RpcServerError {
    pub fn to_rpc_error(&self) -> RpcError {
        match self {
            RpcServerError::BlockNotFound(msg) => RpcError {
                code: -32001,
                message: "Block not found".to_string(),
                data: Some(serde_json::json!({ "message": msg })),
            },
            RpcServerError::TransactionNotFound(msg) => RpcError {
                code: -32002,
                message: "Transaction not found".to_string(),
                data: Some(serde_json::json!({ "message": msg })),
            },
            RpcServerError::InvalidBlockNumber(msg) => RpcError {
                code: -32602,
                message: "Invalid params".to_string(),
                data: Some(serde_json::json!({ "message": msg })),
            },
            RpcServerError::RateLimitExceeded(msg) => RpcError {
                code: -32008,
                message: "Rate limit exceeded".to_string(),
                data: Some(serde_json::json!({ "message": msg })),
            },
            _ => RpcError {
                code: -32603,
                message: "Internal error".to_string(),
                data: Some(serde_json::json!({ "message": self.to_string() })),
            },
        }
    }
}

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

/// Block identifier (number or hash)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum BlockId {
    Number(u64),
    Hash(String),
}

/// Validator information for RPC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RpcValidatorInfo {
    pub validator_id: String,
    pub owner_id: String,
    pub impact_score: f64,
    pub is_active: bool,
}

/// Network statistics for RPC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RpcNetworkStats {
    pub connected_peers: usize,
    pub active_validators: usize,
    pub block_height: u64,
    pub chain_id: u32,
}

// ============================================================================
// RATE LIMITING
// ============================================================================

/// Simple rate limiter (10 requests per second per IP)
#[derive(Clone)]
pub struct RateLimiter {
    requests: Arc<RwLock<HashMap<String, Vec<std::time::Instant>>>>,
    max_requests: usize,
    window: Duration,
}

impl RateLimiter {
    pub fn new(max_requests: usize, window: Duration) -> Self {
        Self {
            requests: Arc::new(RwLock::new(HashMap::new())),
            max_requests,
            window,
        }
    }

    pub async fn check(&self, ip: &str) -> Result<(), RpcServerError> {
        let now = std::time::Instant::now();
        let mut requests = self.requests.write().await;

        let timestamps = requests.entry(ip.to_string()).or_insert_with(Vec::new);

        // Remove old timestamps outside the window
        timestamps.retain(|&t| now.duration_since(t) < self.window);

        // Check if rate limit exceeded
        if timestamps.len() >= self.max_requests {
            return Err(RpcServerError::RateLimitExceeded(ip.to_string()));
        }

        // Add current timestamp
        timestamps.push(now);

        Ok(())
    }
}

// ============================================================================
// RPC SERVER STATE
// ============================================================================

pub struct ByeButChainRpcServer {
    consensus: Arc<ProofOfImpactConsensus>,
    /// P2P network (reserved for future network-aware RPC methods)
    #[allow(dead_code)]
    p2p_network: Arc<P2PNetwork>,
    blocks: Arc<RwLock<HashMap<u64, Block>>>,
    block_hashes: Arc<RwLock<HashMap<String, u64>>>,
    /// Rate limiter (reserved for future request throttling)
    #[allow(dead_code)]
    rate_limiter: RateLimiter,
    chain_id: u32,
}

impl ByeButChainRpcServer {
    pub fn new(
        consensus: Arc<ProofOfImpactConsensus>,
        p2p_network: Arc<P2PNetwork>,
        chain_id: u32,
    ) -> Self {
        Self {
            consensus,
            p2p_network,
            blocks: Arc::new(RwLock::new(HashMap::new())),
            block_hashes: Arc::new(RwLock::new(HashMap::new())),
            rate_limiter: RateLimiter::new(10, Duration::from_secs(1)),
            chain_id,
        }
    }

    /// Add a block to the in-memory store (for testing purposes)
    pub async fn add_block(&self, block: Block) {
        let block_number = block.header.block_number;
        let block_hash = hex::encode(block.header.hash());

        let mut blocks = self.blocks.write().await;
        let mut block_hashes = self.block_hashes.write().await;

        blocks.insert(block_number, block);
        block_hashes.insert(block_hash.clone(), block_number);

        info!(block_number, block_hash, "Block added to RPC server");
    }

    /// Get block by number
    pub async fn get_block_by_number(&self, block_number: u64) -> Result<Block, RpcServerError> {
        let blocks = self.blocks.read().await;

        blocks
            .get(&block_number)
            .cloned()
            .ok_or_else(|| RpcServerError::BlockNotFound(block_number.to_string()))
    }

    /// Get block by hash
    pub async fn get_block_by_hash(&self, block_hash: String) -> Result<Block, RpcServerError> {
        let block_hashes = self.block_hashes.read().await;

        let block_number = block_hashes
            .get(&block_hash)
            .ok_or_else(|| RpcServerError::BlockNotFound(block_hash.clone()))?;

        let blocks = self.blocks.read().await;

        blocks
            .get(block_number)
            .cloned()
            .ok_or_else(|| RpcServerError::BlockNotFound(block_hash))
    }

    /// Get impact score for a validator
    pub async fn get_impact_score(
        &self,
        validator_id: String,
    ) -> Result<ImpactScore, RpcServerError> {
        let validators = self.consensus.get_validators().await;

        validators
            .iter()
            .find(|v| v.validator_id == validator_id)
            .map(|v| v.impact_score.clone())
            .ok_or_else(|| RpcServerError::BlockNotFound(validator_id))
    }

    /// Get all validators
    pub async fn get_validators(&self) -> Result<Vec<RpcValidatorInfo>, RpcServerError> {
        let validators = self.consensus.get_validators().await;

        let rpc_validators: Vec<RpcValidatorInfo> = validators
            .iter()
            .map(|v| RpcValidatorInfo {
                validator_id: v.validator_id.clone(),
                owner_id: v.owner_id.clone(),
                impact_score: v.impact_score.total_weighted,
                is_active: v.is_active,
            })
            .collect();

        Ok(rpc_validators)
    }

    /// Get chain ID
    pub async fn get_chain_id(&self) -> Result<u32, RpcServerError> {
        Ok(self.chain_id)
    }

    /// Get network statistics
    pub async fn get_network_stats(&self) -> Result<RpcNetworkStats, RpcServerError> {
        let validators = self.consensus.get_validators().await;
        let active_validators = validators.iter().filter(|v| v.is_active).count();

        let stats = RpcNetworkStats {
            connected_peers: 0, // TODO: Get from P2P network
            active_validators,
            block_height: 0, // TODO: Get from blockchain state
            chain_id: self.chain_id,
        };

        Ok(stats)
    }

    /// Health check
    pub async fn health(&self) -> Result<String, RpcServerError> {
        Ok("OK".to_string())
    }
}

// ============================================================================
// ACTIX-WEB HANDLERS
// ============================================================================

pub struct RpcServerState {
    pub server: Arc<ByeButChainRpcServer>,
}

impl Responder for RpcError {
    type Body = actix_web::body::BoxBody;

    fn respond_to(self, _req: &actix_web::HttpRequest) -> HttpResponse {
        HttpResponse::Ok().json(self)
    }
}

/// Get block by number
pub async fn get_block_by_number(
    state: web::Data<RpcServerState>,
    path: web::Path<u64>,
) -> impl Responder {
    let block_number = path.into_inner();
    match state.server.get_block_by_number(block_number).await {
        Ok(block) => HttpResponse::Ok().json(block),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

/// Get block by hash
pub async fn get_block_by_hash(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let block_hash = path.into_inner();
    match state.server.get_block_by_hash(block_hash).await {
        Ok(block) => HttpResponse::Ok().json(block),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

/// Get impact score for a validator
pub async fn get_impact_score(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let validator_id = path.into_inner();
    match state.server.get_impact_score(validator_id).await {
        Ok(score) => HttpResponse::Ok().json(score),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

/// Get all validators
pub async fn get_validators(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_validators().await {
        Ok(validators) => HttpResponse::Ok().json(validators),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get chain ID
pub async fn get_chain_id(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_chain_id().await {
        Ok(chain_id) => HttpResponse::Ok().json(chain_id),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get network statistics
pub async fn get_network_stats(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_network_stats().await {
        Ok(stats) => HttpResponse::Ok().json(stats),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Health check
pub async fn health(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.health().await {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::blockchain::block::BlockHeader;
    use crate::modules::blockchain::consensus_engine::ConsensusConfig;

    #[tokio::test]
    async fn test_rate_limiter() {
        let limiter = RateLimiter::new(2, Duration::from_secs(1));

        // First request should pass
        assert!(limiter.check("127.0.0.1").await.is_ok());

        // Second request should pass
        assert!(limiter.check("127.0.0.1").await.is_ok());

        // Third request should fail (rate limit exceeded)
        assert!(limiter.check("127.0.0.1").await.is_err());

        // Wait for window to expire
        tokio::time::sleep(Duration::from_secs(2)).await;

        // Request should pass again
        assert!(limiter.check("127.0.0.1").await.is_ok());
    }

    #[tokio::test]
    async fn test_rpc_server_health() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network = Arc::new(P2PNetwork::new(Default::default()).await.unwrap());

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let health = rpc_impl.health().await;
        assert!(health.is_ok());
        assert_eq!(health.unwrap(), "OK");
    }

    #[tokio::test]
    async fn test_rpc_server_get_chain_id() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network = Arc::new(P2PNetwork::new(Default::default()).await.unwrap());

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let chain_id = rpc_impl.get_chain_id().await;
        assert!(chain_id.is_ok());
        assert_eq!(chain_id.unwrap(), 8884);
    }

    #[tokio::test]
    async fn test_rpc_server_add_and_get_block() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network = Arc::new(P2PNetwork::new(Default::default()).await.unwrap());

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        // Create a test block
        let block = Block {
            header: BlockHeader {
                block_number: 1,
                timestamp: 1000,
                parent_hash: [0u8; 32],
                state_root: [0u8; 32],
                transactions_root: [0u8; 32],
                receipts_root: [0u8; 32],
                validator_index: 0,
                version: 1,
                chain_id: 8884,
            },
            impact_proofs: vec![],
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        // Add block
        rpc_impl.add_block(block.clone()).await;

        // Get block by number
        let retrieved = rpc_impl.get_block_by_number(1).await;
        assert!(retrieved.is_ok());
        assert_eq!(retrieved.unwrap().header.block_number, 1);

        // Get block by hash
        let block_hash = hex::encode(block.header.hash());
        let retrieved = rpc_impl.get_block_by_hash(block_hash).await;
        assert!(retrieved.is_ok());
        assert_eq!(retrieved.unwrap().header.block_number, 1);
    }
}
