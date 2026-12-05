//! BICC (ByeBut Intelligent Compression Cache)
//!
//! Cache engine providing:
//! - zstd compression and BLAKE3-addressed chunk storage
//! - Optional content deduplication and hot/warm/cold storage tiers
//! - A bounded access predictor with an optional linear-regression training loop
//! - A Cargo build wrapper and an HTTP cache service for Next.js integration
//!
//! ## Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────┐
//! │                     BICC Core Engine                         │
//! ├─────────────────────────────────────────────────────────────┤
//! │ │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
//! │ │  │ Compression  │  │ Deduplication│  │  Tiered      │      │
//! │ │  │  Engine      │  │  (Merkle DAG)│  │  Storage     │      │
//! │ │  └──────────────┘  └──────────────┘  └──────────────┘      │
//! │ │         │                  │                  │              │
//! │ │         └──────────────────┼──────────────────┘              │
//! │ │                            │                                 │
//! │ │                    ┌───────▼────────┐                        │
//! │ │                    │ Predictive LRU │                        │
//! │ │                    │   (ML Engine)  │                        │
//! │ │                    └────────────────┘                        │
//! └─────────────────────────────────────────────────────────────┘
//! ```
//!
//! ## Usage
//!
//! ```rust,no_run
//! use rust_shared_modules::bicc::BICC;
//!
//! #[tokio::main]
//! async fn main() -> Result<(), Box<dyn std::error::Error>> {
//!     let cache = BICC::new("/path/to/cache").await?;
//!     let large_data = vec![0_u8; 1024];
//!
//!     // Compress and store
//!     cache.put("key", &large_data).await?;
//!
//!     // Decompress and retrieve
//!     let data: Option<Vec<u8>> = cache.get("key").await?;
//!
//!     Ok(())
//! }
//! ```

pub mod cargo;
pub mod compression;
pub mod deduplication;
pub mod dynamic_tuning;
pub mod metrics;
pub mod node_dedup;
pub mod predictive_lru;
pub mod tiered_storage;
pub mod tracing;
pub mod webpack_assets;

pub use compression::{CompressionEngine, CompressionLevel, CompressionStats};
pub use deduplication::{MerkleDAG, MerkleStoreStats, CHUNK_SIZE};
pub use node_dedup::{
    DeduplicationSavings, DeduplicationStats, NodeDedupEngine, PackageMetadata, WorkspaceManifest,
};
pub use predictive_lru::{AccessFeatures, PredictiveLRU, TrainingReport, TrainingSample};
pub use tiered_storage::{StorageTier, TieredStorage, TieredStorageStats};
pub use webpack_assets::{
    AssetManifest, AssetMetadata, AssetStorageStats, AssetType, TimeSavings, WebpackAssetStorage,
};

use ::tracing::{debug, info};
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::{Mutex, RwLock};

const PREDICTOR_PERSIST_EVERY_ACCESSES: u64 = 64;
const MAX_PREDICTIVE_PREFETCH_ENTRIES: usize = 128;

/// BICC Configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCConfig {
    /// Cache directory path
    pub cache_dir: PathBuf,

    /// Maximum cache size in bytes (0 disables the total-size limit).
    pub max_size_bytes: u64,

    /// Compression level (0-21, higher = more compression but slower)
    pub compression_level: i32,

    /// Enable deduplication
    pub enable_deduplication: bool,

    /// Enable tiered storage
    pub enable_tiered_storage: bool,

    /// Enable predictive LRU
    pub enable_predictive_lru: bool,

    /// Hot tier size in bytes
    pub hot_tier_size: u64,

    /// Warm tier size in bytes
    pub warm_tier_size: u64,

    /// Cold tier size in bytes (rest of cache)
    pub cold_tier_size: u64,

    /// Prediction model accuracy threshold (0.0-1.0)
    pub prediction_accuracy_threshold: f64,
}

impl Default for BICCConfig {
    fn default() -> Self {
        Self {
            cache_dir: PathBuf::from(".bicc_cache"),
            max_size_bytes: 50 * 1024 * 1024 * 1024, // 50GB default
            compression_level: 19,                   // Ultra compression
            enable_deduplication: true,
            enable_tiered_storage: true,
            enable_predictive_lru: true,
            hot_tier_size: 5 * 1024 * 1024 * 1024,   // 5GB
            warm_tier_size: 15 * 1024 * 1024 * 1024, // 15GB
            cold_tier_size: 30 * 1024 * 1024 * 1024, // 30GB
            prediction_accuracy_threshold: 0.7,
        }
    }
}

