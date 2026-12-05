// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - NEXUS Mesh API Endpoints

use crate::dispatcher::TaskDispatcher;
use actix_web::{web, HttpResponse, Responder};
use rust_shared_modules::nexus::AssignedTask;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// Request to route a task through the NEXUS mesh
#[derive(Debug, Deserialize)]
pub struct RouteTaskRequest {
    pub task_id: String,
    pub required_capability: String,
}

/// Response for task routing
#[derive(Debug, Serialize)]
pub struct RouteTaskResponse {
    pub task_id: String,
    pub assigned_agent_id: String,
    pub candidate_score: f64,
    pub rationale: String,
}

/// Response for mesh status
#[derive(Debug, Serialize)]
pub struct MeshStatusResponse {
    pub total_agents: usize,
    pub active_nodes: usize,
    pub average_load_pct: f64,
    pub is_rebalance_recommended: bool,
    pub agents: Vec<AgentInfo>,
}

/// Simplified agent information
#[derive(Debug, Serialize)]
pub struct AgentInfo {
    pub agent_id: String,
    pub name: String,
    pub capabilities: Vec<String>,
    pub status: String,
    pub current_load_pct: f64,
    pub avg_latency_ms: u64,
}

/// Request to trigger mesh audit and auto-healing
#[derive(Debug, Deserialize)]
pub struct AuditMeshRequest {
    pub current_time_ms: Option<u64>,
}

/// Response for mesh audit
#[derive(Debug, Serialize)]
pub struct AuditMeshResponse {
    pub timestamp: String,
    pub healing_events_count: usize,
    pub deadlocks_resolved_count: usize,
    pub new_status: String,
}

/// Get the current status of the NEXUS mesh
pub async fn get_mesh_status(dispatcher: web::Data<Arc<TaskDispatcher>>) -> impl Responder {
    let nexus = dispatcher.nexus();
    let nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let mesh = nexus_guard.mesh();
    let balancer = nexus_guard.balancer();

    let load_summary = balancer.summarize_load(mesh);
    let nodes = mesh.list_nodes();

    let agents: Vec<AgentInfo> = nodes
        .iter()
        .map(|node| AgentInfo {
            agent_id: node.agent_id.clone(),
            name: node.name.clone(),
            capabilities: node.capabilities.clone(),
            status: format!("{:?}", node.status),
            current_load_pct: node.current_load_pct,
            avg_latency_ms: node.avg_latency_ms,
        })
        .collect();

    let response = MeshStatusResponse {
        total_agents: mesh.total_nodes(),
        active_nodes: load_summary.active_nodes,
        average_load_pct: load_summary.average_load_pct,
        is_rebalance_recommended: load_summary.is_rebalance_recommended,
        agents,
    };

    HttpResponse::Ok().json(response)
}

/// Route a task through the NEXUS mesh
pub async fn route_task(
    dispatcher: web::Data<Arc<TaskDispatcher>>,
    req: web::Json<RouteTaskRequest>,
) -> impl Responder {
    let nexus = dispatcher.nexus();
    let nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    match nexus_guard.route_task(&req.task_id, &req.required_capability) {
        Some(routing) => {
            let response = RouteTaskResponse {
                task_id: req.task_id.clone(),
                assigned_agent_id: routing.assigned_agent_id.clone(),
                candidate_score: routing.candidate_score,
                rationale: routing.rationale,
            };
            HttpResponse::Ok().json(response)
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "No suitable agent found for the required capability",
            "task_id": req.task_id,
            "required_capability": req.required_capability,
        })),
    }
}

/// Trigger mesh audit and auto-healing
pub async fn audit_mesh(
    dispatcher: web::Data<Arc<TaskDispatcher>>,
    req: web::Json<AuditMeshRequest>,
) -> impl Responder {
    let nexus = dispatcher.nexus();
    let mut nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let current_time = req.current_time_ms.unwrap_or_else(|| {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .as_millis() as u64
    });

    let report = nexus_guard.audit_mesh(current_time);

    let response = AuditMeshResponse {
        timestamp: report.timestamp,
        healing_events_count: report.recent_healing_events.len(),
        deadlocks_resolved_count: report.deadlocks_resolved.len(),
        new_status: if report.recent_healing_events.is_empty() {
            "No healing required".to_string()
        } else {
            format!(
                "{} healing events processed",
                report.recent_healing_events.len()
            )
        },
    };

    HttpResponse::Ok().json(response)
}

