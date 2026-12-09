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
    esg_onchain::{ComplianceCheckResult, EsgOnchain, EsgReport, MerkleProof},
    launch_config::LaunchConfig,
    layer1_token_engine::{EsgMetadata, L1TokenEngine},
    p2p_network::P2PNetwork,
    validator_onboarding::{ValidatorInfo, ValidatorOnboarding},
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

/// Estado de sincronización (eth_syncing)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum SyncingStatus {
    Syncing {
        current_block: u64,
        highest_block: u64,
        starting_block: u64,
        sync_progress: f64,
    },
    NotSyncing,
}

/// Métricas de validador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatorMetrics {
    pub validator_id: String,
    pub impact_score: f64,
    pub stake: u64,
    pub uptime_percentage: f64,
    pub blocks_produced: u64,
    pub blocks_missed: u64,
    pub total_rewards: u64,
    pub total_slashed: u64,
    pub status: String,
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
    /// Wrapped in Option<Mutex<>> to support async initialization
    #[allow(dead_code)]
    p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>>,
    blocks: Arc<RwLock<HashMap<u64, Block>>>,
    block_hashes: Arc<RwLock<HashMap<String, u64>>>,
    /// Current blockchain height (max block number)
    block_height: Arc<RwLock<u64>>,
    /// Rate limiter (reserved for future request throttling)
    #[allow(dead_code)]
    rate_limiter: RateLimiter,
    chain_id: u32,
    /// ESG on-chain integration (optional, for ESG RPC endpoints)
    #[allow(dead_code)]
    esg_onchain: Option<Arc<EsgOnchain>>,
    /// L1 Token Engine (Token $BYE nativo)
    token_engine: Arc<L1TokenEngine>,
    /// Validator onboarding system (para endpoints de validadores)
    #[allow(dead_code)]
    validator_onboarding: Option<Arc<ValidatorOnboarding>>,
    /// Launch config (para endpoints de mainnet)
    #[allow(dead_code)]
    launch_config: Option<Arc<LaunchConfig>>,
    /// Indicador de sincronización
    is_syncing: Arc<RwLock<bool>>,
    /// Sync progress (0-100)
    sync_progress: Arc<RwLock<f64>>,
}

impl ByeButChainRpcServer {
    pub fn new(
        consensus: Arc<ProofOfImpactConsensus>,
        p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>>,
        chain_id: u32,
    ) -> Self {
        Self {
            consensus,
            p2p_network,
            blocks: Arc::new(RwLock::new(HashMap::new())),
            block_hashes: Arc::new(RwLock::new(HashMap::new())),
            block_height: Arc::new(RwLock::new(0)),
            rate_limiter: RateLimiter::new(10, Duration::from_secs(1)),
            chain_id,
            esg_onchain: None,
            token_engine: Arc::new(L1TokenEngine::new()),
            validator_onboarding: None,
            launch_config: None,
            is_syncing: Arc::new(RwLock::new(false)),
            sync_progress: Arc::new(RwLock::new(0.0)),
        }
    }

    pub fn with_token_engine(
        consensus: Arc<ProofOfImpactConsensus>,
        p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>>,
        chain_id: u32,
        token_engine: Arc<L1TokenEngine>,
    ) -> Self {
        Self {
            consensus,
            p2p_network,
            blocks: Arc::new(RwLock::new(HashMap::new())),
            block_hashes: Arc::new(RwLock::new(HashMap::new())),
            block_height: Arc::new(RwLock::new(0)),
            rate_limiter: RateLimiter::new(10, Duration::from_secs(1)),
            chain_id,
            esg_onchain: None,
            token_engine,
            validator_onboarding: None,
            launch_config: None,
            is_syncing: Arc::new(RwLock::new(false)),
            sync_progress: Arc::new(RwLock::new(0.0)),
        }
    }

    pub fn with_esg_onchain(
        consensus: Arc<ProofOfImpactConsensus>,
        p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>>,
        chain_id: u32,
        esg_onchain: Arc<EsgOnchain>,
    ) -> Self {
        Self {
            consensus,
            p2p_network,
            blocks: Arc::new(RwLock::new(HashMap::new())),
            block_hashes: Arc::new(RwLock::new(HashMap::new())),
            block_height: Arc::new(RwLock::new(0)),
            rate_limiter: RateLimiter::new(10, Duration::from_secs(1)),
            chain_id,
            esg_onchain: Some(esg_onchain),
            token_engine: Arc::new(L1TokenEngine::new()),
            validator_onboarding: None,
            launch_config: None,
            is_syncing: Arc::new(RwLock::new(false)),
            sync_progress: Arc::new(RwLock::new(0.0)),
        }
    }

