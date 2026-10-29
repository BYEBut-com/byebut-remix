//! Redis Cache Service - Conservative Web Search Caching
//!
//! Caches web search results with:
//! - Redis primary (if available)
//! - In-memory LRU fallback (if Redis unavailable)
//! - Conservative strategy: web search only, 24h TTL
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 4

use serde::Serialize;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::SystemTime;

use crate::modules::web_search_bridge::SearchResult;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone)]
pub enum CacheError {
    ConnectionFailed(String),
    SerializationFailed(String),
    GetFailed(String),
    SetFailed(String),
}

impl std::fmt::Display for CacheError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CacheError::ConnectionFailed(msg) => write!(f, "Cache connection failed: {}", msg),
            CacheError::SerializationFailed(msg) => write!(f, "Serialization failed: {}", msg),
            CacheError::GetFailed(msg) => write!(f, "Get failed: {}", msg),
            CacheError::SetFailed(msg) => write!(f, "Set failed: {}", msg),
        }
    }
}

impl std::error::Error for CacheError {}

// ============================================================================
// CACHE STATS
// ============================================================================

#[derive(Debug, Clone, Serialize)]
pub struct CacheStats {
    pub total_hits: u64,
    pub total_misses: u64,
    pub hit_rate: f64,
    pub total_keys: usize,
    pub memory_usage_bytes: usize,
}

// ============================================================================
// IN-MEMORY FALLBACK
// ============================================================================

struct CacheEntry {
    data: Vec<u8>,
    created_at: SystemTime,
    ttl_seconds: u64,
}

impl CacheEntry {
    fn is_expired(&self) -> bool {
        if let Ok(elapsed) = SystemTime::now().duration_since(self.created_at) {
            elapsed.as_secs() > self.ttl_seconds
        } else {
            false
        }
    }
}

struct InMemoryCache {
    data: HashMap<String, CacheEntry>,
    max_size: usize,
    stats_hits: u64,
    stats_misses: u64,
}

impl InMemoryCache {
    fn new(max_size: usize) -> Self {
        InMemoryCache {
            data: HashMap::new(),
            max_size,
            stats_hits: 0,
            stats_misses: 0,
        }
    }

    fn get(&mut self, key: &str) -> Option<Vec<u8>> {
        if let Some(entry) = self.data.get(key) {
            if entry.is_expired() {
                self.data.remove(key);
                self.stats_misses += 1;
                return None;
            }
            self.stats_hits += 1;
            return Some(entry.data.clone());
        }
        self.stats_misses += 1;
        None
    }

    fn set(&mut self, key: String, data: Vec<u8>, ttl_seconds: u64) {
        // Simple eviction: remove oldest if at capacity
        if self.data.len() >= self.max_size {
            if let Some(oldest_key) = self
                .data
                .iter()
                .min_by_key(|(_, entry)| entry.created_at)
                .map(|(k, _)| k.clone())
            {
                self.data.remove(&oldest_key);
            }
        }

        self.data.insert(
            key,
            CacheEntry {
                data,
                created_at: SystemTime::now(),
                ttl_seconds,
            },
        );
    }

    fn stats(&self) -> (u64, u64) {
        (self.stats_hits, self.stats_misses)
    }

    fn memory_usage(&self) -> usize {
        self.data.values().map(|e| e.data.len()).sum()
    }
}

// ============================================================================
// REDIS CACHE SERVICE
// ============================================================================

pub struct RedisCacheService {
    redis_client: Option<redis::Client>,
    fallback: Arc<tokio::sync::Mutex<InMemoryCache>>,
    default_ttl_seconds: u64,
}

impl RedisCacheService {
    pub fn new(redis_url: Option<&str>, default_ttl_seconds: u64) -> Self {
        let redis_client = redis_url.and_then(|url| match redis::Client::open(url) {
            Ok(client) => {
                tracing::info!("[RedisCache] Connected to Redis: {}", url);
                Some(client)
            }
            Err(e) => {
                tracing::warn!("[RedisCache] Failed to connect to Redis: {}", e);
                None
            }
        });

        RedisCacheService {
            redis_client,
            fallback: Arc::new(tokio::sync::Mutex::new(InMemoryCache::new(10000))),
            default_ttl_seconds,
        }
    }

