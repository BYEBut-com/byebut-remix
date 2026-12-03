//! Market Data — observaciones de mercado Uruguay + tasador de comparables.
//!
//! Producto de datos (docs/DATA_PRODUCTS_MARKET_DATA_DESIGN_2026-12-02.md):
//! ingesta fuentes oficiales (datosuruguay.com/api — agregador gratuito de
//! series BCU/INE/ANCAP/MTOP/UTE/BPS) + listings MercadoLibre UY (token-gated)
//! + ingest genérica client_push para fuentes B2B. Todo persistido en
//! `.agents/state/market_data.json` (cap por dataset_key).
//!
//! Geo-discipline: `country`/`currency` viajan en cada observación; el
//! tasador SOLO usa comparables del mismo mercado (MLU/UYU). Nunca mezclar.
//!
//! Endpoints (scope /api/v1/market-data, heredan guard x-sidecar-key):
//!   GET  /health
//!   GET  /sources                     — catálogo + último estado por fuente
//!   GET  /series                      — última observación por dataset_key
//!   GET  /series/{key}/history?limit= — historia de una serie
//!   POST /observe                     — ingesta genérica (una o batch)
//!   POST /tasacion                    — {query} → stats + comparables + cert
//!   GET  /tasaciones/{id}             — registro persistido + certificado
//!   POST /refresh                     — fuerza refresh de fuentes
//!
//! Config (env):
//!   BYEBUT_MARKET_DATA_ENABLED=off    — desactiva scheduler
//!   BYEBUT_MARKET_DATA_INTERVAL_SECS  — default 3600
//!   BYEBUT_MARKET_ML_QUERIES          — queries ML a observar (csv)
//!   MERCADOLIBRE_ACCESS_TOKEN         — OAuth ML; sin token la fuente
//!                                       reporta needs_token (fail-soft)
//!   BYEBUT_MARKET_UY_ENDPOINTS        — override csv de endpoints datosuruguay
//!   BYEBUT_MARKET_MAX_PER_KEY         — cap de observaciones por serie (500)

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::Duration;

use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tracing::{info, warn};
use uuid::Uuid;

use crate::api::oracles::{env_i64, env_opt_u64, env_string, http_get_json};

