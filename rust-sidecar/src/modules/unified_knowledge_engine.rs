//! Unified Knowledge Engine - Fusión de 5 sistemas de conocimiento
//!
//! Este módulo consolida:
//! - Universal Knowledge Graph (grafo unificado)
//! - Hybrid RAG (local + cloud RAG)
//! - Knowledge Synthesizer (synthesis)
//! - Knowledge Ingester (ingestion)
//! - Local Knowledge (local storage)

use crate::error::{Result, SidecarError};
use futures::FutureExt;
// 1. KnowledgeIngester: Extrae conocimiento de APIs externas (Groq, Together AI, HF)
// 2. LocalKnowledgeBase: Almacena conocimiento localmente (SQLite + embeddings)
// 3. UniversalKnowledgeGraph: Grafo in-memory conectando todo el conocimiento
// 4. HybridRAG: Sistema híbrido de retrieval con thresholds adaptativos
// 5. KnowledgeSynthesizer: Convierte conocimiento en código Rust ejecutable
//
// DATA SOVEREIGNTY: Todo el conocimiento permanece dentro del territorio nacional.
// Zero egress durante operación autónoma.
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, GenerationParams, MessageRole};
use crate::modules::intelligence_engine::{LocalAiClassifier, LocalAiEvaluation, RiskSeverity};
use crate::modules::multi_agent_capture::AgentType;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info};
use uuid::Uuid;

// ============================================================================
// SECCIÓN 1: LOCAL KNOWLEDGE BASE (Almacenamiento SQLite)
// ============================================================================

/// Configuración para Local Knowledge Base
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

/// Knowledge chunk con metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeChunk {
    pub id: String,
    pub content: String,
    pub chunk_type: String,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
    pub embedding: Option<Vec<f32>>,
}

/// Search result con similarity score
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

/// Local Knowledge Base con SQLite storage
pub struct LocalKnowledgeBase {
    pool: SqlitePool,
    config: KnowledgeBaseConfig,
}

impl Clone for LocalKnowledgeBase {
    fn clone(&self) -> Self {
        Self {
            pool: self.pool.clone(),
            config: self.config.clone(),
        }
    }
}

impl LocalKnowledgeBase {
    /// Crear nueva Local Knowledge Base
    pub async fn new(config: KnowledgeBaseConfig) -> Result<Self> {
        if let Some(parent) = config.db_path.parent() {
            std::fs::create_dir_all(parent).map_err(SidecarError::Io)?;
        }

        // ":memory:" en SQLite es por-conexión: con >1 conexión cada una ve una
        // base distinta y el schema queda invisible para las demás queries.
        let max_connections = if config.db_path == PathBuf::from(":memory:") {
            1
        } else {
            5
        };
        let pool = SqlitePoolOptions::new()
            .max_connections(max_connections)
            .connect_with(
                sqlx::sqlite::SqliteConnectOptions::new()
                    .filename(&config.db_path)
                    .create_if_missing(true),
            )
            .await
            .map_err(SidecarError::Database)?;

        let kb = Self { pool, config };
        kb.init_schema().await?;
        Ok(kb)
    }

    /// Inicializar schema de base de datos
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

    /// Almacenar chunk con embedding opcional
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

    /// Almacenar reasoning pattern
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

    /// Recuperar chunk por ID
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

    /// Recuperar patrones por categoría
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

    /// Búsqueda semántica usando cosine similarity
    pub async fn semantic_search(
        &self,
        query_embedding: &[f32],
        top_k: usize,
    ) -> Result<Vec<SearchResult>> {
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

        results.sort_by(|a, b| {
            b.similarity
                .partial_cmp(&a.similarity)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(top_k);
        Ok(results)
    }

    /// Obtener estadísticas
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

    /// Exportar todo el conocimiento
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

/// Pattern record de base de datos
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct PatternRecord {
    pub id: String,
    pub prompt: String,
    pub response: String,
    pub category: String,
    pub reasoning_steps: String,
    pub confidence: f32,
    pub created_at: String,
    pub source: String,
}

/// Estadísticas de knowledge base
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeBaseStats {
    pub total_chunks: usize,
    pub total_patterns: usize,
    pub total_embeddings: usize,
    pub db_path: PathBuf,
}

/// Dump completo de conocimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeDump {
    pub chunks: Vec<KnowledgeChunk>,
    pub patterns: Vec<PatternRecord>,
    pub exported_at: DateTime<Utc>,
}

// ============================================================================
// SECCIÓN 2: UNIVERSAL KNOWLEDGE GRAPH (Grafo in-memory)
// ============================================================================

/// Categoría de conocimiento
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KnowledgeCategory {
    CodePattern,
    ArchitectureDiscovery,
    SecurityKnowledge,
    PredictionOutcome,
    BiologicalPattern,
    BlockchainKnowledge,
    DomainKnowledge,
    LessonLearned,
    ConfigKnowledge,
    ErrorResolution,
    StrategicInsight,
    VisualizationPattern,
    ColorScheme,
    ChartLayout,
}

/// Nodo del Knowledge Graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeNode {
    pub node_id: String,
    pub category: KnowledgeCategory,
    pub title: String,
    pub content: String,
    pub source_agent: AgentType,
    pub confidence: f64,
    pub tags: Vec<String>,
    pub related_files: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub last_accessed: DateTime<Utc>,
    pub access_count: u64,
    pub embedding: Vec<f32>,
    pub edges: Vec<KnowledgeEdge>,
}

/// Arista del Knowledge Graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEdge {
    pub target_node_id: String,
    pub relation: EdgeRelation,
    pub weight: f64,
}

/// Tipos de relación entre nodos
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EdgeRelation {
    CausedBy,
    Resolves,
    SimilarTo,
    Requires,
    Refines,
    Contradicts,
    Complements,
}

/// Resultado de búsqueda en el Knowledge Graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeSearchResult {
    pub node: KnowledgeNode,
    pub relevance_score: f64,
    pub match_reason: String,
}

/// Estadísticas del Knowledge Graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeGraphStats {
    pub total_nodes: u64,
    pub total_edges: u64,
    pub nodes_by_category: HashMap<String, u64>,
    pub nodes_by_agent: HashMap<String, u64>,
    pub avg_confidence: f64,
    pub most_accessed_nodes: Vec<String>,
}

/// Grafo de conocimiento universal
pub struct UniversalKnowledgeGraph {
    nodes: Arc<RwLock<HashMap<String, KnowledgeNode>>>,
    tag_index: Arc<RwLock<HashMap<String, Vec<String>>>>,
    category_index: Arc<RwLock<HashMap<KnowledgeCategory, Vec<String>>>>,
    agent_index: Arc<RwLock<HashMap<AgentType, Vec<String>>>>,
    max_nodes: usize,
}

impl UniversalKnowledgeGraph {
    pub fn new() -> Self {
        Self {
            nodes: Arc::new(RwLock::new(HashMap::new())),
            tag_index: Arc::new(RwLock::new(HashMap::new())),
            category_index: Arc::new(RwLock::new(HashMap::new())),
            agent_index: Arc::new(RwLock::new(HashMap::new())),
            max_nodes: 100_000,
        }
    }

    pub fn with_capacity(max_nodes: usize) -> Self {
        Self {
            max_nodes,
            ..Self::new()
        }
    }

    /// Agregar nodo al Knowledge Graph
    pub async fn add_node(&self, mut node: KnowledgeNode) -> String {
        let node_id = node.node_id.clone();

        if node.embedding.is_empty() {
            node.embedding = self.compute_simple_embedding(&node.title, &node.content);
        }

        {
            let mut tag_idx = self.tag_index.write().await;
            for tag in &node.tags {
                tag_idx
                    .entry(tag.clone())
                    .or_default()
                    .push(node_id.clone());
            }
        }

        {
            let mut cat_idx = self.category_index.write().await;
            cat_idx
                .entry(node.category)
                .or_default()
                .push(node_id.clone());
        }

        {
            let mut agent_idx = self.agent_index.write().await;
            agent_idx
                .entry(node.source_agent)
                .or_default()
                .push(node_id.clone());
        }

        let mut nodes = self.nodes.write().await;
        if nodes.len() >= self.max_nodes {
            if let Some(lru_id) = nodes
                .values()
                .min_by_key(|n| n.last_accessed)
                .map(|n| n.node_id.clone())
            {
                nodes.remove(&lru_id);
                debug!("[KnowledgeGraph] Evicted LRU node: {}", lru_id);
            }
        }

        nodes.insert(node_id.clone(), node);
        info!(
            "[KnowledgeGraph] Added node: {} (total: {})",
            node_id,
            nodes.len()
        );
        node_id
    }

    /// Agregar arista entre nodos
    pub async fn add_edge(&self, from_id: &str, to_id: &str, relation: EdgeRelation, weight: f64) {
        let mut nodes = self.nodes.write().await;
        if let Some(from_node) = nodes.get_mut(from_id) {
            from_node.edges.push(KnowledgeEdge {
                target_node_id: to_id.to_string(),
                relation,
                weight,
            });
        }
    }

    /// Búsqueda por similaridad
    pub async fn search_similar(&self, query: &str, limit: usize) -> Vec<KnowledgeSearchResult> {
        let query_embedding = self.compute_simple_embedding(query, query);
        let nodes = self.nodes.read().await;

        let mut results: Vec<KnowledgeSearchResult> = nodes
            .values()
            .map(|node| {
                let score = cosine_similarity(&query_embedding, &node.embedding);
                KnowledgeSearchResult {
                    node: node.clone(),
                    relevance_score: score as f64,
                    match_reason: format!("cosine_similarity: {:.3}", score),
                }
            })
            .collect();

        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(limit);
        results
    }

