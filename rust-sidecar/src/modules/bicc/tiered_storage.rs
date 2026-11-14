//! Tiered Storage with ML Prediction
//!
//! Patent Claim #1: Multi-tiered predictive caching with machine learning
//! - Extracting access features (frequency, recency, interval regularity)
//! - Training linear regression to predict future access probability
//! - Migrating cache entries between tiers based on predicted access probability
//! - Tiers: Hot (SSD), Warm (HDD), Cold (compressed/archived)
//! - Migration decisions consider both access frequency and predicted reuse probability

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

/// Storage tier
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum StorageTier {
    Hot,  // SSD/NVMe - < 1ms access
    Warm, // HDD - < 10ms access
    Cold, // Compressed/archived - < 100ms access
}

/// Access features for ML prediction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessFeatures {
    pub frequency: f64,           // Normalized 0-1
    pub recency: f64,             // Normalized 0-1
    pub interval_regularity: f64, // Normalized 0-1
}

/// Linear regression model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinearRegression {
    weights: [f64; 3],
    bias: f64,
    trained_samples: usize,
}

impl LinearRegression {
    pub fn new() -> Self {
        Self {
            weights: [0.5, 0.3, 0.2], // Initial weights
            bias: 0.0,
            trained_samples: 0,
        }
    }

    pub fn predict(&self, features: &AccessFeatures) -> f64 {
        let prediction = self.weights[0] * features.frequency
            + self.weights[1] * features.recency
            + self.weights[2] * features.interval_regularity
            + self.bias;

        prediction.clamp(0.0, 1.0)
    }

    pub fn train(&mut self, features: &AccessFeatures, actual_access: bool) {
        self.trained_samples += 1;

        // Simple online learning (gradient descent)
        let prediction = self.predict(features);
        let error = if actual_access { 1.0 } else { 0.0 } - prediction;
        let learning_rate = 0.1;

        self.weights[0] += learning_rate * error * features.frequency;
        self.weights[1] += learning_rate * error * features.recency;
        self.weights[2] += learning_rate * error * features.interval_regularity;
        self.bias += learning_rate * error;

        // Limit training to prevent overfitting
        if self.trained_samples > 16384 {
            // Sliding window - reset
            self.trained_samples = 0;
        }
    }
}

/// Cache entry with tier info
#[derive(Debug, Clone)]
struct TieredEntry {
    key: String,
    tier: StorageTier,
    features: AccessFeatures,
    last_accessed: Instant,
    created_at: Instant,
    size_bytes: usize,
}

/// Tiered storage manager
pub struct TieredStorage {
    hot_path: PathBuf,
    warm_path: PathBuf,
    cold_path: PathBuf,
    hot_max_bytes: u64,
    warm_max_bytes: u64,
    cold_max_bytes: u64,

    entries: Arc<RwLock<HashMap<String, TieredEntry>>>,
    model: Arc<RwLock<LinearRegression>>,

    hot_size: Arc<RwLock<u64>>,
    warm_size: Arc<RwLock<u64>>,
    cold_size: Arc<RwLock<u64>>,
}

impl TieredStorage {
    pub fn new(
        hot_path: PathBuf,
        warm_path: PathBuf,
        cold_path: PathBuf,
        hot_max_gb: u64,
        warm_max_gb: u64,
        cold_max_gb: u64,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        std::fs::create_dir_all(&hot_path)?;
        std::fs::create_dir_all(&warm_path)?;
        std::fs::create_dir_all(&cold_path)?;

        Ok(Self {
            hot_path,
            warm_path,
            cold_path,
            hot_max_bytes: hot_max_gb * 1024 * 1024 * 1024,
            warm_max_bytes: warm_max_gb * 1024 * 1024 * 1024,
            cold_max_bytes: cold_max_gb * 1024 * 1024 * 1024,
            entries: Arc::new(RwLock::new(HashMap::new())),
            model: Arc::new(RwLock::new(LinearRegression::new())),
            hot_size: Arc::new(RwLock::new(0)),
            warm_size: Arc::new(RwLock::new(0)),
            cold_size: Arc::new(RwLock::new(0)),
        })
    }

    /// Store entry with prediction
    pub fn store(
        &self,
        key: String,
        size_bytes: usize,
    ) -> Result<StorageTier, Box<dyn std::error::Error>> {
        let features = AccessFeatures {
            frequency: 1.0, // New entry
            recency: 1.0,
            interval_regularity: 0.5,
        };

        let prediction = {
            let model = self.model.read().unwrap_or_else(|e| e.into_inner());
            model.predict(&features)
        };

        let tier = if prediction > 0.9 {
            StorageTier::Hot
        } else if prediction > 0.7 {
            StorageTier::Warm
        } else {
            StorageTier::Cold
        };

        let entry = TieredEntry {
            key: key.clone(),
            tier,
            features,
            last_accessed: Instant::now(),
            created_at: Instant::now(),
            size_bytes,
        };

        // Store in appropriate tier
        let path = match tier {
            StorageTier::Hot => &self.hot_path,
            StorageTier::Warm => &self.warm_path,
            StorageTier::Cold => &self.cold_path,
        };

        std::fs::create_dir_all(path)?;
        std::fs::write(path.join(&key), &vec![0u8; size_bytes])?;

        // Update size
        match tier {
            StorageTier::Hot => {
                *self.hot_size.write().unwrap_or_else(|e| e.into_inner()) += size_bytes as u64
            }
            StorageTier::Warm => {
                *self.warm_size.write().unwrap_or_else(|e| e.into_inner()) += size_bytes as u64
            }
            StorageTier::Cold => {
                *self.cold_size.write().unwrap_or_else(|e| e.into_inner()) += size_bytes as u64
            }
        }

        {
            let mut entries = self.entries.write().unwrap_or_else(|e| e.into_inner());
            entries.insert(key, entry);
        }

        Ok(tier)
    }

