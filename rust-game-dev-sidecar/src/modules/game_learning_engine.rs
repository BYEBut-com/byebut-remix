//! Game Learning Engine — Sistema de aprendizaje para Game Dev Sidecar
//!
//! Este módulo implementa learning para:
//! - Asset generation patterns
//! - Character consistency models
//! - Code translation efficiency
//! - Game design optimization
//!
//! Integración con Meta-Orchestrator de rust-sidecar para cross-agent learning.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/// Dominio de aprendizaje para Game Dev
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum GameLearningDomain {
    AssetGeneration,
    CharacterConsistency,
    CodeTranslation,
    GameDesign,
    RenderOptimization,
}

/// Evento de aprendizaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLearningEvent {
    pub domain: GameLearningDomain,
    pub task_id: String,
    /// Resumen del task (prompt truncado) — se usa como query del battery SFT.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    pub execution_time_ms: u64,
    pub success: bool,
    pub quality_score: Option<f64>, // 0-100
    pub user_feedback: Option<String>,
    pub learned_at: DateTime<Utc>,
}

/// Métricas de aprendizaje por dominio
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLearningMetrics {
    pub total_events: u64,
    pub success_rate: f64,
    pub avg_execution_time_ms: f64,
    pub avg_quality_score: f64,
    pub last_update: DateTime<Utc>,
}

/// Insight de aprendizaje (patrón descubierto)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLearningInsight {
    pub domain: GameLearningDomain,
    pub pattern: String,
    pub confidence: f64,            // 0-1
    pub improvement_potential: f64, // 0-1
    pub discovered_at: DateTime<Utc>,
}

// ============================================================================
// GAME LEARNING ENGINE
// ============================================================================

/// Game Learning Engine - Motor de aprendizaje para Game Dev
pub struct GameLearningEngine {
    learning_history: Arc<RwLock<HashMap<GameLearningDomain, Vec<GameLearningEvent>>>>,
    metrics: Arc<RwLock<HashMap<GameLearningDomain, GameLearningMetrics>>>,
    insights: Arc<RwLock<Vec<GameLearningInsight>>>,
    max_history_size: usize,
}

impl GameLearningEngine {
    pub fn new() -> Self {
        GameLearningEngine {
            learning_history: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            insights: Arc::new(RwLock::new(Vec::new())),
            max_history_size: 1000,
        }
    }

    /// Registrar un evento de aprendizaje
    pub async fn record_event(&self, event: GameLearningEvent) {
        let domain = event.domain.clone();
        let event_count = {
            let mut history = self.learning_history.write().await;
            let domain_events = history.entry(domain.clone()).or_insert_with(Vec::new);
            domain_events.push(event.clone());

            // Mantener historial limitado
            if domain_events.len() > self.max_history_size {
                domain_events.remove(0);
            }
            domain_events.len()
        };

        // Actualizar métricas (fuera del write lock: update_metrics/detect_patterns
        // adquieren learning_history.read() — mantener el write lock aquí es
        // self-deadlock porque tokio::sync::RwLock no es reentrante)
        self.update_metrics(domain.clone()).await;

        // Detectar patrones periódicamente
        if event_count % 50 == 0 {
            self.detect_patterns(domain.clone()).await;
        }

        // Persistir en el battery canónico (self_generated/game_dev_learning.jsonl)
        // para que el flywheel de fine-tuning lo vea. Best-effort: un fallo de
        // filesystem no debe romper el endpoint. Desactivable con
        // BYEBUT_GAME_DEV_BATTERY=off.
        #[cfg(not(test))]
        if std::env::var("BYEBUT_GAME_DEV_BATTERY").as_deref() != Ok("off") {
            persist_to_battery(&event);
        }

        debug!(
            domain = ?domain,
            success = event.success,
            "Game learning event recorded"
        );
    }

    /// Actualizar métricas para un dominio
    async fn update_metrics(&self, domain: GameLearningDomain) {
        let history = self.learning_history.read().await;
        if let Some(events) = history.get(&domain) {
            if events.is_empty() {
                return;
            }

            let total = events.len() as u64;
            let successful = events.iter().filter(|e| e.success).count() as f64;
            let success_rate = successful / total as f64;

            let avg_time: f64 = events
                .iter()
                .map(|e| e.execution_time_ms as f64)
                .sum::<f64>()
                / total as f64;

            let quality_scores: Vec<f64> = events.iter().filter_map(|e| e.quality_score).collect();
            let avg_quality = if quality_scores.is_empty() {
                0.0
            } else {
                quality_scores.iter().sum::<f64>() / quality_scores.len() as f64
            };

            let metrics = GameLearningMetrics {
                total_events: total,
                success_rate,
                avg_execution_time_ms: avg_time,
                avg_quality_score: avg_quality,
                last_update: Utc::now(),
            };

            let mut metrics_store = self.metrics.write().await;
            metrics_store.insert(domain, metrics);
        }
    }

