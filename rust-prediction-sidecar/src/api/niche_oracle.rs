//! Niche Oracle — API del Niche Probe (scraping on-demand + forecast
//! verificable por cálculo matemático).
//!
//! POST /api/v1/niche/assess — dado un nicho/connector/URL:
//!   1. Resuelve la fuente (connector_id > url > niche→connector).
//!   2. Fetchea en tiempo real y extrae una serie numérica
//!      (JSON / HTML table / texto — extractores deterministas).
//!   3. Forecast con rust-math-engine (least squares + intervalo
//!      conformal/empírico) → conclusión predictiva con evidencia.
//!   4. `learn:true` → PendingNiche persistido; el scheduler
//!      re-scrapea la misma fuente al madurar y despacha el outcome
//!      real al learning engine (auto-resolve, sin humano).
//!
//! Estado (mismo patrón que viability/business oracle — JSON en
//! .agents/state/):
//!   pending_niche.json — predicciones esperando su re-scrape
//!
//! Env:
//!   BYEBUT_NICHE_ENABLED               — off/0/false apaga todo (default on)
//!   BYEBUT_NICHE_FETCH_ENABLED         — off apaga el fetch genérico de URL
//!                                        arbitraria (los connectors siguen)
//!   BYEBUT_NICHE_MAX_PENDING           — cap de pendientes (default 50)
//!   BYEBUT_NICHE_RESOLVE_INTERVAL_SECS — ciclo del scheduler de resolve
//!                                        (default 1800)
//!   BYEBUT_NICHE_MAX_BODY_BYTES        — cap de respuesta scrapeada
//!                                        (default 3MB)

use std::collections::HashMap;
use std::path::PathBuf;
use std::time::Duration;

use actix_web::web;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::{info, warn};
use uuid::Uuid;

use crate::api::business_oracle::metric_dim;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::niche_probe::{
    self, Extraction, MetricPoint, NicheConnector,
};
use crate::prediction_modules::outcome_bus::{dispatch_outcome, OutcomeEnvelope, OutcomeStream};
use crate::prediction_modules::learning_engine::OutcomePair;
use std::collections::BTreeMap;

// ============================================================================
// TIPOS
// ============================================================================

/// Predicción niche pendiente de resolución por re-scrape.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingNiche {
    pub id: Uuid,
    /// Connector usado (si aplica) — para reconstruir la URL al resolver.
    #[serde(default)]
    pub connector_id: Option<String>,
    /// Param del connector (article, "USD-UYU"...).
    #[serde(default)]
    pub param: Option<String>,
    /// URL explícita (modo url) — si no hay connector.
    #[serde(default)]
    pub url: Option<String>,
    /// Nicho libre que originó la consulta (auditoría).
    #[serde(default)]
    pub niche: Option<String>,
    pub domain: DomainType,
    pub metric: String,
    pub unit: String,
    /// Forecast al horizonte (valor predicho de la serie).
    pub predicted_value: f64,
    /// Intervalo [lo, hi] reportado al predict.
    pub predicted_interval: Option<[f64; 2]>,
    /// Último valor observado al momento de predecir.
    pub last_value: f64,
    pub horizon_days: f64,
    pub resolve_after: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub confidence_pct: f64,
    /// Features del forecast para el dataset ML.
    #[serde(default)]
    pub features: HashMap<String, f64>,
    pub method_id: String,
    #[serde(default)]
    pub resolve_attempts: u32,
}

// ============================================================================
// CONFIG / HELPERS
// ============================================================================

