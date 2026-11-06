//! ByeBut RAG Enhanced - RAG Real con Knowledge Específico ByeBut
//!
//! Sistema de Retrieval-Augmented Generation potenciado con:
//! - AGENTS.md indexado en Unified Knowledge Engine
//! - Código relevante del repo ByeBut
//! - Cohesion Bridge para integración cross-domain
//! - Candle Mistral para inferencia local sin Ollama
//!
//! 💡 INNOVACIÓN DISRUPTIVA: Knowledge específico ByeBut
//! - Cada agente consulta AGENTS.md + código antes de decidir
//! - Contexto específico del repo ByeBut (no genérico)
//! - Integración con Meta-Learning para feedback loop

use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use crate::modules::candle_mistral::{CandleMistralConfig, CandleMistralEngine};
use crate::modules::multi_agent_capture::AgentType;
use crate::modules::unified_knowledge_engine::{
    KnowledgeCategory, KnowledgeNode, UniversalKnowledgeGraph,
};

/// Configuración para ByeBut RAG Enhanced
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ByeButRagConfig {
    /// Ruta a AGENTS.md
    pub agents_md_path: PathBuf,
    /// Ruta al código fuente del repo
    pub codebase_path: PathBuf,
    /// Máximo de chunks de contexto a incluir
    pub max_context_chunks: usize,
    /// Umbral de similitud para incluir chunks
    pub similarity_threshold: f32,
}

impl Default for ByeButRagConfig {
    fn default() -> Self {
        Self {
            agents_md_path: PathBuf::from("../AGENTS.md"),
            codebase_path: PathBuf::from("."),
            max_context_chunks: 10,
            similarity_threshold: 0.7,
        }
    }
}

/// Resultado de RAG con contexto enriquecido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RagResult {
    pub query: String,
    pub answer: String,
    pub context_chunks: Vec<ContextChunk>,
    pub confidence: f32,
    pub sources: Vec<String>,
}

/// Chunk de contexto con metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextChunk {
    pub content: String,
    pub source: String,
    pub source_type: ContextSourceType,
    pub relevance_score: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ContextSourceType {
    AgentsMd,
    CodeRust,
    CodeTypeScript,
    KnowledgeGraph,
    LearningInsight,
}

/// ByeBut RAG Enhanced Engine
pub struct ByeButRagEnhanced {
    config: ByeButRagConfig,
    knowledge_graph: Arc<UniversalKnowledgeGraph>,
    mistral_engine: Arc<RwLock<CandleMistralEngine>>,
    indexed: Arc<RwLock<bool>>,
}

impl ByeButRagEnhanced {
    pub fn new(
        config: ByeButRagConfig,
        knowledge_graph: Arc<UniversalKnowledgeGraph>,
        mistral_config: CandleMistralConfig,
    ) -> Self {
        let mistral_engine = Arc::new(RwLock::new(CandleMistralEngine::with_config(
            mistral_config,
        )));

        Self {
            config,
            knowledge_graph,
            mistral_engine,
            indexed: Arc::new(RwLock::new(false)),
        }
    }

    /// Indexar AGENTS.md y código relevante en Knowledge Graph
    pub async fn index_knowledge(&self) -> Result<()> {
        info!("[ByeButRagEnhanced] Indexing AGENTS.md and codebase...");

        // 1. Indexar AGENTS.md
        self.index_agents_md().await?;

        self.index_rust_code().await?;

        *self.indexed.write().await = true;

        info!("[ByeButRagEnhanced] Knowledge indexing completed");
        Ok(())
    }

    async fn index_agents_md(&self) -> Result<()> {
        let agents_md_path = if self.config.agents_md_path.is_absolute() {
            self.config.agents_md_path.clone()
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(&self.config.agents_md_path)
        };

        if !agents_md_path.exists() {
            return Err(anyhow!(
                "AGENTS.md not found at {}",
                agents_md_path.display()
            ));
        }

        let content =
            std::fs::read_to_string(&agents_md_path).context("Failed to read AGENTS.md")?;

        // Dividir en chunks (por sección)
        let chunks = self.chunk_agents_md(&content);

        for (i, chunk) in chunks.iter().enumerate() {
            let node = KnowledgeNode {
                node_id: format!("agents-md-chunk-{}", i),
                category: KnowledgeCategory::CodePattern,
                title: format!("AGENTS.md - Section {}", i + 1),
                content: chunk.clone(),
                source_agent: AgentType::LearningEngine,
                confidence: 1.0,
                tags: vec![
                    "AGENTS.md".to_string(),
                    "policy".to_string(),
                    "byebut".to_string(),
                ],
                related_files: vec![agents_md_path.display().to_string()],
                created_at: chrono::Utc::now(),
                last_accessed: chrono::Utc::now(),
                access_count: 0,
                embedding: Vec::new(),
                edges: Vec::new(),
            };

            self.knowledge_graph.add_node(node).await;
        }

        info!(
            "[ByeButRagEnhanced] Indexed {} chunks from AGENTS.md",
            chunks.len()
        );

        Ok(())
    }

