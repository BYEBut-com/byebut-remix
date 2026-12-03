//! Meta-Learning Engine — Fusión de 4 Sistemas de Learning
//!
//! Este módulo unifica los siguientes sistemas de aprendizaje:
//! - Learning Engine (feedback loop & model updates)
//! - Neural Learning Bridge (bridge multi-modal)
//! - Roadmap Auto-Learner (roadmap-specific learning)
//! - Cross-Agent Learning (cross-domain transfer)
//!
//! ## Arquitectura
//!
//! ### 1. Feedback Loop (Learning Engine)
//! - Records actual vs predicted timings
//! - Retrains statistical models incrementally
//! - Persistence to DB (optional Redis cache)
//!
//! ### 2. Neural Learning Bridge
//! - Orquestador inteligente de aprendizaje multi-modal
//! - Decide qué modalidad usar según el contexto
//! - Integración con Prediction Engine para optimización
//!
//! ### 3. Roadmap Auto-Learner
//! - Motor de aprendizaje especializado en roadmaps
//! - Permite que el código Rust aprenda cómo continuar ejecutando roadmaps autónomamente
//! - Knowledge Graph para roadmaps
//!
//! ### 4. Cross-Agent Learning
//! - Aprendizaje cruzado entre TODOS los agentes
//! - Conecta los loops de aprendizaje de TODOS los sistemas
//! - Punto único de transferencia de aprendizaje
//!
//! COHESIÓN: Punto único de transferencia de aprendizaje.
//! DISREGACIÓN: Cada transferencia es independiente y tolerante a fallos.
//! INTUICIÓN: Busca patrones cross-domain que un solo agente no detectaría.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use crate::agent_interface::agent_http_client::SharedAgentHttpClient;
use crate::modules::anomaly_detector::AnomalyDetector;
use crate::modules::cohesion_bridge::CohesionBridge;
use crate::modules::context_analyzer::ContextAnalyzer;
use crate::modules::multi_agent_capture::{AgentType, CapturedEvent, CapturedEventKind};
use crate::modules::neural_learning_types::{
    AgentLearningDomain, AgentLearningEvent, ContextScore, LearningContext, LearningError,
    LearningInsight, LearningRequest, LearningResponse, Modality, RoadmapContext, RoadmapGuidance,
    UrgencyLevel,
};
use crate::modules::performance_metrics::ExecutionMetrics;
use crate::modules::timing_predictor::TimingPredictor;
use crate::modules::unified_knowledge_engine::{
    KnowledgeCategory, KnowledgeNode, UniversalKnowledgeGraph,
};
use crate::modules::unified_prediction_engine::OptimizationPrediction;
use crate::modules::unified_prediction_engine::PredictionOptimizer;

// ============================================================================
// SECTION 1: LEARNING ENGINE (Feedback Loop)
// ============================================================================

/// Feedback de aprendizaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningFeedback {
    pub execution_id: String,
    pub prediction_error_ms: i64,
    pub prediction_accuracy: f64, // 0-100
    pub was_anomaly: bool,
    pub learned_at: u64,
}

/// Estadísticas de aprendizaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningStats {
    pub total_feedback_collected: u64,
    pub average_prediction_error_ms: i64,
    pub average_accuracy: f64,
    pub model_confidence: f64,
    pub last_update: u64,
}

/// Learning Engine - Feedback Loop & Model Updates
pub struct LearningEngine {
    timing_predictor: Arc<TimingPredictor>,
    anomaly_detector: Arc<AnomalyDetector>,
    alerting_engine: Arc<crate::modules::alerting_engine::AlertingEngine>,
    webhook_manager: std::sync::RwLock<
        Option<Arc<crate::modules::webhook_system::WebhookManager>>,
    >,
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
            // AlertingEngine queda wired: cada anomalía detectada pasa por
            // process_anomaly (dedup por execution_id + severity threshold).
            // Sin webhook/slack configurado los alerts se registran en
            // alert_history y se loguean — listo para exponer por API.
            alerting_engine: Arc::new(
                crate::modules::alerting_engine::AlertingEngine::new(
                    crate::modules::alerting_engine::AlertConfig {
                        webhook_url: std::env::var("BYEBUT_ALERT_WEBHOOK_URL").ok(),
                        slack_channel: std::env::var("BYEBUT_ALERT_SLACK_CHANNEL").ok(),
                        pagerduty_key: std::env::var("BYEBUT_ALERT_PAGERDUTY_KEY").ok(),
                        min_severity_to_alert: std::env::var("BYEBUT_ALERT_MIN_SEVERITY")
                            .unwrap_or_else(|_| "medium".to_string()),
                        dedup_window_seconds: std::env::var("BYEBUT_ALERT_DEDUP_SECS")
                            .ok()
                            .and_then(|v| v.parse().ok())
                            .unwrap_or(300),
                    },
                ),
            ),
            webhook_manager: std::sync::RwLock::new(None),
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

    /// Adjuntar el WebhookManager global (wave-2): las Alert emitidas por
    /// AlertingEngine se despachan como WebhookEvent::SecurityAlert.
    pub fn attach_webhook_manager(
        &self,
        manager: Arc<crate::modules::webhook_system::WebhookManager>,
    ) {
        if let Ok(mut guard) = self.webhook_manager.write() {
            *guard = Some(manager);
        }
    }

