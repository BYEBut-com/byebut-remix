//! FactCheck API — verificación de claims contra evidencia web real.
//!
//! POST /api/v1/factcheck — recibe texto libre (o claims explícitos) y
//! devuelve un reporte con veredicto por claim + evidencia + salida
//! schema.org ClaimReview lista para embeber en HTML (distribución SEO).
//! POST /api/v1/factcheck/batch — batch API para 100+ claims con paralelización.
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
use serde::{Deserialize, Serialize};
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
    /// Máximo de claims a verificar (default 5, máx 20 para single request).
    /// Para batch API usar /batch endpoint (máx 200).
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

#[derive(Debug, Deserialize)]
pub struct BatchFactCheckRequest {
    /// Lista de claims a verificar en batch (hasta 200).
    pub claims: Vec<String>,
    /// País ISO-3166 alpha-2 (default global).
    #[serde(default)]
    pub country: Option<String>,
    /// "fast" (default) o "llm".
    #[serde(default)]
    pub mode: Option<String>,
    /// URL de webhook opcional.
    #[serde(default)]
    pub webhook_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchFactCheckResponse {
    pub status: String,
    pub total_claims: usize,
    pub claims_checked: usize,
    pub batch_discount_pct: u8,
    pub claims: Vec<serde_json::Value>,
    pub checked_at: String,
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
                    let plan =
                        if matches!(last, "free" | "pro" | "business" | "enterprise" | "credits") {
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
        // credits: sin límite diario — el wallet ES el límite (P2).
        "credits" => None,
        _ => Some(1000),
    }
}

// --- Créditos (modelo pay-per-use, plan "credits") -------------------------
//
// P1: costo = claims_verificados × credits_per_claim (todo veredicto cobra —
// el cómputo se gastó). Modo llm puede tener tarifa propia.
// P2: plan "credits" no tiene límite diario; el saldo del wallet limita.
//     Suscripciones (pro/business) pueden usar wallet como OVERAGE solo si
//     BYEBUT_FACTCHECK_CREDITS_OVERAGE=on (default off — coexisten sin
//     mezclarse: el plan paga hasta su cap diario, el wallet es aparte).
// P4: rate limit propio más estricto para keys de créditos (anti-drain).

fn credits_per_claim(llm_mode: bool) -> i64 {
    if llm_mode {
        if let Ok(v) = std::env::var("BYEBUT_FACTCHECK_CREDITS_PER_CLAIM_LLM") {
            if let Ok(n) = v.trim().parse::<i64>() {
                return n.max(0);
            }
        }
    }
    std::env::var("BYEBUT_FACTCHECK_CREDITS_PER_CLAIM")
        .ok()
        .and_then(|v| v.trim().parse::<i64>().ok())
        .unwrap_or(1)
        .max(0)
}

fn credits_overage_enabled() -> bool {
    std::env::var("BYEBUT_FACTCHECK_CREDITS_OVERAGE")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "on" | "1" | "true" | "yes"
            )
        })
        .unwrap_or(false)
}

fn credits_rate_per_min() -> u64 {
    static V: OnceLock<u64> = OnceLock::new();
    *V.get_or_init(|| {
        std::env::var("BYEBUT_FACTCHECK_CREDITS_RATE_PER_MIN")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(10)
    })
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
    if let Some(auth) = req
        .headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok())
    {
        if let Some(k) = auth.strip_prefix("Bearer ") {
            return Some(k.trim().to_string());
        }
    }
    req.headers()
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(|k| k.trim().to_string())
}

/// Variante con límite explícito — credits usa un tope anti-drain propio.
fn rate_limited_with(req: &HttpRequest, key: Option<&str>, limit: u64) -> bool {
    if limit == 0 {
        return false;
    }
    let id = key
        .map(|k| format!("key:{}", k))
        .or_else(|| req.peer_addr().map(|a| format!("ip:{}", a.ip())))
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
    let claims_arr = report
        .get("claims")
        .cloned()
        .unwrap_or(serde_json::json!([]));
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

fn verdict_name(v: &crate::prediction_modules::factcheck::ClaimVerdict) -> &'static str {
    match v {
        crate::prediction_modules::factcheck::ClaimVerdict::Supported => "supported",
        crate::prediction_modules::factcheck::ClaimVerdict::PartiallySupported => {
            "partially_supported"
        }
        crate::prediction_modules::factcheck::ClaimVerdict::Contradicted => "contradicted",
        crate::prediction_modules::factcheck::ClaimVerdict::InsufficientEvidence => {
            "insufficient_evidence"
        }
    }
}