    fn chunk_agents_md(&self, content: &str) -> Vec<String> {
        // Dividir por headers (#)
        let mut chunks = Vec::new();
        let lines: Vec<&str> = content.lines().collect();
        let mut current_chunk = String::new();

        for line in lines {
            if line.starts_with("#") && !current_chunk.is_empty() {
                chunks.push(current_chunk.clone());
                current_chunk.clear();
            }
            current_chunk.push_str(line);
            current_chunk.push('\n');
        }

        if !current_chunk.is_empty() {
            chunks.push(current_chunk);
        }

        chunks
    }

    async fn index_rust_code(&self) -> Result<()> {
        // Indexar archivos Rust clave de rust-sidecar/src/modules/
        let codebase_path = if self.config.codebase_path.is_absolute() {
            self.config.codebase_path.clone()
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(&self.config.codebase_path)
        };
        let modules_path = codebase_path.join("src/modules");

        if !modules_path.exists() {
            debug!(
                "[ByeButRagEnhanced] Modules path not found: {}",
                modules_path.display()
            );
            return Ok(());
        }

        let key_files = vec![
            "cohesion_bridge.rs",
            "meta_learning_engine.rs",
            "unified_knowledge_engine.rs",
            "unified_prediction_engine.rs",
            "meta_orchestrator.rs",
        ];

        for file_name in key_files {
            let file_path = modules_path.join(file_name);
            if !file_path.exists() {
                continue;
            }

            if !file_path.exists() {
                continue;
            }

            let content = std::fs::read_to_string(&file_path)
                .with_context(|| format!("Failed to read {}", file_path.display()))?;
            let node = KnowledgeNode {
                node_id: format!("rust-code-{}", file_name.replace(".rs", "")),
                category: KnowledgeCategory::CodePattern,
                title: format!("Rust Module: {}", file_name),
                content,
                source_agent: AgentType::LearningEngine,
                confidence: 1.0,
                tags: vec![
                    "rust".to_string(),
                    "byebut".to_string(),
                    file_name.to_string(),
                ],
                related_files: vec![file_path.display().to_string()],
                created_at: chrono::Utc::now(),
                last_accessed: chrono::Utc::now(),
                access_count: 0,
                embedding: Vec::new(),
                edges: Vec::new(),
            };

            self.knowledge_graph.add_node(node).await;
        }

        info!("[ByeButRagEnhanced] Indexed key Rust modules");
        Ok(())
    }

    /// Consultar con RAG enriquecido
    pub async fn query(&self, query: &str) -> Result<RagResult> {
        if !*self.indexed.read().await {
            warn!("[ByeButRagEnhanced] Knowledge not indexed, indexing now...");
            self.index_knowledge().await?;
        }

        let search_results = self
            .knowledge_graph
            .search_similar(query, self.config.max_context_chunks)
            .await;
        let mut context_chunks = Vec::with_capacity(search_results.len());
        for result in search_results {
            let node = result.node;
            context_chunks.push(ContextChunk {
                content: node.content.clone(),
                source: node.node_id.clone(),
                source_type: ContextSourceType::KnowledgeGraph,
                relevance_score: result.relevance_score as f32,
            });
        }

        context_chunks.retain(|c| c.relevance_score >= self.config.similarity_threshold);
        context_chunks.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        context_chunks.truncate(self.config.max_context_chunks);

        // 4. Construir prompt con contexto
        let context_text = context_chunks
            .iter()
            .map(|c| format!("Source: {}\nContent: {}", c.source, c.content))
            .collect::<Vec<_>>()
            .join("\n\n---\n\n");

        let prompt = if context_text.is_empty() {
            query.to_string()
        } else {
            format!(
                "Contexto específico ByeBut (AGENTS.md + código):\n{}\n\nPregunta: {}",
                context_text, query
            )
        };

        // 5. Generar respuesta con Candle Mistral
        let mut engine = self.mistral_engine.write().await;
        if !engine.is_loaded() {
            engine.load_model().await?;
        }

        use crate::llm_integration::llm_client::GenerationParams;
        let params = GenerationParams {
            max_tokens: 512,
            temperature: 0.7,
            top_p: 0.9,
            ..Default::default()
        };

        let answer = engine.generate_response(&prompt, &params).await?;

        // 6. Calcular confianza basada en relevancia del contexto
        let confidence = if context_chunks.is_empty() {
            0.0
        } else {
            let avg_relevance: f32 = context_chunks
                .iter()
                .map(|c| c.relevance_score)
                .sum::<f32>()
                / context_chunks.len() as f32;
            avg_relevance
        };

        let sources = context_chunks.iter().map(|c| c.source.clone()).collect();

        Ok(RagResult {
            query: query.to_string(),
            answer,
            context_chunks,
            confidence,
            sources,
        })
    }

