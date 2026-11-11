//! Web Filter Autonomous Agent
//!
//! Evaluates web access attempts and URL checks to determine appropriate filtering
//! decisions based on content categories, risk scores, and family safety policies.
//!
//! # Context-Aware Decision Making
//! The WebFilterAgent now incorporates multiple context sources:
//! - Sentiment/burnout state from SentimentAgent
//! - Learned thresholds from LearningAgent
//! - Time-based context (hour of day, day type)
//! - Effective autonomy level
//! - Recent decision history
//!
//! # Threshold
//! Default risk threshold: 0.70 (70/100).
//! Can be adjusted by the LearningAgent (consulted via `threshold_override`).
//!
//! # Risk Categories
//! Categories with associated risk scores (0.0-1.0):
//! - porn: 1.0 (highest risk)
//! - violence: 0.9
//! - gambling: 0.85
//! - proxies: 0.8
//! - malware: 0.95
//! - social: 0.3
//! - entertainment: 0.4
//! - news: 0.2
//! - education: 0.1
//! - unknown: 0.5 (moderate risk by default)

use crate::swarm::agent::SwarmAgent;
use crate::swarm::agents::learning_agent::DayType;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation,
    LearnedThresholds, SwarmMessage, SwarmMessagePayload,
};
use crate::swarm::usage_data_repository::{UsageData, UsageDataRepository};
use chrono::{DateTime, Datelike, Timelike, Utc, Weekday};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tracing::{info, warn};

const DEFAULT_RISK_THRESHOLD: f64 = 0.70;
const CONTEXT_CACHE_TTL_SECONDS: u64 = 30; // 30 seconds cache for context

/// Risk score for a web content category (0.0 = safe, 1.0 = dangerous)
type CategoryRisk = f64;

/// Decision types for web filtering
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum WebFilterDecision {
    Allow,
    AllowWithLimits { minutes: u32 },
    SoftBlock,
    HardBlock,
}

/// Time bucket for contextual decision making
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum WebFilterTimeBucket {
    SchoolMorning, // 6:00 - 9:00 (school hours)
    Morning,       // 9:00 - 12:00
    Afternoon,     // 12:00 - 18:00
    Evening,       // 18:00 - 22:00
    Night,         // 22:00 - 6:00
}

/// Contextual information for web filtering decisions
#[derive(Debug, Clone)]
struct WebFilterContext {
    _tenant_id: String,
    _device_id: String,
    current_time_bucket: WebFilterTimeBucket,
    day_type: DayType,
    burnout_score: f64,
    burnout_available: bool,
    learned_threshold: Option<f64>,
    effective_autonomy: AutonomyLevel,
    _recent_decisions_count: u32, // Last 24 hours
    _timestamp_ms: u64,
}

struct ExplanationInput<'a> {
    url: &'a str,
    domain: &'a str,
    category_hint: &'a Option<String>,
    base_risk_score: f64,
    adjusted_risk_score: f64,
    threshold: f64,
    adjusted_threshold: f64,
    threshold_source: &'a str,
    decision: &'a WebFilterDecision,
    context: &'a WebFilterContext,
}

/// Cached context entry
#[derive(Clone)]
struct ContextCacheEntry {
    context: WebFilterContext,
    cached_at: Instant,
}

impl WebFilterDecision {
    pub fn as_str(&self) -> &str {
        match self {
            WebFilterDecision::Allow => "ALLOW",
            WebFilterDecision::AllowWithLimits { .. } => "ALLOW_WITH_LIMITS",
            WebFilterDecision::SoftBlock => "SOFT_BLOCK",
            WebFilterDecision::HardBlock => "HARD_BLOCK",
        }
    }
}

pub struct WebFilterAgent {
    processed_count: Arc<AtomicU64>,
    decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
    /// Threshold override from LearningAgent. Protected by RwLock because it
    /// can be updated asynchronously via `autonomy_level_changed`.
    threshold_override: Arc<RwLock<Option<f64>>>,
    /// Category risk scores (can be updated dynamically)
    category_risks: Arc<RwLock<HashMap<String, CategoryRisk>>>,
    /// Usage data repository for sentiment/burnout context
    usage_repo: Option<Arc<UsageDataRepository>>,
    /// Learned thresholds from LearningAgent (will be injected)
    learned_thresholds: Arc<RwLock<Option<LearnedThresholds>>>,
    /// Context cache to avoid hitting DB on every request
    context_cache: Arc<RwLock<HashMap<String, ContextCacheEntry>>>,
    /// Recent decision history per device (device_id -> Vec<timestamp_ms>)
    decision_history: Arc<RwLock<HashMap<String, Vec<u64>>>>,
}

impl WebFilterAgent {
    pub fn new() -> Self {
        Self::with_usage_repo(None)
    }