fn claim_review_block(
    claims: &[crate::prediction_modules::factcheck::ClaimCheck],
) -> Vec<serde_json::Value> {
    let now = chrono::Utc::now().to_rfc3339();
    let base = public_url();
    claims
        .iter()
        .map(|c| {
            let (rating, textual) = rating_for(verdict_name(&c.verdict));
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

async fn factcheck_handler(req: HttpRequest, body: web::Json<FactCheckRequest>) -> impl Responder {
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

    // Rate limit por minuto (credits tiene tope anti-drain más estricto).
    let req_rate_limit = if plan == "credits" {
        credits_rate_per_min()
    } else {
        rate_per_min()
    };
    if rate_limited_with(&req, provided.as_deref(), req_rate_limit) {
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "status": "error",
            "error": "rate_limited",
            "message": format!("Rate limit excedido ({} req/min)", req_rate_limit)
        }));
    }

    // Rate limit diario por plan (billing). Excepción P2: si el plan llegó
    // a su cap y el overage por créditos está habilitado, se sigue y se
    // cobra del wallet en vez de devolver 429.
    let mut wallet_fallback = false;
    if plan != "open" && plan != "credits" && daily_limited(&rate_id, &plan) {
        if credits_overage_enabled() && provided.is_some() {
            wallet_fallback = true;
        } else {
            return HttpResponse::TooManyRequests().json(serde_json::json!({
                "status": "error",
                "error": "plan_limit_exceeded",
                "plan": plan,
                "message": format!("Límite diario del plan '{}' excedido", plan),
                "credits_overage": credits_overage_enabled(),
                "hint": "Activá créditos (plan 'credits' o BYEBUT_FACTCHECK_CREDITS_OVERAGE=on) para seguir verificando."
            }));
        }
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

    // request_id se genera antes del consumo de créditos: es el `ref` de
    // idempotencia del débito en el ledger.
    let request_id = format!("fc_{}", uuid::Uuid::new_v4().simple());

    // --- Wallet de créditos (plan "credits" o overage de suscripción) -----
    // Reserva upfront: claims.len() × credits_per_claim. Si verify_claims
    // devuelve menos claims verificados, se reembolsa la diferencia (P4:
    // el cliente nunca paga por claims que no se procesaron).
    let mut credits_charged = 0i64;
    let mut credits_balance_after: Option<i64> = None;
    let wallet_active = plan == "credits" || wallet_fallback;
    if wallet_active {
        let Some(key) = provided.as_deref() else {
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "status": "error",
                "error": "unauthorized",
                "message": "API key requerida para el plan credits"
            }));
        };
        if factcheck_store::db().is_none() {
            return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "status": "error",
                "error": "credits_unavailable",
                "message": "Wallet de créditos no disponible (SQLite inaccesible)"
            }));
        }
        let rate = credits_per_claim(llm_mode);
        let reserved = claims.len() as i64 * rate;
        match factcheck_store::consume_credits(key, reserved, &request_id) {
            Some(balance_after) => {
                credits_charged = reserved;
                credits_balance_after = Some(balance_after);
                // P4: alerta de drain — saldo bajo queda visible en logs,
                // en la respuesta y en credits_summary (low_balance_keys).
                let low = std::env::var("BYEBUT_FACTCHECK_CREDITS_LOW_BALANCE")
                    .ok()
                    .and_then(|v| v.parse::<i64>().ok())
                    .unwrap_or(10);
                if balance_after <= low {
                    tracing::warn!(
                        key = %key,
                        balance_after,
                        threshold = low,
                        "[FactCheck] wallet balance bajo — posible churn o drain"
                    );
                }
            }
            None => {
                let balance = factcheck_store::wallet_balance(key);
                return HttpResponse::PaymentRequired().json(serde_json::json!({
                    "status": "error",
                    "error": "insufficient_credits",
                    "plan": plan,
                    "credits_required": reserved,
                    "credits_balance": balance,
                    "credits_per_claim": rate,
                    "message": "Saldo de créditos insuficiente. Recargá en /factcheck o via POST /api/v1/factcheck/billing/credits/checkout (Express)."
                }));
            }
        }
    }

    let verify_start = std::time::Instant::now();
    let checked =
        crate::prediction_modules::factcheck::verify_claims(&claims, country.as_deref(), llm_mode)
            .await;
    let latency_ms = verify_start.elapsed().as_millis() as u64;

    // Settle de créditos: se reservó claims.len()×rate; se cobraron
    // checked.len()×rate. La diferencia se reembolsa (claims que no se
    // verificaron no se pagan).
    if credits_charged > 0 {
        if let Some(key) = provided.as_deref() {
            let rate = credits_per_claim(llm_mode);
            let actual = checked.len() as i64 * rate;
            let refund = credits_charged - actual;
            if refund > 0 {
                factcheck_store::refund_consume(key, refund, &request_id);
            }
            credits_charged = actual;
            credits_balance_after = Some(factcheck_store::wallet_balance(key));
        }
    }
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
        "credits": if credits_charged > 0 {
            serde_json::json!({
                "charged": credits_charged,
                "balance_after": credits_balance_after,
                "per_claim": credits_per_claim(llm_mode),
                "mode": if llm_mode { "llm" } else { "fast" },
            })
        } else {
            serde_json::Value::Null
        },
        "claims": checked,
        "claim_review": claim_review,
        "checked_at": chrono::Utc::now().to_rfc3339(),
    });

    record_usage(provided.as_deref(), &report);

    // Métricas de producto: latencia, veredictos, fuentes, país, modo.
    let verdicts_json = report
        .get("claims")
        .cloned()
        .unwrap_or_else(|| serde_json::json!([]));
    factcheck_store::record_metric(
        &request_id,
        provided.as_deref().unwrap_or("open"),
        &plan,
        checked.len() as u64,
        latency_ms,
        &verdicts_json,
        sources_retrieved,
        country.as_deref(),
        if llm_mode { "llm" } else { "fast" },
    );

    // Battery: cada claim verificado → par SFT (claim → veredicto+evidencia).
    spawn_battery_record(
        request_id,
        plan.clone(),
        country.clone(),
        if llm_mode { "llm" } else { "fast" }.to_string(),
        latency_ms,
        checked.clone(),
        sources_retrieved,
    );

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

    // Anchor del reporte en ByeBut Chain L1 (fire-and-forget, best-effort).
    // ref_id = sha256 del reporte serializado → dedup natural por contenido.
    // Si :8080 está caído el factcheck no se ve afectado.
    {
        use sha2::{Digest, Sha256};
        let report_bytes = serde_json::to_vec(&report).unwrap_or_default();
        let report_hash = format!("{:x}", Sha256::digest(&report_bytes));
        let anchor_payload = report.clone();
        tokio::spawn(async move {
            let base = std::env::var("BYEBUT_CHAIN_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
            rust_shared_modules::power::ensure_url(&base).await;
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(5))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new());
            let url = format!("{}/api/v1/blockchain-l1/anchor", base);
            let mut req = client.post(&url).json(&serde_json::json!({
                "kind": "factcheck_report",
                "ref_id": report_hash,
                "payload": anchor_payload,
            }));
            if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
                if !key.is_empty() {
                    req = req.header("x-sidecar-key", key);
                }
            }
            if let Ok(u) = reqwest::Url::parse(&url) {
                req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path());
            }
            let _ = req.send().await;
        });
    }

    HttpResponse::Ok().json(report)
}