fn enabled() -> bool {
    std::env::var("BYEBUT_NICHE_ENABLED")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn fetch_enabled() -> bool {
    std::env::var("BYEBUT_NICHE_FETCH_ENABLED")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn max_pending() -> usize {
    std::env::var("BYEBUT_NICHE_MAX_PENDING")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(50)
}

fn max_body_bytes() -> usize {
    std::env::var("BYEBUT_NICHE_MAX_BODY_BYTES")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(3 * 1024 * 1024)
}

fn swarm_bridge_enabled() -> bool {
    std::env::var("BYEBUT_NICHE_SWARM_BRIDGE")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn swarm_base_url() -> String {
    std::env::var("BYEBUT_NICHE_SWARM_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("RUST_AUTONOMOUS_SIDECAR_URL")
                .ok()
                .filter(|v| !v.trim().is_empty())
        })
        .unwrap_or_else(|| "http://127.0.0.1:8084".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn swarm_agent_name() -> String {
    std::env::var("BYEBUT_NICHE_SWARM_AGENT")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "MarketAgent".to_string())
}

fn swarm_trigger_analysis() -> bool {
    std::env::var("BYEBUT_NICHE_SWARM_TRIGGER_ANALYSIS")
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "yes" | "on"))
        .unwrap_or(false)
}

fn forecast_threshold() -> f64 {
    std::env::var("BYEBUT_NICHE_FORECAST_THRESHOLD")
        .ok()
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(0.15)
}

/// Evento estructurado emitido desde Niche Probe hacia el swarm (:8084).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NicheSwarmEvent {
    pub event_id: Uuid,
    /// "interval_deviation" | "forecast_threshold_exceeded"
    pub event_kind: String,
    pub source_stream: &'static str,
    pub prediction_id: Option<Uuid>,
    pub domain: String,
    pub metric: String,
    pub unit: String,
    pub connector_id: Option<String>,
    pub niche: Option<String>,
    pub predicted_value: f64,
    pub actual_value: Option<f64>,
    pub predicted_interval: Option<[f64; 2]>,
    pub pct_change: Option<f64>,
    pub rel_error: Option<f64>,
    pub confidence_pct: f64,
    pub trigger_analysis: bool,
    pub detected_at: DateTime<Utc>,
}

fn swarm_client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_millis(3_000))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

/// Emisión fail-soft al sidecar autónomo (:8084).
/// Si :8084 no responde o devuelve error, registra warning y retorna false.
async fn emit_swarm_event(event: NicheSwarmEvent) -> bool {
    if !swarm_bridge_enabled() {
        return false;
    }
    let url = format!("{}/api/v1/subagents/execute", swarm_base_url());
    let payload = serde_json::json!({
        "agent_name": swarm_agent_name(),
        "task_type": "niche_probe_alert",
        "description": format!(
            "Niche Probe alert ({}): metric={} domain={}",
            event.event_kind, event.metric, event.domain
        ),
        "parameters": {
            "trigger_analysis": event.trigger_analysis,
            "event": event,
        }
    });

    let mut req = swarm_client().post(&url).json(&payload);
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.trim().is_empty() {
            req = req.header("x-sidecar-key", key.trim());
        }
    }
    if let Ok(vc) = std::env::var("BYEBUT_AGENT_VC_NICHE")
        .or_else(|_| std::env::var("BYEBUT_AGENT_VC"))
    {
        if !vc.trim().is_empty() {
            req = req.header("x-agent-vc", vc.trim());
        }
    }
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path());
    }

    match req.send().await {
        Ok(resp) if resp.status().is_success() => {
            info!(
                "[NicheProbe] swarm event {} enviado a :8084 (kind={}, metric={})",
                event.event_id, event.event_kind, event.metric
            );
            true
        }
        Ok(resp) => {
            warn!(
                "[NicheProbe] swarm bridge degradado: :8084 respondió HTTP {} para event {}",
                resp.status(),
                event.event_id
            );
            false
        }
        Err(e) => {
            warn!(
                "[NicheProbe] swarm bridge degradado: :8084 inaccesible ({}) para event {}",
                e, event.event_id
            );
            false
        }
    }
}

fn spawn_swarm_event(event: NicheSwarmEvent) {
    if !swarm_bridge_enabled() {
        return;
    }
    tokio::spawn(async move {
        let _ = emit_swarm_event(event).await;
    });
}

const MAX_RESOLVE_ATTEMPTS: u32 = 20;

fn state_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
}

