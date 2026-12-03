//! Autonomous Learning Engine — Sistema de aprendizaje avanzado para Autonomous Sidecar
//!
//! Este módulo extiende el aprendizaje básico en rust-autonomous-sidecar:
//! - Agent performance learning
//! - Task routing optimization
//! - Cross-agent pattern discovery
//! - Prediction integration for agent selection
//!
//! Integración con rust-prediction-sidecar para predicciones de rendimiento.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/// Dominio de aprendizaje para Autonomous
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum AutonomousLearningDomain {
    AgentExecution,
    TaskRouting,
    Planning,
    CodeGeneration,
    SecurityAudit,
    Testing,
    Documentation,
    AutoRepair,
}

/// Evento de aprendizaje autonomous
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomousLearningEvent {
    pub domain: AutonomousLearningDomain,
    pub agent_name: String,
    pub task_id: String,
    pub task_type: String,
    pub execution_time_ms: u64,
    pub success: bool,
    pub quality_score: Option<f64>, // 0-100
    pub was_routed_correctly: Option<bool>,
    pub prediction_accuracy: Option<f64>, // If prediction was used
    pub learned_at: DateTime<Utc>,
}

/// Métricas de aprendizaje autonomous
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomousLearningMetrics {
    pub total_events: u64,
    pub success_rate: f64,
    pub avg_execution_time_ms: f64,
    pub avg_quality_score: f64,
    pub routing_accuracy: f64,
    pub prediction_accuracy: f64,
    pub last_update: DateTime<Utc>,
}

/// Patrón de ejecución aprendido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPattern {
    pub task_type: String,
    pub best_agent: String,
    pub success_rate: f64,
    pub avg_time_ms: f64,
    pub confidence: f64,
    pub learned_at: DateTime<Utc>,
}

// ============================================================================
// AUTONOMOUS LEARNING ENGINE
// ============================================================================

/// Autonomous Learning Engine - Motor de aprendizaje avanzado para Autonomous
pub struct AutonomousLearningEngine {
    learning_history: Arc<RwLock<HashMap<AutonomousLearningDomain, Vec<AutonomousLearningEvent>>>>,
    metrics: Arc<RwLock<HashMap<AutonomousLearningDomain, AutonomousLearningMetrics>>>,
    execution_patterns: Arc<RwLock<HashMap<String, ExecutionPattern>>>,
    max_history_size: usize,
}

impl AutonomousLearningEngine {
    pub fn new() -> Self {
        AutonomousLearningEngine {
            learning_history: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            execution_patterns: Arc::new(RwLock::new(HashMap::new())),
            max_history_size: 5000,
        }
    }

    /// Registrar un evento de aprendizaje
    pub async fn record_event(&self, event: AutonomousLearningEvent) {
        let domain = event.domain.clone();
        let should_learn_patterns = {
            let mut history = self.learning_history.write().await;
            let domain_events = history.entry(domain.clone()).or_insert_with(Vec::new);
            domain_events.push(event.clone());

            // Mantener historial limitado
            if domain_events.len() > self.max_history_size {
                domain_events.remove(0);
            }
            domain_events.len() % 25 == 0
        };

        // Actualizar métricas (ahora write lock está liberado)
        self.update_metrics(domain.clone()).await;

        // Aprender patrones de ejecución
        if should_learn_patterns {
            self.learn_execution_patterns(domain.clone()).await;
        }

        debug!(
            domain = ?domain,
            agent = event.agent_name,
            success = event.success,
            "Autonomous learning event recorded"
        );
    }

