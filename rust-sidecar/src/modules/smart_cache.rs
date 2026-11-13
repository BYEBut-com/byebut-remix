//! Smart Caching Layer
//! 
//! Centralized caching with automatic invalidation
//! Reduces database load and improves response times
//! Single source of truth for all caching logic

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};
use uuid::Uuid;
use chrono::{DateTime, Utc};

/// Cache entry with TTL
#[derive(Clone)]
struct CacheEntry<T> {
    value: T,
    created_at: Instant,
    ttl: Duration,
    access_count: u64,
    last_accessed: Instant,
}

impl<T> CacheEntry<T> {
    fn new(value: T, ttl: Duration) -> Self {
        let now = Instant::now();
        Self {
            value,
            created_at: now,
            ttl,
            access_count: 0,
            last_accessed: now,
        }
    }

    fn is_expired(&self) -> bool {
        self.created_at.elapsed() > self.ttl
    }

    fn access(&mut self) -> &T {
        self.access_count += 1;
        self.last_accessed = Instant::now();
        &self.value
    }
}

/// Smart cache with LRU eviction and automatic invalidation
pub struct SmartCache<T> {
    cache: Arc<RwLock<HashMap<String, CacheEntry<T>>>>,
    max_size: usize,
    default_ttl: Duration,
    invalidation_subscribers: Arc<RwLock<Vec<InvalidationSubscriber>>>,
}

#[derive(Clone)]
struct InvalidationSubscriber {
    pattern: String,
    callback: String, // In real implementation, this would be a function pointer
}

impl<T: Clone> SmartCache<T> {
    pub fn new(max_size: usize, default_ttl: Duration) -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            max_size,
            default_ttl,
            invalidation_subscribers: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Get value from cache
    pub fn get(&self, key: &str) -> Option<T> {
        let mut cache = self.cache.write().ok()?;
        
        if let Some(entry) = cache.get_mut(key) {
            if entry.is_expired() {
                cache.remove(key);
                return None;
            }
            return Some(entry.access().clone());
        }
        
        None
    }

    /// Set value in cache
    pub fn set(&self, key: String, value: T, ttl: Option<Duration>) {
        let mut cache = self.cache.write().unwrap_or_else(|e| e.into_inner());
        
        // Evict if over capacity
        if cache.len() >= self.max_size {
            self.evict_lru(&mut cache);
        }

        let entry = CacheEntry::new(value, ttl.unwrap_or(self.default_ttl));
        cache.insert(key, entry);
    }

    /// Invalidate cache entry
    pub fn invalidate(&self, key: &str) {
        let mut cache = self.cache.write().unwrap_or_else(|e| e.into_inner());
        cache.remove(key);
        
        // Notify subscribers
        self.notify_subscribers(key);
    }

    /// Invalidate cache entries matching pattern
    pub fn invalidate_pattern(&self, pattern: &str) {
        let mut cache = self.cache.write().unwrap_or_else(|e| e.into_inner());
        
        let keys_to_remove: Vec<String> = cache.keys()
            .filter(|k| k.contains(pattern))
            .cloned()
            .collect();
        
        for key in keys_to_remove {
            cache.remove(&key);
            self.notify_subscribers(&key);
        }
    }

    /// Invalidate all cache entries
    pub fn invalidate_all(&self) {
        let mut cache = self.cache.write().unwrap_or_else(|e| e.into_inner());
        let keys: Vec<String> = cache.keys().cloned().collect();
        cache.clear();
        
        for key in keys {
            self.notify_subscribers(&key);
        }
    }

    /// Get cache statistics
    pub fn stats(&self) -> CacheStats {
        let cache = self.cache.read().unwrap_or_else(|e| e.into_inner());
        
        let total_entries = cache.len();
        let total_accesses: u64 = cache.values().map(|e| e.access_count).sum();
        let expired_entries = cache.values().filter(|e| e.is_expired()).count();
        
        CacheStats {
            total_entries,
            total_accesses,
            expired_entries,
            hit_rate: if total_accesses > 0 {
                let hits = cache.values().filter(|e| e.access_count > 0).count() as u64;
                (hits as f64 / total_accesses as f64) * 100.0
            } else {
                0.0
            },
        }
    }

    fn evict_lru(&self, cache: &mut HashMap<String, CacheEntry<T>>) {
        if let Some((lru_key, _)) = cache.iter()
            .min_by_key(|(_, entry)| entry.last_accessed)
        {
            let key_to_remove = lru_key.clone();
            cache.remove(&key_to_remove);
        }
    }

