//! Curfew API endpoints
#![allow(deprecated)]

use actix_web::{web, HttpResponse, Responder};
use crate::modules::curfew_engine::{CurfewEngine, CurfewConfig, CurfewStatus};
use chrono::Utc;
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct CreateCurfewRequest {
    user_id: String,
    start_time: String,
    end_time: String,
    timezone: String,
    strict_mode: bool,
    nudge_message: Option<String>,
}

#[derive(Serialize)]
struct CurfewResponse {
    id: String,
    status: String,
    data: CurfewStatus,
}

pub async fn create_curfew(
    engine: web::Data<CurfewEngine>,
    req: web::Json<CreateCurfewRequest>,
) -> impl Responder {
    let config = CurfewConfig {
        id: uuid::Uuid::new_v4().to_string(),
        user_id: req.user_id.clone(),
        start_time: req.start_time.clone(),
        end_time: req.end_time.clone(),
        timezone: req.timezone.clone(),
        enabled: true,
        strict_mode: req.strict_mode,
        nudge_message: req.nudge_message.clone(),
        created_at: Utc::now(),
        updated_at: Utc::now(),
    };

    match engine.validate_curfew(&config, Utc::now()) {
        Ok(status) => HttpResponse::Ok().json(CurfewResponse {
            id: config.id,
            status: "created".to_string(),
            data: status,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn get_curfew_status(
    engine: web::Data<CurfewEngine>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();
    // TODO: Fetch from database
    let config = CurfewConfig {
        id: "test".to_string(),
        user_id: user_id.clone(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        timezone: "UTC".to_string(),
        enabled: true,
        strict_mode: true,
        nudge_message: None,
        created_at: Utc::now(),
        updated_at: Utc::now(),
    };

    match engine.validate_curfew(&config, Utc::now()) {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub fn curfew_routes() -> actix_web::Scope {
    web::scope("/curfew")
        .route("", web::post().to(create_curfew))
        .route("/{user_id}/status", web::get().to(get_curfew_status))
}
