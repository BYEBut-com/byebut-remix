// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Dashboard API Handlers

use crate::debt::DebtWatcher;
use crate::proxy::ProxyState;
use actix_web::{web, HttpResponse, Responder};
use std::sync::Arc;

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

pub async fn get_debt_status(data: web::Data<Arc<DebtWatcher>>) -> impl Responder {
    match data.index().get_snapshot() {
        Some(snapshot) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "debt": snapshot,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "pending_first_scan",
            "debt": null,
        })),
    }
}

pub async fn get_upstream_status(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "upstreams": data.config.upstreams
    }))
}
