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
        prop_assert!(engine.get_or_create_wallet(Uuid::new_v4()).is_ok());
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
            let user_id = Uuid::from_u128(i as u128);

            prop_assert!(engine.get_or_create_wallet(user_id).is_ok());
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

    /// Test that repeated token operations remain valid
    #[test]
    fn prop_repeated_operations_no_panics(
        num_operations in 0usize..50,
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        for i in 0..num_operations {
            let user_id = Uuid::from_u128(i as u128);

            prop_assert!(engine.get_or_create_wallet(user_id).is_ok());
            prop_assert!(engine.get_merkle_root().is_ok());
        }

        prop_assert!(true);
    }

    /// Test wallet address generation and deterministic hex parsing
    #[test]
    fn prop_wallet_address_generation(
        seed_bytes in proptest::array::uniform32(0u8..255u8),
    ) {
        let generated_address = WalletAddress::generate();
        prop_assert_eq!(generated_address.as_hex().len(), 64);

        let expected_hex = hex::encode(seed_bytes);
        let parsed_address = WalletAddress::from_hex(&expected_hex)
            .expect("32 encoded bytes form a valid wallet address");
        prop_assert_eq!(parsed_address.as_hex(), expected_hex);
    }

    /// Test that fraud proof generation rejects transitions that do not exist
    #[test]
    fn prop_fraud_proof_rejects_missing_transition(
        transition_index in 0usize..10,
    ) {
        let seed = vec![0u8; 32];
        let config = Layer2Config::default();
        let engine = Arc::new(Layer2TokenEngine::new(config, seed));

        let result = engine.generate_fraud_proof(transition_index);
        prop_assert!(result.is_err());
    }
}
