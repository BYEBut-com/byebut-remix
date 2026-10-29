//! Landing Generator API Handler
//!
//! POST /api/v1/agent/landing/generate
//! GET  /api/v1/agent/landing/preview/:session_id
//!
//! Generates landing page specs from session project state.
//! Part of the ByeBut Unicorn Plan — Phase 3 (2026-10-20)

use crate::modules::context_awareness_engine::ContextAwarenessEngine;
use crate::modules::landing_generator::{AppBlueprint, LandingGenerator, LandingSpec};
use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

// ─── Request / Response ───────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct GenerateLandingRequest {
    pub session_id: String,
    /// Optional override: user message describing the app intent
    pub user_message: Option<String>,
    /// Force regenerate even if cache exists
    #[serde(default)]
    pub force: bool,
}

#[derive(Debug, Serialize)]
pub struct GenerateLandingResponse {
    pub session_id: String,
    pub app_name: String,
    pub spec: LandingSpec,
    pub preview_html_url: String,
    pub publish_url: Option<String>,
    pub generated_at: String,
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

/// POST /api/v1/agent/landing/generate
///
/// Generates a full landing page spec from the current session's project state.
pub async fn generate_landing_handler(
    context_engine: web::Data<Arc<ContextAwarenessEngine>>,
    req: web::Json<GenerateLandingRequest>,
) -> HttpResponse {
    // Load project state for session
    let project = match context_engine.get_project(&req.session_id).await {
        Some(p) => p,
        None => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "Session not found",
                "session_id": req.session_id,
                "hint": "Create an app first via POST /api/v1/agent/chat-build"
            }));
        }
    };

    let user_message = req
        .user_message
        .clone()
        .unwrap_or_else(|| format!("Landing for {}", project.app_name));

    let blueprint = AppBlueprint::from_project_state(&project, &user_message);
    let generator = LandingGenerator::new();
    let spec = generator.generate_from_blueprint(&blueprint);

    let app_name = spec.app_name.clone();
    let session_id = req.session_id.clone();

    HttpResponse::Ok().json(GenerateLandingResponse {
        session_id: session_id.clone(),
        app_name,
        spec,
        preview_html_url: format!(
            "http://localhost:3000/ide/landing-preview/{}",
            session_id
        ),
        publish_url: None, // Phase 3b: one-click publish
        generated_at: chrono::Utc::now().to_rfc3339(),
    })
}

/// GET /api/v1/agent/landing/preview/:session_id
///
/// Returns the landing spec JSON for a given session.
/// Used by the Live Preview panel to render the landing.
pub async fn get_landing_preview_handler(
    context_engine: web::Data<Arc<ContextAwarenessEngine>>,
    path: web::Path<String>,
) -> HttpResponse {
    let session_id = path.into_inner();

    let project = match context_engine.get_project(&session_id).await {
        Some(p) => p,
        None => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "Session not found",
                "session_id": session_id
            }));
        }
    };

    let blueprint =
        AppBlueprint::from_project_state(&project, &format!("Preview for {}", project.app_name));
    let generator = LandingGenerator::new();
    let spec = generator.generate_from_blueprint(&blueprint);

    HttpResponse::Ok().json(serde_json::json!({
        "session_id": session_id,
        "app_name": spec.app_name,
        "spec": spec,
        "cached": false,
        "generated_at": chrono::Utc::now().to_rfc3339()
    }))
}
