//! XP Calculator - Gamification logic and reward validation
//!
//! This module handles:
//! - XP calculation with complex rules
//! - Reward validation
//! - Anti-cheat in medal system
//! - Level progression
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
//!
//! # Examples
//!
//! ```rust
//! use rust_sidecar_core::modules::xp_calculator::{XpCalculator, XpCalculationParams};
//!
//! let calculator = XpCalculator::new();
//! let params = XpCalculationParams {
//!     base_xp: 100,
//!     multiplier: 1.5,
//!     streak_bonus: 20,
//!     difficulty_modifier: 0.2,
//!     time_of_day_modifier: 0.1,
//! };
//!
//! let result = calculator.calculate_xp(&params, 0).unwrap();
//! println!("Total XP: {}", result.total_xp);
//! println!("Level: {}", result.level_progression.current_level);
//! ```

use crate::error::Result;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::{debug, info};

// Constants
#[allow(dead_code)]
const DEFAULT_BASE_XP: u32 = 100;
#[allow(dead_code)]
const DEFAULT_MULTIPLIER: f64 = 1.0;
#[allow(dead_code)]
const DEFAULT_STREAK_BONUS: u32 = 0;
#[allow(dead_code)]
const DEFAULT_DIFFICULTY_MODIFIER: f64 = 0.0;
#[allow(dead_code)]
const DEFAULT_TIME_OF_DAY_MODIFIER: f64 = 0.0;
#[allow(dead_code)]
const MAX_XP_PER_EVENT: u32 = 1000;
#[allow(dead_code)]
const MIN_XP_PER_EVENT: u32 = 1;
#[allow(dead_code)]
const LEVEL_1_XP: u32 = 0;
#[allow(dead_code)]
const LEVEL_2_XP: u32 = 100;
#[allow(dead_code)]
const LEVEL_3_XP: u32 = 300;
#[allow(dead_code)]
const LEVEL_XP_MULTIPLIER: f64 = 1.5;
#[allow(dead_code)]
const MAX_LEVEL: u32 = 100;
#[allow(dead_code)]
const CHEAT_DETECTION_THRESHOLD: u32 = 10;
#[allow(dead_code)]
const ANTI_CHEAT_WINDOW_HOURS: i64 = 24;

/// XP calculation parameters
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XpCalculationParams {
    pub base_xp: u32,
    pub multiplier: f64,
    pub streak_bonus: u32,
    pub difficulty_modifier: f64,
    pub time_of_day_modifier: f64,
}

/// Calculated XP result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XpResult {
    pub total_xp: u32,
    pub breakdown: XpBreakdown,
    pub level_progression: LevelProgression,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct XpBreakdown {
    pub base_xp: u32,
    pub streak_bonus: u32,
    pub multiplier_bonus: u32,
    pub difficulty_bonus: u32,
    pub time_bonus: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LevelProgression {
    pub current_level: u32,
    pub current_xp: u32,
    pub xp_to_next_level: u32,
    pub percentage_complete: f64,
}

/// Reward validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RewardValidation {
    pub is_valid: bool,
    pub reason: Option<String>,
    pub confidence_score: f64,
}

/// XP calculator engine
pub struct XpCalculator {
    // Reward catalog with XP costs
    reward_catalog: HashMap<String, u32>,
    // User XP history for anti-cheat
    user_xp_history: HashMap<String, Vec<XpHistoryEntry>>,
}

#[derive(Debug, Clone)]
struct XpHistoryEntry {
    timestamp: chrono::DateTime<chrono::Utc>,
    xp_gained: u32,
    _source: String,
}

impl XpCalculator {
    /// Create a new XP calculator instance
    pub fn new() -> Self {
        let mut reward_catalog = HashMap::new();
        // Initialize with some default rewards
        reward_catalog.insert("premium_theme".to_string(), 500);
        reward_catalog.insert("extra_life".to_string(), 1000);
        reward_catalog.insert("bonus_xp_boost".to_string(), 300);
        reward_catalog.insert("custom_avatar".to_string(), 750);

        Self {
            reward_catalog,
            user_xp_history: HashMap::new(),
        }
    }

    /// Add a reward to the catalog
    pub fn add_reward(&mut self, reward_id: String, xp_cost: u32) -> Result<()> {
        if xp_cost == 0 {
            return Err(crate::error::SidecarError::validation(
                "XP cost must be greater than 0",
            ));
        }
        self.reward_catalog.insert(reward_id, xp_cost);
        Ok(())
    }