    /// Process execution feedback and update models
    pub async fn process_feedback(&self, execution_metrics: ExecutionMetrics) {
        info!(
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
            if let Some(stats) = self.timing_predictor.get_step_stats(&step.step_name).await {
                self.anomaly_detector
                    .update_baseline(step.step_name.clone(), stats.mean_ms, stats.stddev_ms)
                    .await;
            }
        }

        // 3. Get prediction and calculate accuracy (best-effort: the predictor
        // needs a minimum number of samples before it can predict).
        let prediction = self.timing_predictor.predict_execution_duration().await;
        let actual_duration = execution_metrics.total_duration_ms;

        let (error_ms, accuracy) = if let Some(prediction) = prediction {
            let predicted_duration = prediction.predicted_duration_ms;
            let error_ms = actual_duration as i64 - predicted_duration as i64;

            let accuracy = if predicted_duration > 0 {
                let percent_error = (error_ms.abs() as f64 / predicted_duration as f64) * 100.0;
                100.0 - percent_error.min(100.0)
            } else {
                0.0
            };
            (error_ms, accuracy)
        } else {
            // Sin predicción disponible: la ejecución igual es feedback real.
            (0, 0.0)
        };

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

        // AlertingEngine (wired 2026-12-01): las anomalías reales disparan
        // el pipeline de alertas — dedup, severity threshold y registro en
        // alert_history. Solo anomalies (is_anomaly) generan Alert.
        if anomaly.is_anomaly {
            if let Some(alert) = self.alerting_engine.process_anomaly(anomaly.clone()).await {
                info!(
                    "[LearningEngine] Alert emitted: id={}, severity={}, exec={}",
                    alert.id, alert.severity, alert.execution_id
                );

                // Wave-2 wiring: reenviar el Alert como WebhookEvent::SecurityAlert
                // a los webhooks suscriptos bajo el user_id de sistema (Uuid::nil()).
                // Fail-open: un webhook caído nunca rompe el feedback loop.
                let webhook_manager = self
                    .webhook_manager
                    .read()
                    .ok()
                    .and_then(|guard| guard.clone());
                if let Some(manager) = webhook_manager {
                    let payload = serde_json::to_value(&alert)
                        .unwrap_or_else(|_| serde_json::json!({ "alert_id": alert.id }));
                    tokio::spawn(async move {
                        if let Err(e) = manager
                            .trigger_event(
                                crate::modules::webhook_system::WebhookEvent::SecurityAlert,
                                uuid::Uuid::nil(),
                                payload,
                            )
                            .await
                        {
                            warn!("[LearningEngine] Webhook dispatch failed: {:?}", e);
                        }
                    });
                }
            }
        }

        let feedback = LearningFeedback {
            execution_id: execution_metrics.execution_id.clone(),
            prediction_error_ms: error_ms,
            prediction_accuracy: accuracy.clamp(0.0, 100.0),
            was_anomaly: anomaly.is_anomaly,
            learned_at: crate::modules::performance_metrics::now_ms(),
        };

        self.record_feedback(feedback).await;

        info!(
            "[LearningEngine] Feedback recorded: execution={}, error={}ms, accuracy={:.1}%, anomaly={}",
            execution_metrics.execution_id,
            error_ms,
            accuracy,
            anomaly.is_anomaly
        );
    }

    async fn record_feedback(&self, feedback: LearningFeedback) {
        let mut history = self.feedback_history.lock().await;

        if history.len() >= self.max_feedback_history {
            history.remove(0);
        }

        history.push(feedback);

        let mut stats = self.stats.lock().await;
        stats.total_feedback_collected = history.len() as u64;

        if !history.is_empty() {
            let total_error: i64 = history.iter().map(|f| f.prediction_error_ms.abs()).sum();
            stats.average_prediction_error_ms = (total_error / history.len() as i64).abs();

            let total_accuracy: f64 = history.iter().map(|f| f.prediction_accuracy).sum();
            stats.average_accuracy = total_accuracy / history.len() as f64;

            let accuracy_confidence = stats.average_accuracy;
            let consistency = if stats.average_prediction_error_ms > 0 {
                100.0 / (1.0 + stats.average_prediction_error_ms as f64 / 100.0)
            } else {
                100.0
            };
            stats.model_confidence = (accuracy_confidence + consistency) / 2.0;
        }

        stats.last_update = crate::modules::performance_metrics::now_ms();
    }

    pub async fn get_stats(&self) -> LearningStats {
        let stats = self.stats.lock().await;
        stats.clone()
    }

    pub async fn get_recent_feedback(&self, limit: usize) -> Vec<LearningFeedback> {
        let history = self.feedback_history.lock().await;
        history.iter().rev().take(limit).cloned().collect()
    }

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

        info!("[LearningEngine] Cleared all learning data");
    }

    pub async fn process_cohesion_feedback(&self, bridge: &CohesionBridge) {
        let recent_events = bridge.get_recent_learning_events(100).await;

        for event in recent_events {
            let metrics = ExecutionMetrics {
                execution_id: event.event_id.clone(),
                user_id: event.agent_id.clone(),
                total_duration_ms: event.metrics.get("latency_ms").copied().unwrap_or(0.0) as u64,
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

    /// Procesar datos de ejecuciones reales (Innovación Disruptiva 2026-11-02)
    ///
    /// Toma ejecuciones reales del sistema y extrae patrones de aprendizaje
    /// para mejorar predicciones futuras.
    pub async fn process_real_execution(
        &self,
        execution_id: &str,
        duration_ms: u64,
        steps: Vec<(String, u64)>,
        success: bool,
    ) {
        info!(
            "[LearningEngine] Processing real execution: {} ({}ms, success={})",
            execution_id, duration_ms, success
        );

        // 1. Registrar timings de steps
        for (step_name, step_duration) in &steps {
            self.timing_predictor
                .record_step_timing(step_name.clone(), *step_duration)
                .await;
        }

        // 2. Actualizar anomaly detector con datos reales
        if !steps.is_empty() {
            let (step_names, step_durations): (Vec<String>, Vec<u64>) = steps.into_iter().unzip();
            let stats = self.timing_predictor.get_all_stats().await;

            for (step_name, _) in step_names.iter().zip(step_durations.iter()) {
                if let Some(step_stats) = stats.iter().find(|s| &s.step_name == step_name) {
                    self.anomaly_detector
                        .update_baseline(
                            step_name.clone(),
                            step_stats.mean_ms,
                            step_stats.stddev_ms,
                        )
                        .await;
                }
            }
        }

        // 3. Comparar con predicción existente
        if let Some(prediction) = self.timing_predictor.predict_execution_duration().await {
            let error_ms = duration_ms as i64 - prediction.predicted_duration_ms as i64;
            let accuracy = if prediction.predicted_duration_ms > 0 {
                let percent_error =
                    (error_ms.abs() as f64 / prediction.predicted_duration_ms as f64) * 100.0;
                100.0 - percent_error.min(100.0)
            } else {
                0.0
            };

            let feedback = LearningFeedback {
                execution_id: execution_id.to_string(),
                prediction_error_ms: error_ms,
                prediction_accuracy: accuracy.clamp(0.0, 100.0),
                was_anomaly: !success,
                learned_at: crate::modules::performance_metrics::now_ms(),
            };

            self.record_feedback(feedback).await;

            info!(
                "[LearningEngine] Real execution feedback: error={}ms, accuracy={:.1}%",
                error_ms, accuracy
            );
        }
    }

    /// Obtener patrones aprendidos de ejecuciones reales
    ///
    /// Retorna insights sobre qué pasos toman más tiempo, cuáles son predictores
    /// de fallos, etc.
    pub async fn get_execution_patterns(&self) -> ExecutionPatterns {
        let stats = self.stats.lock().await;
        let step_stats = self.timing_predictor.get_all_stats().await;
        let recent_feedback = self.get_recent_feedback(50).await;

        let slowest_steps: Vec<_> = step_stats
            .iter()
            .map(|s| (s.step_name.clone(), s.mean_ms))
            .collect();

        let anomaly_rate = if stats.total_feedback_collected > 0 {
            let anomaly_count = recent_feedback.iter().filter(|f| f.was_anomaly).count() as f64;
            anomaly_count / recent_feedback.len() as f64
        } else {
            0.0
        };

        ExecutionPatterns {
            total_executions_learned: stats.total_feedback_collected,
            average_accuracy: stats.average_accuracy,
            model_confidence: stats.model_confidence,
            slowest_steps,
            anomaly_rate,
            last_updated: stats.last_update,
        }
    }
}

/// Model State (for DB persistence)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelState {
    pub version: String,
    pub exported_at: u64,
    pub learning_stats: LearningStats,
    pub step_statistics: Vec<crate::modules::timing_predictor::StepTimingStats>,
    pub anomaly_statistics: crate::modules::anomaly_detector::AnomalyStats,
}

/// Patrones aprendidos de ejecuciones reales (Innovación Disruptiva 2026-11-02)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPatterns {
    pub total_executions_learned: u64,
    pub average_accuracy: f64,
    pub model_confidence: f64,
    pub slowest_steps: Vec<(String, u64)>,
    pub anomaly_rate: f64,
    pub last_updated: u64,
}