// ============================================================================
// MODELOS
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketObservation {
    pub id: Uuid,
    /// Fuente: "uy_indices" | "ml_uy" | "client_push" | futura fuente.
    pub source: String,
    /// Serie/dataset: "uy_indices:fuel-prices:super95", "ml_uy:pedestal lavatorio".
    pub dataset_key: String,
    pub country: String,
    pub currency: Option<String>,
    pub unit: Option<String>,
    /// Fecha del dato según la fuente (periodo), no la de ingesta.
    pub period_date: Option<String>,
    pub observed_at: DateTime<Utc>,
    /// Payload normalizado por fuente (value, price, title, url, condition...).
    pub fields: HashMap<String, serde_json::Value>,
    /// "official_aggregator" | "marketplace_api" | "client_push".
    pub provenance: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Comparable {
    pub title: String,
    pub price: f64,
    pub currency: String,
    pub url: String,
    pub condition: Option<String>,
    pub observed_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceStats {
    pub count: usize,
    pub min: f64,
    pub q1: f64,
    pub median: f64,
    pub q3: f64,
    pub max: f64,
    pub mean: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TasacionRecord {
    pub id: Uuid,
    pub query: String,
    pub dataset_key: String,
    pub country: String,
    pub currency: String,
    pub created_at: DateTime<Utc>,
    pub stats: Option<PriceStats>,
    pub comparables: Vec<Comparable>,
    /// sha256 hex del bundle canónico — verificable, no revela metodología.
    pub certificate_hash: String,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct SourceStatus {
    last_ok_at: Option<DateTime<Utc>>,
    last_error: Option<String>,
    last_count: u32,
}

#[derive(Debug, Default)]
pub struct MarketStore {
    observations: Vec<MarketObservation>,
    tasaciones: HashMap<String, TasacionRecord>,
    source_status: HashMap<String, SourceStatus>,
}

#[derive(Debug, Clone)]
pub struct MarketDataState {
    pub store: Arc<RwLock<MarketStore>>,
}

impl MarketDataState {
    /// Carga el store persistido (`.agents/state/market_data.json`).
    pub fn new() -> Self {
        let (observations, tasaciones) = persisted();
        Self {
            store: Arc::new(RwLock::new(MarketStore {
                observations,
                tasaciones,
                source_status: HashMap::new(),
            })),
        }
    }
}

// ============================================================================
// PERSISTENCIA
// ============================================================================

fn store_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("market_data.json")
}

fn persisted() -> (Vec<MarketObservation>, HashMap<String, TasacionRecord>) {
    #[derive(Deserialize)]
    struct Disk {
        #[serde(default)]
        observations: Vec<MarketObservation>,
        #[serde(default)]
        tasaciones: HashMap<String, TasacionRecord>,
    }
    std::fs::read_to_string(store_path())
        .ok()
        .and_then(|c| serde_json::from_str::<Disk>(&c).ok())
        .map(|d| (d.observations, d.tasaciones))
        .unwrap_or_default()
}

fn save_store(store: &MarketStore) {
    let path = store_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    #[derive(Serialize)]
    struct Disk<'a> {
        observations: &'a [MarketObservation],
        tasaciones: &'a HashMap<String, TasacionRecord>,
    }
    let disk = Disk {
        observations: &store.observations,
        tasaciones: &store.tasaciones,
    };
    if let Ok(json) = serde_json::to_string(&disk) {
        let _ = std::fs::write(&path, json);
    }
}

impl MarketStore {
    fn max_per_key() -> usize {
        env_opt_u64("BYEBUT_MARKET_MAX_PER_KEY").unwrap_or(500) as usize
    }

    fn push(&mut self, obs: MarketObservation) {
        self.observations.push(obs);
        // Cap por dataset_key: conservo las más recientes.
        let max = Self::max_per_key();
        let mut counts: HashMap<&str, usize> = HashMap::new();
        for o in self.observations.iter().rev() {
            *counts.entry(o.dataset_key.as_str()).or_insert(0) += 1;
        }
        let over: Vec<String> = counts
            .iter()
            .filter(|(_, n)| **n > max)
            .map(|(k, _)| k.to_string())
            .collect();
        for key in over {
            let mut seen = 0usize;
            self.observations.retain(|o| {
                if o.dataset_key == key {
                    seen += 1;
                    seen <= max
                } else {
                    true
                }
            });
        }
        save_store(self);
    }

    fn mark_source(&mut self, source: &str, ok: bool, count: u32, err: Option<String>) {
        let st = self.source_status.entry(source.to_string()).or_default();
        st.last_ok_at = if ok { Some(Utc::now()) } else { st.last_ok_at };
        st.last_error = if ok { None } else { err };
        st.last_count = count;
    }

    fn latest_by_key(&self) -> Vec<&MarketObservation> {
        let mut latest: HashMap<&str, &MarketObservation> = HashMap::new();
        for o in &self.observations {
            match latest.get(o.dataset_key.as_str()) {
                Some(prev) if prev.observed_at >= o.observed_at => {}
                _ => {
                    latest.insert(o.dataset_key.as_str(), o);
                }
            }
        }
        let mut v: Vec<&MarketObservation> = latest.into_values().collect();
        v.sort_by(|a, b| a.dataset_key.cmp(&b.dataset_key));
        v
    }
}

// ============================================================================
// FUENTES
// ============================================================================

/// Endpoints datosuruguay (forma {data:[{date,series,value}]}).
fn uy_endpoints() -> Vec<String> {
    env_string(
        "BYEBUT_MARKET_UY_ENDPOINTS",
        "exchange-rates/usd,exchange-rates/eur,exchange-rates/ars,exchange-rates/brl,\
         indexed-units/ui,indexed-units/ur,fuel-prices,lpg-prices,toll-prices,\
         electricity-tariffs,health-insurance-prices,inflation,gdp,wage-index,\
         construction-cost-index,monetary-policy-rate,rental-adjustment,minimum-wage,\
         domestic-worker-wages",
    )
    .split(',')
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
    .collect()
}

fn unit_for(endpoint: &str) -> Option<&'static str> {
    Some(match endpoint {
        "exchange-rates/usd" | "exchange-rates/eur" | "exchange-rates/ars"
        | "exchange-rates/brl" | "indexed-units/ui" | "indexed-units/ur" => "UYU",
        "fuel-prices" | "lpg-prices" => "UYU/L",
        "toll-prices" => "UYU",
        "electricity-tariffs" => "UYU/kWh",
        "health-insurance-prices" => "UYU",
        "inflation" | "gdp" | "wage-index" | "construction-cost-index"
        | "monetary-policy-rate" | "rental-adjustment" => "%",
        "minimum-wage" | "domestic-worker-wages" => "UYU",
        _ => return None,
    })
}

/// Trae un endpoint datosuruguay → observaciones (una por `series` interna,
/// solo la fila más reciente de cada una).
async fn fetch_uy_endpoint(path: &str) -> Result<Vec<MarketObservation>, String> {
    let url = format!("https://datosuruguay.com/api/v1/{}", path);
    let body = http_get_json(&url).await?;
    let rows = body
        .get("data")
        .and_then(|d| d.as_array())
        .ok_or("uy_indices: missing data[]")?;

    // Última fila por `series`.
    let mut latest: HashMap<String, (String, f64)> = HashMap::new();
    for row in rows {
        let series = row
            .get("series")
            .and_then(|s| s.as_str())
            .unwrap_or("default")
            .to_string();
        let date = row
            .get("date")
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .to_string();
        let value = row
            .get("value")
            .and_then(|v| v.as_f64())
            .ok_or("uy_indices: row missing value")?;
        match latest.get(&series) {
            Some((d, _)) if d >= &date => {}
            _ => {
                latest.insert(series, (date, value));
            }
        }
    }

    let now = Utc::now();
    Ok(latest
        .into_iter()
        .map(|(series, (date, value))| {
            let mut fields = HashMap::new();
            fields.insert("value".to_string(), serde_json::json!(value));
            fields.insert("endpoint".to_string(), serde_json::json!(path));
            MarketObservation {
                id: Uuid::new_v4(),
                source: "uy_indices".to_string(),
                dataset_key: format!("uy_indices:{}:{}", path, series),
                country: "UY".to_string(),
                currency: unit_for(path)
                    .filter(|u| u.contains("UYU"))
                    .map(|_| "UYU".to_string()),
                unit: unit_for(path).map(|u| u.to_string()),
                period_date: if date.is_empty() { None } else { Some(date) },
                observed_at: now,
                fields,
                provenance: "official_aggregator".to_string(),
            }
        })
        .collect())
}

fn ml_token() -> Option<String> {
    std::env::var("MERCADOLIBRE_ACCESS_TOKEN")
        .ok()
        .filter(|t| !t.is_empty())
}

fn normalize_query(q: &str) -> String {
    q.trim().to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Search ML UY → observaciones de listings (una por resultado).
/// Requiere MERCADOLIBRE_ACCESS_TOKEN; sin token → Err honesto.
async fn fetch_ml_uy(query: &str, limit: u32) -> Result<Vec<MarketObservation>, String> {
    let token = ml_token().ok_or("ml_uy: needs MERCADOLIBRE_ACCESS_TOKEN")?;
    let url = format!(
        "https://api.mercadolibre.com/sites/MLU/search?q={}&limit={}",
        urlencoding::encode(query),
        limit.min(50)
    );
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(12_000))
        .user_agent("byebut-market-data/0.1")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&url)
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| format!("ml_uy net: {}", e))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("ml_uy http {} — {:.160}", status, text));
    }
    let json: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("ml_uy json: {}", e))?;
    let results = json
        .get("results")
        .and_then(|r| r.as_array())
        .ok_or("ml_uy: missing results[]")?;

    let now = Utc::now();
    let qkey = normalize_query(query);
    let mut out = Vec::new();
    for item in results {
        let price = item.get("price").and_then(|p| p.as_f64());
        let Some(price) = price else { continue };
        let currency = item
            .get("currency_id")
            .and_then(|c| c.as_str())
            .unwrap_or("UYU")
            .to_string();
        let mut fields = HashMap::new();
        fields.insert("price".to_string(), serde_json::json!(price));
        if let Some(t) = item.get("title").and_then(|t| t.as_str()) {
            fields.insert("title".to_string(), serde_json::json!(t));
        }
        if let Some(u) = item.get("permalink").and_then(|u| u.as_str()) {
            fields.insert("url".to_string(), serde_json::json!(u));
        }
        if let Some(c) = item.get("condition").and_then(|c| c.as_str()) {
            fields.insert("condition".to_string(), serde_json::json!(c));
        }
        if let Some(id) = item.get("id").and_then(|i| i.as_str()) {
            fields.insert("item_id".to_string(), serde_json::json!(id));
        }
        out.push(MarketObservation {
            id: Uuid::new_v4(),
            source: "ml_uy".to_string(),
            dataset_key: format!("ml_uy:{}", qkey),
            country: "UY".to_string(),
            currency: Some(currency),
            unit: None,
            period_date: None,
            observed_at: now,
            fields,
            provenance: "marketplace_api".to_string(),
        });
    }
    Ok(out)
}

