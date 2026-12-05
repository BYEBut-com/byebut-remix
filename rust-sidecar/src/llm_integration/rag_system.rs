//! Retrieval Augmented Generation (RAG) System
//!
//! This module provides:
//! - Vector embeddings for documents and queries (REAL OpenAI embeddings)
//! - Similarity search and retrieval
//! - Context augmentation for LLM responses
//! - Integration with project knowledge base
//! - Hybrid search (semantic + keyword)
//! - Knowledge base loading from JSON

use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Knowledge base document
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeDocument {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: String,
    pub target_age: String,
    pub tags: Vec<String>,
}

/// Knowledge base structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeBase {
    pub documents: Vec<KnowledgeDocument>,
    pub metadata: KnowledgeMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeMetadata {
    pub version: String,
    pub last_updated: String,
    pub total_documents: usize,
    pub categories: Vec<String>,
}

/// Retrieval result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetrievalResult {
    pub doc_id: String,
    pub content: String,
    pub relevance_score: f32,
    pub metadata: RetrievalMetadata,
}

/// Retrieval metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetrievalMetadata {
    pub doc_title: String,
    pub doc_category: String,
    pub chunk_index: usize,
    pub similarity: f32,
}

/// RAG configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGConfig {
    pub embedding_model: String,
    pub chunk_size: usize,
    pub chunk_overlap: usize,
    pub top_k_results: usize,
    pub min_relevance_threshold: f32,
    pub use_hybrid_search: bool,
}

impl Default for RAGConfig {
    fn default() -> Self {
        Self {
            embedding_model: "text-embedding-ada-002".to_string(),
            chunk_size: 500,
            chunk_overlap: 50,
            top_k_results: 5,
            min_relevance_threshold: 0.5,
            use_hybrid_search: true,
        }
    }
}

/// RAG system for retrieval-augmented generation with REAL OpenAI embeddings
pub struct RAGSystem {
    config: RAGConfig,
    embeddings: Arc<RwLock<HashMap<String, Vec<f32>>>>, // doc_id -> embedding
    documents: Arc<RwLock<HashMap<String, KnowledgeDocument>>>, // doc_id -> document
    openai_api_key: Option<String>,
}

impl RAGSystem {
    pub fn new(config: RAGConfig) -> Self {
        let openai_api_key = std::env::var("OPENAI_API_KEY").ok();

        Self {
            config,
            embeddings: Arc::new(RwLock::new(HashMap::new())),
            documents: Arc::new(RwLock::new(HashMap::new())),
            openai_api_key,
        }
    }

    /// Load knowledge base from JSON file
    pub async fn load_knowledge_base(&self, json_path: &str) -> Result<usize> {
        let json_content = tokio::fs::read_to_string(json_path).await?;
        let knowledge_base: KnowledgeBase = serde_json::from_str(&json_content)?;

        let mut docs = self.documents.write().await;
        let mut loaded_count = 0;

        for doc in knowledge_base.documents {
            docs.insert(doc.id.clone(), doc);
            loaded_count += 1;
        }

        tracing::info!("Loaded {} documents from knowledge base", loaded_count);
        Ok(loaded_count)
    }

    /// Generate embeddings for all loaded documents using OpenAI
    pub async fn index_documents(&self) -> Result<usize> {
        let docs = self.documents.read().await;
        let mut indexed_count = 0;

        for (doc_id, doc) in docs.iter() {
            if let Some(embedding) = self.generate_openai_embedding(&doc.content).await? {
                let mut embeddings = self.embeddings.write().await;
                embeddings.insert(doc_id.clone(), embedding);
                indexed_count += 1;
            }
        }

        tracing::info!("Indexed {} documents with OpenAI embeddings", indexed_count);
        Ok(indexed_count)
    }

    /// Retrieve relevant documents for a query using REAL OpenAI embeddings
    pub async fn retrieve(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let query_embedding = self
            .generate_openai_embedding(query)
            .await?
            .ok_or_else(|| anyhow::anyhow!("Failed to generate query embedding"))?;

        let embeddings = self.embeddings.read().await;
        let docs = self.documents.read().await;

        let mut results: Vec<RetrievalResult> = Vec::new();

        for (doc_id, doc_embedding) in embeddings.iter() {
            let similarity = self.cosine_similarity(&query_embedding, doc_embedding);

            if similarity >= self.config.min_relevance_threshold {
                if let Some(doc) = docs.get(doc_id) {
                    results.push(RetrievalResult {
                        doc_id: doc_id.clone(),
                        content: doc.content.clone(),
                        relevance_score: similarity,
                        metadata: RetrievalMetadata {
                            doc_title: doc.title.clone(),
                            doc_category: doc.category.clone(),
                            chunk_index: 0,
                            similarity,
                        },
                    });
                }
            }
        }

        // Sort by relevance and limit results
        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(self.config.top_k_results);

        Ok(results)
    }

    /// Generate augmented response using retrieved context (for external LLM to use)
    pub async fn build_context_for_query(
        &self,
        query: &str,
        max_context_length: usize,
    ) -> Result<String> {
        let retrieved_docs = self.retrieve(query).await?;

        if retrieved_docs.is_empty() {
            return Ok(String::from("No relevant context found in knowledge base."));
        }

        Ok(self.build_context(&retrieved_docs, max_context_length))
    }