    /// Búsqueda por tag
    pub async fn search_by_tag(&self, tag: &str, limit: usize) -> Vec<KnowledgeNode> {
        let tag_idx = self.tag_index.read().await;
        let nodes = self.nodes.read().await;

        tag_idx
            .get(tag)
            .map(|ids| {
                ids.iter()
                    .filter_map(|id| nodes.get(id).cloned())
                    .take(limit)
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Búsqueda por categoría
    pub async fn search_by_category(
        &self,
        category: KnowledgeCategory,
        limit: usize,
    ) -> Vec<KnowledgeNode> {
        let cat_idx = self.category_index.read().await;
        let nodes = self.nodes.read().await;

        cat_idx
            .get(&category)
            .map(|ids| {
                ids.iter()
                    .filter_map(|id| nodes.get(id).cloned())
                    .take(limit)
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Búsqueda por agente fuente
    pub async fn search_by_agent(&self, agent_type: AgentType, limit: usize) -> Vec<KnowledgeNode> {
        let agent_idx = self.agent_index.read().await;
        let nodes = self.nodes.read().await;

        agent_idx
            .get(&agent_type)
            .map(|ids| {
                ids.iter()
                    .filter_map(|id| nodes.get(id).cloned())
                    .take(limit)
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Búsqueda de código similar
    pub async fn find_similar_code(&self, query: &str, limit: usize) -> Vec<KnowledgeSearchResult> {
        let query_embedding = self.compute_simple_embedding(query, query);
        let nodes = self.nodes.read().await;

        let mut results: Vec<KnowledgeSearchResult> = nodes
            .values()
            .filter(|n| n.category == KnowledgeCategory::CodePattern)
            .map(|node| {
                let score = cosine_similarity(&query_embedding, &node.embedding);
                KnowledgeSearchResult {
                    node: node.clone(),
                    relevance_score: score as f64,
                    match_reason: format!("code_similarity: {:.3}", score),
                }
            })
            .collect();

        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(limit);
        results
    }

    /// Obtener nodos conectados
    pub async fn get_connected_nodes(
        &self,
        node_id: &str,
        relation_filter: Option<EdgeRelation>,
    ) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;
        if let Some(source) = nodes.get(node_id) {
            source
                .edges
                .iter()
                .filter(|e| relation_filter.map_or(true, |r| e.relation == r))
                .filter_map(|e| nodes.get(&e.target_node_id).cloned())
                .collect()
        } else {
            Vec::new()
        }
    }

    /// Búsqueda por texto libre
    pub async fn search_by_text(&self, query: &str, limit: usize) -> Vec<KnowledgeNode> {
        self.search_similar(query, limit)
            .await
            .into_iter()
            .map(|r| r.node)
            .collect()
    }

    /// Registrar acceso a nodo
    pub async fn record_access(&self, node_id: &str) {
        let mut nodes = self.nodes.write().await;
        if let Some(node) = nodes.get_mut(node_id) {
            node.last_accessed = Utc::now();
            node.access_count += 1;
        }
    }

    /// Obtener estadísticas
    pub async fn get_stats(&self) -> KnowledgeGraphStats {
        let nodes = self.nodes.read().await;

        let mut nodes_by_category: HashMap<String, u64> = HashMap::new();
        let mut nodes_by_agent: HashMap<String, u64> = HashMap::new();
        let mut total_confidence = 0.0;
        let mut total_edges: u64 = 0;

        for node in nodes.values() {
            *nodes_by_category
                .entry(format!("{:?}", node.category))
                .or_default() += 1;
            *nodes_by_agent
                .entry(node.source_agent.as_str().to_string())
                .or_default() += 1;
            total_confidence += node.confidence;
            total_edges += node.edges.len() as u64;
        }

        let avg_confidence = if nodes.is_empty() {
            0.0
        } else {
            total_confidence / nodes.len() as f64
        };

        let mut most_accessed: Vec<_> = nodes
            .values()
            .map(|n| (n.node_id.clone(), n.access_count))
            .collect();
        most_accessed.sort_by(|a, b| b.1.cmp(&a.1));
        most_accessed.truncate(10);

        KnowledgeGraphStats {
            total_nodes: nodes.len() as u64,
            total_edges,
            nodes_by_category,
            nodes_by_agent,
            avg_confidence,
            most_accessed_nodes: most_accessed.into_iter().map(|(id, _)| id).collect(),
        }
    }

    /// Registrar patrones iniciales de visualización
    pub async fn register_initial_patterns_impl(&self) {
        info!("[KnowledgeGraph] Registering initial visualization patterns");

        let colors = vec![
            ("primary".to_string(), "#10B981".to_string()),
            ("secondary".to_string(), "#3B82F6".to_string()),
            ("accent".to_string(), "#F59E0B".to_string()),
        ];
        self.register_color_scheme("byebut_esg", &colors, "ESG semantic colors", 0.95)
            .await;

        let line_chart_template = "<LineChart data={data}>\n  <CartesianGrid strokeDasharray=\"3 3\" />\n  <XAxis dataKey=\"name\" />\n  <YAxis />\n  <Tooltip />\n  <Legend />\n  <Line type=\"monotone\" dataKey=\"value\" stroke=\"currentColor\" />\n</LineChart>";
        self.register_visualization_pattern(
            "LineChart_Recharts",
            line_chart_template,
            "Line",
            "recharts",
            0.9,
            None,
        )
        .await;

        let bar_chart_template = "<BarChart data={data}>\n  <CartesianGrid strokeDasharray=\"3 3\" />\n  <XAxis dataKey=\"name\" />\n  <YAxis />\n  <Tooltip />\n  <Legend />\n  <Bar dataKey=\"value\" fill=\"currentColor\" />\n</BarChart>";
        self.register_visualization_pattern(
            "BarChart_Recharts",
            bar_chart_template,
            "Bar",
            "recharts",
            0.9,
            None,
        )
        .await;

        let radar_chart_template = "<RadarChart data={data}>\n  <PolarGrid />\n  <PolarAngleAxis dataKey=\"subject\" />\n  <PolarRadiusAxis />\n  <Radar name=\"value\" dataKey=\"value\" stroke=\"currentColor\" fill=\"currentColor\" fillOpacity={0.6} />\n</RadarChart>";
        self.register_visualization_pattern(
            "RadarChart_Recharts",
            radar_chart_template,
            "Radar",
            "recharts",
            0.9,
            None,
        )
        .await;
    }

    /// Registrar patrón de visualización
    pub async fn register_visualization_pattern(
        &self,
        pattern_name: &str,
        component_code: &str,
        chart_type: &str,
        library: &str,
        quality_score: f64,
        source_file: Option<&str>,
    ) -> String {
        let node_id = format!("viz_pattern_{}", simple_hash(pattern_name));

        let node = KnowledgeNode {
            node_id: node_id.clone(),
            category: KnowledgeCategory::VisualizationPattern,
            title: pattern_name.to_string(),
            content: component_code.to_string(),
            source_agent: AgentType::AutonomousFrontend,
            confidence: quality_score,
            tags: vec![
                format!("chart_type:{}", chart_type),
                format!("library:{}", library),
                "visualization".to_string(),
            ],
            related_files: source_file.map(|f| vec![f.to_string()]).unwrap_or_default(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: self.compute_simple_embedding(pattern_name, component_code),
            edges: Vec::new(),
        };

        self.add_node(node).await
    }

    /// Registrar paleta de colores
    pub async fn register_color_scheme(
        &self,
        palette_name: &str,
        colors: &[(String, String)],
        semantic_meaning: &str,
        quality_score: f64,
    ) -> String {
        let node_id = format!("color_scheme_{}", simple_hash(palette_name));
        let colors_json = serde_json::to_string(colors).unwrap_or_default();

        let node = KnowledgeNode {
            node_id: node_id.clone(),
            category: KnowledgeCategory::ColorScheme,
            title: palette_name.to_string(),
            content: format!("{}: {}", semantic_meaning, colors_json),
            source_agent: AgentType::AutonomousFrontend,
            confidence: quality_score,
            tags: vec!["color_palette".to_string(), semantic_meaning.to_string()],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: self.compute_simple_embedding(palette_name, &colors_json),
            edges: Vec::new(),
        };

        self.add_node(node).await
    }

    /// Registrar layout de chart
    pub async fn register_chart_layout(
        &self,
        layout_name: &str,
        layout_code: &str,
        layout_type: &str,
        responsiveness: bool,
        quality_score: f64,
    ) -> String {
        let node_id = format!("chart_layout_{}", simple_hash(layout_name));

        let node = KnowledgeNode {
            node_id: node_id.clone(),
            category: KnowledgeCategory::ChartLayout,
            title: layout_name.to_string(),
            content: layout_code.to_string(),
            source_agent: AgentType::AutonomousFrontend,
            confidence: quality_score,
            tags: vec![
                format!("layout_type:{}", layout_type),
                format!("responsive:{}", responsiveness),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: self.compute_simple_embedding(layout_name, layout_code),
            edges: Vec::new(),
        };

        self.add_node(node).await
    }

    /// Buscar patrones de visualización por tipo
    pub async fn search_visualization_pattern(
        &self,
        chart_type: &str,
        library: &str,
        limit: usize,
    ) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;

        nodes
            .values()
            .filter(|node| {
                node.category == KnowledgeCategory::VisualizationPattern
                    && node
                        .tags
                        .iter()
                        .any(|tag| *tag == format!("chart_type:{}", chart_type))
                    && node
                        .tags
                        .iter()
                        .any(|tag| *tag == format!("library:{}", library))
            })
            .take(limit)
            .cloned()
            .collect()
    }

    /// Buscar paletas de colores
    pub async fn search_color_scheme(
        &self,
        semantic_meaning: &str,
        limit: usize,
    ) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;

        nodes
            .values()
            .filter(|node| {
                node.category == KnowledgeCategory::ColorScheme
                    && node.tags.iter().any(|tag| tag == semantic_meaning)
            })
            .take(limit)
            .cloned()
            .collect()
    }

    /// Buscar layouts por tipo
    pub async fn search_chart_layout(&self, layout_type: &str, limit: usize) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;

        nodes
            .values()
            .filter(|node| {
                node.category == KnowledgeCategory::ChartLayout
                    && node
                        .tags
                        .iter()
                        .any(|tag| *tag == format!("layout_type:{}", layout_type))
            })
            .take(limit)
            .cloned()
            .collect()
    }

    /// Buscar visualizaciones similares
    pub async fn search_similar_visualization(
        &self,
        chart_type: &str,
        description: &str,
        limit: usize,
    ) -> Vec<KnowledgeSearchResult> {
        let query = format!("{} {}", chart_type, description);
        let query_embedding = self.compute_simple_embedding(&query, &query);
        let nodes = self.nodes.read().await;

        let mut results: Vec<KnowledgeSearchResult> = nodes
            .values()
            .filter(|node| node.category == KnowledgeCategory::VisualizationPattern)
            .map(|node| {
                let score = cosine_similarity(&query_embedding, &node.embedding);
                KnowledgeSearchResult {
                    node: node.clone(),
                    relevance_score: score as f64,
                    match_reason: format!("viz_similarity: {:.3}", score),
                }
            })
            .collect();

        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(limit);
        results
    }

    /// Compute simple TF-IDF-like embedding
    fn compute_simple_embedding(&self, title: &str, content: &str) -> Vec<f32> {
        let combined = format!("{} {}", title.to_lowercase(), content.to_lowercase());
        let words: Vec<&str> = combined.split_whitespace().collect();

        let dim = 128;
        let mut embedding = vec![0.0f32; dim];

        for word in &words {
            let hash = simple_hash(word) % dim;
            embedding[hash] += 1.0;
        }

        let norm: f32 = embedding.iter().map(|x| x * x).sum::<f32>().sqrt();
        if norm > 0.0 {
            for val in &mut embedding {
                *val /= norm;
            }
        }

        embedding
    }
}

impl Default for UniversalKnowledgeGraph {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// SECCIÓN 3: KNOWLEDGE INGESTER (Extracción de APIs externas)
// ============================================================================

/// Configuración del Knowledge Ingester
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

/// Reasoning pattern extraído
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

/// Fuente de conocimiento
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum KnowledgeSource {
    Groq,
    TogetherAI,
    HuggingFace,
    VertexAI,
    Local,
}

/// Embedding vector con metadata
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

/// Knowledge chunk para almacenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeChunkExternal {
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

/// Estadísticas de extracción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractionStats {
    pub total_patterns_extracted: usize,
    pub total_embeddings_extracted: usize,
    pub total_models_downloaded: usize,
    pub total_chunks_stored: usize,
    pub extraction_duration_secs: f64,
    pub sources_used: Vec<KnowledgeSource>,
}

/// Knowledge Ingester - Extrae conocimiento de APIs externas
pub struct KnowledgeIngester {
    config: IngesterConfig,
    groq_client: Option<reqwest::Client>,
    together_client: Option<reqwest::Client>,
    hf_client: Option<reqwest::Client>,
}

impl KnowledgeIngester {
    pub fn new(config: IngesterConfig) -> Result<Self> {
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

    /// Extraer reasoning patterns de Groq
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
                        { "role": "system", "content": "You are a reasoning assistant. Think step by step and explain your reasoning clearly." },
                        { "role": "user", "content": prompt }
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
                        id: format!("groq-reasoning-{}", Uuid::new_v4()),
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

    /// Extraer embeddings de Together AI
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
                        id: format!("together-embedding-{}", Uuid::new_v4()),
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

    /// Download model de Hugging Face
    pub async fn download_hf_model(&self, model_id: &str) -> Result<ModelDownload> {
        if self.hf_client.is_none() || self.config.hf_token.is_none() {
            return Err(SidecarError::configuration(
                "Hugging Face client not configured",
            ));
        }

        tracing::info!("Downloading model {} from Hugging Face", model_id);

        let api = hf_hub::api::tokio::Api::new()
            .map_err(|e| SidecarError::network(format!("Failed to create HF API: {}", e)))?;
        let repo = api.model(model_id.to_string());
        let weights_path = repo.get("model.safetensors").await.map_err(|e| {
            SidecarError::network(format!("Failed to download model weights: {}", e))
        })?;
        let metadata = std::fs::metadata(&weights_path).map_err(SidecarError::Io)?;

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

    /// Extraer reasoning steps
    fn extract_reasoning_steps(&self, response: &str) -> Vec<String> {
        let mut steps = Vec::new();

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

    /// Categorizar reasoning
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

    /// Almacenar conocimiento extraído
    pub fn store_knowledge(
        &self,
        patterns: &[ReasoningPattern],
        embeddings: &[Embedding],
    ) -> Result<()> {
        let patterns_path = self.config.storage_path.join("reasoning_patterns.json");
        let embeddings_path = self.config.storage_path.join("embeddings.json");

        serde_json::to_writer_pretty(
            std::fs::File::create(&patterns_path).map_err(SidecarError::Io)?,
            patterns,
        )
        .map_err(SidecarError::Serialization)?;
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

    /// Ejecutar pipeline completo de extracción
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

        if self.config.enable_groq {
            let patterns = self.extract_groq_reasoning(reasoning_prompts).await?;
            stats.total_patterns_extracted = patterns.len();
            if !patterns.is_empty() {
                stats.sources_used.push(KnowledgeSource::Groq);
            }
        }

        if self.config.enable_together {
            let embeddings = self.extract_together_embeddings(embedding_texts).await?;
            stats.total_embeddings_extracted = embeddings.len();
            if !embeddings.is_empty() {
                stats.sources_used.push(KnowledgeSource::TogetherAI);
            }
        }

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

// ============================================================================
// SECCIÓN 4: HYBRID RAG (Sistema híbrido de retrieval)
// ============================================================================

/// Configuración del Hybrid RAG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HybridRAGConfig {
    pub critical_risk_threshold: f32,
    pub high_risk_threshold: f32,
    pub moderate_risk_threshold: f32,
    pub low_risk_threshold: f32,
    pub max_retrieved_chunks: usize,
    pub similarity_threshold: f32,
    pub enable_context_awareness: bool,
    pub enable_llm_fallback: bool,
    pub llm_max_tokens: u32,
    pub llm_temperature: f32,
    pub llm_timeout_seconds: u64,
    pub llm_max_retries: u32,
    pub local_processing_cost_per_1k: f64,
    pub llm_cost_per_1k: f64,
    pub enable_cost_tracking: bool,
    pub enable_metrics: bool,
    pub enable_adaptive_thresholds: bool,
    pub adaptive_learning_rate: f32,
    pub metrics_retention_hours: u64,
    pub enable_circuit_breaker: bool,
    pub circuit_breaker_threshold: u32,
    pub circuit_breaker_timeout_secs: u64,
    pub max_concurrent_llm_calls: u32,
}

impl Default for HybridRAGConfig {
    fn default() -> Self {
        Self {
            critical_risk_threshold: 0.90,
            high_risk_threshold: 0.70,
            moderate_risk_threshold: 0.50,
            low_risk_threshold: 0.30,
            max_retrieved_chunks: 5,
            similarity_threshold: 0.70,
            enable_context_awareness: true,
            enable_llm_fallback: true,
            llm_max_tokens: 1024,
            llm_temperature: 0.3,
            llm_timeout_seconds: 30,
            llm_max_retries: 3,
            local_processing_cost_per_1k: 0.0001,
            llm_cost_per_1k: 0.002,
            enable_cost_tracking: true,
            enable_metrics: true,
            enable_adaptive_thresholds: true,
            adaptive_learning_rate: 0.05,
            metrics_retention_hours: 24,
            enable_circuit_breaker: true,
            circuit_breaker_threshold: 5,
            circuit_breaker_timeout_secs: 60,
            max_concurrent_llm_calls: 3,
        }
    }
}

/// Decisión de procesamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProcessingDecision {
    ImmediateAction {
        evaluation: LocalAiEvaluation,
        action: HybridRAGAction,
        reasoning: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
    NeedsContext {
        evaluation: LocalAiEvaluation,
        retrieved_context: Vec<SearchResult>,
        context_quality_score: f32,
        suggested_analysis: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
    RequiresLLM {
        evaluation: LocalAiEvaluation,
        retrieved_context: Vec<SearchResult>,
        llm_query: String,
        estimated_cost_usd: f64,
        fallback_reason: String,
        confidence_path: String,
        latency_us: u64,
    },
    SafeProcessing {
        evaluation: LocalAiEvaluation,
        safety_analysis: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
}

/// Acción de RAG híbrido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum HybridRAGAction {
    BlockAndAlert,
    BlockAndNotify,
    LogAndMonitor,
    AllowWithWarning,
    AllowQuietly,
    EscalateToHuman,
}

/// Resultado de procesamiento RAG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGProcessingResult {
    pub decision: ProcessingDecision,
    pub final_response: String,
    pub confidence: f32,
    pub processing_path: ProcessingPath,
    pub cost_usd: f64,
    pub savings_usd: f64,
    pub total_latency_us: u64,
    pub breakdown: LatencyBreakdown,
    pub timestamp: DateTime<Utc>,
    pub request_id: String,
    pub user_id: String,
}

/// Path de procesamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProcessingPath {
    LocalOnly,
    LocalWithContext,
    LocalWithLLM,
    LLMOnly,
    HybridCascade,
}

/// Desglose de latencia
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LatencyBreakdown {
    pub local_ai_us: u64,
    pub context_retrieval_us: u64,
    pub llm_call_us: u64,
    pub decision_logic_us: u64,
    pub total_overhead_us: u64,
}

/// Sistema RAG Híbrido
pub struct HybridRAG {
    local_ai: Arc<LocalAiClassifier>,
    knowledge_base: Arc<LocalKnowledgeBase>,
    llm_client: Option<Arc<AdvancedLLMClient>>,
    config: HybridRAGConfig,
    metrics: Arc<RwLock<RAGMetrics>>,
    circuit_breaker: Arc<RwLock<CircuitBreaker>>,
    user_profiles: Arc<RwLock<HashMap<String, UserAdaptiveProfile>>>,
}

/// Métricas del sistema RAG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGMetrics {
    pub total_processed: u64,
    pub immediate_actions: u64,
    pub local_processing: u64,
    pub context_retrieval: u64,
    pub llm_fallbacks: u64,
    pub total_latency_us: u64,
    pub total_cost_usd: f64,
    pub total_savings_usd: f64,
    pub accuracy_metrics: AccuracyMetrics,
    pub path_distribution: HashMap<String, u64>,
    pub latency_distribution: LatencyDistribution,
    pub cost_efficiency: CostEfficiencyMetrics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccuracyMetrics {
    pub true_positives: u64,
    pub false_positives: u64,
    pub true_negatives: u64,
    pub false_negatives: u64,
    pub precision: f32,
    pub recall: f32,
    pub f1_score: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatencyDistribution {
    pub p50_us: u64,
    pub p95_us: u64,
    pub p99_us: u64,
    pub max_us: u64,
    pub min_us: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostEfficiencyMetrics {
    pub avg_cost_per_request: f64,
    pub avg_savings_per_request: f64,
    pub cost_percentage_local: f32,
    pub cost_percentage_llm: f32,
    pub roi_multiplier: f32,
}

impl Default for RAGMetrics {
    fn default() -> Self {
        Self {
            total_processed: 0,
            immediate_actions: 0,
            local_processing: 0,
            context_retrieval: 0,
            llm_fallbacks: 0,
            total_latency_us: 0,
            total_cost_usd: 0.0,
            total_savings_usd: 0.0,
            accuracy_metrics: AccuracyMetrics {
                true_positives: 0,
                false_positives: 0,
                true_negatives: 0,
                false_negatives: 0,
                precision: 0.0,
                recall: 0.0,
                f1_score: 0.0,
            },
            path_distribution: HashMap::new(),
            latency_distribution: LatencyDistribution {
                p50_us: 0,
                p95_us: 0,
                p99_us: 0,
                max_us: 0,
                min_us: u64::MAX,
            },
            cost_efficiency: CostEfficiencyMetrics {
                avg_cost_per_request: 0.0,
                avg_savings_per_request: 0.0,
                cost_percentage_local: 0.0,
                cost_percentage_llm: 0.0,
                roi_multiplier: 0.0,
            },
        }
    }
}

/// Circuit Breaker para LLM calls
#[derive(Debug, Clone, Default)]
struct CircuitBreaker {
    failure_count: u32,
    last_failure_time: Option<DateTime<Utc>>,
    is_open: bool,
    cooldown_until: Option<DateTime<Utc>>,
}

/// Perfil adaptativo por usuario
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct UserAdaptiveProfile {
    user_id: String,
    risk_threshold_adjustment: f32,
    context_preference: f32,
    llm_tolerance: f32,
    last_updated: DateTime<Utc>,
    total_requests: u64,
}

impl Default for UserAdaptiveProfile {
    fn default() -> Self {
        Self {
            user_id: String::new(),
            risk_threshold_adjustment: 0.0,
            context_preference: 0.5,
            llm_tolerance: 0.5,
            last_updated: Utc::now(),
            total_requests: 0,
        }
    }
}

impl HybridRAG {
    pub fn new(
        local_ai: Arc<LocalAiClassifier>,
        knowledge_base: Arc<LocalKnowledgeBase>,
        config: HybridRAGConfig,
    ) -> Self {
        Self {
            local_ai,
            knowledge_base,
            llm_client: None,
            config,
            metrics: Arc::new(RwLock::new(RAGMetrics::default())),
            circuit_breaker: Arc::new(RwLock::new(CircuitBreaker::default())),
            user_profiles: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub fn with_llm_client(mut self, llm_client: Arc<AdvancedLLMClient>) -> Self {
        self.llm_client = Some(llm_client);
        self
    }

    pub async fn process_message(&self, text: &str, user_id: &str) -> Result<RAGProcessingResult> {
        let request_id = Uuid::new_v4().to_string();
        let start = std::time::Instant::now();

        tracing::info!(
            "🚀 [{}] Processing message for user: {}",
            request_id,
            user_id
        );

        let local_ai_start = std::time::Instant::now();
        let evaluation = self.local_ai.evaluate(text);
        let local_ai_latency = local_ai_start.elapsed().as_micros() as u64;

        let highest_confidence = evaluation
            .detected_risks
            .iter()
            .map(|r| r.confidence)
            .fold(0.0_f32, f32::max);
        let highest_severity = evaluation.highest_severity;

        let user_profile = self.get_or_create_user_profile(user_id).await;
        let adjusted_thresholds = self.apply_user_adaptive_thresholds(&user_profile);

        let decision_start = std::time::Instant::now();
        let decision = self
            .route_decision(
                text,
                &evaluation,
                highest_severity,
                highest_confidence,
                user_id,
                &adjusted_thresholds,
            )
            .await?;
        let decision_latency = decision_start.elapsed().as_micros() as u64;

        let result = self
            .execute_decision(text, decision.clone(), &request_id)
            .await?;

        let total_latency = start.elapsed().as_micros() as u64;

        let breakdown = self.calculate_latency_breakdown(
            local_ai_latency,
            decision_latency,
            &decision,
            total_latency,
        );

        self.update_metrics(&decision, total_latency, &result, &breakdown)
            .await;
        self.update_user_profile(user_id, &decision, total_latency)
            .await;

        Ok(RAGProcessingResult {
            decision: decision.clone(),
            final_response: result,
            confidence: highest_confidence,
            processing_path: self.determine_processing_path(&decision),
            cost_usd: self.calculate_cost(&decision),
            savings_usd: self.calculate_savings(&decision),
            total_latency_us: total_latency,
            breakdown,
            timestamp: Utc::now(),
            request_id,
            user_id: user_id.to_string(),
        })
    }

    async fn get_or_create_user_profile(&self, user_id: &str) -> UserAdaptiveProfile {
        let profiles = self.user_profiles.read().await;
        if let Some(profile) = profiles.get(user_id).cloned() {
            profile
        } else {
            drop(profiles);
            let mut profiles = self.user_profiles.write().await;
            let profile = UserAdaptiveProfile {
                user_id: user_id.to_string(),
                ..Default::default()
            };
            profiles.insert(user_id.to_string(), profile.clone());
            profile
        }
    }

    fn apply_user_adaptive_thresholds(&self, profile: &UserAdaptiveProfile) -> AdaptiveThresholds {
        AdaptiveThresholds {
            critical: self.config.critical_risk_threshold + profile.risk_threshold_adjustment,
            high: self.config.high_risk_threshold + profile.risk_threshold_adjustment,
            moderate: self.config.moderate_risk_threshold + profile.risk_threshold_adjustment,
            low: self.config.low_risk_threshold + profile.risk_threshold_adjustment,
        }
    }

    async fn route_decision(
        &self,
        text: &str,
        evaluation: &LocalAiEvaluation,
        severity: RiskSeverity,
        confidence: f32,
        user_id: &str,
        thresholds: &AdaptiveThresholds,
    ) -> Result<ProcessingDecision> {
        let confidence_path = format!(
            "Severity: {:?}, Confidence: {:.1}%, Adjusted Thresholds: Critical={:.2}, High={:.2}",
            severity,
            confidence * 100.0,
            thresholds.critical,
            thresholds.high
        );

        match (severity, confidence) {
            (RiskSeverity::Critical, conf) if conf >= thresholds.critical => {
                Ok(ProcessingDecision::ImmediateAction {
                    evaluation: evaluation.clone(),
                    action: HybridRAGAction::BlockAndAlert,
                    reasoning: format!("🔴 CRITICAL: Risk detected with {:.1}% confidence. Immediate intervention required. Zero latency response.", conf * 100.0),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text) - self.config.local_processing_cost_per_1k,
                })
            }
            (RiskSeverity::High, conf) if conf >= thresholds.high => {
                let context_start = std::time::Instant::now();
                let context = self.retrieve_relevant_context(text, user_id).await?;
                let context_latency = context_start.elapsed().as_micros() as u64;

                if context.is_empty() || context[0].similarity < self.config.similarity_threshold {
                    let llm_query = self.build_llm_query(text, evaluation, &[]);
                    let estimated_cost = self.estimate_llm_cost(&llm_query);

                    Ok(ProcessingDecision::RequiresLLM {
                        evaluation: evaluation.clone(),
                        retrieved_context: context,
                        llm_query,
                        estimated_cost_usd: estimated_cost,
                        fallback_reason: "Insufficient relevant context in knowledge base".to_string(),
                        confidence_path,
                        latency_us: evaluation.latency_micros + context_latency,
                    })
                } else {
                    let context_quality = self.calculate_context_quality(&context);
                    let analysis = self.analyze_with_context(text, evaluation, &context, context_quality);

                    Ok(ProcessingDecision::NeedsContext {
                        evaluation: evaluation.clone(),
                        retrieved_context: context,
                        context_quality_score: context_quality,
                        suggested_analysis: analysis,
                        confidence_path,
                        latency_us: evaluation.latency_micros + context_latency,
                        estimated_savings_usd: self.estimate_llm_cost(text),
                    })
                }
            }
            (RiskSeverity::Moderate, _) => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: "🟡 MODERATE: Risk detected within acceptable parameters. Local monitoring sufficient.".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
            (RiskSeverity::Low | RiskSeverity::Safe, _) => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: "🟢 SAFE: No significant risk detected. Standard processing.".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
            _ if self.config.enable_llm_fallback => {
                let circuit_state = self.circuit_breaker.read().await;
                if circuit_state.is_open {
                    tracing::warn!("⚠️ Circuit breaker open, using local processing only");
                    return Ok(ProcessingDecision::SafeProcessing {
                        evaluation: evaluation.clone(),
                        safety_analysis: "Circuit breaker open - using safe local processing".to_string(),
                        confidence_path,
                        latency_us: evaluation.latency_micros,
                        estimated_savings_usd: self.estimate_llm_cost(text),
                    });
                }
                drop(circuit_state);

                let context = self.retrieve_relevant_context(text, user_id).await?;
                let llm_query = self.build_llm_query(text, evaluation, &context);
                let estimated_cost = self.estimate_llm_cost(&llm_query);

                Ok(ProcessingDecision::RequiresLLM {
                    evaluation: evaluation.clone(),
                    retrieved_context: context,
                    llm_query,
                    estimated_cost_usd: estimated_cost,
                    fallback_reason: "Borderline case requiring LLM analysis".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                })
            }
            _ => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: "Default safe processing path".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
        }
    }

    async fn retrieve_relevant_context(
        &self,
        text: &str,
        _user_id: &str,
    ) -> Result<Vec<SearchResult>> {
        let query_embedding = self.generate_embedding(text);

        let results = self
            .knowledge_base
            .semantic_search(&query_embedding, self.config.max_retrieved_chunks)
            .await?;

        let filtered: Vec<SearchResult> = results
            .into_iter()
            .filter(|r| r.similarity >= self.config.similarity_threshold)
            .collect();

        Ok(filtered)
    }

    fn generate_embedding(&self, text: &str) -> Vec<f32> {
        let words: Vec<&str> = text.split_whitespace().collect();
        let mut embedding = vec![0.0; 384];

        for (i, word) in words.iter().enumerate() {
            if i < embedding.len() {
                embedding[i] = word.len() as f32 / 100.0;
            }
        }

        let norm: f32 = embedding.iter().map(|x| x * x).sum::<f32>().sqrt();
        if norm > 0.0 {
            for val in embedding.iter_mut() {
                *val /= norm;
            }
        }

        embedding
    }

    fn calculate_context_quality(&self, context: &[SearchResult]) -> f32 {
        if context.is_empty() {
            return 0.0;
        }

        let avg_similarity: f32 =
            context.iter().map(|r| r.similarity).sum::<f32>() / context.len() as f32;
        let diversity_penalty = if context.len() > 1 {
            let unique_sources: std::collections::HashSet<_> =
                context.iter().map(|r| &r.chunk.chunk_type).collect();
            1.0 - (unique_sources.len() as f32 / context.len() as f32)
        } else {
            0.0
        };

        avg_similarity * (1.0 - diversity_penalty * 0.2)
    }

    fn build_llm_query(
        &self,
        text: &str,
        evaluation: &LocalAiEvaluation,
        context: &[SearchResult],
    ) -> String {
        let context_text = if context.is_empty() {
            "📭 No relevant context found in local knowledge base.".to_string()
        } else {
            context
                .iter()
                .map(|r| {
                    format!(
                        "📄 [similarity: {:.0}%] {}",
                        r.similarity * 100.0,
                        r.chunk.content.chars().take(100).collect::<String>()
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n")
        };

        let risks_text = evaluation
            .detected_risks
            .iter()
            .map(|r| {
                format!(
                    "⚠️ {:?} (confidence: {:.1}%, trigger: \"{}\")",
                    r.category,
                    (r.confidence * 100.0) as f64,
                    r.trigger_pattern
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        format!(
            "🎯 CHILD SAFETY ANALYSIS REQUEST - HYBRID RAG SYSTEM\n\n\
             📝 MESSAGE TO ANALYZE:\n\
             \"{}\"\n\n\
             🤖 LOCAL AI EVALUATION:\n\
             - Severity: {:?}\n\
             - Detected Risks:\n{}\n\
             - Highest Confidence: {:.1}%\n\
             - Language: {}\n\
             - Text Length: {} chars\n\n\
             🧠 RELEVANT CONTEXT FROM KNOWLEDGE BASE:\n{}\n\n\
             🎯 TASK:\n\
             Analyze this message for child safety risks considering the provided context. \
             Rate your confidence (0-1) and recommend specific action (BLOCK/MONITOR/ALLOW). \
             Be CONSERVATIVE in risk assessment - false positives are acceptable; false negatives are NOT in child safety. \
             Provide detailed reasoning for your decision.",
            text,
            evaluation.highest_severity,
            risks_text,
            evaluation.detected_risks.iter().map(|r| r.confidence).fold(0.0_f32, f32::max) * 100.0,
            evaluation.detected_language,
            evaluation.text_length,
            context_text
        )
    }

    fn analyze_with_context(
        &self,
        _text: &str,
        evaluation: &LocalAiEvaluation,
        context: &[SearchResult],
        context_quality: f32,
    ) -> String {
        if context.is_empty() {
            return format!(
                "📊 Local analysis: {:?} risk detected. No similar patterns in knowledge base. Confidence: {:.1}%",
                evaluation.highest_severity,
                evaluation.detected_risks.iter().map(|r| r.confidence).fold(0.0_f32, f32::max) * 100.0
            );
        }

        let context_summary = context
            .iter()
            .take(3)
            .map(|r| {
                format!(
                    "[{:.0}%] {}",
                    r.similarity * 100.0,
                    r.chunk.content.chars().take(50).collect::<String>()
                )
            })
            .collect::<Vec<_>>()
            .join("; ");

        format!(
            "🧠 Local analysis with context (quality: {:.0}%): {:?} risk detected. \
             Found {} similar patterns in knowledge base: {}. \
             Context-enhanced assessment: {}. \
             Local confidence: {:.1}%",
            context_quality * 100.0,
            evaluation.highest_severity,
            context.len(),
            context_summary,
            if evaluation.highest_severity >= RiskSeverity::High {
                "requires enhanced monitoring"
            } else {
                "within safe parameters"
            },
            evaluation
                .detected_risks
                .iter()
                .map(|r| r.confidence)
                .fold(0.0_f32, f32::max)
                * 100.0
        )
    }

    async fn execute_decision(
        &self,
        _text: &str,
        decision: ProcessingDecision,
        request_id: &str,
    ) -> Result<String> {
        match decision {
            ProcessingDecision::ImmediateAction {
                action, reasoning, ..
            } => Ok(format!(
                "⚡ [{}] ACTION: {:?}\n📋 Reasoning: {}",
                request_id, action, reasoning
            )),
            ProcessingDecision::NeedsContext {
                suggested_analysis, ..
            } => Ok(format!(
                "🧠 [{}] ANALYSIS: {}",
                request_id, suggested_analysis
            )),
            ProcessingDecision::RequiresLLM { llm_query, .. } => {
                if let Some(llm_client) = &self.llm_client {
                    let mut circuit = self.circuit_breaker.write().await;
                    if circuit.is_open {
                        if let Some(cooldown) = circuit.cooldown_until {
                            if Utc::now() < cooldown {
                                drop(circuit);
                                return Ok(format!(
                                    "⚠️ [{}] Circuit breaker open - using local fallback analysis",
                                    request_id
                                ));
                            }
                        }
                        circuit.is_open = false;
                        circuit.failure_count = 0;
                    }
                    drop(circuit);

                    let messages = vec![
                        ChatMessage {
                            role: MessageRole::System,
                            content: "🛡️ You are a CHILD SAFETY EXPERT for ByeBut platform. Analyze messages for risks including bullying, self-harm, grooming, and inappropriate content. Be THOROUGH but CONSERVATIVE in risk assessment. False positives are ACCEPTABLE; false negatives are NOT in child safety scenarios. Consider cultural context and language nuances.".to_string(),
                            tool_calls: None,
                            tool_call_id: None,
                        },
                        ChatMessage {
                            role: MessageRole::User,
                            content: llm_query,
                            tool_calls: None,
                            tool_call_id: None,
                        },
                    ];

                    let params = GenerationParams {
                        temperature: self.config.llm_temperature,
                        max_tokens: self.config.llm_max_tokens,
                        ..Default::default()
                    };

                    match llm_client.generate(messages, params, None).await {
                        Ok(result) => {
                            let mut circuit = self.circuit_breaker.write().await;
                            circuit.failure_count = 0;
                            circuit.is_open = false;
                            drop(circuit);

                            Ok(format!(
                                "🤖 [{}] LLM ANALYSIS:\n{}",
                                request_id, result.content
                            ))
                        }
                        Err(e) => {
                            let mut circuit = self.circuit_breaker.write().await;
                            circuit.failure_count += 1;
                            circuit.last_failure_time = Some(Utc::now());

                            if circuit.failure_count >= self.config.circuit_breaker_threshold {
                                circuit.is_open = true;
                                circuit.cooldown_until = Some(
                                    Utc::now()
                                        + chrono::Duration::seconds(
                                            self.config.circuit_breaker_timeout_secs as i64,
                                        ),
                                );
                                tracing::error!(
                                    "🔴 Circuit breaker opened due to {} failures",
                                    circuit.failure_count
                                );
                            }
                            drop(circuit);

                            Ok(format!(
                                "⚠️ [{}] LLM call failed: {}. Using local fallback analysis.",
                                request_id, e
                            ))
                        }
                    }
                } else {
                    Ok(format!(
                        "⚠️ [{}] LLM client not configured, using enhanced local analysis only",
                        request_id
                    ))
                }
            }
            ProcessingDecision::SafeProcessing {
                safety_analysis, ..
            } => Ok(format!("✅ [{}] SAFE: {}", request_id, safety_analysis)),
        }
    }

    fn determine_processing_path(&self, decision: &ProcessingDecision) -> ProcessingPath {
        match decision {
            ProcessingDecision::ImmediateAction { .. } => ProcessingPath::LocalOnly,
            ProcessingDecision::NeedsContext { .. } => ProcessingPath::LocalWithContext,
            ProcessingDecision::RequiresLLM { .. } => ProcessingPath::LocalWithLLM,
            ProcessingDecision::SafeProcessing { .. } => ProcessingPath::LocalOnly,
        }
    }

    fn calculate_cost(&self, decision: &ProcessingDecision) -> f64 {
        match decision {
            ProcessingDecision::RequiresLLM {
                estimated_cost_usd, ..
            } => *estimated_cost_usd,
            ProcessingDecision::ImmediateAction { .. }
            | ProcessingDecision::NeedsContext { .. }
            | ProcessingDecision::SafeProcessing { .. } => self.config.local_processing_cost_per_1k,
        }
    }

    fn calculate_savings(&self, decision: &ProcessingDecision) -> f64 {
        match decision {
            ProcessingDecision::ImmediateAction {
                estimated_savings_usd,
                ..
            } => *estimated_savings_usd,
            ProcessingDecision::NeedsContext {
                estimated_savings_usd,
                ..
            } => *estimated_savings_usd,
            ProcessingDecision::SafeProcessing {
                estimated_savings_usd,
                ..
            } => *estimated_savings_usd,
            ProcessingDecision::RequiresLLM { .. } => 0.0,
        }
    }

    fn estimate_llm_cost(&self, query: &str) -> f64 {
        let estimated_tokens = (query.len() / 4) as u32;
        let cost = (estimated_tokens as f64 / 1000.0) * self.config.llm_cost_per_1k;
        cost.max(self.config.local_processing_cost_per_1k)
    }

    fn calculate_latency_breakdown(
        &self,
        local_ai_us: u64,
        decision_logic_us: u64,
        decision: &ProcessingDecision,
        total_us: u64,
    ) -> LatencyBreakdown {
        let (context_retrieval_us, llm_call_us) = match decision {
            ProcessingDecision::NeedsContext { latency_us, .. } => {
                let context_time = latency_us.saturating_sub(local_ai_us + decision_logic_us);
                (context_time, 0)
            }
            ProcessingDecision::RequiresLLM { latency_us, .. } => {
                let overhead = latency_us.saturating_sub(local_ai_us + decision_logic_us);
                (overhead / 2, overhead / 2)
            }
            _ => (0, 0),
        };

        let total_overhead_us = total_us.saturating_sub(
            local_ai_us
                .saturating_add(context_retrieval_us)
                .saturating_add(llm_call_us)
                .saturating_add(decision_logic_us),
        );

        LatencyBreakdown {
            local_ai_us,
            context_retrieval_us,
            llm_call_us,
            decision_logic_us,
            total_overhead_us,
        }
    }

    async fn update_metrics(
        &self,
        decision: &ProcessingDecision,
        latency_us: u64,
        _result: &str,
        _breakdown: &LatencyBreakdown,
    ) {
        if !self.config.enable_metrics {
            return;
        }

        let mut metrics = self.metrics.write().await;
        metrics.total_processed += 1;
        metrics.total_latency_us += latency_us;

        let path_name = format!("{:?}", self.determine_processing_path(decision));
        *metrics.path_distribution.entry(path_name).or_insert(0) += 1;

        let cost = self.calculate_cost(decision);
        let savings = self.calculate_savings(decision);
        metrics.total_cost_usd += cost;
        metrics.total_savings_usd += savings;

        metrics.latency_distribution.min_us = metrics.latency_distribution.min_us.min(latency_us);
        metrics.latency_distribution.max_us = metrics.latency_distribution.max_us.max(latency_us);

        match decision {
            ProcessingDecision::ImmediateAction { .. } => {
                metrics.immediate_actions += 1;
            }
            ProcessingDecision::NeedsContext { .. } => {
                metrics.context_retrieval += 1;
            }
            ProcessingDecision::RequiresLLM { .. } => {
                metrics.llm_fallbacks += 1;
            }
            ProcessingDecision::SafeProcessing { .. } => {
                metrics.local_processing += 1;
            }
        }

        if metrics.total_processed > 0 {
            metrics.cost_efficiency.avg_cost_per_request =
                metrics.total_cost_usd / metrics.total_processed as f64;
            metrics.cost_efficiency.avg_savings_per_request =
                metrics.total_savings_usd / metrics.total_processed as f64;

            let local_percentage = (metrics.local_processing
                + metrics.immediate_actions
                + metrics.context_retrieval) as f32
                / metrics.total_processed as f32;
            metrics.cost_efficiency.cost_percentage_local = local_percentage * 100.0;
            metrics.cost_efficiency.cost_percentage_llm =
                (metrics.llm_fallbacks as f32 / metrics.total_processed as f32) * 100.0;

            if metrics.total_cost_usd > 0.0 {
                metrics.cost_efficiency.roi_multiplier =
                    (metrics.total_savings_usd / metrics.total_cost_usd) as f32;
            }
        }
    }

    async fn update_user_profile(
        &self,
        user_id: &str,
        decision: &ProcessingDecision,
        _latency_us: u64,
    ) {
        if !self.config.enable_adaptive_thresholds {
            return;
        }

        let mut profiles = self.user_profiles.write().await;
        if let Some(profile) = profiles.get_mut(user_id) {
            profile.total_requests += 1;
            profile.last_updated = Utc::now();

            match decision {
                ProcessingDecision::RequiresLLM { .. } => {
                    profile.llm_tolerance =
                        (profile.llm_tolerance + self.config.adaptive_learning_rate).min(1.0);
                }
                ProcessingDecision::ImmediateAction { .. } => {
                    profile.risk_threshold_adjustment = (profile.risk_threshold_adjustment
                        - self.config.adaptive_learning_rate)
                        .max(-0.1);
                }
                _ => {}
            }
        }
    }

    pub async fn get_metrics(&self) -> RAGMetrics {
        self.metrics.read().await.clone()
    }

    pub async fn reset_metrics(&self) {
        let mut metrics = self.metrics.write().await;
        *metrics = RAGMetrics::default();
    }

    pub async fn get_circuit_breaker_status(&self) -> CircuitBreakerStatus {
        let circuit = self.circuit_breaker.read().await;
        CircuitBreakerStatus {
            is_open: circuit.is_open,
            failure_count: circuit.failure_count,
            last_failure_time: circuit.last_failure_time,
            cooldown_until: circuit.cooldown_until,
        }
    }
}

/// Thresholds adaptativos
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct AdaptiveThresholds {
    critical: f32,
    high: f32,
    moderate: f32,
    low: f32,
}

/// Estado del circuit breaker
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitBreakerStatus {
    pub is_open: bool,
    pub failure_count: u32,
    pub last_failure_time: Option<DateTime<Utc>>,
    pub cooldown_until: Option<DateTime<Utc>>,
}

// ============================================================================
// SECCIÓN 5: KNOWLEDGE SYNTHESIZER (Conversión a código Rust)
// ============================================================================

/// Configuración del Knowledge Synthesizer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizerConfig {
    pub output_path: PathBuf,
    pub target_modules: Vec<String>,
}

impl Default for SynthesizerConfig {
    fn default() -> Self {
        Self {
            output_path: PathBuf::from("src/knowledge"),
            target_modules: vec![
                "local_ai".to_string(),
                "rule_engine".to_string(),
                "sentiment_analyzer".to_string(),
            ],
        }
    }
}

/// Lexicon sintetizado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizedLexicon {
    pub category: String,
    pub language: String,
    pub patterns: Vec<String>,
    pub confidence: f32,
    pub source: String,
}

/// Rule sintetizada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizedRule {
    pub id: String,
    pub name: String,
    pub condition_ast: String,
    pub action_code: String,
    pub priority: u32,
    pub source: String,
}

/// Resultado de synthesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesisResult {
    pub lexicons_generated: usize,
    pub rules_generated: usize,
    pub rust_code: String,
    pub synthesis_duration_secs: f64,
}

/// Knowledge Synthesizer
pub struct KnowledgeSynthesizer {
    config: SynthesizerConfig,
    knowledge_base: LocalKnowledgeBase,
}

impl KnowledgeSynthesizer {
    pub async fn new(
        config: SynthesizerConfig,
        knowledge_base: LocalKnowledgeBase,
    ) -> Result<Self> {
        std::fs::create_dir_all(&config.output_path).map_err(SidecarError::Io)?;
        Ok(Self {
            config,
            knowledge_base,
        })
    }

    pub async fn synthesize_all(&self) -> Result<SynthesisResult> {
        let start = std::time::Instant::now();
        let mut lexicons_generated = 0;
        let mut rules_generated = 0;
        let mut rust_code = String::new();

        if self.config.target_modules.contains(&"local_ai".to_string()) {
            let lexicons = self.synthesize_lexicons().await?;
            lexicons_generated = lexicons.len();

            let lexicon_code = self.generate_lexicon_rust_code(&lexicons)?;
            rust_code.push_str(&lexicon_code);
            rust_code.push_str("\n\n");
        }

        if self
            .config
            .target_modules
            .contains(&"rule_engine".to_string())
        {
            let rules = self.synthesize_rules().await?;
            rules_generated = rules.len();

            let rule_code = self.generate_rule_rust_code(&rules)?;
            rust_code.push_str(&rule_code);
            rust_code.push_str("\n\n");
        }

        let output_file = self.config.output_path.join("synthesized_knowledge.rs");
        std::fs::write(&output_file, &rust_code).map_err(SidecarError::Io)?;

        let duration = start.elapsed().as_secs_f64();

        Ok(SynthesisResult {
            lexicons_generated,
            rules_generated,
            rust_code,
            synthesis_duration_secs: duration,
        })
    }

    async fn synthesize_lexicons(&self) -> Result<Vec<SynthesizedLexicon>> {
        let mut lexicons = Vec::new();

        let safety_patterns = self
            .knowledge_base
            .get_patterns_by_category("safety_reasoning")
            .await?;
        let safety_lexicon =
            self.extract_lexicon_from_patterns(&safety_patterns, "safety", "es")?;
        lexicons.push(safety_lexicon);

        let habit_patterns = self
            .knowledge_base
            .get_patterns_by_category("habit_reasoning")
            .await?;
        let habit_lexicon = self.extract_lexicon_from_patterns(&habit_patterns, "habit", "es")?;
        lexicons.push(habit_lexicon);

        let emotion_patterns = self
            .knowledge_base
            .get_patterns_by_category("emotion_reasoning")
            .await?;
        let emotion_lexicon =
            self.extract_lexicon_from_patterns(&emotion_patterns, "emotion", "es")?;
        lexicons.push(emotion_lexicon);

        Ok(lexicons)
    }

    fn extract_lexicon_from_patterns(
        &self,
        patterns: &[PatternRecord],
        category: &str,
        language: &str,
    ) -> Result<SynthesizedLexicon> {
        let mut extracted_patterns = HashSet::new();

        for pattern in patterns {
            let phrases = self.extract_key_phrases(&pattern.response);
            for phrase in phrases {
                extracted_patterns.insert(phrase);
            }
        }

        Ok(SynthesizedLexicon {
            category: category.to_string(),
            language: language.to_string(),
            patterns: extracted_patterns.into_iter().collect(),
            confidence: 0.85,
            source: "synthesized".to_string(),
        })
    }

    fn extract_key_phrases(&self, text: &str) -> Vec<String> {
        let mut phrases = Vec::new();

        let keywords = vec![
            "detectar",
            "identificar",
            "analizar",
            "evaluar",
            "reconocer",
            "patrón",
            "señal",
            "indicador",
            "síntoma",
            "comportamiento",
            "riesgo",
            "peligro",
            "amenaza",
            "preocupación",
            "alerta",
        ];

        for sentence in text.split('.') {
            let sentence = sentence.trim();
            if sentence.len() > 10 && sentence.len() < 100 {
                for keyword in &keywords {
                    if sentence.to_lowercase().contains(keyword) {
                        phrases.push(sentence.to_string());
                        break;
                    }
                }
            }
        }

        phrases
    }

    async fn synthesize_rules(&self) -> Result<Vec<SynthesizedRule>> {
        let mut rules = Vec::new();

        let rule_patterns = self
            .knowledge_base
            .get_patterns_by_category("rule_reasoning")
            .await?;

        for (idx, pattern) in rule_patterns.iter().enumerate() {
            let rule = self.extract_rule_from_pattern(pattern, idx)?;
            rules.push(rule);
        }

        Ok(rules)
    }

    fn extract_rule_from_pattern(
        &self,
        pattern: &PatternRecord,
        idx: usize,
    ) -> Result<SynthesizedRule> {
        let condition_ast = self.generate_condition_ast(&pattern.response)?;
        let action_code = self.generate_action_code(&pattern.response)?;

        Ok(SynthesizedRule {
            id: format!("synthesized-rule-{}", idx),
            name: format!("Rule from pattern {}", pattern.id),
            condition_ast,
            action_code,
            priority: 50,
            source: pattern.id.clone(),
        })
    }

    fn generate_condition_ast(&self, reasoning: &str) -> Result<String> {
        let lower = reasoning.to_lowercase();

        if lower.contains("screen time") || lower.contains("tiempo de pantalla") {
            Ok(r#"ConditionExpr::And(vec![
                ConditionExpr::Predicate {
                    field: RuleField::ScreenTimeMinutesToday,
                    operator: RuleOperator::GreaterThan,
                    value: RuleValue::Number(120.0),
                },
            ])"#
            .to_string())
        } else if lower.contains("risk") || lower.contains("riesgo") {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::AiRiskSeverity,
                operator: RuleOperator::GreaterThanOrEqual,
                value: RuleValue::Number(3.0),
            }"#
            .to_string())
        } else if lower.contains("habit") || lower.contains("hábito") {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::HabitStreakDays,
                operator: RuleOperator::LessThan,
                value: RuleValue::Number(3.0),
            }"#
            .to_string())
        } else {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::CurrentHour,
                operator: RuleOperator::GreaterThan,
                value: RuleValue::Number(22.0),
            }"#
            .to_string())
        }
    }

    fn generate_action_code(&self, reasoning: &str) -> Result<String> {
        let lower = reasoning.to_lowercase();

        if lower.contains("notify") || lower.contains("notificar") {
            Ok(r#"RuleAction::NotifyParent {
                title: "Alerta generada".to_string(),
                message: "Se detectó un patrón que requiere atención".to_string(),
                severity: "Medium".to_string(),
            }"#
            .to_string())
        } else if lower.contains("block") || lower.contains("bloquear") {
            Ok(r#"RuleAction::BlockCategory {
                category: "SocialMedia".to_string(),
                duration_minutes: 30,
            }"#
            .to_string())
        } else if lower.contains("nudge") || lower.contains("recordar") {
            Ok(r#"RuleAction::SendChildNudge {
                message: "Es hora de tomar un descanso".to_string(),
            }"#
            .to_string())
        } else {
            Ok(r#"RuleAction::LogInsight"#.to_string())
        }
    }

    fn generate_lexicon_rust_code(&self, lexicons: &[SynthesizedLexicon]) -> Result<String> {
        let mut code = String::new();

        code.push_str("// Auto-generated lexicons from knowledge synthesis\n");
        code.push_str("// DO NOT EDIT MANUALLY - Regenerate with knowledge synthesizer\n\n");

        for lexicon in lexicons {
            code.push_str(&format!(
                "// {} lexicon for {}\n",
                lexicon.category, lexicon.language
            ));
            code.push_str("pub fn get_");
            code.push_str(&lexicon.category.replace(" ", "_"));
            code.push_str("_lexicon() -> HashSet<&'static str> {\n");
            code.push_str("    let mut lexicon = HashSet::new();\n");

            for pattern in &lexicon.patterns {
                code.push_str(&format!(
                    "    lexicon.insert(\"{}\");\n",
                    pattern.replace('"', "\\\"")
                ));
            }

            code.push_str("    lexicon\n");
            code.push_str("}\n\n");
        }

        Ok(code)
    }

    fn generate_rule_rust_code(&self, rules: &[SynthesizedRule]) -> Result<String> {
        let mut code = String::new();

        code.push_str("// Auto-generated rules from knowledge synthesis\n");
        code.push_str("// DO NOT EDIT MANUALLY - Regenerate with knowledge synthesizer\n\n");

        code.push_str("pub fn get_synthesized_rules() -> Vec<AutomationRule> {\n");
        code.push_str("    vec![\n");

        for rule in rules {
            code.push_str("        AutomationRule {\n");
            code.push_str(&format!("            id: \"{}\".to_string(),\n", rule.id));
            code.push_str(&format!(
                "            name: \"{}\".to_string(),\n",
                rule.name
            ));
            code.push_str("            enabled: true,\n");
            code.push_str(&format!("            condition: {},\n", rule.condition_ast));
            code.push_str(&format!("            action: {},\n", rule.action_code));
            code.push_str("            cooldown_seconds: 300,\n");
            code.push_str("        }},\n");
        }

        code.push_str("    ]\n");
        code.push_str("}\n");

        Ok(code)
    }
}

// Placeholder types para synthesizer (deben venir de rule_engine)
#[derive(Debug, Clone)]
pub enum RuleField {
    ScreenTimeMinutesToday,
    AiRiskSeverity,
    HabitStreakDays,
    CurrentHour,
}

#[derive(Debug, Clone)]
pub enum RuleOperator {
    GreaterThan,
    GreaterThanOrEqual,
    LessThan,
}

#[derive(Debug, Clone)]
pub enum RuleValue {
    Number(f64),
}

#[derive(Debug, Clone)]
pub enum ConditionExpr {
    Predicate {
        field: RuleField,
        operator: RuleOperator,
        value: RuleValue,
    },
    And(Vec<ConditionExpr>),
}

#[derive(Debug, Clone)]
pub enum RuleAction {
    NotifyParent {
        title: String,
        message: String,
        severity: String,
    },
    BlockCategory {
        category: String,
        duration_minutes: u32,
    },
    SendChildNudge {
        message: String,
    },
    LogInsight,
}

#[derive(Debug, Clone)]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub condition: ConditionExpr,
    pub action: RuleAction,
    pub cooldown_seconds: u32,
}

// ============================================================================
// SECCIÓN 6: UNIFIED KNOWLEDGE ENGINE (API unificada)
// ============================================================================

/// Unified Knowledge Engine - API unificada para todos los sistemas de conocimiento
pub struct UnifiedKnowledgeEngine {
    pub local_kb: Arc<LocalKnowledgeBase>,
    pub knowledge_graph: Arc<UniversalKnowledgeGraph>,
    pub ingester: Option<Arc<KnowledgeIngester>>,
    pub synthesizer: Option<Arc<KnowledgeSynthesizer>>,
    pub hybrid_rag: Option<Arc<HybridRAG>>,
}

impl UnifiedKnowledgeEngine {
    /// Crear nuevo Unified Knowledge Engine con todos los componentes
    pub async fn new(
        kb_config: KnowledgeBaseConfig,
        ingester_config: Option<IngesterConfig>,
        synthesizer_config: Option<SynthesizerConfig>,
        rag_config: Option<HybridRAGConfig>,
        local_ai: Option<Arc<LocalAiClassifier>>,
        llm_client: Option<Arc<AdvancedLLMClient>>,
    ) -> Result<Self> {
        let local_kb = Arc::new(LocalKnowledgeBase::new(kb_config).await?);
        let knowledge_graph = Arc::new(UniversalKnowledgeGraph::new());

        let ingester =
            ingester_config.map(|config| Arc::new(KnowledgeIngester::new(config).unwrap()));

        let synthesizer = synthesizer_config.map(|config| {
            let kb = (*local_kb).clone();
            Arc::new(
                KnowledgeSynthesizer::new(config, kb)
                    .now_or_never()
                    .unwrap()
                    .unwrap(),
            )
        });

        let hybrid_rag = if let (Some(rag_config), Some(ai)) = (rag_config, local_ai) {
            let mut rag = HybridRAG::new(ai, local_kb.clone(), rag_config);
            if let Some(llm) = llm_client {
                rag = rag.with_llm_client(llm);
            }
            Some(Arc::new(rag))
        } else {
            None
        };

        Ok(Self {
            local_kb,
            knowledge_graph,
            ingester,
            synthesizer,
            hybrid_rag,
        })
    }

    /// Indexar AGENTS.md como fuente de conocimiento primaria para todos los agentes
    /// Esto hace que AGENTS.md sea searchable por RAG
    pub async fn index_agents_md(&self) -> Result<usize> {
        info!("[UnifiedKnowledgeEngine] Indexando AGENTS.md como fuente de conocimiento...");

        // Leer AGENTS.md
        let agents_path = std::path::PathBuf::from("../AGENTS.md");
        let agents_content = std::fs::read_to_string(&agents_path).map_err(|e| {
            SidecarError::Io(std::io::Error::new(
                std::io::ErrorKind::NotFound,
                format!("AGENTS.md: {}", e),
            ))
        })?;

        // Dividir en chunks de 2000 caracteres para retrieval efectivo
        let chunk_size = 2000;
        let mut chunks_count = 0;

        for (i, chunk) in agents_content.as_bytes().chunks(chunk_size).enumerate() {
            let content = String::from_utf8_lossy(chunk).to_string();

            let knowledge_chunk = KnowledgeChunk {
                id: format!("agents_md_chunk_{}", i),
                content: content.clone(),
                chunk_type: "AGENTS_MD".to_string(),
                metadata: {
                    let mut meta = HashMap::new();
                    meta.insert("source".to_string(), "AGENTS.md".to_string());
                    meta.insert("chunk_index".to_string(), i.to_string());
                    meta.insert(
                        "section".to_string(),
                        if i == 0 {
                            "PREDICTORS_ORCHESTRATORS".to_string()
                        } else {
                            "CONTEXT".to_string()
                        },
                    );
                    meta
                },
                created_at: Utc::now(),
                embedding: None, // Se calculará cuando se necesite
            };

            self.local_kb.store_chunk(knowledge_chunk).await?;
            chunks_count += 1;
        }

        info!(
            "[UnifiedKnowledgeEngine] AGENTS.md indexado: {} chunks",
            chunks_count
        );
        Ok(chunks_count)
    }

    /// Consultar AGENTS.md por texto (RAG query)
    pub async fn query_agents_md(&self, query: &str, top_k: usize) -> Result<Vec<SearchResult>> {
        let query_terms: HashSet<String> = query
            .split_whitespace()
            .map(|term| term.to_lowercase())
            .collect();
        if query_terms.is_empty() {
            return Err(SidecarError::validation("AGENTS.md query cannot be empty"));
        }
        if top_k == 0 {
            return Ok(Vec::new());
        }

        let query_results = sqlx::query_as::<_, (String, String, String, String, String)>(
            r#"
            SELECT id, content, chunk_type, metadata, created_at
            FROM knowledge_chunks
            WHERE chunk_type = 'AGENTS_MD'
            ORDER BY rowid
            "#,
        )
        .fetch_all(&self.local_kb.pool)
        .await
        .map_err(SidecarError::Database)?;

        let mut results = Vec::new();
        for (id, content, chunk_type, metadata, created_at) in query_results {
            let content_lower = content.to_lowercase();
            let matched_terms = query_terms
                .iter()
                .filter(|term| content_lower.contains(term.as_str()))
                .count();
            if matched_terms == 0 {
                continue;
            }

            let metadata = serde_json::from_str(&metadata).map_err(SidecarError::Serialization)?;
            let created_at = DateTime::parse_from_rfc3339(&created_at)
                .map_err(|error| {
                    SidecarError::validation(format!("Invalid AGENTS.md chunk timestamp: {error}"))
                })?
                .with_timezone(&Utc);
            results.push(SearchResult {
                chunk: KnowledgeChunk {
                    id,
                    content,
                    chunk_type,
                    metadata,
                    created_at,
                    embedding: None,
                },
                similarity: matched_terms as f32 / query_terms.len() as f32,
            });
        }
        results.sort_by(|left, right| {
            right
                .similarity
                .partial_cmp(&left.similarity)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(top_k);

        Ok(results)
    }

    /// Crear instancia minimal (solo Local KB + Knowledge Graph)
    pub async fn minimal(kb_config: KnowledgeBaseConfig) -> Result<Self> {
        Self::new(kb_config, None, None, None, None, None).await
    }

    /// Ejecutar pipeline completo de extracción y synthesis
    pub async fn full_pipeline(
        &self,
        reasoning_prompts: Vec<String>,
        embedding_texts: Vec<String>,
    ) -> Result<PipelineResult> {
        let start = std::time::Instant::now();

        let extraction_stats = if let Some(ingester) = &self.ingester {
            Some(
                ingester
                    .extract_all(reasoning_prompts, embedding_texts)
                    .await?,
            )
        } else {
            None
        };

        let synthesis_result = if let Some(synthesizer) = &self.synthesizer {
            Some(synthesizer.synthesize_all().await?)
        } else {
            None
        };

        let duration = start.elapsed().as_secs_f64();

        Ok(PipelineResult {
            extraction_stats,
            synthesis_result,
            pipeline_duration_secs: duration,
        })
    }

    /// Obtener estadísticas unificadas
    pub async fn get_unified_stats(&self) -> UnifiedStats {
        let kb_stats = self
            .local_kb
            .get_stats()
            .await
            .unwrap_or_else(|_| KnowledgeBaseStats {
                total_chunks: 0,
                total_patterns: 0,
                total_embeddings: 0,
                db_path: PathBuf::from("unknown"),
            });

        let kg_stats = self.knowledge_graph.get_stats().await;

        let rag_metrics = if let Some(rag) = &self.hybrid_rag {
            Some(rag.get_metrics().await)
        } else {
            None
        };

        UnifiedStats {
            knowledge_base: kb_stats,
            knowledge_graph: kg_stats,
            rag_metrics,
        }
    }
}

/// Resultado del pipeline unificado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PipelineResult {
    pub extraction_stats: Option<ExtractionStats>,
    pub synthesis_result: Option<SynthesisResult>,
    pub pipeline_duration_secs: f64,
}

/// Estadísticas unificadas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedStats {
    pub knowledge_base: KnowledgeBaseStats,
    pub knowledge_graph: KnowledgeGraphStats,
    pub rag_metrics: Option<RAGMetrics>,
}

// ============================================================================
// HELPERS
// ============================================================================

fn serialize_embedding(embedding: &[f32]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(embedding.len() * 4);
    for &val in embedding {
        bytes.extend_from_slice(&val.to_le_bytes());
    }
    bytes
}

fn deserialize_embedding(bytes: &[u8]) -> Vec<f32> {
    let mut embedding = Vec::with_capacity(bytes.len() / 4);
    for chunk in bytes.chunks_exact(4) {
        let val = f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
        embedding.push(val);
    }
    embedding
}

fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }

    let dot: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
    let norm_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
    let norm_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();

    if norm_a == 0.0 || norm_b == 0.0 {
        return 0.0;
    }

    dot / (norm_a * norm_b)
}

fn simple_hash(s: &str) -> usize {
    let mut hash: usize = 0x811c9dc5;
    for byte in s.bytes() {
        hash ^= byte as usize;
        hash = hash.wrapping_mul(0x01000193);
    }
    hash
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_cosine_similarity() {
        let a = vec![1.0, 0.0, 0.0];
        let b = vec![1.0, 0.0, 0.0];
        assert!((cosine_similarity(&a, &b) - 1.0).abs() < 0.001);

        let c = vec![0.0, 1.0, 0.0];
        assert!((cosine_similarity(&a, &c)).abs() < 0.001);
    }

    #[tokio::test]
    async fn test_embedding_serialization() {
        let embedding = vec![1.0, 2.0, 3.0, 4.0];
        let bytes = serialize_embedding(&embedding);
        let deserialized = deserialize_embedding(&bytes);
        assert_eq!(embedding, deserialized);
    }

    #[tokio::test]
    async fn test_knowledge_base_creation() {
        let config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let kb = LocalKnowledgeBase::new(config).await.unwrap();
        let stats = kb.get_stats().await.unwrap();
        assert_eq!(stats.total_chunks, 0);
        assert_eq!(stats.total_patterns, 0);
    }

    #[tokio::test]
    async fn test_unified_knowledge_engine_minimal() {
        let config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let engine = UnifiedKnowledgeEngine::minimal(config).await.unwrap();
        let stats = engine.get_unified_stats().await;
        assert_eq!(stats.knowledge_base.total_chunks, 0);
    }

    #[tokio::test]
    async fn query_agents_md_ranks_matching_terms_and_rejects_empty_queries() {
        let config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let engine = UnifiedKnowledgeEngine::minimal(config).await.unwrap();
        for (id, content) in [
            ("agents-a", "Rust tests verify code changes"),
            ("agents-b", "Rust modules use tests"),
            ("other", "Rust tests from unrelated notes"),
        ] {
            engine
                .local_kb
                .store_chunk(KnowledgeChunk {
                    id: id.to_string(),
                    content: content.to_string(),
                    chunk_type: if id == "other" {
                        "OTHER".to_string()
                    } else {
                        "AGENTS_MD".to_string()
                    },
                    metadata: HashMap::new(),
                    created_at: Utc::now(),
                    embedding: None,
                })
                .await
                .unwrap();
        }

        let results = engine
            .query_agents_md("Rust tests verify", 5)
            .await
            .unwrap();
        assert_eq!(results.len(), 2);
        assert_eq!(results[0].chunk.id, "agents-a");
        assert!(results[0].similarity > results[1].similarity);
        assert!(engine.query_agents_md("  ", 5).await.is_err());
    }
}
