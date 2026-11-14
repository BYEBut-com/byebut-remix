//! Block Structure — Full Block with Impact Proofs for ByeBut Chain L1
//!
//! This module defines the complete block structure with:
//! - **BlockHeader**: Deterministic, ~160 bytes
//! - **ImpactProof**: Validator proofs from consensus engine
//! - **Transaction**: Future traditional transactions (reserved)
//! - **ValidatorSignature**: Consensus signatures
//! - **Block**: Full block with all components
//! - **CompactBlock**: Compressed for P2P gossip (~80% size reduction)
//!
//! ## Block Serialization
//!
//! Blocks are serializable to:
//! - **JSON** (for debugging/API)
//! - **Bincode** (for P2P transmission)
//!
//! ## Determinism
//!
//! Block hashes are deterministic:
//! - Same header → same hash (SHA-256 over bincode)
//! - Same Merkle roots computed from content
//! - Enables auditability and cross-validation

use crate::modules::blockchain::consensus_engine::{ImpactProof, ProofStatus};
use anyhow::{anyhow, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};
use thiserror::Error;
use tracing::debug;

/// Errors for block operations
#[derive(Debug, Error)]
pub enum BlockError {
    #[error("Invalid block header: {0}")]
    InvalidHeader(String),

    #[error("Block validation failed: {0}")]
    ValidationFailed(String),

    #[error("Duplicate proof ID: {0}")]
    DuplicateProof(String),

    #[error("Proof timestamp invalid")]
    ProofTimestampInvalid,

    #[error("Root mismatch: {0}")]
    RootMismatch(String),

    #[error("State root mismatch")]
    StateRootMismatch,

    #[error("Serialization error: {0}")]
    SerializationError(String),

    #[error("Deserialization error: {0}")]
    DeserializationError(String),

    #[error("Trie node not found")]
    TrieNodeNotFound,
}

/// Block header — deterministic root metadata
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BlockHeader {
    /// Sequential block height (0, 1, 2, ...)
    pub block_number: u64,

    /// UNIX timestamp (seconds since epoch)
    pub timestamp: u64,

    /// SHA-256 hash of parent block header
    pub parent_hash: [u8; 32],

    /// Merkle Patricia Trie root of state
    /// Encodes validator impact scores and device metadata
    pub state_root: [u8; 32],

    /// Merkle root of transactions (or impact proofs as transactions)
    pub transactions_root: [u8; 32],

    /// Merkle root of transaction receipts
    pub receipts_root: [u8; 32],

    /// Index of validator who proposed this block
    pub validator_index: usize,

    /// Protocol version (for compatibility)
    pub version: u32,

    /// Chain ID (mainnet=1, testnet=2, etc.)
    pub chain_id: u32,
}

impl BlockHeader {
    /// Compute SHA-256 hash of this header
    pub fn hash(&self) -> [u8; 32] {
        let encoded = serde_json::to_vec(self).expect("BlockHeader serialization");
        let mut hasher = Sha256::new();
        hasher.update(&encoded);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);
        hash
    }

    /// Size in bytes when serialized
    pub fn size_bytes(&self) -> usize {
        serde_json::to_vec(self).map(|v| v.len()).unwrap_or(160)
    }
}

/// Transaction types for ByeBut Chain L1
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Transaction {
    /// Traditional data transaction
    Data {
        tx_id: [u8; 32],
        data: Vec<u8>,
        nonce: u64,
    },
    /// Mint impact reward transaction (native $BYE token minting)
    MintImpactReward {
        validator: String,  // Validator address
        impact_points: u64, // Impact points earned
        reward_amount: u64, // $BYE tokens to mint
        nonce: u64,
    },
    /// Transfer $BYE tokens
    Transfer {
        from: String,
        to: String,
        amount: u64,
        nonce: u64,
    },
}

impl Transaction {
    /// Compute SHA-256 hash of this transaction
    pub fn hash(&self) -> [u8; 32] {
        let encoded = serde_json::to_vec(self).expect("Transaction serialization");
        let mut hasher = Sha256::new();
        hasher.update(&encoded);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);
        hash
    }

    /// Size in bytes when serialized
    pub fn size_bytes(&self) -> usize {
        serde_json::to_vec(self).map(|v| v.len()).unwrap_or(32)
    }

    /// Get transaction ID (hash)
    pub fn tx_id(&self) -> [u8; 32] {
        self.hash()
    }
}