    /// Get value from cache (Redis → fallback)
    pub async fn get<T: serde::de::DeserializeOwned>(
        &self,
        key: &str,
    ) -> Result<Option<T>, CacheError> {
        // Try Redis first
        if let Some(client) = &self.redis_client {
            let mut conn = client
                .get_connection()
                .map_err(|e| CacheError::ConnectionFailed(e.to_string()))?;

            if let Ok(Some(bytes)) = redis::cmd("GET")
                .arg(key)
                .query::<Option<Vec<u8>>>(&mut conn)
            {
                let value = serde_json::from_slice(&bytes)
                    .map_err(|e| CacheError::SerializationFailed(e.to_string()))?;
                tracing::debug!("[RedisCache] Redis HIT: {}", key);
                return Ok(Some(value));
            }
        }

        // Fallback to in-memory
        let mut fallback = self.fallback.lock().await;
        if let Some(bytes) = fallback.get(key) {
            let value = serde_json::from_slice(&bytes)
                .map_err(|e| CacheError::SerializationFailed(e.to_string()))?;
            tracing::debug!("[RedisCache] Memory HIT: {}", key);
            return Ok(Some(value));
        }

        tracing::debug!("[RedisCache] MISS: {}", key);
        Ok(None)
    }

    /// Set value in cache (Redis + fallback)
    pub async fn set<T: serde::ser::Serialize>(
        &self,
        key: &str,
        value: &T,
        ttl_seconds: u64,
    ) -> Result<(), CacheError> {
        let bytes = serde_json::to_vec(value)
            .map_err(|e| CacheError::SerializationFailed(e.to_string()))?;

        // Try Redis
        if let Some(client) = &self.redis_client {
            if let Ok(mut conn) = client.get_connection() {
                let _ = redis::cmd("SETEX")
                    .arg(key)
                    .arg(ttl_seconds as usize)
                    .arg(&bytes)
                    .query::<()>(&mut conn);
                tracing::debug!(
                    "[RedisCache] Cached in Redis: {} ({} seconds)",
                    key,
                    ttl_seconds
                );
            }
        }

        // Also cache in memory (fallback)
        let mut fallback = self.fallback.lock().await;
        fallback.set(key.to_string(), bytes, ttl_seconds);
        tracing::debug!(
            "[RedisCache] Cached in memory: {} ({} seconds)",
            key,
            ttl_seconds
        );

        Ok(())
    }

    /// Cache web search results
    pub async fn cache_web_search(
        &self,
        query: &str,
        results: Vec<SearchResult>,
    ) -> Result<(), CacheError> {
        let cache_key = format!("web_search:{}", query);
        self.set(&cache_key, &results, self.default_ttl_seconds)
            .await
    }

    /// Get cached web search results
    pub async fn get_cached_web_search(
        &self,
        query: &str,
    ) -> Result<Option<Vec<SearchResult>>, CacheError> {
        let cache_key = format!("web_search:{}", query);
        self.get(&cache_key).await
    }

    /// Get cache statistics
    pub async fn get_stats(&self) -> CacheStats {
        let fallback = self.fallback.lock().await;
        let (hits, misses) = fallback.stats();
        let total = hits + misses;
        let hit_rate = if total > 0 {
            (hits as f64 / total as f64) * 100.0
        } else {
            0.0
        };

        CacheStats {
            total_hits: hits,
            total_misses: misses,
            hit_rate,
            total_keys: fallback.data.len(),
            memory_usage_bytes: fallback.memory_usage(),
        }
    }

    /// Clear all cache
    pub async fn clear(&self) -> Result<(), CacheError> {
        // Clear Redis
        if let Some(client) = &self.redis_client {
            if let Ok(mut conn) = client.get_connection() {
                let _ = redis::cmd("FLUSHDB").query::<()>(&mut conn);
            }
        }

        // Clear memory
        let mut fallback = self.fallback.lock().await;
        fallback.data.clear();
        fallback.stats_hits = 0;
        fallback.stats_misses = 0;

        tracing::info!("[RedisCache] Cache cleared");
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_in_memory_cache() {
        let service = RedisCacheService::new(None, 3600);

        // Set
        let data = vec!["result1".to_string(), "result2".to_string()];
        service.set("test", &data, 3600).await.unwrap();

        // Get
        let retrieved: Option<Vec<String>> = service.get("test").await.unwrap();
        assert_eq!(retrieved, Some(data));
    }

    #[tokio::test]
    async fn test_cache_web_search() {
        let service = RedisCacheService::new(None, 3600);
        let results = vec![SearchResult {
            title: "Test".to_string(),
            url: "https://test.com".to_string(),
            snippet: "Test snippet".to_string(),
            source_type: "test".to_string(),
        }];

        service
            .cache_web_search("test query", results.clone())
            .await
            .unwrap();

        let cached = service.get_cached_web_search("test query").await.unwrap();
        assert!(cached.is_some());
    }

    #[tokio::test]
    async fn test_cache_stats() {
        let service = RedisCacheService::new(None, 3600);
        let data = vec!["test".to_string()];

        service.set("key1", &data, 3600).await.unwrap();
        let _: Option<Vec<String>> = service.get("key1").await.unwrap();
        let _: Option<Vec<String>> = service.get("missing").await.unwrap();

        let stats = service.get_stats().await;
        assert_eq!(stats.total_hits, 1);
        assert_eq!(stats.total_misses, 1);
    }
}
