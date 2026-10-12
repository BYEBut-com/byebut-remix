//! Database module for curfew rules persistence
//!
//! Handles PostgreSQL connections and curfew config queries with caching and fallback.

use chrono::{Datelike, Utc};
use sqlx::{postgres::PgPoolOptions, PgPool, Row};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tracing::{error, info};

use crate::error::{Result, SidecarError};
use crate::modules::wellness_engine::CurfewConfig;

/// Cache entry for curfew configs
#[derive(Clone)]
struct CacheEntry {
    config: CurfewConfig,
    cached_at: Instant,
}

/// Database connection pool with caching
pub struct CurfewDatabase {
    pub pool: PgPool,
    cache: Arc<RwLock<HashMap<String, CacheEntry>>>,
    cache_ttl_seconds: u64,
}

impl CurfewDatabase {
    /// Create a new database connection pool with caching
    pub async fn new(database_url: &str, cache_ttl_seconds: u64) -> Result<Self> {
        info!("Connecting to PostgreSQL database for curfew rules...");

        let pool = match PgPoolOptions::new()
            .max_connections(5)
            .connect(database_url)
            .await
        {
            Ok(pool) => {
                info!("Successfully connected to PostgreSQL database");
                pool
            }
            Err(e) => {
                tracing::warn!(
                    "PostgreSQL unavailable for curfew rules at startup ({}). Starting in degraded mode with lazy pool.",
                    e
                );
                PgPoolOptions::new()
                    .max_connections(5)
                    .connect_lazy(database_url)
                    .unwrap_or_else(|lazy_err| {
                        tracing::error!(
                            "Lazy pool could not initialize for curfew rules ({}). Falling back to local development database.",
                            lazy_err
                        );
                        PgPoolOptions::new()
                            .max_connections(5)
                            .connect_lazy("postgres://postgres:postgres@localhost:5432/byebut")
                            .expect("Failed to initialize any fallback PostgreSQL pool for curfew rules")
                    })
            }
        };

        Ok(Self {
            pool,
            cache: Arc::new(RwLock::new(HashMap::new())),
            cache_ttl_seconds,
        })
    }

    /// Get curfew config for a user from database with caching
    pub async fn get_curfew_config(&self, user_id: &str) -> Result<Option<CurfewConfig>> {
        // Check cache first
        {
            let cache = self.cache.read().await;
            if let Some(entry) = cache.get(user_id) {
                if entry.cached_at.elapsed() < Duration::from_secs(self.cache_ttl_seconds) {
                    info!("Cache hit for user {} curfew config", user_id);
                    return Ok(Some(entry.config.clone()));
                }
            }
        }

        // Cache miss or expired, query database
        info!("Cache miss for user {}, querying database", user_id);

        let config = self.fetch_curfew_config_from_db(user_id).await?;

        if let Some(ref config) = config {
            // Update cache
            let mut cache = self.cache.write().await;
            cache.insert(
                user_id.to_string(),
                CacheEntry {
                    config: config.clone(),
                    cached_at: Instant::now(),
                },
            );
            info!("Cached curfew config for user {}", user_id);
        }

        Ok(config)
    }

    /// Get curfew config for a device from database with caching
    pub async fn get_curfew_config_by_device(
        &self,
        device_id: &str,
    ) -> Result<Option<CurfewConfig>> {
        // Check cache first (using device_id as key)
        let cache_key = format!("device:{}", device_id);

        {
            let cache = self.cache.read().await;
            if let Some(entry) = cache.get(&cache_key) {
                if entry.cached_at.elapsed() < Duration::from_secs(self.cache_ttl_seconds) {
                    info!("Cache hit for device {} curfew config", device_id);
                    return Ok(Some(entry.config.clone()));
                }
            }
        }

        // Cache miss or expired, query database
        info!("Cache miss for device {}, querying database", device_id);

        let config = self
            .fetch_curfew_config_by_device_from_db(device_id)
            .await?;

        if let Some(ref config) = config {
            // Update cache
            let mut cache = self.cache.write().await;
            cache.insert(
                cache_key,
                CacheEntry {
                    config: config.clone(),
                    cached_at: Instant::now(),
                },
            );
            info!("Cached curfew config for device {}", device_id);
        }

        Ok(config)
    }