// ============================================================================
// SECTION 2: NEURAL LEARNING BRIDGE (Multi-modal Orchestration)
// ============================================================================

/// Performance metrics por modalidad
#[derive(Debug, Clone)]
pub struct ModalityPerformance {
    avg_latency_ms: f64,
    #[allow(dead_code)]
    success_rate: f64,
    confidence_avg: f64,
    total_requests: u64,
}

impl Default for ModalityPerformance {
    fn default() -> Self {
        Self {
            avg_latency_ms: 1000.0,
            success_rate: 1.0,
            confidence_avg: 0.5,
            total_requests: 0,
        }
    }
}

/// Neural Learning Bridge - Orquestador inteligente
pub struct NeuralLearningBridge {
    http_client: SharedAgentHttpClient,
    modality_performance: Arc<tokio::sync::RwLock<HashMap<Modality, ModalityPerformance>>>,
    prediction_optimizer: Arc<PredictionOptimizer>,
    context_analyzer: ContextAnalyzer,
    cohesion_bridge: Option<Arc<CohesionBridge>>,
}

impl NeuralLearningBridge {
    pub fn new(http_client: SharedAgentHttpClient) -> Self {
        let mut modality_performance = HashMap::new();
        modality_performance.insert(Modality::Http, ModalityPerformance::default());
        modality_performance.insert(Modality::WebSocket, ModalityPerformance::default());
        modality_performance.insert(Modality::Queue, ModalityPerformance::default());
        modality_performance.insert(Modality::LocalScraper, ModalityPerformance::default());

        Self {
            http_client,
            modality_performance: Arc::new(tokio::sync::RwLock::new(modality_performance)),
            prediction_optimizer: Arc::new(PredictionOptimizer::new()),
            context_analyzer: ContextAnalyzer::new(),
            cohesion_bridge: None,
        }
    }

    pub fn with_cohesion_bridge(mut self, bridge: Arc<CohesionBridge>) -> Self {
        self.cohesion_bridge = Some(bridge);
        self
    }

    pub async fn learn(&self, request: LearningRequest) -> Result<LearningResponse, LearningError> {
        info!(
            "[NeuralLearningBridge] Processing learning request: {} (domain: {:?})",
            request.request_id, request.domain
        );

        let context_score = self.analyze_context(&request).await;

        debug!(
            "[NeuralLearningBridge] Context score: urgency={:.2}, complexity={:.2}, cost={:.2}",
            context_score.urgency, context_score.complexity, context_score.cost_sensitivity
        );

        let modality = self.decide_modality(&request, &context_score).await;

        debug!(
            "[NeuralLearningBridge] Selected modality: {:?} (fallback from {:?})",
            modality, context_score.recommended_modality
        );

        let response = match modality {
            Modality::Http => self.execute_http(&request).await,
            _ => {
                warn!(
                    "[NeuralLearningBridge] Modality {:?} not yet implemented, falling back to HTTP",
                    modality
                );
                self.execute_http(&request).await
            }
        }?;

        self.update_modality_performance(modality, &response).await;

        if let Some(bridge) = &self.cohesion_bridge {
            self.emit_learning_event(&request, &response, bridge).await;
        }

        info!(
            "[NeuralLearningBridge] Request {} completed with confidence {:.2} in {}ms",
            request.request_id, response.confidence, response.latency_ms
        );

        Ok(response)
    }

    async fn analyze_context(&self, request: &LearningRequest) -> ContextScore {
        self.context_analyzer.analyze(request)
    }

    async fn decide_modality(&self, request: &LearningRequest, context: &ContextScore) -> Modality {
        let optimized_decision = self
            .prediction_optimizer
            .optimize_modality(request.domain, &request.context, context.urgency)
            .await;

        debug!(
            "[NeuralLearningBridge] PredictionOptimizer decision: recommended={:?}, confidence={:.2}",
            optimized_decision.recommended, optimized_decision.confidence
        );

        if request
            .modalities_allowed
            .contains(&optimized_decision.recommended)
        {
            return optimized_decision.recommended;
        }

        for fallback in &optimized_decision.fallback {
            if request.modalities_allowed.contains(fallback) {
                debug!(
                    "[NeuralLearningBridge] Using fallback modality: {:?}",
                    fallback
                );
                return *fallback;
            }
        }

        if request.modalities_allowed.contains(&Modality::Http) {
            return Modality::Http;
        }

        request
            .modalities_allowed
            .first()
            .copied()
            .unwrap_or(Modality::Http)
    }

    async fn execute_http(
        &self,
        request: &LearningRequest,
    ) -> Result<LearningResponse, LearningError> {
        self.http_client.learn(request.clone()).await
    }

