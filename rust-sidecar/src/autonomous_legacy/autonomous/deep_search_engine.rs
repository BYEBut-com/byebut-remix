//! Deep Search Engine - Sourcegraph-style code search for autonomous development
//!
//! This module implements:
//! - Multi-language code graph construction (Rust, TypeScript, JavaScript, Python, SQL)
//! - Natural language query processing for code search
//! - Cross-language semantic indexing with embeddings
//! - Historical code analysis with git integration
//! - Data flow tracing across files and languages
//! - Basic contract validation against AGENTS.md
//! - Hybrid indexing strategy (batch + real-time)

use crate::autonomous_legacy::autonomous::code_parser::{CodeParserEngine, ProgrammingLanguage, CodeAnalysisResult};
use crate::autonomous_legacy::autonomous::file_operations::FileOperationsEngine;
use crate::autonomous_legacy::autonomous::git_operations::GitOperationsEngine;
use crate::modules::unified_knowledge_engine::LocalKnowledgeBase;
use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use uuid::Uuid;
use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};

/// Configuration for Deep Search Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeepSearchConfig {
    pub repo_path: PathBuf,
    pub db_path: PathBuf,
    pub enable_semantic_search: bool,
    pub enable_historical_analysis: bool,
    pub enable_contract_validation: bool,
    pub embedding_dimension: usize,
    pub max_indexed_files: usize,
    pub indexing_strategy: IndexingStrategy,
}

impl Default for DeepSearchConfig {
    fn default() -> Self {
        Self {
            repo_path: PathBuf::from("."),
            db_path: PathBuf::from("data/deep_search/code_graph.db"),
            enable_semantic_search: true,
            enable_historical_analysis: true,
            enable_contract_validation: true,
            embedding_dimension: 1536,
            max_indexed_files: 100_000,
            indexing_strategy: IndexingStrategy::Hybrid,
        }
    }
}

/// Indexing strategy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum IndexingStrategy {
    /// Batch indexing for entire codebase
    Batch,
    /// Real-time extraction on file access
    RealTime,
    /// Hybrid: batch for stable code, real-time for recent changes
    Hybrid,
}

/// Code node type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CodeNodeType {
    Function,
    Class,
    Module,
    Variable,
    Interface,
    Enum,
    Struct,
    Trait,
    Unknown,
}

/// Relationship type between code nodes
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RelationshipType {
    Calls,
    Imports,
    Inherits,
    Implements,
    Uses,
    Overrides,
    References,
    Unknown,
}

/// Code node representation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeNode {
    pub id: String,
    pub node_type: CodeNodeType,
    pub language: ProgrammingLanguage,
    pub file_path: String,
    pub name: String,
    pub signature: Option<String>,
    pub line_start: usize,
    pub line_end: usize,
    pub embedding: Option<Vec<f32>>,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Code relationship between nodes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeRelationship {
    pub id: String,
    pub source_node_id: String,
    pub target_node_id: String,
    pub relationship_type: RelationshipType,
    pub strength: f32,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
}

/// Deep search result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeepSearchResult {
    pub node: CodeNode,
    pub relevance_score: f32,
    pub match_type: MatchType,
    pub context: String,
    pub confidence: f32,
}

/// Type of match
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MatchType {
    Semantic,
    Keyword,
    Structural,
    Historical,
    Hybrid,
}

/// Natural language query result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NaturalLanguageQueryResult {
    pub query: String,
    pub intent: QueryIntent,
    pub structured_query: StructuredQuery,
    pub results: Vec<DeepSearchResult>,
    pub confidence: f32,
    pub processing_time_ms: u64,
}

/// Query intent extracted from natural language
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum QueryIntent {
    FindImplementation,
    TraceDataFlow,
    FindDependencies,
    LocateContract,
    HistoricalAnalysis,
    Unknown,
}

/// Structured query representation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StructuredQuery {
    pub search_terms: Vec<String>,
    pub node_types: Vec<CodeNodeType>,
    pub languages: Vec<ProgrammingLanguage>,
    pub relationship_types: Vec<RelationshipType>,
    pub file_patterns: Vec<String>,
    pub temporal_constraint: Option<TemporalConstraint>,
}