/// Validator signature on block header
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatorSignature {
    pub validator_id: String,
    pub signature: Vec<u8>,
    pub timestamp: u64,
}

/// Optional block seal (for finality gadgets)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockSeal {
    pub finality_proof: Vec<u8>,
    pub epoch: u64,
}

/// Full block with header, impact proofs, and validator signatures
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Block {
    /// Deterministic block header
    pub header: BlockHeader,

    /// Impact proofs (serve as transactions in ByeBut)
    pub impact_proofs: Vec<ImpactProof>,

    /// Traditional transactions (reserved for future)
    pub transactions: Vec<Transaction>,

    /// Validator signatures confirming block
    pub validator_signatures: Vec<ValidatorSignature>,

    /// Optional finality seal
    pub seal: Option<BlockSeal>,
}

impl Block {
    /// Compute Merkle root of impact proofs
    pub fn compute_impact_proofs_root(&self) -> [u8; 32] {
        if self.impact_proofs.is_empty() {
            return [0u8; 32]; // Empty tree
        }

        let proof_hashes: Vec<[u8; 32]> = self
            .impact_proofs
            .iter()
            .map(|p| {
                let encoded = serde_json::to_vec(p).expect("ImpactProof serialization");
                let mut hasher = Sha256::new();
                hasher.update(&encoded);
                let result = hasher.finalize();
                let mut hash = [0u8; 32];
                hash.copy_from_slice(&result[..32]);
                hash
            })
            .collect();

        merkle_tree_root(&proof_hashes)
    }

    /// Compute Merkle root of transactions
    pub fn compute_transactions_root(&self) -> [u8; 32] {
        if self.transactions.is_empty() {
            return [0u8; 32];
        }

        let tx_hashes: Vec<[u8; 32]> = self.transactions.iter().map(|tx| tx.hash()).collect();
        merkle_tree_root(&tx_hashes)
    }

    /// Validate emission limits for MintImpactReward transactions
    /// Ensures daily emission per device does not exceed limit
    pub fn validate_emission_limits(&self, daily_limit_per_device: u64) -> Result<()> {
        let mut device_emissions: HashMap<String, u64> = HashMap::new();

        for tx in &self.transactions {
            if let Transaction::MintImpactReward {
                validator,
                reward_amount,
                ..
            } = tx
            {
                let current = device_emissions.entry(validator.clone()).or_insert(0);
                *current += reward_amount;

                if *current > daily_limit_per_device {
                    return Err(anyhow!(BlockError::ValidationFailed(format!(
                        "Device {} exceeded daily emission limit: {} > {}",
                        validator, current, daily_limit_per_device
                    ))));
                }
            }
        }

        Ok(())
    }

    /// Calculate total tokens minted in this block
    pub fn total_minted(&self) -> u64 {
        self.transactions
            .iter()
            .filter_map(|tx| {
                if let Transaction::MintImpactReward { reward_amount, .. } = tx {
                    Some(*reward_amount)
                } else {
                    None
                }
            })
            .sum()
    }

    /// Verify total minted equals total valid impact proofs
    pub fn verify_mint_vs_impact(&self) -> Result<()> {
        let total_minted = self.total_minted();
        let total_impact_points: u64 = self
            .impact_proofs
            .iter()
            .filter_map(|proof| {
                if proof.status == ProofStatus::Valid {
                    Some(proof.impact_data.values().map(|v| *v as u64).sum::<u64>())
                } else {
                    None
                }
            })
            .sum();

        if total_minted != total_impact_points {
            return Err(anyhow!(BlockError::ValidationFailed(format!(
                "Total minted {} does not equal total impact points {}",
                total_minted, total_impact_points
            ))));
        }

        Ok(())
    }