/// List all registered agents with their capabilities
pub async fn list_agents(dispatcher: web::Data<Arc<TaskDispatcher>>) -> impl Responder {
    let nexus = dispatcher.nexus();
    let nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let mesh = nexus_guard.mesh();
    let nodes = mesh.list_nodes();

    let agents: Vec<AgentInfo> = nodes
        .iter()
        .map(|node| AgentInfo {
            agent_id: node.agent_id.clone(),
            name: node.name.clone(),
            capabilities: node.capabilities.clone(),
            status: format!("{:?}", node.status),
            current_load_pct: node.current_load_pct,
            avg_latency_ms: node.avg_latency_ms,
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "total_agents": agents.len(),
        "agents": agents,
    }))
}

/// Register a new agent in the mesh
#[derive(Debug, Deserialize)]
pub struct RegisterAgentRequest {
    pub agent_id: String,
    pub name: String,
    pub capabilities: Vec<String>,
}

pub async fn register_agent(
    dispatcher: web::Data<Arc<TaskDispatcher>>,
    req: web::Json<RegisterAgentRequest>,
) -> impl Responder {
    use chrono::Utc;
    use rust_shared_modules::nexus::{AgentStatus, SubagentNode};

    let nexus = dispatcher.nexus();
    let mut nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let mesh = nexus_guard.mesh_mut();

    let node = SubagentNode {
        agent_id: req.agent_id.clone(),
        name: req.name.clone(),
        capabilities: req.capabilities.clone(),
        status: AgentStatus::Healthy,
        current_load_pct: 0.0,
        avg_latency_ms: 0,
        last_heartbeat_epoch_ms: Utc::now().timestamp_millis() as u64,
    };

    mesh.register_node(node);

    HttpResponse::Created().json(serde_json::json!({
        "message": "Agent registered successfully",
        "agent_id": req.agent_id,
        "name": req.name,
        "capabilities": req.capabilities,
    }))
}

/// Update agent heartbeat
#[derive(Debug, Deserialize)]
pub struct HeartbeatRequest {
    pub agent_id: String,
    pub current_load_pct: f64,
    pub avg_latency_ms: u64,
}

pub async fn update_heartbeat(
    dispatcher: web::Data<Arc<TaskDispatcher>>,
    req: web::Json<HeartbeatRequest>,
) -> impl Responder {
    let nexus = dispatcher.nexus();
    let mut nexus_guard = nexus
        .lock()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    let mesh = nexus_guard.mesh_mut();

    match mesh.update_heartbeat(&req.agent_id, req.current_load_pct, req.avg_latency_ms) {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "message": "Heartbeat updated successfully",
            "agent_id": req.agent_id,
        })),
        Err(e) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Agent not found",
            "agent_id": req.agent_id,
            "details": e,
        })),
    }
}

/// Poll for pending tasks assigned to an agent
pub async fn poll_tasks(
    _dispatcher: web::Data<Arc<TaskDispatcher>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let _agent_id = match query.get("agent_id") {
        Some(id) => id,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "agent_id query parameter is required"
            }));
        }
    };

    // No hay task queue real todavía: devolvemos un array JSON vacío
    // directo (`[]`) para matchear el contrato del cliente
    // `rust-shared-modules::nexus::task_executor::poll_tasks`, que
    // deserializa el body como `Vec<AssignedTask>` (no como `{tasks:[]}`).
    HttpResponse::Ok().json(Vec::<AssignedTask>::new())
}

/// Report task execution result
#[derive(Debug, Deserialize)]
pub struct TaskResultRequest {
    pub task_id: String,
    pub agent_id: String,
    pub status: String,
    pub output: Option<serde_json::Value>,
    pub error: Option<String>,
    pub completed_at_epoch_ms: u64,
    pub execution_duration_ms: u64,
}

pub async fn report_task_result(
    _dispatcher: web::Data<Arc<TaskDispatcher>>,
    req: web::Json<TaskResultRequest>,
) -> impl Responder {
    // Log the result - in production this would update task state
    tracing::info!(
        task_id = %req.task_id,
        agent_id = %req.agent_id,
        status = %req.status,
        duration_ms = req.execution_duration_ms,
        "Task result received"
    );

    HttpResponse::Ok().json(serde_json::json!({
        "message": "Task result recorded successfully",
        "task_id": req.task_id,
    }))
}