/// BICC cache engine.
pub struct BICC {
    config: BICCConfig,
    compression: CompressionEngine,
    merkle_dag: MerkleDAG,
    tiered_storage: TieredStorage,
    operations: Mutex<()>,
    predictive_lru: Mutex<PredictiveLRU>,
    predictor_path: PathBuf,
    predictor_dirty_accesses: AtomicU64,
    stats: RwLock<BICCStats>,
}

/// BICC Statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCStats {
    /// Total bytes stored (before compression)
    pub total_input_bytes: u64,

    /// Total bytes stored (after compression)
    pub total_compressed_bytes: u64,

    /// Total bytes saved by deduplication
    pub total_dedup_savings: u64,

    /// Total cache hits
    pub cache_hits: u64,

    /// Total cache misses
    pub cache_misses: u64,

    /// Compression ratio (input/compressed)
    pub compression_ratio: f64,

    /// Deduplication ratio (unique/total)
    pub deduplication_ratio: f64,

    /// Hit rate (hits/(hits+misses))
    pub hit_rate: f64,

    /// Total number of items in cache
    pub total_items: u64,
}

impl Default for BICCStats {
    fn default() -> Self {
        Self {
            total_input_bytes: 0,
            total_compressed_bytes: 0,
            total_dedup_savings: 0,
            cache_hits: 0,
            cache_misses: 0,
            compression_ratio: 1.0,
            deduplication_ratio: 1.0,
            hit_rate: 0.0,
            total_items: 0,
        }
    }
}

impl BICC {
    /// Create new BICC instance with default config
    pub async fn new(cache_dir: impl Into<PathBuf>) -> Result<Self> {
        Self::with_config(BICCConfig {
            cache_dir: cache_dir.into(),
            ..Default::default()
        })
        .await
    }

    /// Create new BICC instance with custom config
    pub async fn with_config(config: BICCConfig) -> Result<Self> {
        info!("Initializing BICC with config: {:?}", config);
        if !config.prediction_accuracy_threshold.is_finite()
            || !(0.0..=1.0).contains(&config.prediction_accuracy_threshold)
        {
            anyhow::bail!("BICC prediction threshold must be a finite value from 0 to 1");
        }

        std::fs::create_dir_all(&config.cache_dir).context("Failed to create cache directory")?;

        let compression = CompressionEngine::with_level(config.compression_level);
        let predictor_path = config.cache_dir.join("predictor.json");
        let predictive_lru = if config.enable_predictive_lru {
            PredictiveLRU::load(&predictor_path, 4096)?
        } else {
            PredictiveLRU::new(4096)?
        };
        let merkle_dag = MerkleDAG::new(config.cache_dir.join("merkle"))?;
        let tiered_storage = TieredStorage::with_total_capacity(
            config.cache_dir.join("objects"),
            tier_capacities(&config),
            (config.max_size_bytes > 0).then_some(config.max_size_bytes),
        )?;
        let evicted = tiered_storage.enforce_capacity()?;
        merkle_dag.remove_references_for_chunks(&evicted)?;
        merkle_dag.prune_unreferenced(&tiered_storage)?;
        let total_items = merkle_dag.key_count()?;

        Ok(Self {
            config,
            compression,
            merkle_dag,
            tiered_storage,
            operations: Mutex::new(()),
            predictive_lru: Mutex::new(predictive_lru),
            predictor_path,
            predictor_dirty_accesses: AtomicU64::new(0),
            stats: RwLock::new(BICCStats {
                total_items,
                ..Default::default()
            }),
        })
    }

    pub fn config(&self) -> &BICCConfig {
        &self.config
    }

    /// Store data in cache with automatic compression
    pub async fn put<T: Serialize + Send + Sync>(&self, key: &str, value: &T) -> Result<()> {
        self.put_with_tags(key, value, &[]).await
    }

    /// Store data and associate it with tags used for cache invalidation.
    pub async fn put_with_tags<T: Serialize + Send + Sync>(
        &self,
        key: &str,
        value: &T,
        tags: &[String],
    ) -> Result<()> {
        let _operation = self.operations.lock().await;
        debug!("Storing key: {}", key);

        let serialized = bincode::serialize(value).context("Failed to serialize value")?;
        self.store_encoded(key, &serialized, tags).await?;
        self.observe_access(key).await?;
        Ok(())
    }

