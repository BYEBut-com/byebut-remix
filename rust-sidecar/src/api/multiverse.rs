//! Multiverse & Wormhole Router API Endpoints
//!
//! Exposes the Quantum Speculative Reality Engine to external agents, the IDE,
//! and automated testing pipelines.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::modules::multiverse_router::MultiverseRouter;

pub struct MultiverseApiState {
    pub router: Arc<MultiverseRouter>,
}

#[derive(Debug, Deserialize)]
pub struct ForkRealityRequest {
    pub parent_id: Option<String>,
    pub branch_name: String,
    pub resonance_features: Option<Vec<f64>>,
}

#[derive(Debug, Deserialize)]
pub struct CollapseRealityRequest {
    pub candidate_branch_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct WormholeTransitRequest {
    pub source_dimension: String,
    pub target_dimension: String,
    pub payload: serde_json::Value,
}

#[derive(Debug, Deserialize)]
pub struct ResonantDimensionRequest {
    pub query_vector: Vec<f64>,
}

#[derive(Debug, Serialize)]
pub struct MultiverseStatusResponse {
    pub prime_timeline: String,
    pub active_dimensions_count: usize,
    pub registered_phases_count: usize,
    pub status: String,
}

/// POST /api/v1/multiverse/fork
pub async fn fork_reality(
    data: web::Data<MultiverseApiState>,
    body: web::Json<ForkRealityRequest>,
) -> impl Responder {
    let parent = body.parent_id.as_deref().unwrap_or("prime-c137");
    let features = body
        .resonance_features
        .clone()
        .unwrap_or_else(|| vec![0.5, 0.5, 0.5]);

    match data
        .router
        .fork_reality(parent, &body.branch_name, features)
        .await
    {
        Ok(branch) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "branch": branch
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// POST /api/v1/multiverse/collapse
pub async fn collapse_reality(
    data: web::Data<MultiverseApiState>,
    body: web::Json<CollapseRealityRequest>,
) -> impl Responder {
    match data
        .router
        .collapse_wave_function(&body.candidate_branch_ids)
        .await
    {
        Ok(winner) => HttpResponse::Ok().json(serde_json::json!({
            "status": "collapsed",
            "selected_timeline": winner
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// POST /api/v1/multiverse/wormhole
pub async fn wormhole_transit(
    data: web::Data<MultiverseApiState>,
    body: web::Json<WormholeTransitRequest>,
) -> impl Responder {
    match data
        .router
        .transit_wormhole(
            &body.source_dimension,
            &body.target_dimension,
            body.payload.clone(),
        )
        .await
    {
        Ok(transit) => HttpResponse::Ok().json(serde_json::json!({
            "status": "traversed",
            "transit": transit
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "destabilized",
            "message": e
        })),
    }
}

/// POST /api/v1/multiverse/resonate
pub async fn find_resonant_dimension(
    data: web::Data<MultiverseApiState>,
    body: web::Json<ResonantDimensionRequest>,
) -> impl Responder {
    match data
        .router
        .find_resonant_dimension(&body.query_vector)
        .await
    {
        Some((dim_id, resonance)) => HttpResponse::Ok().json(serde_json::json!({
            "status": "resonance_found",
            "dimension_id": dim_id,
            "resonance_factor": resonance
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "status": "no_resonance"
        })),
    }
}

/// GET /api/v1/multiverse/status
pub async fn get_status(data: web::Data<MultiverseApiState>) -> impl Responder {
    let realities = data.router.active_realities.read().await;
    let phases = data.router.phase_registry.read().await;

    HttpResponse::Ok().json(MultiverseStatusResponse {
        prime_timeline: "prime-c137".to_string(),
        active_dimensions_count: realities.len(),
        registered_phases_count: phases.len(),
        status: "quantum_coherent".to_string(),
    })
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/v1/multiverse")
            .route("/fork", web::post().to(fork_reality))
            .route("/collapse", web::post().to(collapse_reality))
            .route("/wormhole", web::post().to(wormhole_transit))
            .route("/resonate", web::post().to(find_resonant_dimension))
            .route("/status", web::get().to(get_status)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn multiverse_status_uses_the_api_prefix_exposed_by_its_consumers() {
        let state = web::Data::new(MultiverseApiState {
            router: Arc::new(MultiverseRouter::new()),
        });
        let app = test::init_service(App::new().service(
            web::scope("/api").service(web::scope("").app_data(state).configure(configure)),
        ))
        .await;

        let response = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/multiverse/status")
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
    }
}
