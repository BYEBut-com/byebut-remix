//! Curfew API endpoints

use crate::modules::logging_engine::get_logging_engine;
use crate::modules::wellness_engine::{CurfewConfig, CurfewEngine, CurfewStatus};
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use tracing::{error, info};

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
    info!(
        user_id = %req.user_id,
        start_time = %req.start_time,
        end_time = %req.end_time,
        "Creando configuración de curfew"
    );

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

    let status = engine.validate_curfew(&config, Utc::now());

    // Log de auditoría para acción de creación
    get_logging_engine().log_audit(
        crate::modules::logging_engine::AuditLog {
            timestamp: Utc::now(),
            actor: req.user_id.clone(),
            action: "create_curfew".to_string(),
            resource: config.id.clone(),
            outcome: "success".to_string(),
        }
    );

    info!(
        curfew_id = %config.id,
        user_id = %req.user_id,
        "Configuración de curfew creada exitosamente"
    );

    HttpResponse::Ok().json(CurfewResponse {
        id: config.id,
        status: "created".to_string(),
        data: status,
    })
}

pub async fn get_curfew_status(
    engine: web::Data<CurfewEngine>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();

    info!(
        user_id = %user_id,
        "Consultando estado de curfew"
    );

    // TODO [2026-10-10][devin]: Fetch from database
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

    let status = engine.validate_curfew(&config, Utc::now());

    info!(
        user_id = %user_id,
        curfew_id = %config.id,
        "Estado de curfew consultado exitosamente"
    );

    HttpResponse::Ok().json(status)
}

pub fn curfew_routes() -> actix_web::Scope {
    web::scope("/curfew")
        .route("", web::post().to(create_curfew))
        .route("/{user_id}/status", web::get().to(get_curfew_status))
}
