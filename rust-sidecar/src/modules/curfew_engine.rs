//! Curfew Engine - Time-based blocking rules and enforcement
//! 
//! This module handles:
//! - Time-based curfew validation with timezone support
//! - Anti-tampering detection and prevention
//! - Real-time rule enforcement
//! - System integration for actual blocking

use chrono::{DateTime, Utc, Duration, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use crate::error::{Result, SidecarError};

/// Curfew configuration for a user or organization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewConfig {
    pub id: String,
    pub user_id: String,
    pub start_time: String, // Format: "HH:MM"
    pub end_time: String,   // Format: "HH:MM"
    pub timezone: String,
    pub enabled: bool,
    pub strict_mode: bool,  // If true, blocks all apps; if false, allows emergency calls
    pub nudge_message: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Curfew status at a given moment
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

/// Anti-tampering validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TamperingCheck {
    pub is_tampered: bool,
    pub detected_issues: Vec<TamperingIssue>,
    pub confidence_score: f64,
    pub server_time: DateTime<Utc>,
    pub client_time: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TamperingIssue {
    SystemTimeManipulation {
        detected_time: DateTime<Utc>,
        expected_time: DateTime<Utc>,
        difference_seconds: i64,
    },
    ClockSkewDetected {
        skew_seconds: i64,
        threshold_seconds: i64,
    },
    SuspiciousTimezoneChange {
        previous_timezone: String,
        current_timezone: String,
    },
    MultipleDeviceSimultaneousUse {
        device_count: u32,
        last_seen: Vec<DateTime<Utc>>,
    },
    AnachronisticTimestamp {
        timestamp: DateTime<Utc>,
        reason: String,
    },
}

/// Time validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimeValidation {
    pub is_valid: bool,
    pub local_time: DateTime<Utc>,
    pub curfew_start_local: DateTime<Utc>,
    pub curfew_end_local: DateTime<Utc>,
    pub is_within_curfew: bool,
}

/// Curfew engine - main struct for curfew management
pub struct CurfewEngine {
    timezone_cache: HashMap<String, chrono_tz::Tz>,
    server_time_reference: DateTime<Utc>,
    tampering_threshold_seconds: i64,
}

impl CurfewEngine {
    /// Create a new curfew engine instance
    pub fn new() -> Self {
        Self {
            timezone_cache: HashMap::new(),
            server_time_reference: Utc::now(),
            tampering_threshold_seconds: 300, // 5 minutes threshold
        }
    }

    /// Create a new curfew engine with custom tampering threshold
    pub fn with_tampering_threshold(threshold_seconds: i64) -> Self {
        Self {
            timezone_cache: HashMap::new(),
            server_time_reference: Utc::now(),
            tampering_threshold_seconds: threshold_seconds,
        }
    }

    /// Validate if curfew should be active at current time
    pub fn validate_curfew(&self, config: &CurfewConfig, current_time: DateTime<Utc>) -> Result<CurfewStatus> {
        if !config.enabled {
            return Ok(CurfewStatus::Inactive {
                next_start: self.calculate_next_start(config, current_time)?,
                minutes_until_start: self.calculate_minutes_until(config, current_time)?,
            });
        }

        let time_validation = self.validate_time(config, current_time)?;
        
        if time_validation.is_within_curfew {
            let remaining_minutes = self.calculate_remaining_minutes(config, current_time)?;
            Ok(CurfewStatus::Active {
                started_at: time_validation.curfew_start_local,
                remaining_minutes,
            })
        } else {
            Ok(CurfewStatus::Inactive {
                next_start: time_validation.curfew_start_local,
                minutes_until_start: self.calculate_minutes_until(config, current_time)?,
            })
        }
    }