    /// Actualizar métricas para un dominio
    async fn update_metrics(&self, domain: AutonomousLearningDomain) {
        let history = self.learning_history.read().await;
        if let Some(events) = history.get(&domain) {
            if events.is_empty() {
                return;
            }

            let total = events.len() as u64;
            let successful = events.iter().filter(|e| e.success).count() as f64;
            let success_rate = successful / total as f64;

            let avg_time: f64 = events.iter().map(|e| e.execution_time_ms as f64).sum::<f64>() / total as f64;

            let quality_scores: Vec<f64> = events.iter()
                .filter_map(|e| e.quality_score)
                .collect();
            let avg_quality = if quality_scores.is_empty() {
                0.0
            } else {
                quality_scores.iter().sum::<f64>() / quality_scores.len() as f64
            };

            let routing_correct: Vec<bool> = events.iter()
                .filter_map(|e| e.was_routed_correctly)
                .collect();
            let routing_accuracy = if routing_correct.is_empty() {
                0.0
            } else {
                routing_correct.iter().filter(|&&r| r).count() as f64 / routing_correct.len() as f64
            };

            let prediction_accuracies: Vec<f64> = events.iter()
                .filter_map(|e| e.prediction_accuracy)
                .collect();
            let prediction_accuracy = if prediction_accuracies.is_empty() {
                0.0
            } else {
                prediction_accuracies.iter().sum::<f64>() / prediction_accuracies.len() as f64
            };

            let metrics = AutonomousLearningMetrics {
                total_events: total,
                success_rate,
                avg_execution_time_ms: avg_time,
                avg_quality_score: avg_quality,
                routing_accuracy,
                prediction_accuracy,
                last_update: Utc::now(),
            };

            let mut metrics_store = self.metrics.write().await;
            metrics_store.insert(domain, metrics);
        }
    }

    /// Aprender patrones de ejecución óptimos
    async fn learn_execution_patterns(&self, domain: AutonomousLearningDomain) {
        let history = self.learning_history.read().await;
        if let Some(events) = history.get(&domain) {
            if events.len() < 20 {
                return;
            }

            // Agrupar por task_type
            let mut by_task_type: HashMap<String, Vec<&AutonomousLearningEvent>> = HashMap::new();
            for event in events {
                by_task_type
                    .entry(event.task_type.clone())
                    .or_default()
                    .push(event);
            }

            // Encontrar mejor agente para cada task_type
            for (task_type, task_events) in by_task_type {
                if task_events.len() < 5 {
                    continue;
                }

                let by_agent: HashMap<String, Vec<&AutonomousLearningEvent>> = task_events
                    .iter()
                    .fold(HashMap::new(), |mut acc, e| {
                        acc.entry(e.agent_name.clone())
                            .or_insert_with(Vec::new)
                            .push(e);
                        acc
                    });

                let best_agent = by_agent
                    .iter()
                    .max_by(|a, b| {
                        let score_a = a.1.iter().filter(|e| e.success).count() as f64 / a.1.len() as f64;
                        let score_b = b.1.iter().filter(|e| e.success).count() as f64 / b.1.len() as f64;
                        score_a.partial_cmp(&score_b).unwrap_or(std::cmp::Ordering::Equal)
                    });

                if let Some((agent_name, agent_events)) = best_agent {
                    let success_rate = agent_events.iter().filter(|e| e.success).count() as f64 / agent_events.len() as f64;
                    let avg_time = agent_events.iter().map(|e| e.execution_time_ms as f64).sum::<f64>() / agent_events.len() as f64;

                    let pattern = ExecutionPattern {
                        task_type: task_type.clone(),
                        best_agent: agent_name.clone(),
                        success_rate,
                        avg_time_ms: avg_time,
                        confidence: (agent_events.len() as f64 / 100.0).min(1.0),
                        learned_at: Utc::now(),
                    };

                    let mut patterns = self.execution_patterns.write().await;
                    patterns.insert(task_type.clone(), pattern);

                    info!(
                        task_type,
                        agent = agent_name,
                        success_rate,
                        "Execution pattern learned"
                    );
                }
            }
        }
    }

    /// Obtener mejor agente para un task_type basado en learning
    pub async fn get_best_agent_for_task(&self, task_type: &str) -> Option<String> {
        let patterns = self.execution_patterns.read().await;
        patterns.get(task_type).map(|p| p.best_agent.clone())
    }