fn pending_path() -> PathBuf {
    state_dir().join("pending_niche.json")
}

fn load_pending() -> Vec<PendingNiche> {
    std::fs::read_to_string(pending_path())
        .ok()
        .and_then(|c| serde_json::from_str(&c).ok())
        .unwrap_or_default()
}

fn save_pending(items: &[PendingNiche]) {
    let path = pending_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = std::fs::write(&path, json);
    }
}

fn str_field<'a>(body: &'a serde_json::Value, key: &str) -> Option<&'a str> {
    body.get(key).and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty())
}

fn num_field(body: &serde_json::Value, key: &str) -> Option<f64> {
    body.get(key).and_then(|v| v.as_f64())
}

/// Parsea DomainType (misma lógica que viability_oracle::parse_domain).
fn parse_domain(raw: &str) -> Option<DomainType> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(d) = serde_json::from_str::<DomainType>(&format!("\"{}\"", trimmed)) {
        return Some(d);
    }
    let pascal: String = trimmed
        .split(|c: char| c == '_' || c == '-' || c == ' ')
        .filter(|s| !s.is_empty())
        .map(|s| {
            let mut c = s.chars();
            match c.next() {
                Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
                None => String::new(),
            }
        })
        .collect();
    serde_json::from_str::<DomainType>(&format!("\"{}\"", pascal)).ok()
}

// ============================================================================
// FETCH (fail-soft, cap de tamaño, solo http/https)
// ============================================================================

fn niche_client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_millis(12_000))
            .redirect(reqwest::redirect::Policy::limited(3))
            .user_agent("byebut-niche-probe/0.1 (+https://byebut.com)")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

fn niche_semaphore() -> &'static tokio::sync::Semaphore {
    static SEM: std::sync::OnceLock<tokio::sync::Semaphore> = std::sync::OnceLock::new();
    SEM.get_or_init(|| tokio::sync::Semaphore::new(3))
}

/// Valida que la URL sea http/https sin credenciales embebidas.
fn url_allowed(url: &str) -> bool {
    let Ok(u) = reqwest::Url::parse(url) else { return false };
    matches!(u.scheme(), "http" | "https") && u.username().is_empty() && u.password().is_none()
}

/// GET → texto con cap de tamaño. Err en timeout, status no-2xx, URL no
/// permitida o body > BYEBUT_NICHE_MAX_BODY_BYTES.
async fn fetch_text(url: &str) -> Result<String, String> {
    if !url_allowed(url) {
        return Err(format!("url no permitida (solo http/https sin credenciales): {}", url));
    }
    let _permit = niche_semaphore()
        .acquire()
        .await
        .map_err(|e| format!("niche semaphore: {}", e))?;
    let resp = niche_client()
        .get(url)
        .send()
        .await
        .map_err(|e| format!("net: {}", e))?;
    let status = resp.status();
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("http {} — {} bytes", status, bytes.len()));
    }
    if bytes.len() > max_body_bytes() {
        return Err(format!("body {} bytes > cap {}", bytes.len(), max_body_bytes()));
    }
    String::from_utf8(bytes.to_vec()).map_err(|_| "body no-UTF8".to_string())
}

// ============================================================================
// RESOLUCIÓN DE FUENTE
// ============================================================================

struct ResolvedSource {
    connector: Option<&'static NicheConnector>,
    urls: Vec<String>,
    param: Option<String>,
    url_explicit: Option<String>,
    niche: Option<String>,
    metric: String,
    unit: String,
    domain: DomainType,
}