/// POST /api/v1/factcheck/batch — batch API para 100+ claims con paralelización.
/// Descuento: 10% off para 50+ claims, 20% off para 100+ claims.
async fn factcheck_batch_handler(req: HttpRequest, body: web::Json<BatchFactCheckRequest>) -> impl Responder {
    let provided = request_key(&req);

    if let Some(valid) = api_key_plans() {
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

    // Rate limit minuto (mismo para batch y single).
    if rate_limited_with(&req, provided.as_deref(), rate_per_min()) {
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "status": "error",
            "error": "rate_limit_exceeded"
        }));
    }

    let claims = body.claims.clone();
    let total_claims = claims.len();

    if total_claims == 0 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "no_claims_provided"
        }));
    }

    if total_claims > 200 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "batch_too_large",
            "max_claims": 200
        }));
    }

    // Descuento por volumen
    let batch_discount_pct = if total_claims >= 100 {
        20
    } else if total_claims >= 50 {
        10
    } else {
        0
    };

    let country = body.country.clone();
    let llm_mode = body.mode.as_deref() == Some("llm");

    // Verificación paralela con tokio spawn
    let verify_start = std::time::Instant::now();
    let mut tasks = Vec::new();

    for claim in claims {
        let country_clone = country.clone();
        let task = tokio::spawn(async move {
            crate::prediction_modules::factcheck::verify_claims(
                &[claim],
                country_clone.as_deref(),
                llm_mode,
            )
            .await
        });
        tasks.push(task);
    }

    let mut all_checked = Vec::new();
    for task in tasks {
        if let Ok(checked) = task.await {
            all_checked.extend(checked);
        }
    }

    let _latency_ms = verify_start.elapsed().as_millis() as u64;

    // Response
    let response = BatchFactCheckResponse {
        status: "ok".to_string(),
        total_claims,
        claims_checked: all_checked.len(),
        batch_discount_pct,
        claims: all_checked
            .into_iter()
            .map(|c| {
                serde_json::json!({
                    "claim": c.claim,
                    "verdict": verdict_name(&c.verdict),
                    "confidence": c.confidence,
                    "evidence": c.evidence,
                })
            })
            .collect(),
        checked_at: chrono::Utc::now().to_rfc3339(),
    };

    HttpResponse::Ok().json(response)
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