    /// Obtener métricas para un dominio
    pub async fn get_metrics(&self, domain: &AutonomousLearningDomain) -> Option<AutonomousLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.get(domain).cloned()
    }

    /// Obtener todas las métricas
    pub async fn get_all_metrics(&self) -> HashMap<AutonomousLearningDomain, AutonomousLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.clone()
    }

    /// Obtener todos los patrones de ejecución
    pub async fn get_execution_patterns(&self) -> HashMap<String, ExecutionPattern> {
        let patterns = self.execution_patterns.read().await;
        patterns.clone()
    }
}

impl Default for AutonomousLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// PREDICTION BRIDGE
// ============================================================================

/// Detalle completo de una predicción de agent-performance — necesario
/// para cerrar el loop predict→execute→learn contra /predictions/feedback
/// (el score solo no alcanza: feedback necesita confidence y samples).
#[derive(Debug, Clone)]
pub struct AgentPerfPrediction {
    pub score: f64,
    pub confidence: f64,
    pub samples: u64,
    pub source: String,
}

/// Bridge para conectar con rust-prediction-sidecar
pub struct PredictionBridge {
    prediction_url: String,
    /// Cache TTL corto para predict_step_timing — bajo carga paralela
    /// esta llamada era ~1.5s por task (medido en stage_timings_ms).
    /// Las predicciones de timing no cambian en segundos: 60s de TTL
    /// elimina la query repetida sin perder frescura real.
    timing_cache: std::sync::Mutex<HashMap<String, (f64, f64, std::time::Instant)>>,
}

impl Default for PredictionBridge {
    fn default() -> Self {
        Self::new()
    }
}

impl PredictionBridge {
    /// SIDECAR_API_KEY del entorno (cargada vía dotenv desde .env raíz).
    /// El guard de :8087 exige `X-Sidecar-Key` en /api/v1/predictions/*;
    /// sin header los POST vuelven 401 silenciosos.
    fn api_key() -> Option<String> {
        std::env::var("SIDECAR_API_KEY")
            .ok()
            .filter(|k| !k.trim().is_empty())
    }

    pub fn new() -> Self {
        let prediction_url = std::env::var("RUST_PREDICTION_SIDECAR_URL")
            .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string());