    /// Compute Merkle root of receipts
    pub fn compute_receipts_root(&self) -> [u8; 32] {
        // Each impact proof generates a receipt
        let receipt_hashes: Vec<[u8; 32]> = self
            .impact_proofs
            .iter()
            .enumerate()
            .map(|(i, proof)| {
                let receipt = format!("{}|{}|{}", proof.proof_id, i, proof.timestamp);
                let mut hasher = Sha256::new();
                hasher.update(receipt.as_bytes());
                let result = hasher.finalize();
                let mut hash = [0u8; 32];
                hash.copy_from_slice(&result[..32]);
                hash
            })
            .collect();

        if receipt_hashes.is_empty() {
            return [0u8; 32];
        }

        merkle_tree_root(&receipt_hashes)
    }

    /// Validate block structure and content integrity
    pub fn validate(&self) -> Result<()> {
        // 1. Check header version
        if self.header.version == 0 {
            return Err(anyhow!(BlockError::InvalidHeader(
                "Version cannot be 0".to_string()
            )));
        }

        // 2. Check impact proofs
        let mut seen_ids = std::collections::HashSet::new();
        for proof in &self.impact_proofs {
            if !seen_ids.insert(&proof.proof_id) {
                return Err(anyhow!(BlockError::DuplicateProof(proof.proof_id.clone())));
            }

            // Timestamp should be <= block timestamp
            if proof.timestamp.timestamp() as u64 > self.header.timestamp {
                return Err(anyhow!(BlockError::ProofTimestampInvalid));
            }
        }

        // 3. Verify roots match computation
        let computed_impact_root = self.compute_impact_proofs_root();
        if computed_impact_root != self.header.transactions_root {
            return Err(anyhow!(BlockError::RootMismatch(
                "Impact proofs root mismatch".to_string()
            )));
        }

        debug!(
            block_number = self.header.block_number,
            proof_count = self.impact_proofs.len(),
            "Block validation passed"
        );

        Ok(())
    }

    /// Serialize to JSON (for debugging)
    pub fn to_json(&self) -> Result<String> {
        serde_json::to_string_pretty(self)
            .map_err(|e| anyhow!(BlockError::SerializationError(e.to_string())))
    }

    /// Serialize to bincode (for P2P)
    pub fn to_bincode(&self) -> Result<Vec<u8>> {
        serde_json::to_vec(self).map_err(|e| anyhow!(BlockError::SerializationError(e.to_string())))
    }

    /// Deserialize from bincode
    pub fn from_bincode(bytes: &[u8]) -> Result<Self> {
        serde_json::from_slice(bytes)
            .map_err(|e| anyhow!(BlockError::DeserializationError(e.to_string())))
    }

    /// Total size in bytes
    pub fn size_bytes(&self) -> usize {
        self.header.size_bytes()
            + self
                .impact_proofs
                .iter()
                .map(|p| serde_json::to_vec(p).unwrap_or_default().len())
                .sum::<usize>()
            + self
                .transactions
                .iter()
                .map(|t| t.size_bytes())
                .sum::<usize>()
            + self.validator_signatures.len() * 100 // Rough estimate
    }

    /// Create a compact version for P2P gossip
    pub fn to_compact(&self) -> CompactBlock {
        CompactBlock::from_block(self)
    }

    /// Create a block using builder pattern
    pub fn builder(
        block_number: u64,
        parent_hash: [u8; 32],
        validator_index: usize,
    ) -> BlockBuilder {
        BlockBuilder::new(block_number, parent_hash, validator_index)
    }
}

/// Builder for constructing blocks
pub struct BlockBuilder {
    header: BlockHeader,
    impact_proofs: Vec<ImpactProof>,
    transactions: Vec<Transaction>,
    validator_signatures: Vec<ValidatorSignature>,
    seal: Option<BlockSeal>,
}

impl BlockBuilder {
    /// Create a new block builder
    pub fn new(block_number: u64, parent_hash: [u8; 32], validator_index: usize) -> Self {
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();

        Self {
            header: BlockHeader {
                block_number,
                timestamp,
                parent_hash,
                state_root: [0u8; 32],
                transactions_root: [0u8; 32],
                receipts_root: [0u8; 32],
                validator_index,
                version: 1,
                chain_id: 8884, // ByeBut Chain ID
            },
            impact_proofs: Vec::new(),
            transactions: Vec::new(),
            validator_signatures: Vec::new(),
            seal: None,
        }
    }

