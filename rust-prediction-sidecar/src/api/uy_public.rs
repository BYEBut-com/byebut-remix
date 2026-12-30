//! Endpoint público de indicadores económicos de Uruguay.
//!
//! GET /api/v1/uy/indicators — último valor por serie de IPC, mercado
//! laboral, TPM y PIB (fuente: datosuruguay.com, CC-BY-4.0) más
//! cotizaciones BCU (USD/EUR/BRL). Read-only, datos públicos — exento
//! del guard SIDECAR_API_KEY (ver main.rs). Cache en memoria 15 min.

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use actix_web::{web, HttpResponse, Responder};
use serde_json::{json, Value};

use crate::api::oracles::{bcu_uyu, uy_indicators};

const CACHE_TTL: Duration = Duration::from_secs(900);

struct IndicatorsCache(Mutex<Option<(Instant, Value)>>);

fn cache() -> &'static IndicatorsCache {
    static CACHE: OnceLock<IndicatorsCache> = OnceLock::new();
    CACHE.get_or_init(|| IndicatorsCache(Mutex::new(None)))
}

fn series_map(
    rates: HashMap<String, uy_indicators::SeriesPoint>,
) -> serde_json::Map<String, Value> {
    rates
        .into_iter()
        .map(|(k, p)| {
            (
                k,
                json!({
                    "value": p.value,
                    "date": p.date,
                    "last_updated": p.last_updated,
                }),
            )
        })
        .collect()
}

async fn build_payload() -> (Value, Vec<String>) {
    let mut indicators = serde_json::Map::new();
    let mut errors: Vec<String> = Vec::new();

    for (key, path) in [
        ("inflation", "inflation"),
        ("labor", "labor-statistics"),
        ("tpm", "monetary-policy-rate"),
        ("gdp", "gdp"),
    ] {
        match uy_indicators::fetch_latest_series(path).await {
            Ok(rates) => {
                indicators.insert(
                    key.to_string(),
                    Value::Object(series_map(rates).into_iter().collect()),
                );
            }
            Err(e) => {
                errors.push(format!("{key}: {e}"));
            }
        }
    }

    match bcu_uyu::fetch_rates().await {
        Ok(rates) => {
            let fx: HashMap<String, Value> = rates
                .into_iter()
                .map(|(k, (rate, last_updated))| {
                    (k, json!({ "rate": rate, "last_updated": last_updated }))
                })
                .collect();
            indicators.insert("fx".to_string(), Value::Object(fx.into_iter().collect()));
        }
        Err(e) => errors.push(format!("fx: {e}")),
    }

    let payload = json!({
        "generated_at": chrono::Utc::now().to_rfc3339(),
        "cache_ttl_secs": CACHE_TTL.as_secs(),
        "source": "https://datosuruguay.com/api/v1/",
        "indicators": Value::Object(indicators),
        "errors": errors,
    });
    let err_list: Vec<String> = payload
        .get("errors")
        .and_then(|e| e.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    (payload, err_list)
}

async fn get_indicators() -> impl Responder {
    {
        let guard = cache().0.lock().unwrap();
        if let Some((ts, payload)) = guard.as_ref() {
            if ts.elapsed() < CACHE_TTL {
                return HttpResponse::Ok().json(payload.clone());
            }
        }
    }
    let (payload, _errors) = build_payload().await;
    if let Ok(mut guard) = cache().0.lock() {
        *guard = Some((Instant::now(), payload.clone()));
    }
    HttpResponse::Ok().json(payload)
}

pub fn configure_uy_public(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/uy")
            .route("/indicators", web::get().to(get_indicators)),
    );
}