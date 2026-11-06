//! Integration tests for ByeBut Chain Node
//!
//! Tests:
//! - Genesis block creation
//! - Block validation with Proof-of-Impact
//! - Multi-block chain validation
//! - Mempool integration

use crate::block::{Block, BlockHeader, ImpactProof};
use crate::consensus::{ConsensusEngine, Validator, ValidationResult};
use crate::mempool::Mempool;
use crate::transaction::{ImpactType, Methodology, Transaction, TransactionType};
use chrono::{Duration, Utc};
use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;

/// Create a genesis block
fn create_genesis_block(validator: &Validator, signing_key: &SigningKey) -> Block {
    let header = BlockHeader::new(
        [0u8; 32], // Genesis has no parent
        0,         // Block number 0
        Utc::now(),
        0, // Genesis has no impact proofs initially
        validator.address,
        [0u8; 32], // Genesis state root
        vec![],
    );

    let mut block = Block::new(header, vec![], vec![]);

    // Sign the header after block creation (transactions_root is now calculated)
    let engine = ConsensusEngine::new(0, 300); // Minimum 0 for genesis
    let signed_header = engine
        .sign_block_header(block.header.clone(), signing_key)
        .unwrap();

    block.header = signed_header;
    block
}

/// Create a block with transactions and impact proofs
fn create_block(
    parent_hash: [u8; 32],
    number: u64,
    validator: &Validator,
    signing_key: &SigningKey,
    transactions: Vec<Transaction>,
    impact_proofs: Vec<ImpactProof>,
) -> Block {
    let impact_score: u64 = impact_proofs.iter().map(|p| p.amount).sum();

    let header = BlockHeader::new(
        parent_hash,
        number,
        Utc::now(),
        impact_score,
        validator.address,
        [0u8; 32], // Placeholder state root
        vec![],
    );

    let mut block = Block::new(header, transactions, impact_proofs);

    // Sign the header after block creation (transactions_root is now calculated)
    let engine = ConsensusEngine::new(100, 300);
    let signed_header = engine
        .sign_block_header(block.header.clone(), signing_key)
        .unwrap();

    block.header = signed_header;
    block
}

#[tokio::test]
async fn test_genesis_block_creation() {
    let mut rng = OsRng {};
    let signing_key = SigningKey::generate(&mut rng);

    let validator = Validator {
        address: [1u8; 32],
        impact_points: 10000,
        verifying_key: signing_key.verifying_key(),
    };

    let genesis = create_genesis_block(&validator, &signing_key);

    // Verify genesis block properties
    assert_eq!(genesis.header.number, 0);
    assert_eq!(genesis.header.parent_hash, [0u8; 32]);
    assert_eq!(genesis.header.impact_score, 0); // Genesis has no impact proofs
    assert_eq!(genesis.transactions.len(), 0);
    assert_eq!(genesis.impact_proofs.len(), 0);

    // Verify integrity
    assert!(genesis.validate_integrity());
}

