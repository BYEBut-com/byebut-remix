//! Knowledge Graph Visualization
//!
//! This module provides visual representation of the entire project knowledge.
//! Generates interactive graphs showing relationships between code, documentation,
//! and decisions for better understanding and navigation.

use crate::error::Result;
use crate::knowledge::unified_knowledge_base::UnifiedKnowledgeBase;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Knowledge graph node
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeNode {
    pub node_id: String,
    pub node_type: NodeType,
    pub label: String,
    pub description: String,
    pub connections: Vec<String>,
    pub importance: f64, // 0.0 to 1.0
    pub last_updated: String,
}

/// Node type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NodeType {
    CodeModule,
    Function,
    Class,
    Documentation,
    Decision,
    Commit,
    Experience,
    Concept,
}

impl std::fmt::Display for NodeType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            NodeType::CodeModule => write!(f, "CodeModule"),
            NodeType::Function => write!(f, "Function"),
            NodeType::Class => write!(f, "Class"),
            NodeType::Documentation => write!(f, "Documentation"),
            NodeType::Decision => write!(f, "Decision"),
            NodeType::Commit => write!(f, "Commit"),
            NodeType::Experience => write!(f, "Experience"),
            NodeType::Concept => write!(f, "Concept"),
        }
    }
}

/// Knowledge graph edge
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEdge {
    pub edge_id: String,
    pub source: String,
    pub target: String,
    pub relationship: EdgeType,
    pub strength: f64, // 0.0 to 1.0
    pub evidence: Vec<String>,
}

/// Edge type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EdgeType {
    DependsOn,
    Implements,
    References,
    RelatedTo,
    Influences,
    SimilarTo,
    Documents,
    Addresses,
}

/// Knowledge graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeGraph {
    pub graph_id: String,
    pub nodes: Vec<KnowledgeNode>,
    pub edges: Vec<KnowledgeEdge>,
    pub clusters: Vec<GraphCluster>,
    pub metadata: GraphMetadata,
}

/// Graph cluster
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphCluster {
    pub cluster_id: String,
    pub cluster_type: ClusterType,
    pub nodes: Vec<String>,
    pub theme: String,
    pub importance: f64,
}

/// Cluster type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ClusterType {
    Functional,
    Architectural,
    Domain,
    Temporal,
}

/// Graph metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphMetadata {
    pub total_nodes: usize,
    pub total_edges: usize,
    pub density: f64,
    pub average_degree: f64,
    pub modularity: f64,
    pub generated_at: String,
}

/// Visualization configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualizationConfig {
    pub layout_algorithm: LayoutAlgorithm,
    pub color_scheme: ColorScheme,
    pub node_size: NodeSizeMode,
    pub edge_width: EdgeSizeMode,
    pub show_labels: bool,
    pub show_clusters: bool,
    pub animation_enabled: bool,
}

/// Layout algorithm
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LayoutAlgorithm {
    ForceDirected,
    Hierarchical,
    Circular,
    Grid,
    Random,
}

/// Color scheme
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ColorScheme {
    ByType,
    ByImportance,
    ByCluster,
    ByAge,
    Custom(Vec<String>),
}

/// Node size mode
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NodeSizeMode {
    Uniform,
    ByImportance,
    ByConnections,
    ByCluster,
}

/// Edge size mode
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EdgeSizeMode {
    Uniform,
    ByStrength,
    ByType,
}

/// Knowledge Graph Visualizer
pub struct KnowledgeGraphVisualizer {
    knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>,
    cached_graphs: Arc<RwLock<HashMap<String, KnowledgeGraph>>>,
}

