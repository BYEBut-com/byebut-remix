//! Usage Data Repository for SentimentAgent
//!
//! This module provides access to screen time and app usage data for burnout calculation.
//! It implements caching to avoid hitting the database on every dispatch.

use chrono::{Timelike, Utc};
use sqlx::{PgPool, Row};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tracing::{error, info, warn};

use crate::error::{Result, SidecarError};

/// Structured usage data for burnout calculation
#[derive(Debug, Clone)]
pub struct UsageData {
    pub device_id: String,
    pub total_minutes: u32,
    pub consecutive_minutes: u32,
    pub session_count: u32,
    pub hour_of_day: u8,
    pub app_categories: Vec<String>,
    pub data_source: DataSource,
}

/// Source of the usage data
#[derive(Debug, Clone)]
pub enum DataSource {
    Database,
    Cache,
    Fallback,
}

/// Cache entry for usage data
#[derive(Clone)]
struct CacheEntry {
    data: UsageData,
    cached_at: Instant,
}

/// Usage data repository with caching
pub struct UsageDataRepository {
    pool: PgPool,
    cache: Arc<RwLock<HashMap<String, CacheEntry>>>,
    cache_ttl_seconds: u64,
}

impl UsageDataRepository {
    /// Create a new usage data repository with caching
    pub async fn new(database_url: &str, cache_ttl_seconds: u64) -> Result<Self> {
        info!("Connecting to PostgreSQL database for usage data...");

        let pool = PgPoolOptions::new()
            .max_connections(5)
            .connect(database_url)
            .await
            .map_err(|e| SidecarError::Internal {
                message: format!("Failed to connect to database: {}", e),
                context: None,
            })?;

        info!("Successfully connected to PostgreSQL database for usage data");

        Ok(Self {
            pool,
            cache: Arc::new(RwLock::new(HashMap::new())),
            cache_ttl_seconds,
        })
    }

    /// Get usage data for a device from the last N hours
    pub async fn get_usage_data(&self, device_id: &str, hours_back: u32) -> Result<UsageData> {
        let cache_key = format!("{}:{}", device_id, hours_back);

        // Check cache first
        {
            let cache = self.cache.read().await;
            if let Some(entry) = cache.get(&cache_key) {
                if entry.cached_at.elapsed() < Duration::from_secs(self.cache_ttl_seconds) {
                    info!("Cache hit for device {} usage data", device_id);
                    return Ok(entry.data.clone());
                }
            }
        }

        // Cache miss or expired, query database
        info!("Cache miss for device {}, querying database", device_id);

        let data = self.fetch_usage_data_from_db(device_id, hours_back).await?;

        // Update cache
        let mut cache = self.cache.write().await;
        cache.insert(
            cache_key,
            CacheEntry {
                data: data.clone(),
                cached_at: Instant::now(),
            },
        );
        info!("Cached usage data for device {}", device_id);

        Ok(data)
    }

