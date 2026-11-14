//! Bridge Common - Shared Types and Utilities for Cross-Chain Bridges
//!
//! Este módulo contiene tipos comunes y utilidades para todos los bridges
//! (ETH, Polygon, Solana).
//!
//! ## Architecture
//!
//! - **Bridge Transaction**: Registro de transferencia cross-chain
//! - **Bridge State**: Estado del bridge (activo, pausado, emergency mode)
//! - **Merkle Proof**: Prueba criptográfica de inclusión en bloque
//! - **Security**: Rate limiting, transfer limits, emergency pause
//!
//! ## Performance
//!
//! - Lock operation: <10ms
//! - Unlock operation: <10ms
//! - Merkle proof generation: <5ms
//! - Cross-chain TPS target: 1,000

use crate::modules::blockchain::layer1_token_engine::L1TokenEngine;
use crate::modules::blockchain::state_db::StateDb;
use crate::modules::interactive_training_bot::self_questioning_engine::DomainType;
use crate::modules::unified_prediction_engine::{
    PredictionExecutionRecord, PredictionLearningEngine,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::Arc;
use uuid::Uuid;

/// Chain identifier for cross-chain bridges
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ChainId {
    /// ByeBut Chain L1 (native)
    ByeButChain = 8884,
    /// Ethereum Mainnet
    Ethereum = 1,
    /// Ethereum Goerli Testnet
    EthereumGoerli = 5,
    /// Polygon Mainnet
    Polygon = 137,
    /// Polygon Amoy Testnet
    PolygonAmoy = 80002,
    /// Solana Mainnet
    Solana = 1399812149,
    /// Solana Devnet
    SolanaDevnet = 1399812150,
}

impl ChainId {
    /// Get chain name
    pub fn name(&self) -> &str {
        match self {
            ChainId::ByeButChain => "ByeBut Chain L1",
            ChainId::Ethereum => "Ethereum Mainnet",
            ChainId::EthereumGoerli => "Ethereum Goerli",
            ChainId::Polygon => "Polygon Mainnet",
            ChainId::PolygonAmoy => "Polygon Amoy",
            ChainId::Solana => "Solana Mainnet",
            ChainId::SolanaDevnet => "Solana Devnet",
        }
    }

    /// Check if this is an EVM-compatible chain
    pub fn is_evm(&self) -> bool {
        matches!(
            self,
            ChainId::Ethereum | ChainId::EthereumGoerli | ChainId::Polygon | ChainId::PolygonAmoy
        )
    }

    /// Check if this is Solana
    pub fn is_solana(&self) -> bool {
        matches!(self, ChainId::Solana | ChainId::SolanaDevnet)
    }
}

/// Bridge transaction status
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BridgeTxStatus {
    /// Transaction pending (awaiting confirmation)
    Pending,
    /// Transaction confirmed on source chain
    Confirmed,
    /// Transaction relayed to destination chain
    Relayed,
    /// Transaction completed (finalized on destination)
    Completed,
    /// Transaction failed
    Failed,
    /// Transaction reverted
    Reverted,
}

/// Bridge transaction type
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BridgeTxType {
    /// Lock tokens on ByeBut Chain, mint on destination
    LockAndMint,
    /// Burn tokens on destination, unlock on ByeBut Chain
    BurnAndUnlock,
}

/// Bridge transaction record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BridgeTransaction {
    /// Unique transaction ID
    pub tx_id: String,
    /// Source chain
    pub source_chain: ChainId,
    /// Destination chain
    pub destination_chain: ChainId,
    /// Transaction type
    pub tx_type: BridgeTxType,
    /// Sender address (source chain)
    pub sender: String,
    /// Recipient address (destination chain)
    pub recipient: String,
    /// Amount of tokens (in smallest unit, e.g., wei)
    pub amount: u64,
    /// Token address (if wrapped token)
    pub token_address: Option<String>,
    /// Transaction status
    pub status: BridgeTxStatus,
    /// Source chain transaction hash
    pub source_tx_hash: Option<String>,
    /// Destination chain transaction hash
    pub destination_tx_hash: Option<String>,
    /// Merkle root for verification
    pub merkle_root: Option<[u8; 32]>,
    /// Merkle proof for verification
    pub merkle_proof: Option<Vec<[u8; 32]>>,
    /// When transaction was created
    pub created_at: DateTime<Utc>,
    /// When transaction was confirmed
    pub confirmed_at: Option<DateTime<Utc>>,
    /// When transaction was completed
    pub completed_at: Option<DateTime<Utc>>,
    /// Transaction fee (in smallest unit)
    pub fee: u64,
    /// Error message if failed
    pub error: Option<String>,
}

