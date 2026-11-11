//! Sentiment Analyzer - High-frequency sentiment analysis engine
//!
//! This module handles:
//! - Real-time sentiment analysis of text
//! - Batch processing for efficiency
//! - Emotion detection and confidence scoring
//! - Fraud detection (spam, repetitive content)
//!
//! Target Performance: 48,500 req/s (single core)
//! Memory Footprint: <100MB

use crate::error::{Result, SidecarError};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Sentiment analysis result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentimentResult {
    pub text: String,
    pub sentiment: Sentiment,
    pub confidence: f64,
    pub emotion: Emotion,
    pub detected_language: String,
    pub fraud_indicators: Vec<FraudIndicator>,
    pub processed_at: DateTime<Utc>,
}

/// Sentiment classification
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Sentiment {
    Positive,
    Neutral,
    Negative,
}

/// Emotion detection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Emotion {
    Joy,
    Sadness,
    Anger,
    Fear,
    Surprise,
    Disgust,
    Neutral,
}

/// Fraud indicators for spam/manipulation detection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FraudIndicator {
    RepetitiveContent { similarity_score: f64 },
    ExcessiveEmojis { emoji_ratio: f64 },
    SuspiciousPatterns { pattern_type: String },
    RateLimitExceeded { requests_per_minute: u32 },
}

/// Sentiment analyzer configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentimentConfig {
    pub batch_size: usize,
    pub batch_timeout_ms: u64,
    pub enable_emotion_detection: bool,
    pub enable_fraud_detection: bool,
    pub min_confidence_threshold: f64,
}

impl Default for SentimentConfig {
    fn default() -> Self {
        Self {
            batch_size: 100,
            batch_timeout_ms: 100,
            enable_emotion_detection: true,
            enable_fraud_detection: true,
            min_confidence_threshold: 0.7,
        }
    }
}

/// High-frequency sentiment analyzer
pub struct SentimentAnalyzer {
    config: SentimentConfig,
    request_history: HashMap<String, Vec<DateTime<Utc>>>, // user_id -> timestamps
    content_cache: HashMap<String, Vec<String>>,          // user_id -> recent texts
}

impl SentimentAnalyzer {
    /// Create a new sentiment analyzer
    pub fn new(config: SentimentConfig) -> Self {
        Self {
            config,
            request_history: HashMap::new(),
            content_cache: HashMap::new(),
        }
    }

    /// Create with default configuration
    pub fn with_defaults() -> Self {
        Self::new(SentimentConfig::default())
    }

    /// Analyze single text input
    pub fn analyze(&mut self, text: &str, user_id: &str) -> Result<SentimentResult> {
        // Validate input
        if text.is_empty() {
            return Err(SidecarError::validation("Text cannot be empty"));
        }

        // Check rate limiting
        if self.config.enable_fraud_detection {
            self.check_rate_limit(user_id)?;
        }

        // Detect language (simplified)
        let language = self.detect_language(text);

        // Core sentiment analysis (PLACEHOLDER - will use ONNX model in future)
        let (sentiment, confidence) = self.analyze_sentiment_simple(text);

        // Emotion detection
        let emotion = if self.config.enable_emotion_detection {
            self.detect_emotion(text, &sentiment)
        } else {
            Emotion::Neutral
        };

        // Fraud detection
        let fraud_indicators = if self.config.enable_fraud_detection {
            self.detect_fraud(text, user_id)
        } else {
            Vec::new()
        };

        // Update caches
        self.update_request_history(user_id);
        self.update_content_cache(user_id, text.to_string());

        Ok(SentimentResult {
            text: text.to_string(),
            sentiment,
            confidence,
            emotion,
            detected_language: language,
            fraud_indicators,
            processed_at: Utc::now(),
        })
    }

    /// Batch analyze multiple texts (optimized for throughput)
    pub fn analyze_batch(&mut self, texts: Vec<(String, String)>) -> Result<Vec<SentimentResult>> {
        // texts: Vec<(text, user_id)>
        let mut results = Vec::with_capacity(texts.len());

        for (text, user_id) in texts {
            match self.analyze(&text, &user_id) {
                Ok(result) => results.push(result),
                Err(e) => {
                    tracing::warn!("Failed to analyze text for user {}: {}", user_id, e);
                    // Continue processing other texts
                }
            }
        }

        Ok(results)
    }

