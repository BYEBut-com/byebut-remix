//! Procesamiento local de resultados de búsqueda.
//!
//! Candle calcula similitud sobre vectores léxicos determinísticos de tokens y
//! n-gramas; no se descargan ni se cargan modelos de lenguaje.

use crate::modules::web_search_bridge::SearchResult;
use candle_core::{Device, Tensor};
use lru::LruCache;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::num::NonZeroUsize;
use std::path::Path;
use std::sync::Mutex;
use thiserror::Error;

const DEFAULT_EMBEDDING_DIMENSIONS: usize = 384;
const DEFAULT_MAX_ENTRIES: usize = 500;
const DEFAULT_MAX_CACHE_BYTES: usize = 32 * 1024 * 1024;
const DEFAULT_MAX_ENTRY_BYTES: usize = 512 * 1024;
const DEFAULT_TTL_SECONDS: u64 = 7 * 24 * 60 * 60;
const DEFAULT_MEMORY_CACHE_CAPACITY: usize = 128;
const DEFAULT_MIN_SIMILARITY: f32 = 0.05;

#[derive(Debug, Clone)]
pub struct SearchProcessorConfig {
    pub max_entries: usize,
    pub max_cache_bytes: usize,
    pub max_entry_bytes: usize,
    pub ttl_seconds: u64,
    pub memory_cache_capacity: usize,
    pub embedding_dimensions: usize,
    pub minimum_similarity: f32,
}

impl Default for SearchProcessorConfig {
    fn default() -> Self {
        Self {
            max_entries: DEFAULT_MAX_ENTRIES,
            max_cache_bytes: DEFAULT_MAX_CACHE_BYTES,
            max_entry_bytes: DEFAULT_MAX_ENTRY_BYTES,
            ttl_seconds: DEFAULT_TTL_SECONDS,
            memory_cache_capacity: DEFAULT_MEMORY_CACHE_CAPACITY,
            embedding_dimensions: DEFAULT_EMBEDDING_DIMENSIONS,
            minimum_similarity: DEFAULT_MIN_SIMILARITY,
        }
    }
}

