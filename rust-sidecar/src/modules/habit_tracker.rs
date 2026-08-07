//! Habit Tracker - Validation and streak calculation
//!
//! This module handles:
//! - Habit completion validation
//! - Pattern fraud detection
//! - Streak calculation
//! - Consistency tracking
//!
//! # Examples
//!
//! ```rust
//! use byebut_sidecar::modules::habit_tracker::{HabitTracker, Habit, HabitCompletion};
//! use chrono::Utc;
//!
//! let mut tracker = HabitTracker::new();
//!
//! let habit = Habit {
//!     id: "habit1".to_string(),
//!     user_id: "user1".to_string(),
//!     name: "Morning reading".to_string(),
//!     category: "education".to_string(),
//!     xp_reward: 30,
//!     target_frequency: 7,
//!     created_at: Utc::now(),
//! };
//!
//! let completion = HabitCompletion {
//!     id: "comp1".to_string(),
//!     habit_id: "habit1".to_string(),
//!     user_id: "user1".to_string(),
//!     completed_at: Utc::now(),
//!     verified: true,
//!     xp_earned: 30,
//! };
//!
//! tracker.add_completion(completion).unwrap();
//! let streak = tracker.calculate_streak("habit1", "user1").unwrap();
//! println!("Current streak: {} days", streak.current_streak);
//! ```

use chrono::{DateTime, Utc, Duration};
use serde::{Deserialize, Serialize};
use crate::error::Result;
use crate::modules::common::{InMemoryStorage, TimeValidator};
use tracing::{info, warn, debug};

/// Habit definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Habit {
    pub id: String,
    pub user_id: String,
    pub name: String,
    pub category: String,
    pub xp_reward: u32,
    pub target_frequency: u32, // times per week
    pub created_at: DateTime<Utc>,
}

/// Habit completion record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HabitCompletion {
    pub id: String,
    pub habit_id: String,
    pub user_id: String,
    pub completed_at: DateTime<Utc>,
    pub verified: bool,
    pub xp_earned: u32,
}

/// Streak information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreakInfo {
    pub current_streak: u32,
    pub longest_streak: u32,
    pub last_completion: Option<DateTime<Utc>>,
    pub consistency_percentage: f64,
}

/// Habit tracker engine
pub struct HabitTracker {
    // In-memory storage for completions (would be database in production)
    completions: InMemoryStorage<HabitCompletion>,
}

impl HabitTracker {
    /// Create a new habit tracker instance
    pub fn new() -> Self {
        Self {
            completions: InMemoryStorage::new(),
        }
    }

    /// Add a habit completion record
    pub fn add_completion(&mut self, completion: HabitCompletion) -> Result<()> {
        info!("Adding completion for habit {} by user {}", completion.habit_id, completion.user_id);
        self.completions.add(completion.habit_id.clone(), completion);
        debug!("Total completions: {}", self.completions.len());
        Ok(())
    }

    /// Validate habit completion
    pub fn validate_completion(&self, habit: &Habit, completion_time: DateTime<Utc>) -> Result<bool> {
        debug!("Validating completion for habit {} at {}", habit.id, completion_time);
        
        // Check if habit exists and has completions
        if let Some(completions) = self.completions.get(&habit.id) {
            // Check frequency limits (max 1 completion per day for same habit)
            let today_completions: Vec<_> = completions.iter()
                .filter(|c| TimeValidator::is_same_day(completion_time, c.completed_at))
                .collect();

            if !today_completions.is_empty() {
                warn!("Habit {} already completed today", habit.id);
                return Ok(false); // Already completed today
            }

            // Check if too rapid (suspicious pattern)
            if completions.len() > 0 {
                let last_completion = completions.last().unwrap();
                if TimeValidator::is_suspiciously_rapid(completion_time, last_completion.completed_at, 30) {
                    warn!("Suspicious rapid completion for habit {}", habit.id);
                    return Ok(false); // Too rapid, suspicious
                }
            }
        }

        info!("Habit {} completion validated successfully", habit.id);
        Ok(true)
    }