    /// Detectar patrones en los datos de aprendizaje
    async fn detect_patterns(&self, domain: GameLearningDomain) {
        let history = self.learning_history.read().await;
        if let Some(events) = history.get(&domain) {
            if events.len() < 10 {
                return;
            }

            // Detectar mejoras en tiempo de ejecución
            let recent: Vec<_> = events.iter().rev().take(20).collect();
            let older: Vec<_> = events.iter().take(20).collect();

            let recent_avg: f64 = recent
                .iter()
                .map(|e| e.execution_time_ms as f64)
                .sum::<f64>()
                / recent.len() as f64;
            let older_avg: f64 = older
                .iter()
                .map(|e| e.execution_time_ms as f64)
                .sum::<f64>()
                / older.len() as f64;

            if recent_avg < older_avg * 0.8 {
                // 20% improvement
                let insight = GameLearningInsight {
                    domain: domain.clone(),
                    pattern: format!(
                        "Execution time improved from {:.1}ms to {:.1}ms",
                        older_avg, recent_avg
                    ),
                    confidence: 0.8,
                    improvement_potential: 0.3,
                    discovered_at: Utc::now(),
                };

                let mut insights = self.insights.write().await;
                insights.push(insight);
                info!(
                    domain = ?domain,
                    improvement = (older_avg - recent_avg) / older_avg,
                    "Performance improvement detected"
                );
            }
        }
    }

    /// Obtener métricas para un dominio
    pub async fn get_metrics(&self, domain: &GameLearningDomain) -> Option<GameLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.get(domain).cloned()
    }

    /// Obtener todas las métricas
    pub async fn get_all_metrics(&self) -> HashMap<GameLearningDomain, GameLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.clone()
    }

    /// Obtener insights
    pub async fn get_insights(&self) -> Vec<GameLearningInsight> {
        let insights = self.insights.read().await;
        insights.clone()
    }

    /// Sugerir optimizaciones basadas en learning
    pub async fn suggest_optimizations(&self, domain: &GameLearningDomain) -> Vec<String> {
        let mut suggestions = Vec::new();

        if let Some(metrics) = self.get_metrics(domain).await {
            if metrics.success_rate < 0.8 {
                suggestions.push(format!(
                    "Success rate is {:.1}% - review error patterns in {}",
                    metrics.success_rate * 100.0,
                    format!("{:?}", domain).to_lowercase()
                ));
            }

            if metrics.avg_execution_time_ms > 5000.0 {
                suggestions.push(format!(
                    "Average execution time is {:.1}ms - consider caching or optimization for {}",
                    metrics.avg_execution_time_ms,
                    format!("{:?}", domain).to_lowercase()
                ));
            }

            if metrics.avg_quality_score < 70.0 {
                suggestions.push(format!(
                    "Average quality score is {:.1} - improve generation parameters for {}",
                    metrics.avg_quality_score,
                    format!("{:?}", domain).to_lowercase()
                ));
            }
        }

        suggestions
    }
}

impl Default for GameLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Slug snake_case del dominio — compartido por el bridge y el battery.
fn domain_slug(domain: &GameLearningDomain) -> &'static str {
    match domain {
        GameLearningDomain::AssetGeneration => "asset_generation",
        GameLearningDomain::CharacterConsistency => "character_consistency",
        GameLearningDomain::CodeTranslation => "code_translation",
        GameLearningDomain::GameDesign => "game_design",
        GameLearningDomain::RenderOptimization => "render_optimization",
    }
}

/// Persiste el evento como ejemplo SFT en el battery canónico.
/// Dominio: `gamedev:<domain>`; dedup por task_id; confidence = quality/100.
#[cfg(not(test))]
fn persist_to_battery(event: &GameLearningEvent) {
    use rust_shared_modules::learning::battery::{BatteryEntry, BatteryRecorder};

    let domain_slug = domain_slug(&event.domain);

    let query = event
        .summary
        .clone()
        .unwrap_or_else(|| format!("game-dev task {}", event.task_id));
    let query = if query.trim().len() < 10 {
        format!("{} ({})", query, event.task_id)
    } else {
        query
    };

    let mut entry = BatteryEntry::new(
        "game_dev_learning",
        &format!("gamedev:{}", domain_slug),
        &query,
        serde_json::json!({
            "task_id": event.task_id,
            "domain": domain_slug,
            "success": event.success,
            "execution_time_ms": event.execution_time_ms,
            "quality_score": event.quality_score,
        }),
    );
    entry.confidence = event.quality_score.unwrap_or(40.0) / 100.0;
    entry.source = "agent:game-dev-sidecar".to_string();
    entry.dedup_key = Some(event.task_id.clone());
    entry.metadata = serde_json::json!({
        "type": "game_dev_learning_event",
        "learned_at": event.learned_at.to_rfc3339(),
    });

    match BatteryRecorder::new().record(&entry) {
        Ok(outcome) if !outcome.deduplicated => {
            debug!(file = %outcome.file, "Game learning event persisted to battery");
        }
        Ok(_) => {}
        Err(e) => warn!("Battery persist failed (non-fatal): {}", e),
    }
}

