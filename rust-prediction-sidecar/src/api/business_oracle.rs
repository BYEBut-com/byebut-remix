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
use crate::prediction_modules::learning_engine::OutcomePair;
use crate::prediction_modules::outcome_bus::{dispatch_outcome, OutcomeEnvelope, OutcomeStream};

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
    // M&A / exit valuation metrics (Flippa benchmark integration 2026-12-29)
    "asking_usd",
    "closing_usd",
    "profit_multiple",
    "revenue_multiple",
    "time_to_sell_days",
];

fn metric_allowed(metric: &str) -> bool {
    BUSINESS_METRICS.contains(&metric) || metric.starts_with("custom:")
}

/// Nombre de dimensión de outcome para una métrica de negocio.
/// Las built-in ya son snake_case válido (`mrr_usd`, `churn_rate_pct`);
/// `custom:foo` se sanea (`custom_foo`). Resultado siempre pasa
/// `is_valid_extra_dim` o cae al fallback `biz_metric`.
/// `pub(crate)`: viability_oracle la reusa para sus métricas.
pub(crate) fn metric_dim(metric: &str) -> String {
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
        format!(
            "biz_{}",
            candidate.trim_start_matches(|c: char| c.is_ascii_digit())
        )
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
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
        {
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
pub async fn register_prediction(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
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

    let raw_predicted_value = predicted_value;
    let raw_confidence_pct = num_field(&body, "confidence_pct").unwrap_or(50.0).clamp(0.0, 100.0);
    let method_id = str_field(&body, "method_id")
        .map(str::to_string)
        .unwrap_or_else(|| "manual".to_string());
    let project_id = str_field(&body, "project_id")
        .map(str::to_string)
        .unwrap_or_else(|| "default".to_string());
    let auto_calibrate = body
        .get("auto_calibrate")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let (final_predicted, final_confidence, calibration_applied) = if auto_calibrate {
        apply_oracle_calibration(&project_id, &metric, &method_id, raw_predicted_value, raw_confidence_pct)
    } else {
        (raw_predicted_value, raw_confidence_pct, None)
    };

    let mut features = features;
    if calibration_applied.is_some() {
        features.insert("uncalibrated_predicted".to_string(), raw_predicted_value);
        features.insert("uncalibrated_confidence_pct".to_string(), raw_confidence_pct);
    }

    let pending = PendingBusiness {
        id: Uuid::new_v4(),
        project_id,
        metric,
        predicted_value: final_predicted,
        horizon_days,
        resolve_after: now + Duration::days(horizon_days),
        created_at: now,
        confidence_pct: final_confidence,
        features,
        method_id,
    };

    let mut items = load_pending();
    items.push(pending.clone());
    save_pending(&items);

    info!(
        "[BusinessOracle] predicción {} → {}={} en {}d (proyecto {}, auto_cal={})",
        pending.id, pending.metric, pending.predicted_value, horizon_days, pending.project_id, calibration_applied.is_some()
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "registered",
        "prediction": pending,
        "resolve_after": pending.resolve_after,
        "calibration_applied": calibration_applied,
        "uncalibrated": {
            "predicted_value": raw_predicted_value,
            "confidence_pct": raw_confidence_pct,
        },
    }))
}

/// POST /api/v1/business/outcomes — reporta un actual y resuelve pendientes.
pub async fn report_outcome(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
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
        outcome.id,
        outcome.metric,
        outcome.value,
        outcome.project_id,
        resolved_ids.len()
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "recorded",
        "outcome": outcome,
        "resolved_predictions": resolved_ids.len(),
        "resolved_ids": resolved_ids,
        "pending_remaining": keep.len(),
    }))
}

// ============================================================================
// CONTEXTO CANÓNICO + CALIBRACIÓN HONESTA DEL ORÁCULO
// ============================================================================

fn oracle_canonical_dataset(
) -> Option<&'static rust_shared_modules::llm::canonical_rag::CanonicalDataset> {
    static DS: std::sync::OnceLock<
        Option<rust_shared_modules::llm::canonical_rag::CanonicalDataset>,
    > = std::sync::OnceLock::new();
    DS.get_or_init(|| {
        let root = state_dir().join("..").join("..");
        rust_shared_modules::llm::canonical_rag::CanonicalDataset::load_repo(&root).ok()
    })
    .as_ref()
}

fn oracle_domain_prefixes() -> Vec<String> {
    let candidates = [
        state_dir().join("..").join("..").join(".harness").join("knowledge-domains.json"),
        PathBuf::from(".harness/knowledge-domains.json"),
        PathBuf::from("../.harness/knowledge-domains.json"),
    ];
    for p in candidates {
        if let Ok(raw) = std::fs::read_to_string(&p) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(arr) = val.get("oracle_domains").and_then(|v| v.as_array()) {
                    let parsed: Vec<String> = arr
                        .iter()
                        .filter_map(|x| x.as_str().map(str::to_string))
                        .collect();
                    if !parsed.is_empty() {
                        return parsed;
                    }
                }
            }
        }
    }
    vec![
        "innovations".to_string(),
        "style:byebut".to_string(),
        "data".to_string(),
    ]
}

