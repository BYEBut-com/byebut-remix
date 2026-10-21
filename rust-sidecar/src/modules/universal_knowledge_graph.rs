//! Universal Knowledge Graph — Grafo de conocimiento unificado
//!
//! Conecta descubrimientos de TODOS los agentes en una estructura
//! queryable que alimenta Hybrid RAG, Code Generator y Pattern Repository.
//!
//! COHESIÓN: Punto único de conocimiento para todo el sistema.
//! DISREGACIÓN: El grafo es inmutable desde lectura; escritura serializada.
//! INTUICIÓN: Similarity search por embedding local (cosine distance).

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info};

use crate::modules::multi_agent_capture::AgentType;

// ============================================================================
// KNOWLEDGE NODE
// ============================================================================

/// Categoría de conocimiento
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KnowledgeCategory {
    /// Patrones de código exitosos
    CodePattern,
    /// Descubrimiento de arquitectura
    ArchitectureDiscovery,
    /// Amenaza de seguridad y mitigación
    SecurityKnowledge,
    /// Predicción y resultado
    PredictionOutcome,
    /// Patrón biológico (auto-curación, consenso)
    BiologicalPattern,
    /// Conocimiento de blockchain/consenso
    BlockchainKnowledge,
    /// Conocimiento de dominio (ESG, CO2, wellness)
    DomainKnowledge,
    /// Lección aprendida
    LessonLearned,
    /// Configuración o threshold
    ConfigKnowledge,
    /// Error y resolución
    ErrorResolution,
    /// Insight estratégico (decisión de Quantum Annealing, orchestrator)
    StrategicInsight,
    /// Patrón de visualización (charts, paletas, layouts) - FASE 3
    VisualizationPattern,
    /// Paleta de colores (semántica, ESG, dominio) - FASE 3
    ColorScheme,
    /// Layout de visualización (grid, card, dashboard) - FASE 3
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
    /// Embedding local para similarity search (simple TF-IDF vector)
    pub embedding: Vec<f32>,
    /// IDs de nodos relacionados (edges del grafo)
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
    /// A causó B
    CausedBy,
    /// A resuelve B
    Resolves,
    /// A es similar a B
    SimilarTo,
    /// A requiere B
    Requires,
    /// A refina B (versión mejorada)
    Refines,
    /// A contradice B
    Contradicts,
    /// A complementa B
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

// ============================================================================
// UNIVERSAL KNOWLEDGE GRAPH
// ============================================================================

/// Grafo de conocimiento universal
///
/// Almacena y conecta conocimiento de TODOS los agentes del sistema.
/// Proporciona búsqueda por similaridad, categoría, y traversal de grafo.
pub struct UniversalKnowledgeGraph {
    /// Nodos indexados por ID
    nodes: Arc<RwLock<HashMap<String, KnowledgeNode>>>,
    /// Índice invertido: tag → node_ids
    tag_index: Arc<RwLock<HashMap<String, Vec<String>>>>,
    /// Índice por categoría
    category_index: Arc<RwLock<HashMap<KnowledgeCategory, Vec<String>>>>,
    /// Índice por agente fuente
    agent_index: Arc<RwLock<HashMap<AgentType, Vec<String>>>>,
    /// Capacidad máxima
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

    // ── Inserción ──────────────────────────────────────────────────────────

    /// Agregar un nodo al Knowledge Graph
    pub async fn add_node(&self, mut node: KnowledgeNode) -> String {
        let node_id = node.node_id.clone();

        // Generar embedding si está vacío
        if node.embedding.is_empty() {
            node.embedding = self.compute_simple_embedding(&node.title, &node.content);
        }

        // Actualizar índices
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

        // Eviction si excede capacidad (LRU por last_accessed)
        let mut nodes = self.nodes.write().await;
        if nodes.len() >= self.max_nodes {
            // Find least recently accessed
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

    /// Agregar una arista entre dos nodos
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

    // ── Búsqueda ───────────────────────────────────────────────────────────

    /// Buscar por similaridad de texto (cosine distance con embedding simple)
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

    /// Buscar por tag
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

    /// Buscar por categoría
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

    /// Buscar por agente fuente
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

    /// Buscar código similar (filtra por CodePattern)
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

    /// Traversal: obtener nodos conectados (1 nivel de profundidad)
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

    /// Buscar por texto libre — devuelve `Vec<KnowledgeNode>` ordenados por relevancia.
    ///
    /// Alias simplificado de `search_similar` para uso desde el CohesionBridge.
    pub async fn search_by_text(&self, query: &str, limit: usize) -> Vec<KnowledgeNode> {
        self.search_similar(query, limit)
            .await
            .into_iter()
            .map(|r| r.node)
            .collect()
    }

    /// Registrar acceso a un nodo (actualiza `last_accessed` y `access_count`)
    pub async fn record_access(&self, node_id: &str) {
        let mut nodes = self.nodes.write().await;
        if let Some(node) = nodes.get_mut(node_id) {
            node.last_accessed = Utc::now();
            node.access_count += 1;
        }
    }

    // ── Estadísticas ───────────────────────────────────────────────────────

    /// Obtener estadísticas del Knowledge Graph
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

    // ── VISUALIZATION PATTERNS (FASE 3) ───────────────────────────────────────

    /// Registrar patrones iniciales (implementación interna)
    pub async fn register_initial_patterns_impl(&self) {
        info!("[KnowledgeGraph] Registering initial visualization patterns");

        // Registrar paleta ESG
        let colors = vec![
            ("primary".to_string(), "#10B981".to_string()),
            ("secondary".to_string(), "#3B82F6".to_string()),
            ("accent".to_string(), "#F59E0B".to_string()),
        ];
        self.register_color_scheme("byebut_esg", &colors, "ESG semantic colors", 0.95).await;

        // Registrar template de LineChart (sin colores hardcodeados)
        let line_chart_template = "<LineChart data={data}>\n  <CartesianGrid strokeDasharray=\"3 3\" />\n  <XAxis dataKey=\"name\" />\n  <YAxis />\n  <Tooltip />\n  <Legend />\n  <Line type=\"monotone\" dataKey=\"value\" stroke=\"currentColor\" />\n</LineChart>";
        self.register_visualization_pattern(
            "LineChart_Recharts",
            line_chart_template,
            "Line",
            "recharts",
            0.9,
            None,
        ).await;

        // Registrar template de BarChart
        let bar_chart_template = "<BarChart data={data}>\n  <CartesianGrid strokeDasharray=\"3 3\" />\n  <XAxis dataKey=\"name\" />\n  <YAxis />\n  <Tooltip />\n  <Legend />\n  <Bar dataKey=\"value\" fill=\"currentColor\" />\n</BarChart>";
        self.register_visualization_pattern(
            "BarChart_Recharts",
            bar_chart_template,
            "Bar",
            "recharts",
            0.9,
            None,
        ).await;

        // Registrar template de RadarChart
        let radar_chart_template = "<RadarChart data={data}>\n  <PolarGrid />\n  <PolarAngleAxis dataKey=\"subject\" />\n  <PolarRadiusAxis />\n  <Radar name=\"value\" dataKey=\"value\" stroke=\"currentColor\" fill=\"currentColor\" fillOpacity={0.6} />\n</RadarChart>";
        self.register_visualization_pattern(
            "RadarChart_Recharts",
            radar_chart_template,
            "Radar",
            "recharts",
            0.9,
            None,
        ).await;
    }

    /// Registrar un patrón de visualización en el Knowledge Graph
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

    /// Registrar una paleta de colores en el Knowledge Graph
    pub async fn register_color_scheme(
        &self,
        palette_name: &str,
        colors: &[(String, String)], // (name, hex_value)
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
            tags: vec![
                "color_palette".to_string(),
                semantic_meaning.to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: self.compute_simple_embedding(palette_name, &colors_json),
            edges: Vec::new(),
        };

        self.add_node(node).await
    }

    /// Registrar un layout de chart en el Knowledge Graph
    pub async fn register_chart_layout(
        &self,
        layout_name: &str,
        layout_code: &str,
        layout_type: &str, // "grid", "card", "dashboard"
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

    /// Buscar patrones de visualización por tipo de chart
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
                    && node.tags.iter().any(|tag| *tag == format!("chart_type:{}", chart_type))
                    && node.tags.iter().any(|tag| *tag == format!("library:{}", library))
            })
            .take(limit)
            .cloned()
            .collect()
    }

    /// Buscar paletas de colores por significado semántico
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
    pub async fn search_chart_layout(
        &self,
        layout_type: &str,
        limit: usize,
    ) -> Vec<KnowledgeNode> {
        let nodes = self.nodes.read().await;
        
        nodes
            .values()
            .filter(|node| {
                node.category == KnowledgeCategory::ChartLayout
                    && node.tags.iter().any(|tag| *tag == format!("layout_type:{}", layout_type))
            })
            .take(limit)
            .cloned()
            .collect()
    }

    /// Buscar patrones de visualización similares (para generación)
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

    // ── Helpers ────────────────────────────────────────────────────────────

    /// Compute simple TF-IDF-like embedding (bag of words con frecuencia normalizada)
    fn compute_simple_embedding(&self, title: &str, content: &str) -> Vec<f32> {
        let combined = format!("{} {}", title.to_lowercase(), content.to_lowercase());
        let words: Vec<&str> = combined.split_whitespace().collect();

        // Use first 128 hash buckets as embedding dimensions
        let dim = 128;
        let mut embedding = vec![0.0f32; dim];

        for word in &words {
            let hash = simple_hash(word) % dim;
            embedding[hash] += 1.0;
        }

        // L2 normalize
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
// HELPERS
// ============================================================================

/// Cosine similarity entre dos vectores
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

/// Simple string hash (FNV-1a inspired)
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
    async fn test_add_and_search() {
        let kg = UniversalKnowledgeGraph::new();

        let node = KnowledgeNode {
            node_id: "test-1".to_string(),
            category: KnowledgeCategory::CodePattern,
            title: "Rust async handler pattern".to_string(),
            content: "Use async fn with Result return type for actix handlers".to_string(),
            source_agent: AgentType::AutonomousCodeQuality,
            confidence: 0.95,
            tags: vec!["rust".to_string(), "async".to_string()],
            related_files: vec!["src/api/handler.rs".to_string()],
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };

        kg.add_node(node).await;

        let results = kg.search_similar("rust async handler", 5).await;
        assert!(!results.is_empty());
        assert!(results[0].relevance_score > 0.0);
    }

    #[tokio::test]
    async fn test_search_by_category() {
        let kg = UniversalKnowledgeGraph::new();

        let node = KnowledgeNode {
            node_id: "sec-1".to_string(),
            category: KnowledgeCategory::SecurityKnowledge,
            title: "SQL injection prevention".to_string(),
            content: "Use parameterized queries".to_string(),
            source_agent: AgentType::SwarmSecurity,
            confidence: 0.99,
            tags: vec!["security".to_string()],
            related_files: vec![],
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };

        kg.add_node(node).await;

        let results = kg
            .search_by_category(KnowledgeCategory::SecurityKnowledge, 10)
            .await;
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].title, "SQL injection prevention");
    }

    #[test]
    fn test_cosine_similarity() {
        let a = vec![1.0, 0.0, 0.0];
        let b = vec![1.0, 0.0, 0.0];
        assert!((cosine_similarity(&a, &b) - 1.0).abs() < 0.001);

        let c = vec![0.0, 1.0, 0.0];
        assert!((cosine_similarity(&a, &c)).abs() < 0.001);
    }
}