    /// Retrieve data from cache with automatic decompression
    pub async fn get<T: for<'de> Deserialize<'de>>(&self, key: &str) -> Result<Option<T>> {
        let _operation = self.operations.lock().await;
        debug!("Retrieving key: {}", key);
        let predictor_key = predictor_key(key);
        let predicted_reuse = self
            .predict_reuse_at(&predictor_key, current_time_seconds()?)
            .await;

        let Some(root_id) = self.merkle_dag.resolve(key)? else {
            self.observe_access(key).await?;
            let mut stats = self.stats.write().await;
            stats.cache_misses += 1;
            stats.total_items = self.merkle_dag.key_count()?;
            update_hit_rate(&mut stats);

            return Ok(None);
        };
        let Some(decompressed) = self.merkle_dag.load(
            &root_id,
            &self.compression,
            &self.tiered_storage,
            !self.config.enable_tiered_storage
                || !self.config.enable_predictive_lru
                || predicted_reuse
                    .is_some_and(|score| score >= self.config.prediction_accuracy_threshold),
        )?
        else {
            self.merkle_dag.remove_key(key)?;
            self.merkle_dag.prune_unreferenced(&self.tiered_storage)?;
            self.observe_access(key).await?;
            let mut stats = self.stats.write().await;
            stats.cache_misses += 1;
            stats.total_items = self.merkle_dag.key_count()?;
            update_hit_rate(&mut stats);
            return Ok(None);
        };

        let value: T =
            bincode::deserialize(&decompressed).context("Failed to deserialize value")?;

        self.observe_access(key).await?;
        let mut stats = self.stats.write().await;
        stats.cache_hits += 1;
        update_hit_rate(&mut stats);

        Ok(Some(value))
    }

    /// Deletes one cache key and reclaims content no longer shared by any key.
    pub async fn delete(&self, key: &str) -> Result<bool> {
        let _operation = self.operations.lock().await;
        let removed = self.merkle_dag.remove_key(key)?;
        if removed {
            self.merkle_dag.prune_unreferenced(&self.tiered_storage)?;
            let mut predictor = self.predictive_lru.lock().await;
            predictor.forget(&predictor_key(key));
            self.persist_predictor(&predictor)?;
        }
        self.stats.write().await.total_items = self.merkle_dag.key_count()?;
        Ok(removed)
    }

    /// Invalidates every entry associated with the supplied tags.
    pub async fn revalidate_tags(&self, tags: &[String]) -> Result<u64> {
        let _operation = self.operations.lock().await;
        let mut keys = std::collections::HashSet::new();
        for tag in tags {
            keys.extend(self.merkle_dag.remove_tag(tag)?);
        }
        let mut removed = 0;
        let mut predictor = self.predictive_lru.lock().await;
        for key_id in &keys {
            removed += u64::from(self.merkle_dag.remove_key_id(key_id)?);
            predictor.forget(key_id);
        }
        if !keys.is_empty() {
            self.persist_predictor(&predictor)?;
        }
        drop(predictor);
        self.merkle_dag.prune_unreferenced(&self.tiered_storage)?;
        self.stats.write().await.total_items = self.merkle_dag.key_count()?;
        Ok(removed)
    }

    /// Returns the current estimated probability of a future access, when tracked.
    pub async fn predict_reuse(&self, key: &str) -> Result<Option<f64>> {
        if !self.config.enable_predictive_lru {
            return Ok(None);
        }
        Ok(self
            .predict_reuse_at(&predictor_key(key), current_time_seconds()?)
            .await)
    }

    /// Promotes up to 128 high-scoring cache entries into hot storage without deserializing them.
    /// Returns the number of entries for which at least one blob was promoted.
    pub async fn prefetch_predicted(&self, limit: usize) -> Result<usize> {
        let _operation = self.operations.lock().await;
        if !self.config.enable_predictive_lru {
            anyhow::bail!("BICC predictive prefetch is disabled by configuration");
        }
        let limit = limit.min(MAX_PREDICTIVE_PREFETCH_ENTRIES);
        if limit == 0 {
            return Ok(0);
        }

        let now = current_time_seconds()?;
        let predictor = self.predictive_lru.lock().await;
        let candidates =
            predictor.predicted_candidates(now, self.config.prediction_accuracy_threshold, limit);
        drop(predictor);

        let mut prefetched = 0;
        for key_id in candidates {
            let Some(root_id) = self.merkle_dag.resolve_key_id(&key_id)? else {
                continue;
            };
            if self.merkle_dag.prefetch(&root_id, &self.tiered_storage)? {
                prefetched += 1;
            }
        }
        Ok(prefetched)
    }

