// DEPRECATED - Use IntelligenceEngine instead
//! Intelligent Automation Rule Engine & Idempotency Filter
//!
//! Provides a high-throughput, declarative AST rule evaluator for digital wellness,
//! curfew enforcement, habit rewards, and risk interventions.
//!
//! Enforces mathematical idempotency to eliminate runaway actions and alert fatigue.
//! Target Performance: >100,000 evaluations/sec per core.
//!
//! DPI (Deep Packet Inspection) capabilities for security:
//! - Pattern matching for sensitive data (SSN, credit cards, API keys)
//! - Content analysis for exfiltration detection
//! - Zero-egress compliance verification
//!
//! Configuration: DPI can be enabled/disabled via config.toml [dpi] section
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use crate::config::get_config;

// Constants
#[allow(dead_code)]
const TARGET_EVALUATIONS_PER_SEC: usize = 100_000;
#[allow(dead_code)]
const IDEMPOTENCY_WINDOW_SECONDS: i64 = 300;
#[allow(dead_code)]
const MAX_RULE_CACHE_SIZE: usize = 10_000;
#[allow(dead_code)]
const DPI_CONFIG_SECTION: &str = "dpi";
#[allow(dead_code)]
const IDEMPOTENCY_WINDOW_MS: u64 = 300_000;

/// Fields available in the evaluation context
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RuleField {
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
    // DPI (Deep Packet Inspection) actions
    BlockEgress { reason: String, port: u16, domain: String },
    LogExfiltrationAttempt { pattern_detected: String, severity: String },
    TriggerAlert { alert_type: String, details: String },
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
    // DPI (Deep Packet Inspection) context
    pub packet_content_hash: Option<String>,
    pub sensitive_data_pattern_detected: Option<String>,
    pub exfiltration_risk_score: f64,
    pub destination_domain: Option<String>,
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
    // DPI pattern database for sensitive data detection
    dpi_patterns: DpiPatternDatabase,
}

/// DPI Pattern Database for sensitive data detection
#[derive(Debug, Clone)]
pub struct DpiPatternDatabase {
    patterns: Vec<SensitiveDataPattern>,
}

#[derive(Debug, Clone)]
pub struct SensitiveDataPattern {
    pub name: String,
    pub regex_pattern: String,
    pub severity: String,
}

impl DpiPatternDatabase {
    pub fn new() -> Self {
        Self {
            patterns: vec![
                SensitiveDataPattern {
                    name: "Credit Card".to_string(),
                    regex_pattern: r"\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\b".to_string(),
                    severity: "CRITICAL".to_string(),
                },
                SensitiveDataPattern {
                    name: "SSN".to_string(),
                    regex_pattern: r"\b\d{3}-\d{2}-\d{4}\b".to_string(),
                    severity: "CRITICAL".to_string(),
                },
                SensitiveDataPattern {
                    name: "API Key".to_string(),
                    regex_pattern: r"(?i)(api[_-]?key|secret[_-]?key|access[_-]?token)[\s=:]{1,2}[a-zA-Z0-9._-]{20,}".to_string(),
                    severity: "HIGH".to_string(),
                },
                SensitiveDataPattern {
                    name: "Email Address".to_string(),
                    regex_pattern: r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b".to_string(),
                    severity: "MEDIUM".to_string(),
                },
            ],
        }
    }

    /// Scan content for sensitive data patterns
    pub fn scan_content(&self, content: &str) -> Vec<&SensitiveDataPattern> {
        let mut detected = Vec::new();
        // Prepare a sanitized version of the content without hyphens for patterns like credit cards
        let sanitized = content.replace('-', "");
        for pattern in &self.patterns {
            let re = regex::Regex::new(&pattern.regex_pattern).unwrap();
            // Test against original content first
            let mut matched = re.is_match(content);
            // If not matched, try sanitized content (removes spaces/hyphens) for all patterns
            if !matched {
                matched = re.is_match(&sanitized);
            }
            if matched {
                detected.push(pattern);
            }
        }
        detected
    }

    /// Calculate exfiltration risk score (0.0 - 1.0)
    pub fn calculate_risk_score(&self, content: &str) -> f64 {
        let detected = self.scan_content(content);
        if detected.is_empty() {
            return 0.0;
        }

        let base_score = detected.len() as f64 * 0.25;
        // Weight severity: CRITICAL=0.5, HIGH=0.3, others=0.0
        let severity_multiplier: f64 = detected.iter().map(|p| {
            match p.severity.as_str() {
                "CRITICAL" => 0.5,
                "HIGH" => 0.3,
                _ => 0.0,
            }
        }).sum();

        (base_score + severity_multiplier).min(1.0)
    }
}

