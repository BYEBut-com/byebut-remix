//! BICC (ByeBut Intelligent Compression Cache) - Patent Pending 2026-10-28
//!
//! Multi-layered caching system with 5 patentable innovations:
//! 1. Multi-tiered predictive caching with machine learning
//! 2. Content-addressed Merkle DAG storage with real-time deduplication
//! 3. Cross-language build artifact storage (Rust + Node.js)
//! 4. Adaptive compression with zstd level 19 optimization
//! 5. Semantic version-aware dependency deduplication
//!
//! IP Registry Index: #15
//! Status: Trade Secret - Patent Pending

pub mod compression;
pub mod cross_language;
pub mod merkle_dag;
pub mod prediction_integration;
pub mod semantic_dedup;
pub mod tiered_storage;

pub use compression::CompressionEngine;
pub use cross_language::CrossLanguageAdapter;
pub use merkle_dag::MerkleDAGStorage;
pub use prediction_integration::{
    BICCMetrics, BICCPredictionIntegration, BICCPredictionRequest, BICCPredictionResult,
    BICCPredictionType,
};
pub use semantic_dedup::SemanticDedupEngine;
pub use tiered_storage::TieredStorage;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// BICC Configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCConfig {
    /// Hot storage path (SSD/NVMe)
    pub hot_path: PathBuf,
    /// Warm storage path (HDD)
    pub warm_path: PathBuf,
    /// Cold storage path (compressed/archived)
    pub cold_path: PathBuf,
    /// Max size per tier in GB
    pub hot_max_gb: u64,
    pub warm_max_gb: u64,
    pub cold_max_gb: u64,
    /// Compression level (0-21, 19 = ultra)
    pub compression_level: i32,
    /// Enable deduplication
    pub enable_deduplication: bool,
    /// Chunk size for Merkle DAG (bytes)
    pub chunk_size: usize,
}

impl Default for BICCConfig {
    fn default() -> Self {
        Self {
            hot_path: PathBuf::from("/tmp/bicc/hot"),
            warm_path: PathBuf::from("/tmp/bicc/warm"),
            cold_path: PathBuf::from("/tmp/bicc/cold"),
            hot_max_gb: 5,
            warm_max_gb: 15,
            cold_max_gb: 30,
            compression_level: 19, // Ultra compression
            enable_deduplication: true,
            chunk_size: 1024 * 1024, // 1MB chunks
        }
    }
}

/// Main BICC Cache System
pub struct BICC {
    config: BICCConfig,
    merkle_dag: MerkleDAGStorage,
    compression: CompressionEngine,
    cross_language: CrossLanguageAdapter,
    tiered_storage: TieredStorage,
    semantic_dedup: SemanticDedupEngine,
}

impl BICC {
    /// Create new BICC instance with default config
    pub fn new(config: BICCConfig) -> Result<Self, Box<dyn std::error::Error>> {
        // Create directories
        std::fs::create_dir_all(&config.hot_path)?;
        std::fs::create_dir_all(&config.warm_path)?;
        std::fs::create_dir_all(&config.cold_path)?;

        // Initialize components
        let merkle_dag = MerkleDAGStorage::new(
            config.hot_path.clone(),
            config.chunk_size,
            config.enable_deduplication,
        )?;

        let compression = CompressionEngine::new(config.compression_level)?;
        let cross_language = CrossLanguageAdapter::new()?;
        let tiered_storage = TieredStorage::new(
            config.hot_path.clone(),
            config.warm_path.clone(),
            config.cold_path.clone(),
            config.hot_max_gb,
            config.warm_max_gb,
            config.cold_max_gb,
        )?;
        let semantic_dedup = SemanticDedupEngine::new()?;

        Ok(Self {
            config,
            merkle_dag,
            compression,
            cross_language,
            tiered_storage,
            semantic_dedup,
        })
    }

    /// Get configuration
    pub fn config(&self) -> &BICCConfig {
        &self.config
    }

    /// Get Merkle DAG storage
    pub fn merkle_dag(&self) -> &MerkleDAGStorage {
        &self.merkle_dag
    }

    /// Get compression engine
    pub fn compression(&self) -> &CompressionEngine {
        &self.compression
    }

    /// Get cross-language adapter
    pub fn cross_language(&self) -> &CrossLanguageAdapter {
        &self.cross_language
    }

    /// Get tiered storage
    pub fn tiered_storage(&self) -> &TieredStorage {
        &self.tiered_storage
    }

    /// Get semantic deduplication engine
    pub fn semantic_dedup(&self) -> &SemanticDedupEngine {
        &self.semantic_dedup
    }
}
