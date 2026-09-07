//! Rule Engine REST API endpoints
//!
//! Provides high-frequency rule evaluation with idempotency suppression.

use actix_web::{web, HttpResponse, Responder, Scope};
use crate::modules::rule_engine::{AutomationRule, EvaluationContext, RuleEngine, RuleEvaluationSummary};
use serde::Deserialize;
use std::sync::Mutex;

#[derive(Debug, Deserialize)]
pub struct EvaluateRulesRequest {
    pub context: EvaluationContext,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRuleRequest {
    pub rule: AutomationRule,
}

pub struct RuleEngineState {
    pub engine: Mutex<RuleEngine>,
}

impl Default for RuleEngineState {
    fn default() -> Self {
        Self {
            engine: Mutex::new(RuleEngine::new()),
        }
    }
}

pub async fn evaluate_rules(
    state: web::Data<RuleEngineState>,
    req: web::Json<EvaluateRulesRequest>,
) -> impl Responder {
    let mut engine = state.engine.lock().unwrap();
    let summary: RuleEvaluationSummary = engine.evaluate(&req.context);

    HttpResponse::Ok().json(summary)
}

pub async fn register_rule(
    state: web::Data<RuleEngineState>,
    req: web::Json<RegisterRuleRequest>,
) -> impl Responder {
    let mut engine = state.engine.lock().unwrap();
    engine.register_rule(req.rule.clone());

    HttpResponse::Ok().json(serde_json::json!({
        "status": "registered",
        "rule_id": req.rule.id
    }))
}

pub fn rule_routes() -> Scope {
    web::scope("/rules")
        .route("/evaluate", web::post().to(evaluate_rules))
        .route("/register", web::post().to(register_rule))
}