    /// Hybrid search combining semantic and keyword search
    pub async fn hybrid_search(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let semantic_results = self.retrieve(query).await?;
        let keyword_results = self.keyword_search(query).await?;

        // Combine and re-rank results
        let mut combined: Vec<RetrievalResult> = Vec::new();

        for semantic_result in semantic_results {
            if let Some(keyword_result) = keyword_results
                .iter()
                .find(|k| k.doc_id == semantic_result.doc_id)
            {
                combined.push(RetrievalResult {
                    relevance_score: (semantic_result.relevance_score * 0.7
                        + keyword_result.relevance_score * 0.3),
                    ..semantic_result
                });
            } else {
                combined.push(semantic_result);
            }
        }

        // Add keyword-only results
        for keyword_result in keyword_results {
            if !combined.iter().any(|r| r.doc_id == keyword_result.doc_id) {
                combined.push(RetrievalResult {
                    relevance_score: keyword_result.relevance_score * 0.5,
                    ..keyword_result
                });
            }
        }

        combined.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        combined.truncate(self.config.top_k_results);

        Ok(combined)
    }

    /// Generate REAL OpenAI embedding for text
    async fn generate_openai_embedding(&self, text: &str) -> Result<Option<Vec<f32>>> {
        let api_key = match &self.openai_api_key {
            Some(key) => key,
            None => {
                tracing::warn!("OpenAI API key not configured, using fallback embeddings");
                return Ok(Some(self.generate_fallback_embedding(text)));
            }
        };

        let client = reqwest::Client::new();
        let response = client
            .post("https://api.openai.com/v1/embeddings")
            .header("Authorization", format!("Bearer {}", api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": "text-embedding-ada-002",
                "input": text
            }))
            .send()
            .await
            .map_err(|e| anyhow::anyhow!("OpenAI embedding request failed: {}", e))?;

        if !response.status().is_success() {
            tracing::warn!("OpenAI embedding API returned error, using fallback");
            return Ok(Some(self.generate_fallback_embedding(text)));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| anyhow::anyhow!("Failed to parse OpenAI embedding response: {}", e))?;

        let embedding = response_json["data"][0]["embedding"]
            .as_array()
            .ok_or_else(|| anyhow::anyhow!("Invalid OpenAI embedding response format"))?;

        let embedding_vec: Vec<f32> = embedding
            .iter()
            .map(|v| v.as_f64().unwrap_or(0.0) as f32)
            .collect();

        Ok(Some(embedding_vec))
    }

    /// Generate fallback embedding (simple hash-based) when OpenAI is not available
    fn generate_fallback_embedding(&self, text: &str) -> Vec<f32> {
        let mut embedding = Vec::with_capacity(1536);
        let bytes = text.as_bytes();

        for i in 0..1536 {
            let byte_index = i % bytes.len();
            let hash_val = (bytes[byte_index] as u32).wrapping_mul(i as u32 + 1);
            embedding.push((hash_val as f32) / u32::MAX as f32);
        }

        embedding
    }

    /// Calculate cosine similarity between two embeddings
    fn cosine_similarity(&self, a: &[f32], b: &[f32]) -> f32 {
        if a.len() != b.len() || a.is_empty() {
            return 0.0;
        }

        let dot_product: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
        let norm_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
        let norm_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();

        if norm_a == 0.0 || norm_b == 0.0 {
            0.0
        } else {
            dot_product / (norm_a * norm_b)
        }
    }

    /// Build context string from retrieved documents
    fn build_context(&self, results: &[RetrievalResult], max_length: usize) -> String {
        let mut context = String::new();
        let mut current_length = 0;

        for result in results {
            let doc_context = format!(
                "Document: {}\nCategory: {}\nRelevance: {:.2}\nContent: {}\n\n",
                result.metadata.doc_title,
                result.metadata.doc_category,
                result.relevance_score,
                result.content
            );

            if current_length + doc_context.len() > max_length {
                break;
            }

            context.push_str(&doc_context);
            current_length += doc_context.len();
        }

        context
    }

    /// Keyword-based search (fallback)
    async fn keyword_search(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let docs = self.documents.read().await;
        let query_lower = query.to_lowercase();
        let query_words: Vec<&str> = query_lower.split_whitespace().collect();

        let mut results: Vec<RetrievalResult> = Vec::new();

        for (doc_id, doc) in docs.iter() {
            let content_lower = doc.content.to_lowercase();
            let mut match_score = 0.0;

            for word in &query_words {
                if content_lower.contains(word) {
                    match_score += 1.0;
                }
            }

            if match_score > 0.0 {
                match_score /= query_words.len() as f32; // Normalize

                results.push(RetrievalResult {
                    doc_id: doc_id.clone(),
                    content: doc.content.clone(),
                    relevance_score: match_score,
                    metadata: RetrievalMetadata {
                        doc_title: doc.title.clone(),
                        doc_category: doc.category.clone(),
                        chunk_index: 0,
                        similarity: match_score,
                    },
                });
            }
        }

        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(self.config.top_k_results);

        Ok(results)
    }

    /// Get embedding statistics
    pub async fn get_embedding_stats(&self) -> EmbeddingStats {
        let embeddings = self.embeddings.read().await;
        let docs = self.documents.read().await;

        EmbeddingStats {
            total_embeddings: embeddings.len(),
            unique_documents: docs.len(),
            embedding_dimension: 1536,
            last_updated: chrono::Utc::now().to_rfc3339(),
        }
    }
}

/// Embedding statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmbeddingStats {
    pub total_embeddings: usize,
    pub unique_documents: usize,
    pub embedding_dimension: usize,
    pub last_updated: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cosine_similarity() {
        let rag = RAGSystem::new(RAGConfig::default());

        let vec1 = vec![1.0, 0.0, 0.0];
        let vec2 = vec![1.0, 0.0, 0.0];
        let similarity = rag.cosine_similarity(&vec1, &vec2);
        assert!((similarity - 1.0).abs() < 0.01);
    }

    #[test]
    fn test_fallback_embedding() {
        let rag = RAGSystem::new(RAGConfig::default());
        let embedding = rag.generate_fallback_embedding("test text");
        assert_eq!(embedding.len(), 1536);
    }
}
