//! FactCheck API — verificación de claims contra evidencia web real.
//!
//! POST /api/v1/factcheck — recibe texto libre (o claims explícitos) y
//! devuelve un reporte con veredicto por claim + evidencia + salida
//! schema.org ClaimReview lista para embeber en HTML (distribución SEO).
//! GET  /api/v1/factcheck/health — estado del servicio.
//! GET  /api/v1/factcheck/usage  — consumo por API key (billing-ready).
//!
//! Superficie pública (B2B):
//! - Auth: `BYEBUT_FACTCHECK_API_KEYS` (keys separadas por coma, formato
//!   `key` o `key:plan`). Planes: `free` (10 req/día), `pro` (1000/día,
//!   default), `enterprise` (ilimitado). Si la variable no está seteada el
//!   endpoint queda abierto (dev/localhost).
//! - Rate limit/minuto: `BYEBUT_FACTCHECK_RATE_PER_MIN` (default 60; 0 = off).
//! - Rate limit/día por plan (free/pro/enterprise) — base del billing.
//! - Webhook: campo `webhook_url` en el request → POST fire-and-forget con
//!   el reporte completo (monitoreo continuo, GovTech).
//! - ClaimReview: bloque `claim_review[]` schema.org en cada respuesta.
//! - Dominio público: `BYEBUT_PUBLIC_URL` (default placeholder local).
//! - Medición: `GET /api/v1/factcheck/usage` → consumo por key.
//!
//! La verificación usa Google Fact Check Tools API (si
//! `BYEBUT_FACTCHECK_API_KEY` está seteada) + estadísticas oficiales
//! soberanas + RSS por país + WebResearchClient. Los veredictos son
//! conservadores: sin evidencia suficiente → `insufficient_evidence`.

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use super::factcheck_store;

#[derive(Debug, Deserialize)]
pub struct FactCheckRequest {
    /// Texto libre a verificar (artículo, post, borrador).
    #[serde(default)]
    pub text: String,
    /// Claims explícitos — si se proveen, se usan en vez de extraer del texto.
    #[serde(default)]
    pub claims: Vec<String>,
    /// Máximo de claims a verificar (default 5, máx 20).
    #[serde(default)]
    pub max_claims: usize,
    /// País ISO-3166 alpha-2 para fuentes de actualidad RSS y estadísticas
    /// nacionales (~110 países). Default: global.
    #[serde(default)]
    pub country: Option<String>,
    /// "fast" (default): veredictos deterministas. "llm": segunda pasada
    /// semántica con Ollama local (más lento en CPU, más profundo).
    #[serde(default)]
    pub mode: Option<String>,
    /// URL de webhook opcional — recibe el reporte completo por POST
    /// (fire-and-forget) al finalizar la verificación.
    #[serde(default)]
    pub webhook_url: Option<String>,
}

// ---------------------------------------------------------------------------
// Auth + rate limit + medición de uso (billing-ready)
// ---------------------------------------------------------------------------

/// Parsea `BYEBUT_FACTCHECK_API_KEYS`: cada entrada es `key` o `key:plan`.
/// Devuelve mapa key → plan ("free"|"pro"|"enterprise", default "pro").
fn env_key_plans() -> HashMap<String, String> {
    std::env::var("BYEBUT_FACTCHECK_API_KEYS")
        .ok()
        .map(|v| {
            v.split(',')
                .filter_map(|entry| {
                    let entry = entry.trim();
                    if entry.is_empty() {
                        return None;
                    }
                    let mut parts = entry.rsplitn(2, ':');
                    let last = parts.next()?;
                    let plan = if matches!(last, "free" | "pro" | "business" | "enterprise") {
                        let key = parts.next()?;
                        (key.trim().to_string(), last.to_string())
                    } else {
                        (entry.to_string(), "pro".to_string())
                    };
                    Some(plan)
                })
                .collect::<HashMap<_, _>>()
        })
        .unwrap_or_default()
}

/// Planes vigentes: env (bootstrap) mergeado con SQLite (runtime, gana DB).
/// Se computa por request — las keys admin persisten y cambian en caliente.
fn key_plans() -> HashMap<String, String> {
    let mut plans = env_key_plans();
    for (k, p) in factcheck_store::all_key_plans() {
        plans.insert(k, p);
    }
    plans
}

fn api_key_plans() -> Option<HashMap<String, String>> {
    let plans = key_plans();
    if plans.is_empty() {
        None
    } else {
        Some(plans)
    }
}