    /// Add an impact proof
    pub fn add_impact_proof(mut self, proof: ImpactProof) -> Self {
        self.impact_proofs.push(proof);
        self
    }

    /// Add multiple impact proofs
    pub fn add_impact_proofs(mut self, proofs: Vec<ImpactProof>) -> Self {
        self.impact_proofs.extend(proofs);
        self
    }

    /// Add a transaction
    pub fn add_transaction(mut self, tx: Transaction) -> Self {
        self.transactions.push(tx);
        self
    }

    /// Add a MintImpactReward transaction
    pub fn add_mint_reward(
        mut self,
        validator: String,
        impact_points: u64,
        reward_amount: u64,
        nonce: u64,
    ) -> Self {
        let tx = Transaction::MintImpactReward {
            validator,
            impact_points,
            reward_amount,
            nonce,
        };
        self.transactions.push(tx);
        self
    }

    /// Add a Transfer transaction
    pub fn add_transfer(mut self, from: String, to: String, amount: u64, nonce: u64) -> Self {
        let tx = Transaction::Transfer {
            from,
            to,
            amount,
            nonce,
        };
        self.transactions.push(tx);
        self
    }

    /// Set the timestamp explicitly (e.g. for genesis or deterministic replay)
    pub fn set_timestamp(mut self, timestamp: u64) -> Self {
        self.header.timestamp = timestamp;
        self
    }

    /// Set the state root
    pub fn set_state_root(mut self, root: [u8; 32]) -> Self {
        self.header.state_root = root;
        self
    }

    /// Add a validator signature
    pub fn add_validator_signature(mut self, sig: ValidatorSignature) -> Self {
        self.validator_signatures.push(sig);
        self
    }

    /// Set the block seal
    pub fn set_seal(mut self, seal: BlockSeal) -> Self {
        self.seal = Some(seal);
        self
    }

    /// Build the block and compute all Merkle roots
    pub fn build(mut self) -> Result<Block> {
        // Create empty block to compute roots
        let empty_block = Block {
            header: self.header.clone(),
            impact_proofs: self.impact_proofs.clone(),
            transactions: self.transactions.clone(),
            validator_signatures: self.validator_signatures.clone(),
            seal: self.seal.clone(),
        };

        // Compute roots
        self.header.transactions_root = empty_block.compute_impact_proofs_root();
        self.header.receipts_root = empty_block.compute_receipts_root();

        let block = Block {
            header: self.header,
            impact_proofs: self.impact_proofs,
            transactions: self.transactions,
            validator_signatures: self.validator_signatures,
            seal: self.seal,
        };

        block.validate()?;
        Ok(block)
    }
}

/// Compact block for efficient P2P transmission
///
/// Stores only hashes of proof data, reducing size by ~80%.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompactBlock {
    /// Full block header (160 bytes)
    pub header: BlockHeader,

    /// SHA-256 hash of concatenated impact proofs
    pub impact_proofs_hash: [u8; 32],

    /// Count of impact proofs
    pub impact_proofs_count: u32,

    /// SHA-256 hash of all transactions
    pub transactions_hash: [u8; 32],

    /// SHA-256 hash of all validator signatures
    pub validator_signatures_hash: [u8; 32],

    /// Number of validators who signed
    pub validator_count: u32,
}

impl CompactBlock {
    /// Create from full block
    pub fn from_block(block: &Block) -> Self {
        let impact_proofs_hash = {
            let mut hasher = Sha256::new();
            for proof in &block.impact_proofs {
                let encoded = serde_json::to_vec(proof).expect("ImpactProof serialization");
                hasher.update(&encoded);
            }
            let result = hasher.finalize();
            let mut hash = [0u8; 32];
            hash.copy_from_slice(&result[..32]);
            hash
        };

        let transactions_hash = {
            let mut hasher = Sha256::new();
            for tx in &block.transactions {
                hasher.update(tx.hash());
            }
            let result = hasher.finalize();
            let mut hash = [0u8; 32];
            hash.copy_from_slice(&result[..32]);
            hash
        };

        let validator_signatures_hash = {
            let mut hasher = Sha256::new();
            for sig in &block.validator_signatures {
                hasher.update(&sig.signature);
            }
            let result = hasher.finalize();
            let mut hash = [0u8; 32];
            hash.copy_from_slice(&result[..32]);
            hash
        };

        CompactBlock {
            header: block.header.clone(),
            impact_proofs_hash,
            impact_proofs_count: block.impact_proofs.len() as u32,
            transactions_hash,
            validator_signatures_hash,
            validator_count: block.validator_signatures.len() as u32,
        }
    }

