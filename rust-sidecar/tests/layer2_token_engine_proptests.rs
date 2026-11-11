//! Property-based tests for the current Layer 1 token engine.
//!
//! Layer 2 was removed; these checks cover the supported L1 engine invariants.

use byebut_sidecar::modules::blockchain::layer1_token_engine::L1TokenEngine;
use proptest::prelude::*;

proptest! {
    #[test]
    fn prop_new_engine_preserves_empty_supply_invariant(_seed in any::<u64>()) {
        let engine = L1TokenEngine::new();
        prop_assert_eq!(engine.total_supply(), 0);
        prop_assert!(engine.verify_supply_invariant());
    }

    #[test]
    fn prop_advance_block_is_monotonic(blocks in 0u64..10_000) {
        let engine = L1TokenEngine::new();
        for _ in 0..blocks {
            engine.advance_block();
        }
        prop_assert_eq!(engine.get_current_block(), blocks);
        prop_assert!(engine.verify_supply_invariant());
    }

    #[test]
    fn prop_unknown_account_has_no_balance(account_id in "[a-zA-Z0-9_-]{1,64}") {
        let engine = L1TokenEngine::new();
        prop_assert_eq!(engine.balance_of(&account_id), 0);
        prop_assert!(engine.get_account(&account_id).is_none());
    }
}
