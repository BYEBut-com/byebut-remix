//! Dynamic Tuning for BICC
//!
//! Automatic performance tuning based on metrics and workload patterns.
//! Adjusts compression levels, tier sizes, and predictive thresholds.

use serde::{Deserialize, Serialize};
use std::time::{Duration, SystemTime};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TuningConfig {
    /// Enable automatic tuning
    pub enabled: bool,

    /// Tuning interval in seconds
    pub interval_seconds: u64,

    /// Target cache hit rate (0.0-1.0)
    pub target_hit_rate: f64,

    /// Target P95 latency in seconds
    pub target_p95_latency: f64,

    /// Maximum compression level
    pub max_compression_level: i32,

    /// Minimum compression level
    pub min_compression_level: i32,

    /// Hot tier size multiplier (based on hit rate)
    pub hot_tier_multiplier: f64,
}

impl Default for TuningConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            interval_seconds: 300, // 5 minutes
            target_hit_rate: 0.8,
            target_p95_latency: 0.5,
            max_compression_level: 21,
            min_compression_level: 10,
            hot_tier_multiplier: 2.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TuningRecommendation {
    /// Recommended compression level
    pub compression_level: i32,

    /// Recommended hot tier size in bytes
    pub hot_tier_size: u64,

    /// Recommended warm tier size in bytes
    pub warm_tier_size: u64,

    /// Recommended cold tier size in bytes
    pub cold_tier_size: u64,

    /// Recommended prediction accuracy threshold
    pub prediction_threshold: f64,

    /// Reason for recommendation
    pub reason: String,

    /// Estimated improvement
    pub estimated_improvement: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub cache_hit_rate: f64,
    pub p95_latency: f64,
    pub p99_latency: f64,
    pub compression_ratio: f64,
    pub deduplication_ratio: f64,
    pub operations_per_second: f64,
    pub storage_usage: f64,
}

/// Dynamic tuning engine for BICC
pub struct DynamicTuningEngine {
    config: TuningConfig,
    last_tuning: Option<SystemTime>,
    history: Vec<(SystemTime, PerformanceMetrics)>,
}

impl DynamicTuningEngine {
    pub fn new(config: TuningConfig) -> Self {
        Self {
            config,
            last_tuning: None,
            history: Vec::new(),
        }
    }

    /// Analyze metrics and generate tuning recommendations
    pub fn analyze(&mut self, metrics: PerformanceMetrics) -> Option<TuningRecommendation> {
        if !self.config.enabled {
            return None;
        }

        let now = SystemTime::now();
        let should_tune = match self.last_tuning {
            Some(last) => {
                let elapsed = now.duration_since(last).unwrap_or(Duration::ZERO);
                elapsed.as_secs() >= self.config.interval_seconds
            }
            None => true,
        };

        if !should_tune {
            return None;
        }

        // Store metrics in history
        self.history.push((now, metrics.clone()));
        if self.history.len() > 100 {
            self.history.remove(0);
        }

        let recommendation = self.generate_recommendation(&metrics);
        self.last_tuning = Some(now);

        Some(recommendation)
    }

    fn generate_recommendation(&self, metrics: &PerformanceMetrics) -> TuningRecommendation {
        let mut compression_level = 19; // Default
        let mut hot_tier_size = 5 * 1024 * 1024 * 1024; // 5GB
        let mut warm_tier_size = 15 * 1024 * 1024 * 1024; // 15GB
        let mut cold_tier_size = 30 * 1024 * 1024 * 1024; // 30GB
        let mut prediction_threshold = 0.7;
        let mut reason = String::new();
        let mut improvement = 0.0;

        // Analyze cache hit rate
        if metrics.cache_hit_rate < self.config.target_hit_rate {
            // Low hit rate: increase hot tier, decrease compression
            compression_level = (compression_level - 3).max(self.config.min_compression_level);
            hot_tier_size = (hot_tier_size as f64 * self.config.hot_tier_multiplier) as u64;
            reason.push_str("Low hit rate: increasing hot tier, decreasing compression. ");
            improvement += 0.15;
        } else if metrics.cache_hit_rate > 0.95 {
            // Very high hit rate: can afford higher compression
            compression_level = (compression_level + 2).min(self.config.max_compression_level);
            reason.push_str("High hit rate: increasing compression. ");
            improvement += 0.10;
        }

        // Analyze latency
        if metrics.p95_latency > self.config.target_p95_latency {
            // High latency: decrease compression, increase hot tier
            compression_level = (compression_level - 2).max(self.config.min_compression_level);
            hot_tier_size = (hot_tier_size as f64 * 1.5) as u64;
            prediction_threshold = f64::max(prediction_threshold - 0.1, 0.5);
            reason.push_str("High latency: decreasing compression, increasing hot tier. ");
            improvement += 0.20;
        }

        // Analyze storage usage
        if metrics.storage_usage > 0.9 {
            // Storage nearly full: increase compression, reduce tiers
            compression_level = (compression_level + 3).min(self.config.max_compression_level);
            cold_tier_size = (cold_tier_size as f64 * 0.8) as u64;
            reason.push_str("Storage full: increasing compression, reducing cold tier. ");
            improvement += 0.25;
        }

        // Analyze operations rate
        if metrics.operations_per_second > 1000.0 {
            // High ops rate: increase hot tier significantly
            hot_tier_size = (hot_tier_size as f64 * 2.0) as u64;
            warm_tier_size = (warm_tier_size as f64 * 1.5) as u64;
            reason.push_str("High ops rate: increasing tier sizes. ");
            improvement += 0.15;
        }

        TuningRecommendation {
            compression_level,
            hot_tier_size,
            warm_tier_size,
            cold_tier_size,
            prediction_threshold,
            reason,
            estimated_improvement: improvement,
        }
    }

    /// Get tuning history
    pub fn history(&self) -> &[(SystemTime, PerformanceMetrics)] {
        &self.history
    }

    /// Reset tuning history
    pub fn reset_history(&mut self) {
        self.history.clear();
        self.last_tuning = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tuning_config_default() {
        let config = TuningConfig::default();
        assert!(config.enabled);
        assert_eq!(config.interval_seconds, 300);
        assert_eq!(config.target_hit_rate, 0.8);
    }

    #[test]
    fn test_generate_recommendation_low_hit_rate() {
        let config = TuningConfig::default();
        let mut engine = DynamicTuningEngine::new(config);

        let metrics = PerformanceMetrics {
            cache_hit_rate: 0.5,
            p95_latency: 0.3,
            p99_latency: 0.5,
            compression_ratio: 10.0,
            deduplication_ratio: 0.3,
            operations_per_second: 500.0,
            storage_usage: 0.5,
        };

        let recommendation = engine.generate_recommendation(&metrics);
        assert!(recommendation.compression_level < 19);
        assert!(recommendation.hot_tier_size > 5 * 1024 * 1024 * 1024);
        assert!(recommendation.estimated_improvement > 0.0);
    }

    #[test]
    fn test_generate_recommendation_high_latency() {
        let config = TuningConfig::default();
        let mut engine = DynamicTuningEngine::new(config);

        let metrics = PerformanceMetrics {
            cache_hit_rate: 0.9,
            p95_latency: 1.0,
            p99_latency: 2.0,
            compression_ratio: 15.0,
            deduplication_ratio: 0.4,
            operations_per_second: 300.0,
            storage_usage: 0.4,
        };

        let recommendation = engine.generate_recommendation(&metrics);
        assert!(recommendation.compression_level < 19);
        assert!(recommendation.hot_tier_size > 5 * 1024 * 1024 * 1024);
    }
}