    pub fn storage_stats(&self) -> Result<TieredStorageStats> {
        self.tiered_storage.stats()
    }

    /// Records a labeled observation for the model's supervised training loop.
    pub async fn record_prediction_outcome(
        &self,
        key: &str,
        accessed_within_horizon: bool,
    ) -> Result<()> {
        let _operation = self.operations.lock().await;
        if !self.config.enable_predictive_lru {
            anyhow::bail!("BICC predictive LRU is disabled by configuration");
        }
        let now = current_time_seconds()?;
        let mut predictor = self.predictive_lru.lock().await;
        predictor.record_outcome(&predictor_key(key), now, accessed_within_horizon)?;
        if predictor.should_train_automatically() {
            predictor.train()?;
        }
        self.persist_predictor(&predictor)
    }

    /// Fits the model to recorded access outcomes and returns its training metrics.
    pub async fn train_predictor(&self) -> Result<TrainingReport> {
        let _operation = self.operations.lock().await;
        if !self.config.enable_predictive_lru {
            anyhow::bail!("BICC predictive LRU is disabled by configuration");
        }
        let mut predictor = self.predictive_lru.lock().await;
        let report = predictor.train()?;
        self.persist_predictor(&predictor)?;
        Ok(report)
    }

    /// Get current statistics
    pub async fn stats(&self) -> BICCStats {
        self.stats.read().await.clone()
    }

    /// Clear all cache data
    pub async fn clear(&self) -> Result<()> {
        let _operation = self.operations.lock().await;
        info!("Clearing BICC cache");

        self.merkle_dag.clear()?;
        self.tiered_storage.clear()?;
        self.predictive_lru.lock().await.reset();
        self.predictor_dirty_accesses.store(0, Ordering::Relaxed);
        match std::fs::remove_file(&self.predictor_path) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error).context("Failed to remove persisted predictor state"),
        }

        *self.stats.write().await = BICCStats::default();

        Ok(())
    }

    async fn store_encoded(&self, key: &str, serialized: &[u8], tags: &[String]) -> Result<()> {
        let previous_root = self.merkle_dag.resolve(key)?;
        let is_new_key = previous_root.is_none();
        let store_stats = self.merkle_dag.store(
            key,
            serialized,
            &self.compression,
            &self.tiered_storage,
            self.config.enable_deduplication,
        )?;
        let current_root = blake3::Hash::from_bytes(store_stats.root)
            .to_hex()
            .to_string();
        if previous_root
            .as_deref()
            .is_some_and(|root| root != current_root)
            || !store_stats.evicted_content_ids.is_empty()
        {
            self.merkle_dag.prune_unreferenced(&self.tiered_storage)?;
        }
        self.merkle_dag.set_tags(key, tags)?;

        let mut stats = self.stats.write().await;
        stats.total_input_bytes += serialized.len() as u64;
        stats.total_compressed_bytes += store_stats.compressed_bytes;
        stats.total_dedup_savings += store_stats.deduplicated_bytes;
        stats.total_items = self.merkle_dag.key_count()?;
        stats.deduplication_ratio = if stats.total_input_bytes == 0 {
            1.0
        } else {
            (stats.total_input_bytes - stats.total_dedup_savings) as f64
                / stats.total_input_bytes as f64
        };
        stats.compression_ratio = if stats.total_compressed_bytes == 0 {
            1.0
        } else {
            (stats.total_input_bytes - stats.total_dedup_savings) as f64
                / stats.total_compressed_bytes as f64
        };
        debug!(
            "Stored {} bytes as {} compressed bytes ({} deduplicated)",
            serialized.len(),
            store_stats.compressed_bytes,
            store_stats.deduplicated_bytes
        );
        if is_new_key {
            debug!("Added BICC key; live key count is {}", stats.total_items);
        }
        Ok(())
    }

    async fn observe_access(&self, key: &str) -> Result<()> {
        if self.config.enable_predictive_lru {
            let mut predictor = self.predictive_lru.lock().await;
            predictor.observe_with_trace(predictor_key(key), current_time_seconds()?)?;
            let observed = self
                .predictor_dirty_accesses
                .fetch_add(1, Ordering::Relaxed)
                .saturating_add(1);
            if observed >= PREDICTOR_PERSIST_EVERY_ACCESSES {
                self.persist_predictor(&predictor)?;
                self.predictor_dirty_accesses.store(0, Ordering::Relaxed);
            }
        }
        Ok(())
    }

    fn persist_predictor(&self, predictor: &PredictiveLRU) -> Result<()> {
        if self.config.enable_predictive_lru {
            predictor
                .persist(&self.predictor_path)
                .context("Failed to persist BICC predictive LRU state")?;
            self.predictor_dirty_accesses.store(0, Ordering::Relaxed);
        }
        Ok(())
    }

    async fn predict_reuse_at(&self, key: &str, now: u64) -> Option<f64> {
        if !self.config.enable_predictive_lru {
            return None;
        }
        self.predictive_lru.lock().await.predict(key, now)
    }
}