    /// Constructor con validator onboarding (para mainnet)
    pub fn with_validator_onboarding(
        consensus: Arc<ProofOfImpactConsensus>,
        p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>>,
        chain_id: u32,
        token_engine: Arc<L1TokenEngine>,
        validator_onboarding: Arc<ValidatorOnboarding>,
        launch_config: Arc<LaunchConfig>,
    ) -> Self {
        Self {
            consensus,
            p2p_network,
            blocks: Arc::new(RwLock::new(HashMap::new())),
            block_hashes: Arc::new(RwLock::new(HashMap::new())),
            block_height: Arc::new(RwLock::new(0)),
            rate_limiter: RateLimiter::new(10, Duration::from_secs(1)),
            chain_id,
            esg_onchain: None,
            token_engine,
            validator_onboarding: Some(validator_onboarding),
            launch_config: Some(launch_config),
            is_syncing: Arc::new(RwLock::new(false)),
            sync_progress: Arc::new(RwLock::new(0.0)),
        }
    }

    /// Add a block to the in-memory store (for testing purposes)
    pub async fn add_block(&self, block: Block) {
        let block_number = block.header.block_number;
        let block_hash = hex::encode(block.header.hash());

        let mut blocks = self.blocks.write().await;
        let mut block_hashes = self.block_hashes.write().await;
        let mut block_height = self.block_height.write().await;

        blocks.insert(block_number, block);
        block_hashes.insert(block_hash.clone(), block_number);

        // Update block height if this is the highest block
        if block_number > *block_height {
            *block_height = block_number;
        }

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

        // Get connected peers from P2P network if available
        let connected_peers = if let Some(p2p_network_ref) = &self.p2p_network {
            if let Ok(p2p_network_lock) = p2p_network_ref.lock() {
                if let Some(p2p_network) = p2p_network_lock.as_ref() {
                    p2p_network.connected_peer_count()
                } else {
                    0
                }
            } else {
                0
            }
        } else {
            0
        };

        // Get current block height from blockchain state
        let block_height = *self.block_height.read().await;

        let stats = RpcNetworkStats {
            connected_peers,
            active_validators,
            block_height,
            chain_id: self.chain_id,
        };

        Ok(stats)
    }

    /// Health check
    pub async fn health(&self) -> Result<String, RpcServerError> {
        Ok("OK".to_string())
    }

    // ========================================================================
    // ESG RPC METHODS
    // ========================================================================

    /// Get ESG report by entity ID and standard
    pub async fn get_esg_report(
        &self,
        _entity_id: String,
        _standard: String,
        _period: String,
    ) -> Result<EsgReport, RpcServerError> {
        let _esg_onchain = self
            .esg_onchain
            .as_ref()
            .ok_or_else(|| RpcServerError::Internal("ESG on-chain not configured".to_string()))?;

        // TODO: Implementar búsqueda de reporte por entity_id, standard y period
        // Por ahora, retornamos un error indicando que falta implementación
        Err(RpcServerError::Internal(
            "get_esg_report not fully implemented - needs state_db integration".to_string(),
        ))
    }

    /// Get ESG report Merkle proof
    pub async fn get_esg_report_merkle_proof(
        &self,
        report_id: String,
    ) -> Result<MerkleProof, RpcServerError> {
        let esg_onchain = self
            .esg_onchain
            .as_ref()
            .ok_or_else(|| RpcServerError::Internal("ESG on-chain not configured".to_string()))?;

        esg_onchain
            .generate_merkle_proof(&report_id)
            .map_err(|e| RpcServerError::Internal(e.to_string()))
    }

