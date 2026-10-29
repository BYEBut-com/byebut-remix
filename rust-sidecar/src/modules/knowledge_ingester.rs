//! Knowledge Ingester - Extract knowledge from external APIs for local processing
//!
//! This module is responsible for extracting knowledge, patterns, and capabilities
//! from free-tier APIs (Groq, Together AI, Hugging Face, etc.) and storing them
//! locally for autonomous Rust agent operation.
//!
//! IMPORTANT: This module is ONLY used in the extraction phase. Once knowledge is
//! extracted and processed, agents operate 100% locally with zero egress.
//!
//! Data Sovereignty: All extracted knowledge remains within national territory.
//! No user data ever leaves the local environment during autonomous operation.

use crate::error::{Result, SidecarError};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

/// Configuration for Knowledge Ingester
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngesterConfig {
    pub storage_path: PathBuf,
    pub groq_api_key: Option<String>,
    pub together_api_key: Option<String>,
    pub hf_token: Option<String>,
    pub enable_groq: bool,
    pub enable_together: bool,
    pub enable_hf: bool,
    pub max_concurrent_requests: usize,
}

impl Default for IngesterConfig {
    fn default() -> Self {
        Self {
            storage_path: PathBuf::from("data/knowledge/raw"),
            groq_api_key: std::env::var("GROQ_API_KEY").ok(),
            together_api_key: std::env::var("TOGETHER_API_KEY").ok(),
            hf_token: std::env::var("HF_TOKEN").ok(),
            enable_groq: true,
            enable_together: true,
            enable_hf: true,
            max_concurrent_requests: 5,
        }
    }
}

/// Reasoning pattern extracted from LLM responses
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReasoningPattern {
    pub id: String,
    pub prompt: String,
    pub response: String,
    pub reasoning_steps: Vec<String>,
    pub category: String,
    pub confidence: f32,
    pub extracted_at: DateTime<Utc>,
    pub source: KnowledgeSource,
}

/// Knowledge source identifier
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum KnowledgeSource {
    Groq,
    TogetherAI,
    HuggingFace,
    VertexAI,
    Local,
}

/// Embedding vector with metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Embedding {
    pub id: String,
    pub text: String,
    pub vector: Vec<f32>,
    pub model: String,
    pub extracted_at: DateTime<Utc>,
    pub source: KnowledgeSource,
}

/// Model download result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelDownload {
    pub model_id: String,
    pub local_path: PathBuf,
    pub size_bytes: u64,
    pub downloaded_at: DateTime<Utc>,
    pub source: KnowledgeSource,
}

/// Knowledge chunk for storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeChunk {
    pub id: String,
    pub content: String,
    pub metadata: HashMap<String, String>,
    pub chunk_type: ChunkType,
    pub extracted_at: DateTime<Utc>,
    pub source: KnowledgeSource,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ChunkType {
    Reasoning,
    Embedding,
    Pattern,
    Rule,
    Lexicon,
}

/// Extraction statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractionStats {
    pub total_patterns_extracted: usize,
    pub total_embeddings_extracted: usize,
    pub total_models_downloaded: usize,
    pub total_chunks_stored: usize,
    pub extraction_duration_secs: f64,
    pub sources_used: Vec<KnowledgeSource>,
}

/// Knowledge Ingester - Extracts knowledge from external APIs
pub struct KnowledgeIngester {
    config: IngesterConfig,
    groq_client: Option<reqwest::Client>,
    together_client: Option<reqwest::Client>,
    hf_client: Option<reqwest::Client>,
}