fn current_time_seconds() -> Result<u64> {
    Ok(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .context("System clock is before the Unix epoch")?
        .as_secs())
}

fn predictor_key(key: &str) -> String {
    blake3::hash(key.as_bytes()).to_hex().to_string()
}

fn update_hit_rate(stats: &mut BICCStats) {
    let total = stats.cache_hits + stats.cache_misses;
    stats.hit_rate = if total == 0 {
        0.0
    } else {
        stats.cache_hits as f64 / total as f64
    };
}

fn tier_capacities(config: &BICCConfig) -> [u64; 3] {
    if !config.enable_tiered_storage {
        return [config.max_size_bytes, 0, 0];
    }
    [
        config.hot_tier_size,
        config.warm_tier_size,
        config.cold_tier_size,
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[tokio::test]
    async fn test_bicc_basic() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();

        let data = vec![1u8; 10_000_000];

        cache.put("test_key", &data).await.unwrap();

        let retrieved: Vec<u8> = cache.get("test_key").await.unwrap().unwrap();

        assert_eq!(data, retrieved);

        cache.clear().await.unwrap();
    }

    #[tokio::test]
    async fn test_bicc_compression() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();

        let data = vec![0u8; 10_000_000];

        cache.put("compressible", &data).await.unwrap();

        let stats = cache.stats().await;

        assert!(
            stats.compression_ratio > 10.0,
            "Compression ratio should be > 10x for zeros"
        );

        cache.clear().await.unwrap();
    }

    #[tokio::test]
    async fn test_bicc_stats() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();

        let data = vec![1u8; 1_000_000];

        cache.put("key1", &data).await.unwrap();
        cache.put("key2", &data).await.unwrap();

        let stats = cache.stats().await;

        assert_eq!(stats.total_items, 2);
        assert!(stats.compression_ratio > 1.0);

        cache.clear().await.unwrap();
    }

    #[tokio::test]
    async fn revalidates_tags_without_removing_unrelated_keys() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        let tags = vec!["post:42".to_owned()];
        cache
            .put_with_tags("page-a", &b"first".to_vec(), &tags)
            .await
            .unwrap();
        cache
            .put_with_tags("page-b", &b"second".to_vec(), &tags)
            .await
            .unwrap();
        cache.put("unrelated", &b"keep".to_vec()).await.unwrap();

        assert_eq!(cache.revalidate_tags(&tags).await.unwrap(), 2);
        assert!(cache.get::<Vec<u8>>("page-a").await.unwrap().is_none());
        assert!(cache.get::<Vec<u8>>("page-b").await.unwrap().is_none());
        assert_eq!(
            cache.get::<Vec<u8>>("unrelated").await.unwrap().unwrap(),
            b"keep"
        );
        assert_eq!(cache.stats().await.total_items, 1);
    }

    #[tokio::test]
    async fn invalidating_one_shared_key_preserves_the_shared_blob() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        cache.put("first", &b"shared".to_vec()).await.unwrap();
        cache.put("second", &b"shared".to_vec()).await.unwrap();

        assert!(cache.delete("first").await.unwrap());
        assert_eq!(
            cache.get::<Vec<u8>>("second").await.unwrap().unwrap(),
            b"shared"
        );
        assert_eq!(cache.stats().await.total_items, 1);
    }

    #[tokio::test]
    async fn predictor_is_connected_to_cache_access_and_training() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        cache.put("observed", &b"entry".to_vec()).await.unwrap();

        assert!(cache.predict_reuse("observed").await.unwrap().is_some());
        cache
            .record_prediction_outcome("observed", true)
            .await
            .unwrap();
        let report = cache.train_predictor().await.unwrap();
        assert_eq!(report.samples, 1);

        cache.clear().await.unwrap();
        assert!(cache.predict_reuse("observed").await.unwrap().is_none());
    }

    #[tokio::test]
    async fn trained_predictor_survives_cache_restart() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        cache.put("observed", &b"entry".to_vec()).await.unwrap();
        cache
            .record_prediction_outcome("observed", true)
            .await
            .unwrap();
        cache.train_predictor().await.unwrap();
        drop(cache);

        let reopened = BICC::new(directory.path()).await.unwrap();

        assert!(reopened.predict_reuse("observed").await.unwrap().is_some());
        assert_eq!(reopened.predictive_lru.lock().await.sample_count(), 1);
        reopened.clear().await.unwrap();
        assert!(!directory.path().join("predictor.json").exists());
    }

    #[tokio::test]
    async fn automatically_trains_after_a_bounded_batch_of_labels() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        cache.put("observed", &b"entry".to_vec()).await.unwrap();

        for _ in 0..32 {
            cache
                .record_prediction_outcome("observed", true)
                .await
                .unwrap();
        }

        let predictor = cache.predictive_lru.lock().await;
        assert_eq!(predictor.sample_count(), 32);
        assert!(!predictor.should_train_automatically());
        drop(predictor);

        let reopened = BICC::new(directory.path()).await.unwrap();
        let predictor = reopened.predictive_lru.lock().await;
        assert_eq!(predictor.sample_count(), 32);
        assert!(!predictor.should_train_automatically());
    }

    #[tokio::test]
    async fn cache_accesses_automatically_label_and_train_the_predictor() {
        let directory = tempdir().unwrap();
        let cache = BICC::new(directory.path()).await.unwrap();
        for _ in 0..=32 {
            cache.put("reused", &b"entry".to_vec()).await.unwrap();
        }

        let predictor = cache.predictive_lru.lock().await;
        assert_eq!(predictor.sample_count(), 32);
        assert!(!predictor.should_train_automatically());
    }

    #[tokio::test]
    async fn predictive_prefetch_promotes_only_existing_high_scoring_entries() {
        let directory = tempdir().unwrap();
        let cache = BICC::with_config(BICCConfig {
            cache_dir: directory.path().to_path_buf(),
            hot_tier_size: 32,
            warm_tier_size: 32,
            cold_tier_size: 1024,
            prediction_accuracy_threshold: 0.0,
            ..Default::default()
        })
        .await
        .unwrap();
        for value in [1_u8, 2, 3] {
            cache
                .put(&format!("entry-{value}"), &vec![value; 1024])
                .await
                .unwrap();
        }
        let before = cache.storage_stats().unwrap();
        assert!(before.warm_bytes + before.cold_bytes > 0);

        let promoted = cache.prefetch_predicted(usize::MAX).await.unwrap();

        assert!(promoted > 0);
        assert!(promoted <= 3);
        assert_eq!(cache.prefetch_predicted(0).await.unwrap(), 0);
    }

    #[tokio::test]
    async fn configuration_controls_deduplication_and_tiering() {
        let directory = tempdir().unwrap();
        let cache = BICC::with_config(BICCConfig {
            cache_dir: directory.path().to_path_buf(),
            enable_deduplication: false,
            enable_tiered_storage: false,
            max_size_bytes: 0,
            ..Default::default()
        })
        .await
        .unwrap();
        let value = vec![8_u8; 1_024];
        cache.put("first", &value).await.unwrap();
        cache.put("second", &value).await.unwrap();

        assert_eq!(cache.storage_stats().unwrap().objects, 2);
        assert_eq!(cache.stats().await.total_dedup_savings, 0);
        assert_eq!(cache.get::<Vec<u8>>("second").await.unwrap(), Some(value));
    }
}