/// GET /api/v1/factcheck/metrics — métricas de producto (latencia, activación, uso).
/// Requiere una key válida si el auth está activo (mismo criterio que /usage).
async fn factcheck_metrics(req: HttpRequest) -> impl Responder {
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
    HttpResponse::Ok().json(factcheck_store::metrics_summary())
}

// ---------------------------------------------------------------------------
// Battery: cada claim verificado alimenta el knowledge flywheel (SFT).
// Fire-and-forget — nunca bloquea ni rompe la respuesta del fact-check.
// ---------------------------------------------------------------------------

/// Graba un BatteryEntry por claim en `self_generated/factcheck_learning.jsonl`.
/// query = claim, output = veredicto + confianza + evidencia (pares SFT).
fn record_battery_entries(
    request_id: &str,
    plan: &str,
    country: Option<&str>,
    mode: &str,
    latency_ms: u64,
    claims: &[crate::prediction_modules::factcheck::ClaimCheck],
    sources_retrieved: usize,
) {
    use rust_shared_modules::learning::{BatteryEntry, BatteryRecorder};
    let recorder = BatteryRecorder::new();
    for (idx, c) in claims.iter().enumerate() {
        let mut entry = BatteryEntry::new(
            "factcheck_learning.jsonl",
            "factcheck",
            &format!("Verificar el claim: {}", c.claim),
            serde_json::json!({
                "verdict": verdict_name(&c.verdict),
                "confidence": c.confidence,
                "evidence_count": c.evidence.len(),
                "sources": c.evidence.iter().map(|e| e.source.clone()).collect::<Vec<_>>(),
                "top_evidence_url": c.evidence.first().map(|e| e.url.clone()),
                "notes": c.notes,
            }),
        );
        entry.confidence = c.confidence.clamp(0.0, 1.0);
        entry.source = "agent:factcheck-sidecar".to_string();
        entry.dedup_key = Some(format!("fc_{}_{}", request_id, idx));
        entry.metadata = serde_json::json!({
            "request_id": request_id,
            "plan": plan,
            "country": country,
            "mode": mode,
            "latency_ms": latency_ms,
            "claim_index": idx,
            "sources_retrieved": sources_retrieved,
        });
        let _ = recorder.record(&entry);
    }
}

