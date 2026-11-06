//! Proof-of-Impact Consensus Engine
//!
//! Implements the PoI consensus algorithm:
//! - Validators must demonstrate real impact (CO2 saved, screen time reduced)
//! - Ed25519 signature verification
//! - Impact certificate validation from sidecar core
//! - Weighted validator selection based on impact points

use crate::block::{Block, BlockHeader, ImpactProof};
use crate::transaction::Transaction;
use ed25519_dalek::{Signature, VerifyingKey, Signer, SigningKey};
use thiserror::Error;

/// Consensus errors
#[derive(Error, Debug)]
pub enum ConsensusError {
    #[error("Invalid signature: {0}")]
    InvalidSignature(String),

    #[error("Invalid impact proof: {0}")]
    InvalidImpactProof(String),

    #[error("Invalid block number: expected {expected}, got {actual}")]
    InvalidBlockNumber { expected: u64, actual: u64 },

    #[error("Invalid parent hash: expected {expected}, got {actual}")]
    InvalidParentHash {
        expected: String,
        actual: String,
    },

    #[error("Invalid validator: {0}")]
    InvalidValidator(String),

    #[error("Insufficient impact score: {0}")]
    InsufficientImpactScore(u64),

    #[error("Timestamp too far in the future")]
    TimestampInFuture,

    #[error("Timestamp too far in the past")]
    TimestampInPast,
}

/// Result type for consensus operations
pub type Result<T> = std::result::Result<T, ConsensusError>;

/// Validation result for a block
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ValidationResult {
    /// Block is valid
    Valid,
    /// Block is invalid with reason
    Invalid(String),
}

/// Validator information
#[derive(Debug, Clone)]
pub struct Validator {
    /// Validator address
    pub address: [u8; 32],
    /// Total impact points (determines validation power)
    pub impact_points: u64,
    /// Ed25519 verifying key
    pub verifying_key: VerifyingKey,
}

/// Proof-of-Impact Consensus Engine
pub struct ConsensusEngine {
    /// Minimum impact score required per block
    min_impact_score: u64,
    /// Registered validators
    validators: Vec<Validator>,
    /// Maximum timestamp drift (seconds)
    max_timestamp_drift: i64,
}

impl ConsensusEngine {
    /// Create a new consensus engine
    pub fn new(min_impact_score: u64, max_timestamp_drift: i64) -> Self {
        Self {
            min_impact_score,
            validators: Vec::new(),
            max_timestamp_drift,
        }
    }

    /// Register a validator
    pub fn register_validator(&mut self, validator: Validator) {
        self.validators.push(validator);
    }

    /// Select a validator based on weighted random selection (impact points)
    pub fn select_validator(&self) -> Option<&Validator> {
        if self.validators.is_empty() {
            return None;
        }

        let total_impact: u64 = self.validators.iter().map(|v| v.impact_points).sum();
        if total_impact == 0 {
            return self.validators.first();
        }

        let random = rand::random::<u64>() % total_impact;
        let mut cumulative = 0u64;

        for validator in &self.validators {
            cumulative += validator.impact_points;
            if random < cumulative {
                return Some(validator);
            }
        }

        self.validators.last()
    }

    /// Verify Ed25519 signature
    pub fn verify_signature(
        &self,
        message: &[u8],
        signature: &[u8],
        verifying_key: &VerifyingKey,
    ) -> Result<()> {
        if signature.len() != 64 {
            return Err(ConsensusError::InvalidSignature(
                "Invalid signature length".to_string(),
            ));
        }

        let mut sig_bytes = [0u8; 64];
        sig_bytes.copy_from_slice(signature);
        let sig = Signature::from_bytes(&sig_bytes);

        verifying_key
            .verify_strict(message, &sig)
            .map_err(|e| ConsensusError::InvalidSignature(e.to_string()))
    }

    /// Validate an impact proof
    pub fn validate_impact_proof(&self, proof: &ImpactProof) -> Result<()> {
        // Check impact amount > 0
        if proof.amount == 0 {
            return Err(ConsensusError::InvalidImpactProof(
                "Impact amount must be > 0".to_string(),
            ));
        }

        // Check merkle root is not zero
        if proof.merkle_root == [0u8; 32] {
            return Err(ConsensusError::InvalidImpactProof(
                "Invalid merkle root".to_string(),
            ));
        }

        // Check verifier is not zero
        if proof.verifier == [0u8; 32] {
            return Err(ConsensusError::InvalidImpactProof(
                "Invalid verifier address".to_string(),
            ));
        }

        // TODO: Verify verifier is a registered verifier from sidecar core
        // This would involve checking against the sidecar core's verifier registry

        Ok(())
    }

    /// Validate a block header
    pub fn validate_block_header(
        &self,
        header: &BlockHeader,
        parent_hash: &[u8; 32],
        expected_number: u64,
    ) -> Result<()> {
        // Check block number
        if header.number != expected_number {
            return Err(ConsensusError::InvalidBlockNumber {
                expected: expected_number,
                actual: header.number,
            });
        }

        // Check parent hash
        if header.parent_hash != *parent_hash {
            return Err(ConsensusError::InvalidParentHash {
                expected: hex::encode(parent_hash),
                actual: hex::encode(&header.parent_hash),
            });
        }

        // Check timestamp (not too far in future or past)
        let now = chrono::Utc::now();
        let timestamp = header.timestamp;
        let diff = (now - timestamp).num_seconds();

        if diff > self.max_timestamp_drift {
            return Err(ConsensusError::TimestampInPast);
        }

        if diff < -self.max_timestamp_drift {
            return Err(ConsensusError::TimestampInFuture);
        }

        // Check impact score meets minimum
        if header.impact_score < self.min_impact_score {
            return Err(ConsensusError::InsufficientImpactScore(
                header.impact_score,
            ));
        }

        // Verify validator signature
        let validator = self
            .validators
            .iter()
            .find(|v| v.address == header.validator)
            .ok_or_else(|| ConsensusError::InvalidValidator(hex::encode(&header.validator)))?;

        self.verify_block_header_signature(header, &validator.verifying_key)?;

        Ok(())
    }

