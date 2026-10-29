//! Local Knowledge Base - Persistent storage for extracted knowledge
//!
//! This module provides a local SQLite-based knowledge base with vector search
//! capabilities. All knowledge remains within national territory - zero egress.
//!
//! This is the foundation for autonomous Rust agent operation.

use crate::error::{Result, SidecarError};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::collections::HashMap;
use std::path::PathBuf;

/// Configuration for Local Knowledge Base
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeBaseConfig {
    pub db_path: PathBuf,
    pub max_embeddings: usize,
    pub max_patterns: usize,
}

impl Default for KnowledgeBaseConfig {
    fn default() -> Self {
        Self {
            db_path: PathBuf::from("data/knowledge/local_knowledge.db"),
            max_embeddings: 100_000,
            max_patterns: 50_000,
        }
    }
}

/// Knowledge chunk with metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeChunk {
    pub id: String,
    pub content: String,
    pub chunk_type: String,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
    pub embedding: Option<Vec<f32>>,
}

/// Search result with similarity score
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub chunk: KnowledgeChunk,
    pub similarity: f32,
}

pub struct ReasoningPatternInput {
    pub id: String,
    pub prompt: String,
    pub response: String,
    pub category: String,
    pub reasoning_steps: Vec<String>,
    pub confidence: f32,
    pub created_at: DateTime<Utc>,
    pub source: String,
}

/// Local Knowledge Base with SQLite storage
pub struct LocalKnowledgeBase {
    pool: SqlitePool,
    config: KnowledgeBaseConfig,
}

impl LocalKnowledgeBase {
    /// Create a new Local Knowledge Base
    pub async fn new(config: KnowledgeBaseConfig) -> Result<Self> {
        // Create database directory if it doesn't exist
        if let Some(parent) = config.db_path.parent() {
            std::fs::create_dir_all(parent).map_err(SidecarError::Io)?;
        }

        // Create SQLite connection pool
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect(&format!("sqlite:{}", config.db_path.display()))
            .await
            .map_err(SidecarError::Database)?;

        let kb = Self { pool, config };

        // Initialize schema
        kb.init_schema().await?;

        Ok(kb)
    }

