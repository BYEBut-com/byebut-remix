//! Local AI NLP, Rule Engine y vista agregada del Core (`:8091`).
//!
//! Expone de verdad los superpoderes que vivían solo como librerías internas:
//! - `POST /api/v1/nlp/analyze` — clasificación de seguridad, sentimiento, idioma y DPI PII
//! - `POST /api/v1/rules/evaluate` — evaluación de `PolicyRule[]` (PolicyValidator)
//! - `POST /api/v1/agent/chat` + `/api/agent/chat` — evaluación determinista real (reemplaza Echo mock)
//! - `GET  /api/v1/core/overview` — snapshot unificado de los 5 Superpoderes + DRP + ZKP + SwarmGate
//! - `POST /api/v1/core/inspect` — análisis compuesto end-to-end (NLP + DPI + Sentry + Policy + CO2)

use crate::api::crypto::shared_crypto_engine;
use crate::modules::co2_tracker::{
    Co2CalculationParams, Co2Tracker, DeviceType, RegionalGridIntensity,
};
use crate::modules::drp_orchestrator::DrpOrchestrator;
use crate::modules::intelligence_engine::{DpiPatternDatabaseEngine, IntelligenceEngine};
use crate::modules::policy_validator::{PolicyRule, PolicyValidator};
use crate::modules::security_sentry::{AccessStatus, SecuritySentry};
use crate::swarm_integration;
use actix_web::{web, HttpRequest, HttpResponse};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::{Arc, OnceLock};

fn shared_intelligence() -> &'static IntelligenceEngine {
    static ENGINE: OnceLock<IntelligenceEngine> = OnceLock::new();
    ENGINE.get_or_init(IntelligenceEngine::new)
}