    /// Fetch usage data from database
    async fn fetch_usage_data_from_db(
        &self,
        device_id: &str,
        hours_back: u32,
    ) -> Result<UsageData> {
        let now = Utc::now();
        let cutoff_time = now - chrono::Duration::hours(hours_back as i64);

        let query = r#"
            SELECT 
                COUNT(*) as session_count,
                COALESCE(SUM(duration_minutes), 0) as total_minutes,
                COALESCE(MAX(duration_minutes), 0) as max_consecutive_minutes,
                COALESCE(array_agg(DISTINCT app_name) FILTER (WHERE app_name IS NOT NULL), ARRAY[]::VARCHAR[]) as app_names
            FROM screen_time_sessions
            WHERE child_device_id = $1
            AND start_time >= $2
            ORDER BY start_time DESC
        "#;

        let result = sqlx::query(query)
            .bind(device_id)
            .bind(cutoff_time.timestamp())
            .fetch_optional(&self.pool)
            .await;

        match result {
            Ok(Some(row)) => {
                let session_count: i64 = row.try_get("session_count").unwrap_or(0);
                let total_minutes: i64 = row.try_get("total_minutes").unwrap_or(0);
                let max_consecutive_minutes: i64 =
                    row.try_get("max_consecutive_minutes").unwrap_or(0);
                let app_names: Vec<String> = row.try_get("app_names").unwrap_or_default();

                // Categorize apps
                let app_categories = self.categorize_apps(&app_names);

                // Get current hour
                let hour_of_day = now.hour() as u8;

                let data = UsageData {
                    device_id: device_id.to_string(),
                    total_minutes: total_minutes as u32,
                    consecutive_minutes: max_consecutive_minutes as u32,
                    session_count: session_count as u32,
                    hour_of_day,
                    app_categories,
                    data_source: DataSource::Database,
                };

                Ok(data)
            }
            Ok(None) => {
                warn!(
                    "No usage data found for device {} in the last {} hours",
                    device_id, hours_back
                );
                // Return fallback data
                Ok(self.create_fallback_data(device_id, hours_back))
            }
            Err(e) => {
                error!(
                    "Database error fetching usage data for device {}: {}",
                    device_id, e
                );
                // Return fallback data on error
                Ok(self.create_fallback_data(device_id, hours_back))
            }
        }
    }

    /// Create fallback usage data when database query fails or returns no data
    fn create_fallback_data(&self, device_id: &str, hours_back: u32) -> UsageData {
        warn!(
            "Using fallback data for device {} (last {} hours)",
            device_id, hours_back
        );

        let now = Utc::now();

        UsageData {
            device_id: device_id.to_string(),
            total_minutes: 0,
            consecutive_minutes: 0,
            session_count: 0,
            hour_of_day: now.hour() as u8,
            app_categories: vec![],
            data_source: DataSource::Fallback,
        }
    }

    /// Categorize apps based on their names
    fn categorize_apps(&self, app_names: &[String]) -> Vec<String> {
        let mut categories = Vec::new();

        // Simple categorization based on common app patterns
        for app_name in app_names {
            let app_lower = app_name.to_lowercase();

            if app_lower.contains("instagram")
                || app_lower.contains("facebook")
                || app_lower.contains("twitter")
                || app_lower.contains("tiktok")
            {
                if !categories.contains(&"social".to_string()) {
                    categories.push("social".to_string());
                }
            } else if app_lower.contains("game")
                || app_lower.contains("play")
                || app_lower.contains("candy")
            {
                if !categories.contains(&"gaming".to_string()) {
                    categories.push("gaming".to_string());
                }
            } else if app_lower.contains("youtube")
                || app_lower.contains("netflix")
                || app_lower.contains("spotify")
            {
                if !categories.contains(&"entertainment".to_string()) {
                    categories.push("entertainment".to_string());
                }
            } else if (app_lower.contains("work")
                || app_lower.contains("office")
                || app_lower.contains("slack")
                || app_lower.contains("zoom"))
                && !categories.contains(&"productivity".to_string())
            {
                categories.push("productivity".to_string());
            }
        }

        categories
    }

    /// Clear cache for a specific device
    pub async fn clear_cache(&self, device_id: &str) {
        let mut cache = self.cache.write().await;
        cache.retain(|key, _| !key.starts_with(&format!("{}:", device_id)));
        info!("Cleared cache for device {}", device_id);
    }

    /// Clear all cache
    pub async fn clear_all_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
        info!("Cleared all usage data cache");
    }

    /// Get cache statistics
    pub async fn cache_stats(&self) -> (usize, usize) {
        let cache = self.cache.read().await;
        let total = cache.len();
        let expired = cache
            .values()
            .filter(|entry| {
                entry.cached_at.elapsed() >= Duration::from_secs(self.cache_ttl_seconds)
            })
            .count();
        (total, expired)
    }
}

use sqlx::postgres::PgPoolOptions;
