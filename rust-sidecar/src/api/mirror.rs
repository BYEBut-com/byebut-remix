//! Code Mirror API — `/api/v1/mirror/*`
//!
//! Passive self-reflection endpoints: take snapshots of the repo's health,
//! list/get them, diff two points in time, and list prioritized improvement
//! options. See `docs/PLAN_CODE_MIRROR_2026-11-12.md`.

use crate::mirror::autonomy_task::build_option_message;
use crate::mirror::MirrorService;
use crate::swarm::SwarmOrchestrator;
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use tracing::warn;

#[derive(Debug, Deserialize)]
pub struct SnapshotRequest {
    /// Repo-relative or absolute paths to scan. Defaults to
    /// `rust-sidecar/src`, `server/src`, `landing-next/src`.
    pub paths: Option<Vec<String>>,
    /// Optional category filter (bugs, security, performance, seo, a11y).
    /// Empty/omitted = all categories.
    pub categories: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct DiffQuery {
    pub from: Option<String>,
    pub to: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct OptionsQuery {
    pub limit: Option<usize>,
    /// Si true, enriquece `suggested_fix` de las top-N con el LLM
    /// (requiere cliente LLM configurado; si no, devuelve lo heurístico).
    pub enrich: Option<bool>,
    /// Cuántas opciones enriquecer (default 5, máx 20).
    pub enrich_limit: Option<usize>,
}

fn error_response(context: &str, e: impl std::fmt::Display) -> HttpResponse {
    warn!("mirror API error ({}): {}", context, e);
    HttpResponse::InternalServerError().json(serde_json::json!({
        "error": e.to_string(),
        "message": context,
    }))
}

/// POST /api/v1/mirror/snapshot — run inspection, persist, return snapshot.
async fn snapshot_handler(
    service: web::Data<Arc<MirrorService>>,
    body: web::Json<SnapshotRequest>,
) -> impl Responder {
    match service
        .take_snapshot(body.paths.clone(), body.categories.clone())
        .await
    {
        Ok(snapshot) => HttpResponse::Ok().json(snapshot),
        Err(e) => error_response("failed to take mirror snapshot", e),
    }
}

/// GET /api/v1/mirror/snapshots — list snapshot metadata (newest last).
async fn list_snapshots_handler(service: web::Data<Arc<MirrorService>>) -> impl Responder {
    match service.list_snapshots() {
        Ok(metas) => HttpResponse::Ok().json(metas),
        Err(e) => error_response("failed to list mirror snapshots", e),
    }
}

/// GET /api/v1/mirror/snapshots/{id} — full snapshot with findings.
async fn get_snapshot_handler(
    service: web::Data<Arc<MirrorService>>,
    path: web::Path<String>,
) -> impl Responder {
    let id = path.into_inner();
    match service.get_snapshot(&id) {
        Ok(Some(snapshot)) => HttpResponse::Ok().json(snapshot),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "snapshot_not_found",
            "message": format!("no snapshot with id {}", id),
        })),
        Err(e) => error_response("failed to load mirror snapshot", e),
    }
}

/// GET /api/v1/mirror/diff?from=&to= — drift between two snapshots
/// (defaults to the last two).
async fn diff_handler(
    service: web::Data<Arc<MirrorService>>,
    query: web::Query<DiffQuery>,
) -> impl Responder {
    match service.diff(query.from.as_deref(), query.to.as_deref()) {
        Ok(report) => HttpResponse::Ok().json(report),
        Err(e) => error_response("failed to compute mirror diff", e),
    }
}

/// GET /api/v1/mirror/options?limit= — prioritized improvement options from
/// the latest snapshot.
async fn options_handler(
    service: web::Data<Arc<MirrorService>>,
    query: web::Query<OptionsQuery>,
) -> impl Responder {
    let limit = query.limit.unwrap_or(20).min(200);
    let options = match service.latest_options(limit) {
        Ok(options) => options,
        Err(e) => return error_response("failed to build mirror options", e),
    };
    if query.enrich.unwrap_or(false) {
        let enrich_limit = query.enrich_limit.unwrap_or(5).min(20);
        let options = service.enrich_options(options, enrich_limit).await;
        return HttpResponse::Ok().json(options);
    }
    HttpResponse::Ok().json(options)
}

/// POST /api/v1/mirror/apply — turn an approved improvement option into a
/// `CodeImprovementRequest` dispatched to the swarm's CodeImprovementAgent.
///
/// Phase 2 of the mirror loop: option → agent. Whether the agent actually
/// modifies files depends on its autonomy level (Shadow = proposal only) and
/// the swarm's global autonomy level (Off blocks dispatch entirely).
#[derive(Debug, Deserialize)]
pub struct ApplyRequest {
    /// Option id from `GET /options` (e.g. "abcd1234-000").
    pub option_id: String,
    /// Optional task hint; defaults to a Custom task built from the finding.
    pub task: Option<String>,
}

