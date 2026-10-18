//! Learning Engine - Feedback Loop & Model Updates
//!
//! Updates prediction models based on execution outcomes
//! - Records actual vs predicted timings
//! - Retrains statistical models incrementally
//! - Persistence to DB (optional Redis cache)
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 5

use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::modules::anomaly_detector::AnomalyDetector;
use crate::modules::cohesion_bridge::CohesionBridge;
use crate::modules::performance_metrics::ExecutionMetrics;
use crate::modules::timing_predictor::TimingPredictor;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningFeedback {
    pub execution_id: String,
    pub prediction_error_ms: i64,
    pub prediction_accuracy: f64, // 0-100
    pub was_anomaly: bool,
    pub learned_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningStats {
    pub total_feedback_collected: u64,
    pub average_prediction_error_ms: i64,
    pub average_accuracy: f64,
    pub model_confidence: f64,
    pub last_update: u64,
}

// ============================================================================
// LEARNING ENGINE
// ============================================================================

pub struct LearningEngine {
    timing_predictor: Arc<TimingPredictor>,
    anomaly_detector: Arc<AnomalyDetector>,
    feedback_history: Arc<tokio::sync::Mutex<Vec<LearningFeedback>>>,
    stats: Arc<tokio::sync::Mutex<LearningStats>>,
    max_feedback_history: usize,
}

impl LearningEngine {
    pub fn new(
        timing_predictor: Arc<TimingPredictor>,
        anomaly_detector: Arc<AnomalyDetector>,
    ) -> Self {
        LearningEngine {
            timing_predictor,
            anomaly_detector,
            feedback_history: Arc::new(tokio::sync::Mutex::new(Vec::new())),
            stats: Arc::new(tokio::sync::Mutex::new(LearningStats {
                total_feedback_collected: 0,
                average_prediction_error_ms: 0,
                average_accuracy: 0.0,
                model_confidence: 0.0,
                last_update: 0,
            })),
            max_feedback_history: 10000,
        }
    }

    /// Process execution feedback and update models
    pub async fn process_feedback(&self, execution_metrics: ExecutionMetrics) {
        tracing::info!(
            "[LearningEngine] Processing feedback for execution: {}",
            execution_metrics.execution_id
        );

        // 1. Record step timings to timing predictor
        for step in &execution_metrics.steps {
            self.timing_predictor
                .record_step_timing(step.step_name.clone(), step.duration_ms)
                .await;
        }

        // 2. Update anomaly detector baseline
        for step in &execution_metrics.steps {
            // Get current stats from timing predictor
            if let Some(stats) = self.timing_predictor.get_step_stats(&step.step_name).await {
                self.anomaly_detector
                    .update_baseline(step.step_name.clone(), stats.mean_ms, stats.stddev_ms)
                    .await;
            }
        }

        // 3. Get prediction and calculate accuracy
        if let Some(prediction) = self.timing_predictor.predict_execution_duration().await {
            let actual_duration = execution_metrics.total_duration_ms;
            let predicted_duration = prediction.predicted_duration_ms;
            let error_ms = actual_duration as i64 - predicted_duration as i64;

            // Accuracy: how close was prediction (0-100%)
            let accuracy = if predicted_duration > 0 {
                let percent_error = (error_ms.abs() as f64 / predicted_duration as f64) * 100.0;
                100.0 - percent_error.min(100.0)
            } else {
                0.0
            };

            // 4. Detect anomaly
            let step_timings: Vec<(String, u64)> = execution_metrics
                .steps
                .iter()
                .map(|s| (s.step_name.clone(), s.duration_ms))
                .collect();

            let anomaly = self
                .anomaly_detector
                .detect_execution_anomaly(
                    execution_metrics.execution_id.clone(),
                    actual_duration,
                    step_timings,
                )
                .await;

            // 5. Record feedback
            let feedback = LearningFeedback {
                execution_id: execution_metrics.execution_id.clone(),
                prediction_error_ms: error_ms,
                prediction_accuracy: accuracy.clamp(0.0, 100.0),
                was_anomaly: anomaly.is_anomaly,
                learned_at: crate::modules::performance_metrics::now_ms(),
            };

            self.record_feedback(feedback).await;

            tracing::info!(
                "[LearningEngine] Feedback recorded: execution={}, error={}ms, accuracy={:.1}%, anomaly={}",
                execution_metrics.execution_id,
                error_ms,
                accuracy,
                anomaly.is_anomaly
            );
        }
    }

    /// Record feedback and update statistics
    async fn record_feedback(&self, feedback: LearningFeedback) {
        let mut history = self.feedback_history.lock().await;

        // Keep sliding window
        if history.len() >= self.max_feedback_history {
            history.remove(0);
        }

        history.push(feedback);

        // Update stats
        let mut stats = self.stats.lock().await;
        stats.total_feedback_collected = history.len() as u64;

        // Calculate aggregate stats
        if !history.is_empty() {
            let total_error: i64 = history.iter().map(|f| f.prediction_error_ms.abs()).sum();
            stats.average_prediction_error_ms = (total_error / history.len() as i64).abs();

            let total_accuracy: f64 = history.iter().map(|f| f.prediction_accuracy).sum();
            stats.average_accuracy = total_accuracy / history.len() as f64;

            // Model confidence: based on accuracy and consistency
            let accuracy_confidence = stats.average_accuracy;
            let consistency = if stats.average_prediction_error_ms > 0 {
                100.0 / (1.0 + stats.average_prediction_error_ms as f64 / 100.0)
            } else {
                100.0
            };
            stats.model_confidence = (accuracy_confidence + consistency) / 2.0;
        }

        stats.last_update = crate::modules::performance_metrics::now_ms();

        tracing::debug!(
            "[LearningEngine] Stats updated: total_feedback={}, avg_error={}ms, avg_accuracy={:.1}%, confidence={:.1}%",
            stats.total_feedback_collected,
            stats.average_prediction_error_ms,
            stats.average_accuracy,
            stats.model_confidence
        );
    }

    /// Get learning statistics
    pub async fn get_stats(&self) -> LearningStats {
        let stats = self.stats.lock().await;
        stats.clone()
    }

    /// Get recent feedback
    pub async fn get_recent_feedback(&self, limit: usize) -> Vec<LearningFeedback> {
        let history = self.feedback_history.lock().await;
        history.iter().rev().take(limit).cloned().collect()
    }

    /// Export model state (for persistence)
    pub async fn export_model_state(&self) -> ModelState {
        let stats = self.stats.lock().await;
        let step_stats = self.timing_predictor.get_all_stats().await;
        let anomaly_stats = self.anomaly_detector.get_stats().await;

        ModelState {
            version: "1.0".to_string(),
            exported_at: crate::modules::performance_metrics::now_ms(),
            learning_stats: stats.clone(),
            step_statistics: step_stats,
            anomaly_statistics: anomaly_stats,
        }
    }

    /// Clear all learning data (for testing/reset)
    pub async fn clear(&self) {
        let mut history = self.feedback_history.lock().await;
        history.clear();

        let mut stats = self.stats.lock().await;
        *stats = LearningStats {
            total_feedback_collected: 0,
            average_prediction_error_ms: 0,
            average_accuracy: 0.0,
            model_confidence: 0.0,
            last_update: 0,
        };

        self.timing_predictor.clear().await;
        self.anomaly_detector.clear().await;

        tracing::info!("[LearningEngine] Cleared all learning data");
    }

    /// Procesar feedback desde Cohesion Layer
    pub async fn process_cohesion_feedback(&self, bridge: &CohesionBridge) {
        // Obtener eventos recientes del Cohesion Layer
        let recent_events = bridge.get_recent_learning_events(100).await;

        for event in recent_events {
            // Procesar cada evento como feedback
            let metrics = ExecutionMetrics {
                execution_id: event.event_id.clone(),
                user_id: event.agent_id.clone(),
                total_duration_ms: event
                    .metrics
                    .get("latency_ms")
                    .copied()
                    .unwrap_or(0.0) as u64,
                steps: vec![],
                cache: crate::modules::performance_metrics::CacheMetric {
                    total_queries: 0,
                    cache_hits: 0,
                    cache_misses: 0,
                    hit_rate: 0.0,
                },
                api_calls: vec![],
                error_count: 0,
                started_at: event.occurred_at.timestamp_millis() as u64,
                completed_at: event.occurred_at.timestamp_millis() as u64,
            };

            self.process_feedback(metrics).await;
        }
    }
}

// ============================================================================
// MODEL STATE (for DB persistence)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelState {
    pub version: String,
    pub exported_at: u64,
    pub learning_stats: LearningStats,
    pub step_statistics: Vec<crate::modules::timing_predictor::StepTimingStats>,
    pub anomaly_statistics: crate::modules::anomaly_detector::AnomalyStats,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::performance_metrics::{now_ms, CacheMetric, ExecutionMetrics, StepMetric};

    #[tokio::test]
    async fn test_learning_engine_creation() {
        let predictor = Arc::new(TimingPredictor::new());
        let detector = Arc::new(AnomalyDetector::new(100));
        let engine = LearningEngine::new(predictor, detector);

        let stats = engine.get_stats().await;
        assert_eq!(stats.total_feedback_collected, 0);
    }

    #[tokio::test]
    async fn test_process_feedback() {
        let predictor = Arc::new(TimingPredictor::new());
        let detector = Arc::new(AnomalyDetector::new(100));
        let engine = LearningEngine::new(predictor, detector);

        let metrics = ExecutionMetrics {
            execution_id: "test-1".to_string(),
            user_id: "user-123".to_string(),
            total_duration_ms: 2000,
            steps: vec![
                StepMetric {
                    step_name: "Understand".to_string(),
                    duration_ms: 100,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Plan".to_string(),
                    duration_ms: 200,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Execute".to_string(),
                    duration_ms: 300,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Verify".to_string(),
                    duration_ms: 400,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Diagnose".to_string(),
                    duration_ms: 500,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Iterate".to_string(),
                    duration_ms: 600,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
                StepMetric {
                    step_name: "Report".to_string(),
                    duration_ms: 700,
                    status: "success".to_string(),
                    timestamp: now_ms(),
                },
            ],
            cache: CacheMetric {
                total_queries: 1,
                cache_hits: 0,
                cache_misses: 1,
                hit_rate: 0.0,
            },
            api_calls: vec![],
            error_count: 0,
            started_at: now_ms(),
            completed_at: now_ms() + 2000,
        };

        engine.process_feedback(metrics).await;

        let stats = engine.get_stats().await;
        assert!(stats.total_feedback_collected > 0);
    }

    #[tokio::test]
    async fn test_export_model_state() {
        let predictor = Arc::new(TimingPredictor::new());
        let detector = Arc::new(AnomalyDetector::new(100));
        let engine = LearningEngine::new(predictor, detector);

        let state = engine.export_model_state().await;
        assert_eq!(state.version, "1.0");
        assert!(state.exported_at > 0);
    }

    #[tokio::test]
    async fn test_clear() {
        let predictor = Arc::new(TimingPredictor::new());
        let detector = Arc::new(AnomalyDetector::new(100));
        let engine = LearningEngine::new(predictor, detector);

        let metrics = ExecutionMetrics {
            execution_id: "test-2".to_string(),
            user_id: "user-123".to_string(),
            total_duration_ms: 2000,
            steps: vec![],
            cache: CacheMetric {
                total_queries: 0,
                cache_hits: 0,
                cache_misses: 0,
                hit_rate: 0.0,
            },
            api_calls: vec![],
            error_count: 0,
            started_at: now_ms(),
            completed_at: now_ms() + 2000,
        };

        engine.process_feedback(metrics).await;
        engine.clear().await;

        let stats = engine.get_stats().await;
        assert_eq!(stats.total_feedback_collected, 0);
    }
}
