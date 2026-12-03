//! Business Outcome Oracle — ground truth auto-reportado para monetización.
//!
//! A diferencia del Oracle Grid externo (`api::oracles`: clima, precios,
//! sismos), el "oráculo" de negocio es el propio proyecto: el dueño reporta
//! el actual (MRR, ARR, usuarios, conversión) y este módulo resuelve las
//! predicciones pendientes del dominio `Monetization`, alimentando el
//! learning engine (MAE/RMSE/accuracy por dominio). Es el loop
//! predict→execute→learn aplicado a métricas de ingresos — la pieza que
//! convierte "predicción de monetización" en "predicción validada".
//!
//! Flujo:
//!   Fase A (predict): POST /api/v1/business/predictions registra una
//!     predicción con horizonte → PendingBusiness persistido.
//!   Fase B (resolve): POST /api/v1/business/outcomes reporta el actual →
//!     los pendientes maduros de ese (project_id, metric) se resuelven como
//!     PredictionExecutionRecord → ensemble weights, ML backend y accuracy
//!     por dominio se actualizan solos.
//!
//! Estado (mismo patrón que outcome_oracles — JSON bajo .agents/state/):
//!   pending_business.json    — predicciones esperando su actual
//!   business_outcomes.jsonl  — append-only de actuals reportados (auditoría)
//!
//! Multi-tenant: `project_id` en cada registro (default "default") — la base
//! para evaluar repos de terceros sin pisar los datos propios.

use std::collections::HashMap;
use std::path::PathBuf;

use actix_web::web;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use tracing::info;
use uuid::Uuid;

use crate::api::domain_predictors::learning_engine_shared;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::PredictionExecutionRecord;

// ============================================================================
// TIPOS
// ============================================================================

/// Métricas de negocio soportadas. La lista es extensible vía prefijo
/// `custom:` para métricas definidas por el proyecto.
const BUSINESS_METRICS: &[&str] = &[
    "mrr_usd",
    "arr_usd",
    "active_users",
    "paid_conversions",
    "one_time_revenue_usd",
    "mrr_growth_pct",
    "arr_growth_pct",
    "conversion_rate_pct",
    "churn_rate_pct",
];

fn metric_allowed(metric: &str) -> bool {
    BUSINESS_METRICS.contains(&metric) || metric.starts_with("custom:")
}

/// Nombre de dimensión de outcome para una métrica de negocio.
/// Las built-in ya son snake_case válido (`mrr_usd`, `churn_rate_pct`);
/// `custom:foo` se sanea (`custom_foo`). Resultado siempre pasa
/// `is_valid_extra_dim` o cae al fallback `biz_metric`.
fn metric_dim(metric: &str) -> String {
    let mut s = String::with_capacity(metric.len());
    let mut prev_us = false;
    for c in metric.chars() {
        if c.is_ascii_lowercase() || c.is_ascii_digit() {
            s.push(c);
            prev_us = false;
        } else if c.is_ascii_uppercase() {
            s.push(c.to_ascii_lowercase());
            prev_us = false;
        } else if !prev_us {
            s.push('_');
            prev_us = true;
        }
    }
    let s = s.trim_matches('_');
    let candidate = if s.is_empty() {
        "biz_metric".to_string()
    } else {
        s.to_string()
    };
    if crate::prediction_modules::learning_engine::is_valid_extra_dim(&candidate) {
        candidate
    } else {
        format!("biz_{}", candidate.trim_start_matches(|c: char| c.is_ascii_digit()))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingBusiness {
    pub id: Uuid,
    pub project_id: String,
    pub metric: String,
    pub predicted_value: f64,
    /// Días hasta que se espera el actual (default 30).
    pub horizon_days: i64,
    /// Momento a partir del cual un outcome puede resolverla.
    pub resolve_after: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    /// Confianza reportada por el predictor (0-100).
    pub confidence_pct: f64,
    /// Features de entrada para el dataset ML (domain, tier, etc.).
    #[serde(default)]
    pub features: HashMap<String, f64>,
    /// Método que generó la predicción ("manual", "ensemble", "dcf", ...).
    #[serde(default)]
    pub method_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusinessOutcome {
    pub id: Uuid,
    pub project_id: String,
    pub metric: String,
    pub value: f64,
    /// Período opcional ("2026-11", "2026-Q4", "2026-11-26").
    #[serde(default)]
    pub period: Option<String>,
    /// Fuente del dato ("stripe", "mp_export", "manual", ...).
    #[serde(default)]
    pub source: String,
    /// Tolerancia para was_successful (default 0.25 = ±25%).
    #[serde(default)]
    pub tolerance_pct: Option<f64>,
    /// Si true, resuelve pendientes aunque no hayan madurado.
    #[serde(default)]
    pub force: bool,
    pub reported_at: DateTime<Utc>,
}

// ============================================================================
// STORE
// ============================================================================

fn state_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
}

fn pending_path() -> PathBuf {
    state_dir().join("pending_business.json")
}

fn outcomes_path() -> PathBuf {
    state_dir().join("business_outcomes.jsonl")
}

fn load_pending() -> Vec<PendingBusiness> {
    std::fs::read_to_string(pending_path())
        .ok()
        .and_then(|c| serde_json::from_str(&c).ok())
        .unwrap_or_default()
}

fn save_pending(items: &[PendingBusiness]) {
    let path = pending_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = std::fs::write(&path, json);
    }
}

fn append_outcome(outcome: &BusinessOutcome) {
    let path = outcomes_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(line) = serde_json::to_string(outcome) {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
            let _ = writeln!(f, "{}", line);
        }
    }
}