#[derive(Debug, Deserialize)]
pub struct NlpAnalyzeRequest {
    pub text: String,
    #[serde(default)]
    pub include_dpi: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct RulesEvaluateRequest {
    #[serde(default = "default_org")]
    pub organization_id: String,
    pub rules: Vec<PolicyRule>,
}

fn default_org() -> String {
    "default-org".to_string()
}

#[derive(Debug, Deserialize)]
pub struct CoreInspectRequest {
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub path: Option<String>,
    #[serde(default)]
    pub organization_id: Option<String>,
    #[serde(default)]
    pub rules: Vec<PolicyRule>,
    #[serde(default)]
    pub screen_time_hours: Option<f64>,
    #[serde(default)]
    pub device_type: Option<String>,
}

pub async fn nlp_analyze(body: web::Json<NlpAnalyzeRequest>) -> HttpResponse {
    if body.text.trim().is_empty() {
        return HttpResponse::BadRequest().json(json!({
            "error": "EMPTY_TEXT",
            "message": "text must not be empty"
        }));
    }
    let engine = shared_intelligence();
    let safety = engine.evaluate(&body.text);
    let sentiment = engine.analyze_sentiment(&body.text);
    let include_dpi = body.include_dpi.unwrap_or(true);
    let (dpi_findings, dpi_risk_score) = if include_dpi {
        let dpi = DpiPatternDatabaseEngine::new();
        let found: Vec<_> = dpi
            .scan_content(&body.text)
            .into_iter()
            .map(|p| json!({ "pattern": p.name, "severity": p.severity }))
            .collect();
        let score = dpi.calculate_risk_score(&body.text);
        (found, score)
    } else {
        (Vec::new(), 0.0)
    };

    HttpResponse::Ok().json(json!({
        "safety": safety,
        "sentiment": sentiment,
        "dpi": {
            "findings_count": dpi_findings.len(),
            "findings": dpi_findings,
            "exfiltration_risk_score": dpi_risk_score,
        },
        "processing_stats": engine.get_processing_stats(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub async fn rules_evaluate(
    validator: web::Data<Arc<PolicyValidator>>,
    body: web::Json<RulesEvaluateRequest>,
) -> HttpResponse {
    match validator.validate_compliance(&body.organization_id, &body.rules) {
        Ok(validation) => HttpResponse::Ok().json(json!({
            "organization_id": body.organization_id,
            "rules_evaluated": body.rules.len(),
            "validation": validation,
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": "POLICY_VALIDATION_FAILED",
            "details": e.to_string(),
        })),
    }
}

/// Reemplazo determinista real de `/api/v1/agent/chat` (antes era Echo mock).
pub async fn agent_chat_intelligent(_req: HttpRequest, body: web::Bytes) -> HttpResponse {
    let Ok(body_str) = std::str::from_utf8(&body) else {
        return HttpResponse::BadRequest()
            .json(json!({ "error": "Invalid UTF-8 in request body" }));
    };
    let Ok(request_json) = serde_json::from_str::<Value>(body_str) else {
        return HttpResponse::BadRequest().json(json!({ "error": "Invalid JSON in request body" }));
    };
    let message = request_json
        .get("message")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if message.is_empty() {
        return HttpResponse::BadRequest().json(json!({ "error": "message must not be empty" }));
    }

    let engine = shared_intelligence();
    let safety = engine.evaluate(message);
    let sentiment = engine.analyze_sentiment(message);
    let dpi = DpiPatternDatabaseEngine::new();
    let dpi_risk = dpi.calculate_risk_score(message);

    let summary = format!(
        "Evaluación local completada: riesgo={:?}, acción={:?}, sentimiento={:?}, dpi_risk={:.2}",
        safety.risk_level, safety.recommended_action, sentiment.sentiment, dpi_risk
    );

    HttpResponse::Ok().json(json!({
        "success": true,
        "response": summary,
        "agent": "ByeBut Core IntelligenceEngine",
        "safety": safety,
        "sentiment": sentiment,
        "dpi_risk_score": dpi_risk,
        "timestamp_ms": chrono::Utc::now().timestamp_millis(),
        "tier": request_json.get("tier").cloned().unwrap_or_else(|| json!("consumer")),
    }))
}

pub async fn core_overview(
    sentry: web::Data<Arc<SecuritySentry>>,
    drp: web::Data<Arc<DrpOrchestrator>>,
) -> HttpResponse {
    let intel = shared_intelligence();
    let drp_status = drp.status();
    let crypto_keys = shared_crypto_engine().key_ring_entries().len();
    let swarm_gate_ready = swarm_integration::get_harness().is_some();

    HttpResponse::Ok().json(json!({
        "service": "rust-sidecar-core",
        "superpowers": {
            "local_ai_nlp": {
                "ready": true,
                "stats": intel.get_processing_stats(),
                "endpoints": ["/api/v1/nlp/analyze", "/api/v1/agent/chat"],
            },
            "crypto_envelope": {
                "ready": true,
                "keyring_entries": crypto_keys,
                "endpoints": ["/api/v1/crypto/status", "/api/v1/crypto/keyring", "/api/v1/crypto/verify-envelope"],
            },
            "rule_engine": {
                "ready": true,
                "endpoints": ["/api/v1/rules/evaluate"],
            },
            "co2_tracker": {
                "ready": true,
                "endpoints": ["/api/v1/co2/calculate-savings", "/api/v1/co2/track", "/api/v1/co2/validate-credit", "/api/v1/co2/batch-process"],
            },
            "security_sentry": {
                "ready": true,
                "kill_switch_active": sentry.is_kill_switch_active(),
                "audit_entries": sentry.audit_log_count(),
                "endpoints": ["/api/v1/sentry/status", "/api/v1/sentry/validate-path", "/api/v1/sentry/scan-content", "/api/v1/sentry/kill-switch"],
            },
        },
        "drp": drp_status,
        "swarm_gate_initialized": swarm_gate_ready,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Capacidad agregada: compone NLP + DPI + Sentry + Policy + CO2 en un solo llamado.
pub async fn core_inspect(
    sentry: web::Data<Arc<SecuritySentry>>,
    validator: web::Data<Arc<PolicyValidator>>,
    co2: web::Data<Arc<Co2Tracker>>,
    body: web::Json<CoreInspectRequest>,
) -> HttpResponse {
    let mut out = json!({
        "service": "rust-sidecar-core",
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });

    if let Some(text) = body.text.as_deref().filter(|t| !t.trim().is_empty()) {
        let engine = shared_intelligence();
        let dpi = DpiPatternDatabaseEngine::new();
        let dpi_hits: Vec<_> = dpi
            .scan_content(text)
            .into_iter()
            .map(|p| json!({ "pattern": p.name, "severity": p.severity }))
            .collect();
        out["nlp"] = json!({
            "safety": engine.evaluate(text),
            "sentiment": engine.analyze_sentiment(text),
            "dpi_findings": dpi_hits,
            "dpi_risk_score": dpi.calculate_risk_score(text),
        });
    }

    if let Some(path) = body.path.as_deref().filter(|p| !p.trim().is_empty()) {
        let status = sentry.validate_path_access(path);
        out["sentry"] = json!({
            "path": path,
            "status": status,
            "allowed": matches!(status, AccessStatus::AuditLogged),
            "kill_switch_active": sentry.is_kill_switch_active(),
        });
    }

    if !body.rules.is_empty() {
        let org = body.organization_id.as_deref().unwrap_or("default-org");
        if let Ok(validation) = validator.validate_compliance(org, &body.rules) {
            out["rules"] = json!(validation);
        }
    }

    if let Some(hours) = body
        .screen_time_hours
        .filter(|h| h.is_finite() && (0.0..=24.0).contains(h))
    {
        let dev = match body.device_type.as_deref().unwrap_or("laptop") {
            "smartphone" => DeviceType::Smartphone,
            "tablet" => DeviceType::Tablet,
            "desktop" => DeviceType::Desktop,
            "smart_tv" | "tv" => DeviceType::SmartTv,
            "server" => DeviceType::Server,
            _ => DeviceType::Laptop,
        };
        let params = Co2CalculationParams {
            screen_time_hours: hours,
            energy_efficiency: dev.average_power_kwh_per_hour(),
            carbon_intensity: RegionalGridIntensity::GlobalAverage.factor(),
            device_type: dev,
        };
        if let Ok(savings) = co2.calculate_savings(&params) {
            out["co2"] = json!(savings);
        }
    }

    HttpResponse::Ok().json(out)
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route("/api/v1/nlp/analyze", web::post().to(nlp_analyze))
        .route("/api/v1/rules/evaluate", web::post().to(rules_evaluate))
        .route("/api/v1/core/overview", web::get().to(core_overview))
        .route("/api/v1/core/inspect", web::post().to(core_inspect))
        .route("/api/v1/agent/chat", web::post().to(agent_chat_intelligent))
        .route("/api/agent/chat", web::post().to(agent_chat_intelligent));
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn core_inspect_composes_multiple_superpowers() {
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(Arc::new(SecuritySentry::new())))
                .app_data(web::Data::new(Arc::new(PolicyValidator::new())))
                .app_data(web::Data::new(Arc::new(Co2Tracker::new())))
                .app_data(web::Data::new(Arc::new(DrpOrchestrator::new())))
                .configure(configure),
        )
        .await;

        let resp = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/core/inspect")
                .set_json(json!({
                    "text": "I feel happy today!",
                    "path": "src/main.rs",
                    "screen_time_hours": 2.0,
                    "device_type": "laptop"
                }))
                .to_request(),
        )
        .await;
        assert_eq!(resp.status(), StatusCode::OK);
        let v: Value = test::read_body_json(resp).await;
        assert!(v.get("nlp").is_some());
        assert_eq!(v["sentry"]["allowed"], json!(true));
        assert!(v["co2"]["avoided_kg"].as_f64().unwrap_or(0.0) > 0.0);
    }
}
