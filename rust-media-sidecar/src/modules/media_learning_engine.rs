//! Media Learning Engine — Sistema de aprendizaje avanzado para Media Sidecar
//!
//! Este módulo extiende el aprendizaje existente en rust-media-sidecar:
//! - Predictive assets learning
//! - Brand identity adaptation
//! - Quality checker learning
//! - Fusion engine optimization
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

/// Dominio de aprendizaje para Media
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum MediaLearningDomain {
    ImageGeneration,
    VideoGeneration,
    AdaptiveVideo,
    FusionDPG,
    FusionRDF,
    FusionEPS,
    FusionCAG,
    QualityChecking,
    BrandIdentity,
}

/// Evento de aprendizaje media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaLearningEvent {
    pub domain: MediaLearningDomain,
    pub task_id: String,
    pub prompt: String,
    pub execution_time_ms: u64,
    pub success: bool,
    pub quality_score: Option<f64>, // 0-100
    pub user_rating: Option<u8>,    // 1-5
    pub generation_params: Option<serde_json::Value>,
    pub co2_emissions_grams: Option<f64>,
    pub learned_at: DateTime<Utc>,
}

/// Métricas de aprendizaje media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaLearningMetrics {
    pub total_events: u64,
    pub success_rate: f64,
    pub avg_execution_time_ms: f64,
    pub avg_quality_score: f64,
    pub avg_user_rating: f64,
    pub total_co2_grams: f64,
    pub co2_efficiency_score: f64, // quality / co2
    pub last_update: DateTime<Utc>,
}

/// Configuración adaptativa aprendida
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveConfig {
    pub domain: MediaLearningDomain,
    pub optimal_quality: String,
    pub optimal_resolution: String,
    pub optimal_duration_secs: Option<u32>,
    pub confidence_threshold: f64,
    pub learned_at: DateTime<Utc>,
}

// ============================================================================
// MEDIA LEARNING ENGINE
// ============================================================================

/// Media Learning Engine - Motor de aprendizaje avanzado para Media
pub struct MediaLearningEngine {
    learning_history: Arc<RwLock<HashMap<MediaLearningDomain, Vec<MediaLearningEvent>>>>,
    metrics: Arc<RwLock<HashMap<MediaLearningDomain, MediaLearningMetrics>>>,
    adaptive_configs: Arc<RwLock<HashMap<MediaLearningDomain, AdaptiveConfig>>>,
    max_history_size: usize,
}

impl MediaLearningEngine {
    pub fn new() -> Self {
        MediaLearningEngine {
            learning_history: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            adaptive_configs: Arc::new(RwLock::new(HashMap::new())),
            max_history_size: 2000,
        }
    }

    /// Registrar un evento de aprendizaje
    pub async fn record_event(&self, event: MediaLearningEvent) {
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

        // Actualizar métricas (fuera del write lock: update_metrics/learn_adaptive_config
        // adquieren learning_history.read() — mantener el write lock aquí es
        // self-deadlock porque tokio::sync::RwLock no es reentrante)
        self.update_metrics(domain.clone()).await;

        // Aprender configuración adaptativa (cada 10 eventos; learn_adaptive_config
        // requiere >= 10 eventos en el dominio)
        if event_count >= 10 && event_count % 10 == 0 {
            self.learn_adaptive_config(domain.clone()).await;
        }

        debug!(
            domain = ?domain,
            success = event.success,
            "Media learning event recorded"
        );
    }