    /// Verify ESG compliance
    pub async fn verify_esg_compliance(
        &self,
        _entity_id: String,
        _standard: String,
    ) -> Result<ComplianceCheckResult, RpcServerError> {
        let _esg_onchain = self
            .esg_onchain
            .as_ref()
            .ok_or_else(|| RpcServerError::Internal("ESG on-chain not configured".to_string()))?;

        // TODO: Implementar verificación de compliance por entity y standard
        // Por ahora, retornamos un error indicando que falta implementación
        Err(RpcServerError::Internal(
            "verify_esg_compliance not fully implemented - needs state_db integration".to_string(),
        ))
    }

    /// Get ESG compliance score for an entity
    pub async fn get_esg_compliance_score(&self, entity_id: String) -> Result<f64, RpcServerError> {
        let esg_onchain = self
            .esg_onchain
            .as_ref()
            .ok_or_else(|| RpcServerError::Internal("ESG on-chain not configured".to_string()))?;

        esg_onchain
            .get_esg_compliance_score(&entity_id)
            .map_err(|e| RpcServerError::Internal(e.to_string()))
    }

    // ========================================================================
    // MAINNET RPC METHODS
    // ========================================================================

    /// Obtener estado de sincronización (eth_syncing)
    pub async fn get_syncing_status(&self) -> Result<SyncingStatus, RpcServerError> {
        let is_syncing = *self.is_syncing.read().await;
        let sync_progress = *self.sync_progress.read().await;

        if is_syncing {
            Ok(SyncingStatus::Syncing {
                current_block: *self.block_height.read().await,
                highest_block: (*self.block_height.read().await as f64 / sync_progress * 100.0)
                    as u64,
                starting_block: 0,
                sync_progress,
            })
        } else {
            Ok(SyncingStatus::NotSyncing)
        }
    }

    /// Obtener número de bloque actual (eth_blockNumber)
    pub async fn get_block_number(&self) -> Result<String, RpcServerError> {
        let block_height = *self.block_height.read().await;
        Ok(format!("0x{:x}", block_height))
    }

    /// Obtener información detallada de un validador (validator_info)
    pub async fn get_validator_info(
        &self,
        validator_id: String,
    ) -> Result<ValidatorInfo, RpcServerError> {
        let validator_onboarding = self.validator_onboarding.as_ref().ok_or_else(|| {
            RpcServerError::Internal("Validator onboarding not configured".to_string())
        })?;

        validator_onboarding
            .get_validator(&validator_id)
            .ok_or_else(|| RpcServerError::BlockNotFound(validator_id))
    }

    /// Obtener lista de validadores activos (validator_list)
    pub async fn get_validator_list(&self) -> Result<Vec<ValidatorInfo>, RpcServerError> {
        let validator_onboarding = self.validator_onboarding.as_ref().ok_or_else(|| {
            RpcServerError::Internal("Validator onboarding not configured".to_string())
        })?;

        Ok(validator_onboarding.get_validators())
    }

    /// Obtener métricas de validador
    pub async fn get_validator_metrics(
        &self,
        validator_id: String,
    ) -> Result<ValidatorMetrics, RpcServerError> {
        let validator_onboarding = self.validator_onboarding.as_ref().ok_or_else(|| {
            RpcServerError::Internal("Validator onboarding not configured".to_string())
        })?;

        let validator = validator_onboarding
            .get_validator(&validator_id)
            .ok_or_else(|| RpcServerError::BlockNotFound(validator_id))?;

        let metrics = ValidatorMetrics {
            validator_id: validator.validator_id.clone(),
            impact_score: validator.impact_score,
            stake: validator.stake,
            uptime_percentage: validator.uptime_percentage,
            blocks_produced: validator.blocks_produced,
            blocks_missed: validator.blocks_missed,
            total_rewards: validator.total_rewards,
            total_slashed: validator.total_slashed,
            status: format!("{:?}", validator.status),
        };

        Ok(metrics)
    }