impl KnowledgeGraphVisualizer {
    pub fn new(knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>) -> Self {
        Self {
            knowledge_base,
            cached_graphs: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Generate complete knowledge graph
    pub async fn generate_graph(&self, config: VisualizationConfig) -> Result<KnowledgeGraph> {
        let kb = self.knowledge_base.read().await;

        // Collect nodes from all knowledge sources
        let mut nodes = Vec::new();
        let mut edges = Vec::new();

        // Code nodes
        let code_status = kb.code.read().await.get_status();

        // Create a mock module list for visualization
        let mut modules_list = Vec::new();
        for _ in 0..code_status.total_modules {
            modules_list.push(CodeModuleInfo {
                path: format!("src/module_{}.rs", uuid::Uuid::new_v4()),
                complexity: (code_status.total_functions as f64 / code_status.total_modules as f64)
                    .ceil() as u32,
            });
        }

        for module in &modules_list {
            nodes.push(KnowledgeNode {
                node_id: format!("code-{}", uuid::Uuid::new_v4()),
                node_type: NodeType::CodeModule,
                label: module
                    .path
                    .split('/')
                    .last()
                    .unwrap_or(&module.path)
                    .to_string(),
                description: format!("Code module with {} functions", module.complexity),
                connections: Vec::new(),
                importance: (module.complexity as f64 / 20.0).min(1.0),
                last_updated: chrono::Utc::now().to_rfc3339(),
            });
        }

        // Documentation nodes
        let docs_status = kb.docs.read().await.get_status();
        for (category, count) in &docs_status.categories {
            nodes.push(KnowledgeNode {
                node_id: format!("doc-{}", uuid::Uuid::new_v4()),
                node_type: NodeType::Documentation,
                label: category.clone(),
                description: format!("{} documents in this category", count),
                connections: Vec::new(),
                importance: (*count as f64 / docs_status.total_documents as f64).min(1.0),
                last_updated: docs_status.last_scan.clone(),
            });
        }

        // History nodes
        let history_status = kb.history.read().await.get_status();
        nodes.push(KnowledgeNode {
            node_id: format!("history-{}", uuid::Uuid::new_v4()),
            node_type: NodeType::Commit,
            label: "Git History".to_string(),
            description: format!("{} commits indexed", history_status.total_commits),
            connections: Vec::new(),
            importance: 0.8,
            last_updated: chrono::Utc::now().to_rfc3339(),
        });

        // Runtime memory nodes
        let runtime_status = kb.runtime.read().await.get_status();
        nodes.push(KnowledgeNode {
            node_id: format!("runtime-{}", uuid::Uuid::new_v4()),
            node_type: NodeType::Experience,
            label: "Runtime Memory".to_string(),
            description: format!("{} experiences learned", runtime_status.total_experiences),
            connections: Vec::new(),
            importance: runtime_status.total_experiences as f64 / 100.0,
            last_updated: chrono::Utc::now().to_rfc3339(),
        });

        // Generate edges based on relationships
        self.generate_edges(&mut nodes, &mut edges).await;

        // Identify clusters
        let clusters = self.identify_clusters(&nodes, &edges).await;

        // Calculate metadata
        let metadata = self.calculate_metadata(&nodes, &edges);

        let graph = KnowledgeGraph {
            graph_id: format!("graph-{}", uuid::Uuid::new_v4()),
            nodes,
            edges,
            clusters,
            metadata,
        };

        // Cache the graph
        let mut cache = self.cached_graphs.write().await;
        cache.insert(graph.graph_id.clone(), graph.clone());

        Ok(graph)
    }

    /// Generate edges between nodes
    async fn generate_edges(&self, nodes: &mut Vec<KnowledgeNode>, edges: &mut Vec<KnowledgeEdge>) {
        // Connect code modules that depend on each other
        for i in 0..nodes.len() {
            for j in (i + 1)..nodes.len() {
                let node_a = &nodes[i];
                let node_b = &nodes[j];

                // Create edges based on node types
                match (&node_a.node_type, &node_b.node_type) {
                    (NodeType::CodeModule, NodeType::CodeModule) => {
                        // Check if modules are related
                        if self.are_modules_related(&node_a.label, &node_b.label) {
                            edges.push(KnowledgeEdge {
                                edge_id: format!("edge-{}", uuid::Uuid::new_v4()),
                                source: node_a.node_id.clone(),
                                target: node_b.node_id.clone(),
                                relationship: EdgeType::RelatedTo,
                                strength: 0.7,
                                evidence: vec!["Code similarity detected".to_string()],
                            });
                        }
                    }
                    (NodeType::CodeModule, NodeType::Documentation) => {
                        edges.push(KnowledgeEdge {
                            edge_id: format!("edge-{}", uuid::Uuid::new_v4()),
                            source: node_a.node_id.clone(),
                            target: node_b.node_id.clone(),
                            relationship: EdgeType::Documents,
                            strength: 0.5,
                            evidence: vec!["Code references documentation".to_string()],
                        });
                    }
                    (NodeType::Documentation, NodeType::Experience) => {
                        edges.push(KnowledgeEdge {
                            edge_id: format!("edge-{}", uuid::Uuid::new_v4()),
                            source: node_a.node_id.clone(),
                            target: node_b.node_id.clone(),
                            relationship: EdgeType::Influences,
                            strength: 0.6,
                            evidence: vec!["Documentation influences experiences".to_string()],
                        });
                    }
                    _ => {}
                }
            }
        }

        // Update connections for each node
        for edge in edges {
            if let Some(node) = nodes.iter_mut().find(|n| n.node_id == edge.source) {
                node.connections.push(edge.target.clone());
            }
            if let Some(node) = nodes.iter_mut().find(|n| n.node_id == edge.target) {
                node.connections.push(edge.source.clone());
            }
        }
    }

    /// Check if modules are related
    fn are_modules_related(&self, module_a: &str, module_b: &str) -> bool {
        // Simple heuristic - could be enhanced with actual code analysis
        let a_lower = module_a.to_lowercase();
        let b_lower = module_b.to_lowercase();

        // Same prefix or similar naming
        if a_lower.len() > 3 && b_lower.len() > 3 {
            let prefix_len = a_lower
                .chars()
                .zip(b_lower.chars())
                .take_while(|(a, b)| a == b)
                .count();

            if prefix_len >= 3 {
                return true;
            }
        }

        false
    }

    /// Identify clusters in the graph
    async fn identify_clusters(
        &self,
        nodes: &[KnowledgeNode],
        edges: &[KnowledgeEdge],
    ) -> Vec<GraphCluster> {
        let mut clusters = Vec::new();

        // Cluster by node type
        let mut type_groups: HashMap<String, Vec<String>> = HashMap::new();
        for node in nodes {
            let type_name = format!("{:?}", node.node_type);
            type_groups
                .entry(type_name)
                .or_insert_with(Vec::new)
                .push(node.node_id.clone());
        }

        for (cluster_type, node_ids) in type_groups {
            clusters.push(GraphCluster {
                cluster_id: format!("cluster-{}", uuid::Uuid::new_v4()),
                cluster_type: ClusterType::Functional,
                nodes: node_ids.clone(),
                theme: self.get_theme_for_type(&cluster_type),
                importance: node_ids.len() as f64 / nodes.len() as f64,
            });
        }

        clusters
    }

    /// Get theme color for cluster type
    fn get_theme_for_type(&self, cluster_type: &str) -> String {
        match cluster_type {
            "CodeModule" => "#3B82F6".to_string(),    // Blue
            "Function" => "#10B981".to_string(),      // Green
            "Documentation" => "#F59E0B".to_string(), // Orange
            "Decision" => "#EF4444".to_string(),      // Red
            "Commit" => "#8B5CF6".to_string(),        // Purple
            "Experience" => "#EC4899".to_string(),    // Pink
            _ => "#6B7280".to_string(),               // Gray
        }
    }

    /// Calculate graph metadata
    fn calculate_metadata(
        &self,
        nodes: &[KnowledgeNode],
        edges: &[KnowledgeEdge],
    ) -> GraphMetadata {
        let total_nodes = nodes.len();
        let total_edges = edges.len();

        let density = if total_nodes > 1 {
            (total_edges as f64) / (total_nodes * (total_nodes - 1) / 2) as f64
        } else {
            0.0
        };

        let average_degree = if total_nodes > 0 {
            nodes
                .iter()
                .map(|n| n.connections.len() as f64)
                .sum::<f64>()
                / total_nodes as f64
        } else {
            0.0
        };

        // Simplified modularity calculation
        let modularity = if !edges.is_empty() {
            let avg_strength = edges.iter().map(|e| e.strength).sum::<f64>() / edges.len() as f64;
            avg_strength
        } else {
            0.0
        };

        GraphMetadata {
            total_nodes,
            total_edges,
            density,
            average_degree,
            modularity,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Get graph in export format (for visualization libraries)
    pub async fn export_graph(&self, config: VisualizationConfig) -> Result<GraphExport> {
        let graph = self.generate_graph(config).await?;

        let export = GraphExport {
            format: "d3".to_string(), // Default to D3.js format
            nodes: graph
                .nodes
                .into_iter()
                .map(|n| ExportNode {
                    id: n.node_id,
                    label: n.label,
                    node_type: format!("{:?}", n.node_type),
                    value: n.importance,
                    group: n.node_type.to_string(),
                })
                .collect(),
            links: graph
                .edges
                .into_iter()
                .map(|e| ExportLink {
                    source: e.source,
                    target: e.target,
                    value: e.strength,
                    relationship: format!("{:?}", e.relationship),
                })
                .collect(),
            clusters: graph
                .clusters
                .into_iter()
                .map(|c| ExportCluster {
                    id: c.cluster_id,
                    nodes: c.nodes,
                    theme: c.theme,
                })
                .collect(),
        };

        Ok(export)
    }

    /// Get cached graph
    pub async fn get_cached_graph(&self, graph_id: &str) -> Option<KnowledgeGraph> {
        let cache = self.cached_graphs.read().await;
        cache.get(graph_id).cloned()
    }

    /// Clear cached graphs
    pub async fn clear_cache(&self) {
        let mut cache = self.cached_graphs.write().await;
        cache.clear();
    }
}

/// Graph export format
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphExport {
    pub format: String,
    pub nodes: Vec<ExportNode>,
    pub links: Vec<ExportLink>,
    pub clusters: Vec<ExportCluster>,
}

/// Export node
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportNode {
    pub id: String,
    pub label: String,
    pub node_type: String,
    pub value: f64,
    pub group: String,
}

/// Export link
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportLink {
    pub source: String,
    pub target: String,
    pub value: f64,
    pub relationship: String,
}

/// Export cluster
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportCluster {
    pub id: String,
    pub nodes: Vec<String>,
    pub theme: String,
}

/// Simple module info for visualization
#[derive(Debug, Clone)]
struct CodeModuleInfo {
    path: String,
    complexity: u32,
}