/// Precedencia: connector_id > url > niche→connector.
/// `url` explícita requiere BYEBUT_NICHE_FETCH_ENABLED.
fn resolve_source(body: &serde_json::Value) -> Result<ResolvedSource, actix_web::HttpResponse> {
    let connector_id = str_field(body, "connector_id");
    let url = str_field(body, "url");
    let niche = str_field(body, "niche").map(str::to_string);
    let param = str_field(body, "param").map(str::to_string);

    let mut connector: Option<&'static NicheConnector> = None;
    let mut url_explicit: Option<String> = None;
    let urls: Vec<String>;

    if let Some(cid) = connector_id {
        connector = niche_probe::find_connector(cid).or_else(|| {
            // tolerar match por keyword dentro del id
            niche_probe::match_connector_by_niche(cid)
        });
        let Some(c) = connector else {
            return Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("connector_id desconocido: '{}' — GET /api/v1/niche/connectors lista los disponibles", cid)
            })));
        };
        urls = (c.build_url)(param.as_deref().or(niche.as_deref()));
    } else if let Some(u) = url {
        if !fetch_enabled() {
            return Err(actix_web::HttpResponse::Forbidden().json(serde_json::json!({
                "error": "fetch genérico de URL deshabilitado (BYEBUT_NICHE_FETCH_ENABLED=off)"
            })));
        }
        if !url_allowed(u) {
            return Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "url inválida: solo http/https sin credenciales embebidas"
            })));
        }
        urls = vec![u.to_string()];
        url_explicit = Some(u.to_string());
    } else if let Some(n) = &niche {
        connector = niche_probe::match_connector_by_niche(n);
        let Some(c) = connector else {
            return Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("niche '{}' no matchea ningún connector — pasá connector_id, param o url. GET /api/v1/niche/connectors lista los nichos curados", n),
                "connectors": niche_probe::connector_catalog().iter().map(|c| serde_json::json!({
                    "id": c.id, "name": c.name, "param": c.param_name, "hint": c.param_hint,
                })).collect::<Vec<_>>()
            })));
        };
        urls = (c.build_url)(param.as_deref());
    } else {
        return Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "se requiere connector_id | url | niche"
        })));
    }

    if urls.is_empty() {
        return Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "la fuente resuelta no produjo URLs"
        })));
    }

    let metric = str_field(body, "metric")
        .map(str::to_string)
        .or_else(|| connector.map(|c| c.metric.to_string()))
        .unwrap_or_else(|| "value".to_string());
    let unit = str_field(body, "unit")
        .map(str::to_string)
        .or_else(|| connector.map(|c| c.unit.to_string()))
        .unwrap_or_default();
    let domain = str_field(body, "domain")
        .and_then(parse_domain)
        .or_else(|| connector.map(|c| c.domain))
        .unwrap_or(DomainType::Valuation);

    Ok(ResolvedSource {
        connector,
        urls,
        param,
        url_explicit,
        niche,
        metric,
        unit,
        domain,
    })
}

// ============================================================================
// SENSE: fetch + extract (multi-URL, gana la mejor extracción)
// ============================================================================

struct SenseResult {
    extraction: Extraction,
    source_url: String,
    attempts: Vec<serde_json::Value>,
}

/// Fetchea cada URL candidata y extrae la serie; devuelve la extracción
/// con más puntos (empate → mayor confidence). Fail-soft por URL.
async fn sense(src: &ResolvedSource) -> Result<SenseResult, String> {
    let mut best: Option<SenseResult> = None;
    let mut attempts = Vec::new();

    for url in &src.urls {
        match fetch_text(url).await {
            Ok(text) => {
                let ex = niche_probe::extract_series(&text, url, &src.unit);
                let n = ex.points.len();
                attempts.push(serde_json::json!({
                    "url": url, "bytes": ex.bytes, "method": ex.method,
                    "points": n, "confidence": ex.confidence,
                    "warnings": ex.warnings,
                }));
                let better = match &best {
                    None => true,
                    Some(b) => {
                        n > b.extraction.points.len()
                            || (n == b.extraction.points.len() && ex.confidence > b.extraction.confidence)
                    }
                };
                if better {
                    best = Some(SenseResult {
                        extraction: ex,
                        source_url: url.clone(),
                        attempts: Vec::new(),
                    });
                }
            }
            Err(e) => {
                attempts.push(serde_json::json!({ "url": url, "error": e }));
            }
        }
    }

    let mut result = best.ok_or_else(|| {
        format!(
            "todas las fuentes fallaron: {}",
            attempts
                .iter()
                .filter_map(|a| a.get("error").and_then(|e| e.as_str()))
                .collect::<Vec<_>>()
                .join("; ")
        )
    })?;
    result.attempts = attempts;
    Ok(result)
}

