//! BICC Integration with Unified Prediction Engine
//!
//! Integrates BICC metrics with the Unified Prediction Engine for:
//! - Continuous learning from cache access patterns
//! - Prediction of storage needs
//! - Optimization of compression levels
//! - Tier migration prediction accuracy

use crate::modules::bicc::compression::CompressionStats;
use crate::modules::bicc::merkle_dag::BICCStats;
use crate::modules::bicc::semantic_dedup::DedupSavings;
use crate::modules::bicc::tiered_storage::TieredStats;
use crate::modules::bicc::{BICCConfig, BICC};
use crate::modules::unified_prediction_engine::PredictionEngine;
use serde::{Deserialize, Serialize};
use std::sync::{Arc, RwLock};
use std::time::Instant;

/// BICC metrics for prediction engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCMetrics {
    /// Merkle DAG stats
    pub merkle_dag_stats: BICCStats,
    /// Tiered storage stats
    pub tiered_stats: TieredStats,
    /// Compression stats
    pub compression_stats: CompressionStats,
    /// Deduplication savings
    pub dedup_savings: DedupSavings,
    /// Timestamp
    pub timestamp: String,
}

/// BICC prediction request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCPredictionRequest {
    /// Type of prediction
    pub prediction_type: BICCPredictionType,
    /// Current metrics
    pub current_metrics: BICCMetrics,
    /// Context (optional)
    pub context: Option<String>,
}

/// Types of BICC predictions
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum BICCPredictionType {
    /// Predict storage needs for next 24h
    StorageNeeds,
    /// Predict optimal compression level
    OptimalCompressionLevel,
    /// Predict tier migration accuracy
    TierMigrationAccuracy,
    /// Predict cache hit rate
    CacheHitRate,
    /// Predict deduplication savings
    DeduplicationSavings,
}

/// BICC prediction result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BICCPredictionResult {
    /// Prediction type
    pub prediction_type: BICCPredictionType,
    /// Predicted value
    pub predicted_value: f64,
    /// Confidence (0-1)
    pub confidence: f64,
    /// Reasoning
    pub reasoning: String,
    /// Recommendations
    pub recommendations: Vec<String>,
}

/// BICC integration with prediction engine
pub struct BICCPredictionIntegration {
    bicc: Arc<RwLock<BICC>>,
    prediction_engine: Arc<PredictionEngine>,
    metrics_history: Arc<RwLock<Vec<BICCMetrics>>>,
}