#[derive(Debug, Error)]
pub enum SearchProcessorError {
    #[error("Search query cannot be empty")]
    EmptyQuery,
    #[error("Search cache configuration is invalid: {0}")]
    InvalidConfig(String),
    #[error("Search cache entry exceeds the configured size limit")]
    EntryTooLarge,
    #[error("Search cache lock is poisoned")]
    CacheLockPoisoned,
    #[error("Search cache database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("Search cache serialization error: {0}")]
    Serialization(#[from] serde_json::Error),
    #[error("Local Candle similarity calculation failed: {0}")]
    Candle(String),
    #[error("Failed to prepare local search cache: {0}")]
    Io(#[from] std::io::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CachedResults {
    results: Vec<SearchResult>,
    cached_at: i64,
}

/// SQLite-backed search cache with a bounded in-memory LRU.
pub struct SearchProcessor {
    pool: SqlitePool,
    cache: Mutex<LruCache<String, CachedResults>>,
    config: SearchProcessorConfig,
}

impl SearchProcessor {
    pub async fn new(db_path: impl AsRef<Path>) -> Result<Self, SearchProcessorError> {
        let db_path = db_path.as_ref();
        if let Some(parent) = db_path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
        {
            std::fs::create_dir_all(parent)?;
        }

        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect_with(
                sqlx::sqlite::SqliteConnectOptions::new()
                    .filename(db_path)
                    .create_if_missing(true),
            )
            .await?;

        Self::with_pool(pool, SearchProcessorConfig::default()).await
    }

    pub async fn in_memory() -> Result<Self, SearchProcessorError> {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await?;
        Self::with_pool(pool, SearchProcessorConfig::default()).await
    }

    pub async fn with_pool(
        pool: SqlitePool,
        config: SearchProcessorConfig,
    ) -> Result<Self, SearchProcessorError> {
        validate_config(&config)?;
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS search_cache (
                query_hash TEXT PRIMARY KEY,
                results_json TEXT NOT NULL,
                cached_at INTEGER NOT NULL,
                last_accessed_at INTEGER NOT NULL,
                payload_bytes INTEGER NOT NULL
            )
            "#,
        )
        .execute(&pool)
        .await?;
        sqlx::query(
            "CREATE INDEX IF NOT EXISTS idx_search_cache_lru
             ON search_cache (last_accessed_at ASC, cached_at ASC)",
        )
        .execute(&pool)
        .await?;

        let cache_capacity = NonZeroUsize::new(config.memory_cache_capacity).ok_or_else(|| {
            SearchProcessorError::InvalidConfig(
                "memory_cache_capacity must be greater than zero".to_string(),
            )
        })?;

        Ok(Self {
            pool,
            cache: Mutex::new(LruCache::new(cache_capacity)),
            config,
        })
    }

    /// Filtra resultados inválidos y los ordena localmente mediante similitud
    /// coseno por lotes; no realiza peticiones de red.
    pub fn process_search_results(
        &self,
        query: &str,
        results: Vec<SearchResult>,
    ) -> Result<Vec<SearchResult>, SearchProcessorError> {
        if query.trim().is_empty() {
            return Err(SearchProcessorError::EmptyQuery);
        }

        let query_embedding = lexical_embedding(query, self.config.embedding_dimensions);
        let mut candidates = Vec::with_capacity(results.len());
        let mut embeddings = Vec::with_capacity(results.len());

        for (index, result) in results.into_iter().enumerate() {
            if !is_valid_result(&result) {
                continue;
            }

            embeddings.push(lexical_embedding(
                &format!("{} {}", result.title, result.snippet),
                self.config.embedding_dimensions,
            ));
            candidates.push((index, result));
        }

        if candidates.is_empty() {
            return Ok(Vec::new());
        }

        let candidate_count = candidates.len();
        let matrix_data = embeddings.into_iter().flatten().collect::<Vec<_>>();
        let candidates_tensor = Tensor::from_vec(
            matrix_data,
            (candidate_count, self.config.embedding_dimensions),
            &Device::Cpu,
        )
        .map_err(|error| SearchProcessorError::Candle(error.to_string()))?;
        let query_tensor = Tensor::from_vec(
            query_embedding,
            self.config.embedding_dimensions,
            &Device::Cpu,
        )
        .and_then(|tensor| tensor.reshape((self.config.embedding_dimensions, 1)))
        .map_err(|error| SearchProcessorError::Candle(error.to_string()))?;
        let dot_products = candidates_tensor
            .matmul(&query_tensor)
            .and_then(|tensor| tensor.reshape((candidate_count,)))
            .and_then(|tensor| tensor.to_vec1::<f32>())
            .map_err(|error| SearchProcessorError::Candle(error.to_string()))?;

        let mut ranked = candidates
            .into_iter()
            .zip(dot_products)
            .filter(|(_, score)| *score >= self.config.minimum_similarity)
            .map(|((index, result), score)| (index, score, result))
            .collect::<Vec<_>>();
        ranked.sort_by(|left, right| {
            right
                .1
                .total_cmp(&left.1)
                .then_with(|| left.0.cmp(&right.0))
        });

        Ok(ranked.into_iter().map(|(_, _, result)| result).collect())
    }

    pub async fn cache_search_result(
        &self,
        query: &str,
        results: Vec<SearchResult>,
    ) -> Result<(), SearchProcessorError> {
        let query_hash = query_hash(query)?;
        let results_json = serde_json::to_string(&results)?;
        let payload_bytes = results_json.len();
        if payload_bytes > self.config.max_entry_bytes
            || payload_bytes > self.config.max_cache_bytes
        {
            return Err(SearchProcessorError::EntryTooLarge);
        }

        let now = unix_timestamp();
        let mut transaction = self.pool.begin().await?;
        sqlx::query("DELETE FROM search_cache WHERE cached_at <= ?")
            .bind(now.saturating_sub(ttl_millis(self.config.ttl_seconds)))
            .execute(&mut *transaction)
            .await?;
        sqlx::query(
            r#"
            INSERT INTO search_cache
                (query_hash, results_json, cached_at, last_accessed_at, payload_bytes)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(query_hash) DO UPDATE SET
                results_json = excluded.results_json,
                cached_at = excluded.cached_at,
                last_accessed_at = excluded.last_accessed_at,
                payload_bytes = excluded.payload_bytes
            "#,
        )
        .bind(&query_hash)
        .bind(&results_json)
        .bind(now)
        .bind(now)
        .bind(payload_bytes as i64)
        .execute(&mut *transaction)
        .await?;

        loop {
            let (entry_count, total_bytes): (i64, i64) = sqlx::query_as(
                "SELECT COUNT(*), COALESCE(SUM(payload_bytes), 0) FROM search_cache",
            )
            .fetch_one(&mut *transaction)
            .await?;

            if entry_count as usize <= self.config.max_entries
                && total_bytes as usize <= self.config.max_cache_bytes
            {
                break;
            }

            let evicted = sqlx::query(
                r#"
                DELETE FROM search_cache
                WHERE query_hash = (
                    SELECT query_hash FROM search_cache
                    ORDER BY last_accessed_at ASC, cached_at ASC
                    LIMIT 1
                )
                "#,
            )
            .execute(&mut *transaction)
            .await?
            .rows_affected();
            if evicted == 0 {
                break;
            }
        }
        transaction.commit().await?;

        let mut cache = self
            .cache
            .lock()
            .map_err(|_| SearchProcessorError::CacheLockPoisoned)?;
        cache.put(
            query_hash,
            CachedResults {
                results,
                cached_at: now,
            },
        );
        Ok(())
    }

    pub async fn get_cached_result(
        &self,
        query: &str,
    ) -> Result<Option<Vec<SearchResult>>, SearchProcessorError> {
        let query_hash = query_hash(query)?;
        let now = unix_timestamp();
        let memory_hit = {
            let mut cache = self
                .cache
                .lock()
                .map_err(|_| SearchProcessorError::CacheLockPoisoned)?;
            match cache.get(&query_hash).cloned() {
                Some(cached)
                    if now.saturating_sub(cached.cached_at)
                        < ttl_millis(self.config.ttl_seconds) =>
                {
                    Some(cached)
                }
                Some(_) => {
                    cache.pop(&query_hash);
                    None
                }
                None => None,
            }
        };
        if let Some(cached) = memory_hit {
            let refreshed =
                sqlx::query("UPDATE search_cache SET last_accessed_at = ? WHERE query_hash = ?")
                    .bind(now)
                    .bind(&query_hash)
                    .execute(&self.pool)
                    .await?;
            if refreshed.rows_affected() == 0 {
                self.cache
                    .lock()
                    .map_err(|_| SearchProcessorError::CacheLockPoisoned)?
                    .pop(&query_hash);
                return Ok(None);
            }
            return Ok(Some(cached.results));
        }

        let cached: Option<(String, i64)> =
            sqlx::query_as("SELECT results_json, cached_at FROM search_cache WHERE query_hash = ?")
                .bind(&query_hash)
                .fetch_optional(&self.pool)
                .await?;

        let Some((results_json, cached_at)) = cached else {
            return Ok(None);
        };
        if now.saturating_sub(cached_at) >= ttl_millis(self.config.ttl_seconds) {
            sqlx::query("DELETE FROM search_cache WHERE query_hash = ?")
                .bind(&query_hash)
                .execute(&self.pool)
                .await?;
            return Ok(None);
        }

        let results: Vec<SearchResult> = serde_json::from_str(&results_json)?;
        sqlx::query("UPDATE search_cache SET last_accessed_at = ? WHERE query_hash = ?")
            .bind(now)
            .bind(&query_hash)
            .execute(&self.pool)
            .await?;
        self.cache
            .lock()
            .map_err(|_| SearchProcessorError::CacheLockPoisoned)?
            .put(
                query_hash,
                CachedResults {
                    results: results.clone(),
                    cached_at,
                },
            );
        Ok(Some(results))
    }
}

fn validate_config(config: &SearchProcessorConfig) -> Result<(), SearchProcessorError> {
    if config.max_entries == 0
        || config.max_cache_bytes == 0
        || config.max_entry_bytes == 0
        || config.max_entry_bytes > config.max_cache_bytes
        || config.ttl_seconds == 0
        || config.memory_cache_capacity == 0
        || config.embedding_dimensions == 0
        || !config.minimum_similarity.is_finite()
        || !(0.0..=1.0).contains(&config.minimum_similarity)
    {
        return Err(SearchProcessorError::InvalidConfig(
            "limits, TTL, and embedding dimensions must be positive; minimum_similarity must be between 0 and 1".to_string(),
        ));
    }
    Ok(())
}

fn query_hash(query: &str) -> Result<String, SearchProcessorError> {
    if query.trim().is_empty() {
        return Err(SearchProcessorError::EmptyQuery);
    }
    let normalized = query.trim().to_lowercase();
    Ok(hex::encode(Sha256::digest(normalized.as_bytes())))
}

fn unix_timestamp() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(i64::MAX as u128) as i64
}