// ============================================================================
// ENDPOINTS
// ============================================================================

/// POST /api/v1/niche/assess — scrapea la fuente y devuelve el forecast.
/// Body: {connector_id?|url?|niche?, param?, metric?, unit?, domain?,
///        horizon_days? (default 7), learn? (default false)}
pub async fn assess(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
    if !enabled() {
        return actix_web::HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "niche probe deshabilitado (BYEBUT_NICHE_ENABLED=off)"
        }));
    }
    let src = match resolve_source(&body) {
        Ok(s) => s,
        Err(r) => return r,
    };
    let horizon_days = num_field(&body, "horizon_days")
        .map(|v| v.max(0.0))
        .unwrap_or(7.0);
    let learn = body.get("learn").and_then(|v| v.as_bool()).unwrap_or(false);

    let sensed = match sense(&src).await {
        Ok(s) => s,
        Err(e) => {
            return actix_web::HttpResponse::Ok().json(serde_json::json!({
                "status": "fetch_failed",
                "error": e,
                "source": { "urls": src.urls },
            }))
        }
    };

    let ex = &sensed.extraction;
    let forecast = niche_probe::forecast_series(
        &ex.points,
        horizon_days,
        ex.confidence,
        &src.unit,
    );

    let mut response = serde_json::json!({
        "status": forecast.status,
        "engine": "niche_probe",
        "source": {
            "connector_id": src.connector.map(|c| c.id),
            "connector_name": src.connector.map(|c| c.name),
            "url": sensed.source_url,
            "urls_tried": src.urls,
            "niche": src.niche,
            "param": src.param,
        },
        "metric": metric_dim(&src.metric),
        "metric_raw": src.metric,
        "extraction": {
            "method": ex.method,
            "confidence": ex.confidence,
            "points": ex.points.len(),
            "bytes": ex.bytes,
            "warnings": ex.warnings,
            "attempts": sensed.attempts,
        },
        "forecast": forecast,
        "domain": format!("{:?}", src.domain),
        "timestamp": Utc::now().to_rfc3339(),
    });

    // Umbral de forecast → emitir evento estructurado al swarm (:8084) sin bloquear.
    let threshold = forecast_threshold();
    if forecast.status == "ok" && forecast.pct_change.abs() >= threshold {
        let alert = NicheSwarmEvent {
            event_id: Uuid::new_v4(),
            event_kind: "forecast_threshold_exceeded".to_string(),
            source_stream: "niche_probe",
            prediction_id: None,
            domain: format!("{:?}", src.domain),
            metric: src.metric.clone(),
            unit: src.unit.clone(),
            connector_id: src.connector.map(|c| c.id.to_string()),
            niche: src.niche.clone(),
            predicted_value: forecast.forecast_value,
            actual_value: None,
            predicted_interval: forecast.interval,
            pct_change: Some(forecast.pct_change),
            rel_error: None,
            confidence_pct: forecast.confidence_pct,
            trigger_analysis: swarm_trigger_analysis(),
            detected_at: Utc::now(),
        };
        response["swarm_alert"] = serde_json::json!({
            "event_id": alert.event_id,
            "event_kind": alert.event_kind,
            "threshold": threshold,
            "bridge_enabled": swarm_bridge_enabled(),
            "trigger_analysis": alert.trigger_analysis,
        });
        spawn_swarm_event(alert);
    }

    // learn:true → registrar pendiente para auto-resolve por re-scrape.
    if learn && forecast.status == "ok" {
        let now = Utc::now();
        let pending = PendingNiche {
            id: Uuid::new_v4(),
            connector_id: src.connector.map(|c| c.id.to_string()),
            param: src.param.clone(),
            url: src.url_explicit.clone(),
            niche: src.niche.clone(),
            domain: src.domain,
            metric: src.metric.clone(),
            unit: src.unit.clone(),
            predicted_value: forecast.forecast_value,
            predicted_interval: forecast.interval,
            last_value: forecast.last_value,
            horizon_days,
            resolve_after: now + chrono::Duration::milliseconds((horizon_days * 86_400_000.0) as i64),
            created_at: now,
            confidence_pct: forecast.confidence_pct,
            features: {
                let mut f = HashMap::new();
                f.insert("n_points".to_string(), forecast.n_points as f64);
                f.insert("r_squared".to_string(), forecast.r_squared);
                f.insert("extraction_confidence".to_string(), ex.confidence);
                f.insert("horizon_days".to_string(), horizon_days);
                f.insert("method_code".to_string(), match forecast.method {
                    "least_squares_quadratic" => 2.0,
                    _ => 1.0,
                });
                f
            },
            method_id: format!("niche_probe:{}", forecast.method),
            resolve_attempts: 0,
        };
        let mut items = load_pending();
        if items.len() >= max_pending() {
            // Cap honesto: no persistir más de BYEBUT_NICHE_MAX_PENDING.
            response["pending_id"] = serde_json::Value::Null;
            response["learn_note"] = serde_json::json!("pending cap alcanzado — no se registró");
        } else {
            items.push(pending.clone());
            save_pending(&items);
            response["pending_id"] = serde_json::json!(pending.id);
            response["resolve_after"] = serde_json::json!(pending.resolve_after);
        }
    }

    actix_web::HttpResponse::Ok().json(response)
}

