//! Cache Module for Autonomous Sidecar
//!
//! Implementa caching distribuido con Redis para:
//! - Resultados de ejecución de agentes
//! - Métricas de performance
//! - Routing decisions de NEXUS
//! - Metadata de predicciones

use redis::{AsyncCommands, Client};
use serde::{Deserialize, Serialize};
use std::env;
use std::time::Duration;

/// Redis cache manager
pub struct RedisCache {
    client: Client,
    default_ttl: Duration,
}

impl RedisCache {
    /// Create a new Redis cache connection
    pub async fn new() -> Result<Self, anyhow::Error> {
        let redis_url = env::var("REDIS_URL")
            .unwrap_or_else(|_| "redis://127.0.0.1:6379".to_string());

        let client = Client::open(redis_url)?;

        Ok(Self {
            client,
            default_ttl: Duration::from_secs(300), // 5 minutos por defecto
        })
    }

    /// Create with custom TTL
    pub async fn with_ttl(ttl_seconds: u64) -> Result<Self, anyhow::Error> {
        let mut cache = Self::new().await?;
        cache.default_ttl = Duration::from_secs(ttl_seconds);
        Ok(cache)
    }

    /// Verifica conectividad real con Redis (PING con timeout corto).
    /// `new()` no conecta — la conexión multiplexed es lazy — así que sin
    /// este probe un Redis caído deja la cache "enabled" y cada get/set
    /// paga ~2s de timeout por operación (~4s por tarea).
    pub async fn ping(&self) -> Result<(), anyhow::Error> {
        let mut conn = tokio::time::timeout(
            Duration::from_secs(2),
            self.client.get_multiplexed_async_connection(),
        )
        .await
        .map_err(|_| anyhow::anyhow!("Redis connect timeout"))??;
        let pong: String = tokio::time::timeout(
            Duration::from_secs(2),
            redis::cmd("PING").query_async(&mut conn),
        )
        .await
        .map_err(|_| anyhow::anyhow!("Redis PING timeout"))??;
        if pong.eq_ignore_ascii_case("PONG") {
            Ok(())
        } else {
            Err(anyhow::anyhow!("Redis PING unexpected: {}", pong))
        }
    }

    /// Get async connection (con timeout: un listener TCP que no habla RESP
    /// — p.ej. puerto ocupado por otro servicio — colgaba la ejecución).
    async fn get_conn(&self) -> Result<redis::aio::MultiplexedConnection, anyhow::Error> {
        let conn = tokio::time::timeout(
            Duration::from_secs(2),
            self.client.get_multiplexed_async_connection(),
        )
        .await
        .map_err(|_| anyhow::anyhow!("Redis connect timeout"))??;
        Ok(conn)
    }

    /// Store a value with default TTL
    pub async fn set<T: Serialize>(
        &self,
        key: &str,
        value: &T,
    ) -> Result<(), anyhow::Error> {
        let serialized = serde_json::to_string(value)?;
        let mut conn = self.get_conn().await?;
        let _: () = conn
            .set_ex(key, serialized, self.default_ttl.as_secs())
            .await?;
        Ok(())
    }

    /// Store a value with custom TTL
    pub async fn set_with_ttl<T: Serialize>(
        &self,
        key: &str,
        value: &T,
        ttl_seconds: u64,
    ) -> Result<(), anyhow::Error> {
        let serialized = serde_json::to_string(value)?;
        let mut conn = self.get_conn().await?;
        let _: () = conn
            .set_ex(key, serialized, ttl_seconds)
            .await?;
        Ok(())
    }

    /// Retrieve a value
    pub async fn get<T: for<'de> Deserialize<'de>>(
        &self,
        key: &str,
    ) -> Result<Option<T>, anyhow::Error> {
        let mut conn = self.get_conn().await?;
        let value: Option<String> = tokio::time::timeout(Duration::from_secs(2), conn.get(key))
            .await
            .map_err(|_| anyhow::anyhow!("Redis GET timeout"))??;

        match value {
            Some(v) => {
                let deserialized = serde_json::from_str(&v)?;
                Ok(Some(deserialized))
            }
            None => Ok(None),
        }
    }

    /// Delete a key
    pub async fn delete(&self, key: &str) -> Result<bool, anyhow::Error> {
        let mut conn = self.get_conn().await?;
        let deleted: i32 = conn.del(key).await?;
        Ok(deleted > 0)
    }

    /// Check if key exists
    pub async fn exists(&self, key: &str) -> Result<bool, anyhow::Error> {
        let mut conn = self.get_conn().await?;
        let exists: bool = conn.exists(key).await?;
        Ok(exists)
    }

    /// Clear all keys with a prefix
    pub async fn clear_prefix(&self, prefix: &str) -> Result<u64, anyhow::Error> {
        let pattern = format!("{}*", prefix);
        let mut conn = self.get_conn().await?;
        let keys: Vec<String> = conn.keys(&pattern).await?;

        if keys.is_empty() {
            return Ok(0);
        }

        let deleted: u64 = conn.del(&keys).await?;
        Ok(deleted)
    }

    /// Get cache statistics
    pub async fn stats(&self) -> Result<CacheStats, anyhow::Error> {
        // Simplificado - MultiplexedConnection no soporta info/dbsize directamente
        Ok(CacheStats {
            total_keys: 0,
            info_string: "Stats not available with MultiplexedConnection".to_string(),
        })
    }
}

/// Cache statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub total_keys: u64,
    pub info_string: String,
}

/// Cache key prefixes
pub mod keys {
    pub const AGENT_RESULT: &str = "agent:result:";
    pub const AGENT_METRICS: &str = "agent:metrics:";
    pub const NEXUS_ROUTING: &str = "nexus:routing:";
    pub const PREDICTION_METADATA: &str = "prediction:metadata:";
    pub const HEALTH_CHECK: &str = "health:check:";
}

impl Default for RedisCache {
    fn default() -> Self {
        // Blocking initializer for cases where async isn't available
        // Note: This will panic if Redis is not available
        tokio::runtime::Runtime::new()
            .expect("Failed to create Tokio runtime for RedisCache default")
            .block_on(Self::new())
            .expect("Failed to initialize RedisCache in default context")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[ignore] // Requires Redis running
    async fn test_redis_cache_set_get() {
        let cache = RedisCache::new().await.expect("Failed to create RedisCache for test");

        let test_value = serde_json::json!({"test": "data"});
        cache.set("test_key", &test_value).await.expect("Failed to set cache value");

        let retrieved: serde_json::Value = cache.get("test_key").await.expect("Failed to get cache value").expect("Failed to deserialize cache value");
        assert_eq!(test_value, retrieved);

        cache.delete("test_key").await.expect("Failed to delete cache key");
    }

    #[tokio::test]
    #[ignore]
    async fn test_redis_cache_ttl() {
        let cache = RedisCache::with_ttl(1).await.expect("Failed to create RedisCache with TTL");

        let test_value = "test_value";
        cache.set("ttl_key", &test_value).await.expect("Failed to set cache value with TTL");

        // Should exist immediately
        assert!(cache.exists("ttl_key").await.expect("Failed to check cache existence"));

        // Wait for TTL to expire
        tokio::time::sleep(Duration::from_secs(2)).await;

        // Should be gone
        assert!(!cache.exists("ttl_key").await.expect("Failed to check cache existence"));
    }
}
