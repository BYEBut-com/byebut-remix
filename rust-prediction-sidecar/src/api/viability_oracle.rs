//! Viability Oracle — oráculo de viabilidad universal (cualquier dominio).
//!
//! Generalización del patrón `business_oracle` a TODOS los `DomainType`:
//! ingeniería, construcción, ciencia de materiales, salud, legal, etc. —
//! los ~50 dominios que el Oracle Grid externo no puede cubrir porque no
//! existe API pública que devuelva su ground truth.
//!
//! El oráculo de viabilidad ES el humano + la realidad: el agente o el
//! usuario pregunta "¿es viable X?", el ensemble (:8087) predice, y cuando
//! el resultado real se conoce se reporta el outcome → el learning engine
//! aprende por (dominio, métrica).
//!
//! Flujo:
//!   Fase A (predict): POST /assess corre el ensemble del dominio y crea
//!     el PendingViability (o POST /predictions para registro manual).
//!   Fase B (resolve): POST /outcomes reporta el actual → los pendientes
//!     que matchean se resuelven como PredictionExecutionRecord →
//!     ensemble weights, ML backend y accuracy por dominio se actualizan.
//!
//! Estado (mismo patrón que business_oracle — JSON bajo .agents/state/):
//!   pending_viability.json    — evaluaciones esperando su actual
//!   viability_outcomes.jsonl  — append-only de actuals reportados
//!
//! Multi-tenant: `project_id` en cada registro (default "default").

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;

use actix_web::web;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use tracing::info;
use uuid::Uuid;

use crate::api::business_oracle::metric_dim;
use crate::api::domain_predictors::{ensemble_shared, learning_engine_shared};
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::PredictionContext;
use crate::prediction_modules::learning_engine::{
    EnsembleMember, PredictionExecutionRecord,
};

// ============================================================================
// TIPOS
// ============================================================================

/// Métrica default cuando el caller no especifica una.
const DEFAULT_METRIC: &str = "viability_score";

/// Caracteres permitidos en `metric`/`subject`-like tokens: snake_case,
/// `custom:*` y guiones. El sanitize real lo hace `metric_dim`.
fn metric_allowed(metric: &str) -> bool {
    !metric.is_empty()
        && metric.len() <= 64
        && metric
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == ':')
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingViability {
    pub id: Uuid,
    pub project_id: String,
    pub domain: DomainType,
    /// La cosa evaluada (texto libre): "losa maciza span 12m zona sísmica 2",
    /// "API de pagos para pyme", "tratamiento X para Y". Es la clave de
    /// matching humano — no entra a features (es string).
    pub subject: String,
    /// Dimensión de outcome que aprende (default "viability_score").
    pub metric: String,
    /// Valor predicho (impact del ensemble, o estimación manual).
    pub predicted_value: f64,
    /// Días hasta que se espera el actual (default 30).
    pub horizon_days: i64,
    /// Momento a partir del cual un outcome puede resolverla.
    pub resolve_after: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    /// Confianza reportada por el predictor (0-100).
    pub confidence_pct: f64,
    /// Features numéricas de entrada para el dataset ML.
    #[serde(default)]
    pub features: HashMap<String, f64>,
    /// Método que generó la predicción ("ensemble", "manual", "llm", ...).
    #[serde(default)]
    pub method_id: String,
    /// Members del ensemble al momento de /assess (atribución por método).
    #[serde(default)]
    pub ensemble_members: Vec<EnsembleMember>,
    /// Predicciones del ensemble en dims extra (FusedPrediction.outcomes).
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub predicted_outcomes: BTreeMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ViabilityOutcome {
    pub id: Uuid,
    pub project_id: String,
    /// Filtros de matching (todos opcionales; al menos uno requerido):
    /// assessment_id exacto > domain+subject > domain+metric > domain.
    #[serde(default)]
    pub assessment_id: Option<Uuid>,
    #[serde(default)]
    pub domain: Option<DomainType>,
    #[serde(default)]
    pub subject: Option<String>,
    pub metric: String,
    pub value: f64,
    /// Período opcional ("2026-12", "Q1-2027", "post-lanzamiento").
    #[serde(default)]
    pub period: Option<String>,
    /// Fuente del dato ("real", "field_test", "postmortem", ...).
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
    state_dir().join("pending_viability.json")
}

fn outcomes_path() -> PathBuf {
    state_dir().join("viability_outcomes.jsonl")
}

fn load_pending() -> Vec<PendingViability> {
    std::fs::read_to_string(pending_path())
        .ok()
        .and_then(|c| serde_json::from_str(&c).ok())
        .unwrap_or_default()
}

fn save_pending(items: &[PendingViability]) {
    let path = pending_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = std::fs::write(&path, json);
    }
}

