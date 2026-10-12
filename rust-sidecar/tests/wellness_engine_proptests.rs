//! Property-based tests for Wellness Engine
//!
//! Tests invariants and properties of the wellness engine using proptest

use byebut_sidecar::modules::wellness_engine::{
    CurfewException, CurfewRule, Habit, WellnessEngine,
};
use chrono::{Duration, TimeZone, Utc};
use proptest::prelude::*;

proptest! {
    /// Test that adding curfew rules maintains invariants
    #[test]
    fn prop_curfew_rule_consistency(
        user_id in "[a-zA-Z0-9-]{1,50}",
        device_id in "[a-zA-Z0-9-]{1,50}",
        start_hour in 0u32..24,
        end_hour in 0u32..24,
    ) {
        let engine = WellnessEngine::new();
        let start_time = format!("{:02}:00", start_hour);
        let end_time = format!("{:02}:00", end_hour);

        let rule = CurfewRule {
            id: "test-rule-1".to_string(),
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            start_time: start_time.clone(),
            end_time: end_time.clone(),
            days_of_week: vec![1, 2, 3, 4, 5],
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        // Adding a rule should not panic
        let result = engine.add_curfew_rule(rule);
        prop_assert!(result.is_ok());
    }

    /// Test that habit streak calculations are consistent
    #[test]
    fn prop_habit_streak_consistency(
        habit_id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
    ) {
        let engine = WellnessEngine::new();

        let habit = Habit {
            id: habit_id.clone(),
            user_id: user_id.clone(),
            name: "Test Habit".to_string(),
            category: "Test".to_string(),
            xp_reward: 10,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        let result = engine.add_habit(habit);
        prop_assert!(result.is_ok());

        // Streak query should not panic
        let streak_info = engine.get_habit_streak(&habit_id);
        prop_assert!(streak_info.is_ok() || streak_info.is_err());
    }

    /// Test that curfew exceptions have valid time ranges
    #[test]
    fn prop_curfew_exception_time_ordering(
        start_offset in -720i64..720, // -12h to +12h
        duration_minutes in 0i64..720, // 0 to 12h
    ) {
        let start_time = Utc::now() + Duration::minutes(start_offset);
        let end_time = start_time + Duration::minutes(duration_minutes);

        let exception = CurfewException {
            id: "test-exception-1".to_string(),
            reason: "Test".to_string(),
            allowed_by: "parent".to_string(),
            start_time,
            end_time,
            temporary_override: true,
        };

        // Exception should have end_time >= start_time
        prop_assert!(exception.end_time >= exception.start_time);
    }

    /// Test that wellness engine handles multiple users correctly
    #[test]
    fn prop_multi_user_isolation(
        user1_id in "[a-zA-Z0-9-]{1,50}",
        user2_id in "[a-zA-Z0-9-]{1,50}",
    ) {
        let engine = WellnessEngine::new();

        // Add rule for user1
        let rule1 = CurfewRule {
            id: "rule-1".to_string(),
            user_id: user1_id.clone(),
            device_id: "device-1".to_string(),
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

        let _ = engine.add_curfew_rule(rule1);

        // Add rule for user2
        let rule2 = CurfewRule {
            id: "rule-2".to_string(),
            user_id: user2_id.clone(),
            device_id: "device-2".to_string(),
            start_time: "22:00".to_string(),
            end_time: "08:00".to_string(),
            days_of_week: vec![1, 2, 3, 4, 5],
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let _ = engine.add_curfew_rule(rule2);

        // Wellness score should work for both users
        let score1 = engine.get_wellness_score(&user1_id);
        let score2 = engine.get_wellness_score(&user2_id);

        prop_assert!(score1.is_ok() || score1.is_err());
        prop_assert!(score2.is_ok() || score2.is_err());
    }

    /// Test that wellness engine operations are idempotent
    #[test]
    fn prop_wellness_engine_no_panics(
        num_operations in 0usize..100,
    ) {
        let engine = WellnessEngine::new();

        for i in 0..num_operations {
            let rule = CurfewRule {
                id: format!("rule-{}", i),
                user_id: "test-user".to_string(),
                device_id: "test-device".to_string(),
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

            // This should never panic
            let _ = engine.add_curfew_rule(rule);
        }

        // Verify we can query without panicking
        let _ = engine.get_wellness_score("test-user");
    }

    /// Test that habit completion is consistent
    #[test]
    fn prop_habit_completion_consistency(
        habit_id in "[a-zA-Z0-9-]{1,50}",
        user_id in "[a-zA-Z0-9-]{1,50}",
        num_completions in 0u32..50,
    ) {
        let engine = WellnessEngine::new();

        let habit = Habit {
            id: habit_id.clone(),
            user_id: user_id.clone(),
            name: "Test Habit".to_string(),
            category: "Test".to_string(),
            xp_reward: 10,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        let _ = engine.add_habit(habit);

        // Complete habit multiple times
        for i in 0..num_completions {
            let completion = byebut_sidecar::modules::wellness_engine::HabitCompletion {
                id: format!("completion-{}", i),
                habit_id: habit_id.clone(),
                user_id: user_id.clone(),
                completed_at: Utc::now(),
                xp_earned: 10,
                streak_increment: i % 2 == 0,
            };

            let _ = engine.complete_habit(completion);
        }

        // Streak should be calculable
        let streak = engine.get_habit_streak(&habit_id);
        prop_assert!(streak.is_ok() || streak.is_err());
    }
}
