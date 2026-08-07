//! Retrieval Augmented Generation (RAG) System
//! 
//! This module provides:
//! - Vector embeddings for documents and queries
//! - Similarity search and retrieval
//! - Context augmentation for LLM responses
//! - Integration with project knowledge base
//! - Hybrid search (semantic + keyword)

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::error::Result;

/// Document embedding
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentEmbedding {
    pub doc_id: String,
    pub embedding: Vec<f32>,
    pub content_hash: String,
    pub chunk_index: usize,
    pub total_chunks: usize,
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

/// RAG system for retrieval-augmented generation
pub struct RAGSystem {
    config: RAGConfig,
    embeddings: Arc<RwLock<HashMap<String, DocumentEmbedding>>>,
    documents: Arc<RwLock<HashMap<String, String>>>, // Simple document storage
    llm_client: Arc<super::llm_client::AdvancedLLMClient>,
}

impl RAGSystem {
    pub fn new(
        config: RAGConfig,
        llm_client: Arc<super::llm_client::AdvancedLLMClient>,
    ) -> Self {
        Self {
            config,
            embeddings: Arc::new(RwLock::new(HashMap::new())),
            documents: Arc::new(RwLock::new(HashMap::new())),
            llm_client,
        }
    }

    /// Add a document to the system
    pub async fn add_document(&self, doc_id: String, content: String) -> Result<()> {
        let chunks = self.chunk_document(&content, self.config.chunk_size, self.config.chunk_overlap);
        
        for (chunk_index, chunk) in chunks.iter().enumerate() {
            let embedding = self.generate_embedding(chunk).await?;
            
            let doc_embedding = DocumentEmbedding {
                doc_id: doc_id.clone(),
                embedding,
                content_hash: format!("{:x}", md5::compute(chunk.as_bytes())),
                chunk_index,
                total_chunks: chunks.len(),
            };

            let embedding_id = format!("{}-{}", doc_id, chunk_index);
            self.embeddings.write().await.insert(embedding_id, doc_embedding);
        }

        self.documents.write().await.insert(doc_id, content);
        Ok(())
    }

    /// Index all documents from knowledge base
    pub async fn index_documents(&self) -> Result<usize> {
        let docs = self.documents.read().await;
        let mut indexed_count = 0;

        for (doc_id, content) in docs.iter() {
            let chunks = self.chunk_document(content, self.config.chunk_size, self.config.chunk_overlap);
            
            for (chunk_index, chunk) in chunks.iter().enumerate() {
                let embedding = self.generate_embedding(chunk).await?;
                
                let doc_embedding = DocumentEmbedding {
                    doc_id: doc_id.clone(),
                    embedding,
                    content_hash: format!("{:x}", md5::compute(chunk.as_bytes())),
                    chunk_index,
                    total_chunks: chunks.len(),
                };

                let embedding_id = format!("{}-{}", doc_id, chunk_index);
                self.embeddings.write().await.insert(embedding_id, doc_embedding);
            }

            indexed_count += 1;
        }

        Ok(indexed_count)
    }

    /// Retrieve relevant documents for a query
    pub async fn retrieve(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let query_embedding = self.generate_embedding(query).await?;
        
        let embeddings = self.embeddings.read().await;
        let docs = self.documents.read().await;

        let mut results: Vec<RetrievalResult> = Vec::new();

        for (_embedding_id, doc_embedding) in embeddings.iter() {
            let similarity = self.cosine_similarity(&query_embedding, &doc_embedding.embedding);

            if similarity >= self.config.min_relevance_threshold {
                if let Some(content) = docs.get(&doc_embedding.doc_id) {
                    let chunk_content = self.extract_chunk(content, doc_embedding.chunk_index, self.config.chunk_size, self.config.chunk_overlap);
                    
                    results.push(RetrievalResult {
                        doc_id: doc_embedding.doc_id.clone(),
                        content: chunk_content,
                        relevance_score: similarity,
                        metadata: RetrievalMetadata {
                            doc_title: doc_embedding.doc_id.clone(),
                            doc_category: "document".to_string(),
                            chunk_index: doc_embedding.chunk_index,
                            similarity,
                        },
                    });
                }
            }
        }

        // Sort by relevance and limit results
        results.sort_by(|a, b| b.relevance_score.partial_cmp(&a.relevance_score).unwrap());
        results.truncate(self.config.top_k_results);

        Ok(results)
    }

    /// Generate augmented response using retrieved context
    pub async fn generate_augmented_response(
        &self,
        query: &str,
        max_context_length: usize,
    ) -> Result<String> {
        let retrieved_docs = self.retrieve(query).await?;
        
        if retrieved_docs.is_empty() {
            // No relevant context found, generate without augmentation
            return self.generate_without_context(query).await;
        }

        // Build context from retrieved documents
        let context = self.build_context(&retrieved_docs, max_context_length);
        
        // Generate response with context
        self.generate_with_context(query, &context).await
    }

    /// Hybrid search combining semantic and keyword search
    pub async fn hybrid_search(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let semantic_results = self.retrieve(query).await?;
        let keyword_results = self.keyword_search(query).await?;

        // Combine and re-rank results
        let mut combined: Vec<RetrievalResult> = Vec::new();
        
        for semantic_result in semantic_results {
            if let Some(keyword_result) = keyword_results.iter().find(|k| k.doc_id == semantic_result.doc_id) {
                combined.push(RetrievalResult {
                    relevance_score: (semantic_result.relevance_score * 0.7 + keyword_result.relevance_score * 0.3),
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

        combined.sort_by(|a, b| b.relevance_score.partial_cmp(&a.relevance_score).unwrap());
        combined.truncate(self.config.top_k_results);

        Ok(combined)
    }

    /// Generate embedding for text (simplified implementation)
    async fn generate_embedding(&self, text: &str) -> Result<Vec<f32>> {
        // In a real implementation, this would call an embedding API
        // For now, we'll use a simple hash-based embedding
        let mut embedding = Vec::with_capacity(1536); // OpenAI embedding size
        
        let bytes = text.as_bytes();
        for i in 0..1536 {
            let byte_index = i % bytes.len();
            let hash_val = (bytes[byte_index] as u32).wrapping_mul(i as u32 + 1);
            embedding.push((hash_val as f32) / u32::MAX as f32);
        }
        
        Ok(embedding)
    }

    /// Chunk document into smaller pieces
    fn chunk_document(&self, content: &str, chunk_size: usize, overlap: usize) -> Vec<String> {
        let words: Vec<&str> = content.split_whitespace().collect();
        let mut chunks = Vec::new();
        
        let mut start = 0;
        while start < words.len() {
            let end = (start + chunk_size).min(words.len());
            let chunk = words[start..end].join(" ");
            chunks.push(chunk);
            
            start += chunk_size - overlap;
            if start >= words.len() {
                break;
            }
        }
        
        chunks
    }

    /// Extract specific chunk from document
    fn extract_chunk(&self, content: &str, chunk_index: usize, chunk_size: usize, overlap: usize) -> String {
        let words: Vec<&str> = content.split_whitespace().collect();
        let start = chunk_index * (chunk_size - overlap);
        let end = (start + chunk_size).min(words.len());
        
        if start < words.len() {
            words[start..end].join(" ")
        } else {
            String::new()
        }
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

    /// Generate response with context
    async fn generate_with_context(&self, query: &str, context: &str) -> Result<String> {
        let system_prompt = "You are an intelligent assistant with access to relevant project documentation. \
        Use the provided context to answer questions accurately and comprehensively. \
        If the context doesn't contain relevant information, acknowledge this and provide your best response based on general knowledge.";

        let user_prompt = format!(
            "Context:\n{}\n\nQuestion: {}\n\nAnswer:",
            context, query
        );

        let messages = vec![
            super::llm_client::ChatMessage {
                role: super::llm_client::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            super::llm_client::ChatMessage {
                role: super::llm_client::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = super::llm_client::GenerationParams {
            temperature: 0.3,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Generate response without context
    async fn generate_without_context(&self, query: &str) -> Result<String> {
        let system_prompt = "You are an intelligent assistant. Provide accurate and helpful responses.";

        let messages = vec![
            super::llm_client::ChatMessage {
                role: super::llm_client::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            super::llm_client::ChatMessage {
                role: super::llm_client::MessageRole::User,
                content: query.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = super::llm_client::GenerationParams::default();
        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Keyword-based search (fallback)
    async fn keyword_search(&self, query: &str) -> Result<Vec<RetrievalResult>> {
        let docs = self.documents.read().await;
        let query_lower = query.to_lowercase();
        let query_words: Vec<&str> = query_lower.split_whitespace().collect();

        let mut results: Vec<RetrievalResult> = Vec::new();

        for (doc_id, content) in docs.iter() {
            let content_lower = content.to_lowercase();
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
                    content: content.clone(),
                    relevance_score: match_score,
                    metadata: RetrievalMetadata {
                        doc_title: doc_id.clone(),
                        doc_category: "document".to_string(),
                        chunk_index: 0,
                        similarity: match_score,
                    },
                });
            }
        }

        results.sort_by(|a, b| b.relevance_score.partial_cmp(&a.relevance_score).unwrap());
        results.truncate(self.config.top_k_results);

        Ok(results)
    }

    /// Get embedding statistics
    pub async fn get_embedding_stats(&self) -> EmbeddingStats {
        let embeddings = self.embeddings.read().await;
        let total_embeddings = embeddings.len();
        let unique_docs = embeddings.values()
            .map(|e| e.doc_id.clone())
            .collect::<std::collections::HashSet<_>>()
            .len();

        EmbeddingStats {
            total_embeddings,
            unique_documents: unique_docs,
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
    fn test_chunk_document() {
        let content = "This is a test document with several words that should be chunked properly";
        let rag = RAGSystem::new(
            RAGConfig::default(),
            Arc::new(crate::llm_integration::llm_client::AdvancedLLMClient::new(
                crate::llm_integration::llm_client::LLMConfig::default()
            )),
        );
        
        let result = rag.chunk_document(content, 10, 2);
        assert!(!result.is_empty());
    }

    #[test]
    fn test_cosine_similarity() {
        let rag = RAGSystem::new(
            RAGConfig::default(),
            Arc::new(crate::llm_integration::llm_client::AdvancedLLMClient::new(
                crate::llm_integration::llm_client::LLMConfig::default()
            )),
        );
        
        let vec1 = vec![1.0, 0.0, 0.0];
        let vec2 = vec![1.0, 0.0, 0.0];
        let similarity = rag.cosine_similarity(&vec1, &vec2);
        assert!((similarity - 1.0).abs() < 0.01);
    }
}