fn append_outcome(outcome: &ViabilityOutcome) {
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

fn load_outcomes(limit: usize) -> Vec<ViabilityOutcome> {
    let content = match std::fs::read_to_string(outcomes_path()) {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };
    let mut items: Vec<ViabilityOutcome> = content
        .lines()
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();
    items.sort_by(|a, b| b.reported_at.cmp(&a.reported_at));
    items.truncate(limit);
    items
}

// ============================================================================
// HELPERS
// ============================================================================

fn str_field<'a>(body: &'a serde_json::Value, key: &str) -> Option<&'a str> {
    body.get(key).and_then(|v| v.as_str())
}

fn num_field(body: &serde_json::Value, key: &str) -> Option<f64> {
    body.get(key).and_then(|v| v.as_f64())
}

fn features_field(body: &serde_json::Value) -> HashMap<String, f64> {
    body.get("features")
        .and_then(|f| f.as_object())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_f64().map(|n| (k.clone(), n)))
                .collect()
        })
        .unwrap_or_default()
}

/// Parsea un DomainType desde string: acepta la variante exacta
/// ("CivilEngineering") o snake_case/kebab ("civil_engineering",
/// "civil-engineering") → PascalCase antes de matchear.
fn parse_domain(raw: &str) -> Option<DomainType> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    // Intento directo (variante serde).
    if let Ok(d) = serde_json::from_str::<DomainType>(&format!("\"{}\"", trimmed)) {
        return Some(d);
    }
    // snake_case / kebab-case / space → PascalCase.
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

fn domain_field(body: &serde_json::Value) -> Result<DomainType, actix_web::HttpResponse> {
    match str_field(body, "domain") {
        Some(d) => parse_domain(d).ok_or_else(|| {
            actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("domain desconocido: '{}' — usar variante DomainType (ej CivilEngineering, Health, MaterialsEngineering)", d)
            }))
        }),
        None => Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "campo requerido: domain"
        }))),
    }
}

fn project_field(body: &serde_json::Value) -> String {
    str_field(body, "project_id")
        .map(str::to_string)
        .unwrap_or_else(|| "default".to_string())
}

fn metric_field(body: &serde_json::Value) -> Result<String, actix_web::HttpResponse> {
    let metric = str_field(body, "metric")
        .map(str::to_string)
        .unwrap_or_else(|| DEFAULT_METRIC.to_string());
    if metric_allowed(&metric) {
        Ok(metric)
    } else {
        Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": format!("metric inválida: '{}' (snake_case, custom:* o viability_*, máx 64 chars)", metric)
        })))
    }
}

fn subject_field(body: &serde_json::Value) -> Result<String, actix_web::HttpResponse> {
    match str_field(body, "subject") {
        Some(s) if !s.trim().is_empty() => Ok(s.trim().to_string()),
        _ => Err(actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "campo requerido: subject (la cosa evaluada, texto libre)"
        }))),
    }
}

// ============================================================================
// LÓGICA
// ============================================================================

/// POST /api/v1/viability/assess — corre el ensemble del dominio y crea
/// el pending. Devuelve fused + members + pending_id + evidence.
/// Si no hay backends que opinen → status "no_backends" honesto (se puede
/// registrar la evaluación manual vía /predictions).
pub async fn assess(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
    let domain = match domain_field(&body) {
        Ok(d) => d,
        Err(r) => return r,
    };
    let subject = match subject_field(&body) {
        Ok(s) => s,
        Err(r) => return r,
    };
    let metric = match metric_field(&body) {
        Ok(m) => m,
        Err(r) => return r,
    };
    let features = features_field(&body);
    let horizon_days = num_field(&body, "horizon_days")
        .map(|v| v.max(0.0) as i64)
        .unwrap_or(30);

    let ctx = PredictionContext {
        domain: Some(domain),
        features: features.clone(),
        timestamp: None,
    };
    let members = ensemble_shared().collect_members(&ctx);
    let Some(fused) = ensemble_shared().fuse(Some(domain), &members) else {
        return actix_web::HttpResponse::Ok().json(serde_json::json!({
            "status": "no_backends",
            "domain": domain,
            "note": "Ningún backend pudo predecir para este dominio (cold-start). Podés registrar la evaluación manual vía POST /api/v1/viability/predictions.",
        }));
    };

    let now = Utc::now();
    let pending = PendingViability {
        id: Uuid::new_v4(),
        project_id: project_field(&body),
        domain,
        subject,
        metric,
        predicted_value: fused.predicted_impact,
        horizon_days,
        resolve_after: now + Duration::days(horizon_days),
        created_at: now,
        confidence_pct: fused.confidence_pct,
        features,
        method_id: "ensemble".to_string(),
        ensemble_members: members.clone(),
        predicted_outcomes: fused.outcomes.clone(),
    };

    let mut items = load_pending();
    items.push(pending.clone());
    save_pending(&items);

    info!(
        "[ViabilityOracle] assess {} → {}={} ({} members, conf {}%)",
        pending.id, pending.domain_debug(), pending.predicted_value,
        members.len(), pending.confidence_pct
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "assessed",
        "assessment": pending,
        "fused": fused,
        "members": members,
        "resolve_after": pending.resolve_after,
    }))
}