impl KnowledgeIngester {
    /// Create a new Knowledge Ingester with configuration
    pub fn new(config: IngesterConfig) -> Result<Self> {
        // Create storage directory if it doesn't exist
        std::fs::create_dir_all(&config.storage_path).map_err(SidecarError::Io)?;

        let groq_client = if config.enable_groq && config.groq_api_key.is_some() {
            Some(reqwest::Client::new())
        } else {
            None
        };

        let together_client = if config.enable_together && config.together_api_key.is_some() {
            Some(reqwest::Client::new())
        } else {
            None
        };

        let hf_client = if config.enable_hf && config.hf_token.is_some() {
            Some(reqwest::Client::new())
        } else {
            None
        };

        Ok(Self {
            config,
            groq_client,
            together_client,
            hf_client,
        })
    }

    /// Extract reasoning patterns from Groq
    pub async fn extract_groq_reasoning(
        &self,
        prompts: Vec<String>,
    ) -> Result<Vec<ReasoningPattern>> {
        if self.groq_client.is_none() || self.config.groq_api_key.is_none() {
            tracing::warn!("Groq client not configured, skipping extraction");
            return Ok(Vec::new());
        }

        let client = self.groq_client.as_ref().unwrap();
        let api_key = self.config.groq_api_key.as_ref().unwrap();
        let mut patterns = Vec::new();

        for (idx, prompt) in prompts.iter().enumerate() {
            tracing::info!(
                "Extracting reasoning from Groq for prompt {}/{}",
                idx + 1,
                prompts.len()
            );

            let response = client
                .post("https://api.groq.com/openai/v1/chat/completions")
                .header("Authorization", format!("Bearer {}", api_key))
                .json(&serde_json::json!({
                    "model": "llama-3.1-8b-instant",
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are a reasoning assistant. Think step by step and explain your reasoning clearly."
                        },
                        {
                            "role": "user",
                            "content": prompt
                        }
                    ],
                    "temperature": 0.7,
                    "max_tokens": 1024
                }))
                .send()
                .await
                .map_err(|e| SidecarError::network(format!("Groq API request failed: {}", e)))?;

