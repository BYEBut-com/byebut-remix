// src/api/subagents/cancel.rs
//! Endpoint POST /api/v1/subagents/{task_id}/cancel
//!
//! Cancela una tarea en ejecución sin detener el orquestador ni otras tareas.
//! El sub‑agente correspondiente detecta la cancelación en su próximo punto de control.

use actix_web::{post, web, HttpResponse};
use serde::Serialize;
use crate::autonomous::subagents::cancellation::cancel_task;

#[derive(Serialize)]
struct CancelResponse {
    task_id: String,
    cancelled: bool,
    message: String,
}

/// POST /api/v1/subagents/{task_id}/cancel
#[post("/{task_id}/cancel")]
pub async fn cancel_task_handler(
    path: web::Path<String>,
) -> HttpResponse {
    let task_id = path.into_inner();
    let cancelled = cancel_task(&task_id);

    let response = CancelResponse {
        message: if cancelled {
            format!("Task '{}' cancellation signal sent.", task_id)
        } else {
            format!("Task '{}' not found or already finished.", task_id)
        },
        task_id,
        cancelled,
    };

    if response.cancelled {
        HttpResponse::Ok().json(response)
    } else {
        HttpResponse::NotFound().json(response)
    }
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(cancel_task_handler);
}