impl PendingViability {
    fn domain_debug(&self) -> String {
        format!("{:?}", self.domain)
    }
}

/// POST /api/v1/viability/predictions — registro manual de una evaluación
/// (la predicción viene de otro lado: humano, LLM, otro oráculo).
pub async fn register_prediction(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
    let domain = match domain_field(&body) {
        Ok(d) => d,
        Err(r) => return r,
    };
    let subject = match subject_field(&body) {
        Ok(s) => s,
        Err(r) => return r,
    };
    let metric = match metric_field(&body) {
        Ok(m) => m,
        Err(r) => return r,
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
    let pending = PendingViability {
        id: Uuid::new_v4(),
        project_id: project_field(&body),
        domain,
        subject,
        metric,
        predicted_value,
        horizon_days,
        resolve_after: now + Duration::days(horizon_days),
        created_at: now,
        confidence_pct: num_field(&body, "confidence_pct").unwrap_or(50.0),
        features: features_field(&body),
        method_id: str_field(&body, "method_id")
            .map(str::to_string)
            .unwrap_or_else(|| "manual".to_string()),
        ensemble_members: Vec::new(),
        predicted_outcomes: BTreeMap::new(),
    };

    let mut items = load_pending();
    items.push(pending.clone());
    save_pending(&items);

    info!(
        "[ViabilityOracle] predicción manual {} → {:?}::{}={} en {}d",
        pending.id, pending.domain, pending.metric, pending.predicted_value, horizon_days
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "registered",
        "assessment": pending,
        "resolve_after": pending.resolve_after,
    }))
}

/// ¿El pendiente matchea los filtros del outcome? Todos los filtros
/// provistos deben cumplirse; los ausentes no restringen.
fn pending_matches(p: &PendingViability, o: &ViabilityOutcome, now: DateTime<Utc>) -> bool {
    if let Some(aid) = o.assessment_id {
        if p.id != aid {
            return false;
        }
    }
    if let Some(d) = o.domain {
        if p.domain != d {
            return false;
        }
    }
    if let Some(s) = &o.subject {
        if p.subject != *s {
            return false;
        }
    }
    if p.metric != o.metric {
        return false;
    }
    if p.project_id != o.project_id {
        return false;
    }
    o.force || now >= p.resolve_after
}

/// POST /api/v1/viability/outcomes — reporta el actual y resuelve pendientes.
pub async fn report_outcome(body: web::Json<serde_json::Value>) -> actix_web::HttpResponse {
    let metric = match metric_field(&body) {
        Ok(m) => m,
        Err(r) => return r,
    };
    let value = match num_field(&body, "value") {
        Some(v) => v,
        None => {
            return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                "error": "campo requerido: value (número)"
            }))
        }
    };

    // Domain es opcional pero al menos un selector debe venir.
    let domain = match str_field(&body, "domain") {
        Some(d) => match parse_domain(d) {
            Some(dom) => Some(dom),
            None => {
                return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
                    "error": format!("domain desconocido: '{}'", d)
                }))
            }
        },
        None => None,
    };
    let assessment_id = body
        .get("assessment_id")
        .and_then(|v| v.as_str())
        .and_then(|s| Uuid::parse_str(s).ok());
    let subject = str_field(&body, "subject").map(str::to_string);

    if assessment_id.is_none() && domain.is_none() && subject.is_none() {
        return actix_web::HttpResponse::BadRequest().json(serde_json::json!({
            "error": "se requiere al menos un selector: assessment_id | domain | subject (para no resolver todo el store por accidente)"
        }));
    }

    let now = Utc::now();
    let outcome = ViabilityOutcome {
        id: Uuid::new_v4(),
        project_id: project_field(&body),
        assessment_id,
        domain,
        subject,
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

    let mut pending = load_pending();
    let mut resolved_ids: Vec<Uuid> = Vec::new();
    let mut keep: Vec<PendingViability> = Vec::new();

    for p in pending.drain(..) {
        if pending_matches(&p, &outcome, now) {
            resolved_ids.push(p.id);
            record_resolution(&p, &outcome);
        } else {
            keep.push(p);
        }
    }
    save_pending(&keep);

    info!(
        "[ViabilityOracle] outcome {} → {}={} ({} pendientes resueltos)",
        outcome.id, outcome.metric, outcome.value, resolved_ids.len()
    );

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "status": "recorded",
        "outcome": outcome,
        "resolved_assessments": resolved_ids.len(),
        "resolved_ids": resolved_ids,
        "pending_remaining": keep.len(),
    }))
}

