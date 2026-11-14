//! Visualization API
//!
//! REST API endpoints for knowledge graph visualization:
//! - Generate knowledge graphs
//! - Export graphs for visualization libraries
//! - Get cached graphs
//! - Configure visualization settings

use crate::visualization::knowledge_graph::{
    ColorScheme, EdgeSizeMode, LayoutAlgorithm, NodeSizeMode, VisualizationConfig,
};
use crate::visualization::{GraphExport, KnowledgeGraph, KnowledgeGraphVisualizer};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Request to generate knowledge graph
#[derive(Debug, Deserialize)]
pub struct GenerateGraphRequest {
    pub config: VisualizationConfig,
}

/// Response with knowledge graph
#[derive(Debug, Serialize)]
pub struct GenerateGraphResponse {
    pub success: bool,
    pub graph: Option<KnowledgeGraph>,
    pub message: String,
}

/// Response with graph export
#[derive(Debug, Serialize)]
pub struct ExportGraphResponse {
    pub success: bool,
    pub export: Option<GraphExport>,
    pub message: String,
}

/// Response with cached graph
#[derive(Debug, Serialize)]
pub struct GetCachedGraphResponse {
    pub success: bool,
    pub graph: Option<KnowledgeGraph>,
    pub message: String,
}

/// Visualization API handler
pub struct VisualizationApiHandler {
    visualizer: Arc<RwLock<Option<Arc<KnowledgeGraphVisualizer>>>>,
}

impl VisualizationApiHandler {
    pub fn new(visualizer: Arc<RwLock<Option<Arc<KnowledgeGraphVisualizer>>>>) -> Self {
        Self { visualizer }
    }

    /// Check if visualizer is available
    async fn check_visualizer_available(&self) -> Option<Arc<KnowledgeGraphVisualizer>> {
        let viz_guard = self.visualizer.read().await;
        viz_guard.as_ref().cloned()
    }
}

/// Generate knowledge graph
pub async fn generate_graph(
    handler: web::Data<VisualizationApiHandler>,
    _req: web::Json<GenerateGraphRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let visualizer = match handler.check_visualizer_available().await {
        Some(v) => v,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Visualizer not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let config = VisualizationConfig {
        layout_algorithm: LayoutAlgorithm::ForceDirected,
        color_scheme: ColorScheme::ByType,
        node_size: NodeSizeMode::ByImportance,
        edge_width: EdgeSizeMode::ByStrength,
        show_labels: true,
        show_clusters: true,
        animation_enabled: false,
    };

    let result = visualizer.generate_graph(config).await;

    match result {
        Ok(graph) => Ok(HttpResponse::Ok().json(GenerateGraphResponse {
            success: true,
            graph: Some(graph),
            message: "Knowledge graph generated successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(GenerateGraphResponse {
                success: false,
                graph: None,
                message: format!("Graph generation error: {}", e),
            }),
        ),
    }
}

/// Export knowledge graph
pub async fn export_graph(
    handler: web::Data<VisualizationApiHandler>,
    _req: web::Json<GenerateGraphRequest>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let visualizer = match handler.check_visualizer_available().await {
        Some(v) => v,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Visualizer not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    let config = VisualizationConfig {
        layout_algorithm: LayoutAlgorithm::ForceDirected,
        color_scheme: ColorScheme::ByType,
        node_size: NodeSizeMode::ByImportance,
        edge_width: EdgeSizeMode::ByStrength,
        show_labels: true,
        show_clusters: true,
        animation_enabled: false,
    };

    let result = visualizer.export_graph(config).await;

    match result {
        Ok(export) => Ok(HttpResponse::Ok().json(ExportGraphResponse {
            success: true,
            export: Some(export),
            message: "Graph exported successfully".to_string(),
        })),
        Err(e) => Ok(
            HttpResponse::InternalServerError().json(ExportGraphResponse {
                success: false,
                export: None,
                message: format!("Graph export error: {}", e),
            }),
        ),
    }
}

/// Get cached graph
pub async fn get_cached_graph(
    handler: web::Data<VisualizationApiHandler>,
    path: web::Path<String>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let visualizer = match handler.check_visualizer_available().await {
        Some(v) => v,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Visualizer not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };
    let graph_id = path.into_inner();

    let graph = visualizer.get_cached_graph(&graph_id).await;

    if let Some(graph) = graph {
        Ok(HttpResponse::Ok().json(GetCachedGraphResponse {
            success: true,
            graph: Some(graph),
            message: "Cached graph retrieved successfully".to_string(),
        }))
    } else {
        Ok(HttpResponse::NotFound().json(GetCachedGraphResponse {
            success: false,
            graph: None,
            message: "Cached graph not found".to_string(),
        }))
    }
}

/// Clear visualization cache
pub async fn clear_cache(
    handler: web::Data<VisualizationApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let visualizer = match handler.check_visualizer_available().await {
        Some(v) => v,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Visualizer not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    visualizer.clear_cache().await;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": "Visualization cache cleared",
    })))
}

/// Get visualization metadata
pub async fn get_metadata(
    handler: web::Data<VisualizationApiHandler>,
) -> std::result::Result<HttpResponse, actix_web::Error> {
    let visualizer = match handler.check_visualizer_available().await {
        Some(v) => v,
        None => {
            return Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "message": "Visualizer not available. Set ENABLE_ADVANCED_SYSTEMS=true"
            })))
        }
    };

    // Generate a quick graph to get metadata
    let config = VisualizationConfig {
        layout_algorithm: LayoutAlgorithm::ForceDirected,
        color_scheme: ColorScheme::ByType,
        node_size: NodeSizeMode::ByImportance,
        edge_width: EdgeSizeMode::ByStrength,
        show_labels: true,
        show_clusters: true,
        animation_enabled: false,
    };

    let result = visualizer.generate_graph(config).await;

    match result {
        Ok(graph) => Ok(HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "metadata": graph.metadata,
            "total_nodes": graph.nodes.len(),
            "total_edges": graph.edges.len(),
            "total_clusters": graph.clusters.len(),
        }))),
        Err(e) => Ok(HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "message": format!("Metadata retrieval error: {}", e),
        }))),
    }
}

/// Configure visualization API routes
pub fn visualization_routes() -> actix_web::Scope {
    web::scope("/visualization")
        .route("/generate", web::post().to(generate_graph))
        .route("/export", web::post().to(export_graph))
        .route("/cached/{graph_id}", web::get().to(get_cached_graph))
        .route("/cache/clear", web::post().to(clear_cache))
        .route("/metadata", web::get().to(get_metadata))
}