    /// Actualizar métricas para un dominio
    async fn update_metrics(&self, domain: MediaLearningDomain) {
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

            let user_ratings: Vec<u8> = events.iter().filter_map(|e| e.user_rating).collect();
            let avg_rating = if user_ratings.is_empty() {
                0.0
            } else {
                user_ratings.iter().map(|&r| r as f64).sum::<f64>() / user_ratings.len() as f64
            };

            let total_co2: f64 = events.iter().filter_map(|e| e.co2_emissions_grams).sum();
            let co2_efficiency = if total_co2 > 0.0 && avg_quality > 0.0 {
                avg_quality / total_co2
            } else {
                0.0
            };

            let metrics = MediaLearningMetrics {
                total_events: total,
                success_rate,
                avg_execution_time_ms: avg_time,
                avg_quality_score: avg_quality,
                avg_user_rating: avg_rating,
                total_co2_grams: total_co2,
                co2_efficiency_score: co2_efficiency,
                last_update: Utc::now(),
            };

            let mut metrics_store = self.metrics.write().await;
            metrics_store.insert(domain, metrics);
        }
    }

    /// Aprender configuración adaptativa óptima
    async fn learn_adaptive_config(&self, domain: MediaLearningDomain) {
        let history = self.learning_history.read().await;
        if let Some(events) = history.get(&domain) {
            if events.len() < 10 {
                return;
            }

            // Encontrar eventos con mejor balance calidad/tiempo
            let successful: Vec<_> = events
                .iter()
                .filter(|e| e.success && e.quality_score.is_some())
                .collect();

            if successful.is_empty() {
                return;
            }

            // Calcular score óptimo (quality / time)
            let best_event = successful.iter().max_by(|a, b| {
                let score_a = a.quality_score.unwrap_or(0.0) / (a.execution_time_ms as f64);
                let score_b = b.quality_score.unwrap_or(0.0) / (b.execution_time_ms as f64);
                score_a
                    .partial_cmp(&score_b)
                    .unwrap_or(std::cmp::Ordering::Equal)
            });

            if let Some(best) = best_event {
                let config = AdaptiveConfig {
                    domain: domain.clone(),
                    optimal_quality: "draft".to_string(), // Default, can be learned from params
                    optimal_resolution: "720p".to_string(),
                    optimal_duration_secs: Some(3),
                    confidence_threshold: 0.7,
                    learned_at: Utc::now(),
                };

                let mut configs = self.adaptive_configs.write().await;
                configs.insert(domain.clone(), config);

                info!(
                    domain = ?domain,
                    quality = best.quality_score,
                    time = best.execution_time_ms,
                    "Adaptive config learned"
                );
            }
        }
    }

    /// Obtener configuración adaptativa para un dominio
    pub async fn get_adaptive_config(
        &self,
        domain: &MediaLearningDomain,
    ) -> Option<AdaptiveConfig> {
        let configs = self.adaptive_configs.read().await;
        configs.get(domain).cloned()
    }

    /// Obtener métricas para un dominio
    pub async fn get_metrics(&self, domain: &MediaLearningDomain) -> Option<MediaLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.get(domain).cloned()
    }

    /// Obtener todas las métricas
    pub async fn get_all_metrics(&self) -> HashMap<MediaLearningDomain, MediaLearningMetrics> {
        let metrics = self.metrics.read().await;
        metrics.clone()
    }

    /// Sugerir optimizaciones de eficiencia
    pub async fn suggest_efficiency_optimizations(
        &self,
        domain: &MediaLearningDomain,
    ) -> Vec<String> {
        let mut suggestions = Vec::new();

        if let Some(metrics) = self.get_metrics(domain).await {
            if metrics.co2_efficiency_score < 0.5 {
                suggestions.push(format!(
                    "CO2 efficiency is {:.2} - consider optimizing generation parameters for {}",
                    metrics.co2_efficiency_score,
                    format!("{:?}", domain).to_lowercase()
                ));
            }

            if metrics.avg_execution_time_ms > 10000.0 {
                suggestions.push(format!(
                    "Average generation time is {:.1}ms - enable adaptive quality scaling for {}",
                    metrics.avg_execution_time_ms,
                    format!("{:?}", domain).to_lowercase()
                ));
            }

            if metrics.avg_user_rating < 3.5 {
                suggestions.push(format!(
                    "Average user rating is {:.1}/5 - review quality standards for {}",
                    metrics.avg_user_rating,
                    format!("{:?}", domain).to_lowercase()
                ));
            }
        }

        suggestions
    }
}

