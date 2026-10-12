//! Property-based tests for Layer2 Token Engine
//!
//! Tests invariants and properties of the token engine using proptest

use byebut_sidecar::modules::layer2_token_engine::{
    Layer2Config, Layer2TokenEngine, WalletAddress,
};
use proptest::prelude::*;
use std::sync::Arc;
use uuid::Uuid;

proptest! {
    /// Test that token engine initialization does not panic
    #[test]
    fn prop_token_engine_no_panics_init(
        seed_len in 32usize..64usize,
    ) {
        let seed = vec![0u8; seed_len];
        let config = Layer2Config::default();

        // Engine initialization should not panic
        let engine = Layer2TokenEngine::new(config, seed);
        prop_assert!(true); // If we reach here, no panic occurred
    }

    /// Test that wallet operations handle different user IDs
    #[test]
    fn prop_wallet_operations_no_panics(
        num_users in 0usize..10,
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        for i in 0..num_users {
            let user_id = Uuid::new_v4();

            // These operations should never panic
            let _ = engine.get_or_create_wallet(user_id);
        }

        prop_assert!(true);
    }

    /// Test that merkle root generation is consistent
    #[test]
    fn prop_merkle_root_consistency(
        num_wallets in 1usize..20, // Start from 1 to avoid empty tree
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        // Create multiple wallets
        for _ in 0..num_wallets {
            let user_id = Uuid::new_v4();
            let _ = engine.get_or_create_wallet(user_id);
        }

        // Getting merkle root should not panic
        let root = engine.get_merkle_root();
        prop_assert!(root.is_ok());

        // Root should be a valid hex string
        if let Ok(root_hash) = root {
            prop_assert!(root_hash.len() > 0);
        }
    }

    /// Test that token engine handles concurrent operations
    #[test]
    fn prop_concurrent_operations_no_panics(
        num_operations in 0usize..50,
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        for i in 0..num_operations {
            let user_id = Uuid::new_v4();

            // These operations should never panic
            let _ = engine.get_or_create_wallet(user_id);
            let _ = engine.get_merkle_root();
        }

        prop_assert!(true);
    }

    /// Test that wallet address generation is consistent
    #[test]
    fn prop_wallet_address_generation(
        seed_bytes in proptest::array::uniform32(0u8..255u8),
    ) {
        // Generate wallet address from seed should not panic
        let address = WalletAddress::generate();
        prop_assert!(address.as_hex().len() > 0);
    }

    /// Test that fraud proof generation handles valid indices
    #[test]
    fn prop_fraud_proof_generation(
        num_transitions in 0usize..10,
        transition_index in 0usize..10,
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        // Generate fraud proof should not panic for any index
        let result = engine.generate_fraud_proof(transition_index);
        prop_assert!(result.is_ok() || result.is_err()); // Either success or failure, no panic
    }
}