impl BridgeTransaction {
    /// Compute transaction hash
    pub fn hash(&self) -> [u8; 32] {
        let encoded = serde_json::to_vec(self).expect("BridgeTransaction serialization");
        let mut hasher = Sha256::new();
        hasher.update(&encoded);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);
        hash
    }

    /// Check if transaction is expired (24 hours)
    pub fn is_expired(&self) -> bool {
        let expiry = self.created_at + chrono::Duration::hours(24);
        Utc::now() > expiry
    }
}

/// Bridge configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BridgeConfig {
    /// Chain ID for this bridge
    pub chain_id: ChainId,
    /// Maximum amount per transaction (in smallest unit)
    pub max_amount_per_tx: u64,
    /// Daily transfer limit (in smallest unit)
    pub daily_limit: u64,
    /// Bridge fee percentage (basis points, 100 = 1%)
    pub fee_basis_points: u16,
    /// Minimum confirmation blocks required
    pub min_confirmations: u64,
    /// Emergency pause flag
    pub emergency_pause: bool,
    /// Rate limit (transactions per minute)
    pub rate_limit_per_minute: u32,
}

impl Default for BridgeConfig {
    fn default() -> Self {
        Self {
            chain_id: ChainId::Ethereum,
            max_amount_per_tx: 1_000_000 * 1_000_000_000, // 1M tokens
            daily_limit: 10_000_000 * 1_000_000_000,      // 10M tokens per day
            fee_basis_points: 30,                         // 0.3% fee
            min_confirmations: 12,                        // ~3 minutes on Ethereum
            emergency_pause: false,
            rate_limit_per_minute: 100,
        }
    }
}

/// Bridge statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BridgeStats {
    /// Total transactions
    pub total_transactions: u64,
    /// Total volume transferred (in smallest unit)
    pub total_volume: u64,
    /// Successful transactions
    pub successful_transactions: u64,
    /// Failed transactions
    pub failed_transactions: u64,
    /// Pending transactions
    pub pending_transactions: u64,
    /// Current daily volume
    pub daily_volume: u64,
    /// Average processing time (milliseconds)
    pub avg_processing_time_ms: f64,
}

/// Bridge error types
#[derive(Debug, thiserror::Error)]
pub enum BridgeError {
    #[error("Amount exceeds maximum per transaction: {max_amount}")]
    AmountExceedsMax { max_amount: u64 },

    #[error("Daily limit exceeded: {daily_limit}")]
    DailyLimitExceeded { daily_limit: u64 },

    #[error("Insufficient balance: required {required}, available {available}")]
    InsufficientBalance { required: u64, available: u64 },

    #[error("Bridge is paused (emergency mode)")]
    BridgePaused,

    #[error("Rate limit exceeded: {rate_limit} per minute")]
    RateLimitExceeded { rate_limit: u32 },

    #[error("Invalid transaction signature")]
    InvalidSignature,

    #[error("Transaction not found: {0}")]
    TransactionNotFound(String),

    #[error("Transaction already confirmed")]
    AlreadyConfirmed,

    #[error("Transaction expired")]
    TransactionExpired,

