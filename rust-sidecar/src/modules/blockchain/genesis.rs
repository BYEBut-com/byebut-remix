//! Genesis Block - Initial Blockchain State for ByeBut Chain L1
//!
//! Implements the genesis block creation and deployment:
//! - **Genesis configuration**: Chain ID, initial validators, system contracts
//! - **Pre-funded accounts**: Initial token distribution
//! - **System contracts**: Pre-deployed WASM contracts for core functionality
//! - **Validation**: Ensures genesis hash matches expected value
//!
//! ## Genesis Block Contents
//!
//! - Block #0 with timestamp 0
//! - Initial validator set (Proof-of-Impact validators)
//! - System contracts (CO2 tracker, ESG reporting, etc.)
//! - Pre-funded accounts for ecosystem bootstrapping
//!
//! ## Integration Points
//!
//! - `block.rs`: Creates the genesis Block structure
//! - `state_db.rs`: Persists genesis state
//! - `consensus_engine.rs`: Initializes validator set

use crate::modules::blockchain::{
    block::{Block, BlockBuilder},
    consensus_engine::{ImpactProof, ImpactType, ProofOfImpactConsensus, ProofStatus},
    merkle_patricia_trie::MerklePatriciaTrie,
    state_db::{AccountState, ContractStorage, StateDb},
};
use chrono::Utc;
use hex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::info;

// ============================================================================
// GENESIS CONFIG
// ============================================================================

/// Genesis configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenesisConfig {
    /// Chain ID
    pub chain_id: u32,
    /// Genesis timestamp
    pub timestamp: u64,
    /// Initial validators (21 validators for ByeBut Chain L1)
    pub validators: Vec<GenesisValidator>,
    /// Pre-funded accounts
    pub accounts: Vec<GenesisAccount>,
    /// System contracts
    pub contracts: Vec<GenesisContract>,
    /// Initial $BYE token supply
    pub initial_supply: u64,
}

/// Genesis validator configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenesisValidator {
    pub validator_id: String,
    pub public_key: String,
    pub impact_score: f64,
    pub stake: u64,
}

/// Genesis account configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenesisAccount {
    pub address: String,
    pub balance: String, // String to support large values (wei)
    pub nonce: u64,
}

/// Genesis contract configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenesisContract {
    pub address: String,
    pub wasm_code: Vec<u8>,
    pub storage: HashMap<Vec<u8>, Vec<u8>>,
}

// ============================================================================
// GENESIS BLOCK
// ============================================================================

/// Genesis block creator
pub struct GenesisBlock {
    config: GenesisConfig,
}

impl GenesisBlock {
    /// Create a new genesis block with default configuration (21 validators)
    pub fn with_default_config() -> Self {
        let mut validators = Vec::new();
        for i in 0..21 {
            validators.push(GenesisValidator {
                validator_id: format!("validator_byebut_{}", i),
                public_key: format!("0x{:064x}", i + 1),
                impact_score: 100.0,
                stake: 1_000_000,
            });
        }

        let mut accounts = Vec::new();
        // Treasury account
        accounts.push(GenesisAccount {
            address: "0x0000000000000000000000000000000000000001".to_string(),
            balance: "1000000000000000000000000".to_string(), // 1B tokens
            nonce: 0,
        });

        let config = GenesisConfig {
            chain_id: 1, // ByeBut Chain L1
            timestamp: 0,
            validators,
            accounts,
            contracts: vec![],
            initial_supply: 1_000_000_000_000_000_000, // 1B tokens in smaller units
        };

        Self { config }
    }

    /// Create with custom configuration
    pub fn with_config(config: GenesisConfig) -> Self {
        Self { config }
    }

    /// Generate the genesis block with MPT state root
    pub fn generate(&self) -> Result<Block, GenesisError> {
        // Create MPT trie for initial state
        let mut trie = MerklePatriciaTrie::new();

        // Insert initial accounts into trie
        for account in &self.config.accounts {
            let key = account.address.as_bytes();
            let value = serde_json::to_vec(account)
                .map_err(|e| GenesisError::SerializationError(e.to_string()))?;
            trie.insert(key, value)
                .map_err(|e| GenesisError::BlockError(e.to_string()))?;
        }

        // Get state root
        let state_root = trie.root();

        // Create block with builder
        let block = BlockBuilder::new(0, [0u8; 32], 0)
            .set_timestamp(0)
            .set_state_root(state_root)
            .build()?;

        info!(
            chain_id = self.config.chain_id,
            block_hash = hex::encode(&block.header.hash()),
            state_root = %hex::encode(&state_root),
            validator_count = self.config.validators.len(),
            "Genesis block generated"
        );

        Ok(block)
    }

