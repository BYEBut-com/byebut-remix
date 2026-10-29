//! Intelligent Caching Layer with Predictive Scoring
//!
//! This module provides an intelligent caching system that:
//! - Uses LRU with predictive scoring based on access patterns
//! - Configurable TTL per data type
//! - Hit/miss metrics for monitoring
//! - In-memory with optional persistence
//! - Integration with error handling

use crate::error_handler::SidecarError;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::Duration;

/// Cache entry with metadata for predictive scoring
#[derive(Debug, Clone, Serialize, Deserialize)]
struct CacheEntry<T> {
    /// The cached value
    value: T,
    /// When this entry was created
    created_at: DateTime<Utc>,
    /// When this entry was last accessed
    last_accessed: DateTime<Utc>,
    /// Number of times this entry was accessed
    access_count: u64,
    /// Predictive score for eviction (higher = keep longer)
    predictive_score: f64,
}

impl<T> CacheEntry<T> {
    fn new(value: T) -> Self {
        let now = Utc::now();
        Self {
            value,
            created_at: now,
            last_accessed: now,
            access_count: 0,
            predictive_score: 1.0,
        }
    }

    /// Update access information and recalculate predictive score
    fn accessed(&mut self) {
        self.last_accessed = Utc::now();
        self.access_count += 1;

        // Predictive scoring based on:
        // - Recent access frequency (decay factor)
        // - Total access count
        // - Time since creation (recency)
        let time_since_creation = (Utc::now() - self.created_at).num_seconds() as f64;
        let recency_bonus = 1.0 / (1.0 + time_since_creation / 3600.0); // Decay over hours
        let frequency_bonus = (self.access_count as f64).ln_1p(); // Log scale for frequency

        self.predictive_score = recency_bonus * frequency_bonus;
    }

    /// Check if entry has expired
    fn is_expired(&self, ttl: Duration) -> bool {
        let age = (Utc::now() - self.created_at)
            .to_std()
            .unwrap_or(Duration::ZERO);
        age > ttl
    }
}

/// Data type categories with different TTL strategies
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum CacheDataType {
    /// Frequently accessed, short-lived data (e.g., user sessions)
    ShortLived,
    /// Moderately accessed, medium-lived data (e.g., API responses)
    MediumLived,
    /// Rarely accessed, long-lived data (e.g., configurations)
    LongLived,
    /// Static data that rarely changes (e.g., reference data)
    Static,
}

impl CacheDataType {
    /// Get default TTL for this data type
    fn default_ttl(&self) -> Duration {
        match self {
            CacheDataType::ShortLived => Duration::from_secs(300), // 5 minutes
            CacheDataType::MediumLived => Duration::from_secs(1800), // 30 minutes
            CacheDataType::LongLived => Duration::from_secs(7200), // 2 hours
            CacheDataType::Static => Duration::from_secs(86400),   // 24 hours
        }
    }
}

/// Cache metrics for monitoring
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CacheMetrics {
    pub hits: u64,
    pub misses: u64,
    pub evictions: u64,
    pub total_entries: usize,
    pub total_size_bytes: usize,
}

impl CacheMetrics {
    /// Calculate hit rate
    pub fn hit_rate(&self) -> f64 {
        let total = self.hits + self.misses;
        if total == 0 {
            0.0
        } else {
            self.hits as f64 / total as f64
        }
    }
}

/// Intelligent cache with predictive scoring
pub struct IntelligentCache<T> {
    /// The cache storage
    storage: Arc<RwLock<HashMap<String, CacheEntry<T>>>>,
    /// Maximum number of entries
    max_entries: usize,
    /// Default TTL for entries
    default_ttl: Duration,
    /// Metrics
    metrics: Arc<RwLock<CacheMetrics>>,
    /// Data type for this cache instance
    data_type: CacheDataType,
}

