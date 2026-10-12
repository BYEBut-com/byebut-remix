//! Citation Extraction and Validation
//!
//! Extracts and validates citations from text.

use anyhow::Result;
use regex::Regex;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A citation from a source
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Citation {
    pub source_id: Uuid,
    pub text: String,
    pub page: Option<u32>,
    pub confidence: f64,
    pub citation_type: CitationType,
}

/// Type of citation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CitationType {
    DirectQuote,
    Paraphrase,
    Reference,
}

/// Extractor for citations
pub struct CitationExtractor;

impl CitationExtractor {
    pub fn new() -> Self {
        Self
    }

    /// Extract citations from text using pattern matching
    pub async fn extract(&self, text: &str, source_id: Uuid) -> Result<Vec<Citation>> {
        let mut citations = Vec::new();

        // Pattern 1: Direct quotes (text in quotes)
        let quote_regex = Regex::new(r#""([^"]{20,200})""#)?;
        for cap in quote_regex.captures_iter(text) {
            if let Some(quoted_text) = cap.get(1) {
                citations.push(Citation {
                    source_id,
                    text: quoted_text.as_str().to_string(),
                    page: None,
                    confidence: 0.9,
                    citation_type: CitationType::DirectQuote,
                });
            }
        }

        // Pattern 2: Parenthetical references (e.g., (Author, 2020))
        let ref_regex = Regex::new(r"\(([A-Z][a-z]+, \d{4})\)")?;
        for cap in ref_regex.captures_iter(text) {
            if let Some(ref_text) = cap.get(1) {
                citations.push(Citation {
                    source_id,
                    text: ref_text.as_str().to_string(),
                    page: None,
                    confidence: 0.7,
                    citation_type: CitationType::Reference,
                });
            }
        }

        // Pattern 3: According to X statements
        let according_regex = Regex::new(r"(?i)according to ([A-Z][a-z]+)")?;
        for cap in according_regex.captures_iter(text) {
            if let Some(author) = cap.get(1) {
                citations.push(Citation {
                    source_id,
                    text: format!("According to {}", author.as_str()),
                    page: None,
                    confidence: 0.6,
                    citation_type: CitationType::Paraphrase,
                });
            }
        }

        Ok(citations)
    }

    /// Validate citation against source by checking if text exists
    pub async fn validate(&self, citation: &Citation, source: &super::Source) -> Result<bool> {
        let empty_string = String::new();
        let source_text = match source {
            super::Source::Pdf { content, .. } => content,
            super::Source::Docx { content, .. } => content,
            super::Source::Web { content, .. } => content,
            super::Source::Audio { transcript, .. } => transcript.as_ref().unwrap_or(&empty_string),
            super::Source::Video { transcript, .. } => transcript.as_ref().unwrap_or(&empty_string),
            super::Source::Text { content, .. } => content,
        };

        // Check if citation text appears in source (case-insensitive)
        let source_lower = source_text.to_lowercase();
        let citation_lower = citation.text.to_lowercase();

        // For direct quotes, require exact match
        if citation.citation_type == CitationType::DirectQuote {
            Ok(source_lower.contains(&citation_lower))
        } else {
            // For paraphrases/references, just check if any word appears
            let citation_words: Vec<&str> = citation_lower.split_whitespace().collect();
            let matching_words = citation_words
                .iter()
                .filter(|word| source_lower.contains(*word))
                .count();

            // Require at least 2 matching words for validation
            Ok(matching_words >= 2)
        }
    }
}

impl Default for CitationExtractor {
    fn default() -> Self {
        Self::new()
    }
}
