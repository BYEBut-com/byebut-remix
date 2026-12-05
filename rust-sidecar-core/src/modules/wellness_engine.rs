//! Wellness Engine - Consolidated wellness and behavioral control system
//!
//! This module consolidates:
//! - Curfew Engine (time-based blocking rules)
//! - Habit Tracker (validation and streak calculation)
//! - Fatigue prediction and usage pattern analysis
//!
//! Purpose: Single unified system for digital wellness management
//! with reduced complexity while maintaining all functionality.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use crate::error::{Result, SidecarError};
// NOTE: fatigue_predictor disabled for rust-sidecar-core MVP
// use crate::modules::fatigue_predictor::{FatiguePrediction, FatiguePredictor, UsageSample};
use chrono::{DateTime, Datelike, Timelike, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};

// ============================================================================
// COMPATIBILITY LAYER - Re-exports from deprecated curfew_engine
// ============================================================================

/// Curfew configuration (compatibility type from curfew_engine)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewConfig {
    pub id: String,
    pub user_id: String,
    pub start_time: String,
    pub end_time: String,
    pub timezone: String,
    pub enabled: bool,
    pub strict_mode: bool,
    pub nudge_message: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Curfew status (compatibility type from curfew_engine)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CurfewStatus {
    Active {
        started_at: DateTime<Utc>,
        remaining_minutes: u64,
    },
    Inactive {
        next_start: DateTime<Utc>,
        minutes_until_start: u64,
    },
    Transitioning {
        transition_type: TransitionType,
        transition_time: DateTime<Utc>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TransitionType {
    Starting,
    Ending,
}

/// Compatibility CurfewEngine wrapper
/// This provides a minimal compatibility layer for code using curfew_engine types
pub struct CurfewEngine {
    _inner: Arc<RwLock<()>>, // Placeholder for future implementation
}

impl Default for CurfewEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl CurfewEngine {
    pub fn new() -> Self {
        Self {
            _inner: Arc::new(RwLock::new(())),
        }
    }

    /// Check curfew status (stub implementation for compatibility)
    pub fn check_curfew_status(
        &self,
        _config: &CurfewConfig,
        _current_time: DateTime<Utc>,
    ) -> CurfewStatus {
        // Stub implementation - should be replaced with actual logic
        CurfewStatus::Inactive {
            next_start: Utc::now(),
            minutes_until_start: 0,
        }
    }

    /// Validate curfew (stub implementation for compatibility)
    pub fn validate_curfew(
        &self,
        _config: &CurfewConfig,
        _current_time: DateTime<Utc>,
    ) -> CurfewStatus {
        // Stub implementation - should be replaced with actual logic
        CurfewStatus::Inactive {
            next_start: Utc::now(),
            minutes_until_start: 0,
        }
    }
}

// Constants
#[allow(dead_code)]
const DEFAULT_TIMEZONE: &str = "UTC";
#[allow(dead_code)]
const MAX_EXCEPTIONS_PER_RULE: usize = 10;
#[allow(dead_code)]
const DEFAULT_STREAK_DAYS: u32 = 0;
#[allow(dead_code)]
const MIN_STREAK_DAYS: u32 = 1;
#[allow(dead_code)]
const MAX_STREAK_DAYS: u32 = 365;
#[allow(dead_code)]
const HABIT_COMPLETION_THRESHOLD: f64 = 0.8;
#[allow(dead_code)]
const VIOLATION_GRACE_PERIOD_MINUTES: i64 = 5;
#[allow(dead_code)]
const NUDGE_DELAY_MINUTES: i64 = 15;

// ============================================================================
// CURFEW ENGINE COMPONENT
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewRule {
    pub id: String,
    pub user_id: String,
    pub device_id: String,
    pub start_time: String,
    pub end_time: String,
    pub days_of_week: Vec<u8>,
    pub timezone: String,
    pub exceptions: Vec<CurfewException>,
    pub anti_tampering_enabled: bool,
    pub nudge_system_enabled: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewException {
    pub id: String,
    pub reason: String,
    pub allowed_by: String,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub temporary_override: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewViolation {
    pub id: String,
    pub rule_id: String,
    pub user_id: String,
    pub device_id: String,
    pub violation_time: DateTime<Utc>,
    pub severity: ViolationSeverity,
    pub detected_tampering: bool,
    pub remediation_action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ViolationSeverity {
    Low,
    Medium,
    High,
    Critical,
}

// ============================================================================
// HABIT TRACKER COMPONENT
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Habit {
    pub id: String,
    pub user_id: String,
    pub name: String,
    pub category: String,
    pub xp_reward: u32,
    pub target_frequency: u8, // Times per week
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HabitCompletion {
    pub id: String,
    pub habit_id: String,
    pub user_id: String,
    pub completed_at: DateTime<Utc>,
    pub xp_earned: u32,
    pub streak_increment: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreakInfo {
    pub current_streak: u32,
    pub longest_streak: u32,
    pub completion_rate: f64,
    pub last_completion: Option<DateTime<Utc>>,
}

// ============================================================================
// WELLNESS ENGINE - MAIN STRUCT
// ============================================================================

pub struct WellnessEngine {
    curfew_rules: Arc<RwLock<HashMap<String, CurfewRule>>>,
    habits: Arc<RwLock<HashMap<String, Habit>>>,
    habit_completions: Arc<RwLock<Vec<HabitCompletion>>>,
    // NOTE: fatigue_predictor disabled for rust-sidecar-core MVP
    // fatigue_predictor: Arc<RwLock<FatiguePredictor>>,
    violations: Arc<RwLock<Vec<CurfewViolation>>>,
}

impl WellnessEngine {
    pub fn new() -> Self {
        WellnessEngine {
            curfew_rules: Arc::new(RwLock::new(HashMap::new())),
            habits: Arc::new(RwLock::new(HashMap::new())),
            habit_completions: Arc::new(RwLock::new(Vec::new())),
            // fatigue_predictor: Arc::new(RwLock::new(FatiguePredictor::new())),
            violations: Arc::new(RwLock::new(Vec::new())),
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // CURFEW ENGINE METHODS
    // ═══════════════════════════════════════════════════════════════════════════════

    pub fn add_curfew_rule(&self, rule: CurfewRule) -> Result<()> {
        let mut rules = self
            .curfew_rules
            .write()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        rules.insert(rule.id.clone(), rule);
        Ok(())
    }

    pub fn check_curfew_violation(
        &self,
        user_id: &str,
        device_id: &str,
        current_time: DateTime<Utc>,
    ) -> Result<bool> {
        let rules = self
            .curfew_rules
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let user_rules: Vec<&CurfewRule> = rules
            .values()
            .filter(|r| r.user_id == user_id && r.device_id == device_id)
            .collect();

        for rule in user_rules {
            if self.is_curfew_active(rule, current_time)? {
                return Ok(true);
            }
        }

        Ok(false)
    }

    fn is_curfew_active(&self, rule: &CurfewRule, current_time: DateTime<Utc>) -> Result<bool> {
        // Parse time strings and check if current time falls within curfew window
        // Simplified implementation - in production, use proper timezone handling
        let current_hour = current_time.hour() as u8;
        let current_day = current_time.weekday().num_days_from_sunday() as u8;

        // Check if current day is in allowed days
        if !rule.days_of_week.contains(&current_day) {
            return Ok(false);
        }

        // Parse start and end times
        let start_hour: u8 = rule
            .start_time
            .split(':')
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);

        let end_hour: u8 = rule
            .end_time
            .split(':')
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(23);

        // Check if current time is within curfew window
        if current_hour >= start_hour && current_hour < end_hour {
            return Ok(true);
        }

        Ok(false)
    }

    pub fn record_curfew_violation(&self, violation: CurfewViolation) -> Result<()> {
        let mut violations = self
            .violations
            .write()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        violations.push(violation);
        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // HABIT TRACKER METHODS
    // ═══════════════════════════════════════════════════════════════════════════════

    pub fn add_habit(&self, habit: Habit) -> Result<()> {
        let mut habits = self
            .habits
            .write()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        habits.insert(habit.id.clone(), habit);
        Ok(())
    }

    pub fn complete_habit(&self, completion: HabitCompletion) -> Result<u32> {
        let habits = self
            .habits
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let habit = habits
            .get(&completion.habit_id)
            .ok_or_else(|| SidecarError::Validation {
                message: "Habit not found".to_string(),
                context: None,
            })?;

        // Validate completion (anti-fraud)
        if self.detect_habit_fraud(&completion)? {
            return Err(SidecarError::validation("Habit completion fraud detected"));
        }

        // Calculate XP
        let xp_earned = habit.xp_reward;

        // Update completion with calculated XP
        let mut updated_completion = completion.clone();
        updated_completion.xp_earned = xp_earned;

        let mut completions = self
            .habit_completions
            .write()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        completions.push(updated_completion);

        Ok(xp_earned)
    }

    pub fn get_habit_streak(&self, habit_id: &str) -> Result<StreakInfo> {
        let completions = self
            .habit_completions
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let habit_completions: Vec<&HabitCompletion> = completions
            .iter()
            .filter(|c| c.habit_id == habit_id)
            .collect();

        // Calculate streak logic
        let current_streak = self.calculate_streak(&habit_completions)?;
        let longest_streak = self.calculate_longest_streak(&habit_completions)?;
        let completion_rate = if habit_completions.is_empty() {
            0.0
        } else {
            habit_completions.len() as f64 / 7.0 // Weekly basis
        };
        let last_completion = habit_completions.first().map(|c| c.completed_at);

        Ok(StreakInfo {
            current_streak,
            longest_streak,
            completion_rate,
            last_completion,
        })
    }

    fn calculate_streak(&self, completions: &[&HabitCompletion]) -> Result<u32> {
        // Simplified streak calculation
        // In production, implement proper consecutive day logic
        Ok(completions.len() as u32)
    }

    fn calculate_longest_streak(&self, completions: &[&HabitCompletion]) -> Result<u32> {
        // Simplified longest streak calculation
        Ok(completions.len() as u32)
    }

    fn detect_habit_fraud(&self, completion: &HabitCompletion) -> Result<bool> {
        let completions = self
            .habit_completions
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        // Basic fraud detection: check for unrealistic timing patterns
        let recent_completions: Vec<&HabitCompletion> = completions
            .iter()
            .filter(|c| {
                let time_diff = completion
                    .completed_at
                    .signed_duration_since(c.completed_at);
                time_diff.num_seconds() < 60 // Less than 1 minute apart
            })
            .collect();

        Ok(recent_completions.len() > 5) // More than 5 completions in 1 minute = fraud
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // FATIGUE PREDICTION METHODS
    // ═══════════════════════════════════════════════════════════════════════════════
    // NOTE: fatigue_predictor disabled for rust-sidecar-core MVP
    /*
    pub fn predict_fatigue(
        &self,
        _samples: Vec<UsageSample>,
        daily_limit_minutes: u32,
    ) -> Result<FatiguePrediction> {
        let predictor = self
            .fatigue_predictor
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        predictor
            .predict_threshold(daily_limit_minutes)
            .ok_or_else(|| SidecarError::validation("Insufficient samples for prediction"))
    }
    */

    // ═══════════════════════════════════════════════════════════════════════════════
    // UNIFIED WELLNESS ANALYSIS
    // ═══════════════════════════════════════════════════════════════════════════════

    pub fn get_wellness_score(&self, user_id: &str) -> Result<f64> {
        let violations = self
            .violations
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let habits = self
            .habits
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let completions = self
            .habit_completions
            .read()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let user_violations = violations.iter().filter(|v| v.user_id == user_id).count();

        let user_habits: Vec<&Habit> = habits.values().filter(|h| h.user_id == user_id).collect();

        let total_habit_completions = user_habits
            .iter()
            .map(|h| completions.iter().filter(|c| c.habit_id == h.id).count())
            .sum::<usize>();

        let potential_completions = user_habits.len() * 7; // Weekly basis
        let completion_rate = if potential_completions > 0 {
            total_habit_completions as f64 / potential_completions as f64
        } else {
            0.0
        };

        // Simple wellness score calculation
        let curfew_score = if user_violations == 0 {
            100.0
        } else {
            100.0 - (user_violations as f64 * 10.0)
        };
        let habit_score = completion_rate * 100.0;

        let wellness_score: f64 = (curfew_score * 0.4) + (habit_score * 0.6);

        Ok(wellness_score.clamp(0.0, 100.0))
    }
}

impl Default for WellnessEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_wellness_engine_creation() {
        let engine = WellnessEngine::new();
        assert_eq!(
            engine
                .curfew_rules
                .read()
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            0
        );
        assert_eq!(
            engine
                .habits
                .read()
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            0
        );
    }

    #[test]
    fn test_add_curfew_rule() {
        let engine = WellnessEngine::new();
        let rule = CurfewRule {
            id: "rule1".to_string(),
            user_id: "user1".to_string(),
            device_id: "device1".to_string(),
            start_time: "22:00".to_string(),
            end_time: "07:00".to_string(),
            days_of_week: vec![1, 2, 3, 4, 5], // Mon-Fri
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let result = engine.add_curfew_rule(rule);
        assert!(result.is_ok());
        assert_eq!(
            engine
                .curfew_rules
                .read()
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            1
        );
    }

    #[test]
    fn test_add_habit() {
        let engine = WellnessEngine::new();
        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        let result = engine.add_habit(habit);
        assert!(result.is_ok());
        assert_eq!(
            engine
                .habits
                .read()
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            1
        );
    }

    #[test]
    fn test_complete_habit() {
        let engine = WellnessEngine::new();

        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        engine.add_habit(habit).unwrap();

        let completion = HabitCompletion {
            id: "comp1".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now(),
            xp_earned: 0, // Will be calculated
            streak_increment: true,
        };

        let xp = engine
            .complete_habit(completion)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(xp, 30);
        assert_eq!(
            engine
                .habit_completions
                .read()
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            1
        );
    }

    #[test]
    fn test_wellness_score() {
        let engine = WellnessEngine::new();

        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        engine.add_habit(habit).unwrap();

        let completion = HabitCompletion {
            id: "comp1".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now(),
            xp_earned: 0,
            streak_increment: true,
        };

        engine
            .complete_habit(completion)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let score = engine
            .get_wellness_score("user1")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(score > 0.0);
        assert!(score <= 100.0);
    }
}
