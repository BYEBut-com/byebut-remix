use super::content_brief::Segment;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Playbook configuration for a segment''s referral strategy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaybookConfig {
    pub segment: Segment,
    pub min_reward_multiplier: f32,
    pub max_reward_multiplier: f32,
    pub incentive_message: String,
    pub bonus_thresholds: Vec<BonusThreshold>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BonusThreshold {
    pub referral_count: u32,
    pub bonus_percentage: f32,
}

/// Package of rewards for a referral
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RewardPackage {
    pub referrer_reward: f32,
    pub referred_reward: f32,
    pub total_value: f32,
    pub multiplier: f32,
    pub valid_until: DateTime<Utc>,
}

/// Referral engine for calculating and managing referral rewards
#[derive(Debug, Clone)]
pub struct ReferralEngine {
    playbooks: HashMap<Segment, PlaybookConfig>,
    base_reward: f32,
}

impl ReferralEngine {
    /// Create a new referral engine with default configurations
    pub fn new(base_reward: f32) -> Self {
        let mut engine = ReferralEngine {
            playbooks: HashMap::new(),
            base_reward,
        };
        engine.initialize_default_playbooks();
        engine
    }

    /// Initialize default playbooks for each segment
    fn initialize_default_playbooks(&mut self) {
        use super::content_brief::Segment::*;

        let playbooks = vec![
            (
                Enterprise,
                PlaybookConfig {
                    segment: Enterprise,
                    min_reward_multiplier: 2.0,
                    max_reward_multiplier: 5.0,
                    incentive_message: "Enterprise clients receive premium referral rewards"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 5,
                            bonus_percentage: 10.0,
                        },
                        BonusThreshold {
                            referral_count: 10,
                            bonus_percentage: 25.0,
                        },
                        BonusThreshold {
                            referral_count: 20,
                            bonus_percentage: 50.0,
                        },
                    ],
                },
            ),
            (
                Hospital,
                PlaybookConfig {
                    segment: Hospital,
                    min_reward_multiplier: 1.8,
                    max_reward_multiplier: 4.0,
                    incentive_message: "Healthcare institutions receive special referral benefits"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 3,
                            bonus_percentage: 15.0,
                        },
                        BonusThreshold {
                            referral_count: 8,
                            bonus_percentage: 30.0,
                        },
                    ],
                },
            ),
            (
                Government,
                PlaybookConfig {
                    segment: Government,
                    min_reward_multiplier: 2.5,
                    max_reward_multiplier: 6.0,
                    incentive_message: "Government partnerships unlock exclusive rewards"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 4,
                            bonus_percentage: 20.0,
                        },
                        BonusThreshold {
                            referral_count: 12,
                            bonus_percentage: 40.0,
                        },
                    ],
                },
            ),
            (
                Office,
                PlaybookConfig {
                    segment: Office,
                    min_reward_multiplier: 1.5,
                    max_reward_multiplier: 3.5,
                    incentive_message: "Corporate offices get competitive referral incentives"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 5,
                            bonus_percentage: 12.0,
                        },
                        BonusThreshold {
                            referral_count: 15,
                            bonus_percentage: 28.0,
                        },
                    ],
                },
            ),
            (
                Family,
                PlaybookConfig {
                    segment: Family,
                    min_reward_multiplier: 1.0,
                    max_reward_multiplier: 2.5,
                    incentive_message: "Family plans come with friendly referral bonuses"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 2,
                            bonus_percentage: 10.0,
                        },
                        BonusThreshold {
                            referral_count: 5,
                            bonus_percentage: 20.0,
                        },
                    ],
                },
            ),
            (
                School,
                PlaybookConfig {
                    segment: School,
                    min_reward_multiplier: 1.2,
                    max_reward_multiplier: 3.0,
                    incentive_message: "Educational institutions enjoy special referral programs"
                        .to_string(),
                    bonus_thresholds: vec![
                        BonusThreshold {
                            referral_count: 3,
                            bonus_percentage: 15.0,
                        },
                        BonusThreshold {
                            referral_count: 10,
                            bonus_percentage: 35.0,
                        },
                    ],
                },
            ),
        ];

        for (segment, playbook) in playbooks {
            self.playbooks.insert(segment, playbook);
        }
    }

    /// Calculate reward for a referral between two segments
    pub fn calculate_reward(
        &self,
        referrer_segment: Segment,
        referred_segment: Segment,
    ) -> RewardPackage {
        let referrer_playbook = self
            .playbooks
            .get(&referrer_segment)
            .cloned()
            .unwrap_or_else(|| PlaybookConfig {
                segment: referrer_segment,
                min_reward_multiplier: 1.0,
                max_reward_multiplier: 2.0,
                incentive_message: "Standard referral rewards".to_string(),
                bonus_thresholds: vec![],
            });

        let referred_playbook = self
            .playbooks
            .get(&referred_segment)
            .cloned()
            .unwrap_or_else(|| PlaybookConfig {
                segment: referred_segment,
                min_reward_multiplier: 1.0,
                max_reward_multiplier: 2.0,
                incentive_message: "Standard referral rewards".to_string(),
                bonus_thresholds: vec![],
            });

        // Calculate multiplier based on segment importance
        let multiplier = (referrer_playbook.max_reward_multiplier
            + referred_playbook.min_reward_multiplier)
            / 2.0;

        let referrer_reward = self.base_reward * multiplier;
        let referred_reward = self.base_reward * (multiplier * 0.75); // referred gets 75% of referrer''s reward

        let total_value = referrer_reward + referred_reward;
        let valid_until = Utc::now() + Duration::days(30);

        RewardPackage {
            referrer_reward,
            referred_reward,
            total_value,
            multiplier,
            valid_until,
        }
    }

    /// Get the playbook configuration for a segment
    pub fn get_playbook(&self, segment: Segment) -> PlaybookConfig {
        self.playbooks
            .get(&segment)
            .cloned()
            .unwrap_or_else(|| PlaybookConfig {
                segment,
                min_reward_multiplier: 1.0,
                max_reward_multiplier: 2.0,
                incentive_message: "Standard referral program".to_string(),
                bonus_thresholds: vec![],
            })
    }

    /// Validate a referral relationship
    pub fn validate_referral(&self, referrer_id: &str, referred_id: &str) -> Result<(), String> {
        // Check basic validation
        if referrer_id.is_empty() {
            return Err("Referrer ID cannot be empty".to_string());
        }

        if referred_id.is_empty() {
            return Err("Referred ID cannot be empty".to_string());
        }

        if referrer_id == referred_id {
            return Err("Referrer and referred must be different".to_string());
        }

        Ok(())
    }

    /// Calculate bonus based on referral count
    pub fn calculate_bonus_percentage(&self, segment: Segment, referral_count: u32) -> f32 {
        if let Some(playbook) = self.playbooks.get(&segment) {
            let mut bonus = 0.0;
            for threshold in &playbook.bonus_thresholds {
                if referral_count >= threshold.referral_count {
                    bonus = threshold.bonus_percentage;
                }
            }
            bonus
        } else {
            0.0
        }
    }

    /// Apply bonus to reward package
    pub fn apply_bonus_to_reward(
        &self,
        mut package: RewardPackage,
        bonus_percentage: f32,
    ) -> RewardPackage {
        let bonus_multiplier = 1.0 + (bonus_percentage / 100.0);
        package.referrer_reward *= bonus_multiplier;
        package.referred_reward *= bonus_multiplier;
        package.total_value = package.referrer_reward + package.referred_reward;
        package
    }

    /// Set base reward value
    pub fn set_base_reward(&mut self, reward: f32) {
        if reward > 0.0 {
            self.base_reward = reward;
        }
    }

    /// Get base reward value
    pub fn get_base_reward(&self) -> f32 {
        self.base_reward
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_referral_engine_creation() {
        let engine = ReferralEngine::new(10.0);
        assert_eq!(engine.get_base_reward(), 10.0);
    }

    #[test]
    fn test_calculate_reward() {
        let engine = ReferralEngine::new(10.0);
        let reward = engine.calculate_reward(Segment::Enterprise, Segment::Hospital);
        assert!(reward.referrer_reward > 0.0);
        assert!(reward.referred_reward > 0.0);
        assert!(reward.total_value > 0.0);
    }

    #[test]
    fn test_get_playbook() {
        let engine = ReferralEngine::new(10.0);
        let playbook = engine.get_playbook(Segment::Enterprise);
        assert_eq!(playbook.segment, Segment::Enterprise);
        assert!(playbook.min_reward_multiplier > 0.0);
    }

    #[test]
    fn test_validate_referral() {
        let engine = ReferralEngine::new(10.0);

        assert!(engine.validate_referral("user1", "user2").is_ok());

        assert!(engine.validate_referral("", "user2").is_err());
        assert!(engine.validate_referral("user1", "").is_err());
        assert!(engine.validate_referral("user1", "user1").is_err());
    }

    #[test]
    fn test_calculate_bonus_percentage() {
        let engine = ReferralEngine::new(10.0);
        let bonus = engine.calculate_bonus_percentage(Segment::Enterprise, 15);
        assert!(bonus > 0.0);
    }

    #[test]
    fn test_apply_bonus_to_reward() {
        let engine = ReferralEngine::new(10.0);
        let mut reward = engine.calculate_reward(Segment::Family, Segment::Family);
        let original_total = reward.total_value;
        reward = engine.apply_bonus_to_reward(reward, 20.0); // 20% bonus
        assert!(reward.total_value > original_total);
    }
}