    /// Calculate current streak
    pub fn calculate_streak(&self, habit_id: &str, _user_id: &str) -> Result<StreakInfo> {
        if let Some(completions) = self.completions.get(habit_id) {
            if completions.is_empty() {
                return Ok(StreakInfo {
                    current_streak: 0,
                    longest_streak: 0,
                    last_completion: None,
                    consistency_percentage: 0.0,
                });
            }

            let mut sorted_completions: Vec<_> = completions.clone();
            sorted_completions.sort_by(|a, b| a.completed_at.cmp(&b.completed_at));

            let current_streak = self.calculate_consecutive_days(&sorted_completions);
            let longest_streak = self.calculate_longest_streak(&sorted_completions);
            let last_completion = sorted_completions.last().map(|c| c.completed_at);
            let consistency_percentage = crate::modules::common::ScoringUtils::percentage_complete(
                sorted_completions.len() as u32,
                (sorted_completions.last().unwrap().completed_at - sorted_completions.first().unwrap().completed_at).num_days().max(1) as u32
            );

            Ok(StreakInfo {
                current_streak,
                longest_streak,
                last_completion,
                consistency_percentage,
            })
        } else {
            Ok(StreakInfo {
                current_streak: 0,
                longest_streak: 0,
                last_completion: None,
                consistency_percentage: 0.0,
            })
        }
    }

    /// Detect fraudulent patterns
    pub fn detect_fraud(&self, user_id: &str) -> Result<Vec<String>> {
        let mut fraud_indicators = Vec::new();

        // Check all completions for this user across all habits
        for (habit_id, completions) in self.completions.iter() {
            let user_completions: Vec<_> = completions.iter()
                .filter(|c| c.user_id == user_id)
                .cloned()
                .collect();

            if user_completions.len() < 2 {
                continue;
            }

            // Check for unusual timing patterns
            let mut sorted = user_completions.clone();
            sorted.sort_by(|a, b| a.completed_at.cmp(&b.completed_at));

            for window in sorted.windows(2) {
                let time_diff = window[1].completed_at - window[0].completed_at;
                if time_diff < Duration::minutes(15) {
                    fraud_indicators.push(format!(
                        "Suspicious rapid completion detected for habit {}: {} minutes between completions",
                        habit_id, time_diff.num_minutes()
                    ));
                }
            }

            // Check for perfect regularity (suspicious)
            let intervals: Vec<_> = sorted.windows(2)
                .map(|w| w[1].completed_at - w[0].completed_at)
                .collect();

            if intervals.len() > 3 {
                let total: Duration = intervals.iter().sum();
                let avg_interval = total / intervals.len() as i32;
                let all_similar = intervals.iter()
                    .all(|&interval| {
                        let diff = (interval - avg_interval).abs();
                        diff < Duration::minutes(5)
                    });

                if all_similar {
                    fraud_indicators.push(format!(
                        "Suspiciously regular completion pattern for habit {}", habit_id
                    ));
                }
            }
        }

        Ok(fraud_indicators)
    }

    fn calculate_consecutive_days(&self, completions: &[HabitCompletion]) -> u32 {
        if completions.is_empty() {
            return 0;
        }

        let now = Utc::now();
        let mut streak = 0;
        let mut current_date = now.date_naive();

        for completion in completions.iter().rev() {
            let completion_date = completion.completed_at.date_naive();
            let days_diff = (current_date - completion_date).num_days();

            if days_diff <= 1 {
                streak += 1;
                current_date = completion_date;
            } else {
                break;
            }
        }

        streak
    }

    fn calculate_longest_streak(&self, completions: &[HabitCompletion]) -> u32 {
        if completions.is_empty() {
            return 0;
        }

        let mut longest_streak = 0;
        let mut current_streak = 0;
        let mut previous_date: Option<chrono::NaiveDate> = None;

        for completion in completions {
            let current_date = completion.completed_at.date_naive();

            if let Some(prev) = previous_date {
                let days_diff = (current_date - prev).num_days();
                if days_diff <= 1 {
                    current_streak += 1;
                } else {
                    longest_streak = longest_streak.max(current_streak);
                    current_streak = 1;
                }
            } else {
                current_streak = 1;
            }

            previous_date = Some(current_date);
        }

        longest_streak.max(current_streak)
    }


}

