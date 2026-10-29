//! Presentation Generator - Generación de Slides y Speeches
//!
//! Sistema de generación de presentaciones con estructura persuasiva
//! y técnicas de storytelling.

use crate::error::Result;
use crate::modules::presentation_agent::{ContextEngine, PresentationLLMClient, RAGEngine};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Presentation Generator
pub struct PresentationGenerator {
    llm_client: Arc<PresentationLLMClient>,
    rag_engine: Arc<RAGEngine>,
    slide_generator: SlideGenerator,
    speech_generator: SpeechGenerator,
}

/// Generador de slides
pub struct SlideGenerator {
    pub template_library: Vec<SlideTemplate>,
}

/// Generador de speeches
pub struct SpeechGenerator {
    pub persuasion_techniques: Vec<PersuasionTechnique>,
    pub storytelling_structure: StorytellingStructure,
}

/// Template de slide
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlideTemplate {
    pub template_id: String,
    pub template_name: String,
    pub layout: String,
}

/// Técnica de persuasión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersuasionTechnique {
    pub technique_id: String,
    pub technique_name: String,
    pub description: String,
}

/// Estructura de storytelling
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorytellingStructure {
    pub opening: String,
    pub problem: String,
    pub solution: String,
    pub proof: String,
    pub vision: String,
    pub cta: String,
}

/// Slide generado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedSlide {
    pub slide_number: usize,
    pub title: String,
    pub content: String,
    pub layout: String,
}

/// Speech generado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedSpeech {
    pub section: String,
    pub content: String,
    pub estimated_duration_seconds: u32,
}

/// Presentación completa
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedPresentation {
    pub slides: Vec<GeneratedSlide>,
    pub speech: Vec<GeneratedSpeech>,
    pub total_estimated_duration_seconds: u32,
}

impl PresentationGenerator {
    /// Crear nuevo Presentation Generator
    pub fn new(llm_client: Arc<PresentationLLMClient>, rag_engine: Arc<RAGEngine>) -> Self {
        Self {
            llm_client,
            rag_engine,
            slide_generator: SlideGenerator::default(),
            speech_generator: SpeechGenerator::default(),
        }
    }
    
    /// Generar presentación completa
    pub async fn generate_presentation(&self, product_name: &str, audience: &str) -> Result<GeneratedPresentation> {
        tracing::info!("Generando presentación para: {} - Audiencia: {}", product_name, audience);
        
        // 1. Recuperar contexto del producto
        let context = self.rag_engine.retrieve_context(product_name).await?;
        
        // 2. Generar slides
        let slides = self.slide_generator.generate_slides(product_name, &context).await?;
        
        // 3. Generar speech
        let speech = self.speech_generator.generate_speech(product_name, audience, &context).await?;
        
        // 4. Calcular duración total
        let total_duration = speech.iter().map(|s| s.estimated_duration_seconds).sum();
        
        Ok(GeneratedPresentation {
            slides,
            speech,
            total_estimated_duration_seconds: total_duration,
        })
    }
    
    /// Generar slide individual
    pub async fn generate_slide(&self, slide_number: usize, topic: &str) -> Result<GeneratedSlide> {
        let prompt = format!("Generate slide {} about: {}", slide_number, topic);
        let response = self.llm_client.generate(&prompt).await?;
        
        Ok(GeneratedSlide {
            slide_number,
            title: format!("Slide {}", slide_number),
            content: response,
            layout: "standard".to_string(),
        })
    }
}

impl SlideGenerator {
    /// Generar slides
    pub async fn generate_slides(&self, product_name: &str, context: &[String]) -> Result<Vec<GeneratedSlide>> {
        let mut slides = Vec::new();
        
        // MVP: Generar 5 slides placeholder
        let topics = vec![
            "Introducción",
            "El Problema",
            "La Solución",
            "Evidencia",
            "Visión y CTA",
        ];
        
        for (i, topic) in topics.iter().enumerate() {
            slides.push(GeneratedSlide {
                slide_number: i + 1,
                title: topic.to_string(),
                content: format!("Contenido para {} - {}", topic, product_name),
                layout: "standard".to_string(),
            });
        }
        
        Ok(slides)
    }
}

impl SpeechGenerator {
    /// Generar speech
    pub async fn generate_speech(&self, product_name: &str, audience: &str, context: &[String]) -> Result<Vec<GeneratedSpeech>> {
        let mut speech = Vec::new();
        
        // MVP: Generar speech con storytelling structure
        let structure = &self.storytelling_structure;
        
        speech.push(GeneratedSpeech {
            section: "Opening".to_string(),
            content: format!("{} para {} - {}", structure.opening, product_name, audience),
            estimated_duration_seconds: 60,
        });
        
        speech.push(GeneratedSpeech {
            section: "Problem".to_string(),
            content: structure.problem.clone(),
            estimated_duration_seconds: 90,
        });
        
        speech.push(GeneratedSpeech {
            section: "Solution".to_string(),
            content: format!("{} - {}", structure.solution, product_name),
            estimated_duration_seconds: 120,
        });
        
        speech.push(GeneratedSpeech {
            section: "Proof".to_string(),
            content: structure.proof.clone(),
            estimated_duration_seconds: 90,
        });
        
        speech.push(GeneratedSpeech {
            section: "Vision".to_string(),
            content: structure.vision.clone(),
            estimated_duration_seconds: 60,
        });
        
        speech.push(GeneratedSpeech {
            section: "CTA".to_string(),
            content: structure.cta.clone(),
            estimated_duration_seconds: 30,
        });
        
        Ok(speech)
    }
}

impl Default for SlideGenerator {
    fn default() -> Self {
        Self {
            template_library: vec![
                SlideTemplate {
                    template_id: "standard".to_string(),
                    template_name: "Standard".to_string(),
                    layout: "title-content".to_string(),
                },
            ],
        }
    }
}

impl Default for SpeechGenerator {
    fn default() -> Self {
        Self {
            persuasion_techniques: vec![
                PersuasionTechnique {
                    technique_id: "reciprocity".to_string(),
                    technique_name: "Reciprocidad".to_string(),
                    description: "Das, recibes".to_string(),
                },
            ],
            storytelling_structure: StorytellingStructure {
                opening: "Hoy voy a mostrarles algo extraordinario".to_string(),
                problem: "El problema que enfrentamos es...".to_string(),
                solution: "Nuestra solución es única porque...".to_string(),
                proof: "La evidencia demuestra que...".to_string(),
                vision: "Nuestra visión es...".to_string(),
                cta: "Quiero que se unan a nosotros".to_string(),
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_presentation_generator() {
        let slides = SlideGenerator::default()
            .generate_slides("ByeBut", &[])
            .await
            .unwrap();
        let speech = SpeechGenerator::default()
            .generate_speech("ByeBut", "Investors", &[])
            .await
            .unwrap();

        assert_eq!(slides.len(), 5);
        assert_eq!(speech.len(), 6);
    }
}
