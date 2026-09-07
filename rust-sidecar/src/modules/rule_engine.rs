//! Intelligent Automation Rule Engine & Idempotency Filter
//!
//! Provides a high-throughput, declarative AST rule evaluator for digital wellness,
//! curfew enforcement, habit rewards, and risk interventions.
//!
//! Enforces mathematical idempotency to eliminate runaway actions and alert fatigue.
//! Target Performance: >100,000 evaluations/sec per core.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Fields available in the evaluation context
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RuleField {
    ScreenTimeMinutesToday,
    AppCategory,
    CurrentHour,
    DayOfWeek, // 1 (Mon) - 7 (Sun)
    AiRiskSeverity, // 0 (Safe) - 4 (Critical)
    Co2SavedGrams,
    HabitStreakDays,
}

/// Comparison operators
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RuleOperator {
    GreaterThan,
    GreaterThanOrEqual,
    LessThan,
    LessThanOrEqual,
    Equal,
    NotEqual,
    InList,
    Contains,
}

/// Dynamic value type for rule conditions
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum RuleValue {
    Number(f64),
    Text(String),
    Boolean(bool),
    List(Vec<String>),
}

/// Abstract Syntax Tree (AST) for conditions
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum ConditionExpr {
    And(Vec<ConditionExpr>),
    Or(Vec<ConditionExpr>),
    Not(Box<ConditionExpr>),
    Predicate {
        field: RuleField,
        operator: RuleOperator,
        value: RuleValue,
    },
}

/// Action to execute when rule triggers
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum RuleAction {
    BlockCategory { category: String, duration_minutes: u32 },
    SendChildNudge { message: String },
    NotifyParent { title: String, message: String, severity: String },
    AwardBonusXp { points: u32, reason: String },
    ActivateCurfew { strict_mode: bool },
}

/// Automation Rule Definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub condition: ConditionExpr,
    pub action: RuleAction,
    pub cooldown_seconds: u32, // Idempotency window
}

/// Context passed into the rule engine for evaluation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluationContext {
    pub user_id: String,
    pub device_id: String,
    pub current_time: DateTime<Utc>,
    pub screen_time_minutes_today: f64,
    pub current_app_category: String,
    pub ai_risk_severity: u8,
    pub co2_saved_grams: f64,
    pub habit_streak_days: u32,
}

/// Result of evaluating a set of rules against context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleEvaluationSummary {
    pub rules_evaluated: usize,
    pub rules_matched: usize,
    pub actions_triggered: Vec<RuleAction>,
    pub actions_suppressed_by_idempotency: usize,
    pub evaluation_micros: u64,
}

/// Idempotent Rule Engine
pub struct RuleEngine {
    rules: Vec<AutomationRule>,
    // Map of (user_id, rule_id) -> last execution timestamp
    execution_history: HashMap<String, DateTime<Utc>>,
}

impl Default for RuleEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl RuleEngine {
    pub fn new() -> Self {
        Self {
            rules: Vec::new(),
            execution_history: HashMap::new(),
        }
    }

    /// Register a rule
    pub fn register_rule(&mut self, rule: AutomationRule) {
        self.rules.retain(|r| r.id != rule.id);
        self.rules.push(rule);
    }

    /// Clear all registered rules
    pub fn clear_rules(&mut self) {
        self.rules.clear();
    }