    /// Consultar específica para un agente (con contexto de agente)
    pub async fn query_for_agent(&self, query: &str, agent_type: AgentType) -> Result<RagResult> {
        let agent_context = format!(
            "Agente: {:?}\nContexto del agente: {}",
            agent_type,
            self.get_agent_context(agent_type)
        );

        let enhanced_query = format!("{}\n\nPregunta: {}", agent_context, query);
        self.query(&enhanced_query).await
    }

    fn get_agent_context(&self, agent_type: AgentType) -> String {
        match agent_type {
            AgentType::SwarmLearning => "Agente de aprendizaje Swarm - coordina múltiples instancias de agentes en paralelo".to_string(),
            AgentType::AutonomousCodeQuality => "Agente de calidad de código autónomo - genera y verifica código con estándares ByeBut".to_string(),
            AgentType::BiologicalImmune => "Sistema inmune biológico - detecta y repara anomalías del sistema".to_string(),
            AgentType::BlockchainConsensus => "Motor de consenso blockchain - Proof-of-Impact para ByeBut Chain L1".to_string(),
            AgentType::LearningEngine => "Motor de aprendizaje - feedback loop y transferencia cross-agent".to_string(),
            _ => "Agente genérico ByeBut".to_string(),
        }
    }

    pub async fn is_indexed(&self) -> bool {
        *self.indexed.read().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_is_valid() {
        let config = ByeButRagConfig::default();
        assert_eq!(config.max_context_chunks, 10);
        assert_eq!(config.similarity_threshold, 0.7);
        assert_eq!(config.agents_md_path, PathBuf::from("../AGENTS.md"));
    }

    #[tokio::test]
    async fn indexing_loads_agents_and_existing_rust_modules() {
        let directory = tempfile::tempdir().unwrap();
        let agents_md = directory.path().join("AGENTS.md");
        let modules = directory.path().join("src/modules");
        std::fs::create_dir_all(&modules).unwrap();
        std::fs::write(&agents_md, "# ByeBut\nUse Rust tests to verify changes.").unwrap();
        std::fs::write(
            modules.join("cohesion_bridge.rs"),
            "Cohesion Bridge test module",
        )
        .unwrap();

        let graph = Arc::new(UniversalKnowledgeGraph::new());
        let rag = ByeButRagEnhanced::new(
            ByeButRagConfig {
                agents_md_path: agents_md,
                codebase_path: directory.path().to_path_buf(),
                ..ByeButRagConfig::default()
            },
            graph.clone(),
            CandleMistralConfig::default(),
        );

        rag.index_knowledge().await.unwrap();

        assert!(rag.is_indexed().await);
        assert_eq!(graph.search_by_text("Cohesion Bridge", 10).await.len(), 2);
    }

    #[tokio::test]
    async fn indexing_fails_when_agents_file_is_missing() {
        let directory = tempfile::tempdir().unwrap();
        let graph = Arc::new(UniversalKnowledgeGraph::new());
        let rag = ByeButRagEnhanced::new(
            ByeButRagConfig {
                agents_md_path: directory.path().join("missing.md"),
                codebase_path: directory.path().to_path_buf(),
                ..ByeButRagConfig::default()
            },
            graph,
            CandleMistralConfig::default(),
        );

        assert!(rag.index_knowledge().await.is_err());
        assert!(!rag.is_indexed().await);
    }
}