impl Default for MediaLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// BRIDGE INTEGRATION
// ============================================================================

/// Slug snake_case del dominio — usado por el bridge para task_type.
fn domain_slug(domain: &MediaLearningDomain) -> &'static str {
    match domain {
        MediaLearningDomain::ImageGeneration => "image_generation",
        MediaLearningDomain::VideoGeneration => "video_generation",
        MediaLearningDomain::AdaptiveVideo => "adaptive_video",
        MediaLearningDomain::FusionDPG => "fusion_dpg",
        MediaLearningDomain::FusionRDF => "fusion_rdf",
        MediaLearningDomain::FusionEPS => "fusion_eps",
        MediaLearningDomain::FusionCAG => "fusion_cag",
        MediaLearningDomain::QualityChecking => "quality_checking",
        MediaLearningDomain::BrandIdentity => "brand_identity",
    }
}

/// Bridge para conectar con Meta-Orchestrator de rust-sidecar (:8080)
///
/// :8080 NO expone `/api/v1/learning/sync/*` (esa ruta nunca existió —
/// el push original siempre devolvía 404). El sync cross-sidecar real
/// funciona al revés: el SidecarMesh de :8080 hace POST a
/// `/api/v1/media/learning/sync` (endpoint local de este sidecar), que
/// dispara `sync_with_sidecar`. El único ingest de learning que :8080
/// acepta es `POST /api/v1/learning/metrics`
/// (LearningMetricsPayload → AgentLearningEvent → CohesionBridge), así
/// que el push manda un evento agregado por dominio con ese contrato.
pub struct MediaLearningBridge {
    engine: Arc<MediaLearningEngine>,
    sidecar_url: String,
}

impl MediaLearningBridge {
    pub fn new(engine: Arc<MediaLearningEngine>) -> Self {
        let sidecar_url = std::env::var("RUST_SIDECAR_URL")
            .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());

        MediaLearningBridge {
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
                "modality": "media_generation",
                "success": m.success_rate >= 0.8,
                "agent_name": "media-sidecar",
                "agent_domain": "meta_system",
                "task_type": slug,
                "insight": format!(
                    "media {} aggregate: {} events, {:.1}% success, avg {:.0}ms, {:.1}g CO2",
                    slug, m.total_events, m.success_rate * 100.0,
                    m.avg_execution_time_ms, m.total_co2_grams
                ),
                "tags": ["media", slug],
            });

            match client.post(&url).json(&payload).send().await {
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
                warn!(failed, "Partial media learning sync");
            }
            info!(sent, "Media learning metrics synced with rust-sidecar");
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_media_event() {
        let engine = MediaLearningEngine::new();
        let event = MediaLearningEvent {
            domain: MediaLearningDomain::ImageGeneration,
            task_id: "test-1".to_string(),
            prompt: "test image".to_string(),
            execution_time_ms: 2000,
            success: true,
            quality_score: Some(90.0),
            user_rating: Some(5),
            generation_params: None,
            co2_emissions_grams: Some(5.2),
            learned_at: Utc::now(),
        };

        engine.record_event(event).await;

        let metrics = engine
            .get_metrics(&MediaLearningDomain::ImageGeneration)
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
    async fn test_adaptive_config_learning() {
        let engine = MediaLearningEngine::new();

        // Registrar suficientes eventos
        for i in 0..15 {
            let event = MediaLearningEvent {
                domain: MediaLearningDomain::VideoGeneration,
                task_id: format!("test-{}", i),
                prompt: "test video".to_string(),
                execution_time_ms: 5000 + (i * 100),
                success: true,
                quality_score: Some(80.0 + (i as f64)),
                user_rating: Some(4),
                generation_params: None,
                co2_emissions_grams: Some(10.0),
                learned_at: Utc::now(),
            };
            engine.record_event(event).await;
        }

        let config = engine
            .get_adaptive_config(&MediaLearningDomain::VideoGeneration)
            .await;
        assert!(config.is_some());
    }
}