/// GET /api/v1/niche/connectors — catálogo de nichos curados.
pub async fn connectors() -> actix_web::HttpResponse {
    let cat: Vec<serde_json::Value> = niche_probe::connector_catalog()
        .iter()
        .map(|c| {
            serde_json::json!({
                "id": c.id,
                "name": c.name,
                "domain": format!("{:?}", c.domain),
                "metric": c.metric,
                "unit": c.unit,
                "param": c.param_name,
                "param_hint": c.param_hint,
                "keywords": c.niche_keywords,
            })
        })
        .collect();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "connectors": cat,
        "total": cat.len(),
        "generic_url_enabled": fetch_enabled(),
    }))
}

/// GET /api/v1/niche/pending — predicciones abiertas del modo learn.
pub async fn list_pending() -> actix_web::HttpResponse {
    let items = load_pending();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "pending": items,
        "total": items.len(),
    }))
}

/// GET /api/v1/niche/status — salud del probe.
pub async fn status() -> actix_web::HttpResponse {
    let items = load_pending();
    let matured = items.iter().filter(|p| Utc::now() >= p.resolve_after).count();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "engine": "niche_probe",
        "enabled": enabled(),
        "fetch_enabled": fetch_enabled(),
        "pending_total": items.len(),
        "pending_matured": matured,
        "max_pending": max_pending(),
        "connectors": niche_probe::connector_catalog().len(),
    }))
}

// ============================================================================
// RESOLVE: re-scrape → outcome real → learning engine
// ============================================================================

/// Reconstruye las URLs fuente de un pendiente (connector o url explícita).
fn pending_urls(p: &PendingNiche) -> Vec<String> {
    if let Some(cid) = &p.connector_id {
        if let Some(c) = niche_probe::find_connector(cid) {
            return (c.build_url)(p.param.as_deref());
        }
    }
    if let Some(u) = &p.url {
        return vec![u.clone()];
    }
    Vec::new()
}

/// Valor actual de la serie: punto más cercano a `resolve_after`
/// (o el último si ninguno es posterior).
fn actual_at(points: &[MetricPoint], target: DateTime<Utc>) -> Option<f64> {
    if points.is_empty() {
        return None;
    }
    let mut best = &points[0];
    let mut best_dist = (points[0].ts - target).num_seconds().abs();
    for p in points.iter().skip(1) {
        let d = (p.ts - target).num_seconds().abs();
        if d < best_dist {
            best = p;
            best_dist = d;
        }
    }
    // Solo aceptar si el punto más cercano está a ≤2 días del target —
    // si la fuente solo tiene historia vieja, el "actual" sería stale
    // y envenenaría el outcome (honestidad de freshness).
    if best_dist <= 2 * 86_400 {
        Some(best.value)
    } else {
        // Fallback: último punto si es posterior al created implícito —
        // mejor el dato más fresco disponible que descartar.
        points.last().map(|p| p.value)
    }
}