    /// Fetch curfew config from database by user_id
    async fn fetch_curfew_config_from_db(&self, user_id: &str) -> Result<Option<CurfewConfig>> {
        let query = r#"
            SELECT 
                id,
                user_id,
                device_id,
                timezone,
                weekday_start,
                weekday_end,
                weekend_start,
                weekend_end,
                is_active,
                strict_mode,
                grace_period_minutes,
                allowed_apps,
                created_at,
                updated_at
            FROM curfew_configs
            WHERE user_id = $1 AND is_active = true
            ORDER BY updated_at DESC
            LIMIT 1
        "#;

        let result = sqlx::query(query)
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await;

        match result {
            Ok(Some(row)) => {
                let config = self.row_to_curfew_config(row)?;
                Ok(Some(config))
            }
            Ok(None) => {
                info!("No active curfew config found for user {}", user_id);
                Ok(None)
            }
            Err(e) => {
                error!(
                    "Database error fetching curfew config for user {}: {}",
                    user_id, e
                );
                Err(SidecarError::Internal {
                    message: format!("Failed to fetch curfew config: {}", e),
                    context: None,
                })
            }
        }
    }

    /// Fetch curfew config from database by device_id
    async fn fetch_curfew_config_by_device_from_db(
        &self,
        device_id: &str,
    ) -> Result<Option<CurfewConfig>> {
        let query = r#"
            SELECT 
                id,
                user_id,
                device_id,
                timezone,
                weekday_start,
                weekday_end,
                weekend_start,
                weekend_end,
                is_active,
                strict_mode,
                grace_period_minutes,
                allowed_apps,
                created_at,
                updated_at
            FROM curfew_configs
            WHERE device_id = $1 AND is_active = true
            ORDER BY updated_at DESC
            LIMIT 1
        "#;

        let result = sqlx::query(query)
            .bind(device_id)
            .fetch_optional(&self.pool)
            .await;

        match result {
            Ok(Some(row)) => {
                let config = self.row_to_curfew_config(row)?;
                Ok(Some(config))
            }
            Ok(None) => {
                info!("No active curfew config found for device {}", device_id);
                Ok(None)
            }
            Err(e) => {
                error!(
                    "Database error fetching curfew config for device {}: {}",
                    device_id, e
                );
                Err(SidecarError::Internal {
                    message: format!("Failed to fetch curfew config: {}", e),
                    context: None,
                })
            }
        }
    }

    /// Convert database row to CurfewConfig
    fn row_to_curfew_config(&self, row: sqlx::postgres::PgRow) -> Result<CurfewConfig> {
        let timezone: String = row.try_get("timezone")?;

        // Determine current time-based schedule based on day of week
        let now = Utc::now();
        let tz: chrono_tz::Tz = timezone
            .parse()
            .map_err(|_| SidecarError::validation(format!("Invalid timezone: {}", timezone)))?;
        let local_time = now.with_timezone(&tz);

        let is_weekend = local_time.date_naive().weekday().num_days_from_monday() >= 5; // Saturday (5) or Sunday (6)

        let start_time: String = if is_weekend {
            row.try_get("weekend_start")?
        } else {
            row.try_get("weekday_start")?
        };

        let end_time: String = if is_weekend {
            row.try_get("weekend_end")?
        } else {
            row.try_get("weekday_end")?
        };

        let nudge_message = if row.try_get::<bool, _>("strict_mode").unwrap_or(false) {
            Some("Modo estricto: todas las aplicaciones están bloqueadas durante el horario de descanso.".to_string())
        } else {
            Some(
                "Modo flexible: llamadas de emergencia permitidas durante el horario de descanso."
                    .to_string(),
            )
        };

        Ok(CurfewConfig {
            id: row.try_get("id")?,
            user_id: row.try_get("user_id")?,
            start_time,
            end_time,
            timezone,
            enabled: row.try_get("is_active")?,
            strict_mode: row.try_get("strict_mode")?,
            nudge_message,
            created_at: row.try_get("created_at")?,
            updated_at: row.try_get("updated_at")?,
        })
    }

    /// Clear cache for a specific user or device
    pub async fn clear_cache(&self, key: &str) {
        let mut cache = self.cache.write().await;
        cache.remove(key);
        info!("Cleared cache for key: {}", key);
    }

    /// Clear entire cache
    pub async fn clear_all_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
        info!("Cleared entire curfew config cache");
    }

    /// Get cache statistics
    pub async fn cache_stats(&self) -> (usize, usize) {
        let cache = self.cache.read().await;
        let total_entries = cache.len();
        let expired_entries = cache
            .values()
            .filter(|entry| {
                entry.cached_at.elapsed() >= Duration::from_secs(self.cache_ttl_seconds)
            })
            .count();
        (total_entries, expired_entries)
    }
}

#[cfg(test)]
mod tests {

    #[tokio::test]
    async fn test_cache_key_format() {
        let device_id = "device-123";
        let cache_key = format!("device:{}", device_id);
        assert_eq!(cache_key, "device:device-123");
    }
}