async fn apply_handler(
    service: web::Data<Arc<MirrorService>>,
    orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    body: web::Json<ApplyRequest>,
) -> impl Responder {
    // Resolve the option against the latest snapshot.
    let options = match service.latest_options(200) {
        Ok(o) => o,
        Err(e) => return error_response("failed to load mirror options", e),
    };
    let option = match options.iter().find(|o| o.option_id == body.option_id) {
        Some(o) => o,
        None => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "option_not_found",
                "message": format!("no option with id {} in latest snapshot", body.option_id),
            }))
        }
    };

    // Compose the improvement task from the finding (+ optional hint) and
    // dispatch it to the CodeImprovementAgent (registered under
    // AgentRole::Habit). Shared builder with the autonomous tick task.
    let msg = build_option_message(option, body.task.clone());
    let seal_payload = format!("{}|{}", option.option_id, option.file_path);

    let autonomy = orchestrator.get_autonomy_level().await;
    let decisions = orchestrator.dispatch(msg).await;

    // Sellar la acción en la cadena tamper-evident (Fase 4).
    if let Err(e) = service.record_seal("apply", &option.option_id, &seal_payload) {
        warn!(
            "mirror API: failed to seal apply for {}: {}",
            option.option_id, e
        );
    }

    HttpResponse::Ok().json(serde_json::json!({
        "option_id": option.option_id,
        "file_path": option.file_path,
        "swarm_autonomy_level": autonomy.to_string(),
        "decisions": decisions,
        "note": "Agent autonomy is separate from swarm global level; check decision.was_executed",
    }))
}

#[derive(Debug, Deserialize)]
pub struct PrecisionQuery {
    /// Findings a juzgar POR CATEGORÍA (default 5, máx 50). Total ≈ 6×N.
    pub sample: Option<usize>,
}

/// GET /api/v1/mirror/precision?sample=N — mide la precisión del inspector
/// sobre el último snapshot con el LLM como juez (sampleo estratificado).
/// Lento: una llamada LLM por finding. Requiere LLM configurado.
async fn precision_handler(
    service: web::Data<Arc<MirrorService>>,
    query: web::Query<PrecisionQuery>,
) -> impl Responder {
    let per_category = query.sample.unwrap_or(5).clamp(1, 50);
    match service.measure_precision(per_category).await {
        Ok(report) => HttpResponse::Ok().json(report),
        Err(e) => error_response("failed to measure mirror precision", e),
    }
}

/// GET /api/v1/mirror/precision/history — reportes de precisión anteriores.
async fn precision_history_handler(service: web::Data<Arc<MirrorService>>) -> impl Responder {
    match service.precision_history() {
        Ok(reports) => HttpResponse::Ok().json(reports),
        Err(e) => error_response("failed to load precision history", e),
    }
}

/// GET /api/v1/mirror/seals — cadena tamper-evident de sellos del espejo
/// (Fase 4): cada snapshot, apply y ciclo autónomo queda hash-encadenado.
async fn list_seals_handler(service: web::Data<Arc<MirrorService>>) -> impl Responder {
    match service.list_seals() {
        Ok(seals) => HttpResponse::Ok().json(seals),
        Err(e) => error_response("failed to list mirror seals", e),
    }
}

/// GET /api/v1/mirror/seals/verify — verifica la integridad de la cadena.
async fn verify_seals_handler(service: web::Data<Arc<MirrorService>>) -> impl Responder {
    match service.verify_seals() {
        Ok(report) => HttpResponse::Ok().json(report),
        Err(e) => error_response("failed to verify mirror seals", e),
    }
}

/// `/api/v1/mirror` scope (mounted under the global `/api` scope in main.rs).
pub fn mirror_routes() -> actix_web::Scope {
    web::scope("/v1/mirror")
        .route("/snapshot", web::post().to(snapshot_handler))
        .route("/snapshots", web::get().to(list_snapshots_handler))
        .route("/snapshots/{id}", web::get().to(get_snapshot_handler))
        .route("/diff", web::get().to(diff_handler))
        .route("/options", web::get().to(options_handler))
        .route("/apply", web::post().to(apply_handler))
        .route("/precision", web::get().to(precision_handler))
        .route(
            "/precision/history",
            web::get().to(precision_history_handler),
        )
        .route("/seals", web::get().to(list_seals_handler))
        .route("/seals/verify", web::get().to(verify_seals_handler))
}