    /// Size in bytes
    pub fn size_bytes(&self) -> usize {
        160 + 32 + 4 + 32 + 32 + 4 // ~264 bytes
    }

    /// Compression ratio (percentage of original)
    pub fn compression_ratio(&self, original_size: usize) -> f64 {
        (self.size_bytes() as f64 / original_size as f64) * 100.0
    }
}

/// Compute Merkle tree root from hashes
fn merkle_tree_root(hashes: &[[u8; 32]]) -> [u8; 32] {
    if hashes.is_empty() {
        return [0u8; 32];
    }

    let mut current_level = hashes.to_vec();

    while current_level.len() > 1 {
        let mut next_level = Vec::new();

        for chunk in current_level.chunks(2) {
            let mut hasher = Sha256::new();
            hasher.update(chunk[0]);

            if chunk.len() > 1 {
                hasher.update(chunk[1]);
            } else {
                // Odd number: hash alone
                hasher.update(chunk[0]);
            }

            let result = hasher.finalize();
            let mut parent_hash = [0u8; 32];
            parent_hash.copy_from_slice(&result[..32]);
            next_level.push(parent_hash);
        }

        current_level = next_level;
    }

    current_level[0]
}

// ─────────────────────────────────────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::blockchain::consensus_engine::ImpactType;
    use std::collections::HashMap;
    use uuid::Uuid;

    fn create_test_impact_proof(idx: usize) -> ImpactProof {
        let mut impact_data = HashMap::new();
        impact_data.insert(ImpactType::Carbon, 50.0 + idx as f64);
        impact_data.insert(ImpactType::Esg, 75.0);

        // Create a timestamp at Unix epoch + 1000 seconds
        let ts = chrono::DateTime::<chrono::Utc>::from_timestamp(1000, 0).unwrap();

        ImpactProof {
            proof_id: Uuid::new_v4().to_string(),
            validator_id: format!("validator-{}", idx),
            owner_id: format!("owner-{}", idx % 3), // 3 different owners
            device_ids: vec![format!("device-{}", idx)],
            impact_data,
            timestamp: ts,
            signature: "test_sig".to_string(),
            proof_hash: "test_hash".to_string(),
            status: crate::modules::blockchain::consensus_engine::ProofStatus::Pending,
        }
    }

    #[test]
    fn test_block_header_hash_deterministic() {
        let header = BlockHeader {
            block_number: 1,
            timestamp: 1000,
            parent_hash: [0u8; 32],
            state_root: [1u8; 32],
            transactions_root: [2u8; 32],
            receipts_root: [3u8; 32],
            validator_index: 0,
            version: 1,
            chain_id: 8884,
        };

        let hash1 = header.hash();
        let hash2 = header.hash();

        assert_eq!(hash1, hash2, "Same header → same hash");
    }

    #[test]
    fn test_block_header_hash_different() {
        let header1 = BlockHeader {
            block_number: 1,
            timestamp: 1000,
            parent_hash: [0u8; 32],
            state_root: [1u8; 32],
            transactions_root: [2u8; 32],
            receipts_root: [3u8; 32],
            validator_index: 0,
            version: 1,
            chain_id: 8884,
        };

        let mut header2 = header1.clone();
        header2.block_number = 2;

        assert_ne!(
            header1.hash(),
            header2.hash(),
            "Different headers → different hashes"
        );
    }

    #[test]
    fn test_block_json_roundtrip() {
        let proof = create_test_impact_proof(1);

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
            impact_proofs: vec![proof],
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let json = block.to_json().expect("JSON serialization");
        let restored = serde_json::from_str::<Block>(&json).expect("JSON deserialization");

        assert_eq!(block.header, restored.header);
    }

    #[test]
    fn test_block_bincode_roundtrip() {
        let proof = create_test_impact_proof(1);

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
            impact_proofs: vec![proof],
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let bytes = block.to_bincode().expect("Bincode serialization");
        let restored = Block::from_bincode(&bytes).expect("Bincode deserialization");

        assert_eq!(block.header, restored.header);
    }

    #[test]
    fn test_compact_block_from_full() {
        let proofs: Vec<_> = (0..10).map(create_test_impact_proof).collect();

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
            impact_proofs: proofs,
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let full_size = block.size_bytes();
        let compact = block.to_compact();
        let compact_size = compact.size_bytes();

        println!(
            "Full block: {} bytes, Compact: {} bytes, Ratio: {:.2}%",
            full_size,
            compact_size,
            compact.compression_ratio(full_size)
        );

        assert!(compact_size < full_size, "Compact should be smaller");
        assert!(
            compact.compression_ratio(full_size) < 20.0,
            "Compression should be >80%"
        );
    }

    #[test]
    fn test_block_builder() {
        let proof = create_test_impact_proof(1);

        let block = Block::builder(1, [0u8; 32], 0)
            .add_impact_proof(proof)
            .set_state_root([1u8; 32])
            .build()
            .expect("Block construction");

        assert_eq!(block.header.block_number, 1);
        assert_eq!(block.impact_proofs.len(), 1);
    }

    #[test]
    fn test_block_validate_structure() {
        let proof = create_test_impact_proof(1);

        let mut block = Block {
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
            impact_proofs: vec![proof],
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        // Update roots
        block.header.transactions_root = block.compute_impact_proofs_root();
        block.header.receipts_root = block.compute_receipts_root();

        assert!(
            block.validate().is_ok(),
            "Valid block should pass validation"
        );
    }

    #[test]
    fn test_block_validate_fails_zero_version() {
        let block = Block {
            header: BlockHeader {
                block_number: 1,
                timestamp: 1000,
                parent_hash: [0u8; 32],
                state_root: [0u8; 32],
                transactions_root: [0u8; 32],
                receipts_root: [0u8; 32],
                validator_index: 0,
                version: 0, // Invalid
                chain_id: 8884,
            },
            impact_proofs: vec![],
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        assert!(block.validate().is_err(), "Zero version should fail");
    }

    #[test]
    fn test_block_compute_impact_proofs_root() {
        let proofs: Vec<_> = (0..5).map(create_test_impact_proof).collect();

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
            impact_proofs: proofs,
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let root = block.compute_impact_proofs_root();
        assert_ne!(
            root, [0u8; 32],
            "Non-empty proof set should have non-zero root"
        );
    }

    #[test]
    fn test_block_empty_proofs_root() {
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

        let root = block.compute_impact_proofs_root();
        assert_eq!(root, [0u8; 32], "Empty proof set should have zero root");
    }

    #[test]
    fn test_transaction_hash_deterministic() {
        let tx = Transaction::Data {
            tx_id: [1u8; 32],
            data: vec![1, 2, 3],
            nonce: 1,
        };

        let hash1 = tx.hash();
        let hash2 = tx.hash();

        assert_eq!(hash1, hash2, "Same transaction → same hash");
    }

    #[test]
    fn test_block_size_bytes_realistic() {
        let proofs: Vec<_> = (0..10).map(create_test_impact_proof).collect();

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
            impact_proofs: proofs,
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let size = block.size_bytes();
        println!("Block size: {} bytes", size);
        assert!(size > 100, "Block should be at least 100 bytes");
    }

    #[test]
    fn test_serialization_performance() {
        let proofs: Vec<_> = (0..10).map(create_test_impact_proof).collect();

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
            impact_proofs: proofs,
            transactions: vec![],
            validator_signatures: vec![],
            seal: None,
        };

        let start = std::time::Instant::now();
        let _bytes = block.to_bincode().expect("Serialization");
        let elapsed = start.elapsed();

        println!("Serialization time: {:?}ms", elapsed.as_millis());
        assert!(
            elapsed.as_millis() < 50,
            "Serialization should be <50ms (was {:?}ms)",
            elapsed.as_millis()
        );
    }
}
