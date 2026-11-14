//! AI Orchestrator API Endpoints
//!
//! Rutas REST:
//! POST /api/v1/ai/chat              - Diálogo conversacional & routing inteligente
//! POST /api/v1/ai/execute           - Ejecución de pipeline unificado
//! GET  /api/v1/ai/pending-approvals - Cola de acciones semi-autónomas pendientes
//! POST /api/v1/ai/approve/:id       - Resolución de acción humana (aprobar o rechazar)

use crate::modules::meta_orchestrator::{
    AiOrchestratorState, OrchestratorRequest, OrchestratorResponse,
};
use actix_web::{web, HttpResponse, Responder, Scope};
use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Deserialize)]
pub struct ApproveActionRequest {
    pub approve: bool,
    pub reviewer: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
}

/// Handler para chat conversacional y orquestación
pub async fn orchestrator_chat(
    state: web::Data<AiOrchestratorState>,
    req: web::Json<OrchestratorRequest>,
) -> impl Responder {
    let start = Instant::now();
    let session_id = req
        .session_id
        .clone()
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let (classification, result, pending_id) = state
        .workflow_manager
        .execute(
            &req.prompt,
            &session_id,
            req.domain.as_deref(),
            req.require_approval,
        )
        .await;

    let response = OrchestratorResponse {
        session_id,
        intent: classification,
        execution_result: result,
        pending_approval_id: pending_id,
        latency_ms: start.elapsed().as_secs_f64() * 1000.0,
        sovereign_local: true,
    };

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        data: Some(response),
        error: None,
    })
}

/// Handler para listar acciones pendientes de aprobación
pub async fn list_pending_approvals(state: web::Data<AiOrchestratorState>) -> impl Responder {
    let pending = state.approval_queue.list_pending();
    HttpResponse::Ok().json(ApiResponse {
        success: true,
        data: Some(pending),
        error: None,
    })
}

/// Handler para resolver (aprobar/rechazar) una acción humana
pub async fn resolve_approval(
    state: web::Data<AiOrchestratorState>,
    path: web::Path<String>,
    req: web::Json<ApproveActionRequest>,
) -> impl Responder {
    let action_id = path.into_inner();
    let reviewer = req.reviewer.as_deref().unwrap_or("supervisor_human");

    if let Some(action) = state
        .approval_queue
        .resolve(&action_id, req.approve, reviewer)
    {
        HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(action),
            error: None,
        })
    } else {
        HttpResponse::NotFound().json(ApiResponse::<serde_json::Value> {
            success: false,
            data: None,
            error: Some(format!("Acción {} no encontrada", action_id)),
        })
    }
}

/// Registra los endpoints del AI Orchestrator
pub fn configure_ai_orchestrator_routes() -> Scope {
    web::scope("/ai")
        .route("/chat", web::post().to(orchestrator_chat))
        .route("/execute", web::post().to(orchestrator_chat))
        .route("/pending-approvals", web::get().to(list_pending_approvals))
        .route("/approve/{id}", web::post().to(resolve_approval))
}
