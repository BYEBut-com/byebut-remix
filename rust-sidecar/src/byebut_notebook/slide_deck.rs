//! Slide Deck Generation
//!
//! Generates presentation slides from sources.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use anyhow::Result;
use super::infographics::ImageFormat;
use crate::ml::{TextSummarizer, SummarizationConfig};

/// A slide deck presentation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlideDeck {
    pub id: Uuid,
    pub slides: Vec<Slide>,
    pub metadata: SlideDeckMetadata,
}

/// A single slide
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Slide {
    pub id: Uuid,
    pub title: String,
    pub content: String,
    pub visual: Option<SlideVisual>,
    pub speaker_notes: Option<String>,
}

/// Visual element on a slide
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlideVisual {
    pub image_data: Vec<u8>,
    pub format: ImageFormat,
}

/// Metadata about the slide deck
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlideDeckMetadata {
    pub title: String,
    pub created_at: DateTime<Utc>,
    pub slide_count: usize,
}

/// Configuration for slide deck generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlideDeckConfig {
    pub slide_count: usize,
    pub theme: String,
}

/// Generator for slide decks
pub struct SlideDeckGenerator;

impl SlideDeckGenerator {
    pub fn new() -> Self {
        Self
    }

    /// Generate slide deck from sources using summarization
    pub async fn generate(
        &self,
        sources: Vec<super::Source>,
        config: SlideDeckConfig,
    ) -> Result<SlideDeck> {
        // Extract text from sources
        let combined_text: String = sources.iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Summarize text using ML module
        let summarizer = TextSummarizer::new();
        let summary_config = SummarizationConfig::default();
        let summary = summarizer.summarize(&combined_text, summary_config).await?;

        // Split summary into sections for slides
        let sections: Vec<&str> = summary.split("\n\n").collect();
        let slide_count = config.slide_count.min(sections.len());

        let mut slides = Vec::new();

        // Title slide
        slides.push(Slide {
            id: Uuid::new_v4(),
            title: "Presentation".to_string(),
            content: summary.chars().take(200).collect::<String>(),
            visual: None,
            speaker_notes: Some("This presentation is generated from your sources.".to_string()),
        });

        // Content slides
        for (i, section) in sections.iter().take(slide_count).enumerate() {
            slides.push(Slide {
                id: Uuid::new_v4(),
                title: format!("Slide {}", i + 1),
                content: section.to_string(),
                visual: None,
                speaker_notes: None,
            });
        }

        Ok(SlideDeck {
            id: Uuid::new_v4(),
            slides: slides.clone(),
            metadata: SlideDeckMetadata {
                title: config.theme,
                created_at: Utc::now(),
                slide_count: slides.len(),
            },
        })
    }

    /// Export as PDF (placeholder - requires lopdf implementation)
    pub async fn export_pdf(&self, _deck: &SlideDeck) -> Result<Vec<u8>> {
        // TODO: Implement PDF export with lopdf (requires more complex setup)
        Ok(vec![])
    }

    /// Export as PPTX (placeholder - requires pptx dependency)
    pub async fn export_pptx(&self, _deck: &SlideDeck) -> Result<Vec<u8>> {
        // TODO: Implement PPTX export
        Ok(vec![])
    }
}

impl Default for SlideDeckGenerator {
    fn default() -> Self {
        Self::new()
    }
}
