//! Media Generation Predictor — aprende patrones de generación 3D/2D/video.
//!
//! **Qué predice**:
//! - Tiempo de generación (ms) basado en complejidad (vértices, caras)
//! - Calidad de mesh (vertex/face ratio, symmetry, feature count)
//! - Costo computacional (CPU cycles, memory peak)
//! - Éxito/fallo de generación (DSL syntax, binary availability)
//!
//! **Features de entrada**:
//! - `complexity_score`: vértices + caras + materiales + texturas
//! - `generator_type`: 1.0=byebut-sculpt (CPU), 2.0=neural (GPU)
//! - `has_cad_precision`: 1.0 si requiere tolerancia <0.1mm, 0.0 si no
//! - `organic_curves`: 1.0 si tiene Bezier/NURBS, 0.0 si primitivas
//! - `multi_material`: count de materiales distintos
//!
//! **Outcomes medidos**:
//! - `generation_time_ms`: tiempo real de generación
//! - `vertex_count`: vértices del mesh resultante
//! - `face_count`: caras del mesh resultante
//! - `file_size_kb`: tamaño del GLB/PNG/MP4
//! - `quality_score`: 0-100 basado en inspection (symmetry, features, shell)

use std::collections::HashMap;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::outcome_bus::{OutcomeEnvelope, OutcomeStream};
use crate::prediction_modules::learning_engine::OutcomePair;

/// Input para predicción de generación de media.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationInput {
    /// Tipo de generador: "byebut_sculpt" | "neural_image" | "neural_video"
    pub generator_type: String,
    
    /// Score de complejidad (0-1000+): vértices + caras + materiales
    pub complexity_score: f64,
    
    /// Requiere precisión CAD (<0.1mm tolerance)
    pub has_cad_precision: bool,
    
    /// Tiene curvas orgánicas (Bezier/NURBS)
    pub has_organic_curves: bool,
    
    /// Número de materiales distintos
    pub material_count: u32,
    
    /// Número de texturas aplicadas
    pub texture_count: u32,
    
    /// Tags de objeto para contexto: ["helmet", "vehicle", "architecture"]
    pub object_tags: Vec<String>,
}

/// Output de generación de media (ground truth).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationOutcome {
    /// ID único de la generación (UUID del prediction)
    pub prediction_id: Uuid,
    
    /// Input original
    pub input: MediaGenerationInput,
    
    /// Tiempo de generación (ms)
    pub generation_time_ms: f64,
    
    /// Vértices del mesh (0 si no es 3D)
    pub vertex_count: u32,
    
    /// Caras del mesh (0 si no es 3D)
    pub face_count: u32,
    
    /// Tamaño del archivo (KB)
    pub file_size_kb: f64,
    
    /// Quality score (0-100) basado en inspection
    pub quality_score: f64,
    
    /// Éxito de la generación
    pub was_successful: bool,
    
    /// Error message si fallo
    pub error: Option<String>,
    
    /// Metadata adicional (bbox, symmetry, features, etc.)
    pub metadata: HashMap<String, serde_json::Value>,
}

impl MediaGenerationInput {
    /// Convierte input a features para el prediction engine.
    pub fn to_features(&self) -> HashMap<String, f64> {
        let mut features = HashMap::new();
        
        features.insert("complexity_score".to_string(), self.complexity_score);
        features.insert("has_cad_precision".to_string(), if self.has_cad_precision { 1.0 } else { 0.0 });
        features.insert("has_organic_curves".to_string(), if self.has_organic_curves { 1.0 } else { 0.0 });
        features.insert("material_count".to_string(), self.material_count as f64);
        features.insert("texture_count".to_string(), self.texture_count as f64);
        
        // Generator type encoding
        features.insert("generator_type".to_string(), match self.generator_type.as_str() {
            "byebut_sculpt" => 1.0,
            "neural_image" => 2.0,
            "neural_video" => 3.0,
            _ => 0.0,
        });
        
        // Object tags como one-hot encoding (top 10 tags frecuentes)
        let common_tags = ["helmet", "gear", "kettle", "furniture", "vehicle", 
                           "architecture", "character", "weapon", "tool", "accessory"];
        for tag in &common_tags {
            let has_tag = self.object_tags.iter().any(|t| t.contains(tag));
            features.insert(format!("tag_{}", tag), if has_tag { 1.0 } else { 0.0 });
        }
        
        features
    }
}