/// Límite de requests por día según plan (None = ilimitado).
fn plan_daily_limit(plan: &str) -> Option<u64> {
    match plan {
        "free" => Some(10),
        "pro" => Some(1000),
        "business" => Some(10_000),
        "enterprise" => None,
        _ => Some(1000),
    }
}

fn rate_per_min() -> u64 {
    static V: OnceLock<u64> = OnceLock::new();
    *V.get_or_init(|| {
        std::env::var("BYEBUT_FACTCHECK_RATE_PER_MIN")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(60)
    })
}

#[derive(Default, Clone)]
struct UsageEntry {
    requests: u64,
    claims: u64,
    supported: u64,
    partially_supported: u64,
    contradicted: u64,
    insufficient_evidence: u64,
}

fn usage_store() -> &'static Mutex<HashMap<String, UsageEntry>> {
    static STORE: OnceLock<Mutex<HashMap<String, UsageEntry>>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Extrae la API key del request: `Authorization: Bearer` o `x-api-key`.
fn request_key(req: &HttpRequest) -> Option<String> {
    if let Some(auth) = req.headers().get("authorization").and_then(|v| v.to_str().ok()) {
        if let Some(k) = auth.strip_prefix("Bearer ") {
            return Some(k.trim().to_string());
        }
    }
    req.headers()
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(|k| k.trim().to_string())
}

/// Rate limit de ventana fija por minuto, keyed por API key (o IP si no hay).
fn rate_limited(req: &HttpRequest, key: Option<&str>) -> bool {
    let limit = rate_per_min();
    if limit == 0 {
        return false;
    }
    let id = key
        .map(|k| format!("key:{}", k))
        .or_else(|| {
            req.peer_addr()
                .map(|a| format!("ip:{}", a.ip()))
        })
        .unwrap_or_else(|| "anon".to_string());
    static WINDOWS: OnceLock<Mutex<HashMap<String, (u64, u64)>>> = OnceLock::new();
    let windows = WINDOWS.get_or_init(|| Mutex::new(HashMap::new()));
    let now_min = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() / 60)
        .unwrap_or(0);
    let mut w = windows.lock().unwrap_or_else(|e| e.into_inner());
    let entry = w.entry(id).or_insert((now_min, 0));
    if entry.0 != now_min {
        *entry = (now_min, 0);
    }
    entry.1 += 1;
    entry.1 > limit
}

/// Límite diario por plan. Con DB: cuenta requests persistidos (facturación
/// real — solo cuenta verificaciones entregadas). Sin DB: ventana memoria.
fn daily_limited(key: &str, plan: &str) -> bool {
    let Some(limit) = plan_daily_limit(plan) else {
        return false; // enterprise ilimitado
    };
    if factcheck_store::db().is_some() {
        return factcheck_store::requests_today(key) >= limit;
    }
    static DAYS: OnceLock<Mutex<HashMap<String, (u64, u64)>>> = OnceLock::new();
    let days = DAYS.get_or_init(|| Mutex::new(HashMap::new()));
    let now_day = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() / 86_400)
        .unwrap_or(0);
    let mut d = days.lock().unwrap_or_else(|e| e.into_inner());
    let entry = d.entry(key.to_string()).or_insert((now_day, 0));
    if entry.0 != now_day {
        *entry = (now_day, 0);
    }
    entry.1 += 1;
    entry.1 > limit
}

fn record_usage(key: Option<&str>, report: &serde_json::Value) {
    let bucket = key.unwrap_or("anon").to_string();
    // Persistencia SQLite (billing real): usage diario + log de requests.
    let claims_arr = report.get("claims").cloned().unwrap_or(serde_json::json!([]));
    factcheck_store::record_request(
        &bucket,
        report
            .get("claims_checked")
            .and_then(|v| v.as_u64())
            .unwrap_or(0),
        &claims_arr,
        Some(&report.to_string()),
    );
    // Espejo en memoria (fallback si la DB no está + display inmediato).
    let mut store = usage_store().lock().unwrap_or_else(|e| e.into_inner());
    let e = store.entry(bucket).or_default();
    e.requests += 1;
    e.claims += report
        .get("claims_checked")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    if let Some(claims) = report.get("claims").and_then(|v| v.as_array()) {
        for c in claims {
            match c.get("verdict").and_then(|v| v.as_str()) {
                Some("supported") => e.supported += 1,
                Some("partially_supported") => e.partially_supported += 1,
                Some("contradicted") => e.contradicted += 1,
                _ => e.insufficient_evidence += 1,
            }
        }
    }
}

