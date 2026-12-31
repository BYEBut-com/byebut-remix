//! Intelligence Engine - Consolidated AI and Rule Processing System
//!
//! This module consolidates:
//! - Local AI NLP (child safety classification, sentiment analysis)
//! - Rule Engine (AST-based rule evaluation, idempotency)
//! - DPI capabilities (deep packet inspection for security)
//!
//! Purpose: Single unified system for intelligent content analysis
//! and rule-based automation with reduced complexity.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;

// ============================================================================
// COMPATIBILITY LAYER
// ============================================================================
// Re-exports for backward compatibility with deprecated local_ai and rule_engine
pub type LocalAiClassifier = IntelligenceEngine;
pub type LocalAiEvaluation = SafetyClassification;
pub type RuleEngine = IntelligenceEngine;
pub type RiskSeverity = Severity;

/// Configuración para LocalAiClassifier (compatibilidad con API existente)
#[derive(Debug, Clone, Default)]
pub struct LocalAiConfig {
    pub strictness_level: Severity,
    pub language_preference: String,
}

// DPI Pattern Database (migrated from deprecated RuleEngine)
#[derive(Debug, Clone)]
pub struct SensitiveDataPattern {
    pub name: String,
    pub regex_pattern: String,
    pub severity: String,
}

#[derive(Debug, Clone)]
pub struct DpiPatternDatabaseEngine {
    patterns: Vec<SensitiveDataPattern>,
}

impl Default for DpiPatternDatabaseEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl DpiPatternDatabaseEngine {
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
        let sanitized = content.replace('-', "");
        for pattern in &self.patterns {
            let re = match regex::Regex::new(&pattern.regex_pattern) {
                Ok(r) => r,
                Err(e) => {
                    tracing::error!("Invalid DPI regex pattern '{}': {}", pattern.name, e);
                    continue;
                }
            };
            let mut matched = re.is_match(content);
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
        let severity_multiplier: f64 = detected
            .iter()
            .map(|p| match p.severity.as_str() {
                "CRITICAL" => 0.5,
                "HIGH" => 0.3,
                _ => 0.0,
            })
            .sum();

        (base_score + severity_multiplier).min(1.0)
    }
}

// ============================================================================
// LOCAL AI COMPONENT
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetyClassification {
    pub risk_level: RiskLevel,
    pub confidence: f64,
    pub categories: Vec<RiskCategory>,
    pub severity: Severity,
    pub intervention_required: bool,
    pub metadata: serde_json::Value,
    pub latency_micros: u64, // Para compatibilidad con código existente
    // Campos adicionales para compatibilidad con LocalAiEvaluation
    pub detected_risks: Vec<RiskIndicator>,
    pub highest_severity: Severity,
    pub sentiment_score: f32,
    pub sentiment_polarity: SentimentPolarity,
    pub detected_language: String,
    pub text_length: usize,
    pub recommended_action: LocalAiAction,
}

/// Specific detected risk flag with confidence
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskIndicator {
    pub category: RiskCategory,
    pub severity: Severity,
    pub confidence: f32, // 0.0 to 1.0
    pub trigger_pattern: String,
    pub explanation: String,
}

/// Sentiment polarity for compatibility
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SentimentPolarity {
    Positive,
    Neutral,
    Negative,
}