        PredictionBridge {
            prediction_url,
            timing_cache: std::sync::Mutex::new(HashMap::new()),
        }
    }

    /// Solicitar predicción de rendimiento para un agente (solo score —
    /// wrapper de `predict_agent_performance_detail` para callers legacy).
    pub async fn predict_agent_performance(
        &self,
        agent_name: &str,
        task_type: &str,
    ) -> Result<f64, Box<dyn std::error::Error>> {
        Ok(self
            .predict_agent_performance_detail(agent_name, task_type)
            .await?
            .score)
    }

    /// Predicción completa: score + confidence + samples + source.
    /// `source == "prior_uninformed"` marca que no había métricas — el
    /// orchestrator puede decidir no reportar feedback sin base real.
    pub async fn predict_agent_performance_detail(
        &self,
        agent_name: &str,
        task_type: &str,
    ) -> Result<AgentPerfPrediction, Box<dyn std::error::Error>> {
        // Timeout obligatorio: este POST está en el hot-path de CADA
        // agent.execute — sin él un :8087 colgado bloquea agentes para
        // siempre (observado: missions paralelas sin un solo completion).
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .build()?;
        let url = format!("{}/api/v1/predictions/agent-performance", self.prediction_url);
        // Hot-path de cada agent.execute: ensure es ~1ms en caliente y
        // despierta :8087 si el power governor lo durmió.
        crate::power::ensure_url(&self.prediction_url).await;

        let mut req = client.post(&url).json(&serde_json::json!({
            "agent_name": agent_name,
            "task_type": task_type,
        }));
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;

        if response.status().is_success() {
            let result: serde_json::Value = response.json().await?;
            Ok(AgentPerfPrediction {
                score: result["predicted_performance"].as_f64().unwrap_or(0.5),
                confidence: result["confidence"].as_f64().unwrap_or(0.1),
                samples: result["samples"].as_u64().unwrap_or(0),
                source: result["source"].as_str().unwrap_or("unknown").to_string(),
            })
        } else {
            Err("Prediction request failed".into())
        }
    }

    /// Registra una ejecución real en :8087 (POST /agent-performance/record).
    /// Es el feedback half del loop predict→execute→learn: sin esto el
    /// predictor nunca aprende del rendimiento real de los agentes.
    /// Timeout corto — el feedback nunca debe bloquear la ejecución.
    pub async fn record_execution(
        &self,
        agent_name: &str,
        task_type: &str,
        success: bool,
        execution_time_ms: u64,
        task_id: Option<&str>,
        failure_kind: Option<&str>,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?;
        let url = format!("{}/api/v1/predictions/agent-performance/record", self.prediction_url);

        let mut body = serde_json::json!({
            "agent_name": agent_name,
            "task_type": task_type,
            "success": success,
            "execution_time_ms": execution_time_ms,
            "task_id": task_id.unwrap_or(""),
        });
        if let Some(kind) = failure_kind {
            body["failure_kind"] = serde_json::json!(kind);
        }
        let mut req = client.post(&url).json(&body);
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(format!("record failed: {}", response.status()).into())
        }
    }

    /// POST /api/v1/predictions/timing/record — alimenta el TimingPredictor
    /// de :8087 con duraciones REALES de ejecución de agentes.
    /// Antes solo self-play (:8080) registraba timings medidos; las
    /// ejecuciones reales del orchestrator no alimentaban step_stats —
    /// el predictor de duración quedaba con samples insuficientes.
    /// Timeout corto — nunca bloquea la ejecución.
    pub async fn record_timing(
        &self,
        step_name: &str,
        duration_ms: u64,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?;
        let url = format!("{}/api/v1/predictions/timing/record", self.prediction_url);

        let mut req = client.post(&url).json(&serde_json::json!({
            "step_name": step_name,
            "duration_ms": duration_ms,
        }));
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(format!("timing record failed: {}", response.status()).into())
        }
    }

    /// GET /api/v1/predictions/timing/predict — devuelve la predicción de
    /// duración para un step_name puntual (None si no hay stats aún).
    /// Se usa ANTES de ejecutar para conocer el costo estimado del task.
    pub async fn predict_step_timing(
        &self,
        step_name: &str,
    ) -> Result<Option<(f64, f64)>, Box<dyn std::error::Error>> {
        const TIMING_CACHE_TTL: std::time::Duration = std::time::Duration::from_secs(60);
        if let Ok(cache) = self.timing_cache.lock() {
            if let Some((ms, conf, at)) = cache.get(step_name) {
                if at.elapsed() < TIMING_CACHE_TTL {
                    return Ok(Some((*ms, *conf)));
                }
            }
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?;
        let url = format!("{}/api/v1/predictions/timing/predict", self.prediction_url);

        let mut req = client.get(&url);
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;
        if !response.status().is_success() {
            return Err(format!("timing predict failed: {}", response.status()).into());
        }
        let body: serde_json::Value = response.json().await?;

        // shape: {status, prediction:{step_predictions:[{step_name,
        // predicted_ms, confidence_percent}]}}
        let steps = body
            .pointer("/prediction/step_predictions")
            .and_then(|v| v.as_array());
        let Some(steps) = steps else {
            return Ok(None);
        };
        for s in steps {
            if s.get("step_name").and_then(|v| v.as_str()) == Some(step_name) {
                let ms = s.get("predicted_ms").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let conf = s
                    .get("confidence_percent")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
                if let Ok(mut cache) = self.timing_cache.lock() {
                    cache.insert(
                        step_name.to_string(),
                        (ms, conf, std::time::Instant::now()),
                    );
                }
                return Ok(Some((ms, conf)));
            }
        }
        Ok(None)
    }

    /// POST /api/v1/predictions/feedback con shape de timing (mismo que
    /// self-play): predicted/actual en horas + ms crudos en context.
    /// Cierra el loop predicción-de-duración → duración real por task_type.
    pub async fn record_timing_feedback(
        &self,
        prediction_id: &str,
        domain: &str,
        predicted_ms: f64,
        actual_ms: f64,
        confidence_pct: f64,
        context: serde_json::Value,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?;
        let url = format!("{}/api/v1/predictions/feedback", self.prediction_url);

        let mut req = client.post(&url).json(&serde_json::json!({
            "prediction_id": prediction_id,
            "domain": domain,
            "predicted_time_hours": predicted_ms / 3_600_000.0,
            "actual_time_hours": actual_ms / 3_600_000.0,
            "confidence_pct": confidence_pct,
            "context": context,
        }));
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(format!("timing feedback failed: {}", response.status()).into())
        }
    }

    /// POST /api/v1/predictions/feedback — ground truth SFT del par
    /// predicción→outcome real (prediction_feedback.jsonl en :8087).
    ///
    /// A diferencia de `record_execution` (métricas en memoria para routing),
    /// esto persiste el outcome como ejemplo de entrenamiento y retroalimenta
    /// el learning engine del prediction sidecar. Dedup por prediction_id:
    /// el primer outcome gana — por eso el caller debe generar un id único
    /// por ejecución (p.ej. `agentperf:{agent}:{task_type}:{task_id}`).
    ///
    /// Timeout corto — el feedback nunca debe bloquear la ejecución.
    #[allow(clippy::too_many_arguments)]
    pub async fn record_feedback(
        &self,
        prediction_id: &str,
        domain: &str,
        predicted_impact: f64,
        actual_impact: f64,
        was_successful: bool,
        confidence_pct: f64,
        context: serde_json::Value,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?;
        let url = format!("{}/api/v1/predictions/feedback", self.prediction_url);

        let mut req = client.post(&url).json(&serde_json::json!({
            "prediction_id": prediction_id,
            "domain": domain,
            "predicted_impact": predicted_impact,
            "actual_impact": actual_impact,
            "was_successful": was_successful,
            "confidence_pct": confidence_pct,
            "context": context,
        }));
        if let Some(key) = Self::api_key() {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req.send().await?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(format!("feedback failed: {}", response.status()).into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_autonomous_event() {
        let engine = AutonomousLearningEngine::new();
        let event = AutonomousLearningEvent {
            domain: AutonomousLearningDomain::AgentExecution,
            agent_name: "SecurityAgent".to_string(),
            task_id: "test-1".to_string(),
            task_type: "security audit".to_string(),
            execution_time_ms: 1500,
            success: true,
            quality_score: Some(92.0),
            was_routed_correctly: Some(true),
            prediction_accuracy: Some(0.85),
            learned_at: Utc::now(),
        };

        engine.record_event(event).await;

        let metrics = engine.get_metrics(&AutonomousLearningDomain::AgentExecution).await;
        assert!(metrics.is_some());
        assert_eq!(metrics.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").total_events, 1);
    }

    #[tokio::test]
    async fn test_execution_pattern_learning() {
        let engine = AutonomousLearningEngine::new();

        // Registrar eventos suficientes
        for i in 0..30 {
            let event = AutonomousLearningEvent {
                domain: AutonomousLearningDomain::SecurityAudit,
                agent_name: if i % 2 == 0 { "SecurityAgent" } else { "InsightsAgent" }.to_string(),
                task_id: format!("test-{}", i),
                task_type: "security audit".to_string(),
                execution_time_ms: 1000,
                success: i % 2 == 0, // SecurityAgent tiene mejor success rate
                quality_score: Some(90.0),
                was_routed_correctly: Some(true),
                prediction_accuracy: None,
                learned_at: Utc::now(),
            };
            engine.record_event(event).await;
        }

        let best_agent = engine.get_best_agent_for_task("security audit").await;
        assert!(best_agent.is_some());
        assert_eq!(best_agent.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"), "SecurityAgent");
    }
}