fn record_resolution(p: &PendingViability, outcome: &ViabilityOutcome) {
    let tolerance = outcome.tolerance_pct.unwrap_or(0.25);
    let denom = outcome.value.abs().max(1.0);
    let deviation = (p.predicted_value - outcome.value).abs() / denom;
    let was_successful = deviation <= tolerance;

    let mut features = p.features.clone();
    features.insert("horizon_days".to_string(), p.horizon_days as f64);
    features.insert(
        "project_default".to_string(),
        if p.project_id == "default" { 1.0 } else { 0.0 },
    );
    // Longitud del subject como proxy de complejidad textual (barato,
    // numérico — el texto completo no entra al dataset ML).
    features.insert("subject_len".to_string(), p.subject.len() as f64);

    let mut record = PredictionExecutionRecord {
        prediction_id: p.id,
        domain: p.domain,
        predicted_impact: p.predicted_value,
        actual_impact: outcome.value,
        predicted_cost: 0.0,
        actual_cost: 0.0,
        predicted_time_hours: 0.0,
        actual_time_hours: 0.0,
        confidence_pct: p.confidence_pct,
        was_successful,
        executed_at: outcome.reported_at,
        method_id: Some(format!(
            "viability_oracle:{}",
            if p.method_id.is_empty() {
                "manual"
            } else {
                &p.method_id
            }
        )),
        features,
        ensemble_members: p.ensemble_members.clone(),
        outcomes: BTreeMap::new(),
    };
    // La métrica de viabilidad es una dimensión nombrada propia
    // (viability_score, cost_estimate_usd, custom_x...): el outcome real
    // alimenta metrics/Hedge/ML/searcher por dim sin depender del triple.
    record.set_outcome(&metric_dim(&p.metric), p.predicted_value, outcome.value);
    learning_engine_shared().record_execution(record);
}

/// GET /api/v1/viability/status — pendientes + outcomes + accuracy por dominio.
pub async fn status() -> actix_web::HttpResponse {
    let pending = load_pending();
    let outcomes = load_outcomes(50);

    let mut pending_by_domain: HashMap<String, usize> = HashMap::new();
    let mut pending_by_project: HashMap<String, usize> = HashMap::new();
    let mut pending_by_metric: HashMap<String, usize> = HashMap::new();
    let mut domains: Vec<DomainType> = Vec::new();
    for p in &pending {
        let key = format!("{:?}", p.domain);
        *pending_by_domain.entry(key.clone()).or_insert(0) += 1;
        *pending_by_project.entry(p.project_id.clone()).or_insert(0) += 1;
        *pending_by_metric.entry(p.metric.clone()).or_insert(0) += 1;
        if !domains.contains(&p.domain) {
            domains.push(p.domain);
        }
    }

    // Accuracy por dominio con pendientes (o todos si hay outcomes).
    let mut accuracy: HashMap<String, serde_json::Value> = HashMap::new();
    let engine = learning_engine_shared();
    for d in &domains {
        let m = engine.get_domain_metrics(*d);
        accuracy.insert(
            format!("{:?}", d),
            serde_json::json!({
                "prediction_accuracy_pct": m.prediction_accuracy_pct,
                "impact_estimate_accuracy_pct": m.impact_estimate_accuracy_pct,
                "confidence_calibration": m.confidence_calibration,
                "total_predictions_made": m.total_predictions_made,
                "total_predictions_executed": m.total_predictions_executed,
            }),
        );
    }

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "engine": "viability_oracle",
        "pending_total": pending.len(),
        "pending_by_domain": pending_by_domain,
        "pending_by_metric": pending_by_metric,
        "pending_by_project": pending_by_project,
        "pending_sample": pending.iter().take(10).collect::<Vec<_>>(),
        "outcomes_recent": outcomes,
        "accuracy_by_domain": accuracy,
        "default_metric": DEFAULT_METRIC,
    }))
}

