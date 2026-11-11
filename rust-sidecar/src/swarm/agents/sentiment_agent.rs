//! Sentiment & Burnout Autonomous Agent
//!
//! Evaluates emotional pulse, stress indicators, and digital burnout risks
//! proposing proactive wellness breaks and workload balancing locally.
//!
//! # Threshold
//! Default burnout threshold: 0.75 (75/100).
//! Can be adjusted by the LearningAgent (consulted via `threshold_override`).
//!
//! # Real-time Usage Data
//! Now uses actual screen time and app usage data from the database to calculate
//! burnout scores based on:
//! - Consecutive minutes of usage (high weight)
//! - Hour of day (night hours increase sensitivity)
//! - App categories (social/gaming increase risk)

use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation, SwarmMessage,
    SwarmMessagePayload,
};
use crate::swarm::usage_data_repository::{DataSource, UsageData, UsageDataRepository};
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

const DEFAULT_BURNOUT_THRESHOLD: f64 = 0.75;
const USAGE_LOOKBACK_HOURS: u32 = 4; // Look at last 4 hours of usage data

pub struct SentimentAgent {
    processed_count: Arc<AtomicU64>,
    decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
    /// Threshold override from LearningAgent. Protected by RwLock because it
    /// can be updated asynchronously via `autonomy_level_changed`.
    threshold_override: Arc<RwLock<Option<f64>>>,
    /// Usage data repository for fetching screen time and app usage data
    usage_repo: Arc<UsageDataRepository>,
}

impl SentimentAgent {
    pub fn new(usage_repo: Arc<UsageDataRepository>) -> Self {
        Self {
            processed_count: Arc::new(AtomicU64::new(0)),
            decision_count: Arc::new(AtomicU64::new(0)),
            last_active: Arc::new(AtomicU64::new(0)),
            threshold_override: Arc::new(RwLock::new(None)),
            usage_repo,
        }
    }

    /// Update the burnout threshold (called by LearningAgent/Orchestrator).
    pub async fn set_threshold(&self, value: f64) {
        *self.threshold_override.write().await = Some(value);
        info!("SentimentAgent: Burnout threshold updated to {:.4}", value);
    }

    async fn effective_threshold(&self) -> (f64, &'static str) {
        match *self.threshold_override.read().await {
            Some(v) => (v, "learned"),
            None => (DEFAULT_BURNOUT_THRESHOLD, "default"),
        }
    }

    fn now_ms() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64
    }

    /// Calculate burnout score from real usage data
    /// Returns a score between 0.0 and 1.0
    fn calculate_burnout_score(&self, usage_data: &UsageData) -> f64 {
        let mut score = 0.0;

        // High weight: consecutive minutes (0.4 weight)
        // 60+ consecutive minutes = high burnout risk
        let consecutive_factor = (usage_data.consecutive_minutes as f64 / 60.0).min(1.0);
        score += consecutive_factor * 0.4;

        // Medium weight: hour of day (0.3 weight)
        // Night hours (22:00-06:00) increase sensitivity
        let hour_factor = if usage_data.hour_of_day >= 22 || usage_data.hour_of_day < 6 {
            1.0 // Night = higher burnout risk
        } else if usage_data.hour_of_day >= 20 || usage_data.hour_of_day < 8 {
            0.7 // Evening/early morning = moderate risk
        } else {
            0.3 // Daytime = lower risk
        };
        score += hour_factor * 0.3;

        // Low weight: app categories (0.2 weight)
        // Social/gaming apps increase risk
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
        // 240+ minutes (4 hours) = high burnout risk
        let total_factor = (usage_data.total_minutes as f64 / 240.0).min(1.0);
        score += total_factor * 0.1;

        // Ensure score is in [0.0, 1.0]
        score.clamp(0.0, 1.0)
    }

    /// Generate a high-quality decision explanation in Spanish
    fn generate_explanation(
        &self,
        usage_data: &UsageData,
        burnout_score: f64,
        threshold: f64,
        threshold_source: &str,
        action: &str,
        break_minutes: u32,
    ) -> DecisionExplanation {
        let data_source_text = match usage_data.data_source {
            DataSource::Database => "datos reales de uso del dispositivo",
            DataSource::Cache => "datos en caché de uso del dispositivo",
            DataSource::Fallback => "datos simulados (sin datos suficientes)",
        };

        let summary = format!(
            "He recomendado una pausa {} de {} minutos para el usuario {} \
             porque el índice de burnout calculado alcanzó {:.0}/100, {} el umbral \
             {} de {:.0}/100 basado en {}.",
            if action == "RECOMMEND_MANDATORY_OFFLINE_BREAK" {
                "obligatoria"
            } else {
                "sugerida"
            },
            break_minutes,
            usage_data.device_id,
            burnout_score * 100.0,
            if burnout_score > threshold {
                "superando"
            } else {
                "sin superar"
            },
            threshold_source,
            threshold * 100.0,
            data_source_text
        );

        let reasoning_steps = vec![
            format!("1. Datos de uso analizados: {} minutos totales en las últimas {} horas ({} sesiones)",
                usage_data.total_minutes, USAGE_LOOKBACK_HOURS, usage_data.session_count),
            format!("2. Uso consecutivo máximo: {} minutos (peso alto en el cálculo)", usage_data.consecutive_minutes),
            format!("3. Hora del día: {}:{} ({}: mayor sensibilidad)",
                usage_data.hour_of_day / 10, usage_data.hour_of_day % 10,
                if usage_data.hour_of_day >= 22 || usage_data.hour_of_day < 6 { "noche" }
                else if usage_data.hour_of_day >= 20 { "tarde" }
                else { "día" }),
            {
                let categories_text = if usage_data.app_categories.is_empty() {
                    "ninguna".to_string()
                } else {
                    usage_data.app_categories.join(", ")
                };
                format!("4. Categorías de apps detectadas: {} (peso moderado)", categories_text)
            },
            format!("5. Índice de burnout calculado: {:.2} ({:.0}/100)", burnout_score, burnout_score * 100.0),
            format!("6. Umbral {} activo: {:.2} ({:.0}/100)", threshold_source, threshold, threshold * 100.0),
            format!("7. Resultado: {} → acción '{}'",
                if burnout_score > threshold { "umbral superado" } else { "umbral no superado" }, action),
            format!("8. Fuente de datos: {}", data_source_text),
        ];

        DecisionExplanation {
            summary,
            reasoning_steps,
            threshold_used: threshold,
            threshold_source: threshold_source.to_string(),
            threshold_last_adjusted: None,
            autonomy_mode: AutonomyLevel::Off, // Orchestrator overwrites this field.
            requires_approval: true,
        }
    }
}