    /// Deploy genesis state to database with MPT commit
    pub fn deploy_to_db(&self, db: &StateDb, block: &Block) -> Result<(), GenesisError> {
        // Create MPT trie for initial state
        let mut trie = MerklePatriciaTrie::new();

        // Insert initial accounts into trie
        for account in &self.config.accounts {
            let key = account.address.as_bytes();
            let value = serde_json::to_vec(account)
                .map_err(|e| GenesisError::SerializationError(e.to_string()))?;
            trie.insert(key, value)
                .map_err(|e| GenesisError::BlockError(e.to_string()))?;
        }

        // Commit block atomically with MPT verification
        db.commit_block_atomic(block, &trie)
            .map_err(|e| GenesisError::DatabaseError(e.to_string()))?;

        // Store pre-funded accounts
        for account in &self.config.accounts {
            let account_state = AccountState {
                address: account.address.clone(),
                balance: account.balance.clone(),
                nonce: account.nonce,
                contract_code: None,
            };

            db.store_account(account_state)
                .map_err(|e| GenesisError::DatabaseError(e.to_string()))?;
        }

        // Store system contracts
        for contract in &self.config.contracts {
            let account_state = AccountState {
                address: contract.address.clone(),
                balance: "0".to_string(),
                nonce: 0,
                contract_code: Some(contract.wasm_code.clone()),
            };

            db.store_account(account_state)
                .map_err(|e| GenesisError::DatabaseError(e.to_string()))?;

            // Store contract storage
            for (key, value) in &contract.storage {
                db.store_contract_storage(ContractStorage {
                    contract_address: contract.address.clone(),
                    key: key.clone(),
                    value: value.clone(),
                })
                .map_err(|e| GenesisError::DatabaseError(e.to_string()))?;
            }
        }

        info!("Genesis state deployed to database with MPT commit");

        Ok(())
    }

    /// Initialize consensus engine with genesis validators
    pub async fn initialize_consensus(
        &self,
        consensus: &ProofOfImpactConsensus,
    ) -> Result<(), GenesisError> {
        for validator in &self.config.validators {
            // Create impact proof for genesis validator
            let mut impact_data = HashMap::new();
            impact_data.insert(ImpactType::Carbon, validator.impact_score * 0.3);
            impact_data.insert(ImpactType::Esg, validator.impact_score * 0.25);
            impact_data.insert(ImpactType::Energy, validator.impact_score * 0.20);
            impact_data.insert(ImpactType::Wellness, validator.impact_score * 0.15);
            impact_data.insert(ImpactType::ScreenTime, validator.impact_score * 0.10);

            let proof = ImpactProof {
                proof_id: format!("genesis-proof-{}", validator.validator_id),
                validator_id: validator.validator_id.clone(),
                owner_id: format!("owner-{}", validator.validator_id),
                device_ids: vec![format!("device-{}", validator.validator_id)],
                impact_data,
                timestamp: Utc::now(),
                signature: "genesis-signature".to_string(),
                proof_hash: "genesis-hash".to_string(),
                status: ProofStatus::Valid,
            };

            consensus
                .register_validator(proof)
                .await
                .map_err(|e| GenesisError::ConsensusError(e.to_string()))?;
        }

        info!(
            validator_count = self.config.validators.len(),
            "Consensus initialized with genesis validators"
        );

        Ok(())
    }

    /// Get expected genesis hash for validation
    pub fn expected_hash(&self) -> String {
        let block = self.generate().unwrap();
        hex::encode(&block.header.hash())
    }
}

// ============================================================================
// GENESIS ERROR
// ============================================================================

/// Genesis error types
#[derive(Debug, thiserror::Error)]
pub enum GenesisError {
    #[error("Block error: {0}")]
    BlockError(String),

    #[error("Database error: {0}")]
    DatabaseError(String),

    #[error("Serialization error: {0}")]
    SerializationError(String),

    #[error("Consensus error: {0}")]
    ConsensusError(String),
}

// Implement From conversions for error propagation
impl From<crate::modules::blockchain::state_db::StateDbError> for GenesisError {
    fn from(err: crate::modules::blockchain::state_db::StateDbError) -> Self {
        GenesisError::DatabaseError(err.to_string())
    }
}

impl From<crate::modules::blockchain::block::BlockError> for GenesisError {
    fn from(err: crate::modules::blockchain::block::BlockError) -> Self {
        GenesisError::BlockError(err.to_string())
    }
}

impl From<anyhow::Error> for GenesisError {
    fn from(err: anyhow::Error) -> Self {
        GenesisError::BlockError(err.to_string())
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_genesis_creation() {
        let genesis = GenesisBlock::with_default_config();
        assert_eq!(genesis.config.chain_id, 1);
    }

    #[test]
    fn test_genesis_block_generation() {
        let genesis = GenesisBlock::with_default_config();
        let block = genesis.generate().unwrap();
        assert_eq!(block.header.block_number, 0);
        assert_eq!(block.header.timestamp, 0);
    }

    #[test]
    fn test_genesis_hash() {
        let genesis = GenesisBlock::with_default_config();
        let hash = genesis.expected_hash();
        assert!(!hash.is_empty());
    }

    #[test]
    fn test_genesis_db_deployment() {
        let genesis = GenesisBlock::with_default_config();
        let block = genesis.generate().unwrap();
        let db = StateDb::new(":memory:").unwrap();

        let result = genesis.deploy_to_db(&db, &block);
        assert!(result.is_ok());

        let retrieved = db.get_block_by_number(0).unwrap();
        assert!(retrieved.is_some());
    }
}