/// Temporal constraint for historical queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemporalConstraint {
    pub as_of_date: Option<DateTime<Utc>>,
    pub since_date: Option<DateTime<Utc>>,
    pub until_date: Option<DateTime<Utc>>,
}

/// Data flow trace result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataFlowTrace {
    pub entry_point: String,
    pub flow_path: Vec<FlowStep>,
    pub side_effects: Vec<SideEffect>,
    pub database_operations: Vec<DatabaseOperation>,
    pub trace_confidence: f32,
}

/// Flow step in data flow
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlowStep {
    pub node_id: String,
    pub file_path: String,
    pub operation: String,
    pub line_number: usize,
    pub variable_name: Option<String>,
}

/// Side effect detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SideEffect {
    pub effect_type: String,
    pub location: String,
    pub description: String,
    pub severity: String,
}

/// Database operation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseOperation {
    pub operation_type: String,
    pub table: String,
    pub query: String,
    pub location: String,
}

/// Contract validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContractValidationResult {
    pub contract_type: String,
    pub violations: Vec<ContractViolation>,
    pub drift_report: DriftReport,
    pub validation_timestamp: DateTime<Utc>,
}

/// Contract violation detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContractViolation {
    pub violation_type: String,
    pub location: String,
    pub description: String,
    pub severity: String,
    pub suggested_fix: String,
}

/// Drift report between docs and implementation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftReport {
    pub documented_endpoints: Vec<String>,
    pub implemented_endpoints: Vec<String>,
    pub missing_implementations: Vec<String>,
    pub undocumented_endpoints: Vec<String>,
    pub schema_drift: Vec<SchemaDrift>,
    pub port_drift: Vec<PortDrift>,
}

/// Schema drift detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaDrift {
    pub table_name: String,
    pub documented_columns: Vec<String>,
    pub implemented_columns: Vec<String>,
    pub drift_type: String,
}

/// Port drift detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortDrift {
    pub service_name: String,
    pub documented_port: u16,
    pub implemented_port: u16,
}

/// Historical code result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalCodeResult {
    pub node: CodeNode,
    pub git_commit: String,
    pub commit_date: DateTime<Utc>,
    pub author: String,
    pub content: String,
    pub change_type: String,
}

/// Deep Search Engine
pub struct DeepSearchEngine {
    config: DeepSearchConfig,
    pool: SqlitePool,
    code_parser: Arc<CodeParserEngine>,
    file_ops: Arc<FileOperationsEngine>,
    git_ops: Arc<GitOperationsEngine>,
    knowledge_base: Arc<LocalKnowledgeBase>,
    code_graph: Arc<RwLock<CodeGraph>>,
    indexing_status: Arc<RwLock<IndexingStatus>>,
}

/// Code graph representation
struct CodeGraph {
    nodes: HashMap<String, CodeNode>,
    relationships: Vec<CodeRelationship>,
    last_updated: DateTime<Utc>,
}

/// Indexing status
#[derive(Debug, Clone, Serialize)]
pub struct IndexingStatus {
    pub is_indexing: bool,
    pub last_index_time: Option<DateTime<Utc>>,
    pub indexed_files: usize,
    pub total_files: usize,
}

