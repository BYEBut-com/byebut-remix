//! API endpoint para reportar outcomes de generación de media (3D/2D/video).
//!
//! POST /api/v1/prediction/media-generation/outcome
//! Recibe métricas de rust-media-sidecar (byebut-sculpt, neural gen) y las
//! alimenta al learning engine para predicciones futuras.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::prediction_modules::media_generation_predictor::{
    MediaGenerationInput, MediaGenerationOutcome,
};
use crate::prediction_modules::outcome_bus::dispatch_outcome;

/// Request body para reportar outcome de generación.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationOutcomeRequest {
    /// ID de predicción (UUID)
    #[serde(default = "Uuid::new_v4")]
    pub prediction_id: Uuid,
    
    /// Input original
    pub input: MediaGenerationInput,
    
    /// Tiempo de generación (ms)
    pub generation_time_ms: f64,
    
    /// Vértices del mesh (0 si no es 3D)
    #[serde(default)]
    pub vertex_count: u32,
    
    /// Caras del mesh (0 si no es 3D)
    #[serde(default)]
    pub face_count: u32,
    
    /// Tamaño del archivo (KB)
    pub file_size_kb: f64,
    
    /// Quality score (0-100) basado en inspection
    #[serde(default = "default_quality")]
    pub quality_score: f64,
    
    /// Éxito de la generación
    pub was_successful: bool,
    
    /// Error message si fallo
    pub error: Option<String>,
    
    /// Metadata adicional (bbox, symmetry, features, etc.)
    #[serde(default)]
    pub metadata: std::collections::HashMap<String, serde_json::Value>,
}

fn default_quality() -> f64 { 50.0 }

/// Response del endpoint.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationOutcomeResponse {
    pub prediction_id: Uuid,
    pub recorded: bool,
    pub learning_engine_ack: String,
}

/// POST /api/v1/prediction/media-generation/outcome
/// Registra outcome de generación de media en el learning engine.
pub async fn post_media_generation_outcome(
    body: web::Json<MediaGenerationOutcomeRequest>,
) -> impl Responder {
    let req = body.into_inner();
    
    let outcome = MediaGenerationOutcome {
        prediction_id: req.prediction_id,
        input: req.input.clone(),
        generation_time_ms: req.generation_time_ms,
        vertex_count: req.vertex_count,
        face_count: req.face_count,
        file_size_kb: req.file_size_kb,
        quality_score: req.quality_score,
        was_successful: req.was_successful,
        error: req.error,
        metadata: req.metadata,
    };
    
    // Predicciones iniciales basadas en heurísticas (el engine aprenderá con el tiempo)
    let predicted_time_ms = estimate_generation_time(&req.input);
    let predicted_quality = estimate_quality(&req.input);
    
    let envelope = outcome.to_outcome_envelope(predicted_time_ms, predicted_quality);
    let ack = dispatch_outcome(envelope);
    
    HttpResponse::Ok().json(MediaGenerationOutcomeResponse {
        prediction_id: req.prediction_id,
        recorded: true,
        learning_engine_ack: format!("{:?}", ack),
    })
}

/// Heurística inicial para estimar tiempo de generación (el engine mejorará esto).
fn estimate_generation_time(input: &MediaGenerationInput) -> f64 {
    let base_time = match input.generator_type.as_str() {
        "byebut_sculpt" => 50.0,  // CPU procedural: ~50ms base
        "neural_image" => 2000.0, // GPU image: ~2s
        "neural_video" => 15000.0, // GPU video: ~15s
        _ => 100.0,
    };
    
    // Complexity multiplier
    let complexity_factor = (input.complexity_score / 500.0).max(0.5).min(5.0);
    
    // CAD precision adds overhead
    let cad_overhead = if input.has_cad_precision { 1.5 } else { 1.0 };
    
    // Organic curves add overhead
    let curve_overhead = if input.has_organic_curves { 1.3 } else { 1.0 };
    
    base_time * complexity_factor * cad_overhead * curve_overhead
}

/// Heurística inicial para estimar calidad (el engine mejorará esto).
fn estimate_quality(input: &MediaGenerationInput) -> f64 {
    let mut score = 70.0; // base optimista
    
    // byebut-sculpt tiene calidad más predecible
    if input.generator_type == "byebut_sculpt" {
        score += 10.0;
    }
    
    // CAD precision aumenta confiabilidad
    if input.has_cad_precision {
        score += 5.0;
    }
    
    // Complejidad muy alta puede reducir calidad
    if input.complexity_score > 1000.0 {
        score -= 10.0;
    }
    
    if score > 95.0 {
        95.0
    } else if score < 50.0 {
        50.0
    } else {
        score
    }
}

/// Configurar rutas de media generation en Actix.
pub fn configure_media_generation(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::resource("/media-generation/outcome")
            .route(web::post().to(post_media_generation_outcome))
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_estimate_generation_time_byebut() {
        let input = MediaGenerationInput {
            generator_type: "byebut_sculpt".to_string(),
            complexity_score: 500.0,
            has_cad_precision: false,
            has_organic_curves: false,
            material_count: 1,
            texture_count: 1,
            object_tags: vec![],
        };
        
        let time = estimate_generation_time(&input);
        assert!(time >= 40.0 && time <= 100.0);
    }

    #[test]
    fn test_estimate_generation_time_neural() {
        let input = MediaGenerationInput {
            generator_type: "neural_image".to_string(),
            complexity_score: 1000.0,
            has_cad_precision: false,
            has_organic_curves: true,
            material_count: 2,
            texture_count: 2,
            object_tags: vec![],
        };
        
        let time = estimate_generation_time(&input);
        assert!(time >= 2000.0); // GPU base time
    }

    #[test]
    fn test_estimate_quality() {
        let input = MediaGenerationInput {
            generator_type: "byebut_sculpt".to_string(),
            complexity_score: 600.0,
            has_cad_precision: true,
            has_organic_curves: false,
            material_count: 1,
            texture_count: 1,
            object_tags: vec![],
        };
        
        let quality = estimate_quality(&input);
        assert!(quality >= 80.0); // byebut + CAD = alta calidad
    }
}