/// Lanza la escritura a battery en background (spawn_blocking por el I/O).
fn spawn_battery_record(
    request_id: String,
    plan: String,
    country: Option<String>,
    mode: String,
    latency_ms: u64,
    claims: Vec<crate::prediction_modules::factcheck::ClaimCheck>,
    sources_retrieved: usize,
) {
    tokio::spawn(async move {
        let _ = tokio::task::spawn_blocking(move || {
            record_battery_entries(
                &request_id,
                &plan,
                country.as_deref(),
                &mode,
                latency_ms,
                &claims,
                sources_retrieved,
            );
        })
        .await;
    });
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
        .filter(|p| {
            matches!(
                p.as_str(),
                "free" | "pro" | "business" | "enterprise" | "credits"
            )
        })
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

/// GET /api/v1/factcheck/wallet — saldo y ledger de créditos de la key
/// autenticada (self-service). Admin puede consultar otra key con ?api_key=.
async fn factcheck_wallet(req: HttpRequest) -> impl Responder {
    let provided = request_key(&req);
    let valid = api_key_plans();
    let is_admin = admin_authorized(&req);
    let target = req
        .query_string()
        .split('&')
        .find_map(|p| p.strip_prefix("api_key="))
        .map(|s| s.to_string());
    let api_key = if is_admin {
        target.or(provided)
    } else {
        match (provided.as_deref(), valid.as_ref()) {
            (Some(k), Some(v)) if v.contains_key(k) => provided.clone(),
            (Some(k), None) => Some(k.to_string()),
            _ => {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "status": "error",
                    "error": "unauthorized"
                }));
            }
        }
    };
    let Some(key) = api_key else {
        return HttpResponse::Unauthorized().json(serde_json::json!({
            "status": "error",
            "error": "unauthorized"
        }));
    };
    let balance = factcheck_store::wallet_balance(&key);
    let low = std::env::var("BYEBUT_FACTCHECK_CREDITS_LOW_BALANCE")
        .ok()
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(10);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "api_key": key,
        "credits_balance": balance,
        "low_balance": balance >= 0 && balance <= low,
        "negative_balance": balance < 0,
        "credits_per_claim": credits_per_claim(false),
        "ledger": factcheck_store::wallet_ledger(&key, 25),
        "policy": "credits never expire; every verified claim costs credits_per_claim",
    }))
}

/// POST /api/v1/factcheck/admin/wallet/grant — ajuste manual de créditos
/// (grant promocional, corrección, compensación). Queda en el ledger.
#[derive(Debug, Deserialize)]
struct AdminWalletGrant {
    api_key: String,
    /// Delta firmado: positivo acredita, negativo debita.
    credits: i64,
    #[serde(default)]
    reason: Option<String>,
    #[serde(default, rename = "ref", alias = "reference", alias = "ref_")]
    ref_: Option<String>,
}

async fn admin_wallet_grant(req: HttpRequest, body: web::Json<AdminWalletGrant>) -> impl Responder {
    if !admin_authorized(&req) {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "status": "error",
            "error": "admin_disabled_or_unauthorized"
        }));
    }
    if body.api_key.trim().is_empty() || body.credits == 0 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "api_key_and_nonzero_credits_required"
        }));
    }
    let reason = body
        .reason
        .clone()
        .filter(|r| matches!(r.as_str(), "grant" | "adjust" | "refund_consume"))
        .unwrap_or_else(|| "grant".to_string());
    let reference = body
        .ref_
        .clone()
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| format!("admin-{}", uuid::Uuid::new_v4().simple()));
    let ok =
        factcheck_store::adjust_credits(body.api_key.trim(), body.credits, &reference, &reason);
    if ok {
        HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "api_key": body.api_key,
            "credits_delta": body.credits,
            "balance_after": factcheck_store::wallet_balance(body.api_key.trim()),
        }))
    } else {
        HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": "db_unavailable_or_duplicate_ref"
        }))
    }
}

/// Eventos de billing emitidos por Express (checkout/webhook MP) para medir
/// el embudo de conversión en fc_subscriptions. `ref` = external_reference
/// `fcsub_<plan>_<userId>_<rand>`.
#[derive(Debug, Deserialize)]
struct AdminBillingEvent {
    /// external_reference de la suscripción (fcsub_*).
    external_reference: String,
    /// checkout | paid | cancelled | refunded
    event: String,
    #[serde(default)]
    plan: Option<String>,
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    payment_id: Option<String>,
    #[serde(default)]
    amount: Option<f64>,
    #[serde(default)]
    currency: Option<String>,
    #[serde(default)]
    payer_email: Option<String>,
    /// Créditos del pack (eventos credits_purchase / credits_refunded).
    #[serde(default)]
    credits: Option<i64>,
}