    async fn update_modality_performance(&self, modality: Modality, response: &LearningResponse) {
        let mut perf = self.modality_performance.write().await;

        if let Some(perf) = perf.get_mut(&modality) {
            let alpha = 0.1;
            perf.avg_latency_ms =
                alpha * response.latency_ms as f64 + (1.0 - alpha) * perf.avg_latency_ms;

            perf.confidence_avg = alpha * response.confidence + (1.0 - alpha) * perf.confidence_avg;

            perf.total_requests += 1;

            debug!(
                "[NeuralLearningBridge] Updated performance for {:?}: latency={:.2}ms, confidence={:.2}",
                modality, perf.avg_latency_ms, perf.confidence_avg
            );
        }
    }

    pub async fn get_performance_metrics(&self) -> HashMap<Modality, ModalityPerformance> {
        self.modality_performance.read().await.clone()
    }

    pub async fn integrate_prediction(&self, prediction: &OptimizationPrediction) {
        self.prediction_optimizer
            .integrate_prediction(prediction.clone())
            .await;
        debug!("[NeuralLearningBridge] Prediction integrated via PredictionOptimizer");
    }

    pub async fn health_check(&self) -> Result<bool, LearningError> {
        self.http_client.health_check().await
    }

    async fn emit_learning_event(
        &self,
        request: &LearningRequest,
        response: &LearningResponse,
        bridge: &Arc<CohesionBridge>,
    ) {
        let event = AgentLearningEvent::new(
            "neural_learning_bridge",
            AgentLearningDomain::MetaSystem,
            request.domain,
            format!("Learned: {:?}", request.context),
        )
        .with_confidence(response.confidence)
        .with_metric("latency_ms", response.latency_ms as f64)
        .with_metric("modality_score", response.modality_score)
        .with_tags(vec!["neural_learning".to_string(), "bridge".to_string()]);

        bridge.submit_learning_event(event).await;
    }
}

// ============================================================================
// SECTION 3: ROADMAP AUTO-LEARNER (Roadmap-Specific Learning)
// ============================================================================

/// Knowledge Graph para roadmaps
#[derive(Debug, Default)]
struct RoadmapKnowledgeGraph {
    insights: HashMap<String, Vec<RoadmapInsight>>,
    roadmap_states: HashMap<String, RoadmapState>,
}

#[derive(Debug, Clone)]
pub struct RoadmapInsight {
    #[allow(dead_code)]
    id: String,
    roadmap_id: String,
    step: String,
    guidance: RoadmapGuidance,
    #[allow(dead_code)]
    confidence: f64,
    #[allow(dead_code)]
    learned_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Clone)]
struct RoadmapState {
    current_step: String,
    completed_steps: Vec<String>,
    execution_count: u64,
    last_execution: chrono::DateTime<chrono::Utc>,
}

/// Roadmap Auto-Learner
pub struct RoadmapAutoLearner {
    neural_bridge: Arc<NeuralLearningBridge>,
    knowledge_graph: Arc<tokio::sync::RwLock<RoadmapKnowledgeGraph>>,
}

impl RoadmapAutoLearner {
    pub fn new(neural_bridge: Arc<NeuralLearningBridge>) -> Self {
        Self {
            neural_bridge,
            knowledge_graph: Arc::new(tokio::sync::RwLock::new(RoadmapKnowledgeGraph::default())),
        }
    }

    pub async fn ask_roadmap_guidance(
        &self,
        roadmap_id: &str,
        current_step: &str,
        context: &RoadmapContext,
    ) -> Result<RoadmapGuidance, LearningError> {
        info!(
            "[RoadmapAutoLearner] Asking guidance for roadmap '{}', step '{}'",
            roadmap_id, current_step
        );

        if let Some(cached_guidance) = self.get_cached_guidance(roadmap_id, current_step).await {
            info!(
                "[RoadmapAutoLearner] Using cached guidance for roadmap '{}', step '{}'",
                roadmap_id, current_step
            );
            return Ok(cached_guidance);
        }

        let question = format!(
            "Estoy ejecutando el roadmap '{}'. Estoy en el paso '{}'. Contexto: {}. ¿Cómo continúo?",
            roadmap_id,
            current_step,
            context.summary()
        );

        let request = LearningRequest::new(
            crate::modules::neural_learning_types::LearningDomain::RoadmapBlockchain,
            question,
        )
        .with_urgency(UrgencyLevel::High)
        .with_context(LearningContext::from_roadmap(
            roadmap_id.to_string(),
            current_step.to_string(),
        ))
        .with_modality(Modality::Http);

        let response = self.neural_bridge.learn(request).await?;

        let guidance = self
            .extract_roadmap_guidance(&response, roadmap_id, current_step)
            .await?;

        self.knowledge_graph.write().await.add_insight(
            roadmap_id,
            current_step,
            &guidance,
            response.confidence,
        );

        info!(
            "[RoadmapAutoLearner] Guidance received for roadmap '{}', step '{}' with confidence {:.2}",
            roadmap_id, current_step, guidance.confidence
        );

        Ok(guidance)
    }

    pub async fn learn_from_execution(
        &self,
        execution: &RoadmapExecution,
    ) -> Result<(), LearningError> {
        info!(
            "[RoadmapAutoLearner] Learning from execution of roadmap '{}'",
            execution.roadmap_id
        );

        let mut insights = self.analyze_execution(execution).await?;

        if insights.has_uncertainty() {
            let clarification = self.ask_clarification(&insights).await?;
            insights.apply_clarification(clarification);
        }

        self.update_roadmap_state(execution).await;

        let insights_count = insights.insights.len();
        for insight in &insights.insights {
            self.knowledge_graph.write().await.add_insight(
                &execution.roadmap_id,
                &execution.step,
                &insight.guidance,
                insight.confidence,
            );
        }

        info!(
            "[RoadmapAutoLearner] Learned {} insights from execution",
            insights_count
        );

        Ok(())
    }

    async fn get_cached_guidance(&self, roadmap_id: &str, step: &str) -> Option<RoadmapGuidance> {
        let graph = self.knowledge_graph.read().await;
        graph
            .insights
            .get(roadmap_id)?
            .iter()
            .find(|insight| insight.step == step)
            .map(|insight| insight.guidance.clone())
    }

    async fn extract_roadmap_guidance(
        &self,
        response: &LearningResponse,
        roadmap_id: &str,
        current_step: &str,
    ) -> Result<RoadmapGuidance, LearningError> {
        let next_steps = response
            .action_items
            .iter()
            .map(|item| item.description.clone())
            .collect();

        let recommendations = response.reasoning.clone();

        let code_examples = self.generate_code_examples(roadmap_id, current_step);
        let potential_issues = self.generate_potential_issues(roadmap_id, current_step);
        let estimated_effort = self.calculate_estimated_effort(roadmap_id, current_step);

        Ok(RoadmapGuidance {
            roadmap_id: roadmap_id.to_string(),
            current_step: current_step.to_string(),
            next_steps,
            code_examples,
            potential_issues,
            recommendations,
            estimated_effort,
            confidence: response.confidence,
        })
    }

