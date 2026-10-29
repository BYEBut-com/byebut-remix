// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Dashboard API Handlers

use actix_web::{web, HttpResponse, Responder};
use std::sync::Arc;
use crate::proxy::ProxyState;

pub async fn get_dashboard_summary(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    let routes_summary = data.route_map.get_summary();
    let orphan_routes = data.route_map.get_orphan_routes();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "online",
        "total_observed_routes": routes_summary.len(),
        "orphan_routes_count": orphan_routes.len(),
        "orphan_routes": orphan_routes,
        "routes": routes_summary,
    }))
}

pub async fn get_upstream_status(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "upstreams": data.config.upstreams
    }))
}