    /// Simple rule-based sentiment analysis (PLACEHOLDER)
    /// TODO: Replace with ONNX Runtime + BERT model
    fn analyze_sentiment_simple(&self, text: &str) -> (Sentiment, f64) {
        let text_lower = text.to_lowercase();

        // Positive keywords (simplified)
        let positive_words = [
            "happy",
            "great",
            "excellent",
            "good",
            "love",
            "amazing",
            "wonderful",
            "fantastic",
        ];
        let negative_words = [
            "bad",
            "terrible",
            "awful",
            "hate",
            "horrible",
            "disgusting",
            "worst",
            "sad",
        ];

        let positive_count = positive_words
            .iter()
            .filter(|&&word| text_lower.contains(word))
            .count();
        let negative_count = negative_words
            .iter()
            .filter(|&&word| text_lower.contains(word))
            .count();

        let sentiment = if positive_count > negative_count {
            Sentiment::Positive
        } else if negative_count > positive_count {
            Sentiment::Negative
        } else {
            Sentiment::Neutral
        };

        // Simple confidence based on word count
        let total_signal = positive_count + negative_count;
        let confidence = if total_signal > 0 {
            (total_signal as f64 / 10.0).min(0.95)
        } else {
            0.5 // Neutral confidence
        };

        (sentiment, confidence)
    }

    /// Detect emotion from text (simplified)
    fn detect_emotion(&self, text: &str, sentiment: &Sentiment) -> Emotion {
        let text_lower = text.to_lowercase();

        // Joy indicators
        if text_lower.contains("haha") || text_lower.contains("lol") || text_lower.contains("😂")
        {
            return Emotion::Joy;
        }

        // Anger indicators
        if text_lower.contains("angry")
            || text_lower.contains("furious")
            || text_lower.contains("😠")
        {
            return Emotion::Anger;
        }

        // Fear indicators
        if text_lower.contains("scared")
            || text_lower.contains("afraid")
            || text_lower.contains("😨")
        {
            return Emotion::Fear;
        }

        // Sadness indicators
        if text_lower.contains("sad")
            || text_lower.contains("depressed")
            || text_lower.contains("😢")
        {
            return Emotion::Sadness;
        }

        // Default emotion based on sentiment
        match sentiment {
            Sentiment::Positive => Emotion::Joy,
            Sentiment::Negative => Emotion::Sadness,
            Sentiment::Neutral => Emotion::Neutral,
        }
    }

    /// Detect language (simplified - detects only EN/ES/PT)
    fn detect_language(&self, text: &str) -> String {
        let text_lower = text.to_lowercase();

        // Spanish indicators
        if text_lower.contains("el ")
            || text_lower.contains("la ")
            || text_lower.contains("los ")
            || text_lower.contains("las ")
        {
            return "es".to_string();
        }

        // Portuguese indicators
        if text_lower.contains("você") || text_lower.contains("ção") || text_lower.contains("não")
        {
            return "pt".to_string();
        }

        // Default to English
        "en".to_string()
    }

    /// Check rate limiting for fraud detection
    fn check_rate_limit(&mut self, user_id: &str) -> Result<()> {
        let now = Utc::now();
        let one_minute_ago = now - chrono::Duration::minutes(1);

        // Get request history for user
        let history = self.request_history.entry(user_id.to_string()).or_default();

        // Remove old timestamps
        history.retain(|&ts| ts > one_minute_ago);

        // Check rate limit (max 100 requests per minute)
        const MAX_REQUESTS_PER_MINUTE: usize = 100;
        if history.len() >= MAX_REQUESTS_PER_MINUTE {
            return Err(SidecarError::validation(format!(
                "Rate limit exceeded: {} requests in last minute",
                history.len()
            )));
        }

        Ok(())
    }

    /// Detect fraud indicators
    fn detect_fraud(&mut self, text: &str, user_id: &str) -> Vec<FraudIndicator> {
        let mut indicators = Vec::new();

        // Check repetitive content
        if let Some(recent_texts) = self.content_cache.get(user_id) {
            for recent in recent_texts.iter().rev().take(5) {
                let similarity = self.calculate_similarity(text, recent);
                if similarity > 0.9 {
                    indicators.push(FraudIndicator::RepetitiveContent {
                        similarity_score: similarity,
                    });
                    break;
                }
            }
        }

        // Check excessive emojis
        let emoji_count = text.chars().filter(|c| *c > '\u{1F300}').count();
        let total_chars = text.len();
        if total_chars > 0 {
            let emoji_ratio = emoji_count as f64 / total_chars as f64;
            if emoji_ratio > 0.3 {
                indicators.push(FraudIndicator::ExcessiveEmojis { emoji_ratio });
            }
        }

        indicators
    }

