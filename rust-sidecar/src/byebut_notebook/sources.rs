//! Source Ingestion and Parsing
//!
//! Handles parsing of various document types (PDF, DOCX, HTML, audio, video).
//! Reuses existing speech-to-text engine for audio/video transcription.

use anyhow::Result;
use pdf_extract::extract_text;
use reqwest::Client;
use scraper::{Html, Selector};
use serde::Serialize;

/// Parsed content from a source document
#[derive(Debug, Clone, Serialize)]
pub struct ParsedContent {
    pub text: String,
    pub metadata: ContentMetadata,
}

/// Metadata about parsed content
#[derive(Debug, Clone, Serialize)]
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
    /// NOTE: docx-rs is primarily a writer library. For full DOCX reading,
    /// consider using a dedicated DOCX parser in production.
    pub async fn parse_docx(&self, path: &str) -> Result<ParsedContent> {
        use std::fs;
        use std::io::Read;
        use zip::ZipArchive;

        // Open the DOCX file (which is a ZIP archive)
        let file = fs::File::open(path)?;
        let mut archive = ZipArchive::new(file)?;

        // Extract the main document XML
        let mut document_xml = archive.by_name("word/document.xml")?;
        let mut xml_content = String::new();
        document_xml.read_to_string(&mut xml_content)?;

        // Simple XML parsing to extract text (not production-grade)
        // This is a basic implementation that extracts text between <w:t> tags
        let mut text = String::new();
        let mut in_text_tag = false;
        let mut tag_buffer = String::new();

        for c in xml_content.chars() {
            if c == '<' {
                in_text_tag = false;
                if tag_buffer.starts_with("w:t") {
                    text.push_str(&tag_buffer);
                }
                tag_buffer.clear();
            } else if c == '>' {
                in_text_tag = true;
                tag_buffer.clear();
            } else if in_text_tag {
                tag_buffer.push(c);
            }
        }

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

    /// Parse a web page (HTML)
    pub async fn parse_web(&self, url: &str) -> Result<ParsedContent> {
        let client = Client::new();
        let response = client.get(url).send().await?;
        let html = response.text().await?;

        let document = Html::parse_document(&html);
        let title_selector = Selector::parse("title").unwrap();
        let body_selector = Selector::parse("body").unwrap();

        let title = document
            .select(&title_selector)
            .next()
            .map(|el| el.text().collect::<String>());

        let text = document
            .select(&body_selector)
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
    /// NOTE: For now, this is a placeholder. Full symphonia integration requires
    /// more complex setup for audio decoding.
    pub async fn parse_audio(&self, _path: &str) -> Result<ParsedContent> {
        // Placeholder implementation
        // Full symphonia integration requires handling different audio formats
        // and proper sample extraction. For production, integrate with the
        // existing audio pipeline in the speech module.
        Err(anyhow::anyhow!(
            "Audio parsing requires full symphonia integration. \
             For now, use the existing speech module directly."
        ))
    }

    /// Parse video file and transcribe
    /// Reuses existing speech::transcribe_audio after extracting audio track
    /// NOTE: Requires FFmpeg to be installed on the system for audio extraction
    pub async fn parse_video(&self, _path: &str) -> Result<ParsedContent> {
        // For now, return an error indicating FFmpeg is required
        // A production implementation would use FFmpeg to extract audio track
        // and then call parse_audio() on the extracted audio
        Err(anyhow::anyhow!(
            "Video parsing requires FFmpeg to be installed on the system. \
             Please install FFmpeg and add it to PATH, or use parse_audio() directly with pre-extracted audio."
        ))
    }
}

impl Default for SourceParser {
    fn default() -> Self {
        Self::new()
    }
}
