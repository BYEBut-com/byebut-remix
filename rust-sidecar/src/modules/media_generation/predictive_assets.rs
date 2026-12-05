//! Predictive Asset Engine (PAP)
//!
//! Sistema de generación predictiva de assets media.
//! - Learning de patrones de uso por dominio
//! - Generación especulativa (pre-generar antes de que usuario los solicite)
//! - Cache warming strategy
//! - Cost prediction engine

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AssetType {
    Logo,
    Hero,
    Icon,
    Thumbnail,
    Audio,
    Video,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsagePattern {
    pub domain: String,
    pub asset_type: AssetType,
    pub frequency: f64, // 0.0 - 1.0
    pub last_used: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionConfig {
    pub pre_generation_threshold: f64,
    pub cache_warm_size: usize,
}

impl Default for PredictionConfig {
    fn default() -> Self {
        Self {
            pre_generation_threshold: 0.7,
            cache_warm_size: 10,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostPrediction {
    pub estimated_tokens: u32,
    pub estimated_cost_usd: f64,
    pub estimated_time_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictedAsset {
    pub asset_type: AssetType,
    pub priority: f64,
    pub prompt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppBlueprint {
    pub name: String,
    pub description: String,
    pub domain: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationRequest {
    pub asset_type: AssetType,
    pub quality: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub duration_secs: Option<u32>,
}

// ============================================================================
// PREDICTIVE ASSET ENGINE
// ============================================================================

pub struct PredictiveAssetEngine {
    patterns: Arc<RwLock<HashMap<String, Vec<UsagePattern>>>>,
    config: PredictionConfig,
}

impl PredictiveAssetEngine {
    pub fn new(config: PredictionConfig) -> Self {
        Self {
            patterns: Arc::new(RwLock::new(HashMap::new())),
            config,
        }
    }

    /// Registra uso de un asset y actualiza frecuencia con media móvil exponencial
    pub async fn record_usage(&self, domain: &str, asset_type: AssetType) {
        let mut patterns = self.patterns.write().await;
        let domain_patterns = patterns.entry(domain.to_string()).or_insert_with(Vec::new);

        let now = Utc::now();
        let alpha = 0.1; // Factor de suavizado

        if let Some(pattern) = domain_patterns
            .iter_mut()
            .find(|p| p.asset_type == asset_type)
        {
            // Actualizar frecuencia con media móvil exponencial
            pattern.frequency = alpha * 1.0 + (1.0 - alpha) * pattern.frequency;
            pattern.last_used = now;
        } else {
            domain_patterns.push(UsagePattern {
                domain: domain.to_string(),
                asset_type: asset_type.clone(),
                frequency: 1.0,
                last_used: now,
            });
        }

        info!(
            "[PredictiveAssetEngine] Recorded usage: domain={}, asset_type={:?}",
            domain, asset_type
        );
    }

    /// Obtiene patrones de uso por dominio
    pub async fn get_patterns(&self, domain: &str) -> Vec<UsagePattern> {
        let patterns = self.patterns.read().await;
        patterns.get(domain).cloned().unwrap_or_default()
    }

    /// Predice qué assets se necesitarán basado en reglas de dominio + patrones aprendidos
    pub async fn predict_needed_assets(&self, blueprint: &AppBlueprint) -> Vec<PredictedAsset> {
        let mut predicted = Vec::new();

        // Reglas de dominio (hardcoded knowledge)
        let domain_rules = self.get_domain_rules(&blueprint.domain);

        for (asset_type, base_priority) in domain_rules {
            // Combinar con patrones aprendidos
            let patterns = self.get_patterns(&blueprint.domain).await;
            let learned_priority = patterns
                .iter()
                .find(|p| p.asset_type == asset_type)
                .map(|p| p.frequency)
                // Sin datos de uso previos se confía plenamente en la regla
                // de dominio; si no, 0.7*base nunca supera el threshold 0.7.
                .unwrap_or(base_priority);

            // Combinar reglas + aprendizaje (70% reglas, 30% aprendizaje)
            let combined_priority = 0.7 * base_priority + 0.3 * learned_priority;

            if combined_priority >= self.config.pre_generation_threshold {
                let prompt = self.generate_prompt(&blueprint, &asset_type);
                predicted.push(PredictedAsset {
                    asset_type,
                    priority: combined_priority,
                    prompt,
                });
            }
        }

        // Ordenar por prioridad descendente
        predicted.sort_by(|a, b| {
            b.priority
                .partial_cmp(&a.priority)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        info!(
            "[PredictiveAssetEngine] Predicted {} assets for domain={}",
            predicted.len(),
            blueprint.domain
        );

        predicted
    }

    /// Genera assets especulativamente (con control de concurrencia)
    pub async fn pre_generate(&self, predicted: Vec<PredictedAsset>) -> usize {
        use tokio::sync::Semaphore;
        use tokio::task::JoinSet;

        let semaphore = Arc::new(Semaphore::new(5)); // Máx 5 generaciones en paralelo
        let mut join_set = JoinSet::new();

        for asset in predicted.iter().take(self.config.cache_warm_size) {
            let semaphore = semaphore.clone();
            let asset = asset.clone();

            join_set.spawn(async move {
                let _permit = semaphore.acquire().await.expect("semaphore closed");
                // Aquí se llamaría al generador real de media
                info!(
                    "[PredictiveAssetEngine] Pre-generating: type={:?}, prompt={}",
                    asset.asset_type, asset.prompt
                );
                true
            });
        }

        let mut count = 0;
        while let Some(result) = join_set.join_next().await {
            if result.unwrap_or(false) {
                count += 1;
            }
        }

        info!("[PredictiveAssetEngine] Pre-generated {} assets", count);
        count
    }

    /// Estima costo de generación
    pub fn estimate_cost(&self, request: &GenerationRequest) -> CostPrediction {
        let base_tokens = match request.asset_type {
            AssetType::Logo => 500,
            AssetType::Hero => 1000,
            AssetType::Icon => 300,
            AssetType::Thumbnail => 800,
            AssetType::Audio => 2000,
            AssetType::Video => 5000,
        };

        // Multiplicadores por calidad
        let quality_multiplier = match request.quality.as_deref() {
            Some("cinematic") => 2.0,
            Some("standard") => 1.0,
            Some("draft") => 0.5,
            _ => 1.0,
        };

        // Multiplicadores por dimensiones
        let size_multiplier = match (request.width, request.height) {
            (Some(w), Some(h)) if w >= 2048 || h >= 2048 => 2.0,
            (Some(w), Some(h)) if w >= 1024 || h >= 1024 => 1.5,
            _ => 1.0,
        };

        // Multiplicador por duración (audio/video)
        let duration_multiplier = match request.duration_secs {
            Some(d) if d > 10 => 2.0,
            Some(d) if d > 5 => 1.5,
            _ => 1.0,
        };

        let estimated_tokens =
            (base_tokens as f64 * quality_multiplier * size_multiplier * duration_multiplier)
                as u32;
        let estimated_cost_usd = (estimated_tokens as f64 / 1000.0) * 0.0001; // $0.0001 por 1K tokens
        let estimated_time_ms = estimated_tokens as u64 * 2; // ~2ms por token

        CostPrediction {
            estimated_tokens,
            estimated_cost_usd,
            estimated_time_ms,
        }
    }

    /// Obtiene estadísticas de uso
    pub async fn get_usage_stats(&self) -> HashMap<String, usize> {
        let patterns = self.patterns.read().await;
        patterns
            .iter()
            .map(|(domain, domain_patterns)| (domain.clone(), domain_patterns.len()))
            .collect()
    }

    /// Limpia patrones antiguos (no usados en > 30 días)
    pub async fn cleanup_old_patterns(&self) {
        let cutoff = Utc::now() - chrono::Duration::days(30);
        let mut patterns = self.patterns.write().await;

        for domain_patterns in patterns.values_mut() {
            domain_patterns.retain(|p| p.last_used > cutoff);
        }

        info!("[PredictiveAssetEngine] Cleaned up old patterns");
    }

    // Helper: Reglas de dominio hardcoded
    fn get_domain_rules(&self, domain: &str) -> Vec<(AssetType, f64)> {
        match domain.to_lowercase().as_str() {
            "fitness" | "health" | "wellness" => vec![
                (AssetType::Hero, 0.95),
                (AssetType::Logo, 0.85),
                (AssetType::Icon, 0.75),
            ],
            "finance" | "banking" | "fintech" => vec![
                (AssetType::Logo, 0.95),
                (AssetType::Hero, 0.80),
                (AssetType::Icon, 0.75),
            ],
            "gaming" | "entertainment" => vec![
                (AssetType::Hero, 0.95),
                (AssetType::Audio, 0.90),
                (AssetType::Video, 0.85),
            ],
            "ecommerce" | "retail" | "shopping" => vec![
                (AssetType::Hero, 0.90),
                (AssetType::Logo, 0.85),
                (AssetType::Thumbnail, 0.80),
            ],
            "education" | "learning" | "courses" => vec![
                (AssetType::Hero, 0.90),
                (AssetType::Logo, 0.85),
                (AssetType::Icon, 0.75),
            ],
            "social" | "community" | "networking" => vec![
                (AssetType::Logo, 0.90),
                (AssetType::Hero, 0.85),
                (AssetType::Icon, 0.80),
            ],
            _ => vec![(AssetType::Logo, 0.90), (AssetType::Hero, 0.85)],
        }
    }

    // Helper: Genera prompt basado en tipo de asset
    fn generate_prompt(&self, blueprint: &AppBlueprint, asset_type: &AssetType) -> String {
        match asset_type {
            AssetType::Logo => format!("minimalist logo for {}", blueprint.name),
            AssetType::Hero => format!("hero image for {}", blueprint.description),
            AssetType::Icon => format!("app icon for {}", blueprint.name),
            AssetType::Thumbnail => format!("thumbnail for {}", blueprint.description),
            AssetType::Audio => format!("background music for {}", blueprint.domain),
            AssetType::Video => format!("intro video for {}", blueprint.name),
        }
    }
}

impl Default for PredictiveAssetEngine {
    fn default() -> Self {
        Self::new(PredictionConfig::default())
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_usage() {
        let engine = PredictiveAssetEngine::default();
        engine.record_usage("fitness", AssetType::Hero).await;

        let patterns = engine.get_patterns("fitness").await;
        assert_eq!(patterns.len(), 1);
        assert_eq!(patterns[0].asset_type, AssetType::Hero);
    }

    #[tokio::test]
    async fn test_pattern_learning() {
        let engine = PredictiveAssetEngine::default();

        // Registrar múltiples usos
        for _ in 0..10 {
            engine.record_usage("fitness", AssetType::Hero).await;
        }

        let patterns = engine.get_patterns("fitness").await;
        assert!(patterns[0].frequency > 0.9);
    }

    #[tokio::test]
    async fn test_multiple_asset_types() {
        let engine = PredictiveAssetEngine::default();

        engine.record_usage("fitness", AssetType::Hero).await;
        engine.record_usage("fitness", AssetType::Logo).await;
        engine.record_usage("fitness", AssetType::Icon).await;

        let patterns = engine.get_patterns("fitness").await;
        assert_eq!(patterns.len(), 3);
    }

    #[tokio::test]
    async fn test_predict_needed_assets() {
        let engine = PredictiveAssetEngine::default();

        let blueprint = AppBlueprint {
            name: "FitnessApp".to_string(),
            description: "A fitness tracking app".to_string(),
            domain: "fitness".to_string(),
        };

        let predicted = engine.predict_needed_assets(&blueprint).await;
        assert!(!predicted.is_empty());
        assert!(predicted.iter().any(|p| p.asset_type == AssetType::Hero));
    }

    #[tokio::test]
    async fn test_domain_rules() {
        let engine = PredictiveAssetEngine::default();

        let fitness_blueprint = AppBlueprint {
            name: "Test".to_string(),
            description: "Test".to_string(),
            domain: "fitness".to_string(),
        };

        let predicted = engine.predict_needed_assets(&fitness_blueprint).await;
        assert!(predicted.iter().any(|p| p.asset_type == AssetType::Hero));
    }

    #[tokio::test]
    async fn test_finance_domain_rules() {
        let engine = PredictiveAssetEngine::default();

        let finance_blueprint = AppBlueprint {
            name: "BankApp".to_string(),
            description: "A banking app".to_string(),
            domain: "finance".to_string(),
        };

        let predicted = engine.predict_needed_assets(&finance_blueprint).await;
        assert!(predicted.iter().any(|p| p.asset_type == AssetType::Logo));
    }

    #[tokio::test]
    async fn test_gaming_domain_rules() {
        let engine = PredictiveAssetEngine::default();

        let gaming_blueprint = AppBlueprint {
            name: "GameApp".to_string(),
            description: "A gaming app".to_string(),
            domain: "gaming".to_string(),
        };

        let predicted = engine.predict_needed_assets(&gaming_blueprint).await;
        assert!(predicted.iter().any(|p| p.asset_type == AssetType::Audio));
    }

    #[test]
    fn test_estimate_cost() {
        let engine = PredictiveAssetEngine::default();

        let request = GenerationRequest {
            asset_type: AssetType::Hero,
            quality: Some("cinematic".to_string()),
            width: Some(1024),
            height: Some(1024),
            duration_secs: None,
        };

        let prediction = engine.estimate_cost(&request);
        assert!(prediction.estimated_tokens > 0);
        assert!(prediction.estimated_cost_usd > 0.0);
        assert!(prediction.estimated_time_ms > 0);
    }

    #[test]
    fn test_estimate_cost_video() {
        let engine = PredictiveAssetEngine::default();

        let request = GenerationRequest {
            asset_type: AssetType::Video,
            quality: Some("cinematic".to_string()),
            width: Some(1920),
            height: Some(1080),
            duration_secs: Some(15),
        };

        let prediction = engine.estimate_cost(&request);
        assert!(prediction.estimated_tokens > 5000); // Video es más costoso
    }

    #[test]
    fn test_quality_multiplier() {
        let engine = PredictiveAssetEngine::default();

        let draft_request = GenerationRequest {
            asset_type: AssetType::Hero,
            quality: Some("draft".to_string()),
            width: None,
            height: None,
            duration_secs: None,
        };

        let cinematic_request = GenerationRequest {
            asset_type: AssetType::Hero,
            quality: Some("cinematic".to_string()),
            width: None,
            height: None,
            duration_secs: None,
        };

        let draft_cost = engine.estimate_cost(&draft_request);
        let cinematic_cost = engine.estimate_cost(&cinematic_request);

        assert!(cinematic_cost.estimated_cost_usd > draft_cost.estimated_cost_usd * 3.0);
    }

    #[tokio::test]
    async fn test_pre_generation_priority_limit() {
        let engine = PredictiveAssetEngine::new(PredictionConfig {
            pre_generation_threshold: 0.5,
            cache_warm_size: 2, // Solo pre-generar top 2
        });

        let blueprint = AppBlueprint {
            name: "Test".to_string(),
            description: "Test".to_string(),
            domain: "fitness".to_string(),
        };

        let predicted = engine.predict_needed_assets(&blueprint).await;
        let count = engine.pre_generate(predicted).await;

        assert!(count <= 2);
    }

    #[tokio::test]
    async fn test_get_usage_stats() {
        let engine = PredictiveAssetEngine::default();

        engine.record_usage("fitness", AssetType::Hero).await;
        engine.record_usage("finance", AssetType::Logo).await;

        let stats = engine.get_usage_stats().await;
        assert_eq!(stats.len(), 2);
        assert_eq!(stats.get("fitness"), Some(&1));
        assert_eq!(stats.get("finance"), Some(&1));
    }

    #[tokio::test]
    async fn test_cleanup_old_patterns() {
        let engine = PredictiveAssetEngine::default();

        engine.record_usage("fitness", AssetType::Hero).await;
        engine.cleanup_old_patterns().await;

        // Como acabamos de crear el patrón, no debería limpiarse
        let patterns = engine.get_patterns("fitness").await;
        assert_eq!(patterns.len(), 1);
    }

    #[tokio::test]
    async fn test_pre_generate() {
        let engine = PredictiveAssetEngine::default();

        let predicted = vec![PredictedAsset {
            asset_type: AssetType::Logo,
            priority: 0.9,
            prompt: "test logo".to_string(),
        }];

        let count = engine.pre_generate(predicted).await;
        assert_eq!(count, 1);
    }

    #[tokio::test]
    async fn test_cache_warming() {
        let engine = PredictiveAssetEngine::new(PredictionConfig {
            pre_generation_threshold: 0.1, // Threshold muy bajo
            cache_warm_size: 5,
        });

        let blueprint = AppBlueprint {
            name: "Test".to_string(),
            description: "Test".to_string(),
            domain: "fitness".to_string(),
        };

        let predicted = engine.predict_needed_assets(&blueprint).await;
        let count = engine.pre_generate(predicted).await;

        assert!(count <= 5);
    }
}
