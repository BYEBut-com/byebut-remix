//! Property-based tests for curfew_engine module using proptest
//! 
//! These tests validate invariants and edge cases automatically

use proptest::prelude::*;
use byebut_sidecar::modules::curfew_engine::{CurfewEngine, CurfewConfig};
use chrono::Utc;

proptest! {
    #[test]
    fn test_curfew_config_roundtrip_serialization(
        id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
        start_time in "[0-9]{2}:[0-9]{2}",
        end_time in "[0-9]{2}:[0-9]{2}",
        timezone in "[a-zA-Z_]{1,20}/[a-zA-Z_]{1,20}",
        enabled in prop::bool::ANY,
        strict_mode in prop::bool::ANY,
    ) {
        let config = CurfewConfig {
            id,
            user_id,
            start_time,
            end_time,
            timezone,
            enabled,
            strict_mode,
            nudge_message: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        // Test serialization roundtrip
        let json = serde_json::to_string(&config).unwrap();
        let deserialized: CurfewConfig = serde_json::from_str(&json).unwrap();
        
        prop_assert_eq!(config.id, deserialized.id);
        prop_assert_eq!(config.user_id, deserialized.user_id);
        prop_assert_eq!(config.enabled, deserialized.enabled);
        prop_assert_eq!(config.strict_mode, deserialized.strict_mode);
    }

    #[test]
    fn test_curfew_validation_always_returns_result(
        enabled in prop::bool::ANY,
    ) {
        let engine = CurfewEngine::new();
        let config = CurfewConfig {
            id: "test".to_string(),
            user_id: "test".to_string(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            timezone: "UTC".to_string(),
            enabled,
            strict_mode: true,
            nudge_message: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let result = engine.validate_curfew(&config, Utc::now());
        prop_assert!(result.is_ok());
    }

    #[test]
    fn test_tampering_check_always_succeeds(
        user_id in "[a-zA-Z0-9-]{1,50}",
    ) {
        let engine = CurfewEngine::new();
        let result = engine.check_tampering(&user_id, Utc::now());
        prop_assert!(result.is_ok());
        
        let check = result.unwrap();
        prop_assert!(check.confidence_score >= 0.0 && check.confidence_score <= 1.0);
    }

    #[test]
    fn test_multiple_validations_consistency(
        enabled in prop::bool::ANY,
        iterations in 1..100usize,
    ) {
        let engine = CurfewEngine::new();
        let config = CurfewConfig {
            id: "test".to_string(),
            user_id: "test".to_string(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            timezone: "UTC".to_string(),
            enabled,
            strict_mode: true,
            nudge_message: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        for _ in 0..iterations {
            let result = engine.validate_curfew(&config, Utc::now());
            prop_assert!(result.is_ok());
        }
    }
}
