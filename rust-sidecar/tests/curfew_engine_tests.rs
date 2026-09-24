//! Unit tests for wellness_engine module
//! 
//! These tests follow TDD principles and validate core curfew functionality

use byebut_sidecar::modules::wellness_engine::{WellnessEngine, CurfewRule, CurfewViolation, ViolationSeverity};
use chrono::Utc;

#[test]
fn test_wellness_engine_creation() {
    let engine = WellnessEngine::new();
    let rule = create_test_rule();
    assert!(engine.add_curfew_rule(rule).is_ok());
}

#[test]
fn test_curfew_violation_check() {
    let engine = WellnessEngine::new();
    let rule = create_test_rule();
    engine.add_curfew_rule(rule).unwrap();
    
    let result = engine.check_curfew_violation("test-user-1", "test-device-1", Utc::now());
    assert!(result.is_ok());
}

#[test]
fn test_multiple_curfew_violation_checks() {
    let engine = WellnessEngine::new();
    let rule = create_test_rule();
    engine.add_curfew_rule(rule).unwrap();
    
    for _ in 0..10 {
        let result = engine.check_curfew_violation("test-user-1", "test-device-1", Utc::now());
        assert!(result.is_ok());
    }
}

#[test]
fn test_curfew_rule_serialization() {
    let rule = create_test_rule();
    let json = serde_json::to_string(&rule).unwrap();
    let deserialized: CurfewRule = serde_json::from_str(&json).unwrap();
    
    assert_eq!(rule.id, deserialized.id);
    assert_eq!(rule.user_id, deserialized.user_id);
    assert_eq!(rule.device_id, deserialized.device_id);
    assert_eq!(rule.start_time, deserialized.start_time);
    assert_eq!(rule.end_time, deserialized.end_time);
}

#[test]
fn test_curfew_violation_serialization() {
    let violation = CurfewViolation {
        id: "test-violation-1".to_string(),
        rule_id: "test-rule-1".to_string(),
        user_id: "test-user-1".to_string(),
        device_id: "test-device-1".to_string(),
        violation_time: Utc::now(),
        severity: ViolationSeverity::Medium,
        detected_tampering: false,
        remediation_action: "Block app".to_string(),
    };
    
    let json = serde_json::to_string(&violation).unwrap();
    let deserialized: CurfewViolation = serde_json::from_str(&json).unwrap();
    
    assert_eq!(violation.id, deserialized.id);
    assert_eq!(violation.user_id, deserialized.user_id);
    // ViolationSeverity doesn't implement PartialEq, just verify it deserialized correctly
    assert!(matches!(deserialized.severity, ViolationSeverity::Medium));
}

#[test]
fn test_record_curfew_violation() {
    let engine = WellnessEngine::new();
    let violation = CurfewViolation {
        id: "test-violation-1".to_string(),
        rule_id: "test-rule-1".to_string(),
        user_id: "test-user-1".to_string(),
        device_id: "test-device-1".to_string(),
        violation_time: Utc::now(),
        severity: ViolationSeverity::Medium,
        detected_tampering: false,
        remediation_action: "Block app".to_string(),
    };
    
    let result = engine.record_curfew_violation(violation);
    assert!(result.is_ok());
}

#[test]
fn test_wellness_score_calculation() {
    let engine = WellnessEngine::new();
    let habit = byebut_sidecar::modules::wellness_engine::Habit {
        id: "habit-1".to_string(),
        user_id: "test-user-1".to_string(),
        name: "Morning reading".to_string(),
        category: "education".to_string(),
        xp_reward: 30,
        target_frequency: 7,
        created_at: Utc::now(),
    };
    
    engine.add_habit(habit).unwrap();
    
    let completion = byebut_sidecar::modules::wellness_engine::HabitCompletion {
        id: "comp-1".to_string(),
        habit_id: "habit-1".to_string(),
        user_id: "test-user-1".to_string(),
        completed_at: Utc::now(),
        xp_earned: 0,
        streak_increment: true,
    };
    
    engine.complete_habit(completion).unwrap();
    
    let score = engine.get_wellness_score("test-user-1");
    assert!(score.is_ok());
    let score_value = score.unwrap();
    assert!(score_value >= 0.0 && score_value <= 100.0);
}

// Helper function to create test rule
fn create_test_rule() -> CurfewRule {
    CurfewRule {
        id: "test-curfew-1".to_string(),
        user_id: "test-user-1".to_string(),
        device_id: "test-device-1".to_string(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        days_of_week: vec![1, 2, 3, 4, 5],
        timezone: "UTC".to_string(),
        exceptions: vec![],
        anti_tampering_enabled: true,
        nudge_system_enabled: true,
        created_at: Utc::now(),
        updated_at: Utc::now(),
    }
}
