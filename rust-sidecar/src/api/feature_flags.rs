//! Feature Flags API
//!
//! Expone el módulo modules/feature_flags.rs (FeatureFlags) que estaba
//! declarado pero sin consumidores. El estado vive en
//! Arc<RwLock<FeatureFlags>> compartido entre workers Actix, con defaults
//! en memoria y override desde Postgres (tabla feature_flags) si existe.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use tokio::sync::RwLock;

use crate::modules::feature_flags::{FeatureFlag, FeatureFlags};

type FlagsState = Arc<RwLock<FeatureFlags>>;

/// GET /api/v1/flags — lista todos los feature flags
pub async fn list_flags(flags: web::Data<FlagsState>) -> impl Responder {
    let guard = flags.read().await;
    let mut list: Vec<FeatureFlag> = guard.get_all().into_values().collect();
    list.sort_by(|a, b| a.name.cmp(&b.name));
    let count = list.len();

    HttpResponse::Ok().json(serde_json::json!({
        "flags": list,
        "count": count,
    }))
}

#[derive(Deserialize)]
pub struct CheckQuery {
    user_id: Option<String>,
}

/// GET /api/v1/flags/{name}/check?user_id=... — evalúa si el flag aplica
pub async fn check_flag(
    flags: web::Data<FlagsState>,
    path: web::Path<String>,
    query: web::Query<CheckQuery>,
) -> impl Responder {
    let name = path.into_inner();
    let user_id = query
        .user_id
        .clone()
        .unwrap_or_else(|| "anonymous".to_string());
    let enabled = flags.read().await.is_enabled(&name, &user_id).await;

    HttpResponse::Ok().json(serde_json::json!({
        "flag": name,
        "user_id": user_id,
        "enabled": enabled,
    }))
}

#[derive(Deserialize)]
pub struct ToggleRequest {
    /// Si se omite, se invierte el valor actual de `enabled`
    enabled: Option<bool>,
    percentage: Option<u32>,
    description: Option<String>,
}

/// POST /api/v1/flags/{name}/toggle — activa/desactiva un flag existente
pub async fn toggle_flag(
    flags: web::Data<FlagsState>,
    path: web::Path<String>,
    body: Option<web::Json<ToggleRequest>>,
) -> impl Responder {
    let name = path.into_inner();
    let mut guard = flags.write().await;
    let snapshot = guard.get_all();

    let mut flag = match snapshot.get(&name) {
        Some(f) => f.clone(),
        None => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": format!("Unknown feature flag: {}", name)
            }))
        }
    };

    if let Some(req) = body {
        let req = req.into_inner();
        flag.enabled = req.enabled.unwrap_or(!flag.enabled);
        if let Some(p) = req.percentage {
            flag.percentage = p.min(100);
        }
        if let Some(d) = req.description {
            flag.description = d;
        }
    } else {
        flag.enabled = !flag.enabled;
    }

    guard.update_flag(flag.clone());

    HttpResponse::Ok().json(serde_json::json!({
        "flag": flag.name,
        "enabled": flag.enabled,
        "percentage": flag.percentage,
        "persisted": false, // en memoria; load_from_db pisa defaults al boot
    }))
}

pub fn feature_flags_routes() -> actix_web::Scope {
    web::scope("/api/v1/flags")
        .route("", web::get().to(list_flags))
        .route("/{name}/check", web::get().to(check_flag))
        .route("/{name}/toggle", web::post().to(toggle_flag))
}