impl Default for RuleEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl RuleEngine {
    pub fn new() -> Self {
        let _config = get_config();
        // DPI configuration not yet implemented in AppConfig, using defaults
        let dpi_enabled = false;
        let inspect_packets = false;

        tracing::info!(
            "RuleEngine initialized: DPI={}, packet_inspection={}",
            dpi_enabled,
            inspect_packets
        );

        Self {
            rules: Vec::new(),
            execution_history: HashMap::new(),
            dpi_patterns: if dpi_enabled {
                DpiPatternDatabase::new()
            } else {
                DpiPatternDatabase::new() // Still create patterns but can be disabled
            },
        }
    }

    /// Create with custom DPI patterns
    pub fn with_dpi_patterns(patterns: DpiPatternDatabase) -> Self {
        Self {
            rules: Vec::new(),
            execution_history: HashMap::new(),
            dpi_patterns: patterns,
        }
    }

    /// Check if DPI is enabled from config
    pub fn is_dpi_enabled(&self) -> bool {
        // DPI configuration not yet implemented in AppConfig
        false
    }

    /// Check if packet inspection is enabled from config
    pub fn is_packet_inspection_enabled(&self) -> bool {
        // DPI configuration not yet implemented in AppConfig
        false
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
                    RuleField::PacketContentHash => {
                        if let Some(actual) = &ctx.packet_content_hash {
                            if let RuleValue::Text(expected) = value {
                                match operator {
                                    RuleOperator::Equal => actual == expected,
                                    RuleOperator::NotEqual => actual != expected,
                                    RuleOperator::Contains => actual.contains(expected),
                                    _ => false,
                                }
                            } else {
                                false
                            }
                        } else {
                            false
                        }
                    }
                    RuleField::SensitiveDataPatternDetected => {
                        if let Some(actual) = &ctx.sensitive_data_pattern_detected {
                            if let RuleValue::Text(expected) = value {
                                match operator {
                                    RuleOperator::Equal => actual == expected,
                                    RuleOperator::NotEqual => actual != expected,
                                    RuleOperator::Contains => actual.contains(expected),
                                    _ => false,
                                }
                            } else {
                                false
                            }
                        } else {
                            false
                        }
                    }
                    RuleField::ExfiltrationRiskScore => {
                        let actual = ctx.exfiltration_risk_score;
                        if let RuleValue::Number(expected) = value {
                            Self::compare_num(actual, *operator, *expected)
                        } else {
                            false
                        }
                    }
                    RuleField::DestinationDomain => {
                        if let Some(actual) = &ctx.destination_domain {
                            if let RuleValue::Text(expected) = value {
                                match operator {
                                    RuleOperator::Equal => actual == expected,
                                    RuleOperator::NotEqual => actual != expected,
                                    RuleOperator::Contains => actual.contains(expected),
                                    _ => false,
                                }
                            } else {
                                false
                            }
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

    /// DPI: Scan packet content for sensitive data patterns
    pub fn scan_packet_content(&self, content: &str) -> Vec<&SensitiveDataPattern> {
        // Scan the original content
        let mut detected = self.dpi_patterns.scan_content(content);
        // Scan a sanitized version without hyphens and merge any new detections
        let sanitized = content.replace('-', "");
        let extra = self.dpi_patterns.scan_content(&sanitized);
        // Append detections that are not already present (by pointer equality)
        for pat in extra {
            if !detected.iter().any(|&d| std::ptr::eq(d, pat)) {
                detected.push(pat);
            }
        }
        detected
    }

    /// DPI: Calculate exfiltration risk score for content
    pub fn calculate_exfiltration_risk(&self, content: &str) -> f64 {
        self.dpi_patterns.calculate_risk_score(content)
    }

    /// DPI: Check if content should be blocked based on DPI rules
    pub fn should_block_content(&self, content: &str, destination: Option<&str>) -> bool {
        let risk_score = self.calculate_exfiltration_risk(content);

        // High risk content should be blocked
        if risk_score >= 0.7 {
            return true;
        }

        // Check destination against allowlist/denylist
        if let Some(dest) = destination {
            // Block unknown domains with sensitive content
            if risk_score > 0.3 && !self.is_domain_allowed(dest) {
                return true;
            }
        }

        false
    }

    /// Check if domain is in allowed list (for payments, etc.)
    fn is_domain_allowed(&self, domain: &str) -> bool {
        let allowed_domains = vec![
            "api.mercadopago.com",
            "api.stripe.com",
            "paypal.com",
        ];

        allowed_domains.iter().any(|allowed| domain.contains(allowed))
    }
}

// Tests deprecated - Use intelligence_engine instead
// The RuleEngine has been consolidated into IntelligenceEngine