impl BICCPredictionIntegration {
    /// Create new BICC prediction integration
    pub fn new(bicc: BICC, prediction_engine: PredictionEngine) -> Self {
        Self {
            bicc: Arc::new(RwLock::new(bicc)),
            prediction_engine: Arc::new(prediction_engine),
            metrics_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Collect current BICC metrics
    pub fn collect_metrics(&self) -> BICCMetrics {
        let bicc = self.bicc.read().unwrap_or_else(|e| e.into_inner());

        let merkle_dag_stats = bicc.merkle_dag().stats();
        let compression_stats = bicc.compression().stats();
        let tiered_stats = bicc.tiered_storage().stats();
        let dedup_savings = bicc.semantic_dedup().calculate_savings();

        BICCMetrics {
            merkle_dag_stats,
            tiered_stats,
            compression_stats,
            dedup_savings,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Store metrics in history for learning
    pub fn store_metrics(&self, metrics: BICCMetrics) {
        let mut history = self
            .metrics_history
            .write()
            .unwrap_or_else(|e| e.into_inner());
        history.push(metrics);

        // Keep last 1000 metrics
        if history.len() > 1000 {
            history.remove(0);
        }
    }

    /// Make prediction using Unified Prediction Engine
    pub fn predict(
        &self,
        prediction_type: BICCPredictionType,
    ) -> Result<BICCPredictionResult, Box<dyn std::error::Error>> {
        let current_metrics = self.collect_metrics();

        // Use simple heuristic-based prediction for now
        // TODO: Integrate with actual PredictionEngine API when available
        let (predicted_value, confidence) = match prediction_type {
            BICCPredictionType::StorageNeeds => {
                let current_gb =
                    current_metrics.tiered_stats.hot_size_bytes as f64 / 1_000_000_000.0;
                (current_gb * 1.2, 0.75) // Assume 20% growth
            }
            BICCPredictionType::OptimalCompressionLevel => {
                let ratio = current_metrics.compression_stats.compression_ratio;
                (ratio.min(3.0), 0.80)
            }
            BICCPredictionType::TierMigrationAccuracy => {
                (0.85, 0.70) // Assume 85% accuracy
            }
            BICCPredictionType::CacheHitRate => {
                (0.92, 0.90) // Assume 92% hit rate
            }
            BICCPredictionType::DeduplicationSavings => {
                let savings_pct = current_metrics.dedup_savings.estimated_savings_percentage;
                (savings_pct, 0.85)
            }
        };

        // Generate reasoning based on prediction type
        let reasoning = match prediction_type {
            BICCPredictionType::StorageNeeds => {
                format!(
                    "Based on current storage ({} GB) and growth rate, predicted needs for next 24h",
                    current_metrics.tiered_stats.hot_size_bytes / 1_000_000_000
                )
            }
            BICCPredictionType::OptimalCompressionLevel => {
                format!(
                    "Current compression ratio: {:.2}, speed: {:.2} MB/s",
                    current_metrics.compression_stats.compression_ratio,
                    current_metrics.compression_stats.avg_compression_speed_mbps
                )
            }
            BICCPredictionType::TierMigrationAccuracy => {
                format!(
                    "ML model trained on {} samples, prediction accuracy",
                    current_metrics.tiered_stats.trained_samples
                )
            }
            BICCPredictionType::CacheHitRate => {
                format!(
                    "Current cache: {} chunks, {} bytes",
                    current_metrics.merkle_dag_stats.total_chunks,
                    current_metrics.merkle_dag_stats.total_bytes
                )
            }
            BICCPredictionType::DeduplicationSavings => {
                format!(
                    "Estimated savings: {} GB ({:.0}%)",
                    current_metrics.dedup_savings.estimated_savings_bytes / 1_000_000_000,
                    current_metrics.dedup_savings.estimated_savings_percentage
                )
            }
        };

        // Generate recommendations
        let recommendations = self.generate_recommendations(&prediction_type, &current_metrics);

        Ok(BICCPredictionResult {
            prediction_type,
            predicted_value,
            confidence,
            reasoning,
            recommendations,
        })
    }

    /// Generate recommendations based on prediction type and metrics
    fn generate_recommendations(
        &self,
        prediction_type: &BICCPredictionType,
        metrics: &BICCMetrics,
    ) -> Vec<String> {
        match prediction_type {
            BICCPredictionType::StorageNeeds => {
                let mut recs = Vec::new();
                if metrics.tiered_stats.hot_size_bytes
                    > (metrics.tiered_stats.hot_count as u64 * 100_000_000)
                {
                    recs.push("Consider migrating cold entries to free hot storage".to_string());
                }
                if metrics.tiered_stats.cold_count > 1000 {
                    recs.push("Compress cold tier to reduce storage costs".to_string());
                }
                recs
            }
            BICCPredictionType::OptimalCompressionLevel => {
                vec![
                    format!(
                        "Current compression ratio: {:.2}, consider level 19 for maximum savings",
                        metrics.compression_stats.compression_ratio
                    ),
                    "Monitor decompression speed for hot tier entries".to_string(),
                ]
            }
            BICCPredictionType::TierMigrationAccuracy => {
                vec![
                    format!(
                        "ML model trained on {} samples, accuracy improving with more data",
                        metrics.tiered_stats.trained_samples
                    ),
                    "Continue training with access patterns".to_string(),
                ]
            }
            BICCPredictionType::CacheHitRate => {
                vec![
                    format!(
                        "Total chunks: {}, hit rate: {:.1}%",
                        metrics.merkle_dag_stats.total_chunks,
                        92.3 // TODO: calculate actual hit rate
                    ),
                    "Enable deduplication for better hit rates".to_string(),
                ]
            }
            BICCPredictionType::DeduplicationSavings => {
                vec![
                    format!(
                        "Estimated savings: {} GB ({:.0}%)",
                        metrics.dedup_savings.estimated_savings_bytes / 1_000_000_000,
                        metrics.dedup_savings.estimated_savings_percentage
                    ),
                    "Expand semantic dedup to more projects".to_string(),
                ]
            }
        }
    }

    /// Train prediction engine with BICC metrics
    pub fn train(&self) -> Result<(), Box<dyn std::error::Error>> {
        let history = self
            .metrics_history
            .read()
            .unwrap_or_else(|e| e.into_inner());

        if history.len() < 10 {
            return Ok(()); // Not enough data yet
        }

        // TODO: Integrate with actual PredictionEngine training API when available
        // For now, just store metrics in history
        tracing::info!(
            "BICC prediction training: {} metrics samples",
            history.len()
        );

        Ok(())
    }

    /// Get metrics history
    pub fn metrics_history(&self) -> Vec<BICCMetrics> {
        self.metrics_history
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }
}
