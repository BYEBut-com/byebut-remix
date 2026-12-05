//! Billing LLM — checkout Mercado Pago + webhook de activación +
//! reporte de costo por tokens. Mismo patrón que factcheck_billing.rs.
//!
//!   GET  /api/v1/billing/plans      — público
//!   POST /api/v1/billing/checkout   — {plan, email?} → checkout_url + api_key
//!   POST /api/v1/billing/webhook    — MP notifica → verifica pago → activa key
//!   GET  /api/v1/billing/usage-cost — costo estimado por key (tokens × precio)
//!
//! Env: BYEBUT_MP_ACCESS_TOKEN, BYEBUT_BILLING_CURRENCY, BYEBUT_PUBLIC_URL.
//! Sin token → checkout 503 honesto.

use crate::store;
use actix_web::{web, HttpRequest, HttpResponse};
use serde::Deserialize;
use serde_json::json;

/// (plan, USD/mes, requests/día, USD por 1M tokens combinado).
const PLANS: &[(&str, f64, i64, f64)] = &[
    ("pro", 29.0, 10_000, 0.50),
    ("business", 199.0, 100_000, 0.30),
];

fn mp_token() -> Option<String> {
    std::env::var("BYEBUT_MP_ACCESS_TOKEN")
        .ok()
        .filter(|t| !t.is_empty())
}

fn currency() -> String {
    std::env::var("BYEBUT_BILLING_CURRENCY").unwrap_or_else(|_| "USD".to_string())
}

fn public_base() -> String {
    std::env::var("BYEBUT_PUBLIC_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .unwrap_or_else(|| "http://localhost:8092".to_string())
        .trim_end_matches('/')
        .to_string()
}

pub async fn plans() -> HttpResponse {
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "currency": currency(),
        "billing_configured": mp_token().is_some(),
        "pricing_unit": "USD por 1M tokens (prompt+completion combinados)",
        "plans": PLANS.iter().map(|(p, price, daily, per_m)| json!({
            "plan": p, "price_usd_month": price, "requests_per_day": daily,
            "usd_per_1m_tokens": per_m,
        })).collect::<Vec<_>>()
    }))
}

#[derive(Debug, Deserialize)]
pub struct CheckoutRequest {
    pub plan: String,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub back_url: Option<String>,
}