fn calibration_ledger_path() -> PathBuf {
    state_dir().join("oracle_resolved.jsonl")
}

fn append_resolved_pair(p: &PendingBusiness, outcome: &BusinessOutcome, was_successful: bool, deviation: f64) {
    let path = calibration_ledger_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let rec = serde_json::json!({
        "prediction_id": p.id,
        "project_id": p.project_id,
        "metric": p.metric,
        "method_id": p.method_id,
        "predicted": p.predicted_value,
        "actual": outcome.value,
        "confidence_pct": p.confidence_pct,
        "was_successful": was_successful,
        "deviation": deviation,
        "reported_at": outcome.reported_at,
    });
    if let Ok(line) = serde_json::to_string(&rec) {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
        {
            let _ = writeln!(f, "{}", line);
        }
    }
}

fn load_resolved_pairs() -> Vec<serde_json::Value> {
    let Ok(raw) = std::fs::read_to_string(calibration_ledger_path()) else {
        return Vec::new();
    };
    raw.lines()
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
        .collect()
}

fn median(mut vals: Vec<f64>) -> Option<f64> {
    if vals.is_empty() {
        return None;
    }
    vals.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = vals.len() / 2;
    if vals.len() % 2 == 0 {
        Some((vals[mid - 1] + vals[mid]) / 2.0)
    } else {
        Some(vals[mid])
    }
}

/// Calcula bias multiplier y shrink de confianza SOLO cuando hay >=5 pares
/// reales resueltos (evita calibrar con ruido o self_play).
fn apply_oracle_calibration(
    project_id: &str,
    metric: &str,
    method_id: &str,
    raw_value: f64,
    raw_conf: f64,
) -> (f64, f64, Option<serde_json::Value>) {
    let rows = load_resolved_pairs();
    let relevant: Vec<&serde_json::Value> = rows
        .iter()
        .filter(|r| {
            let m_ok = r.get("method_id").and_then(|v| v.as_str()) == Some(method_id);
            let p_ok = r.get("project_id").and_then(|v| v.as_str()) == Some(project_id)
                && r.get("metric").and_then(|v| v.as_str()) == Some(metric);
            (m_ok || p_ok)
                && r.get("method_id")
                    .and_then(|v| v.as_str())
                    .map(|s| !s.starts_with("self_play"))
                    .unwrap_or(true)
        })
        .collect();
    if relevant.len() < 5 {
        return (raw_value, raw_conf, None);
    }
    let ratios: Vec<f64> = relevant
        .iter()
        .filter_map(|r| {
            let pred = r.get("predicted").and_then(|v| v.as_f64())?;
            let act = r.get("actual").and_then(|v| v.as_f64())?;
            (pred.abs() > 1e-6 && act.is_finite()).then(|| (act / pred).clamp(0.2, 5.0))
        })
        .collect();
    let bias = median(ratios).unwrap_or(1.0);
    // Shrink moderado (50%) hacia el bias observado para no sobre-corregir.
    let damped_bias = 1.0 + 0.5 * (bias - 1.0);
    let calibrated_value = raw_value * damped_bias;
    let hits = relevant
        .iter()
        .filter(|r| r.get("was_successful").and_then(|v| v.as_bool()) == Some(true))
        .count() as f64;
    let empirical_pct = (hits / relevant.len() as f64) * 100.0;
    let calibrated_conf = (0.5 * raw_conf + 0.5 * empirical_pct).clamp(5.0, 95.0);
    (
        calibrated_value,
        calibrated_conf,
        Some(serde_json::json!({
            "samples": relevant.len(),
            "bias_multiplier_raw": (bias * 1000.0).round() / 1000.0,
            "bias_multiplier_applied": (damped_bias * 1000.0).round() / 1000.0,
            "empirical_hit_rate_pct": (empirical_pct * 10.0).round() / 10.0,
        })),
    )
}