fn ttl_millis(ttl_seconds: u64) -> i64 {
    ttl_seconds.saturating_mul(1_000).min(i64::MAX as u64) as i64
}

fn is_valid_result(result: &SearchResult) -> bool {
    let url = result.url.trim();
    !result.title.trim().is_empty()
        && (url.starts_with("https://") || url.starts_with("http://"))
        && !url.chars().any(char::is_whitespace)
}

fn lexical_embedding(text: &str, dimensions: usize) -> Vec<f32> {
    let mut embedding = vec![0.0; dimensions];
    for token in text
        .split(|character: char| !character.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .map(str::to_lowercase)
    {
        add_hashed_feature(&mut embedding, &token, 1.0);
        let characters = token.chars().collect::<Vec<_>>();
        for width in [3, 4] {
            for ngram in characters.windows(width) {
                let feature = ngram.iter().collect::<String>();
                add_hashed_feature(&mut embedding, &feature, 0.2);
            }
        }
    }

    let norm = embedding
        .iter()
        .map(|value| value * value)
        .sum::<f32>()
        .sqrt();
    if norm > 0.0 {
        embedding.iter_mut().for_each(|value| *value /= norm);
    }
    embedding
}

fn add_hashed_feature(embedding: &mut [f32], feature: &str, weight: f32) {
    let mut hasher = DefaultHasher::new();
    feature.hash(&mut hasher);
    let hash = hasher.finish();
    let index = hash as usize % embedding.len();
    let sign = if hash & (1 << 63) == 0 { 1.0 } else { -1.0 };
    embedding[index] += sign * weight;
}

#[cfg(test)]
mod tests {
    use super::*;

    fn result(title: &str, url: &str, snippet: &str) -> SearchResult {
        SearchResult {
            title: title.to_string(),
            url: url.to_string(),
            snippet: snippet.to_string(),
            source_type: "search".to_string(),
        }
    }

    #[tokio::test]
    async fn caches_results_in_sqlite_and_hits_lru() {
        let processor = SearchProcessor::in_memory().await.unwrap();
        let results = vec![result(
            "Rust async guide",
            "https://example.org/rust",
            "Asynchronous Rust",
        )];

        processor
            .cache_search_result("Rust async", results.clone())
            .await
            .unwrap();
        let cached = processor
            .get_cached_result(" RUST ASYNC ")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(cached[0].title, results[0].title);
    }

    #[tokio::test]
    async fn cache_eviction_obeys_entry_limit() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        let mut config = SearchProcessorConfig::default();
        config.max_entries = 1;
        let processor = SearchProcessor::with_pool(pool, config).await.unwrap();
        let result = vec![result("Search", "https://example.org", "result")];

        processor
            .cache_search_result("first", result.clone())
            .await
            .unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(2)).await;
        processor
            .cache_search_result("second", result)
            .await
            .unwrap();

        assert!(processor
            .get_cached_result("first")
            .await
            .unwrap()
            .is_none());
        assert!(processor
            .get_cached_result("second")
            .await
            .unwrap()
            .is_some());
    }

    #[tokio::test]
    async fn candle_batch_ranking_filters_irrelevant_and_invalid_results() {
        let processor = SearchProcessor::in_memory().await.unwrap();
        let ranked = processor
            .process_search_results(
                "rust asynchronous runtime",
                vec![
                    result(
                        "Rust async runtime",
                        "https://example.org/rust",
                        "Asynchronous runtime documentation",
                    ),
                    result(
                        "Gardening guide",
                        "https://example.org/garden",
                        "How to grow tomatoes",
                    ),
                    result("Bad URL", "javascript:alert(1)", "not a search result"),
                ],
            )
            .unwrap();

        assert_eq!(ranked.len(), 1);
        assert_eq!(ranked[0].title, "Rust async runtime");
    }

    #[test]
    fn query_cache_key_does_not_store_plaintext() {
        let key = query_hash("private query").unwrap();
        assert!(!key.contains("private"));
        assert_eq!(key, query_hash(" PRIVATE QUERY ").unwrap());
    }

    #[test]
    fn config_rejects_unbounded_cache_settings() {
        let mut config = SearchProcessorConfig::default();
        config.max_entries = 0;
        assert!(validate_config(&config).is_err());
    }
}
