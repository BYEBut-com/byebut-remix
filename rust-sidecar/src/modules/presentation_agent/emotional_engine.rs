//! Emotional Intelligence Engine - Detección Emocional en Tiempo Real
//!
//! Sistema de análisis de voz, clasificación de sentimiento,
//! y técnicas de neuromarketing.

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Emotional Intelligence Engine
pub struct EmotionalIntelligenceEngine {
    voice_analyzer: VoiceAnalyzer,
    sentiment_classifier: SentimentClassifier,
    persuasion_detector: PersuasionDetector,
    neuro_marketing_engine: NeuroMarketingEngine,
}

/// Analizador de voz
pub struct VoiceAnalyzer {
    pub pitch_range: f32,
    pub speaking_rate: f32,
    pub volume_level: f32,
    pub hesitation_markers: u32,
    pub confidence_score: f64,
}

/// Clasificador de sentimiento
pub struct SentimentClassifier {
    pub confidence_threshold: f64,
}

/// Detector de persuasión
pub struct PersuasionDetector {
    pub patterns: Vec<PersuasionPattern>,
}

/// Motor de neuromarketing
pub struct NeuroMarketingEngine {
    pub persuasion_patterns: Vec<PersuasionPattern>,
    pub emotional_triggers: Vec<EmotionalTrigger>,
    pub psychological_hooks: Vec<PsychologicalHook>,
}

/// Patrón de persuasión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersuasionPattern {
    pub pattern_id: String,
    pub pattern_name: String,
    pub description: String,
    pub effectiveness_score: f64,
}

/// Trigger emocional
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmotionalTrigger {
    pub trigger_id: String,
    pub trigger_type: String,
    pub description: String,
}

/// Hook psicológico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PsychologicalHook {
    pub hook_id: String,
    pub hook_type: HookType,
    pub description: String,
}

/// Tipo de hook
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum HookType {
    Reciprocity,
    Scarcity,
    Authority,
    SocialProof,
    Commitment,
}

impl Default for EmotionalIntelligenceEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl EmotionalIntelligenceEngine {
    /// Crear nuevo Emotional Intelligence Engine
    pub fn new() -> Self {
        Self {
            voice_analyzer: VoiceAnalyzer::default(),
            sentiment_classifier: SentimentClassifier::default(),
            persuasion_detector: PersuasionDetector::default(),
            neuro_marketing_engine: NeuroMarketingEngine::default(),
        }
    }
    
    /// Analizar voz (MVP - placeholder)
    pub async fn analyze_voice(&self, audio_data: &[u8]) -> Result<VoiceFeatures> {
        // MVP: Retornar features placeholder
        // En producción, esto analizaría el audio para extraer pitch, pace, volume
        Ok(VoiceFeatures {
            pitch: 150.0,
            pace: 120.0,
            volume: 0.7,
            hesitation_count: 2,
            confidence: 0.8,
        })
    }
    
    /// Clasificar sentimiento (MVP - placeholder)
    pub async fn classify_sentiment(&self, text: &str) -> Result<Sentiment> {
        // MVP: Clasificación simple basada en palabras clave
        let positive_words = vec!["excelente", "genial", "fantástico", "increíble"];
        let negative_words = vec!["malo", "terrible", "horrible", "pésimo"];
        
        let text_lower = text.to_lowercase();
        let positive_count = positive_words.iter().filter(|w| text_lower.contains(*w)).count();
        let negative_count = negative_words.iter().filter(|w| text_lower.contains(*w)).count();
        
        let sentiment = if positive_count > negative_count {
            Sentiment::Positive
        } else if negative_count > positive_count {
            Sentiment::Negative
        } else {
            Sentiment::Neutral
        };
        
        Ok(sentiment)
    }
    
    /// Detectar emoción (MVP - placeholder)
    pub async fn detect_emotion(&self, text: &str) -> Result<Emotion> {
        // MVP: Detección simple
        let text_lower = text.to_lowercase();
        
        if text_lower.contains("confundido") || text_lower.contains("no entiendo") {
            Ok(Emotion::Confusion)
        } else if text_lower.contains("interesado") || text_lower.contains("quiero saber más") {
            Ok(Emotion::Interest)
        } else if text_lower.contains("escéptico") || text_lower.contains("no estoy seguro") {
            Ok(Emotion::Skepticism)
        } else if text_lower.contains("emocionado") || text_lower.contains("genial") {
            Ok(Emotion::Excitement)
        } else {
            Ok(Emotion::Confidence)
        }
    }
    
    /// Obtener hook psicológico recomendado
    pub async fn get_recommended_hook(&self, emotion: &Emotion) -> Result<PsychologicalHook> {
        let hooks = self.neuro_marketing_engine.psychological_hooks.clone();
        
        // MVP: Retornar primer hook
        hooks.first()
            .cloned()
            .ok_or_else(|| crate::error::SidecarError::Other("No hay hooks disponibles".to_string()))
    }
}

/// Features de voz
#[derive(Debug, Clone)]
pub struct VoiceFeatures {
    pub pitch: f32,
    pub pace: f32,
    pub volume: f32,
    pub hesitation_count: u32,
    pub confidence: f64,
}

/// Sentimiento
#[derive(Debug, Clone, PartialEq)]
pub enum Sentiment {
    Positive,
    Negative,
    Neutral,
}

/// Emoción
#[derive(Debug, Clone, PartialEq)]
pub enum Emotion {
    Confidence,
    Excitement,
    Skepticism,
    Confusion,
    Interest,
}

impl Default for VoiceAnalyzer {
    fn default() -> Self {
        Self {
            pitch_range: 0.0,
            speaking_rate: 0.0,
            volume_level: 0.0,
            hesitation_markers: 0,
            confidence_score: 0.0,
        }
    }
}

impl Default for SentimentClassifier {
    fn default() -> Self {
        Self {
            confidence_threshold: 0.7,
        }
    }
}

impl Default for PersuasionDetector {
    fn default() -> Self {
        Self {
            patterns: vec![
                PersuasionPattern {
                    pattern_id: "reciprocity".to_string(),
                    pattern_name: "Reciprocidad".to_string(),
                    description: "Das, recibes".to_string(),
                    effectiveness_score: 0.8,
                },
            ],
        }
    }
}

impl Default for NeuroMarketingEngine {
    fn default() -> Self {
        Self {
            persuasion_patterns: vec![],
            emotional_triggers: vec![],
            psychological_hooks: vec![
                PsychologicalHook {
                    hook_id: "reciprocity_hook".to_string(),
                    hook_type: HookType::Reciprocity,
                    description: "Ofrecer valor primero".to_string(),
                },
                PsychologicalHook {
                    hook_id: "scarcity_hook".to_string(),
                    hook_type: HookType::Scarcity,
                    description: "Oportunidad limitada".to_string(),
                },
            ],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[tokio::test]
    async fn test_emotional_engine_creation() {
        let engine = EmotionalIntelligenceEngine::new();
        
        let sentiment = engine.classify_sentiment("Esto es excelente").await.unwrap();
        assert_eq!(sentiment, Sentiment::Positive);
    }
    
    #[tokio::test]
    async fn test_emotion_detection() {
        let engine = EmotionalIntelligenceEngine::new();
        
        let emotion = engine.detect_emotion("Estoy confundido").await.unwrap();
        assert_eq!(emotion, Emotion::Confusion);
    }
    
    #[tokio::test]
    async fn test_voice_analysis() {
        let engine = EmotionalIntelligenceEngine::new();
        
        let features = engine.analyze_voice(&[]).await.unwrap();
        assert!(features.pitch > 0.0);
    }
}