    /// Actualizar estado de sincronización
    pub async fn set_syncing_status(&self, is_syncing: bool, progress: f64) {
        *self.is_syncing.write().await = is_syncing;
        *self.sync_progress.write().await = progress;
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
// ESG RPC HANDLERS
// ============================================================================

/// Get ESG report by entity ID, standard, and period
pub async fn get_esg_report(
    state: web::Data<RpcServerState>,
    query: web::Query<GetEsgReportQuery>,
) -> impl Responder {
    match state
        .server
        .get_esg_report(
            query.entity_id.clone(),
            query.standard.clone(),
            query.period.clone(),
        )
        .await
    {
        Ok(report) => HttpResponse::Ok().json(report),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get ESG report Merkle proof
pub async fn get_esg_report_merkle_proof(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let report_id = path.into_inner();
    match state.server.get_esg_report_merkle_proof(report_id).await {
        Ok(proof) => HttpResponse::Ok().json(proof),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

/// Verify ESG compliance
pub async fn verify_esg_compliance(
    state: web::Data<RpcServerState>,
    query: web::Query<VerifyComplianceQuery>,
) -> impl Responder {
    match state
        .server
        .verify_esg_compliance(query.entity_id.clone(), query.standard.clone())
        .await
    {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get ESG compliance score
pub async fn get_esg_compliance_score(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let entity_id = path.into_inner();
    match state.server.get_esg_compliance_score(entity_id).await {
        Ok(score) => HttpResponse::Ok().json(score),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

// ============================================================================
// MAINNET RPC HANDLERS
// ============================================================================

/// Get syncing status (eth_syncing)
pub async fn get_syncing_status(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_syncing_status().await {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get block number (eth_blockNumber)
pub async fn get_block_number(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_block_number().await {
        Ok(block_number) => HttpResponse::Ok().json(block_number),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get validator info (validator_info)
pub async fn get_validator_info(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let validator_id = path.into_inner();
    match state.server.get_validator_info(validator_id).await {
        Ok(validator) => HttpResponse::Ok().json(validator),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

/// Get validator list (validator_list)
pub async fn get_validator_list(state: web::Data<RpcServerState>) -> impl Responder {
    match state.server.get_validator_list().await {
        Ok(validators) => HttpResponse::Ok().json(validators),
        Err(err) => HttpResponse::InternalServerError().json(err.to_rpc_error()),
    }
}

/// Get validator metrics
pub async fn get_validator_metrics(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let validator_id = path.into_inner();
    match state.server.get_validator_metrics(validator_id).await {
        Ok(metrics) => HttpResponse::Ok().json(metrics),
        Err(err) => HttpResponse::NotFound().json(err.to_rpc_error()),
    }
}

// ============================================================================
// ESG QUERY TYPES
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct GetEsgReportQuery {
    pub entity_id: String,
    pub standard: String,
    pub period: String,
}

#[derive(Debug, Deserialize)]
pub struct VerifyComplianceQuery {
    pub entity_id: String,
    pub standard: String,
}

// ============================================================================
// L1 TOKEN REQUEST/RESPONSE TYPES
// ============================================================================

#[derive(Debug, Serialize)]
pub struct BalanceResponse {
    pub account_id: String,
    pub balance: u128,
    pub staked_balance: u128,
    pub total_balance: u128,
    pub balance_bye: f64,
}

#[derive(Debug, Serialize)]
pub struct SupplyResponse {
    pub total_supply: u128,
    pub total_burned: u128,
    pub total_supply_bye: f64,
    pub total_burned_bye: f64,
    pub current_block: u64,
}

#[derive(Debug, Deserialize)]
pub struct TransferRequest {
    pub from: String,
    pub to: String,
    pub amount: u128,
    pub esg_meta: Option<EsgMetadata>,
}

#[derive(Debug, Deserialize)]
pub struct StakeRequest {
    pub account_id: String,
    pub amount: u128,
}

#[derive(Debug, Deserialize)]
pub struct UnstakeRequest {
    pub account_id: String,
}

#[derive(Debug, Deserialize)]
pub struct MintForImpactRequest {
    pub validator_id: String,
    pub impact_score: ImpactScore,
    pub proof_id: String,
}

// ============================================================================
// L1 TOKEN HANDLERS
// ============================================================================

/// Get balance of account in ByeBut Chain L1
pub async fn get_token_balance(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let account_id = path.into_inner();
    let token = &state.server.token_engine;
    let balance = token.balance_of(&account_id);
    let staked = token.staked_of(&account_id);
    let total = balance.saturating_add(staked);
    let one_bye = crate::modules::blockchain::layer1_token_engine::ONE_BYE as f64;

    HttpResponse::Ok().json(BalanceResponse {
        account_id,
        balance,
        staked_balance: staked,
        total_balance: total,
        balance_bye: total as f64 / one_bye,
    })
}

/// Get total token supply and burn stats
pub async fn get_token_supply(state: web::Data<RpcServerState>) -> impl Responder {
    let token = &state.server.token_engine;
    let total_supply = token.total_supply();
    let total_burned = token.total_burned();
    let current_block = token.get_current_block();
    let one_bye = crate::modules::blockchain::layer1_token_engine::ONE_BYE as f64;

    HttpResponse::Ok().json(SupplyResponse {
        total_supply,
        total_burned,
        total_supply_bye: total_supply as f64 / one_bye,
        total_burned_bye: total_burned as f64 / one_bye,
        current_block,
    })
}

/// Transfer $BYE tokens
pub async fn transfer_tokens(
    state: web::Data<RpcServerState>,
    req: web::Json<TransferRequest>,
) -> impl Responder {
    let token = &state.server.token_engine;
    match token.transfer(&req.from, &req.to, req.amount, req.esg_meta.clone()) {
        Ok(receipt) => HttpResponse::Ok().json(receipt),
        Err(err) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": err.to_string()
        })),
    }
}

/// Stake $BYE tokens
pub async fn stake_tokens(
    state: web::Data<RpcServerState>,
    req: web::Json<StakeRequest>,
) -> impl Responder {
    let token = &state.server.token_engine;
    match token.stake(&req.account_id, req.amount) {
        Ok(receipt) => HttpResponse::Ok().json(receipt),
        Err(err) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": err.to_string()
        })),
    }
}

/// Unstake $BYE tokens
pub async fn unstake_tokens(
    state: web::Data<RpcServerState>,
    req: web::Json<UnstakeRequest>,
) -> impl Responder {
    let token = &state.server.token_engine;
    match token.unstake(&req.account_id) {
        Ok(receipt) => HttpResponse::Ok().json(receipt),
        Err(err) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": err.to_string()
        })),
    }
}

/// Mint tokens for verified impact
pub async fn mint_for_impact(
    state: web::Data<RpcServerState>,
    req: web::Json<MintForImpactRequest>,
) -> impl Responder {
    let token = &state.server.token_engine;
    match token.mint_for_impact(
        &req.validator_id,
        &req.impact_score,
        &req.proof_id,
        chrono::Utc::now(),
    ) {
        Ok(receipt) => HttpResponse::Ok().json(receipt),
        Err(err) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": err.to_string()
        })),
    }
}

/// Get transaction history for account
pub async fn get_token_tx_history(
    state: web::Data<RpcServerState>,
    path: web::Path<String>,
) -> impl Responder {
    let account_id = path.into_inner();
    let token = &state.server.token_engine;
    let history = token.tx_history_for(&account_id);
    HttpResponse::Ok().json(history)
}

/// Configure Actix-Web routes for ByeBut Chain L1 RPC.
///
/// Scope relativo "/v1/blockchain": este configure corre DENTRO de
/// scope("/api") en main.rs → path final /api/v1/blockchain/*.
/// (Antes era "/api/v1/blockchain" absoluto → caía en /api/api/v1/*,
/// mount muerto: los endpoints de token/mainnet eran inalcanzables.)
/// `/status` y `/impact/{validator_id}` son alias del mount manual
/// histórico en main.rs — se conservan para no romper consumidores.
pub fn configure_blockchain_rpc_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/v1/blockchain")
            .route("/health", web::get().to(health))
            .route("/status", web::get().to(get_network_stats))
            .route("/impact/{validator_id}", web::get().to(get_impact_score))
            .route("/chain-id", web::get().to(get_chain_id))
            .route("/network-stats", web::get().to(get_network_stats))
            .route("/validators", web::get().to(get_validators))
            .route(
                "/validator/{id}/impact-score",
                web::get().to(get_impact_score),
            )
            .route("/block/{number}", web::get().to(get_block_by_number))
            .route("/block/hash/{hash}", web::get().to(get_block_by_hash))
            .route("/esg/report", web::get().to(get_esg_report))
            .route(
                "/esg/report/{id}/proof",
                web::get().to(get_esg_report_merkle_proof),
            )
            .route("/esg/verify", web::get().to(verify_esg_compliance))
            .route("/esg/score/{id}", web::get().to(get_esg_compliance_score))
            // $BYE L1 Native Token Routes
            .route("/token/balance/{account}", web::get().to(get_token_balance))
            .route("/token/supply", web::get().to(get_token_supply))
            .route(
                "/token/history/{account}",
                web::get().to(get_token_tx_history),
            )
            .route("/token/transfer", web::post().to(transfer_tokens))
            .route("/token/stake", web::post().to(stake_tokens))
            .route("/token/unstake", web::post().to(unstake_tokens))
            .route("/token/mint", web::post().to(mint_for_impact))
            // Mainnet RPC Endpoints (FASE 5)
            .route("/syncing", web::get().to(get_syncing_status))
            .route("/block-number", web::get().to(get_block_number))
            .route("/validator/{id}/info", web::get().to(get_validator_info))
            .route("/validator/list", web::get().to(get_validator_list))
            .route(
                "/validator/{id}/metrics",
                web::get().to(get_validator_metrics),
            ),
    );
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
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let health = rpc_impl.health().await;
        assert!(health.is_ok());
        assert_eq!(health.unwrap(), "OK");
    }

    #[tokio::test]
    async fn test_rpc_server_get_chain_id() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let chain_id = rpc_impl.get_chain_id().await;
        assert!(chain_id.is_ok());
        assert_eq!(chain_id.unwrap(), 8884);
    }

