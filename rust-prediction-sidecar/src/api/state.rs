//! Shared State API — Global in-memory KV y atomic operations entre sidecars
//!
//! Expone:
//!   GET  /api/v1/state/get?key=...
//!   POST /api/v1/state/set
//!   POST /api/v1/state/atomic-update
//!   GET  /api/v1/state/status

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::info;

// ─── State ────────────────────────────────────────────────────────────────────

pub struct SharedStateStore {
    data: RwLock<HashMap<String, Value>>,
    counters: RwLock<HashMap<String, i64>>,
    updates_count: std::sync::atomic::AtomicU64,
}

impl Default for SharedStateStore {
    fn default() -> Self {
        Self::new()
    }
}

impl SharedStateStore {
    pub fn new() -> Self {
        Self {
            data: RwLock::new(HashMap::new()),
            counters: RwLock::new(HashMap::new()),
            updates_count: std::sync::atomic::AtomicU64::new(0),
        }
    }
}

// ─── Request / Response types ─────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct GetStateQuery {
    pub key: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SetStateRequest {
    pub key: String,
    pub value: Value,
}

#[derive(Debug, Deserialize)]
pub struct AtomicUpdateRequest {
    pub key: String,
    pub delta: Option<i64>,
    pub value: Option<Value>,
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

/// GET /api/v1/state/get?key=...
async fn get_state_handler(
    query: web::Query<GetStateQuery>,
    state: web::Data<Arc<SharedStateStore>>,
) -> impl Responder {
    let key = query.key.as_deref().unwrap_or("").trim();
    if key.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_query",
            "message": "query parameter 'key' is required"
        }));
    }

    let data = state.data.read().unwrap_or_else(|p| p.into_inner());
    match data.get(key) {
        Some(val) => HttpResponse::Ok().json(serde_json::json!({
            "key": key,
            "value": val,
            "found": true,
            "timestamp": Utc::now().to_rfc3339()
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "key": key,
            "value": serde_json::Value::Null,
            "found": false,
            "timestamp": Utc::now().to_rfc3339()
        })),
    }
}

/// POST /api/v1/state/set
async fn set_state_handler(
    req: web::Json<SetStateRequest>,
    state: web::Data<Arc<SharedStateStore>>,
) -> impl Responder {
    let key = req.key.trim().to_string();
    if key.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_field",
            "message": "key is required"
        }));
    }

    {
        let mut data = state.data.write().unwrap_or_else(|p| p.into_inner());
        data.insert(key.clone(), req.value.clone());
    }
    state
        .updates_count
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed);

    info!("[SharedState] Key '{}' updated", key);

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "key": key,
        "updated": true,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/state/atomic-update
async fn atomic_update_handler(
    req: web::Json<AtomicUpdateRequest>,
    state: web::Data<Arc<SharedStateStore>>,
) -> impl Responder {
    let key = req.key.trim().to_string();
    if key.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_field",
            "message": "key is required"
        }));
    }

    let delta = req.delta.unwrap_or(1);
    let new_count = {
        let mut counters = state.counters.write().unwrap_or_else(|p| p.into_inner());
        let count = counters.entry(key.clone()).or_insert(0);
        *count += delta;
        *count
    };

    if let Some(ref val) = req.value {
        let mut data = state.data.write().unwrap_or_else(|p| p.into_inner());
        data.insert(key.clone(), val.clone());
    }

    state
        .updates_count
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed);

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "key": key,
        "counter": new_count,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/state/status
async fn state_status_handler(state: web::Data<Arc<SharedStateStore>>) -> impl Responder {
    let data = state.data.read().unwrap_or_else(|p| p.into_inner());
    let counters = state.counters.read().unwrap_or_else(|p| p.into_inner());

    HttpResponse::Ok().json(serde_json::json!({
        "status": "operational",
        "service": "rust-prediction-sidecar/shared-state",
        "keys_count": data.len(),
        "counters_count": counters.len(),
        "total_updates": state.updates_count.load(std::sync::atomic::Ordering::Relaxed),
        "timestamp": Utc::now().to_rfc3339()
    }))
}

// ─── Config ───────────────────────────────────────────────────────────────────

pub fn configure_state(cfg: &mut web::ServiceConfig, state_store: Arc<SharedStateStore>) {
    cfg.app_data(web::Data::new(state_store))
        .route("/api/v1/state/get", web::get().to(get_state_handler))
        .route("/api/v1/state/set", web::post().to(set_state_handler))
        .route(
            "/api/v1/state/atomic-update",
            web::post().to(atomic_update_handler),
        )
        .route("/api/v1/state/status", web::get().to(state_status_handler));
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{body::to_bytes, http::StatusCode, test, App};

    #[actix_web::test]
    async fn state_set_and_get_works() {
        let store = Arc::new(SharedStateStore::new());
        let app =
            test::init_service(App::new().configure(|cfg| configure_state(cfg, store.clone())))
                .await;

        let set_req = test::TestRequest::post()
            .uri("/api/v1/state/set")
            .set_json(serde_json::json!({
                "key": "test_key",
                "value": { "hello": "world" }
            }))
            .to_request();
        let set_resp = test::call_service(&app, set_req).await;
        assert_eq!(set_resp.status(), StatusCode::OK);

        let get_req = test::TestRequest::get()
            .uri("/api/v1/state/get?key=test_key")
            .to_request();
        let get_resp = test::call_service(&app, get_req).await;
        assert_eq!(get_resp.status(), StatusCode::OK);
        let body = to_bytes(get_resp.into_body())
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let json: Value = serde_json::from_slice(&body)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(json["found"], true);
        assert_eq!(json["value"]["hello"], "world");
    }

    #[actix_web::test]
    async fn state_atomic_update_works() {
        let store = Arc::new(SharedStateStore::new());
        let app =
            test::init_service(App::new().configure(|cfg| configure_state(cfg, store.clone())))
                .await;

        let req = test::TestRequest::post()
            .uri("/api/v1/state/atomic-update")
            .set_json(serde_json::json!({
                "key": "counter_abc",
                "delta": 5
            }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body = to_bytes(resp.into_body())
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let json: Value = serde_json::from_slice(&body)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(json["counter"], 5);
    }
}