    #[error("Merkle proof verification failed")]
    MerkleProofVerificationFailed,

    #[error("Chain connection error: {0}")]
    ChainConnectionError(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

pub type BridgeResult<T> = Result<T, BridgeError>;

/// Rate limiter for bridge operations
pub struct BridgeRateLimiter {
    rate_limit: u32,
    transactions: std::collections::VecDeque<DateTime<Utc>>,
}

impl BridgeRateLimiter {
    /// Create new rate limiter
    pub fn new(rate_limit_per_minute: u32) -> Self {
        Self {
            rate_limit: rate_limit_per_minute,
            transactions: std::collections::VecDeque::new(),
        }
    }

    /// Check if operation is allowed
    pub fn check(&mut self) -> BridgeResult<()> {
        let now = Utc::now();
        let one_minute_ago = now - chrono::Duration::minutes(1);

        // Remove old transactions
        while let Some(&front) = self.transactions.front() {
            if front < one_minute_ago {
                self.transactions.pop_front();
            } else {
                break;
            }
        }

        // Check rate limit
        if self.transactions.len() as u32 >= self.rate_limit {
            return Err(BridgeError::RateLimitExceeded {
                rate_limit: self.rate_limit,
            });
        }

        // Record this transaction
        self.transactions.push_back(now);
        Ok(())
    }
}

/// Bridge base with shared functionality
pub struct BridgeBase {
    config: BridgeConfig,
    state_db: Arc<StateDb>,
    token_engine: Arc<L1TokenEngine>,
    learning_engine: Arc<PredictionLearningEngine>,
    rate_limiter: BridgeRateLimiter,
    stats: BridgeStats,
}

impl BridgeBase {
    /// Create new bridge base
    pub fn new(
        config: BridgeConfig,
        state_db: Arc<StateDb>,
        token_engine: Arc<L1TokenEngine>,
        learning_engine: Arc<PredictionLearningEngine>,
    ) -> Self {
        let rate_limiter = BridgeRateLimiter::new(config.rate_limit_per_minute);

        Self {
            config,
            state_db,
            token_engine,
            learning_engine,
            rate_limiter,
            stats: BridgeStats {
                total_transactions: 0,
                total_volume: 0,
                successful_transactions: 0,
                failed_transactions: 0,
                pending_transactions: 0,
                daily_volume: 0,
                avg_processing_time_ms: 0.0,
            },
        }
    }

    /// Check if bridge is paused
    pub fn is_paused(&self) -> bool {
        self.config.emergency_pause
    }

    /// Get configuration
    pub fn config(&self) -> &BridgeConfig {
        &self.config
    }

    /// Get statistics
    pub fn stats(&self) -> &BridgeStats {
        &self.stats
    }

    /// Check rate limit
    pub fn check_rate_limit(&mut self) -> BridgeResult<()> {
        self.rate_limiter.check()
    }

    /// Validate amount against limits
    pub fn validate_amount(&self, amount: u64) -> BridgeResult<()> {
        if amount > self.config.max_amount_per_tx {
            return Err(BridgeError::AmountExceedsMax {
                max_amount: self.config.max_amount_per_tx,
            });
        }

        if self.stats.daily_volume + amount > self.config.daily_limit {
            return Err(BridgeError::DailyLimitExceeded {
                daily_limit: self.config.daily_limit,
            });
        }

        Ok(())
    }

    /// Record bridge transaction in state DB
    pub fn persist_transaction(&self, tx: &BridgeTransaction) -> BridgeResult<()> {
        self.state_db
            .persist_bridge_transaction(tx)
            .map_err(|e| BridgeError::Internal(e.to_string()))?;
        Ok(())
    }

    /// Get bridge transaction from state DB
    pub fn get_transaction(&self, tx_id: &str) -> BridgeResult<Option<BridgeTransaction>> {
        self.state_db
            .get_bridge_transaction(tx_id)
            .map_err(|e| BridgeError::Internal(e.to_string()))
    }

    /// Update statistics
    pub fn update_stats(&mut self, amount: u64, processing_time_ms: f64, success: bool) {
        self.stats.total_transactions += 1;
        self.stats.total_volume += amount;
        self.stats.daily_volume += amount;

        if success {
            self.stats.successful_transactions += 1;
        } else {
            self.stats.failed_transactions += 1;
        }

        // Update average processing time
        let total_time =
            self.stats.avg_processing_time_ms * (self.stats.total_transactions - 1) as f64;
        self.stats.avg_processing_time_ms =
            (total_time + processing_time_ms) / self.stats.total_transactions as f64;
    }

    /// Calculate bridge fee
    pub fn calculate_fee(&self, amount: u64) -> u64 {
        (amount * self.config.fee_basis_points as u64) / 10_000
    }

    /// Record prediction for bridge operation
    pub fn record_prediction(
        &self,
        prediction_id: Uuid,
        predicted_time_ms: f64,
        actual_time_ms: f64,
        success: bool,
    ) {
        let record = PredictionExecutionRecord {
            prediction_id,
            domain: DomainType::Technology,
            predicted_impact: if success { 100.0 } else { 0.0 },
            actual_impact: if success { 100.0 } else { 0.0 },
            predicted_cost: 50.0,
            actual_cost: 50.0,
            predicted_time_hours: predicted_time_ms / 3600000.0,
            actual_time_hours: actual_time_ms / 3600000.0,
            confidence_pct: 80.0,
            was_successful: success,
            executed_at: Utc::now(),
        };
        self.learning_engine.record_execution(record);
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_chain_id_properties() {
        assert_eq!(ChainId::Ethereum.name(), "Ethereum Mainnet");
        assert!(ChainId::Ethereum.is_evm());
        assert!(!ChainId::Ethereum.is_solana());
        assert!(ChainId::Solana.is_solana());
        assert!(!ChainId::Solana.is_evm());
    }

    #[test]
    fn test_bridge_config_default() {
        let config = BridgeConfig::default();
        assert_eq!(config.chain_id, ChainId::Ethereum);
        assert_eq!(config.fee_basis_points, 30);
        assert!(!config.emergency_pause);
    }

    #[test]
    fn test_rate_limiter() {
        let mut limiter = BridgeRateLimiter::new(10);

        // First 10 should succeed
        for _ in 0..10 {
            assert!(limiter.check().is_ok());
        }

        // 11th should fail
        assert!(limiter.check().is_err());
    }

    #[test]
    fn test_bridge_transaction_hash_deterministic() {
        let tx = BridgeTransaction {
            tx_id: "test".to_string(),
            source_chain: ChainId::ByeButChain,
            destination_chain: ChainId::Ethereum,
            tx_type: BridgeTxType::LockAndMint,
            sender: "0x123".to_string(),
            recipient: "0x456".to_string(),
            amount: 1000,
            token_address: None,
            status: BridgeTxStatus::Pending,
            source_tx_hash: None,
            destination_tx_hash: None,
            merkle_root: None,
            merkle_proof: None,
            created_at: Utc::now(),
            confirmed_at: None,
            completed_at: None,
            fee: 3,
            error: None,
        };

        let hash1 = tx.hash();
        let hash2 = tx.hash();
        assert_eq!(hash1, hash2); // Deterministic
    }

    #[test]
    fn test_fee_calculation() {
        let config = BridgeConfig {
            fee_basis_points: 30, // 0.3%
            ..Default::default()
        };

        let base = BridgeBase::new(
            config,
            Arc::new(StateDb::new(":memory:").unwrap()),
            Arc::new(L1TokenEngine::new()),
            Arc::new(PredictionLearningEngine::new()),
        );

        let fee = base.calculate_fee(1_000_000);
        assert_eq!(fee, 3000); // 0.3% of 1M
    }
}
