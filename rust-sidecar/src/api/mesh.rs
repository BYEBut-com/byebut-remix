//! Sidecar Mesh observability API
//!
//! Expone el estado de la malla de sidecars (SidecarMesh) que ya corre en
//! background desde main.rs: health checks cada 30s y learning sync cada 5min.
//! Solo lectura — no dispara sync ni health checks manuales.

use actix_web::{web, HttpResponse, Responder};
use serde::Serialize;
use std::sync::Arc;

use crate::modules::sidecar_mesh::SidecarMesh;

#[derive(Serialize)]
struct MeshNodeStatus {
    name: String,
    host: String,
    port: u16,
    is_healthy: bool,
    last_health_check: chrono::DateTime<chrono::Utc>,
    response_time_ms: u64,
    error_count: u64,
    capabilities: Vec<String>,
}

/// GET /api/v1/mesh/status — estado de cada sidecar en la malla
pub async fn mesh_status(mesh: web::Data<Arc<SidecarMesh>>) -> impl Responder {
    let nodes = mesh.get_mesh_status().await;
    let last_learning_sync = *mesh.last_learning_sync_at.read().await;

    let total_nodes = nodes.len();
    let healthy_count = nodes.values().filter(|n| n.is_healthy).count();

    let node_list: Vec<MeshNodeStatus> = nodes
        .into_iter()
        .map(|(sidecar_type, node)| MeshNodeStatus {
            name: sidecar_type.name().to_string(),
            host: node.host,
            port: node.port,
            is_healthy: node.is_healthy,
            last_health_check: node.last_health_check,
            response_time_ms: node.response_time_ms,
            error_count: node.error_count,
            capabilities: node.capabilities,
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "nodes": node_list,
        "total_nodes": total_nodes,
        "healthy_count": healthy_count,
        "last_learning_sync": last_learning_sync,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub fn mesh_routes() -> actix_web::Scope {
    web::scope("/api/v1/mesh").route("/status", web::get().to(mesh_status))
}
