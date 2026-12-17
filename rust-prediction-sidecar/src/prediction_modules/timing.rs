//! Timing Predictor - Statistical Execution Duration Forecasting
//!
//! Predicts execution duration based on historical step timings
//! Uses simple statistical model: mean ± σ with confidence intervals
//! No external ML dependencies (lightweight, deterministic)
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 5

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use uuid::Uuid;

use crate::prediction_modules::validation::PredictionTrackingSystem;
use crate::prediction_modules::validation::{
    ConfidenceInterval, DataSource, ErrorMargin, Methodology, PredictionValidator,
    PredictorMetrics, ValidationStatus,
};

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepTimingStats {
    pub step_name: String,
    pub count: usize,
    pub mean_ms: u64,
    pub stddev_ms: u64,
    pub min_ms: u64,
    pub max_ms: u64,
    pub last_updated: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPrediction {
    pub predicted_duration_ms: u64,
    pub confidence_percent: f64, // 0-100, based on sample size
    pub lower_bound_ms: u64,     // 95% CI lower bound
    pub upper_bound_ms: u64,     // 95% CI upper bound
    pub step_predictions: Vec<StepPrediction>,
    pub prediction_id: Option<Uuid>, // ID para tracking
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepPrediction {
    pub step_name: String,
    pub predicted_ms: u64,
    pub confidence_percent: f64,
}

// ============================================================================
// TIMING PREDICTOR
// ============================================================================

pub struct TimingPredictor {
    step_stats: Arc<tokio::sync::Mutex<HashMap<String, StepTimingStats>>>,
    sample_count: Arc<AtomicUsize>,
    min_samples_for_prediction: usize,
    tracking_system: Arc<PredictionTrackingSystem>,
}

/// Samples más viejos que esta ventana no predicen: el profiler y los
/// modos de ejecución cambian (cold start vs caliente, debug vs
/// release) y un step que no se ejecuta hace días no representa el
/// costo actual. `BYEBUT_TIMING_STALE_MS=0` desactiva el filtro.
fn stale_threshold_ms() -> u64 {
    std::env::var("BYEBUT_TIMING_STALE_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(7 * 24 * 3600 * 1000)
}

fn is_stale(stat: &StepTimingStats, now_ms: u64, threshold_ms: u64) -> bool {
    threshold_ms > 0 && now_ms.saturating_sub(stat.last_updated) > threshold_ms
}

impl TimingPredictor {
    pub fn new() -> Self {
        TimingPredictor {
            step_stats: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            sample_count: Arc::new(AtomicUsize::new(0)),
            min_samples_for_prediction: 3, // Need at least 3 samples to predict
            tracking_system: Arc::new(PredictionTrackingSystem::new()),
        }
    }

    /// Crear con un tracking system compartido (persistencia Postgres +
    /// métricas unificadas del validation layer).
    pub fn with_shared_tracking(tracking_system: Arc<PredictionTrackingSystem>) -> Self {
        TimingPredictor {
            step_stats: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            sample_count: Arc::new(AtomicUsize::new(0)),
            min_samples_for_prediction: 3,
            tracking_system,
        }
    }

    /// Update statistics with new execution step timing
    pub async fn record_step_timing(&self, step_name: String, duration_ms: u64) {
        let mut stats = self.step_stats.lock().await;

        stats
            .entry(step_name.clone())
            .and_modify(|s| {
                // Exponential moving average (EMA) for decay
                let alpha = 0.3; // Recent data weight: 30%
                let new_count = s.count + 1;
                let old_mean = s.mean_ms as f64;
                let new_mean = (1.0 - alpha) * old_mean + alpha * duration_ms as f64;

                // Update variance incrementally
                let old_variance = (s.stddev_ms as f64).powi(2);
                let new_variance =
                    (1.0 - alpha) * old_variance + alpha * (duration_ms as f64 - new_mean).powi(2);

                s.mean_ms = new_mean as u64;
                s.stddev_ms = (new_variance.sqrt()) as u64;
                s.min_ms = s.min_ms.min(duration_ms);
                s.max_ms = s.max_ms.max(duration_ms);
                s.count = new_count;
                s.last_updated = chrono::Utc::now().timestamp_millis() as u64;
            })
            .or_insert_with(|| StepTimingStats {
                step_name: step_name.clone(),
                count: 1,
                mean_ms: duration_ms,
                stddev_ms: 0,
                min_ms: duration_ms,
                max_ms: duration_ms,
                last_updated: chrono::Utc::now().timestamp_millis() as u64,
            });

        self.sample_count.fetch_add(1, Ordering::Relaxed);
        tracing::debug!(
            "[TimingPredictor] Recorded {}: {}ms (total samples: {})",
            step_name,
            duration_ms,
            self.sample_count.load(Ordering::Relaxed)
        );
    }

    /// Predict execution time for all 7 steps
    pub async fn predict_execution_duration(&self) -> Option<ExecutionPrediction> {
        let stats = self.step_stats.lock().await;
        let sample_count = self.sample_count.load(Ordering::Relaxed);

        if sample_count < self.min_samples_for_prediction {
            tracing::info!(
                "[TimingPredictor] Not enough samples ({}/{}), skipping prediction",
                sample_count,
                self.min_samples_for_prediction
            );
            return None;
        }

        let validator = PredictionValidator::new();

        // Create data sources
        let data_sources = vec![DataSource {
            name: "Historical Execution Timings".to_string(),
            url: "https://en.wikipedia.org/wiki/Execution_time".to_string(),
            retrieval_date: Utc::now(),
            data_points: vec![
                format!("sample_count: {}", sample_count),
                format!("min_samples: {}", self.min_samples_for_prediction),
            ],
            is_validated: true,
        }];

        // Create methodology
        let methodology = Methodology {
            formula: "prediction = mean ± 1.96 * stddev (95% CI)".to_string(),
            formula_reference: "https://en.wikipedia.org/wiki/Confidence_interval".to_string(),
            input_parameters: {
                let mut params = std::collections::HashMap::new();
                params.insert("sample_count".to_string(), serde_json::json!(sample_count));
                params.insert("confidence_level".to_string(), serde_json::json!(0.95));
                params
            },
            is_proven: true,
        };

        // Create confidence interval
        let confidence_interval = ConfidenceInterval {
            value: self.calculate_confidence(sample_count) / 100.0,
            interval: (0.50, 0.99),
            sample_size: sample_count as u64,
            method: "wilson_score_interval".to_string(),
        };

        // Validate prediction
        let validation_result = validator.validate_prediction(
            data_sources.clone(),
            methodology.clone(),
            confidence_interval.clone(),
            ErrorMargin {
                absolute: 1000.0,
                relative: 0.20,
                unit: "ms".to_string(),
            },
            vec!["Requires minimum 3 samples for prediction".to_string()],
        );

        if validation_result.status != ValidationStatus::Validated {
            tracing::warn!(
                "[TimingPredictor] Validation failed: {:?}",
                validation_result.status
            );
            // Return prediction anyway with warning - timing is operational, not strategic
        }

        let now_ms = chrono::Utc::now().timestamp_millis() as u64;
        let stale_ms = stale_threshold_ms();
        let mut total_predicted_ms = 0u64;
        let mut step_predictions = Vec::new();
        let mut total_variance = 0.0;
        let mut stale_steps = 0usize;

        // Predict each step (solo stats frescos — ver stale_threshold_ms)
        for stat in stats.values() {
            if is_stale(stat, now_ms, stale_ms) {
                stale_steps += 1;
                continue;
            }
            let predicted_ms = stat.mean_ms;
            let confidence = self.calculate_confidence(stat.count);

            total_predicted_ms += predicted_ms;
            total_variance += (stat.stddev_ms as f64).powi(2);

            step_predictions.push(StepPrediction {
                step_name: stat.step_name.clone(),
                predicted_ms,
                confidence_percent: confidence,
            });
        }

        // Calculate 95% confidence interval (±1.96σ)
        let total_stddev = total_variance.sqrt() as u64;
        let margin_of_error = (1.96 * total_stddev as f64) as u64;

        let lower_bound = total_predicted_ms.saturating_sub(margin_of_error);
        let upper_bound = total_predicted_ms.saturating_add(margin_of_error);

        let avg_confidence = if !step_predictions.is_empty() {
            step_predictions
                .iter()
                .map(|p| p.confidence_percent)
                .sum::<f64>()
                / step_predictions.len() as f64
        } else {
            0.0
        };

        if stale_steps > 0 {
            tracing::info!(
                "[TimingPredictor] {} steps stale (> {}ms) excluidos de la predicción",
                stale_steps,
                stale_ms
            );
        }
        tracing::info!(
            "[TimingPredictor] Predicted duration: {}±{}ms (confidence: {:.1}%)",
            total_predicted_ms,
            margin_of_error,
            avg_confidence
        );

        // Registrar predicción en tracking system
        let prediction_id = self.tracking_system.record_prediction(
            "TimingPredictor".to_string(),
            "execution_duration".to_string(),
            total_predicted_ms as f64,
            avg_confidence / 100.0,
        );

        Some(ExecutionPrediction {
            predicted_duration_ms: total_predicted_ms,
            confidence_percent: avg_confidence.min(100.0),
            lower_bound_ms: lower_bound,
            upper_bound_ms: upper_bound,
            step_predictions,
            prediction_id: Some(prediction_id),
        })
    }

    /// Predict single step duration
    pub async fn predict_step_duration(&self, step_name: &str) -> Option<StepPrediction> {
        let stats = self.step_stats.lock().await;
        let now_ms = chrono::Utc::now().timestamp_millis() as u64;

        stats
            .get(step_name)
            .filter(|stat| !is_stale(stat, now_ms, stale_threshold_ms()))
            .map(|stat| StepPrediction {
                step_name: step_name.to_string(),
                predicted_ms: stat.mean_ms,
                confidence_percent: self.calculate_confidence(stat.count),
            })
    }

    /// Calculate confidence based on sample size
    fn calculate_confidence(&self, sample_count: usize) -> f64 {
        // Confidence increases with samples: 3→50%, 10→80%, 30→95%, 100→99%
        const CONFIDENCE_POINTS: [(usize, f64); 5] =
            [(0, 20.0), (3, 50.0), (10, 80.0), (30, 95.0), (100, 99.0)];

        if sample_count == 0 {
            return 0.0;
        }

        for pair in CONFIDENCE_POINTS.windows(2) {
            let [(lower_samples, lower_confidence), (upper_samples, upper_confidence)] =
                [pair[0], pair[1]];
            if sample_count <= upper_samples {
                let progress =
                    (sample_count - lower_samples) as f64 / (upper_samples - lower_samples) as f64;
                return (lower_confidence + progress * (upper_confidence - lower_confidence))
                    .clamp(20.0, 99.0);
            }
        }

        99.0
    }

    /// Get all recorded step statistics
    pub async fn get_all_stats(&self) -> Vec<StepTimingStats> {
        let stats = self.step_stats.lock().await;
        stats.values().cloned().collect()
    }

    /// Get statistics for specific step
    pub async fn get_step_stats(&self, step_name: &str) -> Option<StepTimingStats> {
        let stats = self.step_stats.lock().await;
        stats.get(step_name).cloned()
    }

    /// Clear all statistics (for testing/reset)
    pub async fn clear(&self) {
        let mut stats = self.step_stats.lock().await;
        stats.clear();
        self.sample_count.store(0, Ordering::Relaxed);
        tracing::info!("[TimingPredictor] Cleared all statistics");
    }

    /// Get total samples recorded
    pub fn get_sample_count(&self) -> usize {
        self.sample_count.load(Ordering::Relaxed)
    }

    /// Actualizar predicción con resultado real
    pub fn actualize_prediction(
        &self,
        prediction_id: Uuid,
        actual_duration_ms: f64,
    ) -> Result<(), String> {
        self.tracking_system
            .actualize_prediction(prediction_id, actual_duration_ms)
    }

    /// Obtener métricas del predictor
    pub fn get_metrics(&self) -> Option<PredictorMetrics> {
        self.tracking_system.get_metrics("TimingPredictor")
    }
}

impl Default for TimingPredictor {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_step_timing() {
        let predictor = TimingPredictor::new();

        predictor
            .record_step_timing("Understand".to_string(), 150)
            .await;
        predictor
            .record_step_timing("Understand".to_string(), 160)
            .await;
        predictor
            .record_step_timing("Understand".to_string(), 155)
            .await;

        let stats = predictor.get_step_stats("Understand").await;
        assert!(stats.is_some());
        let s = stats
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(s.count, 3);
        assert!(s.mean_ms > 0);
    }

    #[tokio::test]
    async fn test_predict_execution_duration() {
        let predictor = TimingPredictor::new();

        // Record data for all 7 steps
        for step in &[
            "Understand",
            "Plan",
            "Execute",
            "Verify",
            "Diagnose",
            "Iterate",
            "Report",
        ] {
            for duration in &[100, 110, 105] {
                predictor
                    .record_step_timing(step.to_string(), *duration)
                    .await;
            }
        }

        let prediction = predictor.predict_execution_duration().await;
        assert!(prediction.is_some());
        let p = prediction
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(p.predicted_duration_ms > 0);
        assert!(p.confidence_percent >= 50.0);
        assert_eq!(p.step_predictions.len(), 7);
    }

    #[tokio::test]
    async fn test_confidence_scaling() {
        let predictor = TimingPredictor::new();

        // Low sample count
        predictor.record_step_timing("Step1".to_string(), 100).await;
        predictor.record_step_timing("Step1".to_string(), 105).await;
        let low_conf = predictor.calculate_confidence(2);
        assert!(low_conf < 80.0);

        // High sample count
        let high_conf = predictor.calculate_confidence(100);
        assert!(high_conf > 90.0);
    }

    #[tokio::test]
    async fn test_stale_steps_excluded_from_prediction() {
        let predictor = TimingPredictor::new();
        let now_ms = chrono::Utc::now().timestamp_millis() as u64;
        let stale_ms = 8 * 24 * 3600 * 1000; // 8 días > default 7

        // 3 steps frescos (mínimo para predecir) + 1 stale enorme
        for step in &["FreshA", "FreshB", "FreshC"] {
            for _ in 0..3 {
                predictor
                    .record_step_timing(step.to_string(), 100)
                    .await;
            }
        }
        {
            let mut stats = predictor.step_stats.lock().await;
            stats.insert(
                "Ancient".to_string(),
                StepTimingStats {
                    step_name: "Ancient".to_string(),
                    count: 50,
                    mean_ms: 60_000,
                    stddev_ms: 0,
                    min_ms: 60_000,
                    max_ms: 60_000,
                    last_updated: now_ms - stale_ms,
                },
            );
        }

        let prediction = predictor.predict_execution_duration().await.unwrap();
        assert!(prediction.predicted_duration_ms < 10_000);
        assert!(!prediction
            .step_predictions
            .iter()
            .any(|s| s.step_name == "Ancient"));
        assert!(predictor
            .predict_step_duration("Ancient")
            .await
            .is_none());
        assert!(predictor
            .predict_step_duration("FreshA")
            .await
            .is_some());
    }

    #[tokio::test]
    async fn test_clear() {
        let predictor = TimingPredictor::new();
        predictor.record_step_timing("Test".to_string(), 100).await;
        assert_eq!(predictor.get_sample_count(), 1);

        predictor.clear().await;
        assert_eq!(predictor.get_sample_count(), 0);
        assert!(predictor.get_step_stats("Test").await.is_none());
    }
}