            if response.status().is_success() {
                let text = response.text().await.map_err(|e| {
                    SidecarError::network(format!("Failed to read response: {}", e))
                })?;

                let json: serde_json::Value =
                    serde_json::from_str(&text).map_err(SidecarError::Serialization)?;

                if let Some(content) = json["choices"][0]["message"]["content"].as_str() {
                    patterns.push(ReasoningPattern {
                        id: format!("groq-reasoning-{}", uuid::Uuid::new_v4()),
                        prompt: prompt.clone(),
                        response: content.to_string(),
                        reasoning_steps: self.extract_reasoning_steps(content),
                        category: self.categorize_reasoning(content),
                        confidence: 0.85,
                        extracted_at: Utc::now(),
                        source: KnowledgeSource::Groq,
                    });
                }
            } else {
                tracing::warn!("Groq API returned error: {}", response.status());
            }
        }

        Ok(patterns)
    }

    /// Extract embeddings from Together AI
    pub async fn extract_together_embeddings(&self, texts: Vec<String>) -> Result<Vec<Embedding>> {
        if self.together_client.is_none() || self.config.together_api_key.is_none() {
            tracing::warn!("Together AI client not configured, skipping extraction");
            return Ok(Vec::new());
        }

        let client = self.together_client.as_ref().unwrap();
        let api_key = self.config.together_api_key.as_ref().unwrap();
        let mut embeddings = Vec::new();

        for (idx, text) in texts.iter().enumerate() {
            tracing::info!(
                "Extracting embedding from Together AI for text {}/{}",
                idx + 1,
                texts.len()
            );

            let response = client
                .post("https://api.together.xyz/v1/embeddings")
                .header("Authorization", format!("Bearer {}", api_key))
                .json(&serde_json::json!({
                    "model": "togethercomputer/m2-bert-80M-2k-retrieval",
                    "input": text
                }))
                .send()
                .await
                .map_err(|e| {
                    SidecarError::network(format!("Together AI API request failed: {}", e))
                })?;

            if response.status().is_success() {
                let text = response.text().await.map_err(|e| {
                    SidecarError::network(format!("Failed to read response: {}", e))
                })?;

                let json: serde_json::Value =
                    serde_json::from_str(&text).map_err(SidecarError::Serialization)?;

                if let Some(embedding_array) = json["data"][0]["embedding"].as_array() {
                    let vector: Vec<f32> = embedding_array
                        .iter()
                        .filter_map(|v| v.as_f64())
                        .map(|v| v as f32)
                        .collect();

                    embeddings.push(Embedding {
                        id: format!("together-embedding-{}", uuid::Uuid::new_v4()),
                        text: text.clone(),
                        vector,
                        model: "togethercomputer/m2-bert-80M-2k-retrieval".to_string(),
                        extracted_at: Utc::now(),
                        source: KnowledgeSource::TogetherAI,
                    });
                }
            } else {
                tracing::warn!("Together AI API returned error: {}", response.status());
            }
        }

        Ok(embeddings)
    }

    /// Download model from Hugging Face
    pub async fn download_hf_model(&self, model_id: &str) -> Result<ModelDownload> {
        if self.hf_client.is_none() || self.config.hf_token.is_none() {
            return Err(SidecarError::configuration(
                "Hugging Face client not configured",
            ));
        }

        tracing::info!("Downloading model {} from Hugging Face", model_id);

        // Use hf-hub crate for actual download
        let api = hf_hub::api::tokio::Api::new()
            .map_err(|e| SidecarError::network(format!("Failed to create HF API: {}", e)))?;

        let repo = api.model(model_id.to_string());

        // Download model weights
        let weights_path = repo.get("model.safetensors").await.map_err(|e| {
            SidecarError::network(format!("Failed to download model weights: {}", e))
        })?;

        // Get file size
        let metadata = std::fs::metadata(&weights_path).map_err(SidecarError::Io)?;

        // Copy to our storage path
        let local_filename = model_id.replace('/', "_");
        let local_path = self
            .config
            .storage_path
            .join(format!("{}.safetensors", local_filename));

        std::fs::copy(&weights_path, &local_path).map_err(SidecarError::Io)?;

        Ok(ModelDownload {
            model_id: model_id.to_string(),
            local_path,
            size_bytes: metadata.len(),
            downloaded_at: Utc::now(),
            source: KnowledgeSource::HuggingFace,
        })
    }

    /// Extract reasoning steps from response text
    fn extract_reasoning_steps(&self, response: &str) -> Vec<String> {
        let mut steps = Vec::new();

        // Look for numbered steps or bullet points
        for line in response.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("1.")
                || trimmed.starts_with("2.")
                || trimmed.starts_with("3.")
                || trimmed.starts_with("- ")
                || trimmed.starts_with("* ")
            {
                steps.push(trimmed.to_string());
            }
        }

        // If no explicit steps found, split by sentences
        if steps.is_empty() {
            for sentence in response.split('.') {
                let trimmed = sentence.trim();
                if !trimmed.is_empty() && trimmed.len() > 10 {
                    steps.push(format!("{}.", trimmed));
                }
            }
        }

        steps
    }

    /// Categorize reasoning by content analysis
    fn categorize_reasoning(&self, response: &str) -> String {
        let lower = response.to_lowercase();

        if lower.contains("safety") || lower.contains("risk") || lower.contains("danger") {
            "safety_reasoning".to_string()
        } else if lower.contains("habit") || lower.contains("routine") || lower.contains("pattern")
        {
            "habit_reasoning".to_string()
        } else if lower.contains("emotion")
            || lower.contains("feeling")
            || lower.contains("sentiment")
        {
            "emotion_reasoning".to_string()
        } else if lower.contains("rule") || lower.contains("policy") || lower.contains("guideline")
        {
            "rule_reasoning".to_string()
        } else {
            "general_reasoning".to_string()
        }
    }

    /// Store extracted knowledge to disk
    pub fn store_knowledge(
        &self,
        patterns: &[ReasoningPattern],
        embeddings: &[Embedding],
    ) -> Result<()> {
        let patterns_path = self.config.storage_path.join("reasoning_patterns.json");
        let embeddings_path = self.config.storage_path.join("embeddings.json");

        // Store patterns
        serde_json::to_writer_pretty(
            std::fs::File::create(&patterns_path).map_err(SidecarError::Io)?,
            patterns,
        )
        .map_err(SidecarError::Serialization)?;

        // Store embeddings
        serde_json::to_writer_pretty(
            std::fs::File::create(&embeddings_path).map_err(SidecarError::Io)?,
            embeddings,
        )
        .map_err(SidecarError::Serialization)?;

        tracing::info!(
            "Stored {} patterns and {} embeddings to disk",
            patterns.len(),
            embeddings.len()
        );

        Ok(())
    }

    /// Run full extraction pipeline
    pub async fn extract_all(
        &self,
        reasoning_prompts: Vec<String>,
        embedding_texts: Vec<String>,
    ) -> Result<ExtractionStats> {
        let start = std::time::Instant::now();
        let mut stats = ExtractionStats {
            total_patterns_extracted: 0,
            total_embeddings_extracted: 0,
            total_models_downloaded: 0,
            total_chunks_stored: 0,
            extraction_duration_secs: 0.0,
            sources_used: Vec::new(),
        };

        // Extract reasoning patterns
        if self.config.enable_groq {
            let patterns = self.extract_groq_reasoning(reasoning_prompts).await?;
            stats.total_patterns_extracted = patterns.len();
            if !patterns.is_empty() {
                stats.sources_used.push(KnowledgeSource::Groq);
            }
        }

        // Extract embeddings
        if self.config.enable_together {
            let embeddings = self.extract_together_embeddings(embedding_texts).await?;
            stats.total_embeddings_extracted = embeddings.len();
            if !embeddings.is_empty() {
                stats.sources_used.push(KnowledgeSource::TogetherAI);
            }
        }

        // Download essential model (BERT multilingual for local processing)
        if self.config.enable_hf {
            match self.download_hf_model("bert-base-multilingual-cased").await {
                Ok(model) => {
                    stats.total_models_downloaded = 1;
                    stats.sources_used.push(KnowledgeSource::HuggingFace);
                    tracing::info!(
                        "Downloaded model: {} ({} bytes)",
                        model.model_id,
                        model.size_bytes
                    );
                }
                Err(e) => {
                    tracing::warn!("Failed to download HF model: {}", e);
                }
            }
        }

        stats.extraction_duration_secs = start.elapsed().as_secs_f64();
        stats.total_chunks_stored =
            stats.total_patterns_extracted + stats.total_embeddings_extracted;

        Ok(stats)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ingester_config_default() {
        let config = IngesterConfig::default();
        assert_eq!(config.storage_path, PathBuf::from("data/knowledge/raw"));
        assert!(config.enable_groq);
        assert!(config.enable_together);
        assert!(config.enable_hf);
    }

    #[test]
    fn test_reasoning_step_extraction() {
        let ingester = KnowledgeIngester::new(IngesterConfig::default()).unwrap();
        let response =
            "First, analyze the problem. Second, identify key factors. Third, propose solution.";
        let steps = ingester.extract_reasoning_steps(response);
        assert_eq!(steps.len(), 3);
    }

    #[test]
    fn test_reasoning_categorization() {
        let ingester = KnowledgeIngester::new(IngesterConfig::default()).unwrap();

        assert_eq!(
            ingester.categorize_reasoning("Safety risk detected in the system"),
            "safety_reasoning"
        );
        assert_eq!(
            ingester.categorize_reasoning("Habit formation requires consistency"),
            "habit_reasoning"
        );
        assert_eq!(
            ingester.categorize_reasoning("The user is feeling sad today"),
            "emotion_reasoning"
        );
        assert_eq!(
            ingester.categorize_reasoning("General reasoning about the topic"),
            "general_reasoning"
        );
    }
}