/// Recommended action based on deterministic evaluation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LocalAiAction {
    Allow,
    Monitor,
    Block,
    Alert,
    Escalate,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Safe,
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskCategory {
    Bullying,
    SelfHarm,
    Grooming,
    Distress,
    ScreenAddiction,
    Harassment,
    HateSpeech,
    SexualContent,
    Violence,
    Extremism,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord, Default)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    #[default]
    Safe,
    Low,
    Moderate,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentimentAnalysis {
    pub sentiment: Sentiment,
    pub confidence: f64,
    pub emotional_tone: EmotionalTone,
    pub sarcasm_detected: bool,
    pub language_detected: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Sentiment {
    Positive,
    Neutral,
    Negative,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EmotionalTone {
    Happy,
    Sad,
    Angry,
    Fearful,
    Disgusted,
    Surprised,
    Neutral,
}

// ============================================================================
// RULE ENGINE COMPONENT
// ============================================================================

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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleCondition {
    pub field: RuleField,
    pub operator: RuleOperator,
    pub value: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Rule {
    pub id: String,
    pub name: String,
    pub conditions: Vec<RuleCondition>,
    pub action: RuleAction,
    pub priority: u8,
    pub enabled: bool,
    pub idempotency_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleAction {
    BlockApp,
    SendNotification,
    LogEvent,
    TriggerAlert,
    AdjustScreenTime,
    RewardUser,
    RequestParentApproval,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleEvaluationContext {
    pub screen_time_minutes_today: u32,
    pub app_category: String,
    pub current_hour: u8,
    pub day_of_week: u8,
    pub ai_risk_severity: u8,
    pub co2_saved_grams: f64,
    pub habit_streak_days: u32,
    pub dpi_data: Option<DPIContext>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DPIContext {
    pub packet_content_hash: String,
    pub sensitive_data_pattern_detected: bool,
    pub exfiltration_risk_score: f64,
    pub destination_domain: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleEvaluationResult {
    pub rule_id: String,
    pub matched: bool,
    pub action_triggered: bool,
    pub execution_time_microseconds: u64,
    pub idempotency_prevented: bool,
}

// ============================================================================
// INTELLIGENCE ENGINE - MAIN STRUCT
// ============================================================================

pub struct IntelligenceEngine {
    rules: HashMap<String, Rule>,
    safety_lexicon: HashMap<String, RiskCategory>,
    sentiment_lexicon: HashMap<String, Sentiment>,
    evaluation_history: Vec<RuleEvaluationResult>,
    idempotency_cache: HashMap<String, DateTime<Utc>>,
    dpi_patterns: DpiPatternDatabaseEngine,
}

impl IntelligenceEngine {
    pub fn new() -> Self {
        IntelligenceEngine {
            rules: HashMap::new(),
            safety_lexicon: Self::initialize_safety_lexicon(),
            sentiment_lexicon: Self::initialize_sentiment_lexicon(),
            evaluation_history: Vec::new(),
            idempotency_cache: HashMap::new(),
            dpi_patterns: DpiPatternDatabaseEngine::new(),
        }
    }

    /// Constructor con configuración (compatibilidad con LocalAiConfig)
    pub fn with_config(_config: LocalAiConfig) -> Self {
        // La configuración se ignora por ahora, pero mantiene la compatibilidad
        Self::new()
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // LOCAL AI METHODS
    // ═══════════════════════════════════════════════════════════════════════════════

    /// Obtener estadísticas de procesamiento para compatibilidad
    pub fn get_processing_stats(&self) -> serde_json::Value {
        serde_json::json!({
            "total_evaluations": self.evaluation_history.len(),
            "rules_count": self.rules.len(),
            "dpi_patterns_count": self.dpi_patterns.patterns.len(),
        })
    }

    pub fn classify_safety(&self, text: &str) -> SafetyClassification {
        let mut detected_categories = Vec::new();
        let mut max_risk = RiskLevel::Safe;
        let mut max_severity = Severity::Low;

        // Analyze text against safety lexicon
        for (pattern, category) in &self.safety_lexicon {
            if text.to_lowercase().contains(pattern) {
                detected_categories.push(category.clone());
                max_risk = std::cmp::max(max_risk, RiskLevel::Medium);
                max_severity = std::cmp::max(max_severity, Severity::Medium);
            }
        }

        // Additional pattern matching for specific risks
        if self.detect_grooming_patterns(text) {
            detected_categories.push(RiskCategory::Grooming);
            max_risk = RiskLevel::Critical;
            max_severity = Severity::Critical;
        }

        if self.detect_self_harm_patterns(text) {
            detected_categories.push(RiskCategory::SelfHarm);
            max_risk = RiskLevel::Critical;
            max_severity = Severity::Critical;
        }

        let intervention_required = matches!(max_risk, RiskLevel::High | RiskLevel::Critical);

        SafetyClassification {
            risk_level: max_risk,
            confidence: 0.85, // Simplified confidence
            categories: detected_categories,
            severity: max_severity,
            intervention_required,
            metadata: serde_json::json!({"analysis_type": "lexicon_based"}),
            latency_micros: 0,
            detected_risks: Vec::new(),
            highest_severity: max_severity,
            sentiment_score: 0.0,
            sentiment_polarity: SentimentPolarity::Neutral,
            detected_language: "en".to_string(),
            text_length: text.len(),
            recommended_action: LocalAiAction::Allow,
        }
    }

    /// Alias para classify_content para compatibilidad
    pub fn classify_content(&self, text: &str) -> SafetyClassification {
        self.classify_safety(text)
    }

    /// Detectar riesgos específicos y retornar RiskIndicators
    fn detect_risks(&self, text: &str) -> Vec<RiskIndicator> {
        let mut risks = Vec::new();

        // Detectar grooming
        if self.detect_grooming_patterns(text) {
            risks.push(RiskIndicator {
                category: RiskCategory::Grooming,
                severity: Severity::Critical,
                confidence: 0.9,
                trigger_pattern: "grooming_keywords".to_string(),
                explanation: "Se detectaron patrones de grooming".to_string(),
            });
        }

        // Detectar autolesión
        if self.detect_self_harm_patterns(text) {
            risks.push(RiskIndicator {
                category: RiskCategory::SelfHarm,
                severity: Severity::Critical,
                confidence: 0.95,
                trigger_pattern: "self_harm_keywords".to_string(),
                explanation: "Se detectaron patrones de autolesión".to_string(),
            });
        }

        // Detectar bullying
        let bullying_keywords = ["stupid", "hate", "loser", "ugly"];
        for keyword in &bullying_keywords {
            if text.to_lowercase().contains(keyword) {
                risks.push(RiskIndicator {
                    category: RiskCategory::Bullying,
                    severity: Severity::High,
                    confidence: 0.7,
                    trigger_pattern: keyword.to_string(),
                    explanation: "Se detectaron palabras ofensivas".to_string(),
                });
                break;
            }
        }

        risks
    }

    pub fn analyze_sentiment(&self, text: &str) -> SentimentAnalysis {
        let mut sentiment = Sentiment::Neutral;
        let mut emotional_tone = EmotionalTone::Neutral;
        let mut negative_count = 0;
        let mut positive_count = 0;

        // Analyze against sentiment lexicon
        for (word, word_sentiment) in &self.sentiment_lexicon {
            if text.to_lowercase().contains(word) {
                match word_sentiment {
                    Sentiment::Negative => negative_count += 1,
                    Sentiment::Positive => positive_count += 1,
                    _ => {}
                }
            }
        }

        // Determine overall sentiment
        if positive_count > negative_count {
            sentiment = Sentiment::Positive;
            emotional_tone = EmotionalTone::Happy;
        } else if negative_count > positive_count {
            sentiment = Sentiment::Negative;
            emotional_tone = if text.contains("angry") || text.contains("hate") {
                EmotionalTone::Angry
            } else if text.contains("sad") || text.contains("cry") {
                EmotionalTone::Sad
            } else {
                EmotionalTone::Fearful
            };
        }

        let sarcasm_detected = self.detect_sarcasm(text);

        SentimentAnalysis {
            sentiment,
            confidence: 0.75,
            emotional_tone,
            sarcasm_detected,
            language_detected: "en".to_string(), // Simplified
        }
    }

    fn detect_grooming_patterns(&self, text: &str) -> bool {
        let grooming_keywords = ["secret", "don't tell", "private", "alone", "meet up"];
        grooming_keywords
            .iter()
            .any(|keyword| text.to_lowercase().contains(keyword))
    }

    fn detect_self_harm_patterns(&self, text: &str) -> bool {
        let self_harm_keywords = ["hurt myself", "kill myself", "end it", "suicide", "die"];
        self_harm_keywords
            .iter()
            .any(|keyword| text.to_lowercase().contains(keyword))
    }

    fn detect_sarcasm(&self, text: &str) -> bool {
        // Simplified sarcasm detection
        text.contains("just kidding") || text.contains("obviously") || text.contains("sure")
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // RULE ENGINE METHODS
    // ═══════════════════════════════════════════════════════════════════════════════

    pub fn add_rule(&mut self, rule: Rule) -> Result<(), String> {
        self.rules.insert(rule.id.clone(), rule);
        Ok(())
    }

    /// Evaluación de contenido para compatibilidad con código existente
    pub fn evaluate(&self, text: &str) -> SafetyClassification {
        let start_time = std::time::Instant::now();
        let classification = self.classify_content(text);

        // Detectar riesgos específicos
        let detected_risks = self.detect_risks(text);
        let highest_severity = detected_risks
            .iter()
            .map(|r| r.severity)
            .max()
            .unwrap_or(Severity::Safe);

        // Análisis de sentimiento (simplificado)
        let sentiment_analysis = self.analyze_sentiment(text);
        let sentiment_score = match sentiment_analysis.sentiment {
            Sentiment::Positive => 0.5,
            Sentiment::Neutral => 0.0,
            Sentiment::Negative => -0.5,
        };
        let sentiment_polarity = if sentiment_score > 0.3 {
            SentimentPolarity::Positive
        } else if sentiment_score < -0.3 {
            SentimentPolarity::Negative
        } else {
            SentimentPolarity::Neutral
        };

        // Detectar idioma (simplificado)
        let detected_language = "en".to_string(); // Por defecto inglés

        // Determinar acción recomendada
        let recommended_action = if highest_severity >= Severity::High {
            LocalAiAction::Block
        } else if highest_severity >= Severity::Moderate {
            LocalAiAction::Monitor
        } else {
            LocalAiAction::Allow
        };

        SafetyClassification {
            risk_level: classification.risk_level,
            confidence: classification.confidence,
            categories: classification.categories,
            severity: classification.severity,
            intervention_required: classification.intervention_required,
            metadata: classification.metadata,
            latency_micros: start_time.elapsed().as_micros() as u64,
            detected_risks,
            highest_severity,
            sentiment_score,
            sentiment_polarity,
            detected_language,
            text_length: text.len(),
            recommended_action,
        }
    }

    pub fn evaluate_rules(&mut self, context: &RuleEvaluationContext) -> Vec<RuleEvaluationResult> {
        let mut results = Vec::new();
        let start_time = std::time::Instant::now();

        // Collect rule data to avoid borrow conflicts
        let rule_data: Vec<(String, bool, Option<String>)> = self
            .rules
            .values()
            .filter(|r| r.enabled)
            .map(|rule| {
                let matched = self.evaluate_rule(rule, context);
                let idempotency_key = rule.idempotency_key.clone();
                (rule.id.clone(), matched, idempotency_key)
            })
            .collect();

        for (rule_id, matched, idempotency_key) in rule_data {
            let idempotency_prevented = if let Some(key) = &idempotency_key {
                self.check_idempotency(key)
            } else {
                false
            };

            let action_triggered = matched && !idempotency_prevented;

            if action_triggered {
                if let Some(key) = &idempotency_key {
                    self.record_idempotency(key);
                }
            }

            results.push(RuleEvaluationResult {
                rule_id,
                matched,
                action_triggered,
                execution_time_microseconds: start_time.elapsed().as_micros() as u64,
                idempotency_prevented,
            });
        }

        self.evaluation_history.extend(results.clone());
        results
    }

    fn evaluate_rule(&self, rule: &Rule, context: &RuleEvaluationContext) -> bool {
        rule.conditions
            .iter()
            .all(|condition| self.evaluate_condition(condition, context))
    }

    fn evaluate_condition(
        &self,
        condition: &RuleCondition,
        context: &RuleEvaluationContext,
    ) -> bool {
        let field_value = self.get_field_value(&condition.field, context);

        match condition.operator {
            RuleOperator::GreaterThan => self.compare_greater_than(&field_value, &condition.value),
            RuleOperator::GreaterThanOrEqual => {
                self.compare_greater_than(&field_value, &condition.value)
                    || self.compare_equal(&field_value, &condition.value)
            }
            RuleOperator::LessThan => self.compare_less_than(&field_value, &condition.value),
            RuleOperator::LessThanOrEqual => {
                self.compare_less_than(&field_value, &condition.value)
                    || self.compare_equal(&field_value, &condition.value)
            }
            RuleOperator::Equal => self.compare_equal(&field_value, &condition.value),
            RuleOperator::NotEqual => !self.compare_equal(&field_value, &condition.value),
            RuleOperator::Contains => self.compare_contains(&field_value, &condition.value),
            RuleOperator::InList => self.compare_in_list(&field_value, &condition.value),
        }
    }

    fn get_field_value(
        &self,
        field: &RuleField,
        context: &RuleEvaluationContext,
    ) -> serde_json::Value {
        match field {
            RuleField::ScreenTimeMinutesToday => json!(context.screen_time_minutes_today),
            RuleField::AppCategory => json!(context.app_category),
            RuleField::CurrentHour => json!(context.current_hour),
            RuleField::DayOfWeek => json!(context.day_of_week),
            RuleField::AiRiskSeverity => json!(context.ai_risk_severity),
            RuleField::Co2SavedGrams => json!(context.co2_saved_grams),
            RuleField::HabitStreakDays => json!(context.habit_streak_days),
            RuleField::PacketContentHash => {
                if let Some(dpi) = &context.dpi_data {
                    json!(dpi.packet_content_hash)
                } else {
                    json!(null)
                }
            }
            RuleField::SensitiveDataPatternDetected => {
                if let Some(dpi) = &context.dpi_data {
                    json!(dpi.sensitive_data_pattern_detected)
                } else {
                    json!(false)
                }
            }
            RuleField::ExfiltrationRiskScore => {
                if let Some(dpi) = &context.dpi_data {
                    json!(dpi.exfiltration_risk_score)
                } else {
                    json!(0.0)
                }
            }
            RuleField::DestinationDomain => {
                if let Some(dpi) = &context.dpi_data {
                    json!(dpi.destination_domain)
                } else {
                    json!("")
                }
            }
        }
    }

    fn compare_greater_than(&self, left: &serde_json::Value, right: &serde_json::Value) -> bool {
        if let (Some(l), Some(r)) = (left.as_u64(), right.as_u64()) {
            l > r
        } else if let (Some(l), Some(r)) = (left.as_f64(), right.as_f64()) {
            l > r
        } else {
            false
        }
    }

    fn compare_less_than(&self, left: &serde_json::Value, right: &serde_json::Value) -> bool {
        if let (Some(l), Some(r)) = (left.as_u64(), right.as_u64()) {
            l < r
        } else if let (Some(l), Some(r)) = (left.as_f64(), right.as_f64()) {
            l < r
        } else {
            false
        }
    }

    fn compare_equal(&self, left: &serde_json::Value, right: &serde_json::Value) -> bool {
        left == right
    }

    fn compare_contains(&self, left: &serde_json::Value, right: &serde_json::Value) -> bool {
        if let (Some(l), Some(r)) = (left.as_str(), right.as_str()) {
            l.to_lowercase().contains(&r.to_lowercase())
        } else {
            false
        }
    }

    fn compare_in_list(&self, left: &serde_json::Value, right: &serde_json::Value) -> bool {
        let Some(left) = left.as_str() else {
            return false;
        };
        right
            .as_array()
            .is_some_and(|values| values.iter().any(|value| value.as_str() == Some(left)))
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // IDEMPOTENCY MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════════════

    fn check_idempotency(&self, key: &str) -> bool {
        self.idempotency_cache.contains_key(key)
    }

    fn record_idempotency(&mut self, key: &str) {
        self.idempotency_cache.insert(key.to_string(), Utc::now());
    }

    pub fn clear_idempotency_cache(&mut self) {
        self.idempotency_cache.clear();
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // DPI METHODS (migrated from deprecated RuleEngine)
    // ═══════════════════════════════════════════════════════════════════════════════

    /// DPI: Scan packet content for sensitive data patterns
    pub fn scan_packet_content(&self, content: &str) -> Vec<&SensitiveDataPattern> {
        let mut detected = self.dpi_patterns.scan_content(content);
        let sanitized = content.replace('-', "");
        let extra = self.dpi_patterns.scan_content(&sanitized);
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

        if risk_score >= 0.7 {
            return true;
        }

        if let Some(dest) = destination {
            if risk_score > 0.3 && !self.is_domain_allowed(dest) {
                return true;
            }
        }

        false
    }

    /// Check if domain is in allowed list (for payments, etc.)
    fn is_domain_allowed(&self, domain: &str) -> bool {
        let allowed_domains = ["api.mercadopago.com", "api.stripe.com", "paypal.com"];
        allowed_domains.iter().any(|d| domain.ends_with(d))
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // LEXICON INITIALIZATION
    // ═══════════════════════════════════════════════════════════════════════════════

    fn initialize_safety_lexicon() -> HashMap<String, RiskCategory> {
        let mut lexicon = HashMap::new();

        // Bullying patterns
        lexicon.insert("stupid".to_string(), RiskCategory::Bullying);
        lexicon.insert("idiot".to_string(), RiskCategory::Bullying);
        lexicon.insert("loser".to_string(), RiskCategory::Bullying);

        // Self-harm patterns
        lexicon.insert("cut".to_string(), RiskCategory::SelfHarm);
        lexicon.insert("hurt".to_string(), RiskCategory::SelfHarm);

        // Harassment patterns
        lexicon.insert("creep".to_string(), RiskCategory::Harassment);
        lexicon.insert("weirdo".to_string(), RiskCategory::Harassment);

        lexicon
    }

    fn initialize_sentiment_lexicon() -> HashMap<String, Sentiment> {
        let mut lexicon = HashMap::new();

        // Positive sentiment
        lexicon.insert("happy".to_string(), Sentiment::Positive);
        lexicon.insert("love".to_string(), Sentiment::Positive);
        lexicon.insert("great".to_string(), Sentiment::Positive);

        // Negative sentiment
        lexicon.insert("hate".to_string(), Sentiment::Negative);
        lexicon.insert("angry".to_string(), Sentiment::Negative);
        lexicon.insert("sad".to_string(), Sentiment::Negative);

        lexicon
    }
}

// ============================================================================
// RULE SUPERVISOR (catch_unwind + Timeout Budget + Exponential Backoff)
// ============================================================================

/// Configuration for isolated, panic-safe rule evaluation.
#[derive(Debug, Clone)]
pub struct RuleSupervisorConfig {
    /// Per-rule execution time budget. Rules exceeding it are recorded as timed out
    /// and enter backoff quarantine on repeated violations.
    pub rule_timeout: std::time::Duration,
    /// Consecutive failures (panic or timeout) before a rule is quarantined.
    pub max_consecutive_failures: u32,
    /// Initial quarantine duration after crossing `max_consecutive_failures`.
    pub base_backoff: std::time::Duration,
    /// Upper bound for exponential backoff quarantine.
    pub max_backoff: std::time::Duration,
}

impl Default for RuleSupervisorConfig {
    fn default() -> Self {
        Self {
            rule_timeout: std::time::Duration::from_millis(50),
            max_consecutive_failures: 2,
            base_backoff: std::time::Duration::from_millis(100),
            max_backoff: std::time::Duration::from_secs(30),
        }
    }
}

/// Outcome of evaluating a single rule under supervisor isolation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum RuleOutcome {
    Evaluated(RuleEvaluationResult),
    Panicked { rule_id: String, reason: String },
    TimedOut { rule_id: String, elapsed_ms: u64, timeout_ms: u64 },
    Quarantined { rule_id: String, retry_after_ms: u64 },
}

#[derive(Debug, Clone, Default)]
struct RuleHealth {
    consecutive_failures: u32,
    quarantined_until: Option<std::time::Instant>,
}

/// Supervises dynamic/AST rule evaluation so no malformed input, panic, or slow
/// rule can crash or stall the tracking loop.
pub struct RuleSupervisor {
    config: RuleSupervisorConfig,
    health: HashMap<String, RuleHealth>,
}

impl RuleSupervisor {
    pub fn new(config: RuleSupervisorConfig) -> Self {
        Self {
            config,
            health: HashMap::new(),
        }
    }

    /// Runs an arbitrary rule evaluation closure under `catch_unwind` with
    /// exponential-backoff quarantine and timeout accounting.
    pub fn run_rule<F>(&mut self, rule_id: &str, f: F) -> Result<RuleEvaluationResult, RuleOutcome>
    where
        F: FnOnce() -> RuleEvaluationResult,
    {
        let now = std::time::Instant::now();
        if let Some(state) = self.health.get(rule_id) {
            if let Some(until) = state.quarantined_until {
                if until > now {
                    return Err(RuleOutcome::Quarantined {
                        rule_id: rule_id.to_string(),
                        retry_after_ms: until.saturating_duration_since(now).as_millis() as u64,
                    });
                }
            }
        }

        let start = std::time::Instant::now();
        let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
        let elapsed = start.elapsed();

        match caught {
            Err(payload) => {
                let reason = payload
                    .downcast_ref::<&str>()
                    .map(|s| (*s).to_string())
                    .or_else(|| payload.downcast_ref::<String>().cloned())
                    .unwrap_or_else(|| "unknown panic payload".to_string());
                self.record_failure(rule_id, now);
                tracing::error!(
                    rule_id = rule_id,
                    elapsed_ms = elapsed.as_millis() as u64,
                    "Rule panicked inside supervisor and was isolated: {reason}"
                );
                Err(RuleOutcome::Panicked {
                    rule_id: rule_id.to_string(),
                    reason,
                })
            }
            Ok(_) if elapsed > self.config.rule_timeout => {
                self.record_failure(rule_id, now);
                tracing::warn!(
                    rule_id = rule_id,
                    elapsed_ms = elapsed.as_millis() as u64,
                    timeout_ms = self.config.rule_timeout.as_millis() as u64,
                    "Rule exceeded execution budget inside supervisor"
                );
                Err(RuleOutcome::TimedOut {
                    rule_id: rule_id.to_string(),
                    elapsed_ms: elapsed.as_millis() as u64,
                    timeout_ms: self.config.rule_timeout.as_millis() as u64,
                })
            }
            Ok(result) => {
                self.record_success(rule_id);
                Ok(result)
            }
        }
    }

    /// Runs a rule closure on a dedicated worker thread with a hard wall-clock
    /// timeout so even a non-cooperative hang cannot block tracking.
    pub fn run_rule_hard_timeout<F>(
        &mut self,
        rule_id: &str,
        f: F,
    ) -> Result<RuleEvaluationResult, RuleOutcome>
    where
        F: FnOnce() -> RuleEvaluationResult + Send + 'static,
    {
        let now = std::time::Instant::now();
        if let Some(state) = self.health.get(rule_id) {
            if let Some(until) = state.quarantined_until {
                if until > now {
                    return Err(RuleOutcome::Quarantined {
                        rule_id: rule_id.to_string(),
                        retry_after_ms: until.saturating_duration_since(now).as_millis() as u64,
                    });
                }
            }
        }

        let timeout = self.config.rule_timeout;
        let start = std::time::Instant::now();
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        std::thread::spawn(move || {
            let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
            let _ = tx.send(outcome);
        });

        match rx.recv_timeout(timeout) {
            Ok(Ok(result)) => {
                self.record_success(rule_id);
                Ok(result)
            }
            Ok(Err(payload)) => {
                let reason = payload
                    .downcast_ref::<&str>()
                    .map(|s| (*s).to_string())
                    .or_else(|| payload.downcast_ref::<String>().cloned())
                    .unwrap_or_else(|| "unknown panic payload".to_string());
                self.record_failure(rule_id, now);
                Err(RuleOutcome::Panicked {
                    rule_id: rule_id.to_string(),
                    reason,
                })
            }
            Err(_) => {
                self.record_failure(rule_id, now);
                Err(RuleOutcome::TimedOut {
                    rule_id: rule_id.to_string(),
                    elapsed_ms: start.elapsed().as_millis() as u64,
                    timeout_ms: timeout.as_millis() as u64,
                })
            }
        }
    }

    pub fn is_quarantined(&self, rule_id: &str) -> bool {
        let now = std::time::Instant::now();
        self.health
            .get(rule_id)
            .and_then(|s| s.quarantined_until)
            .is_some_and(|until| until > now)
    }

    fn record_success(&mut self, rule_id: &str) {
        if let Some(state) = self.health.get_mut(rule_id) {
            state.consecutive_failures = 0;
            state.quarantined_until = None;
        }
    }

    fn record_failure(&mut self, rule_id: &str, now: std::time::Instant) {
        let state = self.health.entry(rule_id.to_string()).or_default();
        state.consecutive_failures = state.consecutive_failures.saturating_add(1);
        if state.consecutive_failures >= self.config.max_consecutive_failures {
            let exponent = state
                .consecutive_failures
                .saturating_sub(self.config.max_consecutive_failures)
                .min(16);
            let factor = 1u32.checked_shl(exponent).unwrap_or(u32::MAX);
            let backoff = self
                .config
                .base_backoff
                .saturating_mul(factor)
                .min(self.config.max_backoff);
            state.quarantined_until = Some(now + backoff);
        }
    }
}

impl IntelligenceEngine {
    /// Evaluates all enabled rules under `RuleSupervisor` isolation.
    pub fn evaluate_rules_supervised(
        &mut self,
        context: &RuleEvaluationContext,
        supervisor: &mut RuleSupervisor,
    ) -> Vec<RuleOutcome> {
        let rules: Vec<Rule> = self
            .rules
            .values()
            .filter(|r| r.enabled)
            .cloned()
            .collect();

        let mut outcomes = Vec::with_capacity(rules.len());
        for rule in rules {
            let rule_id = rule.id.clone();
            let idempotency_key = rule.idempotency_key.clone();
            let start = std::time::Instant::now();
            let outcome = supervisor.run_rule(&rule_id, || {
                let matched = self.evaluate_rule(&rule, context);
                let idempotency_prevented = idempotency_key
                    .as_deref()
                    .is_some_and(|key| self.check_idempotency(key));
                let action_triggered = matched && !idempotency_prevented;
                RuleEvaluationResult {
                    rule_id: rule.id.clone(),
                    matched,
                    action_triggered,
                    execution_time_microseconds: start.elapsed().as_micros() as u64,
                    idempotency_prevented,
                }
            });

            match outcome {
                Ok(result) => {
                    if result.action_triggered {
                        if let Some(key) = &idempotency_key {
                            self.record_idempotency(key);
                        }
                    }
                    self.evaluation_history.push(result.clone());
                    outcomes.push(RuleOutcome::Evaluated(result));
                }
                Err(isolated) => outcomes.push(isolated),
            }
        }

        outcomes
    }
}

impl Default for IntelligenceEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_intelligence_engine_creation() {
        let engine = IntelligenceEngine::new();
        assert_eq!(engine.rules.len(), 0);
        assert!(!engine.safety_lexicon.is_empty());
    }

    #[test]
    fn test_safety_classification() {
        let engine = IntelligenceEngine::new();

        let result = engine.classify_safety("You are stupid and I hate you");
        assert!(!result.categories.is_empty());
        assert!(matches!(
            result.risk_level,
            RiskLevel::Medium | RiskLevel::High
        ));
    }

    #[test]
    fn test_sentiment_analysis() {
        let engine = IntelligenceEngine::new();

        let result = engine.analyze_sentiment("I am so happy today!");
        assert!(matches!(result.sentiment, Sentiment::Positive));
    }

    #[test]
    fn test_rule_evaluation() {
        let mut engine = IntelligenceEngine::new();

        let rule = Rule {
            id: "rule1".to_string(),
            name: "Test Rule".to_string(),
            conditions: vec![RuleCondition {
                field: RuleField::ScreenTimeMinutesToday,
                operator: RuleOperator::GreaterThan,
                value: json!(120),
            }],
            action: RuleAction::BlockApp,
            priority: 1,
            enabled: true,
            idempotency_key: None,
        };

        engine.add_rule(rule).unwrap();

        let context = RuleEvaluationContext {
            screen_time_minutes_today: 150,
            app_category: "games".to_string(),
            current_hour: 14,
            day_of_week: 3,
            ai_risk_severity: 0,
            co2_saved_grams: 0.0,
            habit_streak_days: 0,
            dpi_data: None,
        };

        let results = engine.evaluate_rules(&context);
        assert_eq!(results.len(), 1);
        assert!(results[0].matched);
    }

    #[test]
    fn test_idempotency() {
        let mut engine = IntelligenceEngine::new();

        let rule = Rule {
            id: "rule1".to_string(),
            name: "Test Rule".to_string(),
            conditions: vec![],
            action: RuleAction::SendNotification,
            priority: 1,
            enabled: true,
            idempotency_key: Some("test_key".to_string()),
        };

        engine.add_rule(rule).unwrap();

        let context = RuleEvaluationContext {
            screen_time_minutes_today: 150,
            app_category: "games".to_string(),
            current_hour: 14,
            day_of_week: 3,
            ai_risk_severity: 0,
            co2_saved_grams: 0.0,
            habit_streak_days: 0,
            dpi_data: None,
        };

        // First evaluation should trigger action
        let results1 = engine.evaluate_rules(&context);
        assert!(results1[0].action_triggered);

        // Second evaluation should be prevented by idempotency
        let results2 = engine.evaluate_rules(&context);
        assert!(!results2[0].action_triggered);
        assert!(results2[0].idempotency_prevented);
    }

    #[test]
    fn evaluates_all_numeric_comparison_directions() {
        let context = RuleEvaluationContext {
            screen_time_minutes_today: 120,
            app_category: "games".to_string(),
            current_hour: 14,
            day_of_week: 3,
            ai_risk_severity: 0,
            co2_saved_grams: 0.0,
            habit_streak_days: 0,
            dpi_data: None,
        };

        for operator in [
            RuleOperator::GreaterThanOrEqual,
            RuleOperator::LessThanOrEqual,
            RuleOperator::Equal,
        ] {
            let condition = RuleCondition {
                field: RuleField::ScreenTimeMinutesToday,
                operator,
                value: json!(120),
            };
            let rule = Rule {
                id: format!("operator-{operator:?}"),
                name: "operator coverage".to_string(),
                conditions: vec![condition],
                action: RuleAction::LogEvent,
                priority: 1,
                enabled: true,
                idempotency_key: None,
            };
            let mut engine = IntelligenceEngine::new();
            engine.add_rule(rule).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            assert!(engine.evaluate_rules(&context)[0].matched);
        }
    }

    #[test]
    fn test_rule_supervisor_isolates_panic_and_quarantines() {
        let mut supervisor = RuleSupervisor::new(RuleSupervisorConfig {
            rule_timeout: std::time::Duration::from_millis(50),
            max_consecutive_failures: 2,
            base_backoff: std::time::Duration::from_millis(200),
            max_backoff: std::time::Duration::from_secs(5),
        });

        let err1 = supervisor.run_rule("bad_rule", || -> RuleEvaluationResult {
            panic!("boom");
        });
        assert!(matches!(err1, Err(RuleOutcome::Panicked { .. })));
        assert!(!supervisor.is_quarantined("bad_rule"));

        let err2 = supervisor.run_rule("bad_rule", || -> RuleEvaluationResult {
            panic!("boom again");
        });
        assert!(matches!(err2, Err(RuleOutcome::Panicked { .. })));
        assert!(supervisor.is_quarantined("bad_rule"));

        let err3 = supervisor.run_rule("bad_rule", || RuleEvaluationResult {
            rule_id: "bad_rule".into(),
            matched: true,
            action_triggered: true,
            execution_time_microseconds: 1,
            idempotency_prevented: false,
        });
        assert!(matches!(err3, Err(RuleOutcome::Quarantined { .. })));
    }

    #[test]
    fn test_rule_supervisor_hard_timeout_prevents_hang() {
        let mut supervisor = RuleSupervisor::new(RuleSupervisorConfig {
            rule_timeout: std::time::Duration::from_millis(20),
            max_consecutive_failures: 1,
            base_backoff: std::time::Duration::from_millis(200),
            max_backoff: std::time::Duration::from_secs(5),
        });

        let outcome = supervisor.run_rule_hard_timeout("slow_rule", || {
            std::thread::sleep(std::time::Duration::from_millis(120));
            RuleEvaluationResult {
                rule_id: "slow_rule".into(),
                matched: false,
                action_triggered: false,
                execution_time_microseconds: 0,
                idempotency_prevented: false,
            }
        });
        assert!(matches!(outcome, Err(RuleOutcome::TimedOut { .. })));
        assert!(supervisor.is_quarantined("slow_rule"));
    }
}