    fn generate_code_examples(&self, _roadmap_id: &str, step: &str) -> Vec<String> {
        let step_lower = step.to_lowercase();
        let mut examples = Vec::new();

        if step_lower.contains("consensus") || step_lower.contains("poi") {
            examples.push(
                r#"// Example: Proof-of-Impact Consensus Selection
pub struct PoIConsensus {
    validators: Vec<Validator>,
    impact_threshold: f64,
}

impl PoIConsensus {
    pub fn select_validator(&self, impact_score: f64) -> Option<&Validator> {
        if impact_score >= self.impact_threshold {
            self.validators.iter()
                .filter(|v| v.impact_score >= impact_score)
                .max_by(|a, b| a.impact_score.partial_cmp(&b.impact_score).unwrap_or(std::cmp::Ordering::Equal))
        } else {
            None
        }
    }
}"#
                .to_string(),
            );
        }

        if step_lower.contains("block") || step_lower.contains("merkle") {
            examples.push(
                r#"// Example: Block Structure with Merkle Patricia Trie
pub struct Block {
    pub header: BlockHeader,
    pub transactions: Vec<Transaction>,
    pub state_root: MerklePatriciaTrie,
}

impl Block {
    pub fn compute_hash(&self) -> [u8; 32] {
        let data = bincode::serialize(self).expect("self serialization failed");
        sha2::Sha256::digest(&data).into()
    }

    pub fn verify_merkle_root(&self) -> bool {
        self.state_root.verify()
    }
}"#
                .to_string(),
            );
        }

        if examples.is_empty() {
            examples.push(
                r#"// Example: Generic Implementation Pattern
pub struct RoadmapItem {
    pub name: String,
    pub status: ItemStatus,
}

impl RoadmapItem {
    pub fn complete(&mut self) {
        self.status = ItemStatus::Completed;
    }
}"#
                .to_string(),
            );
        }

        examples
    }

    fn generate_potential_issues(&self, _roadmap_id: &str, step: &str) -> Vec<String> {
        let step_lower = step.to_lowercase();
        let mut issues = Vec::new();

        if step_lower.contains("consensus") || step_lower.contains("poi") {
            issues.push(
                "Riesgo: Validadores podrían coludirse para manipular impact scores".to_string(),
            );
            issues.push(
                "Dependencia: Necesita métricas de impacto verificables externamente".to_string(),
            );
        }

        if step_lower.contains("block") || step_lower.contains("merkle") {
            issues.push(
                "Riesgo: Merkle Patricia Trie puede ser computacionalmente costoso".to_string(),
            );
            issues.push(
                "Dependencia: SHA-256 puede no ser suficiente para seguridad cuántica".to_string(),
            );
        }

        if issues.is_empty() {
            issues.push(
                "Riesgo: Dependencias externas pueden tener vulnerabilidades no detectadas"
                    .to_string(),
            );
            issues.push(
                "Dependencia: Librerías de Rust necesitan actualizaciones de seguridad".to_string(),
            );
        }

        issues
    }

    fn calculate_estimated_effort(&self, _roadmap_id: &str, step: &str) -> Option<String> {
        let step_lower = step.to_lowercase();
        let mut complexity_score = 0;

        if step_lower.contains("consensus") || step_lower.contains("poi") {
            complexity_score += 5;
        }

        if step_lower.contains("block") || step_lower.contains("merkle") {
            complexity_score += 4;
        }

        if complexity_score == 0 {
            complexity_score = 2;
        }

        let (weeks, description) = match complexity_score {
            0..=2 => (1, "Bajo - Prototipo funcional básico"),
            3..=4 => (2, "Medio - Implementación completa con tests"),
            5..=6 => (
                3,
                "Alto - Complejidad significativa, requiere arquitectura cuidadosa",
            ),
            _ => (
                4,
                "Muy Alto - Requiere investigación y múltiples iteraciones",
            ),
        };

        Some(format!("{} semanas ({})", weeks, description))
    }

    async fn analyze_execution(
        &self,
        execution: &RoadmapExecution,
    ) -> Result<ExecutionInsights, LearningError> {
        let mut insights = ExecutionInsights::default();

        if execution.success {
            insights.add_insight(Insight {
                description: format!(
                    "Step '{}' executed successfully in {}ms",
                    execution.step, execution.duration_ms
                ),
                confidence: 0.9,
                guidance: RoadmapGuidance {
                    roadmap_id: execution.roadmap_id.clone(),
                    current_step: execution.step.clone(),
                    next_steps: vec![],
                    code_examples: vec![],
                    potential_issues: vec![],
                    recommendations: vec!["Continue with similar approach".to_string()],
                    estimated_effort: None,
                    confidence: 0.9,
                },
            });
        } else {
            let error_msg = execution
                .error_message
                .as_ref()
                .map(|s| s.as_str())
                .unwrap_or("Unknown error");
            insights.mark_uncertainty(format!("Step '{}' failed: {}", execution.step, error_msg));
        }

        Ok(insights)
    }

    async fn ask_clarification(
        &self,
        insights: &ExecutionInsights,
    ) -> Result<String, LearningError> {
        let question = format!(
            "Tengo incertidumbres en la ejecución del roadmap: {}. ¿Cómo procedo?",
            insights.uncertainties.join(", ")
        );

        let request = LearningRequest::new(
            crate::modules::neural_learning_types::LearningDomain::RoadmapBlockchain,
            question,
        )
        .with_urgency(UrgencyLevel::High);

        let response = self.neural_bridge.learn(request).await?;
        Ok(response.answer)
    }

    async fn update_roadmap_state(&self, execution: &RoadmapExecution) {
        let mut graph = self.knowledge_graph.write().await;

        let state = graph
            .roadmap_states
            .entry(execution.roadmap_id.clone())
            .or_insert_with(|| RoadmapState {
                current_step: execution.step.clone(),
                completed_steps: Vec::new(),
                execution_count: 0,
                last_execution: chrono::Utc::now(),
            });

        if execution.success {
            state.completed_steps.push(execution.step.clone());
            state.current_step = execution.next_step.clone().unwrap_or_default();
        }

        state.execution_count += 1;
        state.last_execution = chrono::Utc::now();
    }