#[tokio::test]
async fn test_three_block_chain_validation() {
    let mut rng = OsRng {};
    let signing_key = SigningKey::generate(&mut rng);

    let validator = Validator {
        address: [1u8; 32],
        impact_points: 10000,
        verifying_key: signing_key.verifying_key(),
    };

    let mut engine = ConsensusEngine::new(0, 300); // Min 0 for genesis
    engine.register_validator(validator.clone());

    // Create genesis block
    let genesis = create_genesis_block(&validator, &signing_key);
    let genesis_hash = genesis.hash();

    // Validate genesis
    let result = engine.validate_block(&genesis, &[0u8; 32], 0);
    assert!(matches!(result, Ok(ValidationResult::Valid)));

    // Now use normal engine for subsequent blocks
    let mut engine = ConsensusEngine::new(100, 300);
    engine.register_validator(validator.clone());

    // Create Block 1 with impact proofs
    let impact_proof_1 = ImpactProof {
        impact_type: "carbon_offset".to_string(),
        amount: 500,
        timestamp: Utc::now(),
        verifier: [2u8; 32],
        merkle_root: [3u8; 32],
        methodology: "GRI".to_string(),
        evidence_url: "https://example.com/proof1".to_string(),
    };

    let tx_1 = Transaction::new(
        TransactionType::RecordImpact {
            entity: [4u8; 32],
            impact_type: ImpactType::CarbonOffset,
            amount: 500,
            proof: impact_proof_1.clone(),
        },
        0,
        vec![],
    );

    let block_1 = create_block(
        genesis_hash,
        1,
        &validator,
        &signing_key,
        vec![tx_1],
        vec![impact_proof_1],
    );

    let block_1_hash = block_1.hash();

    // Validate Block 1
    let result = engine.validate_block(&block_1, &genesis_hash, 1);
    assert!(matches!(result, Ok(ValidationResult::Valid)));

    // Create Block 2 with more impact
    let impact_proof_2 = ImpactProof {
        impact_type: "screen_time_reduction".to_string(),
        amount: 1000,
        timestamp: Utc::now(),
        verifier: [5u8; 32],
        merkle_root: [6u8; 32],
        methodology: "SASB".to_string(),
        evidence_url: "https://example.com/proof2".to_string(),
    };

    let tx_2 = Transaction::new(
        TransactionType::RecordImpact {
            entity: [7u8; 32],
            impact_type: ImpactType::ScreenTimeReduction,
            amount: 1000,
            proof: impact_proof_2.clone(),
        },
        1,
        vec![],
    );

    let block_2 = create_block(
        block_1_hash,
        2,
        &validator,
        &signing_key,
        vec![tx_2],
        vec![impact_proof_2],
    );

    let block_2_hash = block_2.hash();

    // Validate Block 2
    let result = engine.validate_block(&block_2, &block_1_hash, 2);
    assert!(matches!(result, Ok(ValidationResult::Valid)));

    // Create Block 3 with carbon credit minting
    let impact_proof_3 = ImpactProof {
        impact_type: "energy_savings".to_string(),
        amount: 2000,
        timestamp: Utc::now(),
        verifier: [8u8; 32],
        merkle_root: [9u8; 32],
        methodology: "ISO50001".to_string(),
        evidence_url: "https://example.com/proof3".to_string(),
    };

    let tx_3 = Transaction::new(
        TransactionType::MintCarbonCredit {
            project: [10u8; 32],
            amount_tco2e: 100,
            methodology: Methodology::GRI,
        },
        2,
        vec![],
    );

    let block_3 = create_block(
        block_2_hash,
        3,
        &validator,
        &signing_key,
        vec![tx_3],
        vec![impact_proof_3],
    );

    // Validate Block 3
    let result = engine.validate_block(&block_3, &block_2_hash, 3);
    assert!(matches!(result, Ok(ValidationResult::Valid)));

    // Verify chain integrity
    assert_eq!(block_1.header.parent_hash, genesis_hash);
    assert_eq!(block_2.header.parent_hash, block_1_hash);
    assert_eq!(block_3.header.parent_hash, block_2_hash);

    // Verify impact scores
    assert_eq!(block_1.header.impact_score, 500);
    assert_eq!(block_2.header.impact_score, 1000);
    assert_eq!(block_3.header.impact_score, 2000);
}

#[tokio::test]
async fn test_mempool_integration() {
    let mempool = Mempool::default();

    // Add transactions to mempool
    let tx_1 = Transaction::new(
        TransactionType::Transfer {
            from: [0u8; 32],
            to: [1u8; 32],
            amount: 1000,
        },
        0,
        vec![],
    );

    let impact_proof = ImpactProof {
        impact_type: "carbon_offset".to_string(),
        amount: 500,
        timestamp: Utc::now(),
        verifier: [2u8; 32],
        merkle_root: [3u8; 32],
        methodology: "GRI".to_string(),
        evidence_url: "https://example.com".to_string(),
    };

    let tx_2 = Transaction::new(
        TransactionType::RecordImpact {
            entity: [4u8; 32],
            impact_type: ImpactType::CarbonOffset,
            amount: 500,
            proof: impact_proof,
        },
        1,
        vec![],
    );

    mempool.add_transaction(tx_1).unwrap();
    mempool.add_transaction(tx_2).unwrap();

    assert_eq!(mempool.size(), 2);

    // Get batch for block creation
    let batch = mempool.get_batch(10);
    assert_eq!(batch.len(), 2);

    // Impact transaction should come first (higher priority)
    assert!(matches!(batch[0].tx_type, TransactionType::RecordImpact { .. }));
    assert!(matches!(batch[1].tx_type, TransactionType::Transfer { .. }));

    // Mempool should be empty after drain
    assert_eq!(mempool.size(), 0);
}

