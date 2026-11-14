//! Billing FACtCHEC — checkout con Mercado Pago + webhook de activación.
//!
//! Flujo:
//!   POST /api/v1/factcheck/billing/checkout {plan, email?}
//!     → crea suscripción pendiente + key dedicada en SQLite
//!     → crea preferencia en MP (POST /checkout/preferences)
//!     → devuelve {checkout_url, api_key, subscription_id}
//!   El cliente paga en MP → MP llama
//!     POST /api/v1/factcheck/billing/webhook
//!     → consultamos /v1/payments/{id} → si approved →
//!       mark_subscription_paid + upsert_key(api_key, plan) → la key
//!       queda activa con el plan pago en caliente.
//!
//! Env:
//!   BYEBUT_MP_ACCESS_TOKEN   — Access Token de MP (prod o test).
//!   BYEBUT_BILLING_CURRENCY  — default "USD".
//!   BYEBUT_PUBLIC_URL        — para notification_url/back_urls.
//!
//! Sin token → checkout responde 503 (billing no configurado, honesto).

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use serde::Deserialize;

use super::factcheck_store;

const PLANS: &[(&str, f64, u64)] = &[
    // (plan, precio USD/mes, requests/día)
    ("pro", 49.0, 1000),
    ("business", 299.0, 10_000),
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
        .unwrap_or_else(|| "http://localhost:8087".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn plan_price(plan: &str) -> Option<f64> {
    PLANS.iter().find(|(p, _, _)| *p == plan).map(|(_, price, _)| *price)
}

#[derive(Debug, Deserialize)]
pub struct CheckoutRequest {
    /// "pro" | "business".
    pub plan: String,
    /// Email del pagador (opcional, prellena MP).
    #[serde(default)]
    pub email: Option<String>,
    /// URL de retorno alternativa (default: back a TU_HOST).
    #[serde(default)]
    pub back_url: Option<String>,
}

async fn billing_checkout(body: web::Json<CheckoutRequest>) -> impl Responder {
    let Some(token) = mp_token() else {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "status": "error",
            "error": "billing_not_configured",
            "message": "BYEBUT_MP_ACCESS_TOKEN no configurado en el servidor"
        }));
    };
    let Some(price) = plan_price(&body.plan) else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "error": "invalid_plan",
            "valid_plans": PLANS.iter().map(|(p, pr, _)| serde_json::json!({"plan": p, "price_usd": pr})).collect::<Vec<_>>()
        }));
    };

    // Key dedicada para esta suscripción (se activa al confirmar el pago).
    let sub_id = format!("sub_{}", uuid::Uuid::new_v4().simple());
    let api_key = format!("fc_{}", uuid::Uuid::new_v4().simple());
    let cur = currency();
    if !factcheck_store::create_subscription(
        &sub_id,
        &api_key,
        &body.plan,
        price,
        &cur,
        body.email.as_deref(),
    ) {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error", "error": "db_unavailable"
        }));
    }

    let base = public_base();
    let back = body
        .back_url
        .clone()
        .unwrap_or_else(|| format!("{}/factcheck/billing/success", base));
    let pref_body = serde_json::json!({
        "items": [{
            "title": format!("ByeBut FactCheck {} (mensual)", body.plan),
            "quantity": 1,
            "unit_price": price,
            "currency_id": cur,
        }],
        "external_reference": sub_id,
        "notification_url": format!("{}/api/v1/factcheck/billing/webhook", base),
        "back_urls": {
            "success": back,
            "failure": format!("{}/factcheck/billing/failure", base),
            "pending": format!("{}/factcheck/billing/pending", base),
        },
        "auto_return": "approved",
        "payer": { "email": body.email },
        "statement_descriptor": "BYEBUT FACTCHECK",
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let resp = client
        .post("https://api.mercadopago.com/checkout/preferences")
        .bearer_auth(&token)
        .json(&pref_body)
        .send()
        .await;

    match resp {
        Ok(r) if r.status().is_success() => {
            let json: serde_json::Value = r.json().await.unwrap_or_default();
            let pref_id = json
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let init_point = json
                .get("init_point")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            factcheck_store::set_subscription_preference(&sub_id, &pref_id);
            HttpResponse::Ok().json(serde_json::json!({
                "status": "ok",
                "subscription_id": sub_id,
                "api_key": api_key,
                "plan": body.plan,
                "price_usd": price,
                "currency": cur,
                "checkout_url": init_point,
                "note": "La api_key se activa cuando MP confirma el pago (webhook). Guárdala — es tu credencial."
            }))
        }
        Ok(r) => {
            let status = r.status();
            let body_txt = r.text().await.unwrap_or_default();
            HttpResponse::BadGateway().json(serde_json::json!({
                "status": "error",
                "error": "mp_preference_failed",
                "mp_status": status.as_u16(),
                "mp_body": body_txt.chars().take(500).collect::<String>()
            }))
        }
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error",
            "error": "mp_unreachable",
            "message": e.to_string()
        })),
    }
}