impl<T: Clone + Send + Sync + 'static> IntelligentCache<T> {
    /// Create a new intelligent cache
    pub fn new(max_entries: usize, data_type: CacheDataType) -> Self {
        Self {
            storage: Arc::new(RwLock::new(HashMap::new())),
            max_entries,
            default_ttl: data_type.default_ttl(),
            metrics: Arc::new(RwLock::new(CacheMetrics::default())),
            data_type,
        }
    }

    /// Get a value from cache
    pub fn get(&self, key: &str) -> Result<Option<T>, SidecarError> {
        let mut storage = self
            .storage
            .write()
            .map_err(|e| SidecarError::new(format!("Cache lock poisoned: {}", e)))?;

        let mut metrics = self
            .metrics
            .write()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))?;

        if let Some(entry) = storage.get_mut(key) {
            if entry.is_expired(self.default_ttl) {
                // Entry expired, remove it
                storage.remove(key);
                metrics.misses += 1;
                metrics.total_entries = storage.len();
                return Ok(None);
            }

            // Update access info
            entry.accessed();
            metrics.hits += 1;
            Ok(Some(entry.value.clone()))
        } else {
            metrics.misses += 1;
            Ok(None)
        }
    }

    /// Put a value into cache
    pub fn put(&self, key: String, value: T) -> Result<(), SidecarError> {
        let mut storage = self
            .storage
            .write()
            .map_err(|e| SidecarError::new(format!("Cache lock poisoned: {}", e)))?;

        let mut metrics = self
            .metrics
            .write()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))?;

        // Check if we need to evict entries
        if storage.len() >= self.max_entries {
            self.evict_lowest_score(&mut storage, &mut metrics);
        }

        storage.insert(key, CacheEntry::new(value));
        metrics.total_entries = storage.len();

        Ok(())
    }

    /// Remove a value from cache
    pub fn remove(&self, key: &str) -> Result<bool, SidecarError> {
        let mut storage = self
            .storage
            .write()
            .map_err(|e| SidecarError::new(format!("Cache lock poisoned: {}", e)))?;

        let mut metrics = self
            .metrics
            .write()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))?;

        let removed = storage.remove(key).is_some();
        if removed {
            metrics.total_entries = storage.len();
        }

        Ok(removed)
    }

    /// Clear all entries from cache
    pub fn clear(&self) -> Result<(), SidecarError> {
        let mut storage = self
            .storage
            .write()
            .map_err(|e| SidecarError::new(format!("Cache lock poisoned: {}", e)))?;

        let mut metrics = self
            .metrics
            .write()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))?;

        storage.clear();
        metrics.total_entries = 0;

        Ok(())
    }

    /// Get cache metrics
    pub fn metrics(&self) -> Result<CacheMetrics, SidecarError> {
        self.metrics
            .read()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))
            .map(|m| m.clone())
    }

    /// Get the data type of this cache
    pub fn data_type(&self) -> CacheDataType {
        self.data_type
    }

    /// Evict entries with lowest predictive scores
    fn evict_lowest_score(
        &self,
        storage: &mut HashMap<String, CacheEntry<T>>,
        metrics: &mut CacheMetrics,
    ) {
        // Remove expired entries first
        let expired_keys: Vec<String> = storage
            .iter()
            .filter(|(_, entry)| entry.is_expired(self.default_ttl))
            .map(|(key, _)| key.clone())
            .collect();

        for key in expired_keys {
            storage.remove(&key);
            metrics.evictions += 1;
        }

        // If still at capacity, evict lowest scoring entries
        if storage.len() >= self.max_entries {
            // Sort by predictive score (ascending) and remove lowest
            let mut entries: Vec<_> = storage.iter().collect();
            entries.sort_by(|a, b| {
                a.1.predictive_score
                    .partial_cmp(&b.1.predictive_score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            });

            // Remove bottom 10% of entries
            let to_remove = (self.max_entries / 10).max(1);
            let keys_to_remove: Vec<String> = entries
                .into_iter()
                .take(to_remove)
                .map(|(key, _)| key.clone())
                .collect();

            for key in keys_to_remove {
                storage.remove(&key);
                metrics.evictions += 1;
            }
        }
    }

    /// Cleanup expired entries (call periodically)
    pub fn cleanup_expired(&self) -> Result<usize, SidecarError> {
        let mut storage = self
            .storage
            .write()
            .map_err(|e| SidecarError::new(format!("Cache lock poisoned: {}", e)))?;

        let mut metrics = self
            .metrics
            .write()
            .map_err(|e| SidecarError::new(format!("Metrics lock poisoned: {}", e)))?;

        let initial_count = storage.len();
        let expired_keys: Vec<String> = storage
            .iter()
            .filter(|(_, entry)| entry.is_expired(self.default_ttl))
            .map(|(key, _)| key.clone())
            .collect();

        for key in expired_keys {
            storage.remove(&key);
            metrics.evictions += 1;
        }

        metrics.total_entries = storage.len();
        Ok(initial_count - storage.len())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_hit_miss() {
        let cache = IntelligentCache::new(10, CacheDataType::MediumLived);

        assert!(cache.get("key1").unwrap().is_none());

        cache.put("key1".to_string(), "value1").unwrap();

        assert_eq!(cache.get("key1").unwrap(), Some("value1"));

        let metrics = cache.metrics().unwrap();
        assert_eq!(metrics.hits, 1);
        assert_eq!(metrics.misses, 1);
    }

    #[test]
    fn test_cache_eviction() {
        let cache = IntelligentCache::new(3, CacheDataType::ShortLived);

        cache.put("key1".to_string(), "value1").unwrap();
        cache.put("key2".to_string(), "value2").unwrap();
        cache.put("key3".to_string(), "value3").unwrap();

        // Access key1 multiple times to increase its score
        for _ in 0..10 {
            cache.get("key1").unwrap();
        }

        // Add 4th entry, should evict lowest scoring
        cache.put("key4".to_string(), "value4").unwrap();

        // key1 should still be there (high score)
        assert!(cache.get("key1").unwrap().is_some());
    }

    #[test]
    fn test_cache_hit_rate() {
        let cache = IntelligentCache::new(10, CacheDataType::MediumLived);

        cache.put("key1".to_string(), "value1").unwrap();

        for _ in 0..5 {
            cache.get("key1").unwrap();
        }

        for _ in 0..5 {
            cache.get("nonexistent").unwrap();
        }

        let metrics = cache.metrics().unwrap();
        assert_eq!(metrics.hit_rate(), 0.5);
    }
}