    /// Initialize database schema
    async fn init_schema(&self) -> Result<()> {
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS knowledge_chunks (
                id TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                chunk_type TEXT NOT NULL,
                metadata TEXT NOT NULL,
                created_at TEXT NOT NULL,
                embedding BLOB
            )
            "#,
        )
        .execute(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS knowledge_patterns (
                id TEXT PRIMARY KEY,
                prompt TEXT NOT NULL,
                response TEXT NOT NULL,
                category TEXT NOT NULL,
                reasoning_steps TEXT NOT NULL,
                confidence REAL NOT NULL,
                created_at TEXT NOT NULL,
                source TEXT NOT NULL
            )
            "#,
        )
        .execute(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        // Create indexes for search
        sqlx::query("CREATE INDEX IF NOT EXISTS idx_chunk_type ON knowledge_chunks(chunk_type)")
            .execute(&self.pool)
            .await
            .map_err(SidecarError::Database)?;

        sqlx::query(
            "CREATE INDEX IF NOT EXISTS idx_pattern_category ON knowledge_patterns(category)",
        )
        .execute(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        tracing::info!("Knowledge base schema initialized");
        Ok(())
    }

    /// Store a knowledge chunk with optional embedding
    pub async fn store_chunk(&self, chunk: KnowledgeChunk) -> Result<()> {
        let metadata_json =
            serde_json::to_string(&chunk.metadata).map_err(SidecarError::Serialization)?;

        let embedding_blob = chunk
            .embedding
            .as_ref()
            .map(|embedding| serialize_embedding(embedding));

        sqlx::query(
            r#"
            INSERT OR REPLACE INTO knowledge_chunks 
            (id, content, chunk_type, metadata, created_at, embedding)
            VALUES (?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&chunk.id)
        .bind(&chunk.content)
        .bind(&chunk.chunk_type)
        .bind(&metadata_json)
        .bind(chunk.created_at.to_rfc3339())
        .bind(embedding_blob)
        .execute(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        tracing::debug!("Stored chunk: {}", chunk.id);
        Ok(())
    }

    /// Store a reasoning pattern
    pub async fn store_pattern(&self, pattern: ReasoningPatternInput) -> Result<()> {
        let pattern_id = pattern.id.clone();
        let steps_json =
            serde_json::to_string(&pattern.reasoning_steps).map_err(SidecarError::Serialization)?;

        sqlx::query(
            r#"
            INSERT OR REPLACE INTO knowledge_patterns 
            (id, prompt, response, category, reasoning_steps, confidence, created_at, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(pattern.id)
        .bind(pattern.prompt)
        .bind(pattern.response)
        .bind(pattern.category)
        .bind(&steps_json)
        .bind(pattern.confidence)
        .bind(pattern.created_at.to_rfc3339())
        .bind(pattern.source)
        .execute(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        tracing::debug!("Stored pattern: {}", pattern_id);
        Ok(())
    }

    /// Retrieve a chunk by ID
    pub async fn get_chunk(&self, id: &str) -> Result<Option<KnowledgeChunk>> {
        let row = sqlx::query_as::<_, (String, String, String, String, String, Option<Vec<u8>>)>(
            "SELECT id, content, chunk_type, metadata, created_at, embedding FROM knowledge_chunks WHERE id = ?"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        if let Some((id, content, chunk_type, metadata_json, created_at_str, embedding_blob)) = row
        {
            let metadata: HashMap<String, String> =
                serde_json::from_str(&metadata_json).map_err(SidecarError::Serialization)?;

            let created_at = DateTime::parse_from_rfc3339(&created_at_str)
                .map_err(|e| SidecarError::validation(format!("Invalid datetime: {}", e)))?
                .with_timezone(&Utc);

            let embedding = embedding_blob.as_deref().map(deserialize_embedding);

            Ok(Some(KnowledgeChunk {
                id,
                content,
                chunk_type,
                metadata,
                created_at,
                embedding,
            }))
        } else {
            Ok(None)
        }
    }

    /// Retrieve patterns by category
    pub async fn get_patterns_by_category(&self, category: &str) -> Result<Vec<PatternRecord>> {
        let rows = sqlx::query_as::<_, PatternRecord>(
            "SELECT id, prompt, response, category, reasoning_steps, confidence, created_at, source 
             FROM knowledge_patterns 
             WHERE category = ?"
        )
        .bind(category)
        .fetch_all(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        Ok(rows)
    }

    /// Semantic search using cosine similarity
    pub async fn semantic_search(
        &self,
        query_embedding: &[f32],
        top_k: usize,
    ) -> Result<Vec<SearchResult>> {
        // Fetch all chunks with embeddings
        let rows = sqlx::query_as::<_, (String, String, String, String, String, Vec<u8>)>(
            "SELECT id, content, chunk_type, metadata, created_at, embedding 
             FROM knowledge_chunks 
             WHERE embedding IS NOT NULL",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        let mut results = Vec::new();

        for (id, content, chunk_type, metadata_json, created_at_str, embedding_blob) in rows {
            let embedding = deserialize_embedding(&embedding_blob);
            let similarity = cosine_similarity(query_embedding, &embedding);

            let metadata: HashMap<String, String> =
                serde_json::from_str(&metadata_json).map_err(SidecarError::Serialization)?;

            let created_at = DateTime::parse_from_rfc3339(&created_at_str)
                .map_err(|e| SidecarError::validation(format!("Invalid datetime: {}", e)))?
                .with_timezone(&Utc);

            results.push(SearchResult {
                chunk: KnowledgeChunk {
                    id,
                    content,
                    chunk_type,
                    metadata,
                    created_at,
                    embedding: Some(embedding),
                },
                similarity,
            });
        }

        // Sort by similarity (descending)
        results.sort_by(|a, b| {
            b.similarity
                .partial_cmp(&a.similarity)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        // Return top_k results
        results.truncate(top_k);

        Ok(results)
    }

    /// Get statistics about the knowledge base
    pub async fn get_stats(&self) -> Result<KnowledgeBaseStats> {
        let chunk_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM knowledge_chunks")
            .fetch_one(&self.pool)
            .await
            .map_err(SidecarError::Database)?;

        let pattern_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM knowledge_patterns")
            .fetch_one(&self.pool)
            .await
            .map_err(SidecarError::Database)?;

        let embedding_count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM knowledge_chunks WHERE embedding IS NOT NULL")
                .fetch_one(&self.pool)
                .await
                .map_err(SidecarError::Database)?;

        Ok(KnowledgeBaseStats {
            total_chunks: chunk_count as usize,
            total_patterns: pattern_count as usize,
            total_embeddings: embedding_count as usize,
            db_path: self.config.db_path.clone(),
        })
    }

    /// Export all knowledge to JSON
    pub async fn export_all(&self) -> Result<KnowledgeDump> {
        let chunks = sqlx::query_as::<_, (String, String, String, String, String, Option<Vec<u8>>)>(
            "SELECT id, content, chunk_type, metadata, created_at, embedding FROM knowledge_chunks"
        )
        .fetch_all(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        let patterns = sqlx::query_as::<_, PatternRecord>(
            "SELECT id, prompt, response, category, reasoning_steps, confidence, created_at, source FROM knowledge_patterns"
        )
        .fetch_all(&self.pool)
        .await
        .map_err(SidecarError::Database)?;

        let mut knowledge_chunks = Vec::new();
        for (id, content, chunk_type, metadata_json, created_at_str, embedding_blob) in chunks {
            let metadata: HashMap<String, String> =
                serde_json::from_str(&metadata_json).map_err(SidecarError::Serialization)?;

            let created_at = DateTime::parse_from_rfc3339(&created_at_str)
                .map_err(|e| SidecarError::validation(format!("Invalid datetime: {}", e)))?
                .with_timezone(&Utc);

            let embedding = embedding_blob.as_deref().map(deserialize_embedding);

            knowledge_chunks.push(KnowledgeChunk {
                id,
                content,
                chunk_type,
                metadata,
                created_at,
                embedding,
            });
        }

        Ok(KnowledgeDump {
            chunks: knowledge_chunks,
            patterns,
            exported_at: Utc::now(),
        })
    }
}

/// Pattern record from database
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct PatternRecord {
    pub id: String,
    pub prompt: String,
    pub response: String,
    pub category: String,
    pub reasoning_steps: String, // JSON string
    pub confidence: f32,
    pub created_at: String,
    pub source: String,
}

/// Knowledge base statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeBaseStats {
    pub total_chunks: usize,
    pub total_patterns: usize,
    pub total_embeddings: usize,
    pub db_path: PathBuf,
}

/// Complete knowledge dump
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeDump {
    pub chunks: Vec<KnowledgeChunk>,
    pub patterns: Vec<PatternRecord>,
    pub exported_at: DateTime<Utc>,
}

/// Serialize embedding vector to bytes
fn serialize_embedding(embedding: &[f32]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(embedding.len() * 4);
    for &val in embedding {
        bytes.extend_from_slice(&val.to_le_bytes());
    }
    bytes
}

/// Deserialize embedding vector from bytes
fn deserialize_embedding(bytes: &[u8]) -> Vec<f32> {
    let mut embedding = Vec::with_capacity(bytes.len() / 4);
    for chunk in bytes.chunks_exact(4) {
        let val = f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
        embedding.push(val);
    }
    embedding
}

/// Calculate cosine similarity between two vectors
fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }

    let dot_product: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
    let norm_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
    let norm_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();

    if norm_a == 0.0 || norm_b == 0.0 {
        return 0.0;
    }

    dot_product / (norm_a * norm_b)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_knowledge_base_creation() {
        let config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"), // In-memory for testing
            ..Default::default()
        };

        let kb = LocalKnowledgeBase::new(config).await.unwrap();
        let stats = kb.get_stats().await.unwrap();

        assert_eq!(stats.total_chunks, 0);
        assert_eq!(stats.total_patterns, 0);
    }

    #[test]
    fn test_cosine_similarity() {
        let a = vec![1.0, 2.0, 3.0];
        let b = vec![1.0, 2.0, 3.0];
        let sim = cosine_similarity(&a, &b);
        assert!((sim - 1.0).abs() < 0.001);

        let c = vec![1.0, 0.0, 0.0];
        let d = vec![0.0, 1.0, 0.0];
        let sim_orthogonal = cosine_similarity(&c, &d);
        assert!((sim_orthogonal - 0.0).abs() < 0.001);
    }

    #[test]
    fn test_embedding_serialization() {
        let embedding = vec![1.0, 2.0, 3.0, 4.0];
        let bytes = serialize_embedding(&embedding);
        let deserialized = deserialize_embedding(&bytes);

        assert_eq!(embedding, deserialized);
    }
}