    pub fn with_usage_repo(usage_repo: Option<Arc<UsageDataRepository>>) -> Self {
        let mut default_risks = HashMap::new();

        // Initialize default category risk scores
        default_risks.insert("porn".to_string(), 1.0);
        default_risks.insert("violence".to_string(), 0.9);
        default_risks.insert("gambling".to_string(), 0.85);
        default_risks.insert("proxies".to_string(), 0.8);
        default_risks.insert("malware".to_string(), 0.95);
        default_risks.insert("social".to_string(), 0.3);
        default_risks.insert("entertainment".to_string(), 0.4);
        default_risks.insert("news".to_string(), 0.2);
        default_risks.insert("education".to_string(), 0.1);
        default_risks.insert("unknown".to_string(), 0.5);

        Self {
            processed_count: Arc::new(AtomicU64::new(0)),
            decision_count: Arc::new(AtomicU64::new(0)),
            last_active: Arc::new(AtomicU64::new(0)),
            threshold_override: Arc::new(RwLock::new(None)),
            category_risks: Arc::new(RwLock::new(default_risks)),
            usage_repo,
            learned_thresholds: Arc::new(RwLock::new(None)),
            context_cache: Arc::new(RwLock::new(HashMap::new())),
            decision_history: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Update learned thresholds from LearningAgent
    pub async fn update_learned_thresholds(&self, thresholds: LearnedThresholds) {
        *self.learned_thresholds.write().await = Some(thresholds);
        info!("WebFilterAgent: Updated learned thresholds from LearningAgent");
    }

    /// Update the risk threshold (called by LearningAgent/Orchestrator).
    pub async fn set_threshold(&self, value: f64) {
        let clamped = value.clamp(0.0, 1.0);
        *self.threshold_override.write().await = Some(clamped);
        info!("WebFilterAgent: Risk threshold updated to {:.4}", clamped);
    }

    /// Update risk score for a specific category
    pub async fn set_category_risk(&self, category: String, risk: f64) {
        let clamped = risk.clamp(0.0, 1.0);
        let mut risks = self.category_risks.write().await;
        risks.insert(category.clone(), clamped);
        info!(
            "WebFilterAgent: Category '{}' risk updated to {:.4}",
            category, clamped
        );
    }

    async fn effective_threshold(&self) -> (f64, &'static str) {
        match *self.threshold_override.read().await {
            Some(v) => (v, "learned"),
            None => (DEFAULT_RISK_THRESHOLD, "default"),
        }
    }

    fn now_ms() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64
    }

    /// Get time bucket from timestamp
    fn get_time_bucket(timestamp_ms: u64) -> WebFilterTimeBucket {
        let dt =
            DateTime::<Utc>::from_timestamp_millis(timestamp_ms as i64).unwrap_or_else(Utc::now);
        let hour = dt.hour();

        if (6..9).contains(&hour) {
            WebFilterTimeBucket::SchoolMorning
        } else if (9..12).contains(&hour) {
            WebFilterTimeBucket::Morning
        } else if (12..18).contains(&hour) {
            WebFilterTimeBucket::Afternoon
        } else if (18..22).contains(&hour) {
            WebFilterTimeBucket::Evening
        } else {
            WebFilterTimeBucket::Night
        }
    }

    /// Get day type from timestamp
    fn get_day_type(timestamp_ms: u64) -> DayType {
        let dt =
            DateTime::<Utc>::from_timestamp_millis(timestamp_ms as i64).unwrap_or_else(Utc::now);

        match dt.weekday() {
            Weekday::Sat | Weekday::Sun => DayType::Weekend,
            _ => DayType::Weekday,
        }
    }

    /// Build context for a web filtering decision
    async fn build_context(
        &self,
        tenant_id: &str,
        device_id: &str,
        effective_autonomy: AutonomyLevel,
        timestamp_ms: u64,
    ) -> WebFilterContext {
        let cache_key = format!("{}:{}", tenant_id, device_id);

        // Check cache first
        {
            let cache = self.context_cache.read().await;
            if let Some(entry) = cache.get(&cache_key) {
                if entry.cached_at.elapsed() < Duration::from_secs(CONTEXT_CACHE_TTL_SECONDS) {
                    return entry.context.clone();
                }
            }
        }

        // Build fresh context
        let current_time_bucket = Self::get_time_bucket(timestamp_ms);
        let day_type = Self::get_day_type(timestamp_ms);

        // Get burnout score from SentimentAgent (via usage repo)
        let (burnout_score, burnout_available) = if let Some(repo) = &self.usage_repo {
            match repo.get_usage_data(device_id, 4).await {
                Ok(usage_data) => {
                    // Calculate burnout score using same logic as SentimentAgent
                    let score = self.calculate_burnout_score(&usage_data);
                    (score, true)
                }
                Err(e) => {
                    warn!(
                        "WebFilterAgent: Failed to get usage data for sentiment context: {}",
                        e
                    );
                    (0.5, false) // Default medium burnout when unavailable
                }
            }
        } else {
            (0.5, false) // Default when no usage repo
        };

        // Get learned threshold for WebFilter
        let learned_threshold = {
            let learned = self.learned_thresholds.read().await;
            learned.as_ref().and_then(|l| l.get(&AgentRole::WebFilter))
        };

        // Get recent decision count (last 24 hours)
        let recent_decisions_count = self.get_recent_decision_count(device_id, 24).await;

        let context = WebFilterContext {
            _tenant_id: tenant_id.to_string(),
            _device_id: device_id.to_string(),
            current_time_bucket,
            day_type,
            burnout_score,
            burnout_available,
            learned_threshold,
            effective_autonomy,
            _recent_decisions_count: recent_decisions_count,
            _timestamp_ms: timestamp_ms,
        };

        // Update cache
        let mut cache = self.context_cache.write().await;
        cache.insert(
            cache_key,
            ContextCacheEntry {
                context: context.clone(),
                cached_at: Instant::now(),
            },
        );

        context
    }

    /// Calculate burnout score (simplified version of SentimentAgent logic)
    fn calculate_burnout_score(&self, usage_data: &UsageData) -> f64 {
        let mut score = 0.0;

        // High weight: consecutive minutes (0.4 weight)
        let consecutive_factor = (usage_data.consecutive_minutes as f64 / 60.0).min(1.0);
        score += consecutive_factor * 0.4;

        // Medium weight: hour of day (0.3 weight)
        let hour_factor = if usage_data.hour_of_day >= 22 || usage_data.hour_of_day < 6 {
            1.0 // Night = higher burnout risk
        } else if usage_data.hour_of_day >= 20 || usage_data.hour_of_day < 8 {
            0.7 // Evening/early morning = moderate risk
        } else {
            0.3 // Daytime = lower risk
        };
        score += hour_factor * 0.3;

        // Low weight: app categories (0.2 weight)
        let category_factor = if usage_data.app_categories.contains(&"social".to_string())
            || usage_data.app_categories.contains(&"gaming".to_string())
        {
            1.0
        } else if usage_data
            .app_categories
            .contains(&"entertainment".to_string())
        {
            0.7
        } else {
            0.3
        };
        score += category_factor * 0.2;

        // Small weight: total minutes (0.1 weight)
        let total_factor = (usage_data.total_minutes as f64 / 240.0).min(1.0);
        score += total_factor * 0.1;

        score.clamp(0.0, 1.0)
    }

    /// Get count of recent decisions for a device (last N hours)
    async fn get_recent_decision_count(&self, device_id: &str, hours_back: u32) -> u32 {
        let cutoff_ms = Self::now_ms() - (hours_back as u64 * 3600 * 1000);

        let history = self.decision_history.read().await;
        if let Some(decisions) = history.get(device_id) {
            decisions
                .iter()
                .filter(|&&timestamp| timestamp > cutoff_ms)
                .count() as u32
        } else {
            0
        }
    }

    /// Record a decision in history
    async fn record_decision(&self, device_id: &str, timestamp_ms: u64) {
        let mut history = self.decision_history.write().await;
        let decisions = history
            .entry(device_id.to_string())
            .or_insert_with(Vec::new);
        decisions.push(timestamp_ms);

        // Cleanup old decisions (older than 48 hours)
        let cutoff_ms = timestamp_ms - (48 * 3600 * 1000);
        decisions.retain(|&ts| ts > cutoff_ms);
    }

    /// Calculate risk score for a URL based on its category
    async fn calculate_risk_score(&self, category_hint: &Option<String>) -> f64 {
        let risks = self.category_risks.read().await;

        match category_hint {
            Some(category) => {
                let category_lower = category.to_lowercase();
                *risks.get(&category_lower).unwrap_or(&0.5) // Default to 0.5 for unknown categories
            }
            None => 0.5, // Default moderate risk when no category hint provided
        }
    }

    /// Determine the appropriate filtering decision based on risk score and context
    fn determine_decision(
        &self,
        risk_score: f64,
        threshold: f64,
        context: &WebFilterContext,
    ) -> WebFilterDecision {
        // Adjust threshold based on context
        let adjusted_threshold = self.adjust_threshold_by_context(threshold, context);

        // Adjust risk score based on context
        let adjusted_risk_score = self.adjust_risk_by_context(risk_score, context);

        // Respect autonomy level
        match context.effective_autonomy {
            AutonomyLevel::Shadow => {
                // In Shadow mode, never block - just allow and log
                WebFilterDecision::Allow
            }
            AutonomyLevel::Off => {
                // In Off mode, never block - just allow
                WebFilterDecision::Allow
            }
            AutonomyLevel::Assisted | AutonomyLevel::Full => {
                // Normal decision logic with context-aware adjustments
                if adjusted_risk_score >= 0.9 {
                    // Very high risk: hard block (even in context)
                    WebFilterDecision::HardBlock
                } else if adjusted_risk_score >= adjusted_threshold {
                    // Above adjusted threshold: soft block with exception option
                    WebFilterDecision::SoftBlock
                } else if adjusted_risk_score >= 0.5 {
                    // Moderate risk: allow with time limits
                    WebFilterDecision::AllowWithLimits { minutes: 15 }
                } else {
                    // Low risk: allow
                    WebFilterDecision::Allow
                }
            }
        }
    }

    /// Adjust threshold based on context factors
    fn adjust_threshold_by_context(&self, base_threshold: f64, context: &WebFilterContext) -> f64 {
        let mut adjustment = 0.0;

        // More permissive during school morning if burnout is low
        if context.current_time_bucket == WebFilterTimeBucket::SchoolMorning
            && context.burnout_score < 0.5
            && context.day_type == DayType::Weekday
        {
            adjustment -= 0.1; // Lower threshold = more permissive
        }

        // More strict at night
        if context.current_time_bucket == WebFilterTimeBucket::Night {
            adjustment += 0.15; // Higher threshold = more strict
        }

        // More strict when burnout is high
        if context.burnout_available && context.burnout_score > 0.7 {
            adjustment += 0.1;
        }

        // More permissive on weekends for moderate content
        if context.day_type == DayType::Weekend && context.burnout_score < 0.6 {
            adjustment -= 0.05;
        }

        // Clamp adjustment to prevent extreme values

        (base_threshold + adjustment).clamp(0.3, 0.9)
    }

    /// Adjust risk score based on context factors
    fn adjust_risk_by_context(&self, base_risk: f64, context: &WebFilterContext) -> f64 {
        let mut adjustment = 0.0;

        // Increase perceived risk at night
        if context.current_time_bucket == WebFilterTimeBucket::Night {
            adjustment += 0.1;
        }

        // Increase perceived risk when burnout is high
        if context.burnout_available && context.burnout_score > 0.7 {
            adjustment += 0.15;
        }

        // Decrease perceived risk during school hours for educational content
        if context.current_time_bucket == WebFilterTimeBucket::SchoolMorning
            && context.day_type == DayType::Weekday
            && context.burnout_score < 0.4
        {
            adjustment -= 0.1;
        }

        // Clamp to valid range
        (base_risk + adjustment).clamp(0.0, 1.0)
    }

    /// Generate a high-quality decision explanation in Spanish with context
    fn generate_explanation(&self, input: ExplanationInput<'_>) -> DecisionExplanation {
        let ExplanationInput {
            url,
            domain,
            category_hint,
            base_risk_score,
            adjusted_risk_score,
            threshold,
            adjusted_threshold,
            threshold_source,
            decision,
            context,
        } = input;
        let category_text = category_hint
            .as_ref()
            .map(|c| c.as_str())
            .unwrap_or("desconocida");

        let decision_text = decision.as_str();
        let decision_description = match decision {
            WebFilterDecision::Allow => "permitido sin restricciones",
            WebFilterDecision::AllowWithLimits { minutes } => {
                &format!("permitido con límite de tiempo de {} minutos", minutes)
            }
            WebFilterDecision::SoftBlock => "bloqueado con opción de solicitar excepción",
            WebFilterDecision::HardBlock => "bloqueado completamente",
        };

        // Build context description
        let time_bucket_text = match context.current_time_bucket {
            WebFilterTimeBucket::SchoolMorning => "horario escolar matutino",
            WebFilterTimeBucket::Morning => "mañana",
            WebFilterTimeBucket::Afternoon => "tarde",
            WebFilterTimeBucket::Evening => "noche",
            WebFilterTimeBucket::Night => "madrugada",
        };

        let day_type_text = match context.day_type {
            DayType::Weekday => "día laboral",
            DayType::Weekend => "fin de semana",
        };

        let burnout_text = if context.burnout_available {
            format!("{:.0}/100", context.burnout_score * 100.0)
        } else {
            "no disponible".to_string()
        };

        let autonomy_text = match context.effective_autonomy {
            AutonomyLevel::Off => "Off (solo observación)",
            AutonomyLevel::Shadow => "Shadow (simulación sin ejecución)",
            AutonomyLevel::Assisted => "Assisted (requiere aprobación)",
            AutonomyLevel::Full => "Full (autónomo)",
        };

        // Build contextual adjustment explanation
        let mut context_factors = Vec::new();

        if context.burnout_available {
            if context.burnout_score > 0.7 {
                context_factors.push(format!("burnout alto ({})", burnout_text));
            } else if context.burnout_score < 0.4 {
                context_factors.push(format!("burnout bajo ({})", burnout_text));
            }
        }

        if context.current_time_bucket == WebFilterTimeBucket::Night {
            context_factors.push("horario nocturno".to_string());
        } else if context.current_time_bucket == WebFilterTimeBucket::SchoolMorning {
            context_factors.push("horario escolar".to_string());
        }

        if context.day_type == DayType::Weekend {
            context_factors.push("fin de semana".to_string());
        }

        let context_adjustment_text = if context_factors.is_empty() {
            "sin ajustes contextuales significativos".to_string()
        } else {
            format!("considerando: {}", context_factors.join(", "))
        };

        // Build summary with context
        let summary = if base_risk_score != adjusted_risk_score || threshold != adjusted_threshold {
            format!(
                "He evaluado el acceso a '{}' (dominio: {}) y lo he clasificado como '{}' \
                 con un índice de riesgo base de {:.0}/100. {} el umbral {} de {:.0}/100. \
                 Tras ajustes contextuales ({}, {}, {}), el riesgo efectivo fue {:.0}/100 \
                 vs umbral ajustado {:.0}/100. Decisión final: {}.",
                url,
                domain,
                category_text,
                base_risk_score * 100.0,
                if base_risk_score > threshold {
                    "Superando"
                } else {
                    "Sin superar"
                },
                threshold_source,
                threshold * 100.0,
                time_bucket_text,
                day_type_text,
                context_adjustment_text,
                adjusted_risk_score * 100.0,
                adjusted_threshold * 100.0,
                decision_description
            )
        } else {
            format!(
                "He evaluado el acceso a '{}' (dominio: {}) y lo he clasificado como '{}' \
                 con un índice de riesgo de {:.0}/100. {} el umbral {} de {:.0}/100 \
                 ({}), por lo que la decisión final es: {}.",
                url,
                domain,
                category_text,
                base_risk_score * 100.0,
                if base_risk_score > threshold {
                    "Superando"
                } else {
                    "Sin superar"
                },
                threshold_source,
                threshold * 100.0,
                context_adjustment_text,
                decision_description
            )
        };

        // Build reasoning steps with context
        let mut reasoning_steps = vec![
            format!("1. URL analizada: {}", url),
            format!("2. Dominio extraído: {}", domain),
            format!("3. Categoría identificada: {}", category_text),
            format!(
                "4. Índice de riesgo base: {:.2} ({:.0}/100)",
                base_risk_score,
                base_risk_score * 100.0
            ),
            format!(
                "5. Contexto temporal: {} ({})",
                time_bucket_text, day_type_text
            ),
        ];

        if context.burnout_available {
            reasoning_steps.push(format!("6. Estado de burnout: {}/100", burnout_text));
        } else {
            reasoning_steps
                .push("6. Estado de burnout: no disponible (usando defaults)".to_string());
        }

        reasoning_steps.push(format!(
            "7. Umbral {} base: {:.2} ({:.0}/100)",
            threshold_source,
            threshold,
            threshold * 100.0
        ));

        if base_risk_score != adjusted_risk_score {
            reasoning_steps.push(format!(
                "8. Riesgo ajustado por contexto: {:.2} ({:.0}/100)",
                adjusted_risk_score,
                adjusted_risk_score * 100.0
            ));
        }

        if threshold != adjusted_threshold {
            reasoning_steps.push(format!(
                "9. Umbral ajustado por contexto: {:.2} ({:.0}/100)",
                adjusted_threshold,
                adjusted_threshold * 100.0
            ));
        }

        let step_num = reasoning_steps.len() + 1;
        reasoning_steps.push(format!(
            "{}. Comparación final: riesgo {:.0}/100 vs umbral {:.0}/100",
            step_num,
            adjusted_risk_score * 100.0,
            adjusted_threshold * 100.0
        ));

        let step_num = reasoning_steps.len() + 1;
        reasoning_steps.push(format!(
            "{}. Decisión tomada: {} ({})",
            step_num, decision_text, decision_description
        ));

        let step_num = reasoning_steps.len() + 1;
        reasoning_steps.push(format!(
            "{}. Nivel de autonomía: {}",
            step_num, autonomy_text
        ));

        DecisionExplanation {
            summary,
            reasoning_steps,
            threshold_used: adjusted_threshold,
            threshold_source: threshold_source.to_string(),
            threshold_last_adjusted: None,
            autonomy_mode: context.effective_autonomy,
            requires_approval: matches!(decision, WebFilterDecision::SoftBlock)
                || context.effective_autonomy == AutonomyLevel::Assisted,
        }
    }
}

impl Default for WebFilterAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmAgent for WebFilterAgent {
    fn role(&self) -> AgentRole {
        AgentRole::WebFilter
    }

