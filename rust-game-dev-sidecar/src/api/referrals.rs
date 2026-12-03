//! Kinship — API REST de la red de referidos multi-marca.
//!
//! Rutas (scope `/api/v1/referrals`):
//!   POST /links               — crear link {brand, target_identity, target_url, owner_id?, label?}
//!   GET  /links/{code}        — info pública (sin owner_id)
//!   GET  /r/{code}            — click + redirect 302 al target_url
//!   POST /links/{code}/click  — click server-to-server (sin redirect)
//!   POST /links/{code}/convert— conversión idempotente por conversion_id
//!   GET  /links/{code}/stats  — clicks/conversions
//!
//! Auth: el guard global del sidecar (x-sidecar-key) aplica a todo el
//! servicio salvo que main.rs lo exima — crear links requiere key;
//! el redirect `/r/{code}` debe ser PÚBLICO (es el link que clickea
//! el usuario final), así que se registra fuera del scope guardado
//! o se exime en el middleware. Click/convert también son públicos
//! por diseño (los llama la identidad destino o el browser).

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;

use crate::modules::referrals::ReferralStore;

#[derive(Debug, Deserialize)]
pub struct CreateLinkRequest {
    pub brand: String,
    pub target_identity: String,
    pub target_url: String,
    #[serde(default)]
    pub owner_id: Option<String>,
    #[serde(default)]
    pub label: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ClickRequest {
    #[serde(default)]
    pub visitor_hash: Option<String>,
    #[serde(default)]
    pub referer_host: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ConvertRequest {
    pub conversion_id: String,
    #[serde(default)]
    pub value_cents: Option<u64>,
    #[serde(default)]
    pub currency: Option<String>,
    #[serde(default)]
    pub subject_hash: Option<String>,
}

type Store = web::Data<Arc<ReferralStore>>;

pub async fn create_link(store: Store, body: web::Json<CreateLinkRequest>) -> impl Responder {
    match store.create_link(
        &body.brand,
        &body.target_identity,
        &body.target_url,
        body.owner_id.clone(),
        body.label.clone(),
    ) {
        Ok(link) => HttpResponse::Created().json(serde_json::json!({
            "code": link.code,
            "brand": link.brand,
            "target_identity": link.target_identity,
            "target_url": link.target_url,
            "public_url": format!("/api/v1/referrals/r/{}", link.code),
            "created_at": link.created_at,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({ "error": e })),
    }
}

pub async fn link_info(store: Store, path: web::Path<String>) -> impl Responder {
    let code = path.into_inner();
    match store.public_info(&code) {
        Some(info) => HttpResponse::Ok().json(info),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "link no encontrado" })),
    }
}

pub async fn link_stats(store: Store, path: web::Path<String>) -> impl Responder {
    let code = path.into_inner();
    let Some(info) = store.public_info(&code) else {
        return HttpResponse::NotFound().json(serde_json::json!({ "error": "link no encontrado" }));
    };
    HttpResponse::Ok().json(info)
}

/// blake3(ip|ua) truncado — dedupe/anti-fraude sin guardar PII.
fn visitor_hash(req: &HttpRequest) -> Option<String> {
    let ip = req
        .peer_addr()
        .map(|a| a.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string());
    let ua = req
        .headers()
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let digest = blake3::hash(format!("{ip}|{ua}").as_bytes());
    Some(digest.to_hex()[..16].to_string())
}

fn referer_host(req: &HttpRequest) -> Option<String> {
    req.headers()
        .get("referer")
        .and_then(|v| v.to_str().ok())
        .and_then(|r| reqwest::Url::parse(r).ok())
        .map(|u| u.host_str().unwrap_or("").to_string())
        .filter(|h| !h.is_empty())
}

/// Redirect público: registra el click y devuelve 302 al target_url.
pub async fn redirect(store: Store, path: web::Path<String>, req: HttpRequest) -> impl Responder {
    let code = path.into_inner();
    match store.record_click(&code, visitor_hash(&req), referer_host(&req)) {
        Some(target) => HttpResponse::Found()
            .insert_header(("Location", target))
            .finish(),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "link no encontrado" })),
    }
}

/// Click server-to-server (la identidad destino lo reporta).
pub async fn record_click(store: Store, path: web::Path<String>, body: Option<web::Json<ClickRequest>>) -> impl Responder {
    let code = path.into_inner();
    let (vh, rh) = body
        .map(|b| (b.visitor_hash.clone(), b.referer_host.clone()))
        .unwrap_or((None, None));
    match store.record_click(&code, vh, rh) {
        Some(target) => HttpResponse::Ok().json(serde_json::json!({ "ok": true, "target_url": target })),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "link no encontrado" })),
    }
}

/// Conversión idempotente por conversion_id.
pub async fn record_conversion(
    store: Store,
    path: web::Path<String>,
    body: web::Json<ConvertRequest>,
) -> impl Responder {
    let code = path.into_inner();
    match store.record_conversion(
        &code,
        &body.conversion_id,
        body.value_cents,
        body.currency.clone(),
        body.subject_hash.clone(),
    ) {
        Ok(true) => HttpResponse::Ok().json(serde_json::json!({ "ok": true, "counted": true })),
        Ok(false) => HttpResponse::Ok().json(serde_json::json!({ "ok": true, "counted": false, "note": "conversion_id duplicada" })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({ "error": e })),
    }
}

pub fn configure_referral_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/links", web::post().to(create_link))
        .route("/links/{code}", web::get().to(link_info))
        .route("/links/{code}/stats", web::get().to(link_stats))
        .route("/links/{code}/click", web::post().to(record_click))
        .route("/links/{code}/convert", web::post().to(record_conversion))
        .route("/r/{code}", web::get().to(redirect));
}
