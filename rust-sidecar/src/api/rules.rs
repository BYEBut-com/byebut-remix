//! Rule Engine REST API endpoints
//!
//! Provides high-frequency rule evaluation with idempotency suppression.

use crate::modules::intelligence_engine::{
    DPIContext, IntelligenceEngine, Rule as EngineRule, RuleAction as EngineRuleAction,
    RuleCondition, RuleEvaluationContext, RuleField, RuleOperator,
};
use actix_web::{web, HttpResponse, Responder, Scope};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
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
    pub engine: Mutex<IntelligenceEngine>,
    actions: Mutex<HashMap<String, RuleActionResponse>>,
}

impl Default for RuleEngineState {
    fn default() -> Self {
        Self {
            engine: Mutex::new(IntelligenceEngine::new()),
            actions: Mutex::new(HashMap::new()),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub condition: ConditionExpr,
    pub action: RuleAction,
    pub cooldown_seconds: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EvaluationContext {
    pub user_id: String,
    pub device_id: String,
    pub current_time: DateTime<Utc>,
    pub screen_time_minutes_today: f64,
    pub current_app_category: String,
    pub ai_risk_severity: u8,
    pub co2_saved_grams: f64,
    pub habit_streak_days: u32,
    pub packet_content_hash: Option<String>,
    pub sensitive_data_pattern_detected: Option<String>,
    pub exfiltration_risk_score: f64,
    pub destination_domain: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub enum ConditionExpr {
    And(Vec<ConditionExpr>),
    Or(Vec<ConditionExpr>),
    Not(Box<ConditionExpr>),
    Predicate {
        field: RuleFieldInput,
        operator: RuleOperatorInput,
        value: RuleValueInput,
    },
}

#[derive(Debug, Clone, Deserialize)]
pub enum RuleFieldInput {
    ScreenTimeMinutesToday,
    AppCategory,
    CurrentHour,
    DayOfWeek,
    AiRiskSeverity,
    Co2SavedGrams,
    HabitStreakDays,
    PacketContentHash,
    SensitiveDataPatternDetected,
    ExfiltrationRiskScore,
    DestinationDomain,
}

#[derive(Debug, Clone, Copy, Deserialize)]
pub enum RuleOperatorInput {
    GreaterThan,
    GreaterThanOrEqual,
    LessThan,
    LessThanOrEqual,
    Equal,
    NotEqual,
    InList,
    Contains,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum RuleValueInput {
    Number(f64),
    Text(String),
    Boolean(bool),
    List(Vec<String>),
}

#[derive(Debug, Clone, Deserialize)]
pub enum RuleAction {
    BlockCategory {
        category: String,
        duration_minutes: u32,
    },
    SendChildNudge {
        message: String,
    },
    NotifyParent {
        title: String,
        message: String,
        severity: String,
    },
    AwardBonusXp {
        points: u32,
        reason: String,
    },
    ActivateCurfew {
        strict_mode: bool,
    },
    BlockEgress {
        reason: String,
        port: u16,
        domain: String,
    },
    LogExfiltrationAttempt {
        pattern_detected: String,
        severity: String,
    },
    TriggerAlert {
        alert_type: String,
        details: String,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct RuleEvaluationSummary {
    pub rules_evaluated: usize,
    pub rules_matched: usize,
    pub actions_triggered: Vec<RuleActionResponse>,
    pub actions_suppressed_by_idempotency: usize,
    pub evaluation_micros: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleActionResponse {
    BlockApp,
    SendNotification,
    LogEvent,
    TriggerAlert,
    AdjustScreenTime,
    RewardUser,
    RequestParentApproval,
}

fn map_field(field: &RuleFieldInput) -> RuleField {
    match field {
        RuleFieldInput::ScreenTimeMinutesToday => RuleField::ScreenTimeMinutesToday,
        RuleFieldInput::AppCategory => RuleField::AppCategory,
        RuleFieldInput::CurrentHour => RuleField::CurrentHour,
        RuleFieldInput::DayOfWeek => RuleField::DayOfWeek,
        RuleFieldInput::AiRiskSeverity => RuleField::AiRiskSeverity,
        RuleFieldInput::Co2SavedGrams => RuleField::Co2SavedGrams,
        RuleFieldInput::HabitStreakDays => RuleField::HabitStreakDays,
        RuleFieldInput::PacketContentHash => RuleField::PacketContentHash,
        RuleFieldInput::SensitiveDataPatternDetected => RuleField::SensitiveDataPatternDetected,
        RuleFieldInput::ExfiltrationRiskScore => RuleField::ExfiltrationRiskScore,
        RuleFieldInput::DestinationDomain => RuleField::DestinationDomain,
    }
}

fn map_operator(operator: RuleOperatorInput) -> RuleOperator {
    match operator {
        RuleOperatorInput::GreaterThan => RuleOperator::GreaterThan,
        RuleOperatorInput::GreaterThanOrEqual => RuleOperator::GreaterThanOrEqual,
        RuleOperatorInput::LessThan => RuleOperator::LessThan,
        RuleOperatorInput::LessThanOrEqual => RuleOperator::LessThanOrEqual,
        RuleOperatorInput::Equal => RuleOperator::Equal,
        RuleOperatorInput::NotEqual => RuleOperator::NotEqual,
        RuleOperatorInput::InList => RuleOperator::InList,
        RuleOperatorInput::Contains => RuleOperator::Contains,
    }
}

fn map_value(value: RuleValueInput) -> serde_json::Value {
    match value {
        RuleValueInput::Number(value) => serde_json::json!(value),
        RuleValueInput::Text(value) => serde_json::json!(value),
        RuleValueInput::Boolean(value) => serde_json::json!(value),
        RuleValueInput::List(value) => serde_json::json!(value),
    }
}

fn map_action(action: RuleAction) -> EngineRuleAction {
    match action {
        RuleAction::BlockCategory {
            category: _,
            duration_minutes: _,
        } => EngineRuleAction::BlockApp,
        RuleAction::SendChildNudge { message: _ } => EngineRuleAction::SendNotification,
        RuleAction::NotifyParent {
            title: _,
            message: _,
            severity: _,
        } => EngineRuleAction::TriggerAlert,
        RuleAction::AwardBonusXp {
            points: _,
            reason: _,
        } => EngineRuleAction::RewardUser,
        RuleAction::ActivateCurfew { strict_mode: _ } => EngineRuleAction::AdjustScreenTime,
        RuleAction::BlockEgress {
            reason: _,
            port: _,
            domain: _,
        } => EngineRuleAction::BlockApp,
        RuleAction::LogExfiltrationAttempt {
            pattern_detected: _,
            severity: _,
        } => EngineRuleAction::LogEvent,
        RuleAction::TriggerAlert {
            alert_type: _,
            details: _,
        } => EngineRuleAction::TriggerAlert,
    }
}

fn map_action_response(action: &RuleAction) -> RuleActionResponse {
    match action {
        RuleAction::BlockCategory { .. } | RuleAction::BlockEgress { .. } => {
            RuleActionResponse::BlockApp
        }
        RuleAction::SendChildNudge { .. } => RuleActionResponse::SendNotification,
        RuleAction::NotifyParent { .. } | RuleAction::TriggerAlert { .. } => {
            RuleActionResponse::TriggerAlert
        }
        RuleAction::AwardBonusXp { .. } => RuleActionResponse::RewardUser,
        RuleAction::ActivateCurfew { .. } => RuleActionResponse::AdjustScreenTime,
        RuleAction::LogExfiltrationAttempt { .. } => RuleActionResponse::LogEvent,
    }
}

fn map_conditions(condition: ConditionExpr) -> Result<Vec<RuleCondition>, String> {
    match condition {
        ConditionExpr::Predicate {
            field,
            operator,
            value,
        } => Ok(vec![RuleCondition {
            field: map_field(&field),
            operator: map_operator(operator),
            value: map_value(value),
        }]),
        ConditionExpr::And(conditions) => {
            conditions
                .into_iter()
                .try_fold(Vec::new(), |mut mapped, condition| {
                    mapped.extend(map_conditions(condition)?);
                    Ok(mapped)
                })
        }
        ConditionExpr::Or(_) | ConditionExpr::Not(_) => Err(
            "The consolidated rule engine supports predicate and AND conditions only".to_string(),
        ),
    }
}

fn map_rule(rule: &AutomationRule) -> Result<EngineRule, String> {
    Ok(EngineRule {
        id: rule.id.clone(),
        name: rule.name.clone(),
        conditions: map_conditions(rule.condition.clone())?,
        action: map_action(rule.action.clone()),
        priority: 0,
        enabled: rule.enabled,
        idempotency_key: Some(format!("cooldown:{}", rule.cooldown_seconds)),
    })
}

fn map_context(context: &EvaluationContext) -> RuleEvaluationContext {
    RuleEvaluationContext {
        screen_time_minutes_today: context.screen_time_minutes_today.max(0.0) as u32,
        app_category: context.current_app_category.clone(),
        current_hour: context
            .current_time
            .format("%H")
            .to_string()
            .parse()
            .unwrap_or(0),
        day_of_week: context
            .current_time
            .format("%u")
            .to_string()
            .parse()
            .unwrap_or(1),
        ai_risk_severity: context.ai_risk_severity,
        co2_saved_grams: context.co2_saved_grams,
        habit_streak_days: context.habit_streak_days,
        dpi_data: Some(DPIContext {
            packet_content_hash: context.packet_content_hash.clone().unwrap_or_default(),
            sensitive_data_pattern_detected: context.sensitive_data_pattern_detected.is_some(),
            exfiltration_risk_score: context.exfiltration_risk_score,
            destination_domain: context.destination_domain.clone().unwrap_or_default(),
        }),
    }
}

pub async fn evaluate_rules(
    state: web::Data<RuleEngineState>,
    req: web::Json<EvaluateRulesRequest>,
) -> impl Responder {
    let mut engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let actions = state.actions.lock().unwrap_or_else(|e| e.into_inner());
    let rules_context = map_context(&req.context);
    let results = engine.evaluate_rules(&rules_context);
    let summary = RuleEvaluationSummary {
        rules_evaluated: results.len(),
        rules_matched: results.iter().filter(|result| result.matched).count(),
        actions_triggered: results
            .iter()
            .filter(|result| result.action_triggered)
            .filter_map(|result| actions.get(&result.rule_id).cloned())
            .collect(),
        actions_suppressed_by_idempotency: results
            .iter()
            .filter(|result| result.idempotency_prevented)
            .count(),
        evaluation_micros: results
            .iter()
            .map(|result| result.execution_time_microseconds)
            .max()
            .unwrap_or(0),
    };

    HttpResponse::Ok().json(summary)
}

pub async fn register_rule(
    state: web::Data<RuleEngineState>,
    req: web::Json<RegisterRuleRequest>,
) -> impl Responder {
    let mut engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let rule_id = req.rule.id.clone();
    let action_response = map_action_response(&req.rule.action);
    let rule = match map_rule(&req.rule) {
        Ok(rule) => rule,
        Err(error) => {
            return HttpResponse::BadRequest().json(serde_json::json!({ "error": error }));
        }
    };
    if let Err(error) = engine.add_rule(crate::modules::intelligence_engine::Rule {
        id: rule.id,
        name: rule.name,
        conditions: rule.conditions,
        action: rule.action,
        priority: rule.priority,
        enabled: rule.enabled,
        idempotency_key: rule.idempotency_key,
    }) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": error,
        }));
    }
    state
        .actions
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(rule_id.clone(), action_response);

    HttpResponse::Ok().json(serde_json::json!({
        "status": "registered",
        "rule_id": rule_id
    }))
}

pub fn rule_routes() -> Scope {
    web::scope("/rules")
        .route("/evaluate", web::post().to(evaluate_rules))
        .route("/register", web::post().to(register_rule))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn predicate() -> ConditionExpr {
        ConditionExpr::Predicate {
            field: RuleFieldInput::ScreenTimeMinutesToday,
            operator: RuleOperatorInput::GreaterThanOrEqual,
            value: RuleValueInput::Number(120.0),
        }
    }

    #[test]
    fn maps_predicate_and_conditions_without_changing_the_rule_shape() {
        let rule = AutomationRule {
            id: "screen-time".to_string(),
            name: "Screen time limit".to_string(),
            enabled: true,
            condition: ConditionExpr::And(vec![predicate(), predicate()]),
            action: RuleAction::SendChildNudge {
                message: "pause".to_string(),
            },
            cooldown_seconds: 60,
        };

        let mapped = map_rule(&rule).expect("predicate and AND must be supported");
        assert_eq!(mapped.conditions.len(), 2);
        assert!(matches!(mapped.action, EngineRuleAction::SendNotification));
    }

    #[test]
    fn rejects_ast_forms_not_supported_by_the_consolidated_engine() {
        let rule = AutomationRule {
            id: "unsupported".to_string(),
            name: "Unsupported condition".to_string(),
            enabled: true,
            condition: ConditionExpr::Not(Box::new(predicate())),
            action: RuleAction::TriggerAlert {
                alert_type: "test".to_string(),
                details: "test".to_string(),
            },
            cooldown_seconds: 60,
        };

        assert!(map_rule(&rule).is_err());
    }
}