// ---------------------------------------------------------------------------
// ClaimReview (schema.org) — salida lista para SEO/distribución
// ---------------------------------------------------------------------------

fn rating_for(verdict: &str) -> (u8, &'static str) {
    match verdict {
        "supported" => (4, "True"),
        "partially_supported" => (3, "Partially True"),
        "insufficient_evidence" => (2, "Unproven"),
        _ => (1, "False"),
    }
}

/// Construye el bloque JSON-LD ClaimReview por claim — formato estándar
/// schema.org que Google/Bing indexan y que cualquier sitio puede embeber.
/// Dominio público para ClaimReview/docs — `BYEBUT_PUBLIC_URL` en prod.
fn public_url() -> String {
    static URL: OnceLock<String> = OnceLock::new();
    URL.get_or_init(|| {
        std::env::var("BYEBUT_PUBLIC_URL")
            .ok()
            .filter(|u| !u.trim().is_empty())
            .unwrap_or_else(|| "https://byebut.local".to_string())
            .trim_end_matches('/')
            .to_string()
    })
    .clone()
}

fn claim_review_block(claims: &[crate::prediction_modules::factcheck::ClaimCheck]) -> Vec<serde_json::Value> {
    let now = chrono::Utc::now().to_rfc3339();
    let base = public_url();
    claims
        .iter()
        .map(|c| {
            let verdict_name = match c.verdict {
                crate::prediction_modules::factcheck::ClaimVerdict::Supported => "supported",
                crate::prediction_modules::factcheck::ClaimVerdict::PartiallySupported => {
                    "partially_supported"
                }
                crate::prediction_modules::factcheck::ClaimVerdict::Contradicted => "contradicted",
                crate::prediction_modules::factcheck::ClaimVerdict::InsufficientEvidence => {
                    "insufficient_evidence"
                }
            };
            let (rating, textual) = rating_for(verdict_name);
            let url = c
                .evidence
                .first()
                .map(|e| e.url.clone())
                .unwrap_or_else(|| format!("{}/factcheck", base));
            serde_json::json!({
                "@context": "https://schema.org",
                "@type": "ClaimReview",
                "url": url,
                "claimReviewed": c.claim,
                "author": {
                    "@type": "Organization",
                    "name": "ByeBut FactCheck",
                    "url": base
                },
                "reviewRating": {
                    "@type": "Rating",
                    "ratingValue": rating,
                    "bestRating": 4,
                    "worstRating": 1,
                    "alternateName": textual
                },
                "datePublished": now,
            })
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async fn factcheck_handler(
    req: HttpRequest,
    body: web::Json<FactCheckRequest>,
) -> impl Responder {
    // Auth + plan + límites (minuto global, día por plan).
    let provided = request_key(&req);
    let mut plan = "open".to_string();
    if let Some(plans) = api_key_plans() {
        match provided.as_deref().and_then(|k| plans.get(k)) {
            Some(p) => plan = p.clone(),
            None => {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "status": "error",
                    "error": "unauthorized",
                    "message": "API key requerida: Authorization: Bearer <key> o header x-api-key"
                }));
            }
        }
    }
    let rate_id = provided.clone().unwrap_or_else(|| "open".to_string());

    // Rate limit por minuto.
    if rate_limited(&req, provided.as_deref()) {
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "status": "error",
            "error": "rate_limited",
            "message": format!("Rate limit excedido ({} req/min)", rate_per_min())
        }));
    }

    // Rate limit diario por plan (billing).
    if plan != "open" && daily_limited(&rate_id, &plan) {
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "status": "error",
            "error": "plan_limit_exceeded",
            "plan": plan,
            "message": format!("Límite diario del plan '{}' excedido", plan)
        }));
    }

    let claims = if !body.claims.is_empty() {
        body.claims.clone()
    } else {
        crate::prediction_modules::factcheck::extract_claims(&body.text, body.max_claims)
    };

    if claims.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "no_checkable_claims",
            "message": "No se encontraron claims verificables. Proveé 'text' con afirmaciones factuales o 'claims' explícitos."
        }));
    }

    let fact_check_api = std::env::var("BYEBUT_FACTCHECK_API_KEY")
        .map(|k| !k.is_empty())
        .unwrap_or(false);

    let country = body.country.as_deref().map(|c| c.to_lowercase());
    let llm_mode = body
        .mode
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false);
    let checked =
        crate::prediction_modules::factcheck::verify_claims(&claims, country.as_deref(), llm_mode)
            .await;
    let sources_retrieved = checked.iter().map(|c| c.evidence.len()).sum::<usize>();
    let claim_review = claim_review_block(&checked);

    let report = serde_json::json!({
        "status": "ok",
        "claims_found": claims.len(),
        "claims_checked": checked.len(),
        "fact_check_api": fact_check_api,
        "country": country,
        "mode": if llm_mode { "llm" } else { "fast" },
        "sources_retrieved": sources_retrieved,
        "plan": plan,
        "claims": checked,
        "claim_review": claim_review,
        "checked_at": chrono::Utc::now().to_rfc3339(),
    });

    record_usage(provided.as_deref(), &report);

    // Webhook fire-and-forget: el cliente recibe el reporte completo.
    if let Some(url) = body.webhook_url.as_deref() {
        if url.starts_with("http://") || url.starts_with("https://") {
            let payload = report.clone();
            let hook = url.to_string();
            tokio::spawn(async move {
                let client = reqwest::Client::builder()
                    .timeout(std::time::Duration::from_secs(10))
                    .build()
                    .unwrap_or_else(|_| reqwest::Client::new());
                let _ = client.post(&hook).json(&payload).send().await;
            });
        }
    }

    HttpResponse::Ok().json(report)
}

