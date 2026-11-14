//! Landing Assets API
//!
//! Endpoints para generar assets BSRE en tiempo real para landing pages.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::landing_asset_coordinator::LandingAssetCoordinator;
use crate::modules::landing_generator::{AppBlueprint, LandingGenerator, LandingSpec};

/// Request para generar landing con assets
#[derive(Debug, Deserialize)]
pub struct GenerateLandingWithAssetsRequest {
    pub app_name: String,
    pub app_type: String,
    pub features: Vec<String>,
    pub template: String,
    pub user_message: String,
    pub session_id: Option<String>,
}

/// Response con landing spec y assets generados
#[derive(Debug, Serialize)]
pub struct GenerateLandingWithAssetsResponse {
    pub success: bool,
    pub landing_spec: Option<LandingSpec>,
    pub assets_generated: bool,
    pub generation_time_ms: u64,
    pub error: Option<String>,
}

/// Request para check status de assets de una sesión
#[derive(Debug, Deserialize)]
pub struct CheckAssetsStatusRequest {
    pub session_id: String,
}

/// Response con status de assets
#[derive(Debug, Serialize)]
pub struct AssetsStatusResponse {
    pub session_id: String,
    pub assets_cached: bool,
    pub cache_expires_at: Option<String>,
    pub error: Option<String>,
}

/// Generar landing page con assets BSRE en tiempo real
pub async fn generate_landing_with_assets(
    coordinator: web::Data<Arc<LandingAssetCoordinator>>,
    generator: web::Data<LandingGenerator>,
    req: web::Json<GenerateLandingWithAssetsRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    // Generate session ID if not provided
    let session_id = req_data
        .session_id
        .map(|s| Uuid::parse_str(&s).unwrap_or_else(|_| Uuid::new_v4()))
        .unwrap_or_else(Uuid::new_v4);

    // Create AppBlueprint
    let blueprint = AppBlueprint {
        app_name: req_data.app_name.clone(),
        app_type: req_data.app_type.clone(),
        features: req_data.features.clone(),
        template: req_data.template.clone(),
        user_message: req_data.user_message.clone(),
    };

    // Generate landing spec (deterministic)
    let mut landing_spec = generator.generate_from_blueprint(&blueprint);

    // Generate assets with BSRE
    match coordinator
        .generate_landing_assets(&blueprint, session_id)
        .await
    {
        Ok(assets) => {
            landing_spec.assets = assets;
            HttpResponse::Ok().json(GenerateLandingWithAssetsResponse {
                success: true,
                landing_spec: Some(landing_spec),
                assets_generated: true,
                generation_time_ms: start.elapsed().as_millis() as u64,
                error: None,
            })
        }
        Err(e) => {
            // Fallback: return landing spec with URLs instead of assets
            tracing::error!("Failed to generate assets: {}", e);
            HttpResponse::Ok().json(GenerateLandingWithAssetsResponse {
                success: true,
                landing_spec: Some(landing_spec),
                assets_generated: false,
                generation_time_ms: start.elapsed().as_millis() as u64,
                error: Some(format!("Asset generation failed: {}", e)),
            })
        }
    }
}

/// Check status de assets cacheados para una sesión
pub async fn check_assets_status(
    coordinator: web::Data<Arc<LandingAssetCoordinator>>,
    req: web::Json<CheckAssetsStatusRequest>,
) -> impl Responder {
    let session_id = Uuid::parse_str(&req.session_id).unwrap_or_else(|_| Uuid::new_v4());

    // Check if session has cached assets
    // For now, we'll return a simple response
    // In production, this would check the actual cache

    HttpResponse::Ok().json(AssetsStatusResponse {
        session_id: session_id.to_string(),
        assets_cached: false, // Placeholder
        cache_expires_at: None,
        error: None,
    })
}

/// Clear cache de una sesión específica
pub async fn clear_session_cache(
    coordinator: web::Data<Arc<LandingAssetCoordinator>>,
    req: web::Json<CheckAssetsStatusRequest>,
) -> impl Responder {
    let session_id = Uuid::parse_str(&req.session_id).unwrap_or_else(|_| Uuid::new_v4());

    match coordinator.clear_session_cache(session_id).await {
        Ok(cleared) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "session_id": session_id.to_string(),
            "cache_cleared": cleared
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Clear expired cache entries
pub async fn clear_expired_cache(
    coordinator: web::Data<Arc<LandingAssetCoordinator>>,
) -> impl Responder {
    match coordinator.clear_expired_cache().await {
        Ok(count) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "expired_entries_cleared": count
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Landing Assets API routes
pub fn landing_assets_routes() -> actix_web::Scope {
    web::scope("/api/v1/landing")
        .route(
            "/generate-with-assets",
            web::post().to(generate_landing_with_assets),
        )
        .route("/assets/status", web::post().to(check_assets_status))
        .route("/assets/clear-session", web::post().to(clear_session_cache))
        .route("/assets/clear-expired", web::post().to(clear_expired_cache))
}