fn load_outcomes(limit: usize) -> Vec<BusinessOutcome> {
    let content = match std::fs::read_to_string(outcomes_path()) {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };
    let mut items: Vec<BusinessOutcome> = content
        .lines()
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();
    items.sort_by(|a, b| b.reported_at.cmp(&a.reported_at));
    items.truncate(limit);
    items
}

// ============================================================================
// LÓGICA
// ============================================================================

fn str_field<'a>(body: &'a serde_json::Value, key: &str) -> Option<&'a str> {
    body.get(key).and_then(|v| v.as_str())
}

fn num_field(body: &serde_json::Value, key: &str) -> Option<f64> {
    body.get(key).and_then(|v| v.as_f64())
}

/// POST /api/v1/business/predictions — registra una predicción de negocio.
pub async fn register_prediction(
    body: web::Json<serde_json::Value>,
) -> actix_web::HttpResponse {
    let metric = match str_field(&body, "metric") {
        Some(m) if metric_allowed(m) => m.to_string(),
        Some(m) => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("metric desconocida: '{}' (permitidas: {:?} o prefijo custom:)", m, BUSINESS_METRICS)
            }))
        }
        None => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "campo requerido: metric"
            }))
        }
    };

    let predicted_value = match num_field(&body, "predicted_value") {
        Some(v) => v,
        None => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "campo requerido: predicted_value (número)"
            }))
        }
    };

    let horizon_days = num_field(&body, "horizon_days")
        .map(|v| v.max(0.0) as i64)
        .unwrap_or(30);
    let now = Utc::now();
    let features: HashMap<String, f64> = body
        .get("features")
        .and_then(|f| f.as_object())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_f64().map(|n| (k.clone(), n)))
                .collect()
        })
        .unwrap_or_default();

    let pending = PendingBusiness {
        id: Uuid::new_v4(),
        project_id: str_field(&body, "project_id")
            .map(str::to_string)
            .unwrap_or_else(|| "default".to_string()),
        metric,
        predicted_value,
        horizon_days,
        resolve_after: now + Duration::days(horizon_days),
        created_at: now,
        confidence_pct: num_field(&body, "confidence_pct").unwrap_or(50.0),
        features,
        method_id: str_field(&body, "method_id")
            .map(str::to_string)
            .unwrap_or_else(|| "manual".to_string()),
    };

    let mut items = load_pending();
    items.push(pending.clone());
    save_pending(&items);

    info!(
        "[BusinessOracle] predicción {} → {}={} en {}d (proyecto {})",
        pending.id, pending.metric, pending.predicted_value, horizon_days, pending.project_id
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "registered",
        "prediction": pending,
        "resolve_after": pending.resolve_after,
    }))
}

/// POST /api/v1/business/outcomes — reporta un actual y resuelve pendientes.
pub async fn report_outcome(
    body: web::Json<serde_json::Value>,
) -> actix_web::HttpResponse {
    let metric = match str_field(&body, "metric") {
        Some(m) if metric_allowed(m) => m.to_string(),
        _ => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "campo requerido: metric (recibir en business.p.*)"
            }))
        }
    };
    let value = match num_field(&body, "value") {
        Some(v) => v,
        None => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "campo requerido: value (número)"
            }))
        }
    };

    let now = Utc::now();
    let outcome = BusinessOutcome {
        id: Uuid::new_v4(),
        project_id: str_field(&body, "project_id")
            .map(str::to_string)
            .unwrap_or_else(|| "default".to_string()),
        metric: metric.clone(),
        value,
        period: str_field(&body, "period").map(str::to_string),
        source: str_field(&body, "source")
            .map(str::to_string)
            .unwrap_or_else(|| "manual".to_string()),
        tolerance_pct: num_field(&body, "tolerance_pct"),
        force: body.get("force").and_then(|v| v.as_bool()).unwrap_or(false),
        reported_at: now,
    };
    append_outcome(&outcome);

    // Resolver pendientes que matchean (project_id, metric) y maduraron
    // (o force=true).
    let mut pending = load_pending();
    let mut resolved_ids: Vec<Uuid> = Vec::new();
    let mut keep: Vec<PendingBusiness> = Vec::new();

    for p in pending.drain(..) {
        let matches = p.project_id == outcome.project_id
            && p.metric == outcome.metric
            && (outcome.force || now >= p.resolve_after);
        if matches {
            resolved_ids.push(p.id);
            record_resolution(&p, &outcome);
        } else {
            keep.push(p);
        }
    }
    save_pending(&keep);

    info!(
        "[BusinessOracle] outcome {} → {}={} (proyecto {}) — {} pendientes resueltos",
        outcome.id, outcome.metric, outcome.value, outcome.project_id, resolved_ids.len()
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "recorded",
        "outcome": outcome,
        "resolved_predictions": resolved_ids.len(),
        "resolved_ids": resolved_ids,
        "pending_remaining": keep.len(),
    }))
}