async fn factcheck_health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "factcheck",
        "countries_supported": 110,
        "sources": ["national_official", "world_bank", "rss", "web_research"],
        "auth_required": api_key_plans().is_some(),
        "fact_check_api_configured": std::env::var("BYEBUT_FACTCHECK_API_KEY")
            .map(|k| !k.is_empty())
            .unwrap_or(false),
    }))
}

/// GET /api/v1/factcheck/usage — consumo por API key (billing-ready).
/// Requiere una key válida si el auth está activo.
async fn factcheck_usage(req: HttpRequest) -> impl Responder {
    if let Some(valid) = api_key_plans() {
        let provided = request_key(&req);
        match provided.as_deref() {
            Some(k) if valid.contains_key(k) => {}
            _ => {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "status": "error",
                    "error": "unauthorized"
                }));
            }
        }
    }
    // Preferir totales persistidos (sobreviven reinicios); memoria como fallback.
    let mut by_key = serde_json::Map::new();
    let db_totals = factcheck_store::usage_totals();
    let persisted = !db_totals.is_empty();
    if persisted {
        for (k, req_n, cl, sup, part, contra, insuf) in db_totals {
            by_key.insert(
                k,
                serde_json::json!({
                    "requests": req_n,
                    "claims": cl,
                    "supported": sup,
                    "partially_supported": part,
                    "contradicted": contra,
                    "insufficient_evidence": insuf,
                }),
            );
        }
    } else {
        let store = usage_store().lock().unwrap_or_else(|e| e.into_inner());
        for (k, e) in store.iter() {
            by_key.insert(
                k.clone(),
                serde_json::json!({
                    "requests": e.requests,
                    "claims": e.claims,
                    "supported": e.supported,
                    "partially_supported": e.partially_supported,
                    "contradicted": e.contradicted,
                    "insufficient_evidence": e.insufficient_evidence,
                }),
            );
        }
    }
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "rate_limit_per_min": rate_per_min(),
        "persisted": persisted,
        "usage": by_key,
    }))
}

// ---------------------------------------------------------------------------
// Admin de API keys (emisión/revocación en caliente — requiere
// BYEBUT_FACTCHECK_ADMIN_KEY; sin ella los endpoints quedan deshabilitados)
// ---------------------------------------------------------------------------

fn admin_authorized(req: &HttpRequest) -> bool {
    let Some(admin) = std::env::var("BYEBUT_FACTCHECK_ADMIN_KEY")
        .ok()
        .filter(|k| !k.is_empty())
    else {
        return false;
    };
    request_key(req).map(|k| k == admin).unwrap_or(false)
}

#[derive(Debug, Deserialize)]
struct AdminKeyRequest {
    /// Plan: free|pro|enterprise (default pro).
    #[serde(default)]
    plan: Option<String>,
    /// Key explícita (si se omite, se genera una).
    #[serde(default)]
    key: Option<String>,
}