async fn admin_billing_event(
    req: HttpRequest,
    body: web::Json<AdminBillingEvent>,
) -> impl Responder {
    if !admin_authorized(&req) {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "status": "error",
            "error": "admin_disabled_or_unauthorized"
        }));
    }
    let reference = body.external_reference.trim();
    if reference.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "ref_required"
        }));
    }
    let ok = match body.event.as_str() {
        "checkout" => factcheck_store::record_checkout_event(
            reference,
            body.plan.as_deref().unwrap_or("pro"),
            body.amount,
            body.currency.as_deref(),
            body.payer_email.as_deref(),
        ),
        "paid" => {
            let Some(key) = body.api_key.as_deref().filter(|k| !k.is_empty()) else {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "status": "error",
                    "error": "api_key_required_for_paid"
                }));
            };
            factcheck_store::mark_paid_by_ref(
                reference,
                key,
                body.payment_id.as_deref(),
                body.plan.as_deref().unwrap_or("pro"),
            )
        }
        "cancelled" | "refunded" => factcheck_store::mark_status_by_ref(reference, &body.event),
        // Checkout de pack de créditos: mismo funnel que suscripciones
        // (plan='credits' los distingue en fc_subscriptions).
        "credits_checkout" => factcheck_store::record_checkout_event(
            reference,
            "credits",
            body.amount,
            body.currency.as_deref(),
            body.payer_email.as_deref(),
        ),
        // Compra de pack de créditos (pago único MP): acredita el wallet
        // de la api_key. Idempotente por external_reference. También cierra
        // el funnel en fc_subscriptions (pending → paid).
        "credits_purchase" => {
            let (Some(key), Some(credits)) = (
                body.api_key.as_deref().filter(|k| !k.is_empty()),
                body.credits.filter(|c| *c > 0),
            ) else {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "status": "error",
                    "error": "api_key_and_positive_credits_required"
                }));
            };
            // Idempotente: si la compra ya estaba acreditada (webhook
            // reintentado) igual respondemos ok para cortar los retries.
            factcheck_store::topup_credits(key, credits, reference, body.payment_id.as_deref());
            // mark_paid_by_ref es idempotente y cierra el checkout pendiente.
            factcheck_store::mark_paid_by_ref(
                reference,
                key,
                body.payment_id.as_deref(),
                "credits",
            );
            true
        }
        // Contracargo/reembolso de pack: debita lo acreditado por esa
        // compra (saldo puede quedar negativo → bloquea uso hasta recargar)
        // y marca la suscripción del funnel como refunded. Idempotente:
        // si la compra no existe o ya se revirtió, igual ack.
        "credits_refunded" => {
            factcheck_store::refund_purchase(reference, body.payment_id.as_deref());
            factcheck_store::mark_status_by_ref(reference, "refunded");
            true
        }
        other => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "status": "error",
                "error": format!("unknown_event:{}", other)
            }));
        }
    };
    if ok {
        HttpResponse::Ok().json(serde_json::json!({"status": "ok", "event": body.event}))
    } else {
        HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": "db_unavailable_or_not_found"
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
GET /api/v1/factcheck/usage — consumo por key.
GET /api/v1/factcheck/metrics — métricas de producto: latencia p50/p95/p99, activación, uso por key/plan (auth requerida).",
        "endpoints": {
            "POST /api/v1/factcheck": "verificar claims",
            "GET /api/v1/factcheck": "esta documentación",
            "GET /api/v1/factcheck/health": "estado",
            "GET /api/v1/factcheck/usage": "consumo por API key (auth requerida)",
            "GET /api/v1/factcheck/metrics": "métricas de producto: latencia, activación, uso por key/plan (auth requerida)"
        },
        "countries": "~110 (detección automática por claim en español/inglés)",
        "official_sources": ["INE Uruguay", "BCRA Argentina", "BCB Brasil", "FRED/BLS EE.UU.", "Eurostat UE", "World Bank (global)"],
        "docs": format!("{}/docs/factcheck", public_url()),
    }))
}

pub fn configure_factcheck(cfg: &mut web::ServiceConfig) {
    cfg.route("/api/v1/factcheck", web::post().to(factcheck_handler))
        .route("/api/v1/factcheck", web::get().to(factcheck_info))
        .route("/api/v1/factcheck/batch", web::post().to(factcheck_batch_handler))
        .route("/api/v1/factcheck/health", web::get().to(factcheck_health))
        .route("/api/v1/factcheck/usage", web::get().to(factcheck_usage))
        .route(
            "/api/v1/factcheck/metrics",
            web::get().to(factcheck_metrics),
        )
        .route("/api/v1/factcheck/wallet", web::get().to(factcheck_wallet))
        .route(
            "/api/v1/factcheck/admin/wallet/grant",
            web::post().to(admin_wallet_grant),
        )
        .route(
            "/api/v1/factcheck/admin/keys",
            web::post().to(admin_create_key),
        )
        .route(
            "/api/v1/factcheck/admin/keys",
            web::get().to(admin_list_keys),
        )
        .route(
            "/api/v1/factcheck/admin/keys/{key}",
            web::delete().to(admin_delete_key),
        )
        .route(
            "/api/v1/factcheck/admin/billing-events",
            web::post().to(admin_billing_event),
        );
}
