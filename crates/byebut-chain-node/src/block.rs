//! Block and BlockHeader structures for ByeBut Chain
//!
//! Implements Merkle Patricia Trie-compatible block structure with:
//! - SHA-256 hashing
//! - Proof-of-Impact fields
//! - Ed25519 validator signatures

use crate::transaction::Transaction;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt;

/// Address type (32 bytes)
pub type Address = [u8; 32];

/// Hash type (SHA-256, 32 bytes)
pub type Hash = [u8; 32];

/// Impact proof structure for Proof-of-Impact consensus
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ImpactProof {
    /// Type of impact (CO2 saved, screen time reduced, etc.)
    pub impact_type: String,
    /// Amount of impact (in base units)
    pub amount: u64,
    /// Timestamp of impact measurement
    pub timestamp: DateTime<Utc>,
    /// Verifier address (who certified this impact)
    pub verifier: Address,
    /// Merkle root of impact evidence
    pub merkle_root: Hash,
    /// Methodology used (GRI, SASB, ISO 50001, etc.)
    pub methodology: String,
    /// Link to external evidence
    pub evidence_url: String,
}

/// Block header contains metadata and consensus information
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct BlockHeader {
    /// Hash of the previous block
    pub parent_hash: Hash,
    /// Block number
    pub number: u64,
    /// Block timestamp
    pub timestamp: DateTime<Utc>,
    /// Total impact score of this block (sum of all impact proofs)
    pub impact_score: u64,
    /// Validator address (who created this block)
    pub validator: Address,
    /// State root (Merkle Patricia Trie root)
    pub state_root: Hash,
    /// Validator signature (Ed25519)
    pub validator_signature: Vec<u8>,
}

impl BlockHeader {
    /// Calculate the hash of this block header
    pub fn hash(&self) -> Hash {
        let mut hasher = Sha256::new();
        let serialized = bincode::serialize(self).expect("Failed to serialize header");
        hasher.update(&serialized);
        hasher.finalize().into()
    }

    /// Create a new block header
    pub fn new(
        parent_hash: Hash,
        number: u64,
        timestamp: DateTime<Utc>,
        impact_score: u64,
        validator: Address,
        state_root: Hash,
        validator_signature: Vec<u8>,
    ) -> Self {
        Self {
            parent_hash,
            number,
            timestamp,
            impact_score,
            validator,
            state_root,
            validator_signature,
        }
    }
}

/// Block structure containing header, transactions, and impact proofs
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Block {
    /// Block header
    pub header: BlockHeader,
    /// Transactions in this block
    pub transactions: Vec<Transaction>,
    /// Impact proofs (Proof-of-Impact consensus data)
    pub impact_proofs: Vec<ImpactProof>,
    /// Merkle root of transactions
    pub transactions_root: Hash,
}

impl Block {
    /// Create a new block
    pub fn new(
        header: BlockHeader,
        transactions: Vec<Transaction>,
        impact_proofs: Vec<ImpactProof>,
    ) -> Self {
        let transactions_root = Self::calculate_transactions_root(&transactions);

        Self {
            header,
            transactions,
            impact_proofs,
            transactions_root,
        }
    }

    /// Calculate the Merkle root of transactions
    fn calculate_transactions_root(transactions: &[Transaction]) -> Hash {
        if transactions.is_empty() {
            return [0u8; 32];
        }

        let mut hasher = Sha256::new();
        for tx in transactions {
            let tx_hash = tx.hash();
            hasher.update(&tx_hash);
        }
        hasher.finalize().into()
    }

    /// Calculate the total impact score from impact proofs
    pub fn calculate_impact_score(&self) -> u64 {
        self.impact_proofs.iter().map(|proof| proof.amount).sum()
    }

    /// Get the block hash (hash of header)
    pub fn hash(&self) -> Hash {
        self.header.hash()
    }

    /// Validate block integrity
    pub fn validate_integrity(&self) -> bool {
        // Check transactions root
        let calculated_root = Self::calculate_transactions_root(&self.transactions);
        if calculated_root != self.transactions_root {
            return false;
        }

        // Check impact score matches
        let calculated_score = self.calculate_impact_score();
        if calculated_score != self.header.impact_score {
            return false;
        }

        // Note: validator signature is not checked here as it requires external key verification
        // Signature validation is done in ConsensusEngine

        true
    }
}

impl fmt::Display for Block {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "Block #{} (hash: {}, impact: {}, txs: {})",
            self.header.number,
            hex::encode(self.hash()),
            self.header.impact_score,
            self.transactions.len()
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_block_header_hash() {
        let header = BlockHeader::new(
            [0u8; 32],
            1,
            Utc::now(),
            1000,
            [1u8; 32],
            [2u8; 32],
            vec![],
        );

        let hash = header.hash();
        assert_ne!(hash, [0u8; 32]);
    }

    #[test]
    fn test_block_validate_integrity() {
        let header = BlockHeader::new(
            [0u8; 32],
            1,
            Utc::now(),
            0, // Empty block has 0 impact
            [1u8; 32],
            [2u8; 32],
            vec![],
        );

        let block = Block::new(header, vec![], vec![]);
        assert!(block.validate_integrity());
    }
}