fn compute_calibration_report(rows: &[serde_json::Value]) -> serde_json::Value {
    let real: Vec<&serde_json::Value> = rows
        .iter()
        .filter(|r| {
            r.get("method_id")
                .and_then(|v| v.as_str())
                .map(|s| !s.starts_with("self_play"))
                .unwrap_or(true)
        })
        .collect();
    if real.is_empty() {
        return serde_json::json!({
            "samples": 0,
            "status": "insufficient_real_outcomes",
            "brier_score": null,
            "ece": null,
            "bias_multiplier_median": null,
            "note": "Los outcomes reales se registran en .agents/state/oracle_resolved.jsonl; hoy las métricas globales de Monetization están mezcladas con probes self_play:ensemble (predicted_impact=0).",
        });
    }
    let mut brier_sum = 0.0;
    let mut ratios = Vec::new();
    let mut bins: [(usize, f64, f64); 5] = [(0, 0.0, 0.0); 5]; // [0-20,20-40,40-60,60-80,80-100]
    let mut by_method: HashMap<String, (usize, usize, Vec<f64>)> = HashMap::new();
    for r in &real {
        let p = (r.get("confidence_pct").and_then(|v| v.as_f64()).unwrap_or(50.0) / 100.0)
            .clamp(0.0, 1.0);
        let y = if r.get("was_successful").and_then(|v| v.as_bool()) == Some(true) {
            1.0
        } else {
            0.0
        };
        brier_sum += (p - y).powi(2);
        let bi = ((p * 5.0).floor() as usize).min(4);
        bins[bi].0 += 1;
        bins[bi].1 += p;
        bins[bi].2 += y;
        let pred = r.get("predicted").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let act = r.get("actual").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let m = r
            .get("method_id")
            .and_then(|v| v.as_str())
            .unwrap_or("unknown")
            .to_string();
        let entry = by_method.entry(m).or_insert((0, 0, Vec::new()));
        entry.0 += 1;
        if y > 0.5 {
            entry.1 += 1;
        }
        if pred.abs() > 1e-6 {
            let ratio = (act / pred).clamp(0.0, 10.0);
            ratios.push(ratio);
            entry.2.push(ratio);
        }
    }
    let n = real.len() as f64;
    let brier = brier_sum / n;
    let ece: f64 = bins
        .iter()
        .filter(|(c, _, _)| *c > 0)
        .map(|(c, sp, sy)| (*c as f64 / n) * ((sp / *c as f64) - (sy / *c as f64)).abs())
        .sum();
    let method_summary: serde_json::Map<String, serde_json::Value> = by_method
        .into_iter()
        .map(|(k, (cnt, hits, rs))| {
            (
                k,
                serde_json::json!({
                    "samples": cnt,
                    "hit_rate_pct": ((hits as f64 / cnt as f64) * 1000.0).round() / 10.0,
                    "bias_multiplier_median": median(rs).map(|m| (m * 1000.0).round() / 1000.0),
                }),
            )
        })
        .collect();
    serde_json::json!({
        "samples": real.len(),
        "status": if real.len() >= 5 { "calibratable" } else { "warming_up" },
        "brier_score": (brier * 10000.0).round() / 10000.0,
        "ece": (ece * 10000.0).round() / 10000.0,
        "bias_multiplier_median": median(ratios).map(|m| (m * 1000.0).round() / 1000.0),
        "by_method": method_summary,
    })
}

fn record_resolution(p: &PendingBusiness, outcome: &BusinessOutcome) {
    let tolerance = outcome.tolerance_pct.unwrap_or(0.25);
    let denom = outcome.value.abs().max(1.0);
    let deviation = (p.predicted_value - outcome.value).abs() / denom;
    let was_successful = deviation <= tolerance;
    append_resolved_pair(p, outcome, was_successful, deviation);

    let mut features = p.features.clone();
    features.insert(
        "metric_mrr_usd".to_string(),
        if p.metric == "mrr_usd" { 1.0 } else { 0.0 },
    );
    features.insert("horizon_days".to_string(), p.horizon_days as f64);
    features.insert(
        "project_default".to_string(),
        if p.project_id == "default" { 1.0 } else { 0.0 },
    );

    let mut outcomes = std::collections::BTreeMap::new();
    outcomes.insert(
        metric_dim(&p.metric),
        OutcomePair {
            predicted: p.predicted_value,
            actual: outcome.value,
        },
    );
    let method_label = if p.method_id.is_empty() {
        "manual"
    } else {
        &p.method_id
    };
    let _ack = dispatch_outcome(OutcomeEnvelope {
        source_stream: OutcomeStream::BusinessOracle,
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
        method_id: Some(method_label.to_string()),
        features,
        ensemble_members: Vec::new(),
        outcomes,
    });
}