    pub async fn get_roadmap_insights(&self, roadmap_id: &str) -> Vec<RoadmapInsight> {
        let graph = self.knowledge_graph.read().await;
        graph.insights.get(roadmap_id).cloned().unwrap_or_default()
    }

    pub async fn export_insights(&self, roadmap_id: &str) -> Vec<LearningInsight> {
        let insights = self.get_roadmap_insights(roadmap_id).await;

        insights
            .into_iter()
            .map(|insight| {
                LearningInsight::new(
                    crate::modules::neural_learning_types::LearningDomain::RoadmapBlockchain,
                    format!("Roadmap {} step {}", insight.roadmap_id, insight.step),
                    format!("{:?}", insight.guidance),
                )
                .with_roadmap_context(RoadmapContext {
                    roadmap_id: insight.roadmap_id.clone(),
                    current_step: insight.step.clone(),
                    completed_steps: vec![],
                    pending_steps: vec![],
                    execution_metrics: HashMap::new(),
                    last_execution_result: None,
                })
                .with_tags(vec![
                    insight.roadmap_id.clone(),
                    insight.step.clone(),
                    "roadmap".to_string(),
                ])
            })
            .collect()
    }
}

impl RoadmapKnowledgeGraph {
    fn add_insight(
        &mut self,
        roadmap_id: &str,
        step: &str,
        guidance: &RoadmapGuidance,
        confidence: f64,
    ) {
        let insight = RoadmapInsight {
            id: uuid::Uuid::new_v4().to_string(),
            roadmap_id: roadmap_id.to_string(),
            step: step.to_string(),
            guidance: guidance.clone(),
            confidence,
            learned_at: chrono::Utc::now(),
        };

        self.insights
            .entry(roadmap_id.to_string())
            .or_insert_with(Vec::new)
            .push(insight);
    }
}

/// Ejecución de roadmap
#[derive(Debug, Clone)]
pub struct RoadmapExecution {
    pub roadmap_id: String,
    pub step: String,
    pub next_step: Option<String>,
    pub success: bool,
    pub duration_ms: u64,
    pub error_message: Option<String>,
    pub metadata: HashMap<String, String>,
}

#[derive(Debug, Default)]
struct ExecutionInsights {
    insights: Vec<Insight>,
    uncertainties: Vec<String>,
}

#[derive(Debug, Clone)]
struct Insight {
    #[allow(dead_code)]
    description: String,
    confidence: f64,
    guidance: RoadmapGuidance,
}

impl ExecutionInsights {
    fn add_insight(&mut self, insight: Insight) {
        self.insights.push(insight);
    }

    fn mark_uncertainty(&mut self, uncertainty: String) {
        self.uncertainties.push(uncertainty);
    }

    fn has_uncertainty(&self) -> bool {
        !self.uncertainties.is_empty()
    }

    fn apply_clarification(&mut self, _clarification: String) {
        // Fase 1: Placeholder
    }
}

// ============================================================================
// SECTION 4: CROSS-AGENT LEARNING (Cross-Domain Transfer)
// ============================================================================

/// Tipo de transferencia de aprendizaje
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransferType {
    SwarmToAutonomous,
    AutonomousToSwarm,
    BiologicalToCodeQuality,
    CodeQualityToBiological,
    PredictionToLearning,
    KnowledgeToCodeGen,
    BlockchainToDecision,
    AnyToKnowledgeGraph,
}

/// Registro de transferencia completada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferRecord {
    pub transfer_id: String,
    pub transfer_type: TransferType,
    pub from_agent: AgentType,
    pub to_agent: AgentType,
    pub insight_transferred: String,
    pub confidence: f64,
    pub was_applied: bool,
    pub improvement_delta: Option<f64>,
    pub transferred_at: DateTime<Utc>,
}

/// Insight extraído de un agente para transferir a otro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossAgentInsight {
    pub source_agent: AgentType,
    pub insight_type: InsightType,
    pub content: String,
    pub confidence: f64,
    pub applicable_to: Vec<AgentType>,
    pub tags: Vec<String>,
    pub metrics: HashMap<String, f64>,
}

/// Tipo de insight
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InsightType {
    ThresholdAdjustment {
        parameter: String,
        old_value: f64,
        new_value: f64,
    },
    SuccessPattern {
        domain: String,
        pattern: String,
    },
    ErrorResolution {
        error_type: String,
        resolution: String,
    },
    AnomalyPattern {
        anomaly_type: String,
        frequency: f64,
    },
    PredictionVerified {
        predicted: f64,
        actual: f64,
        accuracy: f64,
    },
    ConsensusOutcome {
        participants: u32,
        agreement_ratio: f64,
    },
}

/// Métricas de aprendizaje cruzado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossLearningMetrics {
    pub total_transfers: u64,
    pub successful_transfers: u64,
    pub avg_improvement_delta: f64,
    pub transfers_by_type: HashMap<String, u64>,
    pub most_valuable_source: Option<AgentType>,
    pub most_valuable_target: Option<AgentType>,
    pub last_transfer_at: Option<DateTime<Utc>>,
}

/// Motor de aprendizaje cruzado entre agentes
pub struct CrossAgentLearning {
    knowledge_graph: Arc<UniversalKnowledgeGraph>,
    transfer_history: Arc<RwLock<Vec<TransferRecord>>>,
    pending_insights: Arc<RwLock<Vec<CrossAgentInsight>>>,
    metrics: Arc<RwLock<CrossLearningMetrics>>,
    max_history: usize,
}

impl CrossAgentLearning {
    pub fn new(knowledge_graph: Arc<UniversalKnowledgeGraph>) -> Self {
        Self {
            knowledge_graph,
            transfer_history: Arc::new(RwLock::new(Vec::new())),
            pending_insights: Arc::new(RwLock::new(Vec::new())),
            metrics: Arc::new(RwLock::new(CrossLearningMetrics {
                total_transfers: 0,
                successful_transfers: 0,
                avg_improvement_delta: 0.0,
                transfers_by_type: HashMap::new(),
                most_valuable_source: None,
                most_valuable_target: None,
                last_transfer_at: None,
            })),
            max_history: 10_000,
        }
    }

