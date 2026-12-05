//! Topic Modeling Module
//!
//! Extracts topics from text using TF-IDF and clustering algorithms.
//! Used for mind map generation and content analysis.

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A topic extracted from text
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Topic {
    pub label: String,
    pub keywords: Vec<String>,
    pub importance: f64,
    pub category: String,
}

/// Configuration for topic extraction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopicExtractionConfig {
    pub max_topics: usize,
    pub min_keyword_freq: usize,
    pub similarity_threshold: f64,
}

impl Default for TopicExtractionConfig {
    fn default() -> Self {
        Self {
            max_topics: 10,
            min_keyword_freq: 2,
            similarity_threshold: 0.7,
        }
    }
}

/// Topic modeler using TF-IDF and clustering
pub struct TopicModeler;

impl TopicModeler {
    pub fn new() -> Self {
        Self
    }

    /// Extract topics from text using TF-IDF and keyword frequency
    pub async fn extract_topics(
        &self,
        text: &str,
        config: TopicExtractionConfig,
    ) -> Result<Vec<Topic>> {
        // Tokenize and normalize text
        let words: Vec<String> = text
            .to_lowercase()
            .split_whitespace()
            .map(|w| w.chars().filter(|c| c.is_alphabetic()).collect::<String>())
            .filter(|w| w.len() > 3) // Filter short words
            .collect();

        // Calculate term frequency
        let mut word_freq: HashMap<String, usize> = HashMap::new();
        for word in &words {
            *word_freq.entry(word.clone()).or_insert(0) += 1;
        }

        // Filter by minimum frequency
        let filtered_words: Vec<(String, usize)> = word_freq
            .into_iter()
            .filter(|(_, freq)| *freq >= config.min_keyword_freq)
            .collect();

        // Sort by frequency
        let mut sorted_words = filtered_words;
        sorted_words.sort_by(|a, b| b.1.cmp(&a.1));

        // Generate topics from top keywords
        let mut topics = Vec::new();
        let chunks = sorted_words.chunks(5); // Group keywords into topics

        for (i, chunk) in chunks.enumerate().take(config.max_topics) {
            if chunk.is_empty() {
                continue;
            }

            let keywords: Vec<String> = chunk.iter().map(|(w, _)| w.clone()).collect();
            let total_freq: usize = chunk.iter().map(|(_, f)| f).sum();
            let importance = total_freq as f64 / words.len() as f64;

            let category = if i == 0 {
                "Main Topic".to_string()
            } else {
                format!("Subtopic {}", i)
            };

            topics.push(Topic {
                label: keywords.first().unwrap_or(&"Unknown".to_string()).clone(),
                keywords,
                importance,
                category,
            });
        }

        Ok(topics)
    }

    /// Extract topics from multiple documents
    pub async fn extract_topics_from_docs(
        &self,
        texts: Vec<String>,
        config: TopicExtractionConfig,
    ) -> Result<Vec<Topic>> {
        // Combine all texts for frequency analysis
        let combined_text = texts.join("\n");

        // Extract topics from combined text
        let mut topics = self.extract_topics(&combined_text, config).await?;

        // Adjust importance based on document frequency
        let doc_count = texts.len();
        for topic in &mut topics {
            let doc_freq = texts
                .iter()
                .filter(|text| {
                    topic
                        .keywords
                        .iter()
                        .any(|kw| text.to_lowercase().contains(kw))
                })
                .count();

            // Boost importance if topic appears in multiple documents
            if doc_freq > 1 {
                topic.importance *= (doc_freq as f64 / doc_count as f64) * 1.5;
            }
        }

        // Sort by importance
        topics.sort_by(|a, b| {
            b.importance
                .partial_cmp(&a.importance)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        Ok(topics)
    }
}

impl Default for TopicModeler {
    fn default() -> Self {
        Self::new()
    }
}