// ============================================================================
// BRIDGE INTEGRATION
// ============================================================================

/// Bridge para conectar con Meta-Orchestrator de rust-sidecar (:8080)
///
/// :8080 NO expone `/api/v1/learning/sync/*` ni `/api/v1/learning/insights/*`
/// (esas rutas nunca existieron — el push original siempre devolvía 404).
/// El sync cross-sidecar real funciona al revés: el SidecarMesh de :8080
/// hace POST a `/api/v1/game-dev/learning/sync` (endpoint local de este
/// sidecar), que dispara `sync_with_sidecar`, y los eventos ya persisten
/// al battery canónico desde `record_event`. El único ingest de learning
/// que :8080 acepta es `POST /api/v1/learning/metrics`
/// (LearningMetricsPayload → AgentLearningEvent → CohesionBridge), así que
/// el push manda un evento agregado por dominio con ese contrato. No hay
/// endpoint de insights en :8080 — `receive_insights` se eliminó (era
/// código muerto: ningún caller).
pub struct GameLearningBridge {
    engine: Arc<GameLearningEngine>,
    sidecar_url: String,
}

impl GameLearningBridge {
    pub fn new(engine: Arc<GameLearningEngine>) -> Self {
        let sidecar_url = std::env::var("RUST_SIDECAR_URL")
            .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());

        GameLearningBridge {
            engine,
            sidecar_url,
        }
    }

    /// Sincronizar métricas agregadas con rust-sidecar (:8080).
    ///
    /// Un POST por dominio a `/api/v1/learning/metrics` — el contrato
    /// real de ingest de learning del monolito.
    pub async fn sync_with_sidecar(&self) -> Result<(), Box<dyn std::error::Error>> {
        let all_metrics = self.engine.get_all_metrics().await;
        if all_metrics.is_empty() {
            return Ok(());
        }

        rust_shared_modules::power::ensure_url(&self.sidecar_url).await;
        let client = reqwest::Client::new();
        let url = format!("{}/api/v1/learning/metrics", self.sidecar_url);

        let mut sent = 0usize;
        let mut failed = 0usize;
        for (domain, m) in &all_metrics {
            let slug = domain_slug(domain);
            let payload = serde_json::json!({
                "latency": m.avg_execution_time_ms,
                "confidence": (m.avg_quality_score / 100.0).clamp(0.0, 1.0),
                "domain": "performance",
                "modality": "game_dev",
                "success": m.success_rate >= 0.8,
                "agent_name": "game-dev-sidecar",
                "agent_domain": "meta_system",
                "task_type": slug,
                "insight": format!(
                    "game-dev {} aggregate: {} events, {:.1}% success, avg {:.0}ms",
                    slug, m.total_events, m.success_rate * 100.0, m.avg_execution_time_ms
                ),
                "tags": ["game_dev", slug],
            });

            let mut req = client.post(&url).json(&payload);
            if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
                req = req.header("x-sidecar-key", key);
            }
            let req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", "/api/v1/learning/metrics");
            match req.send().await {
                Ok(resp) if resp.status().is_success() => sent += 1,
                Ok(resp) => {
                    failed += 1;
                    warn!("Failed to sync {} metrics: {}", slug, resp.status());
                }
                Err(e) => {
                    failed += 1;
                    warn!("Sync {} metrics request failed: {}", slug, e);
                }
            }
        }

        if sent == 0 {
            Err("Sync failed: no domain metrics accepted".into())
        } else {
            if failed > 0 {
                warn!(failed, "Partial game learning sync");
            }
            info!(sent, "Game learning metrics synced with rust-sidecar");
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_event() {
        let engine = GameLearningEngine::new();
        let event = GameLearningEvent {
            domain: GameLearningDomain::AssetGeneration,
            task_id: "test-1".to_string(),
            summary: None,
            execution_time_ms: 100,
            success: true,
            quality_score: Some(85.0),
            user_feedback: None,
            learned_at: Utc::now(),
        };

        engine.record_event(event).await;

        let metrics = engine
            .get_metrics(&GameLearningDomain::AssetGeneration)
            .await;
        assert!(metrics.is_some());
        assert_eq!(
            metrics
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .total_events,
            1
        );
    }

    #[tokio::test]
    async fn test_suggest_optimizations() {
        let engine = GameLearningEngine::new();

        // Registrar eventos con baja tasa de éxito
        for i in 0..10 {
            let event = GameLearningEvent {
                domain: GameLearningDomain::CodeTranslation,
                task_id: format!("test-{}", i),
                summary: None,
                execution_time_ms: 6000,
                success: i < 5, // 50% success rate
                quality_score: Some(60.0),
                user_feedback: None,
                learned_at: Utc::now(),
            };
            engine.record_event(event).await;
        }

        let suggestions = engine
            .suggest_optimizations(&GameLearningDomain::CodeTranslation)
            .await;
        assert!(!suggestions.is_empty());
    }
}