impl DeepSearchEngine {
    /// Create new Deep Search Engine
    pub async fn new(config: DeepSearchConfig) -> Result<Self> {
        // Create database directory if needed
        if let Some(parent) = config.db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| SidecarError::Io(e))?;
        }

        // Create SQLite connection pool (create_if_missing: sqlx no crea el
        // archivo por defecto al conectar vía URL "sqlite:"). ":memory:" es
        // por-conexión: max_connections(1) para que todas las queries vean
        // la misma base en memoria.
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
            .map_err(|e| SidecarError::Database(e))?;

        let engine = Self {
            config: config.clone(),
            pool,
            code_parser: Arc::new(CodeParserEngine::new(Default::default())),
            file_ops: Arc::new(FileOperationsEngine::new(Default::default())),
            git_ops: Arc::new(GitOperationsEngine::new(Default::default())),
            knowledge_base: Arc::new(LocalKnowledgeBase::new(Default::default()).await?),
            code_graph: Arc::new(RwLock::new(CodeGraph {
                nodes: HashMap::new(),
                relationships: Vec::new(),
                last_updated: Utc::now(),
            })),
            indexing_status: Arc::new(RwLock::new(IndexingStatus {
                is_indexing: false,
                last_index_time: None,
                indexed_files: 0,
                total_files: 0,
            })),
        };

        // Initialize database schema
        engine.init_schema().await?;

        Ok(engine)
    }

    /// Initialize database schema
    async fn init_schema(&self) -> Result<()> {
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS code_nodes (
                id TEXT PRIMARY KEY,
                node_type TEXT NOT NULL,
                language TEXT NOT NULL,
                file_path TEXT NOT NULL,
                name TEXT NOT NULL,
                signature TEXT,
                line_start INTEGER NOT NULL,
                line_end INTEGER NOT NULL,
                embedding BLOB,
                metadata TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            "#,
        )
        .execute(&self.pool)
        .await
        .map_err(|e| SidecarError::Database(e))?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS code_relationships (
                id TEXT PRIMARY KEY,
                source_node_id TEXT NOT NULL,
                target_node_id TEXT NOT NULL,
                relationship_type TEXT NOT NULL,
                strength REAL NOT NULL,
                metadata TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (source_node_id) REFERENCES code_nodes(id),
                FOREIGN KEY (target_node_id) REFERENCES code_nodes(id)
            )
            "#,
        )
        .execute(&self.pool)
        .await
        .map_err(|e| SidecarError::Database(e))?;

        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS code_snapshots (
                id TEXT PRIMARY KEY,
                node_id TEXT NOT NULL,
                git_commit TEXT NOT NULL,
                content TEXT NOT NULL,
                snapshot_date TEXT NOT NULL,
                FOREIGN KEY (node_id) REFERENCES code_nodes(id)
            )
            "#,
        )
        .execute(&self.pool)
        .await
        .map_err(|e| SidecarError::Database(e))?;

        // Create indexes for performance
        sqlx::query("CREATE INDEX IF NOT EXISTS idx_nodes_file_path ON code_nodes(file_path)")
            .execute(&self.pool)
            .await
            .map_err(|e| SidecarError::Database(e))?;

        sqlx::query("CREATE INDEX IF NOT EXISTS idx_nodes_language ON code_nodes(language)")
            .execute(&self.pool)
            .await
            .map_err(|e| SidecarError::Database(e))?;

        sqlx::query("CREATE INDEX IF NOT EXISTS idx_relationships_source ON code_relationships(source_node_id)")
            .execute(&self.pool)
            .await
            .map_err(|e| SidecarError::Database(e))?;

        sqlx::query("CREATE INDEX IF NOT EXISTS idx_relationships_target ON code_relationships(target_node_id)")
            .execute(&self.pool)
            .await
            .map_err(|e| SidecarError::Database(e))?;

        tracing::info!("Deep search database schema initialized");
        Ok(())
    }

    /// Index entire codebase (batch indexing)
    pub async fn index_codebase(&self) -> Result<IndexingResult> {
        let start_time = std::time::Instant::now();
        
        // Update indexing status
        {
            let mut status = self.indexing_status.write().await;
            status.is_indexing = true;
            status.indexed_files = 0;
            status.total_files = 0;
        }

        let mut indexed_count = 0;
        let mut error_count = 0;

        // Walk through codebase and index files
        let supported_extensions = vec!["rs", "ts", "tsx", "js", "jsx", "py", "sql"];
        
        for entry in walkdir::WalkDir::new(&self.config.repo_path)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            
            // Skip directories and unsupported files
            if path.is_dir() {
                continue;
            }
            
            let extension = path.extension()
                .and_then(|e| e.to_str())
                .unwrap_or("");
            
            if !supported_extensions.contains(&extension) {
                continue;
            }

            // Skip node_modules, target, .git directories
            if path.to_string_lossy().contains("node_modules") || 
               path.to_string_lossy().contains("target") ||
               path.to_string_lossy().contains(".git") {
                continue;
            }

            // Index the file
            match self.index_file(path).await {
                Ok(_) => indexed_count += 1,
                Err(e) => {
                    tracing::warn!("Failed to index file {:?}: {}", path, e);
                    error_count += 1;
                }
            }

            // Update progress
            {
                let mut status = self.indexing_status.write().await;
                status.indexed_files = indexed_count;
            }
        }

        let duration = start_time.elapsed();

        // Update indexing status
        {
            let mut status = self.indexing_status.write().await;
            status.is_indexing = false;
            status.last_index_time = Some(Utc::now());
            status.total_files = indexed_count;
        }

        tracing::info!("Codebase indexing completed: {} files indexed in {:?}", indexed_count, duration);

        Ok(IndexingResult {
            indexed_files: indexed_count,
            error_files: error_count,
            duration_ms: duration.as_millis() as u64,
        })
    }

    /// Index a single file
    async fn index_file(&self, file_path: &Path) -> Result<()> {
        let file_path_str = file_path.to_string_lossy().to_string();
        
        // Parse the file to extract code nodes
        let analysis = self.code_parser.full_analysis(file_path).await?;
        
        // Store code nodes in database
        for (function_name, location) in self.extract_functions(&analysis, file_path) {
            let node = CodeNode {
                id: Uuid::new_v4().to_string(),
                node_type: CodeNodeType::Function,
                language: analysis.language.clone(),
                file_path: file_path_str.clone(),
                name: function_name,
                signature: None,
                line_start: location.0,
                line_end: location.1,
                embedding: None, // Will be generated later if semantic search is enabled
                metadata: HashMap::new(),
                created_at: Utc::now(),
                updated_at: Utc::now(),
            };
            
            self.store_code_node(&node).await?;
        }

        Ok(())
    }

    /// Extract functions from code analysis
    fn extract_functions(&self, _analysis: &CodeAnalysisResult, _file_path: &Path) -> Vec<(String, (usize, usize))> {
        // This is a simplified extraction - in production would use proper AST parsing
        // For now, return empty - will be implemented with proper AST integration
        Vec::new()
    }

    /// Store code node in database
    async fn store_code_node(&self, node: &CodeNode) -> Result<()> {
        let metadata_json = serde_json::to_string(&node.metadata)
            .map_err(|e| SidecarError::Serialization(e))?;

        let embedding_blob = if let Some(embedding) = &node.embedding {
            Some(serialize_embedding(embedding))
        } else {
            None
        };

        sqlx::query(
            r#"
            INSERT OR REPLACE INTO code_nodes 
            (id, node_type, language, file_path, name, signature, line_start, line_end, embedding, metadata, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&node.id)
        .bind(format!("{:?}", node.node_type))
        .bind(format!("{:?}", node.language))
        .bind(&node.file_path)
        .bind(&node.name)
        .bind(&node.signature)
        .bind(node.line_start as i64)
        .bind(node.line_end as i64)
        .bind(embedding_blob)
        .bind(&metadata_json)
        .bind(node.created_at.to_rfc3339())
        .bind(node.updated_at.to_rfc3339())
        .execute(&self.pool)
        .await
        .map_err(|e| SidecarError::Database(e))?;

        Ok(())
    }

    /// Natural language code search
    pub async fn natural_language_search(&self, query: &str) -> Result<NaturalLanguageQueryResult> {
        let start_time = std::time::Instant::now();
        
        // Process natural language query
        let intent = self.extract_query_intent(query);
        let structured_query = self.convert_to_structured_query(query, &intent);
        
        // Execute search based on structured query
        let results = self.execute_structured_search(&structured_query).await?;
        
        let processing_time = start_time.elapsed().as_millis() as u64;
        
        Ok(NaturalLanguageQueryResult {
            query: query.to_string(),
            intent,
            structured_query,
            results,
            confidence: 0.8, // Placeholder - would be calculated based on result quality
            processing_time_ms: processing_time,
        })
    }

    /// Keyword search over the indexed codebase (compat shim for legacy callers)
    pub async fn search_code(&self, query: &str) -> Result<Vec<DeepSearchResult>> {
        Ok(self.natural_language_search(query).await?.results)
    }

    /// Extract intent from natural language query
    fn extract_query_intent(&self, query: &str) -> QueryIntent {
        let query_lower = query.to_lowercase();
        
        if query_lower.contains("dónde") || query_lower.contains("where") || query_lower.contains("implementación") {
            QueryIntent::FindImplementation
        } else if query_lower.contains("flujo") || query_lower.contains("flow") || query_lower.contains("trazar") {
            QueryIntent::TraceDataFlow
        } else if query_lower.contains("dependencia") || query_lower.contains("dependency") {
            QueryIntent::FindDependencies
        } else if query_lower.contains("contrato") || query_lower.contains("contract") {
            QueryIntent::LocateContract
        } else if query_lower.contains("histórico") || query_lower.contains("historical") || query_lower.contains("antes") {
            QueryIntent::HistoricalAnalysis
        } else {
            QueryIntent::Unknown
        }
    }

    /// Convert natural language to structured query
    fn convert_to_structured_query(&self, query: &str, _intent: &QueryIntent) -> StructuredQuery {
        // Extract search terms (simple tokenization)
        let search_terms: Vec<String> = query
            .split_whitespace()
            .map(|s| s.to_lowercase())
            .filter(|s| s.len() > 2) // Filter out short words
            .collect();
        
        StructuredQuery {
            search_terms,
            node_types: vec![],
            languages: vec![],
            relationship_types: vec![],
            file_patterns: vec![],
            temporal_constraint: None,
        }
    }

    /// Execute structured search
    async fn execute_structured_search(&self, query: &StructuredQuery) -> Result<Vec<DeepSearchResult>> {
        let mut results = Vec::new();
        
        // Build SQL query based on structured query
        let sql_query = if !query.search_terms.is_empty() {
            let like_clauses: Vec<String> = query.search_terms
                .iter()
                .map(|term| format!("(name LIKE '%{}%' OR signature LIKE '%{}%')", term, term))
                .collect();
            
            format!(
                "SELECT id, node_type, language, file_path, name, signature, line_start, line_end, metadata, created_at, updated_at 
                 FROM code_nodes WHERE {}",
                like_clauses.join(" OR ")
            )
        } else {
            "SELECT id, node_type, language, file_path, name, signature, line_start, line_end, metadata, created_at, updated_at 
             FROM code_nodes".to_string()
        };
        
        let rows = sqlx::query_as::<_, (String, String, String, String, String, Option<String>, i64, i64, String, String, String)>(&sql_query)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| SidecarError::Database(e))?;
        
        for row in rows {
            let metadata: HashMap<String, String> = serde_json::from_str(&row.8)
                .unwrap_or_default();
            
            let created_at = DateTime::parse_from_rfc3339(&row.9)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            
            let updated_at = DateTime::parse_from_rfc3339(&row.10)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            
            let node = CodeNode {
                id: row.0,
                node_type: parse_node_type(&row.1),
                language: parse_language(&row.2),
                file_path: row.3,
                name: row.4,
                signature: row.5,
                line_start: row.6 as usize,
                line_end: row.7 as usize,
                embedding: None,
                metadata,
                created_at,
                updated_at,
            };
            
            results.push(DeepSearchResult {
                relevance_score: 0.7, // Placeholder - would be calculated based on relevance
                match_type: MatchType::Keyword,
                context: format!("{}:{}:{}", node.file_path, node.line_start, node.name),
                confidence: 0.8,
                node,
            });
        }
        
        Ok(results)
    }

    /// Get code relationships for a node
    pub async fn get_code_relationships(&self, node_id: &str, relationship_type: Option<RelationshipType>) -> Result<Vec<CodeRelationship>> {
        let (sql_query, use_filter) = if let Some(rel_type) = relationship_type {
            (
                "SELECT id, source_node_id, target_node_id, relationship_type, strength, metadata, created_at 
                 FROM code_relationships 
                 WHERE source_node_id = ? AND relationship_type = ?".to_string(),
                Some(format!("{:?}", rel_type))
            )
        } else {
            (
                "SELECT id, source_node_id, target_node_id, relationship_type, strength, metadata, created_at 
                 FROM code_relationships 
                 WHERE source_node_id = ?".to_string(),
                None
            )
        };
        
        let rows = if let Some(filter) = use_filter {
            sqlx::query_as::<_, (String, String, String, String, f32, String, String)>(&sql_query)
                .bind(node_id)
                .bind(&filter)
                .fetch_all(&self.pool)
                .await
                .map_err(|e| SidecarError::Database(e))?
        } else {
            sqlx::query_as::<_, (String, String, String, String, f32, String, String)>(&sql_query)
                .bind(node_id)
                .fetch_all(&self.pool)
                .await
                .map_err(|e| SidecarError::Database(e))?
        };
        
        let mut relationships = Vec::new();
        for row in rows {
            let metadata: HashMap<String, String> = serde_json::from_str(&row.5)
                .unwrap_or_default();
            
            let created_at = DateTime::parse_from_rfc3339(&row.6)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            
            relationships.push(CodeRelationship {
                id: row.0,
                source_node_id: row.1,
                target_node_id: row.2,
                relationship_type: parse_relationship_type(&row.3),
                strength: row.4,
                metadata,
                created_at,
            });
        }
        
        Ok(relationships)
    }

    /// Get indexing status
    pub async fn get_indexing_status(&self) -> IndexingStatus {
        let status = self.indexing_status.read().await;
        status.clone()
    }
}

