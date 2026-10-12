//! Mind Map Generation
//!
//! Generates visual mind maps from sources using graph structures.
//! Reuses existing long_term_memory for node/edge structures.

use crate::autonomous::long_term_memory::{AssociationType, MemoryAssociation, MemoryNode};
use crate::ml::{RelationExtractionConfig, RelationExtractor, TopicExtractionConfig, TopicModeler};
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A mind map with nodes and edges
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MindMap {
    pub id: Uuid,
    pub nodes: Vec<MindMapNode>,
    pub edges: Vec<MindMapEdge>,
    pub metadata: MindMapMetadata,
}

/// A node in the mind map
/// Alias of MemoryNode from long_term_memory
pub type MindMapNode = MemoryNode;

/// An edge connecting two nodes
/// Alias of MemoryAssociation from long_term_memory
pub type MindMapEdge = MemoryAssociation;

/// Type of relationship between nodes
/// Aligned with AssociationType from long_term_memory
pub type RelationType = AssociationType;

/// Metadata about the mind map
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MindMapMetadata {
    pub created_at: DateTime<Utc>,
    pub source_count: usize,
    pub central_topic: String,
}

/// Generator for mind maps
pub struct MindMapGenerator;

impl MindMapGenerator {
    pub fn new() -> Self {
        Self
    }

    /// Generate a mind map from sources using topic modeling and relation extraction
    pub async fn generate_from_sources(&self, sources: Vec<super::Source>) -> Result<MindMap> {
        // Extract text from sources
        let combined_text: String = sources
            .iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Extract topics using ML module
        let topic_modeler = TopicModeler::new();
        let topic_config = TopicExtractionConfig::default();
        let topics = topic_modeler
            .extract_topics(&combined_text, topic_config)
            .await?;

        // Extract relations using ML module
        let relation_extractor = RelationExtractor::new();
        let relation_config = RelationExtractionConfig::default();
        let relations = relation_extractor
            .extract_relations(&combined_text, topics.clone(), relation_config)
            .await?;

        // Convert topics to mind map nodes
        let nodes: Vec<MindMapNode> = topics
            .iter()
            .map(|topic| MemoryNode {
                id: Uuid::new_v4().to_string(),
                content: topic.label.clone(),
                node_type: crate::autonomous::long_term_memory::NodeType::Concept,
                importance: topic.importance,
                access_count: 0,
                last_accessed: Utc::now().to_string(),
                created_at: Utc::now().to_string(),
                associations: vec![],
                context_tags: topic.keywords.clone(),
            })
            .collect();

        // Convert relations to mind map edges
        let edges: Vec<MindMapEdge> = relations
            .iter()
            .map(|rel| MemoryAssociation {
                source_id: rel.from.to_string(),
                target_id: rel.to.to_string(),
                association_type: match rel.relation_type {
                    crate::ml::RelationType::PartOf => AssociationType::Hierarchical,
                    crate::ml::RelationType::Related => AssociationType::Semantic,
                    crate::ml::RelationType::Causes => AssociationType::Causal,
                    crate::ml::RelationType::Influences => AssociationType::Functional,
                    crate::ml::RelationType::Contradicts => AssociationType::Semantic,
                    crate::ml::RelationType::Supports => AssociationType::Functional,
                    crate::ml::RelationType::Similar => AssociationType::Semantic,
                },
                strength: rel.strength,
                created_at: Utc::now().to_string(),
                last_reinforced: Utc::now().to_string(),
            })
            .collect();

        // Determine central topic (highest importance)
        let central_topic = topics.first().map(|t| t.label.clone()).unwrap_or_default();

        Ok(MindMap {
            id: Uuid::new_v4(),
            nodes,
            edges,
            metadata: MindMapMetadata {
                created_at: Utc::now(),
                source_count: sources.len(),
                central_topic,
            },
        })
    }

    /// Export mind map as SVG (direct SVG generation)
    pub async fn export_svg(&self, mind_map: &MindMap) -> Result<String> {
        // Generate SVG string directly
        self.export_dot_to_svg(mind_map).await
    }