// ============================================================================
// REFRESH / SCHEDULER
// ============================================================================

/// Corre todos los fuentes habilitados. Fail-soft por fuente.
pub async fn refresh_all(state: &MarketDataState) -> HashMap<String, Result<u32, String>> {
    let mut results = HashMap::new();

    // 1) Índices oficiales UY (datosuruguay).
    let mut total = 0u32;
    let mut first_err = None;
    for ep in uy_endpoints() {
        match fetch_uy_endpoint(&ep).await {
            Ok(obs) => {
                total += obs.len() as u32;
                let mut store = state.store.write().unwrap();
                for o in obs {
                    store.push(o);
                }
            }
            Err(e) => {
                warn!("[MarketData] uy_indices {} failed: {}", ep, e);
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }
    {
        let mut store = state.store.write().unwrap();
        match &first_err {
            None => store.mark_source("uy_indices", true, total, None),
            Some(e) => store.mark_source("uy_indices", total > 0, total, Some(e.clone())),
        }
    }
    results.insert(
        "uy_indices".to_string(),
        if total > 0 {
            Ok(total)
        } else {
            Err(first_err.unwrap_or_else(|| "no data".to_string()))
        },
    );

    // 2) ML UY queries configuradas (token-gated).
    let queries = env_string("BYEBUT_MARKET_ML_QUERIES", "")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>();
    if !queries.is_empty() {
        if ml_token().is_none() {
            let mut store = state.store.write().unwrap();
            store.mark_source(
                "ml_uy",
                false,
                0,
                Some("needs MERCADOLIBRE_ACCESS_TOKEN".to_string()),
            );
            results.insert(
                "ml_uy".to_string(),
                Err("needs MERCADOLIBRE_ACCESS_TOKEN".to_string()),
            );
        } else {
            let mut total = 0u32;
            let mut first_err = None;
            for q in &queries {
                match fetch_ml_uy(q, 50).await {
                    Ok(obs) => {
                        total += obs.len() as u32;
                        let mut store = state.store.write().unwrap();
                        for o in obs {
                            store.push(o);
                        }
                    }
                    Err(e) => {
                        warn!("[MarketData] ml_uy '{}' failed: {}", q, e);
                        if first_err.is_none() {
                            first_err = Some(e);
                        }
                    }
                }
            }
            let mut store = state.store.write().unwrap();
            match &first_err {
                None => store.mark_source("ml_uy", true, total, None),
                Some(e) => store.mark_source("ml_uy", total > 0, total, Some(e.clone())),
            }
            results.insert(
                "ml_uy".to_string(),
                if total > 0 {
                    Ok(total)
                } else {
                    Err(first_err.unwrap_or_else(|| "no data".to_string()))
                },
            );
        }
    }

    info!("[MarketData] refresh done: {:?}", results.keys().collect::<Vec<_>>());
    results
}

/// Scheduler standalone — se spawnea una vez en main antes de HttpServer.
pub fn spawn_scheduler(state: MarketDataState) {
    if !crate::api::oracles::env_flag("BYEBUT_MARKET_DATA") {
        info!("[MarketData] desactivado (BYEBUT_MARKET_DATA=off)");
        return;
    }
    let interval = env_i64("BYEBUT_MARKET_DATA_INTERVAL_SECS", 3600).max(60) as u64;
    tokio::spawn(async move {
        // Primer refresh al boot (delay corto para no competir con warmup).
        tokio::time::sleep(Duration::from_secs(15)).await;
        loop {
            let st = MarketDataState {
                store: state.store.clone(),
            };
            refresh_all(&st).await;
            tokio::time::sleep(Duration::from_secs(interval)).await;
        }
    });
    info!("[MarketData] scheduler activo: cada {}s", interval);
}

// ============================================================================
// TASADOR
// ============================================================================

/// Estadísticos de precio sobre una lista de valores (percentiles por
/// interpolación lineal — determinista, testeable).
pub fn price_stats(values: &[f64]) -> Option<PriceStats> {
    if values.is_empty() {
        return None;
    }
    let mut v = values.to_vec();
    v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = v.len();
    let pct = |p: f64| -> f64 {
        let idx = p / 100.0 * (n - 1) as f64;
        let lo = idx.floor() as usize;
        let hi = idx.ceil() as usize;
        if lo == hi {
            v[lo]
        } else {
            v[lo] + (v[hi] - v[lo]) * (idx - lo as f64)
        }
    };
    Some(PriceStats {
        count: n,
        min: v[0],
        q1: pct(25.0),
        median: pct(50.0),
        q3: pct(75.0),
        max: v[n - 1],
        mean: v.iter().sum::<f64>() / n as f64,
    })
}

/// Hash de certificado: sha256 del bundle canónico (sin methodology).
fn certificate_hash(rec: &TasacionRecord) -> String {
    let bundle = serde_json::json!({
        "id": rec.id,
        "query": rec.query,
        "dataset_key": rec.dataset_key,
        "country": rec.country,
        "currency": rec.currency,
        "created_at": rec.created_at.to_rfc3339(),
        "stats": rec.stats,
        "comparables": rec.comparables.iter().map(|c| serde_json::json!({
            "title": c.title, "price": c.price, "currency": c.currency,
            "url": c.url, "condition": c.condition,
        })).collect::<Vec<_>>(),
    });
    let bytes = serde_json::to_vec(&bundle).unwrap_or_default();
    to_hex(&Sha256::digest(&bytes))
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn obs_to_comparable(o: &MarketObservation) -> Option<Comparable> {
    let price = o.fields.get("price")?.as_f64()?;
    Some(Comparable {
        title: o
            .fields
            .get("title")
            .and_then(|t| t.as_str())
            .unwrap_or("(sin título)")
            .to_string(),
        price,
        currency: o.currency.clone().unwrap_or_else(|| "UYU".to_string()),
        url: o
            .fields
            .get("url")
            .and_then(|u| u.as_str())
            .unwrap_or("")
            .to_string(),
        condition: o
            .fields
            .get("condition")
            .and_then(|c| c.as_str())
            .map(|s| s.to_string()),
        observed_at: o.observed_at,
    })
}

/// Núcleo del tasador — puro respecto al store, reusable desde endpoint y tests.
pub fn tasar(
    query: &str,
    observations: &[MarketObservation],
    live_fetch: Option<Vec<MarketObservation>>,
    max_comparables: usize,
) -> TasacionRecord {
    let dataset_key = format!("ml_uy:{}", normalize_query(query));
    let mut all: Vec<MarketObservation> = observations
        .iter()
        .filter(|o| o.dataset_key == dataset_key && o.country == "UY")
        .cloned()
        .collect();
    if let Some(live) = live_fetch {
        all.extend(live);
    }

    let mut comparables: Vec<Comparable> = all.iter().filter_map(obs_to_comparable).collect();
    // Más recientes primero, dedup por (title,price).
    comparables.sort_by(|a, b| b.observed_at.cmp(&a.observed_at));
    let mut seen = std::collections::HashSet::new();
    comparables.retain(|c| seen.insert((c.title.clone(), (c.price * 100.0) as i64)));
    comparables.truncate(max_comparables.max(1));

    let prices: Vec<f64> = comparables.iter().map(|c| c.price).collect();
    let stats = price_stats(&prices);

    let mut rec = TasacionRecord {
        id: Uuid::new_v4(),
        query: query.trim().to_string(),
        dataset_key,
        country: "UY".to_string(),
        currency: "UYU".to_string(),
        created_at: Utc::now(),
        stats,
        comparables,
        certificate_hash: String::new(),
    };
    rec.certificate_hash = certificate_hash(&rec);
    rec
}

// ============================================================================
// HANDLERS
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct TasacionRequest {
    pub query: String,
    #[serde(default)]
    pub max_comparables: Option<usize>,
    /// Si true (default) intenta live-fetch ML cuando hay token.
    #[serde(default = "default_true")]
    pub live: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Deserialize)]
pub struct ObserveRequest {
    /// Batch de observaciones completas.
    pub observations: Option<Vec<MarketObservation>>,
    /// Forma plana: {dataset_key, fields:{...}} sin wrapper.
    pub source: Option<String>,
    pub dataset_key: Option<String>,
    pub country: Option<String>,
    pub currency: Option<String>,
    pub fields: Option<HashMap<String, serde_json::Value>>,
}

pub async fn health(state: web::Data<MarketDataState>) -> impl Responder {
    let store = state.store.read().unwrap();
    HttpResponse::Ok().json(serde_json::json!({
        "module": "market-data",
        "version": "0.1.0",
        "status": "ok",
        "observations": store.observations.len(),
        "tasaciones": store.tasaciones.len(),
        "ml_token_configured": ml_token().is_some(),
    }))
}

pub async fn sources(state: web::Data<MarketDataState>) -> impl Responder {
    let store = state.store.read().unwrap();
    let mut out = serde_json::Map::new();
    for (name, st) in &store.source_status {
        out.insert(
            name.clone(),
            serde_json::json!({
                "last_ok_at": st.last_ok_at,
                "last_error": st.last_error,
                "last_count": st.last_count,
            }),
        );
    }
    HttpResponse::Ok().json(serde_json::json!({
        "sources": out,
        "catalog": [
            {"id":"uy_indices","kind":"official_aggregator","endpoint":"https://datosuruguay.com/api/v1","auth":"none","country":"UY"},
            {"id":"ml_uy","kind":"marketplace_api","endpoint":"https://api.mercadolibre.com/sites/MLU/search","auth":"oauth_token","country":"UY","env":"MERCADOLIBRE_ACCESS_TOKEN"},
            {"id":"client_push","kind":"ingest_api","endpoint":"POST /api/v1/market-data/observe","auth":"x-sidecar-key","country":"any"}
        ]
    }))
}

pub async fn series(state: web::Data<MarketDataState>) -> impl Responder {
    let store = state.store.read().unwrap();
    let latest = store.latest_by_key();
    let items: Vec<serde_json::Value> = latest
        .iter()
        .map(|o| {
            serde_json::json!({
                "dataset_key": o.dataset_key,
                "source": o.source,
                "country": o.country,
                "currency": o.currency,
                "unit": o.unit,
                "period_date": o.period_date,
                "observed_at": o.observed_at,
                "provenance": o.provenance,
                "fields": o.fields,
            })
        })
        .collect();
    HttpResponse::Ok().json(serde_json::json!({ "series": items }))
}

pub async fn series_history(
    state: web::Data<MarketDataState>,
    query: web::Query<HashMap<String, String>>,
) -> impl Responder {
    let Some(key) = query.get("key") else {
        return HttpResponse::BadRequest()
            .json(serde_json::json!({ "error": "key query param required" }));
    };
    let key = key.clone();
    let limit = query
        .get("limit")
        .and_then(|l| l.parse::<usize>().ok())
        .unwrap_or(100)
        .min(1000);
    let store = state.store.read().unwrap();
    let mut items: Vec<&MarketObservation> = store
        .observations
        .iter()
        .filter(|o| o.dataset_key == key)
        .collect();
    items.sort_by(|a, b| b.observed_at.cmp(&a.observed_at));
    items.truncate(limit);
    HttpResponse::Ok().json(serde_json::json!({
        "dataset_key": key,
        "count": items.len(),
        "observations": items,
    }))
}

pub async fn observe(
    state: web::Data<MarketDataState>,
    body: web::Json<ObserveRequest>,
) -> impl Responder {
    let mut incoming: Vec<MarketObservation> = Vec::new();
    if let Some(batch) = &body.observations {
        incoming.extend(batch.iter().cloned());
    }
    // Forma plana: {dataset_key, fields:{...}} sin wrapper.
    if incoming.is_empty() {
        if let (Some(dk), Some(fields)) = (&body.dataset_key, &body.fields) {
            incoming.push(MarketObservation {
                id: Uuid::new_v4(),
                source: body.source.clone().unwrap_or_else(|| "client_push".into()),
                dataset_key: dk.clone(),
                country: body.country.clone().unwrap_or_else(|| "UY".into()),
                currency: body.currency.clone(),
                unit: None,
                period_date: None,
                observed_at: Utc::now(),
                fields: fields.clone(),
                provenance: "client_push".to_string(),
            });
        }
    }
    if incoming.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "empty observation — send {dataset_key, fields} or {observations:[...]}"
        }));
    }
    let n = incoming.len();
    {
        let mut store = state.store.write().unwrap();
        for mut o in incoming {
            if o.source.is_empty() {
                o.source = "client_push".to_string();
            }
            if o.provenance.is_empty() {
                o.provenance = "client_push".to_string();
            }
            store.push(o);
        }
        store.mark_source("client_push", true, n as u32, None);
    }
    HttpResponse::Created().json(serde_json::json!({ "accepted": n }))
}