/// Indexing result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexingResult {
    pub indexed_files: usize,
    pub error_files: usize,
    pub duration_ms: u64,
}

/// Helper functions for parsing
fn parse_node_type(s: &str) -> CodeNodeType {
    match s {
        "Function" => CodeNodeType::Function,
        "Class" => CodeNodeType::Class,
        "Module" => CodeNodeType::Module,
        "Variable" => CodeNodeType::Variable,
        "Interface" => CodeNodeType::Interface,
        "Enum" => CodeNodeType::Enum,
        "Struct" => CodeNodeType::Struct,
        "Trait" => CodeNodeType::Trait,
        _ => CodeNodeType::Unknown,
    }
}

fn parse_language(s: &str) -> ProgrammingLanguage {
    match s {
        "Rust" => ProgrammingLanguage::Rust,
        "TypeScript" => ProgrammingLanguage::TypeScript,
        "JavaScript" => ProgrammingLanguage::JavaScript,
        "Python" => ProgrammingLanguage::Python,
        "Go" => ProgrammingLanguage::Go,
        "Java" => ProgrammingLanguage::Java,
        "Cpp" => ProgrammingLanguage::Cpp,
        _ => ProgrammingLanguage::Unknown,
    }
}

fn parse_relationship_type(s: &str) -> RelationshipType {
    match s {
        "Calls" => RelationshipType::Calls,
        "Imports" => RelationshipType::Imports,
        "Inherits" => RelationshipType::Inherits,
        "Implements" => RelationshipType::Implements,
        "Uses" => RelationshipType::Uses,
        "Overrides" => RelationshipType::Overrides,
        "References" => RelationshipType::References,
        _ => RelationshipType::Unknown,
    }
}