impl Default for HabitTracker {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Utc, Duration};

    #[test]
    fn test_habit_tracker_creation() {
        let tracker = HabitTracker::new();
        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };
        assert!(tracker.validate_completion(&habit, Utc::now()).is_ok());
    }

    #[test]
    fn test_add_completion() {
        let mut tracker = HabitTracker::new();
        let completion = HabitCompletion {
            id: "comp1".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now(),
            verified: true,
            xp_earned: 30,
        };
        assert!(tracker.add_completion(completion).is_ok());
    }

    #[test]
    fn test_validation_frequency_limit() {
        let mut tracker = HabitTracker::new();
        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        let completion1 = HabitCompletion {
            id: "comp1".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now(),
            verified: true,
            xp_earned: 30,
        };

        tracker.add_completion(completion1).unwrap();

        // Should reject second completion on same day
        let completion2 = HabitCompletion {
            id: "comp2".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now() + Duration::hours(1),
            verified: true,
            xp_earned: 30,
        };

        let result = tracker.validate_completion(&habit, completion2.completed_at);
        assert!(result.is_ok());
        assert!(!result.unwrap(), "Should reject second completion on same day");
    }

    #[test]
    fn test_rapid_completion_detection() {
        let mut tracker = HabitTracker::new();
        let habit = Habit {
            id: "habit1".to_string(),
            user_id: "user1".to_string(),
            name: "Morning reading".to_string(),
            category: "education".to_string(),
            xp_reward: 30,
            target_frequency: 7,
            created_at: Utc::now(),
        };

        let completion1 = HabitCompletion {
            id: "comp1".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now() - Duration::days(1),
            verified: true,
            xp_earned: 30,
        };

        tracker.add_completion(completion1).unwrap();

        // Should reject completion within 30 minutes
        let completion2 = HabitCompletion {
            id: "comp2".to_string(),
            habit_id: "habit1".to_string(),
            user_id: "user1".to_string(),
            completed_at: Utc::now() - Duration::days(1) + Duration::minutes(15),
            verified: true,
            xp_earned: 30,
        };

        let result = tracker.validate_completion(&habit, completion2.completed_at);
        assert!(result.is_ok());
        assert!(!result.unwrap(), "Should reject rapid completion");
    }

    #[test]
    fn test_streak_calculation() {
        let mut tracker = HabitTracker::new();

        // Add completions for 5 consecutive days
        for i in 0..5 {
            let completion = HabitCompletion {
                id: format!("comp{}", i),
                habit_id: "habit1".to_string(),
                user_id: "user1".to_string(),
                completed_at: Utc::now() - Duration::days(4 - i),
                verified: true,
                xp_earned: 30,
            };
            tracker.add_completion(completion).unwrap();
        }

        let streak = tracker.calculate_streak("habit1", "user1").unwrap();
        assert_eq!(streak.current_streak, 5);
        assert!(streak.longest_streak >= 5);
    }

    #[test]
    fn test_fraud_detection() {
        let mut tracker = HabitTracker::new();

        // Add suspicious rapid completions
        for i in 0..5 {
            let completion = HabitCompletion {
                id: format!("comp{}", i),
                habit_id: "habit1".to_string(),
                user_id: "user1".to_string(),
                completed_at: Utc::now() - Duration::minutes(5 * i),
                verified: true,
                xp_earned: 30,
            };
            tracker.add_completion(completion).unwrap();
        }

        let fraud_indicators = tracker.detect_fraud("user1").unwrap();
        assert!(!fraud_indicators.is_empty(), "Should detect rapid completion pattern");
    }

    #[test]
    fn test_consistency_calculation() {
        let mut tracker = HabitTracker::new();

        // Add completions with some gaps
        for i in 0..10 {
            if i % 2 == 0 { // Every other day
                let completion = HabitCompletion {
                    id: format!("comp{}", i),
                    habit_id: "habit1".to_string(),
                    user_id: "user1".to_string(),
                    completed_at: Utc::now() - Duration::days(9 - i),
                    verified: true,
                    xp_earned: 30,
                };
                tracker.add_completion(completion).unwrap();
            }
        }

        let streak = tracker.calculate_streak("habit1", "user1").unwrap();
        assert!(streak.consistency_percentage > 0.0);
        assert!(streak.consistency_percentage <= 100.0);
    }
}