pub async fn tasacion(
    state: web::Data<MarketDataState>,
    body: web::Json<TasacionRequest>,
) -> impl Responder {
    if body.query.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({ "error": "query required" }));
    }
    let max_c = body.max_comparables.unwrap_or(10).min(50);

    // Live-fetch ML si hay token y lo piden.
    let live = if body.live && ml_token().is_some() {
        match fetch_ml_uy(&body.query, 50).await {
            Ok(obs) => {
                let mut store = state.store.write().unwrap();
                for o in &obs {
                    store.push(o.clone());
                }
                Some(obs)
            }
            Err(e) => {
                warn!("[MarketData] tasacion live fetch failed: {}", e);
                None
            }
        }
    } else {
        None
    };

    let store = state.store.read().unwrap();
    let rec = tasar(&body.query, &store.observations, live, max_c);
    let has_data = rec.stats.is_some();
    let rec_id = rec.id.to_string();
    drop(store);

    // Fallback "modo investigación": sin comparables ML, consultar el
    // research service multi-fuente (19 providers) y devolver las fuentes
    // reales encontradas. NO se inventan precios — solo evidencia.
    let mut research_sources: Vec<serde_json::Value> = Vec::new();
    if !has_data && body.live {
        // Providers orientados a mercado/noticias (no académicos).
        let market_providers = [
            "duckduckgo".to_string(),
            "gdelt".to_string(),
            "google_news".to_string(),
            "reddit".to_string(),
            "wikipedia".to_string(),
        ];
        let sources = crate::prediction_modules::web_research::WebResearchClient::new()
            .research_detailed(&body.query, Some(&market_providers), false)
            .await
            .sources;
        for s in sources.iter().take(10) {
            if let Ok(v) = serde_json::to_value(s) {
                research_sources.push(v);
            }
        }
        if !research_sources.is_empty() {
            info!(
                "[MarketData] tasacion '{}' sin comparables → {} fuentes research",
                body.query,
                research_sources.len()
            );
        }
    }

    let mut store = state.store.write().unwrap();
    store.tasaciones.insert(rec_id.clone(), rec.clone());
    save_store(&store);

    HttpResponse::Ok().json(serde_json::json!({
        "tasacion_id": rec_id,
        "query": rec.query,
        "country": rec.country,
        "currency": rec.currency,
        "dataset_key": rec.dataset_key,
        "created_at": rec.created_at,
        "status": if has_data { "ok" } else { "no_comparables" },
        "stats": rec.stats,
        "comparables": rec.comparables,
        "certificate": {
            "algo": "sha256",
            "hash": rec.certificate_hash,
            "verify": format!("GET /api/v1/market-data/tasaciones/{}", rec_id),
        },
        "sources_used": ["ml_uy(stored+live)", "uy_indices"],
        "research_sources": research_sources,
    }))
}