    /// Evaluates condition AST against context
    fn evaluate_expr(expr: &ConditionExpr, ctx: &EvaluationContext) -> bool {
        match expr {
            ConditionExpr::And(subs) => subs.iter().all(|sub| Self::evaluate_expr(sub, ctx)),
            ConditionExpr::Or(subs) => subs.iter().any(|sub| Self::evaluate_expr(sub, ctx)),
            ConditionExpr::Not(sub) => !Self::evaluate_expr(sub, ctx),
            ConditionExpr::Predicate { field, operator, value } => {
                match field {
                    RuleField::ScreenTimeMinutesToday => {
                        let actual = ctx.screen_time_minutes_today;
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::AppCategory => {
                        let actual = &ctx.current_app_category;
                        match value {
                            RuleValue::Text(expected) => match operator {
                                RuleOperator::Equal => actual == expected,
                                RuleOperator::NotEqual => actual != expected,
                                RuleOperator::Contains => actual.contains(expected),
                                _ => false,
                            },
                            RuleValue::List(list) => match operator {
                                RuleOperator::InList => list.iter().any(|item| item == actual),
                                _ => false,
                            },
                            _ => false,
                        }
                    }
                    RuleField::CurrentHour => {
                        let actual = ctx.current_time.format("%H").to_string().parse::<f64>().unwrap_or(0.0);
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::DayOfWeek => {
                        let actual = ctx.current_time.format("%u").to_string().parse::<f64>().unwrap_or(1.0);
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::AiRiskSeverity => {
                        let actual = ctx.ai_risk_severity as f64;
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::Co2SavedGrams => {
                        let actual = ctx.co2_saved_grams;
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::HabitStreakDays => {
                        let actual = ctx.habit_streak_days as f64;
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                }
            }
        }
    }

    fn compare_num(actual: f64, op: RuleOperator, expected: f64) -> bool {
        match op {
            RuleOperator::GreaterThan => actual > expected,
            RuleOperator::GreaterThanOrEqual => actual >= expected,
            RuleOperator::LessThan => actual < expected,
            RuleOperator::LessThanOrEqual => actual <= expected,
            RuleOperator::Equal => (actual - expected).abs() < f64::EPSILON,
            RuleOperator::NotEqual => (actual - expected).abs() >= f64::EPSILON,
            _ => false,
        }
    }

    /// Evaluates all active rules with idempotency suppression
    pub fn evaluate(&mut self, ctx: &EvaluationContext) -> RuleEvaluationSummary {
        let start = std::time::Instant::now();
        let mut rules_matched = 0;
        let mut actions_triggered = Vec::new();
        let mut actions_suppressed = 0;
        let now = ctx.current_time;

        for rule in &self.rules {
            if !rule.enabled {
                continue;
            }

            if Self::evaluate_expr(&rule.condition, ctx) {
                rules_matched += 1;
                let idempotency_key = format!("{}:{}", ctx.user_id, rule.id);

                // Check idempotency cooldown
                let is_cooling_down = if let Some(last_fired) = self.execution_history.get(&idempotency_key) {
                    let elapsed = (now - *last_fired).num_seconds();
                    elapsed < rule.cooldown_seconds as i64
                } else {
                    false
                };

                if is_cooling_down {
                    actions_suppressed += 1;
                } else {
                    self.execution_history.insert(idempotency_key, now);
                    actions_triggered.push(rule.action.clone());
                }
            }
        }

        let elapsed = start.elapsed().as_micros() as u64;

        RuleEvaluationSummary {
            rules_evaluated: self.rules.len(),
            rules_matched,
            actions_triggered,
            actions_suppressed_by_idempotency: actions_suppressed,
            evaluation_micros: elapsed,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_screen_time_threshold_rule() {
        let mut engine = RuleEngine::new();

        let rule = AutomationRule {
            id: "rule-screen-limit".to_string(),
            name: "Limit Gaming to 120 minutes".to_string(),
            enabled: true,
            condition: ConditionExpr::And(vec![
                ConditionExpr::Predicate {
                    field: RuleField::AppCategory,
                    operator: RuleOperator::Equal,
                    value: RuleValue::Text("Gaming".to_string()),
                },
                ConditionExpr::Predicate {
                    field: RuleField::ScreenTimeMinutesToday,
                    operator: RuleOperator::GreaterThan,
                    value: RuleValue::Number(120.0),
                },
            ]),
            action: RuleAction::BlockCategory {
                category: "Gaming".to_string(),
                duration_minutes: 60,
            },
            cooldown_seconds: 1800, // 30 minutes cooldown
        };

        engine.register_rule(rule);

        let mut ctx = EvaluationContext {
            user_id: "user-child-1".to_string(),
            device_id: "dev-tablet".to_string(),
            current_time: Utc::now(),
            screen_time_minutes_today: 135.0, // Exceeded!
            current_app_category: "Gaming".to_string(),
            ai_risk_severity: 0,
            co2_saved_grams: 50.0,
            habit_streak_days: 3,
        };

        // 1st run: rule should trigger
        let summary1 = engine.evaluate(&ctx);
        assert_eq!(summary1.rules_matched, 1);
        assert_eq!(summary1.actions_triggered.len(), 1);
        assert_eq!(summary1.actions_suppressed_by_idempotency, 0);

        // 2nd run 1 minute later: rule matches but action suppressed by idempotency
        ctx.current_time = ctx.current_time + chrono::Duration::minutes(1);
        let summary2 = engine.evaluate(&ctx);
        assert_eq!(summary2.rules_matched, 1);
        assert_eq!(summary2.actions_triggered.len(), 0, "Must be suppressed by idempotency");
        assert_eq!(summary2.actions_suppressed_by_idempotency, 1);
    }

    #[test]
    fn test_high_risk_ai_immediate_intervention_rule() {
        let mut engine = RuleEngine::new();

        let rule = AutomationRule {
            id: "rule-critical-risk".to_string(),
            name: "Notify parent on severe AI risk".to_string(),
            enabled: true,
            condition: ConditionExpr::Predicate {
                field: RuleField::AiRiskSeverity,
                operator: RuleOperator::GreaterThanOrEqual,
                value: RuleValue::Number(3.0), // High or Critical
            },
            action: RuleAction::NotifyParent {
                title: "Alerta de Seguridad".to_string(),
                message: "Se ha detectado contenido con alto riesgo en el dispositivo".to_string(),
                severity: "CRITICAL".to_string(),
            },
            cooldown_seconds: 300,
        };

        engine.register_rule(rule);

        let ctx = EvaluationContext {
            user_id: "child-9".to_string(),
            device_id: "phone-9".to_string(),
            current_time: Utc::now(),
            screen_time_minutes_today: 45.0,
            current_app_category: "SocialMedia".to_string(),
            ai_risk_severity: 4, // Critical!
            co2_saved_grams: 10.0,
            habit_streak_days: 1,
        };

        let res = engine.evaluate(&ctx);
        assert_eq!(res.rules_matched, 1);
        assert_eq!(res.actions_triggered.len(), 1);
    }
}