    pub async fn process_captured_event(&self, event: &CapturedEvent) {
        match event.event_kind {
            CapturedEventKind::Decision => {
                self.extract_decision_insight(event).await;
            }
            CapturedEventKind::HealingExecuted => {
                self.extract_healing_insight(event).await;
            }
            CapturedEventKind::ConsensusReached => {
                self.extract_consensus_insight(event).await;
            }
            CapturedEventKind::PatternRecorded => {
                self.extract_pattern_insight(event).await;
            }
            CapturedEventKind::AnomalyDetected => {
                self.extract_anomaly_insight(event).await;
            }
            CapturedEventKind::PredictionMade => {
                self.extract_prediction_insight(event).await;
            }
            _ => {
                self.store_generic_knowledge(event).await;
            }
        }
    }

    pub async fn process_event_batch(&self, events: &[CapturedEvent]) {
        for event in events {
            self.process_captured_event(event).await;
        }
        info!(
            "[CrossAgentLearning] Processed batch of {} events",
            events.len()
        );
    }

    async fn extract_decision_insight(&self, event: &CapturedEvent) {
        let confidence = event
            .payload
            .get("confidence")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);

        if confidence > 0.8 {
            let insight = CrossAgentInsight {
                source_agent: event.agent_type,
                insight_type: InsightType::SuccessPattern {
                    domain: event.agent_type.category().to_string(),
                    pattern: event
                        .payload
                        .get("action_proposed")
                        .and_then(|v| v.as_str())
                        .unwrap_or("unknown")
                        .to_string(),
                },
                content: format!(
                    "High-confidence decision from {:?}: {}",
                    event.agent_type,
                    event
                        .payload
                        .get("action_proposed")
                        .and_then(|v| v.as_str())
                        .unwrap_or("N/A")
                ),
                confidence,
                applicable_to: self.find_applicable_agents(event.agent_type),
                tags: vec!["decision".to_string(), "high_confidence".to_string()],
                metrics: HashMap::from([("confidence".to_string(), confidence)]),
            };
            self.pending_insights.write().await.push(insight);
        }
    }

    async fn extract_healing_insight(&self, event: &CapturedEvent) {
        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::ErrorResolution {
                error_type: event
                    .payload
                    .get("failure_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
                resolution: event
                    .payload
                    .get("fix_applied")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
            },
            content: format!("Healing insight from {:?}", event.agent_type),
            confidence: 0.85,
            applicable_to: vec![
                AgentType::AutonomousCodeQuality,
                AgentType::BiologicalImmune,
                AgentType::SwarmCodeImprovement,
            ],
            tags: vec!["healing".to_string(), "auto_repair".to_string()],
            metrics: HashMap::new(),
        };

        let kg_node = KnowledgeNode {
            node_id: format!("healing-{}", event.event_id),
            category: KnowledgeCategory::ErrorResolution,
            title: format!("Healing: {:?}", event.agent_type),
            content: insight.content.clone(),
            source_agent: event.agent_type,
            confidence: insight.confidence,
            tags: insight.tags.clone(),
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_consensus_insight(&self, event: &CapturedEvent) {
        let participants = event
            .payload
            .get("participants")
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as u32;
        let agreement = event
            .payload
            .get("agreement_ratio")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.5);

        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::ConsensusOutcome {
                participants,
                agreement_ratio: agreement,
            },
            content: format!(
                "Consensus from {:?}: {} participants, {:.1}% agreement",
                event.agent_type,
                participants,
                agreement * 100.0
            ),
            confidence: agreement,
            applicable_to: vec![
                AgentType::BlockchainConsensus,
                AgentType::BiologicalSwarmConsensus,
                AgentType::SwarmOrchestrator,
            ],
            tags: vec!["consensus".to_string()],
            metrics: HashMap::from([
                ("participants".to_string(), participants as f64),
                ("agreement".to_string(), agreement),
            ]),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_pattern_insight(&self, event: &CapturedEvent) {
        let kg_node = KnowledgeNode {
            node_id: format!("pattern-{}", event.event_id),
            category: KnowledgeCategory::CodePattern,
            title: event
                .payload
                .get("pattern_name")
                .and_then(|v| v.as_str())
                .unwrap_or("Unknown Pattern")
                .to_string(),
            content: serde_json::to_string(&event.payload).unwrap_or_default(),
            source_agent: event.agent_type,
            confidence: 0.8,
            tags: vec![
                "pattern".to_string(),
                event.agent_type.category().to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
    }

    async fn extract_anomaly_insight(&self, event: &CapturedEvent) {
        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::AnomalyPattern {
                anomaly_type: event
                    .payload
                    .get("anomaly_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string(),
                frequency: event
                    .payload
                    .get("frequency")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0),
            },
            content: format!("Anomaly from {:?}", event.agent_type),
            confidence: 0.7,
            applicable_to: vec![
                AgentType::LearningEngine,
                AgentType::PredictionLearning,
                AgentType::BiologicalImmune,
            ],
            tags: vec!["anomaly".to_string()],
            metrics: HashMap::new(),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn extract_prediction_insight(&self, event: &CapturedEvent) {
        let predicted = event
            .payload
            .get("predicted")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let actual = event
            .payload
            .get("actual")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let accuracy = if predicted > 0.0 {
            1.0 - ((predicted - actual).abs() / predicted).min(1.0)
        } else {
            0.0
        };

        let insight = CrossAgentInsight {
            source_agent: event.agent_type,
            insight_type: InsightType::PredictionVerified {
                predicted,
                actual,
                accuracy,
            },
            content: format!(
                "Prediction verified: predicted={:.2}, actual={:.2}, accuracy={:.1}%",
                predicted,
                actual,
                accuracy * 100.0
            ),
            confidence: accuracy,
            applicable_to: vec![AgentType::PredictionLearning, AgentType::LearningEngine],
            tags: vec!["prediction".to_string(), "verification".to_string()],
            metrics: HashMap::from([
                ("predicted".to_string(), predicted),
                ("actual".to_string(), actual),
                ("accuracy".to_string(), accuracy),
            ]),
        };
        self.pending_insights.write().await.push(insight);
    }

    async fn store_generic_knowledge(&self, event: &CapturedEvent) {
        let kg_node = KnowledgeNode {
            node_id: format!("event-{}", event.event_id),
            category: KnowledgeCategory::DomainKnowledge,
            title: format!("{:?} from {:?}", event.event_kind, event.agent_type),
            content: serde_json::to_string(&event.payload).unwrap_or_default(),
            source_agent: event.agent_type,
            confidence: 0.5,
            tags: vec![event.agent_type.category().to_string()],
            related_files: Vec::new(),
            created_at: event.timestamp,
            last_accessed: event.timestamp,
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(kg_node).await;
    }

    pub async fn get_pending_insights_for(&self, agent_type: AgentType) -> Vec<CrossAgentInsight> {
        let insights = self.pending_insights.read().await;
        insights
            .iter()
            .filter(|i| i.applicable_to.contains(&agent_type))
            .cloned()
            .collect()
    }

    pub async fn record_transfer(
        &self,
        from_agent: AgentType,
        to_agent: AgentType,
        insight: &str,
        confidence: f64,
        improvement_delta: Option<f64>,
    ) {
        let record = TransferRecord {
            transfer_id: uuid::Uuid::new_v4().to_string(),
            transfer_type: self.infer_transfer_type(from_agent, to_agent),
            from_agent,
            to_agent,
            insight_transferred: insight.to_string(),
            confidence,
            was_applied: true,
            improvement_delta,
            transferred_at: Utc::now(),
        };

        let mut history = self.transfer_history.write().await;
        if history.len() >= self.max_history {
            history.drain(0..self.max_history / 10);
        }
        history.push(record);
        drop(history);

        let mut metrics = self.metrics.write().await;
        metrics.total_transfers += 1;
        metrics.successful_transfers += 1;
        metrics.last_transfer_at = Some(Utc::now());

        let type_key = format!("{:?}", self.infer_transfer_type(from_agent, to_agent));
        *metrics.transfers_by_type.entry(type_key).or_default() += 1;

        if let Some(delta) = improvement_delta {
            let n = metrics.successful_transfers as f64;
            metrics.avg_improvement_delta = (metrics.avg_improvement_delta * (n - 1.0) + delta) / n;
        }

        info!(
            "[CrossAgentLearning] Transfer recorded: {:?} → {:?} (confidence: {:.2})",
            from_agent, to_agent, confidence
        );
    }

    pub async fn get_metrics(&self) -> CrossLearningMetrics {
        self.metrics.read().await.clone()
    }

    pub async fn get_recent_transfers(&self, limit: usize) -> Vec<TransferRecord> {
        let history = self.transfer_history.read().await;
        history.iter().rev().take(limit).cloned().collect()
    }

    fn find_applicable_agents(&self, source: AgentType) -> Vec<AgentType> {
        match source.category() {
            "swarm" => vec![
                AgentType::LearningEngine,
                AgentType::PredictionLearning,
                AgentType::ExtraordinaryOrchestrator,
            ],
            "autonomous" => vec![
                AgentType::SwarmLearning,
                AgentType::PredictionLearning,
                AgentType::CodeGenerator,
            ],
            "biological" => vec![
                AgentType::AutonomousCodeQuality,
                AgentType::SwarmSecurity,
                AgentType::LearningEngine,
            ],
            "blockchain" => vec![
                AgentType::BiologicalSwarmConsensus,
                AgentType::SwarmOrchestrator,
                AgentType::PredictionLearning,
            ],
            "meta_system" => vec![
                AgentType::SwarmLearning,
                AgentType::AutonomousCodeQuality,
                AgentType::BiologicalImmune,
            ],
            _ => vec![AgentType::LearningEngine],
        }
    }

    fn infer_transfer_type(&self, from: AgentType, to: AgentType) -> TransferType {
        match (from.category(), to.category()) {
            ("swarm", "autonomous") => TransferType::SwarmToAutonomous,
            ("autonomous", "swarm") => TransferType::AutonomousToSwarm,
            ("biological", "autonomous") | ("biological", "meta_system") => {
                TransferType::BiologicalToCodeQuality
            }
            ("autonomous", "biological") | ("meta_system", "biological") => {
                TransferType::CodeQualityToBiological
            }
            ("meta_system", "meta_system") => TransferType::PredictionToLearning,
            ("blockchain", _) => TransferType::BlockchainToDecision,
            _ => TransferType::AnyToKnowledgeGraph,
        }
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::AgentHttpClient;
    use crate::modules::performance_metrics::{now_ms, CacheMetric, ExecutionMetrics, StepMetric};

    // Learning Engine Tests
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

    // Neural Learning Bridge Tests
    #[tokio::test]
    async fn test_bridge_creation() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = NeuralLearningBridge::new(http_client);
        assert!(bridge.health_check().await.is_ok());
    }

    // Roadmap Auto-Learner Tests
    #[tokio::test]
    async fn test_learner_creation() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = Arc::new(NeuralLearningBridge::new(http_client));
        let learner = RoadmapAutoLearner::new(bridge);
        assert!(learner.knowledge_graph.read().await.insights.is_empty());
    }

    #[tokio::test]
    async fn test_roadmap_state_update() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let bridge = Arc::new(NeuralLearningBridge::new(http_client));
        let learner = RoadmapAutoLearner::new(bridge);

        let execution = RoadmapExecution {
            roadmap_id: "test-roadmap".to_string(),
            step: "step1".to_string(),
            next_step: Some("step2".to_string()),
            success: true,
            duration_ms: 1000,
            error_message: None,
            metadata: HashMap::new(),
        };

        learner.update_roadmap_state(&execution).await;

        let graph = learner.knowledge_graph.read().await;
        let state = graph.roadmap_states.get("test-roadmap").unwrap();
        assert_eq!(state.current_step, "step2");
        assert!(state.completed_steps.contains(&"step1".to_string()));
    }

    // Cross-Agent Learning Tests
    #[tokio::test]
    async fn test_process_decision_event() {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let learning = CrossAgentLearning::new(kg);

        let event = CapturedEvent {
            event_id: "test-1".to_string(),
            agent_type: AgentType::SwarmCurfew,
            event_kind: CapturedEventKind::Decision,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "action_proposed": "block_access",
                "confidence": 0.95,
                "was_executed": true,
            }),
            correlation_id: None,
        };

        learning.process_captured_event(&event).await;

        let insights = learning
            .get_pending_insights_for(AgentType::LearningEngine)
            .await;
        assert!(!insights.is_empty());
    }

    #[tokio::test]
    async fn test_record_transfer() {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let learning = CrossAgentLearning::new(kg);

        learning
            .record_transfer(
                AgentType::SwarmLearning,
                AgentType::PredictionLearning,
                "threshold adjustment for curfew",
                0.9,
                Some(0.05),
            )
            .await;

        let metrics = learning.get_metrics().await;
        assert_eq!(metrics.total_transfers, 1);
        assert_eq!(metrics.successful_transfers, 1);
    }
}