#[tokio::test]
async fn test_validator_selection() {
    let mut engine = ConsensusEngine::new(100, 300);

    let mut rng = OsRng {};

    // Register multiple validators with different impact points
    let signing_key_1 = SigningKey::generate(&mut rng);
    engine.register_validator(Validator {
        address: [1u8; 32],
        impact_points: 1000,
        verifying_key: signing_key_1.verifying_key(),
    });

    let signing_key_2 = SigningKey::generate(&mut rng);
    engine.register_validator(Validator {
        address: [2u8; 32],
        impact_points: 5000, // Higher impact points
        verifying_key: signing_key_2.verifying_key(),
    });

    let signing_key_3 = SigningKey::generate(&mut rng);
    engine.register_validator(Validator {
        address: [3u8; 32],
        impact_points: 2000,
        verifying_key: signing_key_3.verifying_key(),
    });

    // Run selection multiple times to verify weighted selection
    let mut selections = std::collections::HashMap::new();
    for _ in 0..100 {
        if let Some(validator) = engine.select_validator() {
            *selections.entry(validator.address).or_insert(0) += 1;
        }
    }

    // Validator 2 should be selected most often (highest impact points)
    let count_2 = *selections.get(&[2u8; 32]).unwrap_or(&0);
    let count_1 = *selections.get(&[1u8; 32]).unwrap_or(&0);
    let count_3 = *selections.get(&[3u8; 32]).unwrap_or(&0);

    assert!(count_2 > count_1, "Validator 2 should be selected more than validator 1");
    assert!(count_2 > count_3, "Validator 2 should be selected more than validator 3");
}

#[tokio::test]
async fn test_invalid_block_rejection() {
    let mut rng = OsRng {};
    let signing_key = SigningKey::generate(&mut rng);

    let validator = Validator {
        address: [1u8; 32],
        impact_points: 10000,
        verifying_key: signing_key.verifying_key(),
    };

    let mut engine = ConsensusEngine::new(100, 300);
    engine.register_validator(validator.clone());

    // Create a block with invalid impact score (below minimum)
    let header = BlockHeader::new(
        [0u8; 32],
        1,
        Utc::now(),
        50, // Below minimum of 100
        validator.address,
        [0u8; 32],
        vec![],
    );

    let mut block = Block::new(header, vec![], vec![]);
    let signed_header = engine
        .sign_block_header(block.header.clone(), &signing_key)
        .unwrap();
    block.header = signed_header;

    let result = engine.validate_block(&block, &[0u8; 32], 1);
    // Should fail due to insufficient impact score
    match result {
        Ok(ValidationResult::Invalid(_)) => {
            // This is expected - block validation failed
        }
        Ok(ValidationResult::Valid) => {
            panic!("Block should be invalid due to insufficient impact score");
        }
        Err(_) => {
            // Also acceptable if it fails at header validation
        }
    }
}

#[tokio::test]
async fn test_expired_transaction_removal() {
    let mempool = Mempool::default();

    // Add a transaction
    let tx = Transaction::new(
        TransactionType::Transfer {
            from: [0u8; 32],
            to: [1u8; 32],
            amount: 1000,
        },
        0,
        vec![],
    );

    mempool.add_transaction(tx).unwrap();
    assert_eq!(mempool.size(), 1);

    // Manually set the added_at timestamp to simulate expiration
    mempool.set_first_transaction_timestamp(Utc::now() - Duration::seconds(4000)); // > 1 hour ago

    // Remove expired transactions
    let removed = mempool.remove_expired();
    assert_eq!(removed, 1);
    assert_eq!(mempool.size(), 0);
}
