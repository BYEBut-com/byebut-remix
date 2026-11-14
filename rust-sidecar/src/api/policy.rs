//! Policy Validator API endpoints

use crate::modules::policy_validator::{AuditLog, PolicyRule, PolicyValidation, PolicyValidator};
use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct CreatePolicyRequest {
    organization_id: String,
    rule_type: String,
    parameters: serde_json::Value,
    legal_references: Vec<String>,
}

#[derive(Serialize)]
struct PolicyResponse {
    id: String,
    status: String,
    data: PolicyRule,
}

#[derive(Serialize)]
struct ComplianceResponse {
    organization_id: String,
    data: PolicyValidation,
}

pub async fn create_policy(
    _validator: web::Data<std::sync::Mutex<PolicyValidator>>,
    req: web::Json<CreatePolicyRequest>,
) -> impl Responder {
    let rule_type = match req.rule_type.as_str() {
        "night_curfew" => crate::modules::policy_validator::RuleType::NightCurfew,
        "deep_focus" => crate::modules::policy_validator::RuleType::DeepFocus,
        "ergonomic_break" => crate::modules::policy_validator::RuleType::ErgonomicBreak,
        "no_commute_day" => crate::modules::policy_validator::RuleType::NoCommuteDay,
        custom => crate::modules::policy_validator::RuleType::Custom(custom.to_string()),
    };

    let rule = PolicyRule {
        id: uuid::Uuid::new_v4().to_string(),
        organization_id: req.organization_id.clone(),
        rule_type,
        parameters: req.parameters.clone(),
        enabled: true,
        legal_references: req.legal_references.clone(),
        created_at: Utc::now(),
    };

    HttpResponse::Ok().json(PolicyResponse {
        id: rule.id.clone(),
        status: "created".to_string(),
        data: rule,
    })
}

pub async fn validate_compliance(
    validator: web::Data<std::sync::Mutex<PolicyValidator>>,
    path: web::Path<String>,
) -> impl Responder {
    let organization_id = path.into_inner();
    // TODO [2026-10-10][devin]: Fetch policies from database
    let rules: Vec<PolicyRule> = vec![];

    match validator
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .validate_compliance(&organization_id, &rules)
    {
        Ok(validation) => HttpResponse::Ok().json(ComplianceResponse {
            organization_id,
            data: validation,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn validate_legal(
    validator: web::Data<std::sync::Mutex<PolicyValidator>>,
    path: web::Path<(String, String)>,
) -> impl Responder {
    let (organization_id, jurisdiction) = path.into_inner();
    match validator
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .validate_legal(&organization_id, &jurisdiction)
    {
        Ok(is_valid) => HttpResponse::Ok().json(serde_json::json!({
            "organization_id": organization_id,
            "jurisdiction": jurisdiction,
            "is_valid": is_valid
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn create_audit_log(
    validator: web::Data<std::sync::Mutex<PolicyValidator>>,
    req: web::Json<AuditLog>,
) -> impl Responder {
    match validator
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .create_audit_log(req.into_inner())
    {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "status": "created"
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn generate_report(
    validator: web::Data<std::sync::Mutex<PolicyValidator>>,
    path: web::Path<String>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let organization_id = path.into_inner();

    let period_start = query
        .get("period_start")
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(Utc::now);

    let period_end = query
        .get("period_end")
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(|| Utc::now() + chrono::Duration::days(30));

    match validator
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .generate_report(&organization_id, period_start, period_end)
    {
        Ok(report) => HttpResponse::Ok().json(serde_json::json!({
            "organization_id": organization_id,
            "report": report
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub fn policy_routes() -> actix_web::Scope {
    web::scope("/policy")
        .route("", web::post().to(create_policy))
        .route(
            "/{organization_id}/compliance",
            web::get().to(validate_compliance),
        )
        .route(
            "/{organization_id}/legal/{jurisdiction}",
            web::get().to(validate_legal),
        )
        .route("/audit-log", web::post().to(create_audit_log))
        .route("/{organization_id}/report", web::get().to(generate_report))
}
