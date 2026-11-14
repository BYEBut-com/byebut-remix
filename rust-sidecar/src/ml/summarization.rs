//! Text Summarization Module
//!
//! Summarizes text using extractive and abstractive methods.
//! Uses Candle Transformers for BART/T5 models.

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Configuration for summarization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SummarizationConfig {
    pub max_length: usize,
    pub min_length: usize,
    pub method: SummarizationMethod,
}

/// Summarization method
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SummarizationMethod {
    Extractive,
    Abstractive,
    Hybrid,
}

impl Default for SummarizationConfig {
    fn default() -> Self {
        Self {
            max_length: 150,
            min_length: 30,
            method: SummarizationMethod::Abstractive,
        }
    }
}

/// Text summarizer
pub struct TextSummarizer;

impl TextSummarizer {
    pub fn new() -> Self {
        Self
    }

    /// Summarize text using extractive or abstractive method
    pub async fn summarize(&self, text: &str, config: SummarizationConfig) -> Result<String> {
        match config.method {
            SummarizationMethod::Extractive => self.extractive_summarize(text, config),
            SummarizationMethod::Abstractive => {
                // TODO [2026-10-10][devin]: Implement with Candle Transformers (BART or T5)
                // Fallback to extractive for now
                self.extractive_summarize(text, config)
            }
            SummarizationMethod::Hybrid => {
                // TODO [2026-10-10][devin]: Implement hybrid approach
                // Fallback to extractive for now
                self.extractive_summarize(text, config)
            }
        }
    }

    /// Extractive summarization using sentence scoring
    fn extractive_summarize(&self, text: &str, config: SummarizationConfig) -> Result<String> {
        // Split into sentences
        let sentences: Vec<&str> = text
            .split(&['.', '!', '?'][..])
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .collect();

        if sentences.is_empty() {
            return Ok(String::new());
        }

        // Calculate sentence scores based on word frequency
        let mut word_freq: HashMap<String, usize> = HashMap::new();
        for sentence in &sentences {
            for word in sentence.split_whitespace() {
                let normalized = word.to_lowercase();
                *word_freq.entry(normalized).or_insert(0) += 1;
            }
        }

        // Score each sentence
        let mut sentence_scores: Vec<(usize, f64)> = sentences
            .iter()
            .enumerate()
            .map(|(i, sentence)| {
                let score: f64 = sentence
                    .split_whitespace()
                    .map(|word| word_freq.get(&word.to_lowercase()).unwrap_or(&0))
                    .sum::<usize>() as f64;

                (i, score)
            })
            .collect();

        // Sort by score and select top sentences
        sentence_scores.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        let num_sentences = (config.max_length / 20).min(config.min_length / 10).max(3);
        let top_indices: Vec<usize> = sentence_scores
            .iter()
            .take(num_sentences)
            .map(|(i, _)| *i)
            .collect();

        // Sort by original order and reconstruct summary
        let mut top_indices_sorted = top_indices;
        top_indices_sorted.sort();

        let summary: String = top_indices_sorted
            .iter()
            .map(|&i| sentences[i])
            .collect::<Vec<_>>()
            .join(". ");

        Ok(summary)
    }

    /// Summarize multiple documents
    pub async fn summarize_multi_doc(
        &self,
        texts: Vec<String>,
        config: SummarizationConfig,
    ) -> Result<String> {
        if texts.is_empty() {
            return Ok(String::new());
        }

        // Summarize each document individually
        let mut summaries = Vec::new();
        for text in &texts {
            let summary = self.summarize(text, config.clone()).await?;
            summaries.push(summary);
        }

        // Combine summaries
        let combined_summary = summaries.join("\n\n");

        // Further summarize the combined summary if needed
        if combined_summary.len() > config.max_length {
            self.summarize(&combined_summary, config).await
        } else {
            Ok(combined_summary)
        }
    }
}

impl Default for TextSummarizer {
    fn default() -> Self {
        Self::new()
    }
}