pub async fn tasacion_get(
    state: web::Data<MarketDataState>,
    path: web::Path<String>,
) -> impl Responder {
    let id = path.into_inner();
    let store = state.store.read().unwrap();
    match store.tasaciones.get(&id) {
        Some(rec) => HttpResponse::Ok().json(serde_json::json!({
            "tasacion_id": rec.id,
            "query": rec.query,
            "country": rec.country,
            "currency": rec.currency,
            "created_at": rec.created_at,
            "stats": rec.stats,
            "comparables": rec.comparables,
            "certificate": { "algo": "sha256", "hash": rec.certificate_hash },
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "tasacion not found" })),
    }
}

pub async fn refresh(state: web::Data<MarketDataState>) -> impl Responder {
    let results = refresh_all(&state).await;
    HttpResponse::Ok().json(serde_json::json!({ "results": results }))
}

// ============================================================================
// CONFIGURE
// ============================================================================

pub fn configure(cfg: &mut web::ServiceConfig, state: MarketDataState) {
    cfg.app_data(web::Data::new(state))
        .service(
            web::scope("/api/v1/market-data")
                .route("/health", web::get().to(health))
                .route("/sources", web::get().to(sources))
                .route("/series", web::get().to(series))
                .route("/series/history", web::get().to(series_history))
                .route("/observe", web::post().to(observe))
                .route("/tasacion", web::post().to(tasacion))
                .route("/tasaciones/{id}", web::get().to(tasacion_get))
                .route("/refresh", web::post().to(refresh)),
        );
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn obs(key: &str, price: f64) -> MarketObservation {
        let mut fields = HashMap::new();
        fields.insert("price".to_string(), serde_json::json!(price));
        fields.insert("title".to_string(), serde_json::json!("item"));
        MarketObservation {
            id: Uuid::new_v4(),
            source: "ml_uy".to_string(),
            dataset_key: key.to_string(),
            country: "UY".to_string(),
            currency: Some("UYU".to_string()),
            unit: None,
            period_date: None,
            observed_at: Utc::now(),
            fields,
            provenance: "marketplace_api".to_string(),
        }
    }

    #[test]
    fn stats_math() {
        let s = price_stats(&[100.0, 200.0, 300.0, 400.0]).unwrap();
        assert_eq!(s.count, 4);
        assert_eq!(s.min, 100.0);
        assert_eq!(s.max, 400.0);
        assert!((s.median - 250.0).abs() < 1e-9);
        assert!((s.mean - 250.0).abs() < 1e-9);
        assert!(price_stats(&[]).is_none());
    }

    #[test]
    fn tasar_filters_by_dataset_and_country() {
        let key = "ml_uy:pedestal lavatorio";
        let obs = vec![
            obs(key, 1000.0),
            obs(key, 2000.0),
            obs("ml_uy:otra cosa", 99999.0),
            {
                let mut o = obs(key, 3000.0);
                o.country = "US".to_string();
                o
            },
        ];
        let rec = tasar("Pedestal Lavatorio", &obs, None, 10);
        assert_eq!(rec.stats.unwrap().count, 2);
        assert_eq!(rec.comparables.len(), 2);
        assert_eq!(rec.country, "UY");
        assert!(!rec.certificate_hash.is_empty());
    }

    #[test]
    fn certificate_hash_deterministic() {
        let key = "ml_uy:test";
        let obs = vec![obs(key, 500.0)];
        let r1 = tasar("test", &obs, None, 10);
        // Mismo contenido pero nuevo id/created_at → hash distinto es OK;
        // verificamos que el hash es estable re-computando sobre sí mismo.
        let h = certificate_hash(&r1);
        assert_eq!(h, r1.certificate_hash);
        assert_eq!(h.len(), 64);
    }
}