    fn handle_message<'a>(
        &'a self,
        msg: &'a SwarmMessage,
    ) -> Pin<Box<dyn Future<Output = Option<AgentDecision>> + Send + 'a>> {
        Box::pin(async move {
            self.processed_count.fetch_add(1, Ordering::Relaxed);
            self.last_active.store(Self::now_ms(), Ordering::Relaxed);

            let _span = tracing::info_span!(
                "agent.handle_message",
                agent_role = "WebFilterAgent",
                correlation_id = %msg.correlation_id.0,
            );
            let _enter = _span.enter();

            match &msg.payload {
                SwarmMessagePayload::WebAccessCheck {
                    tenant_id,
                    device_id,
                    url,
                    domain,
                    category_hint,
                    timestamp,
                } => {
                    info!(
                        "WebFilterAgent: Processing web access check for device {}, URL: {}",
                        device_id, url
                    );

                    // Get effective autonomy level (will be set by Orchestrator, use Off as fallback)
                    let effective_autonomy = AutonomyLevel::Off; // Will be overwritten by Orchestrator

                    // Build context for this decision
                    let context = self
                        .build_context(tenant_id, device_id, effective_autonomy, *timestamp)
                        .await;

                    // Get base threshold
                    let (base_threshold, threshold_source) = self.effective_threshold().await;

                    // Use learned threshold if available
                    let threshold = context.learned_threshold.unwrap_or(base_threshold);

                    // Calculate base risk score
                    let base_risk_score = self.calculate_risk_score(category_hint).await;

                    // Make context-aware decision
                    let decision = self.determine_decision(base_risk_score, threshold, &context);

                    // Calculate adjusted values for explanation
                    let adjusted_threshold = self.adjust_threshold_by_context(threshold, &context);
                    let adjusted_risk_score =
                        self.adjust_risk_by_context(base_risk_score, &context);

                    // Generate context-aware explanation
                    let explanation = self.generate_explanation(ExplanationInput {
                        url,
                        domain,
                        category_hint,
                        base_risk_score,
                        adjusted_risk_score,
                        threshold,
                        adjusted_threshold,
                        threshold_source,
                        decision: &decision,
                        context: &context,
                    });

                    // Record decision in history
                    self.record_decision(device_id, *timestamp).await;

                    self.decision_count.fetch_add(1, Ordering::Relaxed);

                    Some(AgentDecision {
                        decision_id: format!("wf-{}-{}", device_id, msg.correlation_id.0),
                        tenant_id: tenant_id.clone(),
                        agent_role: AgentRole::WebFilter,
                        correlation_id: msg.correlation_id.clone(),
                        action_proposed: decision.as_str().to_string(),
                        rationale: format!(
                            "Context-aware web filtering decision for {} (risk: {:.2}, context: {:?})",
                            url, base_risk_score, context.current_time_bucket
                        ),
                        confidence: 0.85, // High confidence in category-based filtering
                        explanation: Some(explanation),
                        autonomy_level: effective_autonomy, // Will be set by Orchestrator
                        was_executed: false,
                        pending_approval: matches!(decision, WebFilterDecision::SoftBlock) || effective_autonomy == AutonomyLevel::Assisted,
                        expires_at_ms: None,
                        requires_user_approval: matches!(decision, WebFilterDecision::SoftBlock) || effective_autonomy == AutonomyLevel::Assisted,
                        approved: false,
                        created_at_ms: Self::now_ms(),
                    })
                }
                _ => {
                    info!("WebFilterAgent: Ignoring irrelevant message type");
                    None
                }
            }
        })
    }

    fn reflect<'a>(&'a self) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            // Self-reflection: could analyze patterns in blocked/allowed URLs
            // to suggest category risk adjustments to LearningAgent
            info!(
                "WebFilterAgent: Reflection - processed: {}, decisions: {}",
                self.processed_count.load(Ordering::Relaxed),
                self.decision_count.load(Ordering::Relaxed)
            );
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            AgentStatusInfo {
                role: AgentRole::WebFilter,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: self.decision_count.load(Ordering::Relaxed),
                avg_latency_ms: 0.0,
                confidence_avg: 0.0,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }

    fn autonomy_level_changed<'a>(
        &'a self,
        _new_level: AutonomyLevel,
    ) -> Pin<Box<dyn Future<Output = ()> + Send + 'a>> {
        Box::pin(async move {
            info!("WebFilterAgent: Autonomy level changed to {:?}", _new_level);
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::swarm::types::{CorrelationId, MessagePriority};

    #[tokio::test]
    async fn test_low_risk_url_allowed() {
        let agent = WebFilterAgent::new();
        let _url = "https://example.com";
        let _domain = "example.com";
        let category_hint = Some("education".to_string());

        let risk_score = agent.calculate_risk_score(&category_hint).await;
        assert!(risk_score <= 0.2, "Education category should have low risk");

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Morning,
            day_type: DayType::Weekday,
            burnout_score: 0.3,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        assert_eq!(decision, WebFilterDecision::Allow);
    }

    #[tokio::test]
    async fn test_high_risk_url_blocked() {
        let agent = WebFilterAgent::new();
        let _url = "https://adult-content.com";
        let _domain = "adult-content.com";
        let category_hint = Some("porn".to_string());

        let risk_score = agent.calculate_risk_score(&category_hint).await;
        assert!(
            risk_score >= 0.9,
            "Porn category should have very high risk"
        );

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.8,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        assert_eq!(decision, WebFilterDecision::HardBlock);
    }

    #[tokio::test]
    async fn test_unknown_category_moderate_risk() {
        let agent = WebFilterAgent::new();
        let category_hint = Some("unknown_category".to_string());

        let risk_score = agent.calculate_risk_score(&category_hint).await;
        assert_eq!(
            risk_score, 0.5,
            "Unknown categories should default to 0.5 risk"
        );

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Afternoon,
            day_type: DayType::Weekday,
            burnout_score: 0.5,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        assert_eq!(decision, WebFilterDecision::AllowWithLimits { minutes: 15 });
    }

    #[tokio::test]
    async fn test_context_aware_decision_morning_low_burnout() {
        let agent = WebFilterAgent::new();
        let risk_score = 0.4; // Moderate risk (social media)

        // Morning school hours, low burnout -> more permissive
        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::SchoolMorning,
            day_type: DayType::Weekday,
            burnout_score: 0.3, // Low burnout
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        // Should be more permissive (Allow or AllowWithLimits)
        assert!(matches!(
            decision,
            WebFilterDecision::Allow | WebFilterDecision::AllowWithLimits { .. }
        ));
    }

    #[tokio::test]
    async fn test_context_aware_decision_night_high_burnout() {
        let agent = WebFilterAgent::new();
        let risk_score = 0.4; // Same moderate risk

        // Night, high burnout -> more strict
        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.8, // High burnout
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        // Should be more strict (SoftBlock or AllowWithLimits)
        assert!(matches!(
            decision,
            WebFilterDecision::SoftBlock | WebFilterDecision::AllowWithLimits { .. }
        ));
    }

    #[tokio::test]
    async fn test_shadow_mode_never_blocks() {
        let agent = WebFilterAgent::new();
        let risk_score = 0.9; // Very high risk

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.9,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Shadow, // Shadow mode
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        // In Shadow mode, should never block
        assert_eq!(decision, WebFilterDecision::Allow);
    }

    #[tokio::test]
    async fn test_off_mode_never_blocks() {
        let agent = WebFilterAgent::new();
        let risk_score = 0.9; // Very high risk

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.9,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Off, // Off mode
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let decision = agent.determine_decision(risk_score, DEFAULT_RISK_THRESHOLD, &context);
        // In Off mode, should never block
        assert_eq!(decision, WebFilterDecision::Allow);
    }

    #[tokio::test]
    async fn test_contextual_explanation_generation() {
        let agent = WebFilterAgent::new();
        let url = "https://social-media.com";
        let domain = "social-media.com";
        let category_hint = Some("social".to_string());
        let base_risk_score = 0.3;
        let threshold = DEFAULT_RISK_THRESHOLD;
        let threshold_source = "default";
        let decision = WebFilterDecision::Allow;

        let context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::SchoolMorning,
            day_type: DayType::Weekday,
            burnout_score: 0.3,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let adjusted_risk = agent.adjust_risk_by_context(base_risk_score, &context);
        let adjusted_threshold = agent.adjust_threshold_by_context(threshold, &context);

        let explanation = agent.generate_explanation(ExplanationInput {
            url,
            domain,
            category_hint: &category_hint,
            base_risk_score,
            adjusted_risk_score: adjusted_risk,
            threshold,
            adjusted_threshold,
            threshold_source,
            decision: &decision,
            context: &context,
        });

        // Verify explanation structure
        assert!(
            !explanation.summary.is_empty(),
            "Summary should not be empty"
        );
        assert!(
            !explanation.reasoning_steps.is_empty(),
            "Reasoning steps should not be empty"
        );
        assert!(
            explanation.reasoning_steps.len() >= 8,
            "Should have at least 8 reasoning steps"
        );

        // Verify context is mentioned in explanation
        assert!(
            explanation.summary.contains("horario") || explanation.summary.contains("contexto"),
            "Summary should mention context"
        );

        // Verify Spanish language content
        assert!(
            explanation.summary.contains("evaluado"),
            "Summary should be in Spanish"
        );
        assert!(
            explanation.summary.contains("riesgo"),
            "Summary should mention risk"
        );
    }

    #[tokio::test]
    async fn test_threshold_adjustment_by_context() {
        let agent = WebFilterAgent::new();

        // Night context should increase threshold (more strict)
        let night_context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.5,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let base_threshold = 0.7;
        let adjusted = agent.adjust_threshold_by_context(base_threshold, &night_context);
        assert!(
            adjusted > base_threshold,
            "Night should increase threshold (more strict)"
        );

        // School morning with low burnout should decrease threshold (more permissive)
        let school_context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::SchoolMorning,
            day_type: DayType::Weekday,
            burnout_score: 0.3,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let adjusted = agent.adjust_threshold_by_context(base_threshold, &school_context);
        assert!(
            adjusted < base_threshold,
            "School morning with low burnout should decrease threshold (more permissive)"
        );
    }

    #[tokio::test]
    async fn test_risk_adjustment_by_context() {
        let agent = WebFilterAgent::new();

        // Night context should increase risk
        let night_context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::Night,
            day_type: DayType::Weekday,
            burnout_score: 0.5,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let base_risk = 0.4;
        let adjusted = agent.adjust_risk_by_context(base_risk, &night_context);
        assert!(adjusted > base_risk, "Night should increase perceived risk");

        // School morning with low burnout should decrease risk
        let school_context = WebFilterContext {
            _tenant_id: "test".to_string(),
            _device_id: "test".to_string(),
            current_time_bucket: WebFilterTimeBucket::SchoolMorning,
            day_type: DayType::Weekday,
            burnout_score: 0.3,
            burnout_available: true,
            learned_threshold: None,
            effective_autonomy: AutonomyLevel::Full,
            _recent_decisions_count: 0,
            _timestamp_ms: WebFilterAgent::now_ms(),
        };

        let adjusted = agent.adjust_risk_by_context(base_risk, &school_context);
        assert!(
            adjusted < base_risk,
            "School morning with low burnout should decrease perceived risk"
        );
    }

    #[tokio::test]
    async fn test_context_caching() {
        let agent = WebFilterAgent::new();

        // First call should build fresh context
        let context1 = agent
            .build_context(
                "tenant1",
                "device1",
                AutonomyLevel::Full,
                WebFilterAgent::now_ms(),
            )
            .await;

        // Immediate second call should return cached context
        let context2 = agent
            .build_context(
                "tenant1",
                "device1",
                AutonomyLevel::Full,
                WebFilterAgent::now_ms(),
            )
            .await;

        // Context should be identical (cached)
        assert_eq!(context1._device_id, context2._device_id);
        assert_eq!(context1._tenant_id, context2._tenant_id);
    }

    #[tokio::test]
    async fn test_decision_history_tracking() {
        let agent = WebFilterAgent::new();
        let device_id = "test_device";
        let timestamp = WebFilterAgent::now_ms();

        // Initially no decisions
        let count = agent.get_recent_decision_count(device_id, 24).await;
        assert_eq!(count, 0);

        // Record some decisions
        agent.record_decision(device_id, timestamp).await;
        agent.record_decision(device_id, timestamp + 1000).await;
        agent.record_decision(device_id, timestamp + 2000).await;

        // Should have 3 recent decisions
        let count = agent.get_recent_decision_count(device_id, 24).await;
        assert_eq!(count, 3);
    }

    #[tokio::test]
    async fn test_learned_threshold_integration() {
        let agent = WebFilterAgent::new();

        // Create learned thresholds
        let mut learned = LearnedThresholds::default();
        learned.set(AgentRole::WebFilter, 0.85); // Higher threshold

        // Update agent with learned thresholds
        agent.update_learned_thresholds(learned).await;

        // Build context - should include learned threshold
        let context = agent
            .build_context(
                "tenant1",
                "device1",
                AutonomyLevel::Full,
                WebFilterAgent::now_ms(),
            )
            .await;

        assert_eq!(context.learned_threshold, Some(0.85));
    }

    #[tokio::test]
    async fn test_time_bucket_detection() {
        // Test morning (6-9)
        let morning_dt = DateTime::<Utc>::from_timestamp(0, 0).unwrap(); // 1970-01-01 00:00:00 UTC
        let morning_ms = morning_dt.timestamp_millis() as u64 + (7 * 3600 * 1000); // 7:00 UTC
        assert_eq!(
            WebFilterAgent::get_time_bucket(morning_ms),
            WebFilterTimeBucket::SchoolMorning
        );

        // Test afternoon (12-18)
        let afternoon_ms = morning_dt.timestamp_millis() as u64 + (14 * 3600 * 1000); // 14:00 UTC
        assert_eq!(
            WebFilterAgent::get_time_bucket(afternoon_ms),
            WebFilterTimeBucket::Afternoon
        );

        // Test night (22-6)
        let night_ms = morning_dt.timestamp_millis() as u64 + (23 * 3600 * 1000); // 23:00 UTC
        assert_eq!(
            WebFilterAgent::get_time_bucket(night_ms),
            WebFilterTimeBucket::Night
        );
    }

    #[tokio::test]
    async fn test_day_type_detection() {
        let epoch = DateTime::<Utc>::from_timestamp(0, 0).unwrap(); // 1970-01-01 was Thursday
        let monday_ms = epoch.timestamp_millis() as u64 + (4 * 24 * 3600 * 1000); // +4 days = Monday (1970-01-05)
        assert_eq!(WebFilterAgent::get_day_type(monday_ms), DayType::Weekday);

        let saturday_ms = epoch.timestamp_millis() as u64 + (2 * 24 * 3600 * 1000); // +2 days = Saturday (1970-01-03)
        assert_eq!(WebFilterAgent::get_day_type(saturday_ms), DayType::Weekend);

        let sunday_ms = epoch.timestamp_millis() as u64 + (3 * 24 * 3600 * 1000); // +3 days = Sunday (1970-01-04)
        assert_eq!(WebFilterAgent::get_day_type(sunday_ms), DayType::Weekend);
    }

    #[tokio::test]
    async fn test_burnout_score_calculation() {
        let agent = WebFilterAgent::new();

        // High burnout scenario
        let high_burnout_data = UsageData {
            device_id: "test".to_string(),
            total_minutes: 300,
            consecutive_minutes: 90,
            session_count: 5,
            hour_of_day: 23, // Night
            app_categories: vec!["social".to_string(), "gaming".to_string()],
            data_source: crate::swarm::usage_data_repository::DataSource::Fallback,
        };

        let high_score = agent.calculate_burnout_score(&high_burnout_data);
        assert!(high_score > 0.7, "High burnout scenario should score > 0.7");

        // Low burnout scenario
        let low_burnout_data = UsageData {
            device_id: "test".to_string(),
            total_minutes: 30,
            consecutive_minutes: 10,
            session_count: 2,
            hour_of_day: 10, // Daytime
            app_categories: vec!["education".to_string()],
            data_source: crate::swarm::usage_data_repository::DataSource::Fallback,
        };

        let low_score = agent.calculate_burnout_score(&low_burnout_data);
        assert!(low_score < 0.5, "Low burnout scenario should score < 0.5");
    }

    #[tokio::test]
    async fn test_message_handling_with_context() {
        let agent = WebFilterAgent::new();

        let message = SwarmMessage {
            correlation_id: CorrelationId::new(),
            tenant_id: "test_tenant".to_string(),
            sender: AgentRole::Orchestrator,
            recipient: Some(AgentRole::WebFilter),
            priority: MessagePriority::Normal,
            timestamp_ms: WebFilterAgent::now_ms(),
            payload: SwarmMessagePayload::WebAccessCheck {
                tenant_id: "test_tenant".to_string(),
                device_id: "test_device".to_string(),
                url: "https://example.com".to_string(),
                domain: "example.com".to_string(),
                category_hint: Some("education".to_string()),
                timestamp: WebFilterAgent::now_ms(),
            },
        };

        let decision = agent.handle_message(&message).await;
        assert!(
            decision.is_some(),
            "Should return a decision for WebAccessCheck"
        );

        let decision = decision.unwrap();
        assert_eq!(decision.agent_role, AgentRole::WebFilter);
        assert!(
            decision.explanation.is_some(),
            "Decision should include explanation"
        );

        let explanation = decision.explanation.unwrap();
        assert!(!explanation.summary.is_empty());
        assert!(!explanation.reasoning_steps.is_empty());

        // Verify explanation includes context information
        let steps_text = explanation.reasoning_steps.join(" ");
        assert!(
            steps_text.contains("Contexto temporal") || steps_text.contains("horario"),
            "Explanation should include temporal context"
        );
    }

    #[tokio::test]
    async fn test_threshold_override() {
        let agent = WebFilterAgent::new();

        // Initially should use default threshold
        let (threshold, source) = agent.effective_threshold().await;
        assert_eq!(threshold, DEFAULT_RISK_THRESHOLD);
        assert_eq!(source, "default");

        // Set custom threshold
        agent.set_threshold(0.85).await;

        // Should now use learned threshold
        let (threshold, source) = agent.effective_threshold().await;
        assert_eq!(threshold, 0.85);
        assert_eq!(source, "learned");
    }

    #[tokio::test]
    async fn test_category_risk_update() {
        let agent = WebFilterAgent::new();

        // Set custom risk for a category
        agent
            .set_category_risk("custom_category".to_string(), 0.75)
            .await;

        // Verify the risk was updated
        let risk_score = agent
            .calculate_risk_score(&Some("custom_category".to_string()))
            .await;
        assert_eq!(risk_score, 0.75);
    }

    #[tokio::test]
    async fn test_risk_clamping() {
        let agent = WebFilterAgent::new();

        // Test threshold clamping
        agent.set_threshold(1.5).await; // Above 1.0
        let (threshold, _) = agent.effective_threshold().await;
        assert_eq!(threshold, 1.0, "Should clamp to 1.0");

        agent.set_threshold(-0.5).await; // Below 0.0
        let (threshold, _) = agent.effective_threshold().await;
        assert_eq!(threshold, 0.0, "Should clamp to 0.0");

        // Test category risk clamping
        agent.set_category_risk("test".to_string(), 2.0).await;
        let risk = agent.calculate_risk_score(&Some("test".to_string())).await;
        assert_eq!(risk, 1.0, "Should clamp category risk to 1.0");
    }
}