pub async fn checkout(body: web::Json<CheckoutRequest>) -> HttpResponse {
    let Some(token) = mp_token() else {
        return HttpResponse::ServiceUnavailable().json(json!({
            "status": "error", "error": "billing_not_configured",
            "message": "BYEBUT_MP_ACCESS_TOKEN no configurado"
        }));
    };
    let Some((_, price, _, _)) = PLANS.iter().find(|(p, _, _, _)| *p == body.plan) else {
        return HttpResponse::BadRequest().json(json!({
            "status": "error", "error": "invalid_plan",
            "valid_plans": PLANS.iter().map(|(p, pr, _, _)| json!({"plan": p, "price_usd": pr})).collect::<Vec<_>>()
        }));
    };
    let price = *price;

    let sub_id = format!("sub_{}", uuid::Uuid::new_v4().simple());
    let api_key = format!("llm_{}", uuid::Uuid::new_v4().simple());
    let cur = currency();
    if !store::create_subscription(
        &sub_id,
        &api_key,
        &body.plan,
        price,
        &cur,
        body.email.as_deref(),
    ) {
        return HttpResponse::InternalServerError()
            .json(json!({"status": "error", "error": "db_unavailable"}));
    }

    let base = public_base();
    let pref_body = json!({
        "items": [{
            "title": format!("ByeBut LLM Engine {} (mensual)", body.plan),
            "quantity": 1, "unit_price": price, "currency_id": cur,
        }],
        "external_reference": sub_id,
        "notification_url": format!("{}/api/v1/billing/webhook", base),
        "back_urls": {
            "success": body.back_url.clone().unwrap_or_else(|| format!("{}/billing/success", base)),
            "failure": format!("{}/billing/failure", base),
            "pending": format!("{}/billing/pending", base),
        },
        "auto_return": "approved",
        "payer": { "email": body.email },
        "statement_descriptor": "BYEBUT LLM",
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    match client
        .post("https://api.mercadopago.com/checkout/preferences")
        .bearer_auth(&token)
        .json(&pref_body)
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => {
            let v: serde_json::Value = r.json().await.unwrap_or_default();
            let pref_id = v
                .get("id")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let init_point = v
                .get("init_point")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            store::set_subscription_preference(&sub_id, &pref_id);
            HttpResponse::Ok().json(json!({
                "status": "ok", "subscription_id": sub_id, "api_key": api_key,
                "plan": body.plan, "price_usd": price, "currency": cur,
                "checkout_url": init_point,
                "note": "La api_key se activa cuando MP confirma el pago (webhook)."
            }))
        }
        Ok(r) => {
            let status = r.status();
            let txt = r.text().await.unwrap_or_default();
            HttpResponse::BadGateway().json(json!({
                "status": "error", "error": "mp_preference_failed",
                "mp_status": status.as_u16(), "mp_body": txt.chars().take(500).collect::<String>()
            }))
        }
        Err(e) => HttpResponse::BadGateway().json(json!({
            "status": "error", "error": "mp_unreachable", "message": e.to_string()
        })),
    }
}

/// Webhook MP — verifica el pago contra la API antes de activar.
pub async fn webhook(req: HttpRequest, body: web::Bytes) -> HttpResponse {
    let Some(token) = mp_token() else {
        return HttpResponse::ServiceUnavailable()
            .json(json!({"status": "error", "error": "billing_not_configured"}));
    };
    let mut payment_id: Option<String> = None;
    if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&body) {
        payment_id = v.pointer("/data/id").and_then(|d| {
            d.as_str()
                .map(String::from)
                .or_else(|| d.as_u64().map(|n| n.to_string()))
        });
    }
    if payment_id.is_none() {
        for pair in req.query_string().split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k == "id" || k == "payment_id" {
                    payment_id = Some(v.to_string());
                }
            }
        }
    }
    let Some(pid) = payment_id else {
        return HttpResponse::Ok().json(json!({"status": "ignored"}));
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let Ok(pr) = client
        .get(format!("https://api.mercadopago.com/v1/payments/{}", pid))
        .bearer_auth(&token)
        .send()
        .await
    else {
        return HttpResponse::BadGateway()
            .json(json!({"status": "error", "error": "mp_verify_failed"}));
    };
    let pay: serde_json::Value = pr.json().await.unwrap_or_default();
    let status = pay.get("status").and_then(|s| s.as_str()).unwrap_or("");
    let external_ref = pay
        .get("external_reference")
        .and_then(|e| e.as_str())
        .unwrap_or("");
    if status != "approved" {
        return HttpResponse::Ok()
            .json(json!({"status": "ok", "payment_status": status, "activated": false}));
    }

    if let Some((sub_id, api_key, _plan)) =
        store::find_subscription(external_ref).or_else(|| store::find_subscription(&pid))
    {
        if let Some((_key, paid_plan)) = store::mark_subscription_paid(&sub_id, &pid) {
            store::upsert_key(&api_key, &paid_plan);
            return HttpResponse::Ok().json(json!({
                "status": "ok", "activated": true, "plan": paid_plan,
                "api_key_prefix": api_key.chars().take(10).collect::<String>()
            }));
        }
    }
    HttpResponse::Ok()
        .json(json!({"status": "ok", "activated": false, "reason": "subscription_not_found"}))
}

/// GET /api/v1/billing/usage-cost?key=... — tokens consumidos hoy/7d y
/// costo estimado según el precio por 1M tokens del plan.
pub async fn usage_cost(req: HttpRequest, state: web::Data<crate::AppState>) -> HttpResponse {
    let auth = crate::api::auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    let today = store::usage_today(&auth.key);
    let history = store::usage_range(&auth.key, 7);
    let total_tokens: i64 = history
        .iter()
        .map(|d| {
            d.get("prompt_tokens").and_then(|v| v.as_i64()).unwrap_or(0)
                + d.get("completion_tokens")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0)
        })
        .sum();
    let per_m = PLANS
        .iter()
        .find(|(p, _, _, _)| *p == auth.plan)
        .map(|(_, _, _, pm)| *pm)
        .unwrap_or(0.5);
    HttpResponse::Ok().json(json!({
        "key": auth.key,
        "plan": auth.plan,
        "today": today,
        "last_7d_tokens": total_tokens,
        "usd_per_1m_tokens": per_m,
        "estimated_cost_7d_usd": (total_tokens as f64 / 1_000_000.0) * per_m,
        "history": history,
    }))
}