/// Webhook de Mercado Pago. MP notifica {"type":"payment","data":{"id":"..."}}
/// (o el formato legacy ?topic=payment&id=...). Verificamos el pago contra
/// la API de MP antes de activar — nunca confiamos en el payload solo.
async fn billing_webhook(req: HttpRequest, body: web::Bytes) -> impl Responder {
    let Some(token) = mp_token() else {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "status": "error", "error": "billing_not_configured"
        }));
    };

    // Extraer payment id del body JSON o query string.
    let mut payment_id: Option<String> = None;
    if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&body) {
        if v.get("type").and_then(|t| t.as_str()) == Some("payment") {
            payment_id = v
                .pointer("/data/id")
                .and_then(|d| d.as_str().map(String::from).or_else(|| d.as_u64().map(|n| n.to_string())));
        }
        // Formato alternativo: {"action":"payment.updated","data":{"id":...}}
        if payment_id.is_none() {
            payment_id = v
                .pointer("/data/id")
                .and_then(|d| d.as_str().map(String::from).or_else(|| d.as_u64().map(|n| n.to_string())));
        }
    }
    if payment_id.is_none() {
        let qs = req.query_string();
        for pair in qs.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k == "id" || k == "payment_id" {
                    payment_id = Some(v.to_string());
                }
            }
        }
    }
    let Some(pid) = payment_id else {
        // Notificación no-payment (merchant_order, etc.) → ack y listo.
        return HttpResponse::Ok().json(serde_json::json!({"status": "ignored"}));
    };

    // Verificar el pago contra la API de MP (fuente de verdad).
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let pay_resp = client
        .get(format!("https://api.mercadopago.com/v1/payments/{}", pid))
        .bearer_auth(&token)
        .send()
        .await;
    let Ok(pr) = pay_resp else {
        return HttpResponse::BadGateway().json(serde_json::json!({
            "status": "error", "error": "mp_verify_failed"
        }));
    };
    let pay: serde_json::Value = pr.json().await.unwrap_or_default();
    let status = pay.get("status").and_then(|s| s.as_str()).unwrap_or("");
    let external_ref = pay
        .get("external_reference")
        .and_then(|e| e.as_str())
        .unwrap_or("");

    if status != "approved" {
        return HttpResponse::Ok().json(serde_json::json!({
            "status": "ok", "payment_status": status, "activated": false
        }));
    }

    // external_reference = subscription id (lo pusimos en la preferencia).
    if let Some((sub_id, api_key, plan)) = factcheck_store::find_subscription_by_mp(external_ref)
        .or_else(|| factcheck_store::find_subscription_by_mp(&pid))
    {
        if let Some((_key, paid_plan)) = factcheck_store::mark_subscription_paid(&sub_id, &pid) {
            factcheck_store::upsert_key(&api_key, &paid_plan);
            return HttpResponse::Ok().json(serde_json::json!({
                "status": "ok",
                "activated": true,
                "plan": paid_plan,
                "api_key_prefix": api_key.chars().take(10).collect::<String>()
            }));
        }
        let _ = (api_key, plan); // silence unused in fallback path
    }
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok", "activated": false, "reason": "subscription_not_found"
    }))
}

/// GET /billing/plans — precios públicos (para landing/docs).
async fn billing_plans() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "currency": currency(),
        "billing_configured": mp_token().is_some(),
        "plans": PLANS.iter().map(|(p, price, daily)| serde_json::json!({
            "plan": p,
            "price": price,
            "currency": currency(),
            "requests_per_day": daily,
        })).collect::<Vec<_>>()
    }))
}

pub fn configure_factcheck_billing(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/api/v1/factcheck/billing/checkout",
        web::post().to(billing_checkout),
    )
    .route(
        "/api/v1/factcheck/billing/webhook",
        web::post().to(billing_webhook),
    )
    .route("/api/v1/factcheck/billing/plans", web::get().to(billing_plans));
}