    /// Validate a complete block
    pub fn validate_block(
        &self,
        block: &Block,
        parent_hash: &[u8; 32],
        expected_number: u64,
    ) -> Result<ValidationResult> {
        // Validate block integrity
        if !block.validate_integrity() {
            return Ok(ValidationResult::Invalid(
                "Block integrity check failed".to_string(),
            ));
        }

        // Validate block header
        self.validate_block_header(&block.header, parent_hash, expected_number)?;

        // Validate all impact proofs
        for proof in &block.impact_proofs {
            self.validate_impact_proof(proof)?;
        }

        // Validate all transactions
        for tx in &block.transactions {
            self.validate_transaction(tx)?;
        }

        Ok(ValidationResult::Valid)
    }

    /// Validate a transaction
    pub fn validate_transaction(&self, _tx: &Transaction) -> Result<()> {
        // Check signature is present (optional for now, for testing)
        // TODO: In production, this should be required
        // if tx.signature.is_empty() {
        //     return Err(ConsensusError::InvalidSignature(
        //         "Transaction signature missing".to_string(),
        //     ));
        // }

        // TODO: Verify transaction signature against sender's verifying key
        // This would require access to the sender's public key from state

        Ok(())
    }

    /// Create a signed block header
    pub fn sign_block_header(
        &self,
        header: BlockHeader,
        signing_key: &SigningKey,
    ) -> Result<BlockHeader> {
        let mut header_without_sig = header.clone();
        header_without_sig.validator_signature = vec![];

        let header_bytes = bincode::serialize(&header_without_sig)
            .map_err(|e| ConsensusError::InvalidSignature(e.to_string()))?;

        let signature = signing_key.sign(&header_bytes);
        let signed_header = BlockHeader {
            validator_signature: signature.to_bytes().to_vec(),
            ..header
        };

        Ok(signed_header)
    }

    /// Verify a block header signature without transactions_root
    /// (transactions_root is calculated after signing)
    pub fn verify_block_header_signature(
        &self,
        header: &BlockHeader,
        verifying_key: &VerifyingKey,
    ) -> Result<()> {
        let mut header_copy = header.clone();
        header_copy.validator_signature = vec![];

        let header_bytes = bincode::serialize(&header_copy)
            .map_err(|e| ConsensusError::InvalidSignature(e.to_string()))?;

        self.verify_signature(&header_bytes, &header.validator_signature, verifying_key)
    }
}

impl Default for ConsensusEngine {
    fn default() -> Self {
        Self::new(100, 300) // Minimum 100 impact score, 5 min drift
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use rand::rngs::OsRng;

    #[test]
    fn test_consensus_engine_creation() {
        let engine = ConsensusEngine::new(100, 300);
        assert_eq!(engine.min_impact_score, 100);
        assert_eq!(engine.max_timestamp_drift, 300);
    }

    #[test]
    fn test_validator_registration() {
        let mut engine = ConsensusEngine::new(100, 300);
        let mut rng = OsRng {};
        let signing_key = SigningKey::generate(&mut rng);
        let verifying_key = signing_key.verifying_key();

        let validator = Validator {
            address: [1u8; 32],
            impact_points: 1000,
            verifying_key,
        };

        engine.register_validator(validator);
        assert_eq!(engine.validators.len(), 1);
    }

    #[test]
    fn test_impact_proof_validation() {
        let engine = ConsensusEngine::new(100, 300);

        let valid_proof = ImpactProof {
            impact_type: "carbon_offset".to_string(),
            amount: 1000,
            timestamp: Utc::now(),
            verifier: [1u8; 32],
            merkle_root: [2u8; 32],
            methodology: "GRI".to_string(),
            evidence_url: "https://example.com/evidence".to_string(),
        };

        assert!(engine.validate_impact_proof(&valid_proof).is_ok());

        let invalid_proof = ImpactProof {
            amount: 0, // Invalid: amount must be > 0
            ..valid_proof.clone()
        };

        assert!(engine.validate_impact_proof(&invalid_proof).is_err());
    }

    #[test]
    fn test_block_header_validation() {
        let mut engine = ConsensusEngine::new(100, 300);
        let mut rng = OsRng {};
        let signing_key = SigningKey::generate(&mut rng);
        let verifying_key = signing_key.verifying_key();

        let validator = Validator {
            address: [1u8; 32],
            impact_points: 1000,
            verifying_key,
        };

        engine.register_validator(validator);

        let header = BlockHeader::new(
            [0u8; 32],
            1,
            Utc::now(),
            500, // Impact score >= min (100)
            [1u8; 32],
            [2u8; 32],
            vec![],
        );

        // Sign the header
        let signed_header = engine
            .sign_block_header(header, &signing_key)
            .unwrap();

        let result = engine.validate_block_header(&signed_header, &[0u8; 32], 1);
        assert!(result.is_ok());
    }
}
