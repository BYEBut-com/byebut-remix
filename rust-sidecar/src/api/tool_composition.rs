//! Tool Composition Engine API — expone `autonomous::tool_composition`
//! que existía declarado pero sin consumidor (WIRE_IT, 2026-11-18).
//!
//! Superficie de tools para agentes: registro/descubrimiento de tools,
//! planificación LLM (`plan_tool_usage`) y ejecución REAL via executors
//! registrados (`register_executor`). Tools sin executor fallan con error
//! honesto — la ejecución simulada fue eliminada.
//!
//! Estado: `web::Data<Option<Arc<ToolCompositionEngine>>>` — None cuando
//! no hay LLM client disponible (responde 503, nunca simula).
//!
//! Rutas bajo `/api/v1/autonomous-tools`:
//!   GET  /             listar tools + executors disponibles
//!   POST /discover     {description} → tools que matchean
//!   POST /plan         {task} → plan LLM (puede tardar según Ollama)
//!   POST /execute      {tool_id, parameters} → ejecución real
//!   GET  /stats        estadísticas del engine

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;

use crate::autonomous::tool_composition::{ToolCall, ToolCompositionEngine, CallPriority};

pub type ToolCompositionState = web::Data<Option<Arc<ToolCompositionEngine>>>;

fn unavailable() -> HttpResponse {
    HttpResponse::ServiceUnavailable().json(serde_json::json!({
        "error": "TOOL_COMPOSITION_UNAVAILABLE",
        "reason": "no LLM client configured — engine not initialized"
    }))
}

fn engine_err(e: crate::error::SidecarError) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "TOOL_COMPOSITION_ERROR",
        "details": e.to_string(),
    }))
}

/// GET /api/v1/autonomous-tools — tools registradas + executors reales.
pub async fn list_tools(state: ToolCompositionState) -> impl Responder {
    let Some(engine) = state.get_ref() else {
        return unavailable();
    };
    let executors = engine.executor_ids().await;
    HttpResponse::Ok().json(serde_json::json!({
        "executors_available": executors,
        "note": "execute requiere executor real registrado — sin executor = error",
    }))
}

#[derive(Debug, Deserialize)]
pub struct DiscoverRequest {
    pub description: String,
}

/// POST /api/v1/autonomous-tools/discover — keyword matching real.
pub async fn discover(state: ToolCompositionState, req: web::Json<DiscoverRequest>) -> impl Responder {
    let Some(engine) = state.get_ref() else {
        return unavailable();
    };
    match engine.discover_tools(&req.description).await {
        Ok(tools) => HttpResponse::Ok().json(serde_json::json!({
            "status": "discovered",
            "count": tools.len(),
            "tools": tools,
        })),
        Err(e) => engine_err(e),
    }
}

#[derive(Debug, Deserialize)]
pub struct PlanRequest {
    pub task: String,
}

/// POST /api/v1/autonomous-tools/plan — plan vía LLM real (latencia Ollama).
pub async fn plan(state: ToolCompositionState, req: web::Json<PlanRequest>) -> impl Responder {
    let Some(engine) = state.get_ref() else {
        return unavailable();
    };
    match engine.plan_tool_usage(&req.task).await {
        Ok(tool_plan) => HttpResponse::Ok().json(serde_json::json!({
            "status": "planned",
            "plan": tool_plan,
        })),
        Err(e) => engine_err(e),
    }
}

#[derive(Debug, Deserialize)]
pub struct ExecuteRequest {
    pub tool_id: String,
    pub parameters: Option<HashMap<String, serde_json::Value>>,
}

/// POST /api/v1/autonomous-tools/execute — ejecución real del executor.
pub async fn execute(state: ToolCompositionState, req: web::Json<ExecuteRequest>) -> impl Responder {
    let Some(engine) = state.get_ref() else {
        return unavailable();
    };
    // El tool debe estar registrado para validar parámetros.
    let tools = engine.tools_public().await;
    let Some(tool) = tools.get(&req.tool_id) else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "error": "TOOL_NOT_FOUND",
            "tool_id": req.tool_id,
        }));
    };
    let call = ToolCall {
        call_id: format!("api-{}", uuid::Uuid::new_v4()),
        tool_id: req.tool_id.clone(),
        parameters: req.parameters.clone().unwrap_or_default(),
        timeout_ms: 30_000,
        priority: CallPriority::Normal,
    };
    match engine.execute_tool(&call).await {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": if result.success { "executed" } else { "failed" },
            "tool": tool.name,
            "result": result,
        })),
        Err(e) => engine_err(e),
    }
}

/// GET /api/v1/autonomous-tools/stats — estadísticas del engine.
pub async fn stats(state: ToolCompositionState) -> impl Responder {
    let Some(engine) = state.get_ref() else {
        return unavailable();
    };
    let stats = engine.get_tool_statistics().await;
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok", "statistics": stats }))
}

/// Registra las rutas en la raíz del scope de montaje.
/// En `main.rs` se monta como `web::scope("/v1/autonomous-tools")`
/// dentro de `scope("/api")` → `/api/v1/autonomous-tools/*`.
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route("", web::get().to(list_tools))
        .route("/discover", web::post().to(discover))
        .route("/plan", web::post().to(plan))
        .route("/execute", web::post().to(execute))
        .route("/stats", web::get().to(stats));
}
