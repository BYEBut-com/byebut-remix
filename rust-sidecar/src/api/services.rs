//! Service Bridge registry observability API
//!
//! Expone el ServiceRegistry del ServiceBridge (configurado por env
//! RUST_*_SIDECAR_URL): qué bridges a sidecars están configurados y habilitados.
//! Solo lectura.

use actix_web::{web, HttpResponse, Responder};
use std::sync::Arc;

use crate::services::service_bridge::ServiceBridge;

/// GET /api/v1/services/registry — bridges configurados hacia otros sidecars
pub async fn services_registry(
    bridge: web::Data<Arc<ServiceBridge>>,
) -> impl Responder {
    let services = bridge.list_services().await;
    let count = services.len();
    let enabled_count = services.iter().filter(|s| s.enabled).count();

    HttpResponse::Ok().json(serde_json::json!({
        "services": services,
        "count": count,
        "enabled_count": enabled_count,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub fn services_routes() -> actix_web::Scope {
    web::scope("/api/v1/services").route("/registry", web::get().to(services_registry))
}