fn record_resolution(p: &PendingBusiness, outcome: &BusinessOutcome) {
    let tolerance = outcome.tolerance_pct.unwrap_or(0.25);
    let denom = outcome.value.abs().max(1.0);
    let deviation = (p.predicted_value - outcome.value).abs() / denom;
    let was_successful = deviation <= tolerance;

    let mut features = p.features.clone();
    features.insert("metric_mrr_usd".to_string(), if p.metric == "mrr_usd" { 1.0 } else { 0.0 });
    features.insert("horizon_days".to_string(), p.horizon_days as f64);
    features.insert("project_default".to_string(), if p.project_id == "default" { 1.0 } else { 0.0 });

    let mut record = PredictionExecutionRecord {
        prediction_id: p.id,
        domain: DomainType::Monetization,
        predicted_impact: p.predicted_value,
        actual_impact: outcome.value,
        predicted_cost: 0.0,
        actual_cost: 0.0,
        predicted_time_hours: 0.0,
        actual_time_hours: 0.0,
        confidence_pct: p.confidence_pct,
        was_successful,
        executed_at: outcome.reported_at,
        method_id: Some(format!("business_oracle:{}", if p.method_id.is_empty() { "manual" } else { &p.method_id })),
        features,
        ensemble_members: Vec::new(),
        outcomes: std::collections::BTreeMap::new(),
    };
    // La métrica de negocio es una dimensión nombrada propia
    // (mrr_usd, churn_rate_pct, custom_x...): el outcome real alimenta
    // metrics/Hedge/ML/searcher por dim sin depender del triple.
    record.set_outcome(&metric_dim(&p.metric), p.predicted_value, outcome.value);
    learning_engine_shared().record_execution(record);
}

/// GET /api/v1/business/oracle/status — pendientes + outcomes + accuracy.
pub async fn status() -> actix_web::HttpResponse {
    let pending = load_pending();
    let outcomes = load_outcomes(50);
    let metrics = learning_engine_shared().get_domain_metrics(DomainType::Monetization);

    let mut pending_by_metric: HashMap<String, usize> = HashMap::new();
    let mut pending_by_project: HashMap<String, usize> = HashMap::new();
    for p in &pending {
        *pending_by_metric.entry(p.metric.clone()).or_insert(0) += 1;
        *pending_by_project.entry(p.project_id.clone()).or_insert(0) += 1;
    }

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "engine": "business_oracle",
        "domain": "Monetization",
        "pending_total": pending.len(),
        "pending_by_metric": pending_by_metric,
        "pending_by_project": pending_by_project,
        "pending_sample": pending.iter().take(10).collect::<Vec<_>>(),
        "outcomes_recent": outcomes,
        "accuracy": {
            "prediction_accuracy_pct": metrics.prediction_accuracy_pct,
            "impact_estimate_accuracy_pct": metrics.impact_estimate_accuracy_pct,
            "confidence_calibration": metrics.confidence_calibration,
            "total_predictions_made": metrics.total_predictions_made,
            "total_predictions_executed": metrics.total_predictions_executed,
        },
        "supported_metrics": BUSINESS_METRICS,
    }))
}

/// GET /api/v1/business/outcomes?limit=50 — historial de actuals.
pub async fn list_outcomes(query: web::Query<HashMap<String, String>>) -> actix_web::HttpResponse {
    let limit = query
        .get("limit")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(50)
        .min(500);
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "outcomes": load_outcomes(limit),
    }))
}

/// GET /api/v1/business/predictions?project_id=X — pendientes de un proyecto.
pub async fn list_predictions(query: web::Query<HashMap<String, String>>) -> actix_web::HttpResponse {
    let project = query.get("project_id").cloned();
    let all = load_pending();
    let pending: Vec<&PendingBusiness> = all
        .iter()
        .filter(|p| project.as_deref().is_none_or(|pid| p.project_id == pid))
        .collect();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "pending": pending,
        "total": pending.len(),
    }))
}

// ============================================================================
// ROUTER
// ============================================================================

pub fn configure_business_oracle(cfg: &mut actix_web::web::ServiceConfig) {
    cfg.service(
        actix_web::web::scope("/api/v1/business")
            .route("/predictions", actix_web::web::post().to(register_prediction))
            .route("/predictions", actix_web::web::get().to(list_predictions))
            .route("/outcomes", actix_web::web::post().to(report_outcome))
            .route("/outcomes", actix_web::web::get().to(list_outcomes))
            .route("/oracle/status", actix_web::web::get().to(status)),
    );
}