    /// Record XP gain for a user
    pub fn record_xp_gain(
        &mut self,
        user_id: String,
        xp_gained: u32,
        source: String,
    ) -> Result<()> {
        info!(
            "Recording XP gain for user {}: {} XP from {}",
            user_id, xp_gained, source
        );
        let entry = XpHistoryEntry {
            timestamp: chrono::Utc::now(),
            xp_gained,
            _source: source,
        };
        let user_id_clone = user_id.clone();
        self.user_xp_history.entry(user_id).or_default().push(entry);
        debug!(
            "Total XP history entries for user: {}",
            self.user_xp_history
                .get(&user_id_clone)
                .map(|v| v.len())
                .unwrap_or(0)
        );
        Ok(())
    }

    /// Calculate XP with given parameters
    pub fn calculate_xp(
        &self,
        params: &XpCalculationParams,
        current_total_xp: u32,
    ) -> Result<XpResult> {
        let breakdown = XpBreakdown {
            base_xp: params.base_xp,
            streak_bonus: params.streak_bonus,
            multiplier_bonus: ((params.base_xp as f64) * (params.multiplier - 1.0)) as u32,
            difficulty_bonus: ((params.base_xp as f64) * params.difficulty_modifier) as u32,
            time_bonus: ((params.base_xp as f64) * params.time_of_day_modifier) as u32,
        };

        let total_xp = breakdown.base_xp
            + breakdown.streak_bonus
            + breakdown.multiplier_bonus
            + breakdown.difficulty_bonus
            + breakdown.time_bonus;

        let level_progression = self.calculate_level_progression(current_total_xp + total_xp)?;

        Ok(XpResult {
            total_xp,
            breakdown,
            level_progression,
        })
    }

    /// Calculate level progression
    fn calculate_level_progression(&self, total_xp: u32) -> Result<LevelProgression> {
        // Simple level formula: level = sqrt(xp / 100)
        let current_level = ((total_xp as f64) / 100.0).sqrt() as u32;
        let xp_for_current_level = current_level * current_level * 100;
        let xp_for_next_level = (current_level + 1) * (current_level + 1) * 100;
        let xp_to_next_level = xp_for_next_level - total_xp;
        let percentage_complete = if xp_for_next_level > xp_for_current_level {
            ((total_xp - xp_for_current_level) as f64)
                / ((xp_for_next_level - xp_for_current_level) as f64)
                * 100.0
        } else {
            0.0
        };

        Ok(LevelProgression {
            current_level,
            current_xp: total_xp,
            xp_to_next_level,
            percentage_complete,
        })
    }

    /// Validate reward redemption
    pub fn validate_reward(
        &self,
        user_id: &str,
        reward_id: &str,
        user_xp: u32,
    ) -> Result<RewardValidation> {
        // Check if reward exists
        let xp_cost = match self.reward_catalog.get(reward_id) {
            Some(cost) => *cost,
            None => {
                return Ok(RewardValidation {
                    is_valid: false,
                    reason: Some("Reward not found in catalog".to_string()),
                    confidence_score: 1.0,
                });
            }
        };

        // Check if user has enough XP
        if user_xp < xp_cost {
            return Ok(RewardValidation {
                is_valid: false,
                reason: Some(format!(
                    "Insufficient XP: have {}, need {}",
                    user_xp, xp_cost
                )),
                confidence_score: 1.0,
            });
        }

        // Check for suspicious redemption patterns
        if let Some(history) = self.user_xp_history.get(user_id) {
            if history.len() > 10 {
                let recent_xp: u32 = history
                    .iter()
                    .filter(|entry| {
                        let hours_ago = (chrono::Utc::now() - entry.timestamp).num_hours();
                        hours_ago < 24
                    })
                    .map(|entry| entry.xp_gained)
                    .sum();

                // If user gained massive XP recently, might be suspicious
                if recent_xp > 5000 {
                    return Ok(RewardValidation {
                        is_valid: false,
                        reason: Some("Suspicious XP gain pattern detected".to_string()),
                        confidence_score: 0.8,
                    });
                }
            }
        }

        Ok(RewardValidation {
            is_valid: true,
            reason: None,
            confidence_score: 1.0,
        })
    }

