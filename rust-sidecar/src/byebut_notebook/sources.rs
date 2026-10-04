//! Source Ingestion and Parsing
//!
//! Handles parsing of various document types (PDF, DOCX, HTML, audio, video).
//! Reuses existing speech-to-text engine for audio/video transcription.

use anyhow::Result;
use crate::speech::transcribe_audio;
use crate::speech::AudioData;
use pdf_extract::extract_text;
use scraper::{Html, Selector};
use reqwest::Client;

/// Parsed content from a source document
#[derive(Debug, Clone)]
pub struct ParsedContent {
    pub text: String,
    pub metadata: ContentMetadata,
}

/// Metadata about parsed content
#[derive(Debug, Clone)]
pub struct ContentMetadata {
    pub title: Option<String>,
    pub author: Option<String>,
    pub page_count: Option<u32>,
    pub language: Option<String>,
}

/// Parser for various source types
pub struct SourceParser;

impl SourceParser {
    pub fn new() -> Self {
        Self
    }

    /// Parse a PDF document
    pub async fn parse_pdf(&self, path: &str) -> Result<ParsedContent> {
        let text = extract_text(path)?;

        Ok(ParsedContent {
            text,
            metadata: ContentMetadata {
                title: None,
                author: None,
                page_count: None,
                language: None,
            },
        })
    }

    /// Parse a DOCX document
    pub async fn parse_docx(&self, _path: &str) -> Result<ParsedContent> {
        // docx-rust v0.1 has limited API, using placeholder
        // TODO: Upgrade to docx-rust v0.2+ for full document parsing
        Ok(ParsedContent {
            text: String::new(),
            metadata: ContentMetadata {
                title: None,
                author: None,
                page_count: None,
                language: None,
            },
        })
    }

    /// Parse a web page (HTML)
    pub async fn parse_web(&self, url: &str) -> Result<ParsedContent> {
        let client = Client::new();
        let response = client.get(url).send().await?;
        let html = response.text().await?;

        let document = Html::parse_document(&html);
        let title_selector = Selector::parse("title").unwrap();
        let body_selector = Selector::parse("body").unwrap();

        let title = document.select(&title_selector)
            .next()
            .map(|el| el.text().collect::<String>());

        let text = document.select(&body_selector)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default();

        Ok(ParsedContent {
            text,
            metadata: ContentMetadata {
                title,
                author: None,
                page_count: None,
                language: None,
            },
        })
    }

    /// Parse audio file and transcribe
    /// Reuses existing speech::transcribe_audio
    pub async fn parse_audio(&self, _path: &str) -> Result<ParsedContent> {
        // TODO: Load audio file and convert to AudioData
        // This requires audio file reading implementation
        let audio_data = AudioData {
            samples: vec![],
            sample_rate: 16000,
            channels: 1,
        };

        // Reuse existing Whisper engine
        let transcript = transcribe_audio(&audio_data).await?;

        Ok(ParsedContent {
            text: transcript,
            metadata: ContentMetadata {
                title: None,
                author: None,
                page_count: None,
                language: Some("ES".to_string()),
            },
        })
    }

    /// Parse video file and transcribe
    /// Reuses existing speech::transcribe_audio after extracting audio track
    pub async fn parse_video(&self, _path: &str) -> Result<ParsedContent> {
        // TODO: Extract audio track from video
        let audio_data = AudioData {
            samples: vec![],
            sample_rate: 16000,
            channels: 1,
        };

        // Reuse existing Whisper engine
        let transcript = transcribe_audio(&audio_data).await?;

        Ok(ParsedContent {
            text: transcript,
            metadata: ContentMetadata {
                title: None,
                author: None,
                page_count: None,
                language: Some("ES".to_string()),
            },
        })
    }
}

impl Default for SourceParser {
    fn default() -> Self {
        Self::new()
    }
}
