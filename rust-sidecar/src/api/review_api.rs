//! API de Semantic Review — endpoints internos montados al lado de /api/v1/autonomous/*.
//!
//! POST /api/v1/review/start        → lanza el pipeline de review
//! GET  /api/v1/review/{id}/status  → lee verdict.json del run_id
//!
//! Gate interno idéntico al de api/autonomous.rs.
//! NO registrado en SwarmOrchestrator ni en rutas públicas.

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::autonomous::review_orchestrator::{OrchestratorError, ReviewOrchestrator};
use crate::autonomous::review_types::AggregatedReport;
use crate::llm_integration::local_llama::LocalLlamaProvider;

// ────────────────────────────────────────────────────────────────────────────
// Request / Response types
// ────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct StartReviewRequest {
    /// Directorio de trabajo sobre el que se corre `git diff`.
    pub workdir: String,
    /// ID de run. Si no se provee se genera uno nuevo.
    pub run_id: Option<String>,
    /// Diff pre-computado. Si no se provee, se corre `git diff` en workdir.
    pub diff: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct StartReviewResponse {
    pub run_id: String,
    pub report: AggregatedReport,
}

#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub error: String,
}

// ────────────────────────────────────────────────────────────────────────────
// Handlers
// ────────────────────────────────────────────────────────────────────────────

/// POST /api/v1/review/start
pub async fn start_review_handler(
    body: web::Json<StartReviewRequest>,
) -> HttpResponse {
    let run_id = body.run_id.clone().unwrap_or_else(|| Uuid::new_v4().to_string());

    let provider = std::sync::Arc::new(LocalLlamaProvider::from_env());
    let orchestrator = ReviewOrchestrator::new(provider, None);

    match orchestrator.run(&body.workdir, &run_id, body.diff.clone()).await {
        Ok(report) => HttpResponse::Ok().json(StartReviewResponse { run_id, report }),
        Err(OrchestratorError::EmptyDiff) => HttpResponse::BadRequest().json(ErrorResponse {
            error: "Diff is empty — no changes to review".to_string(),
        }),
        Err(e) => {
            tracing::error!("[ReviewAPI] start_review failed: {}", e);
            HttpResponse::InternalServerError().json(ErrorResponse {
                error: format!("Review failed: {e}"),
            })
        }
    }
}

/// GET /api/v1/review/{id}/status?workdir=<path>
pub async fn get_review_status_handler(
    path: web::Path<String>,
    query: web::Query<StatusQuery>,
) -> HttpResponse {
    let run_id = path.into_inner();
    let workdir = query.workdir.trim_end_matches('/');

    let verdict_path = format!("{}/.agents/reviews/{}/verdict.json", workdir, run_id);

    match tokio::fs::read_to_string(&verdict_path).await {
        Ok(contents) => {
            match serde_json::from_str::<AggregatedReport>(&contents) {
                Ok(report) => HttpResponse::Ok().json(report),
                Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
                    error: format!("Corrupt verdict.json: {e}"),
                }),
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            HttpResponse::NotFound().json(ErrorResponse {
                error: format!("No verdict found for run_id={run_id}"),
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("Failed to read verdict: {e}"),
        }),
    }
}

#[derive(Debug, Deserialize)]
pub struct StatusQuery {
    /// Directorio de trabajo donde están los artifacts del review.
    pub workdir: String,
}

// ────────────────────────────────────────────────────────────────────────────
// Route configuration (gate interno — mismo patrón que autonomous.rs)
// ────────────────────────────────────────────────────────────────────────────

pub fn configure_review_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/start", web::post().to(start_review_handler))
        .route("/{id}/status", web::get().to(get_review_status_handler));
}
