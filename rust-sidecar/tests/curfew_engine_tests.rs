//! Unit tests for curfew_engine module
//! 
//! These tests follow TDD principles and validate core curfew functionality

use byebut_sidecar::modules::curfew_engine::{CurfewEngine, CurfewConfig, CurfewStatus, TamperingIssue};
use chrono::{Utc, Duration};

#[test]
fn test_curfew_engine_creation() {
    let engine = CurfewEngine::new();
    assert!(engine.validate_curfew(&create_test_config(false), Utc::now()).is_ok());
}

#[test]
fn test_disabled_curfew_always_inactive() {
    let engine = CurfewEngine::new();
    let config = create_test_config(false);
    let result = engine.validate_curfew(&config, Utc::now()).unwrap();
    
    match result {
        CurfewStatus::Inactive { .. } => (),
        _ => panic!("Disabled curfew should always be inactive"),
    }
}

#[test]
fn test_enabled_curfew_validation() {
    let engine = CurfewEngine::new();
    let config = create_test_config(true);
    let current_time = Utc::now()
        .date_naive()
        .and_hms_opt(23, 0, 0)
        .expect("valid test time")
        .and_utc();
    let result = engine.validate_curfew(&config, current_time).unwrap();

    match result {
        CurfewStatus::Active { .. } => (),
        _ => panic!("Expected active status during the configured curfew window"),
    }
}

#[test]
fn test_tampering_check_no_tampering() {
    let engine = CurfewEngine::new();
    let result = engine.check_tampering("user1", Utc::now()).unwrap();
    
    assert!(!result.is_tampered);
    assert!(result.detected_issues.is_empty());
    assert_eq!(result.confidence_score, 1.0);
}

#[test]
fn test_tampering_check_with_user_id() {
    let engine = CurfewEngine::new();
    let user_ids = vec!["user1", "user2", "user3"];
    
    for user_id in user_ids {
        let result = engine.check_tampering(user_id, Utc::now()).unwrap();
        assert!(!result.is_tampered);
    }
}

#[test]
fn test_curfew_config_serialization() {
    let config = create_test_config(true);
    let json = serde_json::to_string(&config).unwrap();
    let deserialized: CurfewConfig = serde_json::from_str(&json).unwrap();
    
    assert_eq!(config.id, deserialized.id);
    assert_eq!(config.user_id, deserialized.user_id);
    assert_eq!(config.start_time, deserialized.start_time);
    assert_eq!(config.end_time, deserialized.end_time);
}

#[test]
fn test_curfew_status_serialization() {
    let status = CurfewStatus::Inactive {
        next_start: Utc::now() + Duration::hours(1),
        minutes_until_start: 60,
    };
    
    let json = serde_json::to_string(&status).unwrap();
    let deserialized: CurfewStatus = serde_json::from_str(&json).unwrap();
    
    match deserialized {
        CurfewStatus::Inactive { minutes_until_start, .. } => {
            assert_eq!(minutes_until_start, 60);
        }
        _ => panic!("Expected Inactive status"),
    }
}

#[test]
fn test_tampering_issue_serialization() {
    let issue = TamperingIssue::ClockSkewDetected {
        skew_seconds: 3600,
        threshold_seconds: 300,
    };
    let json = serde_json::to_string(&issue).unwrap();
    let deserialized: TamperingIssue = serde_json::from_str(&json).unwrap();

    match deserialized {
        TamperingIssue::ClockSkewDetected {
            skew_seconds,
            threshold_seconds,
        } => {
            assert_eq!(skew_seconds, 3600);
            assert_eq!(threshold_seconds, 300);
        }
        _ => panic!("Expected ClockSkewDetected"),
    }
}

#[test]
fn test_multiple_curfew_validations() {
    let engine = CurfewEngine::new();
    let config = create_test_config(true);
    
    for _ in 0..10 {
        let result = engine.validate_curfew(&config, Utc::now());
        assert!(result.is_ok());
    }
}

#[tokio::test]
async fn test_curfew_enforce_placeholder() {
    let engine = CurfewEngine::new();
    let config = create_test_config(true);

    // This should succeed (placeholder implementation)
    let result = engine.enforce_curfew(&config).await;
    assert!(result.is_ok());
}

// Helper function to create test configuration
fn create_test_config(enabled: bool) -> CurfewConfig {
    CurfewConfig {
        id: "test-curfew-1".to_string(),
        user_id: "test-user-1".to_string(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        timezone: "UTC".to_string(),
        enabled,
        strict_mode: true,
        nudge_message: Some("Time to rest!".to_string()),
        created_at: Utc::now(),
        updated_at: Utc::now(),
    }
}