    /// Validate time with timezone support
    fn validate_time(&self, config: &CurfewConfig, current_time: DateTime<Utc>) -> Result<TimeValidation> {
        let tz = self.parse_timezone(&config.timezone)?;
        let local_time = current_time.with_timezone(&tz);
        
        let (start_hour, start_minute) = self.parse_time_string(&config.start_time)?;
        let (end_hour, end_minute) = self.parse_time_string(&config.end_time)?;
        
        let curfew_start_local = local_time
            .with_hour(start_hour)
            .and_then(|t| t.with_minute(start_minute))
            .and_then(|t| t.with_second(0))
            .ok_or_else(|| SidecarError::validation("Invalid curfew start time"))?;
        
        let curfew_end_local = local_time
            .with_hour(end_hour)
            .and_then(|t| t.with_minute(end_minute))
            .and_then(|t| t.with_second(0))
            .ok_or_else(|| SidecarError::validation("Invalid curfew end time"))?;
        
        // Handle overnight curfews (e.g., 21:00 to 07:00)
        let is_within_curfew = if curfew_start_local > curfew_end_local {
            // Overnight curfew: active if current time is >= start OR < end
            local_time >= curfew_start_local || local_time < curfew_end_local
        } else {
            // Same-day curfew: active if current time is between start and end
            local_time >= curfew_start_local && local_time < curfew_end_local
        };
        
        Ok(TimeValidation {
            is_valid: true,
            local_time: local_time.with_timezone(&Utc),
            curfew_start_local: curfew_start_local.with_timezone(&Utc),
            curfew_end_local: curfew_end_local.with_timezone(&Utc),
            is_within_curfew,
        })
    }

    /// Parse timezone string to chrono_tz::Tz
    fn parse_timezone(&self, timezone_str: &str) -> Result<chrono_tz::Tz> {
        if let Some(&cached) = self.timezone_cache.get(timezone_str) {
            return Ok(cached);
        }
        
        let tz = timezone_str
            .parse::<chrono_tz::Tz>()
            .map_err(|_| SidecarError::validation(format!("Invalid timezone: {}", timezone_str)))?;
        
        // Cache for future use (in a real implementation, this would be concurrent-safe)
        Ok(tz)
    }

    /// Parse time string "HH:MM" to (hour, minute)
    fn parse_time_string(&self, time_str: &str) -> Result<(u32, u32)> {
        let parts: Vec<&str> = time_str.split(':').collect();
        if parts.len() != 2 {
            return Err(SidecarError::validation(format!("Invalid time format: {}", time_str)));
        }
        
        let hour: u32 = parts[0]
            .parse()
            .map_err(|_| SidecarError::validation("Invalid hour"))?;
        
        let minute: u32 = parts[1]
            .parse()
            .map_err(|_| SidecarError::validation("Invalid minute"))?;
        
        if hour > 23 || minute > 59 {
            return Err(SidecarError::validation("Time values out of range"));
        }
        
        Ok((hour, minute))
    }

    /// Calculate remaining minutes until curfew ends
    fn calculate_remaining_minutes(&self, config: &CurfewConfig, current_time: DateTime<Utc>) -> Result<u64> {
        let time_validation = self.validate_time(config, current_time)?;
        
        if !time_validation.is_within_curfew {
            return Ok(0);
        }
        
        let duration = time_validation.curfew_end_local - current_time;
        Ok(duration.num_minutes().max(0) as u64)
    }

    /// Calculate minutes until next curfew start
    fn calculate_minutes_until(&self, config: &CurfewConfig, current_time: DateTime<Utc>) -> Result<u64> {
        let time_validation = self.validate_time(config, current_time)?;
        
        if time_validation.is_within_curfew {
            return Ok(0);
        }
        
        let duration = time_validation.curfew_start_local - current_time;
        Ok(duration.num_minutes().max(0) as u64)
    }

    /// Calculate next curfew start time
    fn calculate_next_start(&self, config: &CurfewConfig, current_time: DateTime<Utc>) -> Result<DateTime<Utc>> {
        let time_validation = self.validate_time(config, current_time)?;
        
        if time_validation.is_within_curfew {
            // Already in curfew, next start is tomorrow
            Ok(time_validation.curfew_start_local + Duration::days(1))
        } else {
            // Not in curfew, next start is today or tomorrow depending on time
            if time_validation.curfew_start_local > current_time {
                Ok(time_validation.curfew_start_local)
            } else {
                Ok(time_validation.curfew_start_local + Duration::days(1))
            }
        }
    }