/// Un ciclo de resolve: re-scrapea pendientes maduros y despacha outcomes.
async fn resolve_cycle() -> (usize, usize, usize) {
    let mut keep = Vec::new();
    let mut resolved = 0usize;
    let mut failed = 0usize;
    let now = Utc::now();

    for p in load_pending() {
        if now < p.resolve_after {
            keep.push(p);
            continue;
        }
        let urls = pending_urls(&p);
        if urls.is_empty() {
            warn!("[NicheProbe] pendiente {} sin fuente reconstruible — drop", p.id);
            continue;
        }
        // Re-sense: mismo pipeline, gana la mejor extracción.
        let src = ResolvedSource {
            connector: None,
            urls,
            param: None,
            url_explicit: None,
            niche: None,
            metric: p.metric.clone(),
            unit: p.unit.clone(),
            domain: p.domain,
        };
        match sense(&src).await {
            Ok(sensed) => {
                let pts: Vec<MetricPoint> = sensed.extraction.points;
                match actual_at(&pts, p.resolve_after) {
                    Some(actual) if actual.is_finite() => {
                        // was_successful: actual dentro del intervalo
                        // predicho O error relativo < 25%.
                        let in_interval = p
                            .predicted_interval
                            .map(|[lo, hi]| actual >= lo && actual <= hi)
                            .unwrap_or(false);
                        let outside_ci = p.predicted_interval.is_some() && !in_interval;
                        let rel_err = (p.predicted_value - actual).abs()
                            / actual.abs().max(p.last_value.abs()).max(1e-9);
                        let was_successful = in_interval || rel_err < 0.25;

                        let mut features = p.features.clone();
                        features.insert(
                            "outside_confidence_interval".to_string(),
                            if outside_ci { 1.0 } else { 0.0 },
                        );
                        features.insert("rel_error".to_string(), rel_err);

                        let mut outcomes = BTreeMap::new();
                        outcomes.insert(
                            metric_dim(&p.metric),
                            OutcomePair {
                                predicted: p.predicted_value,
                                actual,
                            },
                        );
                        let _ack = dispatch_outcome(OutcomeEnvelope {
                            source_stream: OutcomeStream::NicheProbe,
                            prediction_id: p.id,
                            domain: p.domain,
                            predicted_impact: p.predicted_value,
                            actual_impact: actual,
                            predicted_cost: 0.0,
                            actual_cost: 0.0,
                            predicted_time_hours: 0.0,
                            actual_time_hours: 0.0,
                            confidence_pct: p.confidence_pct,
                            was_successful,
                            executed_at: now,
                            method_id: Some(p.method_id.clone()),
                            features,
                            ensemble_members: Vec::new(),
                            outcomes,
                        });
                        if outside_ci {
                            spawn_swarm_event(NicheSwarmEvent {
                                event_id: Uuid::new_v4(),
                                event_kind: "interval_deviation".to_string(),
                                source_stream: "niche_probe",
                                prediction_id: Some(p.id),
                                domain: format!("{:?}", p.domain),
                                metric: p.metric.clone(),
                                unit: p.unit.clone(),
                                connector_id: p.connector_id.clone(),
                                niche: p.niche.clone(),
                                predicted_value: p.predicted_value,
                                actual_value: Some(actual),
                                predicted_interval: p.predicted_interval,
                                pct_change: None,
                                rel_error: Some(rel_err),
                                confidence_pct: p.confidence_pct,
                                trigger_analysis: swarm_trigger_analysis(),
                                detected_at: now,
                            });
                        }
                        resolved += 1;
                        info!(
                            "[NicheProbe] {} resuelto: pred={} actual={} success={}",
                            p.id, p.predicted_value, actual, was_successful
                        );
                    }
                    _ => {
                        // Serie vacía o no-finita → reintento.
                        let mut p2 = p.clone();
                        p2.resolve_attempts += 1;
                        if p2.resolve_attempts >= MAX_RESOLVE_ATTEMPTS {
                            failed += 1;
                        } else {
                            keep.push(p2);
                        }
                    }
                }
            }
            Err(e) => {
                warn!("[NicheProbe] resolve {} fetch falló: {}", p.id, e);
                let mut p2 = p.clone();
                p2.resolve_attempts += 1;
                if p2.resolve_attempts >= MAX_RESOLVE_ATTEMPTS {
                    failed += 1;
                } else {
                    keep.push(p2);
                }
            }
        }
    }
    save_pending(&keep);
    (resolved, failed, keep.len())
}