    #[tokio::test]
    async fn test_rpc_server_add_and_get_block() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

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

    // ========================================================================
    // TESTS DE ENDPOINTS DE MAINNET (FASE 5)
    // ========================================================================

    #[tokio::test]
    async fn test_eth_chain_id() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let chain_id = rpc_impl.get_chain_id().await;
        assert!(chain_id.is_ok());
        assert_eq!(chain_id.unwrap(), 8884);
    }

    #[tokio::test]
    async fn test_eth_syncing_not_syncing() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        // Por defecto no está sincronizando
        let syncing = rpc_impl.get_syncing_status().await;
        assert!(syncing.is_ok());
        match syncing.unwrap() {
            SyncingStatus::NotSyncing => (),
            _ => panic!("Debería estar en estado NotSyncing"),
        }
    }

    #[tokio::test]
    async fn test_eth_syncing_syncing() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        // Agregar un bloque para tener altura
        let block = Block {
            header: BlockHeader {
                block_number: 100,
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
        rpc_impl.add_block(block).await;

        // Activar sincronización
        rpc_impl.set_syncing_status(true, 50.0).await;

        let syncing = rpc_impl.get_syncing_status().await;
        assert!(syncing.is_ok());
        match syncing.unwrap() {
            SyncingStatus::Syncing {
                current_block,
                highest_block,
                starting_block,
                sync_progress,
            } => {
                assert_eq!(current_block, 100);
                assert_eq!(starting_block, 0);
                assert_eq!(sync_progress, 50.0);
                assert!(highest_block > current_block);
            }
            _ => panic!("Debería estar en estado Syncing"),
        }
    }

    #[tokio::test]
    async fn test_eth_block_number() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        // Agregar bloques
        for i in 1..=5 {
            let block = Block {
                header: BlockHeader {
                    block_number: i,
                    timestamp: 1000 + i as u64,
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
            rpc_impl.add_block(block).await;
        }

        let block_number = rpc_impl.get_block_number().await;
        assert!(block_number.is_ok());
        // Debería ser "0x5" (hexadecimal de 5)
        assert_eq!(block_number.unwrap(), "0x5");
    }

    #[tokio::test]
    async fn test_network_stats() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let stats = rpc_impl.get_network_stats().await;
        assert!(stats.is_ok());
        let stats = stats.unwrap();
        assert_eq!(stats.chain_id, 8884);
        assert_eq!(stats.connected_peers, 0); // Sin P2P network
        assert_eq!(stats.block_height, 0);
    }

    #[tokio::test]
    async fn test_validator_info_not_configured() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let result = rpc_impl.get_validator_info("validator_1".to_string()).await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_validator_list_not_configured() {
        let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
        let p2p_network: Option<Arc<std::sync::Mutex<Option<P2PNetwork>>>> = None;

        let rpc_impl = ByeButChainRpcServer::new(consensus, p2p_network, 8884);

        let result = rpc_impl.get_validator_list().await;
        assert!(result.is_err());
    }
}