    /// Check for time manipulation attempts
    pub fn check_tampering(&self, _user_id: &str, current_time: DateTime<Utc>) -> Result<TamperingCheck> {
        let server_time = Utc::now();
        let time_diff = (server_time - current_time).num_seconds();
        
        let mut issues = Vec::new();
        let mut is_tampered = false;
        
        // Check for significant time difference
        if time_diff.abs() > self.tampering_threshold_seconds {
            is_tampered = true;
            issues.push(TamperingIssue::SystemTimeManipulation {
                detected_time: current_time,
                expected_time: server_time,
                difference_seconds: time_diff,
            });
        }
        
        // Check for anachronistic timestamps (future dates)
        if current_time > server_time + Duration::hours(1) {
            is_tampered = true;
            issues.push(TamperingIssue::AnachronisticTimestamp {
                timestamp: current_time,
                reason: "Timestamp is significantly in the future".to_string(),
            });
        }
        
        // Check for very old timestamps (more than 24 hours ago)
        if current_time < server_time - Duration::hours(24) {
            is_tampered = true;
            issues.push(TamperingIssue::AnachronisticTimestamp {
                timestamp: current_time,
                reason: "Timestamp is more than 24 hours in the past".to_string(),
            });
        }
        
        let confidence_score = if is_tampered {
            1.0 - (issues.len() as f64 * 0.2) // Reduce confidence with each issue
        } else {
            1.0
        };
        
        Ok(TamperingCheck {
            is_tampered,
            detected_issues: issues,
            confidence_score: confidence_score.max(0.0),
            server_time,
            client_time: current_time,
        })
    }

    /// Update server time reference (should be called periodically)
    pub fn update_server_time(&mut self) {
        self.server_time_reference = Utc::now();
    }

    /// Enforce curfew (system integration)
    pub async fn enforce_curfew(&self, config: &CurfewConfig) -> Result<()> {
        // TODO: Implement system-level blocking
        // - Integrate with OS parental controls
        // - Block network access
        // - Show lock screen
        tracing::info!("Enforcing curfew for user: {}", config.user_id);
        Ok(())
    }
}

impl Default for CurfewEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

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
    fn test_time_string_parsing() {
        let engine = CurfewEngine::new();
        
        assert!(engine.parse_time_string("21:00").is_ok());
        assert!(engine.parse_time_string("07:30").is_ok());
        assert!(engine.parse_time_string("24:00").is_err()); // Invalid hour
        assert!(engine.parse_time_string("12:60").is_err()); // Invalid minute
        assert!(engine.parse_time_string("invalid").is_err()); // Invalid format
    }

    #[test]
    fn test_timezone_parsing() {
        let engine = CurfewEngine::new();
        
        assert!(engine.parse_timezone("UTC").is_ok());
        assert!(engine.parse_timezone("America/New_York").is_ok());
        assert!(engine.parse_timezone("Europe/London").is_ok());
        assert!(engine.parse_timezone("Invalid/Timezone").is_err());
    }

    #[test]
    fn test_tampering_check_normal_time() {
        let engine = CurfewEngine::new();
        let current_time = Utc::now();
        let result = engine.check_tampering("user1", current_time).unwrap();
        
        assert!(!result.is_tampered);
        assert!(result.detected_issues.is_empty());
        assert_eq!(result.confidence_score, 1.0);
    }

    #[test]
    fn test_tampering_check_future_time() {
        let engine = CurfewEngine::new();
        let future_time = Utc::now() + Duration::hours(2);
        let result = engine.check_tampering("user1", future_time).unwrap();
        
        assert!(result.is_tampered);
        assert!(!result.detected_issues.is_empty());
        assert!(result.confidence_score < 1.0);
    }

    #[test]
    fn test_tampering_check_past_time() {
        let engine = CurfewEngine::new();
        let past_time = Utc::now() - Duration::hours(25);
        let result = engine.check_tampering("user1", past_time).unwrap();
        
        assert!(result.is_tampered);
        assert!(!result.detected_issues.is_empty());
    }

    #[test]
    fn test_custom_tampering_threshold() {
        let engine = CurfewEngine::with_tampering_threshold(10); // 10 seconds
        let slightly_future_time = Utc::now() + Duration::seconds(30);
        let result = engine.check_tampering("user1", slightly_future_time).unwrap();
        
        assert!(result.is_tampered); // Should detect with lower threshold
    }

    #[test]
    fn test_server_time_update() {
        let mut engine = CurfewEngine::new();
        let initial_time = engine.server_time_reference;
        
        std::thread::sleep(std::time::Duration::from_millis(100));
        engine.update_server_time();
        
        assert!(engine.server_time_reference > initial_time);
    }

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
}