/// GET /api/v1/business/oracle/status — pendientes + outcomes + accuracy + cobertura canónica.
pub async fn status() -> actix_web::HttpResponse {
    let pending = load_pending();
    let outcomes = load_outcomes(50);
    let metrics = learning_engine_shared().get_domain_metrics(DomainType::Monetization);
    let resolved = load_resolved_pairs();
    let now = Utc::now();

    let mut pending_by_metric: HashMap<String, usize> = HashMap::new();
    let mut pending_by_project: HashMap<String, usize> = HashMap::new();
    let mut overdue_count = 0usize;
    for p in &pending {
        *pending_by_metric.entry(p.metric.clone()).or_insert(0) += 1;
        *pending_by_project.entry(p.project_id.clone()).or_insert(0) += 1;
        if now >= p.resolve_after {
            overdue_count += 1;
        }
    }

    let oracle_domains = oracle_domain_prefixes();
    let mut knowledge_coverage = serde_json::Map::new();
    if let Some(ds) = oracle_canonical_dataset() {
        for dom in &oracle_domains {
            knowledge_coverage.insert(dom.clone(), serde_json::json!(ds.count_by_domain_prefix(dom)));
        }
    }

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "engine": "business_oracle",
        "domain": "Monetization",
        "pending_total": pending.len(),
        "pending_overdue": overdue_count,
        "pending_by_metric": pending_by_metric,
        "pending_by_project": pending_by_project,
        "pending_sample": pending.iter().take(10).collect::<Vec<_>>(),
        "outcomes_recent": outcomes,
        "real_outcomes_resolved": resolved.len(),
        "calibration": compute_calibration_report(&resolved),
        "knowledge_domains": oracle_domains,
        "knowledge_coverage": knowledge_coverage,
        "accuracy": {
            "prediction_accuracy_pct": metrics.prediction_accuracy_pct,
            "impact_estimate_accuracy_pct": metrics.impact_estimate_accuracy_pct,
            "confidence_calibration": metrics.confidence_calibration,
            "total_predictions_made": metrics.total_predictions_made,
            "total_predictions_executed": metrics.total_predictions_executed,
            "note": "incluye probes self_play:ensemble históricos en DomainType::Monetization; ver campo calibration para métricas reales separadas",
        },
        "supported_metrics": BUSINESS_METRICS,
    }))
}

/// GET /api/v1/business/oracle/context?query=...&k=5 — recupera contexto
/// canónico de `innovations`, `style:byebut` y `data` (filtrado nativo).
pub async fn oracle_context(
    query: web::Query<HashMap<String, String>>,
) -> actix_web::HttpResponse {
    let q = query
        .get("query")
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    if q.len() < 3 {
        return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "query requerida (>=3 chars)"
        }));
    }
    let k = query
        .get("k")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(5)
        .clamp(1, 15);
    let domains = oracle_domain_prefixes();
    let Some(ds) = oracle_canonical_dataset() else {
        return actix_web::HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "canonical dataset no disponible"
        }));
    };
    let pref_refs: Vec<&str> = domains.iter().map(|s| s.as_str()).collect();
    let hits = ds.retrieve_scoped(&q, k, &pref_refs);
    let items: Vec<serde_json::Value> = hits
        .iter()
        .map(|ex| {
            serde_json::json!({
                "domain": ex.domain,
                "source_file": ex.source_file,
                "confidence": ex.confidence,
                "source": ex.source,
                "query": ex.query,
                "output": ex.output,
            })
        })
        .collect();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "query": q,
        "domains": domains,
        "count": items.len(),
        "items": items,
    }))
}

/// GET /api/v1/business/oracle/calibration — reporte Brier/ECE/bias real.
pub async fn oracle_calibration() -> actix_web::HttpResponse {
    let resolved = load_resolved_pairs();
    actix_web::HttpResponse::Ok().json(compute_calibration_report(&resolved))
}

/// GET /api/v1/business/oracle/maturity — predicciones vencidas o próximas a vencer.
pub async fn oracle_maturity() -> actix_web::HttpResponse {
    let now = Utc::now();
    let pending = load_pending();
    let mut overdue = Vec::new();
    let mut due_30d = Vec::new();
    let mut long_horizon = 0usize;
    for p in pending {
        let days_left = (p.resolve_after - now).num_days();
        if days_left <= 0 {
            overdue.push(p);
        } else if days_left <= 30 {
            due_30d.push(p);
        } else {
            long_horizon += 1;
        }
    }
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "checked_at": now,
        "overdue_count": overdue.len(),
        "overdue": overdue,
        "due_30d_count": due_30d.len(),
        "due_30d": due_30d,
        "long_horizon_count": long_horizon,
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
pub async fn list_predictions(
    query: web::Query<HashMap<String, String>>,
) -> actix_web::HttpResponse {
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
            .route(
                "/predictions",
                actix_web::web::post().to(register_prediction),
            )
            .route("/predictions", actix_web::web::get().to(list_predictions))
            .route("/outcomes", actix_web::web::post().to(report_outcome))
            .route("/outcomes", actix_web::web::get().to(list_outcomes))
            .route("/oracle/status", actix_web::web::get().to(status))
            .route("/oracle/context", actix_web::web::get().to(oracle_context))
            .route(
                "/oracle/calibration",
                actix_web::web::get().to(oracle_calibration),
            )
            .route("/oracle/maturity", actix_web::web::get().to(oracle_maturity)),
    );
}