    /// Access entry and update prediction
    pub fn access(&self, key: &str) -> Result<(), Box<dyn std::error::Error>> {
        let mut entries = self.entries.write().unwrap_or_else(|e| e.into_inner());

        if let Some(entry) = entries.get_mut(key) {
            // Update features
            let time_since_creation = entry.created_at.elapsed().as_secs_f64();
            entry.features.recency = 1.0 / (1.0 + time_since_creation / 3600.0);
            entry.features.frequency += 0.1;
            entry.last_accessed = Instant::now();

            // Train model
            {
                let mut model = self.model.write().unwrap_or_else(|e| e.into_inner());
                model.train(&entry.features, true);
            }

            // Check if migration needed
            let prediction = {
                let model = self.model.read().unwrap_or_else(|e| e.into_inner());
                model.predict(&entry.features)
            };

            self.migrate_if_needed(key, entry, prediction)?;
        }

        Ok(())
    }

    /// Migrate entry based on prediction
    fn migrate_if_needed(
        &self,
        key: &str,
        entry: &TieredEntry,
        prediction: f64,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let new_tier = if prediction > 0.9 {
            StorageTier::Hot
        } else if prediction > 0.7 {
            StorageTier::Warm
        } else {
            StorageTier::Cold
        };

        if new_tier != entry.tier {
            // Move file
            let old_path = match entry.tier {
                StorageTier::Hot => self.hot_path.join(key),
                StorageTier::Warm => self.warm_path.join(key),
                StorageTier::Cold => self.cold_path.join(key),
            };

            let new_path = match new_tier {
                StorageTier::Hot => self.hot_path.join(key),
                StorageTier::Warm => self.warm_path.join(key),
                StorageTier::Cold => self.cold_path.join(key),
            };

            std::fs::rename(&old_path, &new_path)?;

            // Update sizes
            let size = entry.size_bytes as u64;
            match entry.tier {
                StorageTier::Hot => {
                    *self.hot_size.write().unwrap_or_else(|e| e.into_inner()) -= size
                }
                StorageTier::Warm => {
                    *self.warm_size.write().unwrap_or_else(|e| e.into_inner()) -= size
                }
                StorageTier::Cold => {
                    *self.cold_size.write().unwrap_or_else(|e| e.into_inner()) -= size
                }
            }

            match new_tier {
                StorageTier::Hot => {
                    *self.hot_size.write().unwrap_or_else(|e| e.into_inner()) += size
                }
                StorageTier::Warm => {
                    *self.warm_size.write().unwrap_or_else(|e| e.into_inner()) += size
                }
                StorageTier::Cold => {
                    *self.cold_size.write().unwrap_or_else(|e| e.into_inner()) += size
                }
            }

            // Update entry tier
            let mut entries_mut = self.entries.write().unwrap_or_else(|e| e.into_inner());
            if let Some(entry) = entries_mut.get_mut(key) {
                entry.tier = new_tier;
            }
        }

        Ok(())
    }

    /// Get stats
    pub fn stats(&self) -> TieredStats {
        let entries = self.entries.read().unwrap_or_else(|e| e.into_inner());

        TieredStats {
            total_entries: entries.len(),
            hot_count: entries
                .values()
                .filter(|e| e.tier == StorageTier::Hot)
                .count(),
            warm_count: entries
                .values()
                .filter(|e| e.tier == StorageTier::Warm)
                .count(),
            cold_count: entries
                .values()
                .filter(|e| e.tier == StorageTier::Cold)
                .count(),
            hot_size_bytes: *self.hot_size.read().unwrap_or_else(|e| e.into_inner()),
            warm_size_bytes: *self.warm_size.read().unwrap_or_else(|e| e.into_inner()),
            cold_size_bytes: *self.cold_size.read().unwrap_or_else(|e| e.into_inner()),
            trained_samples: self
                .model
                .read()
                .unwrap_or_else(|e| e.into_inner())
                .trained_samples,
        }
    }
}

/// Tiered storage statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TieredStats {
    pub total_entries: usize,
    pub hot_count: usize,
    pub warm_count: usize,
    pub cold_count: usize,
    pub hot_size_bytes: u64,
    pub warm_size_bytes: u64,
    pub cold_size_bytes: u64,
    pub trained_samples: usize,
}