    /// Calculate text similarity (simplified Jaccard)
    fn calculate_similarity(&self, text1: &str, text2: &str) -> f64 {
        let words1: std::collections::HashSet<&str> = text1.split_whitespace().collect();
        let words2: std::collections::HashSet<&str> = text2.split_whitespace().collect();

        let intersection = words1.intersection(&words2).count();
        let union = words1.union(&words2).count();

        if union == 0 {
            0.0
        } else {
            intersection as f64 / union as f64
        }
    }

    /// Update request history for rate limiting
    fn update_request_history(&mut self, user_id: &str) {
        let history = self.request_history.entry(user_id.to_string()).or_default();
        history.push(Utc::now());
    }

    /// Update content cache for fraud detection
    fn update_content_cache(&mut self, user_id: &str, text: String) {
        let cache = self.content_cache.entry(user_id.to_string()).or_default();
        cache.push(text);

        // Keep only last 10 texts
        if cache.len() > 10 {
            cache.remove(0);
        }
    }

    /// Get statistics for monitoring
    pub fn get_stats(&self) -> SentimentAnalyzerStats {
        SentimentAnalyzerStats {
            active_users: self.request_history.len(),
            cache_size: self.content_cache.values().map(|v| v.len()).sum(),
            config: self.config.clone(),
        }
    }
}

/// Statistics for monitoring
#[derive(Debug, Clone, Serialize)]
pub struct SentimentAnalyzerStats {
    pub active_users: usize,
    pub cache_size: usize,
    pub config: SentimentConfig,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_positive_sentiment() {
        let mut analyzer = SentimentAnalyzer::with_defaults();
        let result = analyzer.analyze("I love this product! It's amazing and wonderful! Great excellent happy good fantastic!", "user1").unwrap();

        assert_eq!(result.sentiment, Sentiment::Positive);
        assert!(result.confidence > 0.5);
    }

    #[test]
    fn test_negative_sentiment() {
        let mut analyzer = SentimentAnalyzer::with_defaults();
        let result = analyzer
            .analyze(
                "This is terrible! I hate it so much! Bad awful horrible disgusting worst sad!",
                "user1",
            )
            .unwrap();

        assert_eq!(result.sentiment, Sentiment::Negative);
        assert!(result.confidence > 0.5);
    }

    #[test]
    fn test_neutral_sentiment() {
        let mut analyzer = SentimentAnalyzer::with_defaults();
        let result = analyzer
            .analyze("The product exists and has features.", "user1")
            .unwrap();

        assert_eq!(result.sentiment, Sentiment::Neutral);
    }

    #[test]
    fn test_language_detection() {
        let analyzer = SentimentAnalyzer::with_defaults();

        assert_eq!(analyzer.detect_language("The quick brown fox"), "en");
        assert_eq!(analyzer.detect_language("El rápido zorro marrón"), "es");
        assert_eq!(
            analyzer.detect_language("O rápido raposa marrom você"),
            "pt"
        );
    }

    #[test]
    fn test_repetitive_content_detection() {
        let mut analyzer = SentimentAnalyzer::with_defaults();

        // Send same text multiple times
        analyzer.analyze("Hello world", "user1").unwrap();
        analyzer.analyze("Hello world", "user1").unwrap();
        let result = analyzer.analyze("Hello world", "user1").unwrap();

        assert!(!result.fraud_indicators.is_empty());
    }

    #[test]
    fn test_rate_limiting() {
        let mut analyzer = SentimentAnalyzer::with_defaults();

        // Simulate 100 requests
        for i in 0..100 {
            analyzer
                .analyze(&format!("Message {}", i), "user1")
                .unwrap();
        }

        // 101st request should fail
        let result = analyzer.analyze("One more message", "user1");
        assert!(result.is_err());
    }

    #[test]
    fn test_batch_processing() {
        let mut analyzer = SentimentAnalyzer::with_defaults();

        let texts = vec![
            ("I love this!".to_string(), "user1".to_string()),
            ("This is terrible!".to_string(), "user2".to_string()),
            ("Neutral statement.".to_string(), "user3".to_string()),
        ];

        let results = analyzer.analyze_batch(texts).unwrap();
        assert_eq!(results.len(), 3);
    }
}
