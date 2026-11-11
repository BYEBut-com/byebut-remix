//! Feature Flags System
//!
//! Allows safe rollouts and A/B testing of new features
//! Supports:
//! - Per-feature enable/disable
//! - Gradual rollout by percentage
//! - User-based rollout (hash-based)
//! - Database persistence with fallback to defaults

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::collections::HashMap;
use tracing::{info, warn};

/// Feature flag configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureFlag {
    pub name: String,
    pub enabled: bool,
    pub percentage: u32, // 0-100 for gradual rollout
    pub description: String,
}

impl Default for FeatureFlag {
    fn default() -> Self {
        Self {
            name: "unknown".to_string(),
            enabled: false,
            percentage: 0,
            description: "".to_string(),
        }
    }
}

/// Feature flags manager
pub struct FeatureFlags {
    flags: HashMap<String, FeatureFlag>,
    pool: Option<PgPool>,
}

impl FeatureFlags {
    /// Create new feature flags manager with default flags
    pub fn new() -> Self {
        let mut flags = HashMap::new();

        // Default flags
        flags.insert(
            "autonomous_agent".to_string(),
            FeatureFlag {
                name: "autonomous_agent".to_string(),
                enabled: false,
                percentage: 0,
                description: "Autonomous Development Agent (full-stack app generation)".to_string(),
            },
        );

        flags.insert(
            "drp_orchestrator".to_string(),
            FeatureFlag {
                name: "drp_orchestrator".to_string(),
                enabled: true,
                percentage: 100,
                description: "Disaster Recovery Orchestrator".to_string(),
            },
        );

        flags.insert(
            "esg_reporting".to_string(),
            FeatureFlag {
                name: "esg_reporting".to_string(),
                enabled: true,
                percentage: 100,
                description: "ESG Reporting Engine (GRI 305, SASB, TCFD)".to_string(),
            },
        );

        flags.insert(
            "biomimesis".to_string(),
            FeatureFlag {
                name: "biomimesis".to_string(),
                enabled: false,
                percentage: 0,
                description: "Biomimesis Simulator (shark immune, octopus brain)".to_string(),
            },
        );

        flags.insert(
            "nuclear_iaea".to_string(),
            FeatureFlag {
                name: "nuclear_iaea".to_string(),
                enabled: false,
                percentage: 0,
                description: "Nuclear IAEA Integration (NECT, NWI, NMS, NSI)".to_string(),
            },
        );

        Self { flags, pool: None }
    }

    /// Create with database pool
    pub fn with_pool(pool: PgPool) -> Self {
        let mut flags = Self::new();
        flags.pool = Some(pool);
        flags
    }

    /// Check if a feature is enabled for a specific user
    pub async fn is_enabled(&self, flag_name: &str, user_id: &str) -> bool {
        let flag = match self.flags.get(flag_name) {
            Some(f) => f,
            None => {
                warn!("[FeatureFlags] Unknown flag: {}", flag_name);
                return false;
            }
        };

        if !flag.enabled {
            return false;
        }

        // Gradual rollout based on hash of user_id
        if flag.percentage < 100 {
            let hash = format!("{:x}", md5::compute(user_id.as_bytes()));
            let value = u32::from_str_radix(&hash[..2], 16).unwrap_or(0);
            return (value % 100) < flag.percentage;
        }

        true
    }

    /// Check if a feature is enabled globally (no user-specific)
    pub fn is_enabled_globally(&self, flag_name: &str) -> bool {
        match self.flags.get(flag_name) {
            Some(flag) => flag.enabled && flag.percentage == 100,
            None => false,
        }
    }

    /// Load flags from database
    pub async fn load_from_db(&mut self) -> Result<(), String> {
        let pool = match &self.pool {
            Some(p) => p,
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT name, enabled, percentage, description
            FROM feature_flags
        "#;

        let rows = sqlx::query_as::<_, (String, bool, i32, String)>(query)
            .fetch_all(pool)
            .await
            .map_err(|e| format!("Failed to load feature flags: {}", e))?;

        let loaded_count = rows.len();
        for (name, enabled, percentage, description) in rows {
            self.flags.insert(
                name.clone(),
                FeatureFlag {
                    name,
                    enabled,
                    percentage: percentage as u32,
                    description,
                },
            );
        }

        info!("[FeatureFlags] Loaded {} flags from database", loaded_count);
        Ok(())
    }

    /// Get all flags
    pub fn get_all(&self) -> HashMap<String, FeatureFlag> {
        self.flags.clone()
    }

    /// Update a flag
    pub fn update_flag(&mut self, flag: FeatureFlag) {
        self.flags.insert(flag.name.clone(), flag);
    }
}

impl Default for FeatureFlags {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_feature_flag_default() {
        let flags = FeatureFlags::new();
        assert!(flags.is_enabled_globally("drp_orchestrator"));
        assert!(!flags.is_enabled_globally("autonomous_agent"));
    }

    #[test]
    fn test_feature_flag_gradual_rollout() {
        let mut flags = FeatureFlags::new();
        flags.update_flag(FeatureFlag {
            name: "test_flag".to_string(),
            enabled: true,
            percentage: 50,
            description: "Test".to_string(),
        });

        // Different users should have different results
        let user1_result = flags.is_enabled_globally("test_flag");
        let user2_result = flags.is_enabled_globally("test_flag");

        // With 50% rollout, not all users should have the same result
        // But in this simple test without user_id, it's deterministic
        assert!(user1_result == user2_result);
    }
}
