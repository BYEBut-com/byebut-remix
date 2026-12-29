//! Prediction Reporter — reporta outcomes de generación al Prediction Engine.
//!
//! Envía métricas de byebut-sculpt y neural generation a:
//! POST http://127.0.0.1:8087/api/v1/prediction/media-generation/outcome

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

/// Input para reporting al Prediction Engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationInput {
    pub generator_type: String,
    pub complexity_score: f64,
    pub has_cad_precision: bool,
    pub has_organic_curves: bool,
    pub material_count: u32,
    pub texture_count: u32,
    pub object_tags: Vec<String>,
}

/// Outcome request al Prediction Engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationOutcomeRequest {
    pub prediction_id: Uuid,
    pub input: MediaGenerationInput,
    pub generation_time_ms: f64,
    pub vertex_count: u32,
    pub face_count: u32,
    pub file_size_kb: f64,
    pub quality_score: f64,
    pub was_successful: bool,
    pub error: Option<String>,
    pub metadata: HashMap<String, serde_json::Value>,
}

/// Cliente HTTP reutilizable (lazy static).
static HTTP_CLIENT: once_cell::sync::Lazy<reqwest::Client> =
    once_cell::sync::Lazy::new(|| {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .build()
            .expect("Failed to create HTTP client")
    });

/// URL del Prediction Engine (configurable via env var).
fn prediction_engine_url() -> String {
    std::env::var("PREDICTION_ENGINE_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string())
}

/// Reporta outcome de generación de media al Prediction Engine.
/// Non-blocking: fire-and-forget con timeout corto.
pub async fn report_generation_outcome(outcome: MediaGenerationOutcomeRequest) {
    let url = format!(
        "{}/api/v1/prediction/media-generation/outcome",
        prediction_engine_url()
    );
    
    // Fire-and-forget: no bloqueamos el handler si el prediction engine está down
    tokio::spawn(async move {
        match HTTP_CLIENT.post(&url).json(&outcome).send().await {
            Ok(resp) if resp.status().is_success() => {
                tracing::debug!("Reported generation outcome to Prediction Engine: {:?}", outcome.prediction_id);
            }
            Ok(resp) => {
                tracing::warn!(
                    "Prediction Engine returned {}: {:?}",
                    resp.status(),
                    resp.text().await.unwrap_or_default()
                );
            }
            Err(e) => {
                tracing::warn!("Failed to report to Prediction Engine: {}", e);
            }
        }
    });
}

/// Helper para calcular complexity score desde request de byebut-sculpt.
pub fn calculate_complexity_score(
    vertex_estimate: u32,
    face_estimate: u32,
    material_count: u32,
    has_cad: bool,
    has_organic: bool,
) -> f64 {
    let base = vertex_estimate as f64 + (face_estimate as f64 * 0.5);
    let material_factor = 1.0 + (material_count as f64 * 0.1);
    let cad_factor = if has_cad { 1.5 } else { 1.0 };
    let organic_factor = if has_organic { 1.3 } else { 1.0 };
    
    base * material_factor * cad_factor * organic_factor
}

/// Helper para calcular quality score desde inspection metadata.
pub fn calculate_quality_score_from_inspection(
    vertex_count: u32,
    face_count: u32,
    has_symmetry: bool,
    feature_count: u32,
    has_shell: bool,
) -> f64 {
    let mut score = 50.0; // base
    
    // Topología limpia (vertex/face ratio ~1:2)
    let vf_ratio = if vertex_count > 0 {
        face_count as f64 / vertex_count as f64
    } else {
        0.0
    };
    if (1.8..=2.2).contains(&vf_ratio) {
        score += 15.0;
    }
    
    // Symmetry (indica modelado cuidadoso)
    if has_symmetry {
        score += 15.0;
    }
    
    // Feature count (planar/cylindrical/spherical regions)
    score += (feature_count as f64 * 3.0).min(10.0);
    
    // Shell uniformity (para objetos huecos)
    if has_shell {
        score += 10.0;
    }
    
    score.min(100.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_complexity_score() {
        let score = calculate_complexity_score(500, 1000, 2, true, false);
        assert!(score > 1000.0); // 500 + 500 + materiales + CAD
    }

    #[test]
    fn test_quality_score() {
        let score = calculate_quality_score_from_inspection(500, 1000, true, 5, true);
        assert!(score >= 90.0); // Perfect mesh
    }
}