/// GET /api/v1/viability/pending?project_id=X&domain=Y — evaluaciones abiertas.
pub async fn list_pending(query: web::Query<HashMap<String, String>>) -> actix_web::HttpResponse {
    let project = query.get("project_id").cloned();
    let domain = query.get("domain").and_then(|d| parse_domain(d));
    let all = load_pending();
    let pending: Vec<&PendingViability> = all
        .iter()
        .filter(|p| project.as_deref().is_none_or(|pid| p.project_id == pid))
        .filter(|p| domain.is_none_or(|d| p.domain == d))
        .collect();
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "pending": pending,
        "total": pending.len(),
    }))
}

/// GET /api/v1/viability/outcomes?limit=50 — historial de actuals.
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

// ============================================================================
// ROUTER
// ============================================================================

pub fn configure_viability_oracle(cfg: &mut actix_web::web::ServiceConfig) {
    cfg.service(
        actix_web::web::scope("/api/v1/viability")
            .route("/assess", actix_web::web::post().to(assess))
            .route(
                "/predictions",
                actix_web::web::post().to(register_prediction),
            )
            .route(
                "/predictions",
                actix_web::web::get().to(list_pending),
            )
            .route("/outcomes", actix_web::web::post().to(report_outcome))
            .route("/outcomes", actix_web::web::get().to(list_outcomes))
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
    fn parse_domain_accepts_pascal_and_snake() {
        assert_eq!(
            parse_domain("CivilEngineering"),
            Some(DomainType::CivilEngineering)
        );
        assert_eq!(
            parse_domain("civil_engineering"),
            Some(DomainType::CivilEngineering)
        );
        assert_eq!(
            parse_domain("materials-engineering"),
            Some(DomainType::MaterialsEngineering)
        );
        assert_eq!(parse_domain("Health"), Some(DomainType::Health));
        assert_eq!(parse_domain("no_such_domain"), None);
        assert_eq!(parse_domain(""), None);
    }

    #[test]
    fn metric_allowed_rules() {
        assert!(metric_allowed("viability_score"));
        assert!(metric_allowed("custom:cost_usd"));
        assert!(metric_allowed("payback_years"));
        assert!(!metric_allowed(""));
        assert!(!metric_allowed("has space"));
        assert!(!metric_allowed(&"x".repeat(65)));
    }

    #[test]
    fn pending_matches_filters() {
        let p = PendingViability {
            id: Uuid::new_v4(),
            project_id: "default".into(),
            domain: DomainType::CivilEngineering,
            subject: "losa".into(),
            metric: "viability_score".into(),
            predicted_value: 0.7,
            horizon_days: 30,
            resolve_after: Utc::now() - Duration::days(1),
            created_at: Utc::now(),
            confidence_pct: 60.0,
            features: HashMap::new(),
            method_id: "manual".into(),
            ensemble_members: Vec::new(),
            predicted_outcomes: BTreeMap::new(),
        };
        let base = ViabilityOutcome {
            id: Uuid::new_v4(),
            project_id: "default".into(),
            assessment_id: None,
            domain: Some(DomainType::CivilEngineering),
            subject: None,
            metric: "viability_score".into(),
            value: 0.8,
            period: None,
            source: "test".into(),
            tolerance_pct: None,
            force: false,
            reported_at: Utc::now(),
        };
        let now = Utc::now();
        assert!(pending_matches(&p, &base, now));

        // domain equivocado → no matchea
        let mut o2 = base.clone();
        o2.domain = Some(DomainType::Health);
        assert!(!pending_matches(&p, &o2, now));

        // subject distinto → no matchea
        let mut o3 = base.clone();
        o3.domain = None;
        o3.subject = Some("otra cosa".into());
        assert!(!pending_matches(&p, &o3, now));

        // métrica distinta → no matchea
        let mut o4 = base.clone();
        o4.metric = "cost_usd".into();
        assert!(!pending_matches(&p, &o4, now));

        // no maduro sin force → no matchea
        let mut p2 = p.clone();
        p2.resolve_after = Utc::now() + Duration::days(10);
        assert!(!pending_matches(&p2, &base, now));
        let mut o5 = base.clone();
        o5.force = true;
        assert!(pending_matches(&p2, &o5, now));

        // assessment_id exacto
        let mut o6 = base.clone();
        o6.assessment_id = Some(p.id);
        assert!(pending_matches(&p, &o6, now));
    }
}
