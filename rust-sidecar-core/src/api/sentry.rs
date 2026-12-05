//! Security Sentry API — superpoder Security Sentry real sobre `:8091`.
//!
//! Expone el pipeline completo del superpoder (detectar → clasificar →
//! proponer fix/redacción → verificar):
//! - `GET  /api/v1/sentry/status` (+ aliases `/api/v1/agent/sentry/status` y `/api/agent/sentry/status`)
//! - `GET  /api/v1/sentry/audit-log`
//! - `POST /api/v1/sentry/validate-path`
//! - `POST /api/v1/sentry/scan-content`
//! - `POST /api/v1/sentry/kill-switch`

use crate::modules::intelligence_engine::DpiPatternDatabaseEngine;
use crate::modules::security_sentry::{AccessStatus, SecuritySentry};
use actix_web::{web, HttpResponse};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct ValidatePathRequest {
    pub path: String,
}

#[derive(Debug, Deserialize)]
pub struct ScanContentRequest {
    pub content: String,
    #[serde(default)]
    pub propose_fix: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct KillSwitchRequest {
    /// "activate" | "deactivate" | "toggle" | "status"
    #[serde(default = "default_status_action")]
    pub action: String,
}

fn default_status_action() -> String {
    "status".to_string()
}

pub async fn sentry_status(sentry: web::Data<Arc<SecuritySentry>>) -> HttpResponse {
    let kill_switch = sentry.is_kill_switch_active();
    let audit_log = sentry.get_audit_log();
    let blocked_count = audit_log
        .iter()
        .filter(|e| {
            matches!(
                e.status,
                AccessStatus::AccessDenied | AccessStatus::KillSwitchActive
            )
        })
        .count();
    let recent_violations: Vec<_> = audit_log
        .iter()
        .rev()
        .filter(|e| {
            matches!(
                e.status,
                AccessStatus::AccessDenied | AccessStatus::KillSwitchActive
            )
        })
        .take(10)
        .cloned()
        .collect();

    HttpResponse::Ok().json(json!({
        "is_armed": true,
        "kill_switch_active": kill_switch,
        "state_label": if kill_switch { "LOCKDOWN" } else { "ACTIVE" },
        "protected_patterns": [".env*", ".git*", "keys/", "private_keys/", "secrets/", ".ssh/", "migrations/", "AGENTS.md", "credentials.*"],
        "audit_entries_total": audit_log.len(),
        "blocked_attempts_count": blocked_count,
        "recent_violations": recent_violations,
        "timestamp_ms": chrono::Utc::now().timestamp_millis(),
    }))
}

pub async fn audit_log(
    sentry: web::Data<Arc<SecuritySentry>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let limit = query
        .get("limit")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(50)
        .clamp(1, 500);
    let entries = sentry.get_audit_log();
    let total = entries.len();
    let recent: Vec<_> = entries.into_iter().rev().take(limit).collect();
    HttpResponse::Ok().json(json!({
        "total": total,
        "returned": recent.len(),
        "entries": recent,
    }))
}

pub async fn validate_path(
    sentry: web::Data<Arc<SecuritySentry>>,
    body: web::Json<ValidatePathRequest>,
) -> HttpResponse {
    let path = body.path.trim();
    if path.is_empty() {
        return HttpResponse::BadRequest().json(json!({
            "error": "INVALID_PATH",
            "message": "path must not be empty"
        }));
    }
    let status = sentry.validate_path_access(path);
    let hash = SecuritySentry::compute_path_hash(path);
    let allowed = matches!(status, AccessStatus::AuditLogged);
    let remediation = match status {
        AccessStatus::AuditLogged => None,
        AccessStatus::AccessDenied => Some("Ruta protegida: mover operación a archivo público o leer configuración vía variables de entorno inyectadas sin exponer el archivo."),
        AccessStatus::KillSwitchActive => Some("Kill-switch global activo: desactivar vía POST /api/v1/sentry/kill-switch con action=deactivate tras validar el incidente."),
        AccessStatus::ValidationError => Some("Error de validación de ruta."),
    };
    HttpResponse::Ok().json(json!({
        "path": path,
        "path_sha256": hash,
        "status": status,
        "allowed": allowed,
        "remediation": remediation,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

/// Detecta secretos/PII con DPI, clasifica el riesgo, propone redacción
/// determinista y verifica que el contenido propuesto quede limpio.
pub async fn scan_content(body: web::Json<ScanContentRequest>) -> HttpResponse {
    let dpi = DpiPatternDatabaseEngine::new();
    let detected = dpi.scan_content(&body.content);
    let risk_score = dpi.calculate_risk_score(&body.content);
    let findings: Vec<_> = detected
        .iter()
        .map(|p| {
            json!({
                "pattern": p.name,
                "severity": p.severity,
            })
        })
        .collect();

    let propose_fix = body.propose_fix.unwrap_or(true);
    let (proposed_redacted, verified_clean) = if propose_fix && !detected.is_empty() {
        let mut redacted = body.content.clone();
        for p in &detected {
            if let Ok(re) = regex::Regex::new(&p.regex_pattern) {
                redacted = re
                    .replace_all(&redacted, format!("[REDACTED:{}]", p.name))
                    .to_string();
            }
        }
        let residual = dpi.scan_content(&redacted);
        (Some(redacted), Some(residual.is_empty()))
    } else {
        (None, Some(detected.is_empty()))
    };

    HttpResponse::Ok().json(json!({
        "clean": detected.is_empty(),
        "risk_score": risk_score,
        "findings_count": findings.len(),
        "findings": findings,
        "proposed_redacted_content": proposed_redacted,
        "verified_fix_clean": verified_clean,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub async fn kill_switch(
    sentry: web::Data<Arc<SecuritySentry>>,
    body: web::Json<KillSwitchRequest>,
) -> HttpResponse {
    let state = match body.action.trim().to_ascii_lowercase().as_str() {
        "activate" => {
            sentry.activate_kill_switch();
            sentry.is_kill_switch_active()
        }
        "deactivate" => {
            sentry.deactivate_kill_switch();
            sentry.is_kill_switch_active()
        }
        "toggle" => sentry.toggle_kill_switch(),
        "status" => sentry.is_kill_switch_active(),
        other => {
            return HttpResponse::BadRequest().json(json!({
                "error": "INVALID_ACTION",
                "message": format!("action '{}' inválida; usar activate|deactivate|toggle|status", other)
            }));
        }
    };
    HttpResponse::Ok().json(json!({
        "kill_switch_active": state,
        "state_label": if state { "LOCKDOWN" } else { "ACTIVE" },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/sentry")
            .route("/status", web::get().to(sentry_status))
            .route("/audit-log", web::get().to(audit_log))
            .route("/validate-path", web::post().to(validate_path))
            .route("/scan-content", web::post().to(scan_content))
            .route("/kill-switch", web::post().to(kill_switch)),
    )
    .route("/api/v1/agent/sentry/status", web::get().to(sentry_status))
    .route("/api/agent/sentry/status", web::get().to(sentry_status));
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn sentry_endpoints_wire_real_state_and_dpi() {
        let sentry = Arc::new(SecuritySentry::new());
        sentry.deactivate_kill_switch();
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(sentry.clone()))
                .configure(configure),
        )
        .await;

        let deny = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/sentry/validate-path")
                .set_json(json!({ "path": ".env.production" }))
                .to_request(),
        )
        .await;
        assert_eq!(deny.status(), StatusCode::OK);
        let deny_json: serde_json::Value = test::read_body_json(deny).await;
        assert_eq!(deny_json["allowed"], json!(false));
        assert!(deny_json["remediation"].is_string());

        let status = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/agent/sentry/status")
                .to_request(),
        )
        .await;
        let status_json: serde_json::Value = test::read_body_json(status).await;
        assert!(status_json["blocked_attempts_count"].as_u64().unwrap_or(0) >= 1);

        let scan = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/sentry/scan-content")
                .set_json(json!({ "content": "contact admin@byebut.com" }))
                .to_request(),
        )
        .await;
        assert_eq!(scan.status(), StatusCode::OK);
        let scan_json: serde_json::Value = test::read_body_json(scan).await;
        assert_eq!(scan_json["clean"], json!(false));
        assert_eq!(scan_json["verified_fix_clean"], json!(true));
    }
}