    fn notify_subscribers(&self, key: &str) {
        let subscribers = self.invalidation_subscribers.read().unwrap_or_else(|e| e.into_inner());
        
        for subscriber in subscribers.iter() {
            if key.contains(&subscriber.pattern) {
                // In real implementation, call the callback
                // For now, just log
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub total_entries: usize,
    pub total_accesses: u64,
    pub expired_entries: usize,
    pub hit_rate: f64,
}

/// Cache manager - coordinates multiple cache instances
pub struct CacheManager {
    user_cache: Arc<SmartCache<serde_json::Value>>,
    metrics_cache: Arc<SmartCache<serde_json::Value>>,
    device_cache: Arc<SmartCache<serde_json::Value>>,
    rules_cache: Arc<SmartCache<serde_json::Value>>,
}

impl CacheManager {
    pub fn new() -> Self {
        Self {
            user_cache: Arc::new(SmartCache::new(1000, Duration::from_secs(300))), // 5 min TTL
            metrics_cache: Arc::new(SmartCache::new(500, Duration::from_secs(60))), // 1 min TTL
            device_cache: Arc::new(SmartCache::new(200, Duration::from_secs(600))), // 10 min TTL
            rules_cache: Arc::new(SmartCache::new(100, Duration::from_secs(1800))), // 30 min TTL
        }
    }

    /// Get user data from cache
    pub fn get_user(&self, user_id: Uuid) -> Option<serde_json::Value> {
        let key = format!("user:{}", user_id);
        self.user_cache.get(&key)
    }

    /// Set user data in cache
    pub fn set_user(&self, user_id: Uuid, data: serde_json::Value, ttl: Option<Duration>) {
        let key = format!("user:{}", user_id);
        self.user_cache.set(key, data, ttl);
    }

    /// Invalidate user cache
    pub fn invalidate_user(&self, user_id: Uuid) {
        let key = format!("user:{}", user_id);
        self.user_cache.invalidate(&key);
        self.metrics_cache.invalidate_pattern(&format!("user:{}", user_id));
    }

    /// Get metrics from cache
    pub fn get_metrics(&self, key: &str) -> Option<serde_json::Value> {
        self.metrics_cache.get(key)
    }

    /// Set metrics in cache
    pub fn set_metrics(&self, key: String, data: serde_json::Value, ttl: Option<Duration>) {
        self.metrics_cache.set(key, data, ttl);
    }

    /// Invalidate metrics for a user
    pub fn invalidate_user_metrics(&self, user_id: Uuid) {
        self.metrics_cache.invalidate_pattern(&format!("user:{}", user_id));
    }

    /// Get device data from cache
    pub fn get_device(&self, device_id: Uuid) -> Option<serde_json::Value> {
        let key = format!("device:{}", device_id);
        self.device_cache.get(&key)
    }

    /// Set device data in cache
    pub fn set_device(&self, device_id: Uuid, data: serde_json::Value, ttl: Option<Duration>) {
        let key = format!("device:{}", device_id);
        self.device_cache.set(key, data, ttl);
    }

    /// Invalidate device cache
    pub fn invalidate_device(&self, device_id: Uuid) {
        let key = format!("device:{}", device_id);
        self.device_cache.invalidate(&key);
    }

    /// Get rules from cache
    pub fn get_rules(&self, user_id: Uuid) -> Option<serde_json::Value> {
        let key = format!("rules:{}", user_id);
        self.rules_cache.get(&key)
    }

    /// Set rules in cache
    pub fn set_rules(&self, user_id: Uuid, data: serde_json::Value, ttl: Option<Duration>) {
        let key = format!("rules:{}", user_id);
        self.rules_cache.set(key, data, ttl);
    }

    /// Invalidate rules for a user
    pub fn invalidate_rules(&self, user_id: Uuid) {
        let key = format!("rules:{}", user_id);
        self.rules_cache.invalidate(&key);
    }

    /// Get overall cache statistics
    pub fn get_stats(&self) -> CacheManagerStats {
        CacheManagerStats {
            user_cache: self.user_cache.stats(),
            metrics_cache: self.metrics_cache.stats(),
            device_cache: self.device_cache.stats(),
            rules_cache: self.rules_cache.stats(),
        }
    }

    /// Invalidate all caches for a user
    pub fn invalidate_user_all(&self, user_id: Uuid) {
        self.invalidate_user(user_id);
        self.invalidate_user_metrics(user_id);
        // Device cache would need user_id mapping
        self.invalidate_rules(user_id);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheManagerStats {
    pub user_cache: CacheStats,
    pub metrics_cache: CacheStats,
    pub device_cache: CacheStats,
    pub rules_cache: CacheStats,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_basic() {
        let cache = SmartCache::new(10, Duration::from_secs(60));
        
        cache.set("key1".to_string(), "value1".to_string(), None);
        assert_eq!(cache.get("key1"), Some("value1".to_string()));
        assert_eq!(cache.get("key2"), None);
    }

    #[test]
    fn test_cache_expiration() {
        let cache = SmartCache::new(10, Duration::from_millis(100));
        
        cache.set("key1".to_string(), "value1".to_string(), None);
        std::thread::sleep(Duration::from_millis(150));
        assert_eq!(cache.get("key1"), None);
    }

    #[test]
    fn test_cache_invalidation() {
        let cache = SmartCache::new(10, Duration::from_secs(60));
        
        cache.set("key1".to_string(), "value1".to_string(), None);
        cache.invalidate("key1");
        assert_eq!(cache.get("key1"), None);
    }

    #[test]
    fn test_cache_manager() {
        let manager = CacheManager::new();
        let user_id = Uuid::new_v4();
        
        let data = serde_json::json!({"name": "test"});
        manager.set_user(user_id, data.clone(), None);
        
        assert_eq!(manager.get_user(user_id), Some(data));
        
        manager.invalidate_user(user_id);
        assert_eq!(manager.get_user(user_id), None);
    }
}