    /// Convert mind map to SVG string (direct SVG generation)
    async fn export_dot_to_svg(&self, mind_map: &MindMap) -> Result<String> {
        let mut svg = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        svg.push_str("<svg width=\"1200\" height=\"800\" xmlns=\"http://www.w3.org/2000/svg\">\n");
        svg.push_str("  <rect width=\"100%\" height=\"100%\" fill=\"white\"/>\n");

        // Draw edges first (so they appear behind nodes)
        for edge in &mind_map.edges {
            let source_node = mind_map.nodes.iter().find(|n| n.id == edge.source_id);
            let target_node = mind_map.nodes.iter().find(|n| n.id == edge.target_id);

            if let (Some(source), Some(target)) = (source_node, target_node) {
                let x1 = (source.id.parse::<u64>().unwrap_or(0) % 1000 + 100) as i32;
                let y1 = (source.id.parse::<u64>().unwrap_or(0) % 600 + 100) as i32;
                let x2 = (target.id.parse::<u64>().unwrap_or(0) % 1000 + 100) as i32;
                let y2 = (target.id.parse::<u64>().unwrap_or(0) % 600 + 100) as i32;

                let color = match edge.association_type {
                    AssociationType::Causal => "red",
                    AssociationType::Hierarchical => "gray",
                    AssociationType::Functional => "green",
                    AssociationType::Semantic => "blue",
                    _ => "black",
                };

                let width = (edge.strength * 3.0) as i32;

                svg.push_str(&format!(
                    "  <line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" stroke=\"{}\" stroke-width=\"{}\" opacity=\"0.6\"/>\n",
                    x1, y1, x2, y2, color, width
                ));
            }
        }

        // Draw nodes
        for node in &mind_map.nodes {
            let x = (node.id.parse::<u64>().unwrap_or(0) % 1000 + 100) as i32;
            let y = (node.id.parse::<u64>().unwrap_or(0) % 600 + 100) as i32;
            let radius = (node.importance * 30.0) as i32 + 20;

            // Node circle
            svg.push_str(&format!(
                "  <circle cx=\"{}\" cy=\"{}\" r=\"{}\" fill=\"lightblue\" stroke=\"darkblue\" stroke-width=\"2\"/>\n",
                x, y, radius
            ));

            // Node label
            let label = if node.content.len() > 20 {
                &node.content[..20]
            } else {
                &node.content
            };

            svg.push_str(&format!(
                "  <text x=\"{}\" y=\"{}\" font-size=\"12\" text-anchor=\"middle\" fill=\"black\">{}</text>\n",
                x, y + 4, label
            ));
        }

        svg.push_str("</svg>");
        Ok(svg)
    }

    /// Export mind map as DOT (Graphviz)
    pub async fn export_dot(&self, mind_map: &MindMap) -> Result<String> {
        let mut dot = String::from("digraph MindMap {\n");
        dot.push_str("  rankdir=LR;\n");
        dot.push_str("  node [shape=box, style=rounded];\n\n");

        // Add nodes
        for node in &mind_map.nodes {
            let label = format!("{} ({:.2})", node.content, node.importance);
            dot.push_str(&format!("  \"{}\" [label=\"{}\"];\n", node.id, label));
        }

        dot.push('\n');

        // Add edges
        for edge in &mind_map.edges {
            let style = match edge.association_type {
                AssociationType::Causal => " [style=bold, color=red]",
                AssociationType::Hierarchical => " [style=dashed]",
                AssociationType::Functional => " [color=green]",
                AssociationType::Semantic => " [color=blue]",
                _ => "",
            };
            dot.push_str(&format!(
                "  \"{}\" -> \"{}\" [label=\"{:.2}\"{}];\n",
                edge.source_id, edge.target_id, edge.strength, style
            ));
        }

        dot.push_str("}\n");
        Ok(dot)
    }
}

impl Default for MindMapGenerator {
    fn default() -> Self {
        Self::new()
    }
}