impl MediaGenerationOutcome {
    /// Convierte outcome a OutcomeEnvelope para el learning engine.
    pub fn to_outcome_envelope(&self, predicted_time_ms: f64, predicted_quality: f64) -> OutcomeEnvelope {
        let mut features = self.input.to_features();
        
        // Outcomes adicionales
        let mut outcomes = std::collections::BTreeMap::new();
        outcomes.insert("generation_time_ms".to_string(), OutcomePair {
            predicted: predicted_time_ms,
            actual: self.generation_time_ms,
        });
        outcomes.insert("quality_score".to_string(), OutcomePair {
            predicted: predicted_quality,
            actual: self.quality_score,
        });
        outcomes.insert("vertex_count".to_string(), OutcomePair {
            predicted: self.input.complexity_score * 0.5, // heurística inicial
            actual: self.vertex_count as f64,
        });
        outcomes.insert("face_count".to_string(), OutcomePair {
            predicted: self.input.complexity_score, // heurística inicial
            actual: self.face_count as f64,
        });
        
        OutcomeEnvelope {
            source_stream: OutcomeStream::DevOutcome,
            prediction_id: self.prediction_id,
            domain: DomainType::MediaGeneration,
            predicted_impact: predicted_time_ms / 1000.0, // tiempo en segundos
            actual_impact: self.generation_time_ms / 1000.0,
            predicted_cost: 0.0, // CPU generation = $0
            actual_cost: 0.0,
            predicted_time_hours: predicted_time_ms / 3_600_000.0,
            actual_time_hours: self.generation_time_ms / 3_600_000.0,
            confidence_pct: 70.0, // ajustar según calibration
            was_successful: self.was_successful,
            executed_at: Utc::now(),
            method_id: Some(format!("media_gen:{}", self.input.generator_type)),
            features,
            ensemble_members: vec![],
            outcomes,
        }
    }
}

/// Helper para calcular quality score desde inspection metadata.
pub fn calculate_quality_score(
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
    fn test_input_to_features() {
        let input = MediaGenerationInput {
            generator_type: "byebut_sculpt".to_string(),
            complexity_score: 500.0,
            has_cad_precision: true,
            has_organic_curves: false,
            material_count: 2,
            texture_count: 1,
            object_tags: vec!["helmet".to_string(), "vehicle".to_string()],
        };
        
        let features = input.to_features();
        
        assert_eq!(features.get("complexity_score"), Some(&500.0));
        assert_eq!(features.get("has_cad_precision"), Some(&1.0));
        assert_eq!(features.get("has_organic_curves"), Some(&0.0));
        assert_eq!(features.get("generator_type"), Some(&1.0));
        assert_eq!(features.get("tag_helmet"), Some(&1.0));
        assert_eq!(features.get("tag_vehicle"), Some(&1.0));
        assert_eq!(features.get("tag_gear"), Some(&0.0));
    }

    #[test]
    fn test_quality_score_calculation() {
        // Perfect mesh: 500V, 1000F, symmetry, 5 features, shell
        let score = calculate_quality_score(500, 1000, true, 5, true);
        assert!(score >= 90.0);
        
        // Basic mesh: 100V, 200F, no symmetry, 1 feature, no shell
        let score = calculate_quality_score(100, 200, false, 1, false);
        assert!(score >= 60.0 && score < 80.0);
    }

    #[test]
    fn test_outcome_envelope_conversion() {
        let input = MediaGenerationInput {
            generator_type: "byebut_sculpt".to_string(),
            complexity_score: 600.0,
            has_cad_precision: false,
            has_organic_curves: true,
            material_count: 1,
            texture_count: 1,
            object_tags: vec!["kettle".to_string()],
        };
        
        let outcome = MediaGenerationOutcome {
            prediction_id: Uuid::new_v4(),
            input,
            generation_time_ms: 99.0,
            vertex_count: 927,
            face_count: 1854,
            file_size_kb: 37.36,
            quality_score: 85.0,
            was_successful: true,
            error: None,
            metadata: HashMap::new(),
        };
        
        let envelope = outcome.to_outcome_envelope(100.0, 80.0);
        
        assert_eq!(envelope.domain, DomainType::MediaGeneration);
        assert!(envelope.was_successful);
        assert_eq!(envelope.outcomes.get("generation_time_ms").unwrap().actual, 99.0);
        assert_eq!(envelope.outcomes.get("quality_score").unwrap().actual, 85.0);
    }
}
