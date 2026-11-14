//! Visualization Layer
//!
//! This module provides visualization capabilities for the system:
//! - Knowledge Graph Visualization: Visual representation of project knowledge
//! - Interactive Graphs: Interactive exploration of relationships
//! - Real-time Updates: Live updates as knowledge grows

pub mod knowledge_graph;

pub use knowledge_graph::{
    GraphExport, KnowledgeGraph, KnowledgeGraphVisualizer, VisualizationConfig,
};