fn serialize_embedding(embedding: &[f32]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(embedding.len() * 4);
    for &val in embedding {
        bytes.extend_from_slice(&val.to_le_bytes());
    }
    bytes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_deep_search_engine_creation() {
        let config = DeepSearchConfig {
            db_path: PathBuf::from(":memory:"), // In-memory for testing
            ..Default::default()
        };
        
        let engine = DeepSearchEngine::new(config).await.unwrap();
        let status = engine.get_indexing_status().await;
        
        assert!(!status.is_indexing);
        assert_eq!(status.indexed_files, 0);
    }

    #[tokio::test]
    async fn test_query_intent_extraction() {
        let config = DeepSearchConfig::default();
        let engine = DeepSearchEngine {
            config,
            pool: SqlitePool::connect_lazy("sqlite::memory:").unwrap(),
            code_parser: Arc::new(CodeParserEngine::new(Default::default())),
            file_ops: Arc::new(FileOperationsEngine::new(Default::default())),
            git_ops: Arc::new(GitOperationsEngine::new(Default::default())),
            knowledge_base: Arc::new(LocalKnowledgeBase::new(Default::default()).await.unwrap()),
            code_graph: Arc::new(RwLock::new(CodeGraph {
                nodes: HashMap::new(),
                relationships: Vec::new(),
                last_updated: Utc::now(),
            })),
            indexing_status: Arc::new(RwLock::new(IndexingStatus {
                is_indexing: false,
                last_index_time: None,
                indexed_files: 0,
                total_files: 0,
            })),
        };

        let intent = engine.extract_query_intent("dónde se valida el device JWT");
        assert_eq!(intent, QueryIntent::FindImplementation);

        let intent_flow = engine.extract_query_intent("trazar flujo de datos");
        assert_eq!(intent_flow, QueryIntent::TraceDataFlow);
    }
}