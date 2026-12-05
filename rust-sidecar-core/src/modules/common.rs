//! Common utilities and shared functionality for modules

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Storage utility for in-memory data structures
pub struct InMemoryStorage<T> {
    data: HashMap<String, Vec<T>>,
}

impl<T: Clone> InMemoryStorage<T> {
    pub fn new() -> Self {
        Self {
            data: HashMap::new(),
        }
    }

    pub fn add(&mut self, key: String, value: T) {
        self.data.entry(key).or_default().push(value);
    }

    pub fn get(&self, key: &str) -> Option<&Vec<T>> {
        self.data.get(key)
    }

    pub fn get_mut(&mut self, key: &str) -> Option<&mut Vec<T>> {
        self.data.get_mut(key)
    }

    pub fn len(&self) -> usize {
        self.data.len()
    }

    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }

    pub fn iter(&self) -> impl Iterator<Item = (&String, &Vec<T>)> {
        self.data.iter()
    }

    pub fn keys(&self) -> impl Iterator<Item = &String> {
        self.data.keys()
    }
}

impl<T: Clone> Default for InMemoryStorage<T> {
    fn default() -> Self {
        Self::new()
    }
}

/// Time-based validation utilities
pub struct TimeValidator;

impl TimeValidator {
    /// Check if two timestamps are within the same day
    pub fn is_same_day(a: DateTime<Utc>, b: DateTime<Utc>) -> bool {
        let days_diff = (a - b).num_days().abs();
        days_diff < 1
    }

    /// Check if time difference is suspiciously short
    pub fn is_suspiciously_rapid(
        a: DateTime<Utc>,
        b: DateTime<Utc>,
        threshold_minutes: i64,
    ) -> bool {
        let time_diff = (a - b).num_minutes().abs();
        time_diff < threshold_minutes
    }

    /// Check if time difference is too long (potential timeout)
    pub fn is_too_long(a: DateTime<Utc>, b: DateTime<Utc>, threshold_hours: i64) -> bool {
        let time_diff = (a - b).num_hours().abs();
        time_diff > threshold_hours
    }
}

/// Validation result with detailed information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub is_valid: bool,
    pub reason: Option<String>,
    pub confidence: f64,
}

impl ValidationResult {
    pub fn valid() -> Self {
        Self {
            is_valid: true,
            reason: None,
            confidence: 1.0,
        }
    }

    pub fn invalid(reason: String) -> Self {
        Self {
            is_valid: false,
            reason: Some(reason),
            confidence: 1.0,
        }
    }

    pub fn invalid_with_confidence(reason: String, confidence: f64) -> Self {
        Self {
            is_valid: false,
            reason: Some(reason),
            confidence: confidence.clamp(0.0, 1.0),
        }
    }
}

/// Scoring utilities for metrics and rankings
pub struct ScoringUtils;

impl ScoringUtils {
    /// Calculate a score from 0-100 based on value within a range
    pub fn normalize_score(value: f64, min: f64, max: f64) -> f64 {
        if max <= min {
            return 0.0;
        }
        let normalized = (value - min) / (max - min);
        (normalized * 100.0).clamp(0.0, 100.0)
    }

    /// Calculate weighted average of multiple scores
    pub fn weighted_average(scores: &[(f64, f64)]) -> f64 {
        let total_weight: f64 = scores.iter().map(|(_, weight)| weight).sum();
        if total_weight == 0.0 {
            return 0.0;
        }

        let weighted_sum: f64 = scores.iter().map(|(score, weight)| score * weight).sum();

        weighted_sum / total_weight
    }

    /// Calculate percentage complete
    pub fn percentage_complete(current: u32, total: u32) -> f64 {
        if total == 0 {
            return 0.0;
        }
        (current as f64 / total as f64 * 100.0).clamp(0.0, 100.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn test_in_memory_storage() {
        let mut storage: InMemoryStorage<String> = InMemoryStorage::new();
        storage.add("key1".to_string(), "value1".to_string());
        storage.add("key1".to_string(), "value2".to_string());

        assert_eq!(storage.len(), 1);
        assert_eq!(
            storage
                .get("key1")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .len(),
            2
        );
    }

    #[test]
    fn test_time_validator_same_day() {
        let a = Utc::now();
        let b = Utc::now() + Duration::hours(2);
        assert!(TimeValidator::is_same_day(a, b));
    }

    #[test]
    fn test_time_validator_rapid() {
        let a = Utc::now();
        let b = Utc::now() + Duration::minutes(10);
        assert!(TimeValidator::is_suspiciously_rapid(a, b, 15));
    }

    #[test]
    fn test_validation_result() {
        let valid = ValidationResult::valid();
        assert!(valid.is_valid);
        assert!(valid.reason.is_none());

        let invalid = ValidationResult::invalid("Test error".to_string());
        assert!(!invalid.is_valid);
        assert_eq!(invalid.reason, Some("Test error".to_string()));
    }

    #[test]
    fn test_scoring_utils() {
        let score = ScoringUtils::normalize_score(50.0, 0.0, 100.0);
        assert_eq!(score, 50.0);

        let weighted = ScoringUtils::weighted_average(&[(80.0, 0.5), (90.0, 0.5)]);
        assert_eq!(weighted, 85.0);

        let percentage = ScoringUtils::percentage_complete(50, 100);
        assert_eq!(percentage, 50.0);
    }
}