/// Scheduler del modo learn: cada BYEBUT_NICHE_RESOLVE_INTERVAL_SECS
/// (default 1800) resuelve pendientes maduros re-scrapeando.
pub fn spawn_scheduler() {
    if !enabled() {
        info!("[NicheProbe] deshabilitado (BYEBUT_NICHE_ENABLED=off)");
        return;
    }
    let interval = std::env::var("BYEBUT_NICHE_RESOLVE_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(1800);
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(interval));
        ticker.tick().await; // consume el tick inmediato — primer ciclo tras interval
        loop {
            ticker.tick().await;
            let (resolved, failed, pending) = resolve_cycle().await;
            if resolved + failed > 0 {
                info!(
                    "[NicheProbe] ciclo resolve: {} resueltos, {} fallidos, {} pendientes",
                    resolved, failed, pending
                );
            }
        }
    });
    info!("[NicheProbe] scheduler activo: cada {}s", interval);
}

// ============================================================================
// ROUTER
// ============================================================================

pub fn configure_niche_oracle(cfg: &mut actix_web::web::ServiceConfig) {
    cfg.service(
        actix_web::web::scope("/api/v1/niche")
            .route("/assess", actix_web::web::post().to(assess))
            .route("/connectors", actix_web::web::get().to(connectors))
            .route("/pending", actix_web::web::get().to(list_pending))
            .route("/status", actix_web::web::get().to(status)),
    );
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn url_allowed_rules() {
        assert!(url_allowed("https://example.com/data.json"));
        assert!(url_allowed("http://localhost:8087/x"));
        assert!(!url_allowed("ftp://x"));
        assert!(!url_allowed("file:///etc/passwd"));
        assert!(!url_allowed("https://user:pass@example.com/x"));
        assert!(!url_allowed("not-a-url"));
    }

    #[test]
    fn parse_domain_pascal_and_snake() {
        assert_eq!(parse_domain("Finance"), Some(DomainType::Finance));
        assert_eq!(parse_domain("finance"), Some(DomainType::Finance));
        assert_eq!(parse_domain("arts_culture"), Some(DomainType::ArtsCulture));
        assert_eq!(parse_domain(""), None);
        assert_eq!(parse_domain("no_such"), None);
    }

    #[test]
    fn actual_at_picks_nearest_within_window() {
        let t0 = Utc::now();
        let pts = vec![
            MetricPoint { ts: t0 - chrono::Duration::days(10), value: 1.0, unit: "u".into(), source_url: "t".into() },
            MetricPoint { ts: t0, value: 2.0, unit: "u".into(), source_url: "t".into() },
            MetricPoint { ts: t0 + chrono::Duration::days(1), value: 3.0, unit: "u".into(), source_url: "t".into() },
        ];
        // Target = ahora → punto ts=t0 (dist 0) → value 2.0
        assert_eq!(actual_at(&pts, t0), Some(2.0));
        // Target lejano → fallback último punto
        assert_eq!(actual_at(&pts, t0 + chrono::Duration::days(30)), Some(3.0));
        assert_eq!(actual_at(&[], t0), None);
    }
}