async fn admin_create_key(req: HttpRequest, body: web::Json<AdminKeyRequest>) -> impl Responder {
    if !admin_authorized(&req) {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "status": "error",
            "error": "admin_disabled_or_unauthorized",
            "message": "Requiere Authorization: Bearer $BYEBUT_FACTCHECK_ADMIN_KEY"
        }));
    }
    let plan = body
        .plan
        .clone()
        .filter(|p| matches!(p.as_str(), "free" | "pro" | "business" | "enterprise"))
        .unwrap_or_else(|| "pro".to_string());
    let key = body
        .key
        .clone()
        .filter(|k| !k.trim().is_empty())
        .unwrap_or_else(|| format!("fc_{}", uuid::Uuid::new_v4().simple()));
    if !factcheck_store::upsert_key(&key, &plan) {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": "db_unavailable"
        }));
    }
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "key": key,
        "plan": plan,
        "note": "La key queda activa en caliente (merge env+SQLite por request)."
    }))
}

async fn admin_list_keys(req: HttpRequest) -> impl Responder {
    if !admin_authorized(&req) {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "status": "error",
            "error": "admin_disabled_or_unauthorized"
        }));
    }
    let db_keys: Vec<serde_json::Value> = factcheck_store::all_key_plans()
        .into_iter()
        .map(|(k, p)| serde_json::json!({"key": k, "plan": p, "source": "sqlite"}))
        .collect();
    let env_keys: Vec<serde_json::Value> = env_key_plans()
        .into_iter()
        .map(|(k, p)| serde_json::json!({"key": k, "plan": p, "source": "env"}))
        .collect();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "keys": db_keys.into_iter().chain(env_keys).collect::<Vec<_>>()
    }))
}

async fn admin_delete_key(req: HttpRequest, path: web::Path<String>) -> impl Responder {
    if !admin_authorized(&req) {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "status": "error",
            "error": "admin_disabled_or_unauthorized"
        }));
    }
    let key = path.into_inner();
    if factcheck_store::delete_key(&key) {
        HttpResponse::Ok().json(serde_json::json!({"status": "ok", "revoked": key}))
    } else {
        HttpResponse::NotFound().json(serde_json::json!({
            "status": "error",
            "error": "key_not_found_or_db_unavailable"
        }))
    }
}

/// GET /api/v1/factcheck — metadata de la API + quickstart (self-docs).
async fn factcheck_info() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "service": "ByeBut FactCheck API",
        "version": "1.0",
        "description": "Verificación factual soberana multi-país: estadísticas oficiales nacionales frescas (sin Google), World Bank, RSS por país, evidencia web y ClaimReview schema.org.

POST /api/v1/factcheck
Body: {\"text\": \"...\"} o {\"claims\": [\"...\"]}, opcionales: country (ISO-2, ~110 países), mode (\"fast\"|\"llm\"), max_claims, webhook_url.
Auth: Authorization: Bearer <key> o header x-api-key (si el servidor tiene keys configuradas).
Respuesta: veredicto por claim (supported|partially_supported|contradicted|insufficient_evidence) + evidencia + claim_review[] JSON-LD listo para embeber.

Planes: free 10 req/día · pro 1000/día · enterprise ilimitado.
GET /api/v1/factcheck/usage — consumo por key.",
        "endpoints": {
            "POST /api/v1/factcheck": "verificar claims",
            "GET /api/v1/factcheck": "esta documentación",
            "GET /api/v1/factcheck/health": "estado",
            "GET /api/v1/factcheck/usage": "consumo por API key (auth requerida)"
        },
        "countries": "~110 (detección automática por claim en español/inglés)",
        "official_sources": ["INE Uruguay", "BCRA Argentina", "BCB Brasil", "FRED/BLS EE.UU.", "Eurostat UE", "World Bank (global)"],
        "docs": format!("{}/docs/factcheck", public_url()),
    }))
}

pub fn configure_factcheck(cfg: &mut web::ServiceConfig) {
    cfg.route("/api/v1/factcheck", web::post().to(factcheck_handler))
        .route("/api/v1/factcheck", web::get().to(factcheck_info))
        .route("/api/v1/factcheck/health", web::get().to(factcheck_health))
        .route("/api/v1/factcheck/usage", web::get().to(factcheck_usage))
        .route("/api/v1/factcheck/admin/keys", web::post().to(admin_create_key))
        .route("/api/v1/factcheck/admin/keys", web::get().to(admin_list_keys))
        .route(
            "/api/v1/factcheck/admin/keys/{key}",
            web::delete().to(admin_delete_key),
        );
}