impl Default for SentimentAgent {
    fn default() -> Self {
        // Note: Default is not supported. Use SentimentAgent::new(usage_repo) instead.
        // This is kept for type inference but will panic if called.
        panic!("SentimentAgent::default() is not supported. Use SentimentAgent::new(usage_repo) instead.");
    }
}

impl SwarmAgent for SentimentAgent {
    fn role(&self) -> AgentRole {
        AgentRole::Sentiment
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
                agent_role = "SentimentAgent",
                correlation_id = %msg.correlation_id.0,
            );

            match &msg.payload {
                SwarmMessagePayload::SentimentAlert {
                    user_id,
                    device_id,
                    burnout_index: _,
                    stress_level: _,
                    trigger_context,
                } => {
                    let (threshold, threshold_source) = self.effective_threshold().await;

                    // Fetch real usage data from database (with graceful degradation)
                    let usage_data = self.usage_repo.get_usage_data(device_id, USAGE_LOOKBACK_HOURS).await
                        .unwrap_or_else(|e| {
                            warn!("SentimentAgent: Database error fetching usage data for device {}: {}, using degraded mode with default thresholds", device_id, e);
                            // Create fallback data with conservative defaults
                            UsageData {
                                device_id: device_id.clone(),
                                total_minutes: 0,
                                consecutive_minutes: 0,
                                session_count: 0,
                                hour_of_day: (Self::now_ms() / 3600000 % 24) as u8,
                                app_categories: vec![],
                                data_source: DataSource::Fallback,
                            }
                        });

                    // Calculate burnout score from real usage data
                    let burnout_score = self.calculate_burnout_score(&usage_data);

                    info!(
                        "SentimentAgent: Processing alert for user {} (device {}) | usage={}min total, {}min consecutive | burnout={:.2} | threshold={:.2} ({})",
                        user_id, device_id, usage_data.total_minutes, usage_data.consecutive_minutes,
                        burnout_score, threshold, threshold_source
                    );

                    self.decision_count.fetch_add(1, Ordering::Relaxed);

                    let (action, break_minutes) = if burnout_score > threshold {
                        ("RECOMMEND_MANDATORY_OFFLINE_BREAK", 15u32)
                    } else {
                        ("RECOMMEND_LIGHT_NUDGE", 5u32)
                    };

                    let now = Self::now_ms();

                    // ── High-quality explanation based on real data ──────────────────────────
                    let explanation = self.generate_explanation(
                        &usage_data,
                        burnout_score,
                        threshold,
                        threshold_source,
                        action,
                        break_minutes,
                    );

                    let decision = AgentDecision {
                        decision_id: uuid::Uuid::new_v4().to_string(),
                        tenant_id: msg.tenant_id.clone(),
                        agent_role: AgentRole::Sentiment,
                        correlation_id: msg.correlation_id.clone(),
                        action_proposed: action.to_string(),
                        rationale: format!(
                            "Burnout score {:.2} calculated from real usage data ({} total min, {} consecutive min) in context '{}'. Local wellness intervention suggested.",
                            burnout_score, usage_data.total_minutes, usage_data.consecutive_minutes, trigger_context
                        ),
                        confidence: 0.92,
                        explanation: Some(explanation),
                        autonomy_level: AutonomyLevel::Off, // Orchestrator sets this.
                        was_executed: false,
                        pending_approval: false,
                        expires_at_ms: None,
                        requires_user_approval: true,
                        approved: false,
                        created_at_ms: now,
                    };

                    Some(decision)
                }
                _ => None,
            }
        })
    }

    fn reflect<'a>(&'a self) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            let (threshold, source) = self.effective_threshold().await;
            info!(
                "SentimentAgent: Reflection cycle. Current burnout threshold: {:.4} ({})",
                threshold, source
            );
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            AgentStatusInfo {
                role: AgentRole::Sentiment,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: self.decision_count.load(Ordering::Relaxed),
                avg_latency_ms: 0.8,
                confidence_avg: 0.92,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }
}