    /// Detect cheating in medal system
    pub fn detect_cheating(&self, user_id: &str) -> Result<Vec<String>> {
        let mut cheating_indicators = Vec::new();

        if let Some(history) = self.user_xp_history.get(user_id) {
            if history.len() < 2 {
                return Ok(cheating_indicators);
            }

            // Check for impossible XP gain rates
            let mut sorted_history: Vec<_> = history.clone();
            sorted_history.sort_by_key(|a| a.timestamp);

            for window in sorted_history.windows(2) {
                let seconds_diff = (window[1].timestamp - window[0].timestamp).num_seconds();
                let time_diff = (window[1].timestamp - window[0].timestamp).num_minutes();
                let xp_diff = window[1].xp_gained.abs_diff(window[0].xp_gained);

                if seconds_diff < 10 && (window[0].xp_gained >= 200 || window[1].xp_gained >= 200) {
                    cheating_indicators.push(format!(
                        "Suspicious rapid XP gain: {} XP in {} seconds",
                        window[1].xp_gained, seconds_diff
                    ));
                } else if time_diff > 0 && xp_diff as f64 / time_diff as f64 > 1000.0 {
                    cheating_indicators.push(format!(
                        "Suspicious XP gain rate: {} XP in {} minutes",
                        xp_diff, time_diff
                    ));
                }
            }

            // Check for consistent high XP gains (bot-like behavior)
            let xp_gains: Vec<u32> = history.iter().map(|entry| entry.xp_gained).collect();
            if xp_gains.len() > 5 {
                let avg_gain = xp_gains.iter().sum::<u32>() as f64 / xp_gains.len() as f64;
                let all_high = xp_gains
                    .iter()
                    .all(|&gain| gain as f64 > avg_gain * 0.9 && (gain as f64) < avg_gain * 1.1);

                if all_high && avg_gain > 100.0 {
                    cheating_indicators.push(
                        "Suspiciously consistent XP gains detected (possible bot)".to_string(),
                    );
                }
            }

            // Check for rapid successive completions
            let recent_completions: Vec<_> = history
                .iter()
                .filter(|entry| {
                    let minutes_ago = (Utc::now() - entry.timestamp).num_minutes();
                    minutes_ago < 10
                })
                .collect();

            if recent_completions.len() > 20 {
                cheating_indicators.push(format!(
                    "Unusual activity: {} completions in 10 minutes",
                    recent_completions.len()
                ));
            }
        }

        Ok(cheating_indicators)
    }
}

impl Default for XpCalculator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_xp_calculation() {
        let calculator = XpCalculator::new();
        let params = XpCalculationParams {
            base_xp: 100,
            multiplier: 1.5,
            streak_bonus: 20,
            difficulty_modifier: 0.2,
            time_of_day_modifier: 0.1,
        };
        let result = calculator
            .calculate_xp(&params, 0)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(result.total_xp > 0);
        assert_eq!(result.breakdown.base_xp, 100);
    }

    #[test]
    fn test_level_progression() {
        let calculator = XpCalculator::new();
        let progression = calculator
            .calculate_level_progression(500)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(progression.current_level, 2); // sqrt(500/100) = sqrt(5) ≈ 2
    }

    #[test]
    fn test_reward_validation_insufficient_xp() {
        let calculator = XpCalculator::new();
        let validation = calculator
            .validate_reward("user1", "premium_theme", 100)
            .unwrap();
        assert!(!validation.is_valid);
        assert!(validation
            .reason
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .contains("Insufficient XP"));
    }

    #[test]
    fn test_reward_validation_sufficient_xp() {
        let calculator = XpCalculator::new();
        let validation = calculator
            .validate_reward("user1", "premium_theme", 1000)
            .unwrap();
        assert!(validation.is_valid);
    }

    #[test]
    fn test_reward_not_found() {
        let calculator = XpCalculator::new();
        let validation = calculator
            .validate_reward("user1", "nonexistent_reward", 1000)
            .unwrap();
        assert!(!validation.is_valid);
        assert!(validation
            .reason
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .contains("not found"));
    }

    #[test]
    fn test_cheat_detection_rapid_xp_gain() {
        let mut calculator = XpCalculator::new();
        let user_id = "user1";

        // Add suspicious rapid XP gains
        for i in 0..5 {
            calculator
                .record_xp_gain(user_id.to_string(), 500, format!("completion_{}", i))
                .unwrap();
        }

        let indicators = calculator.detect_cheating(user_id).unwrap();
        assert!(
            !indicators.is_empty(),
            "Should detect rapid XP gain pattern"
        );
    }

    #[test]
    fn test_cheat_detection_consistent_gains() {
        let mut calculator = XpCalculator::new();
        let user_id = "user1";

        // Add consistent high XP gains (bot-like)
        for i in 0..10 {
            calculator
                .record_xp_gain(
                    user_id.to_string(),
                    150, // Consistent high value
                    format!("completion_{}", i),
                )
                .unwrap();
        }

        let indicators = calculator.detect_cheating(user_id).unwrap();
        assert!(!indicators.is_empty(), "Should detect consistent XP gains");
    }

    #[test]
    fn test_reward_catalog() {
        let mut calculator = XpCalculator::new();
        calculator
            .add_reward("custom_reward".to_string(), 250)
            .unwrap();

        let validation = calculator
            .validate_reward("user1", "custom_reward", 300)
            .unwrap();
        assert!(validation.is_valid);
    }

    #[test]
    fn test_add_reward_invalid_cost() {
        let mut calculator = XpCalculator::new();
        let result = calculator.add_reward("invalid_reward".to_string(), 0);
        assert!(result.is_err(), "Should reject zero XP cost");
    }
}
