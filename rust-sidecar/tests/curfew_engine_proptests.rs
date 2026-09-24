//! Property-based tests for wellness_engine module using proptest
//! 
//! These tests validate invariants and edge cases automatically

use proptest::prelude::*;
use byebut_sidecar::modules::wellness_engine::{WellnessEngine, CurfewRule};
use chrono::Utc;

proptest! {
    #[test]
    fn test_curfew_rule_roundtrip_serialization(
        id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
        device_id in "[a-zA-Z0-9-]{1,50}",
        start_time in "[0-9]{2}:[0-9]{2}",
        end_time in "[0-9]{2}:[0-9]{2}",
        timezone in "[a-zA-Z_]{1,20}/[a-zA-Z_]{1,20}",
    ) {
        let rule = CurfewRule {
            id: id.clone(),
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            start_time: start_time.clone(),
            end_time: end_time.clone(),
            timezone: timezone.clone(),
            days_of_week: vec![1, 2, 3, 4, 5],
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        // Test serialization roundtrip
        let json = serde_json::to_string(&rule).unwrap();
        let deserialized: CurfewRule = serde_json::from_str(&json).unwrap();
        
        prop_assert_eq!(rule.id, deserialized.id);
        prop_assert_eq!(rule.user_id, deserialized.user_id);
        prop_assert_eq!(rule.device_id, deserialized.device_id);
        prop_assert_eq!(rule.start_time, deserialized.start_time);
        prop_assert_eq!(rule.end_time, deserialized.end_time);
    }

    #[test]
    fn test_curfew_validation_always_returns_result(
        id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
        device_id in "[a-zA-Z0-9-]{1,50}",
    ) {
        let engine = WellnessEngine::new();
        let rule = CurfewRule {
            id: id.clone(),
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            days_of_week: vec![1, 2, 3, 4, 5],
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let add_result = engine.add_curfew_rule(rule);
        prop_assert!(add_result.is_ok());

        let check_result = engine.check_curfew_violation(&user_id, &device_id, Utc::now());
        prop_assert!(check_result.is_ok());
    }

    #[test]
    fn test_multiple_validations_consistency(
        id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
        device_id in "[a-zA-Z0-9-]{1,50}",
        iterations in 1..100usize,
    ) {
        let engine = WellnessEngine::new();
        let rule = CurfewRule {
            id: id.clone(),
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            days_of_week: vec![1, 2, 3, 4, 5],
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let add_result = engine.add_curfew_rule(rule);
        prop_assert!(add_result.is_ok());

        for _ in 0..iterations {
            let result = engine.check_curfew_violation(&user_id, &device_id, Utc::now());
            prop_assert!(result.is_ok());
        }
    }
}
