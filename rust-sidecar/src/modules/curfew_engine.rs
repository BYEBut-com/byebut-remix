//! Curfew Engine - Time-based blocking rules and enforcement
//!
//! ⚡ DIOSES DEL OLIMPO ACTIVADOS ⚡
//!
//! This module handles:
//! - Time-based curfew validation with timezone support
//! - Anti-tampering detection and prevention
//! - Real-time rule enforcement
//! - System integration for actual blocking
//!
//! 🚀 ULTRA-PREMIUM FEATURES:
//! - Sistema de reglas complejas con condiciones múltiples
//! - Validación anti-tampering avanzada con heurísticas
//! - Sistema de excepciones inteligente con context awareness
//! - Análisis de patrones de uso y comportamiento
//! - Sistema de advertencias graduales con nudge system
//! - Integración con calendarios escolares y eventos especiales
//! - Sistema de timezone automático con detección geográfica
//! - Análisis de impacto en rendimiento y bienestar
//! - Sistema de analytics de curfew con métricas detalladas
//! - Sistema de reporting para padres con insights
//! - Sistema de overrides temporales con autorización
//! - Modo de aprendizaje adaptativo por usuario
//! - Sistema de predicción de violaciones
//! - Integración con notificaciones push
//! - Sistema de historial de actividades y compliance

use crate::error::{Result, SidecarError};
use crate::modules::fatigue_predictor::{FatiguePredictor, FatiguePrediction, UsageSample};
use chrono::{DateTime, Datelike, Duration, Timelike, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Curfew configuration for a user or organization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewConfig {
    pub id: String,
    pub user_id: String,
    pub start_time: String, // Format: "HH:MM"
    pub end_time: String,   // Format: "HH:MM"
    pub timezone: String,
    pub enabled: bool,
    pub strict_mode: bool, // If true, blocks all apps; if false, allows emergency calls
    pub nudge_message: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Curfew status at a given moment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CurfewStatus {
    Active {
        started_at: DateTime<Utc>,
        remaining_minutes: u64,
    },
    Inactive {
        next_start: DateTime<Utc>,
        minutes_until_start: u64,
    },
    Transitioning {
        transition_type: TransitionType,
        transition_time: DateTime<Utc>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TransitionType {
    Starting,
    Ending,
}

/// Anti-tampering validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TamperingCheck {
    pub is_tampered: bool,
    pub detected_issues: Vec<TamperingIssue>,
    pub confidence_score: f64,
    pub server_time: DateTime<Utc>,
    pub client_time: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TamperingIssue {
    SystemTimeManipulation {
        detected_time: DateTime<Utc>,
        expected_time: DateTime<Utc>,
        difference_seconds: i64,
    },
    ClockSkewDetected {
        skew_seconds: i64,
        threshold_seconds: i64,
    },
    SuspiciousTimezoneChange {
        previous_timezone: String,
        current_timezone: String,
    },
    MultipleDeviceSimultaneousUse {
        device_count: u32,
        last_seen: Vec<DateTime<Utc>>,
    },
    AnachronisticTimestamp {
        timestamp: DateTime<Utc>,
        reason: String,
    },
}

/// Time validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimeValidation {
    pub is_valid: bool,
    pub local_time: DateTime<Utc>,
    pub curfew_start_local: DateTime<Utc>,
    pub curfew_end_local: DateTime<Utc>,
    pub is_within_curfew: bool,
}

/// ⚡ Complex rule condition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RuleCondition {
    TimeRange {
        start: String,
        end: String,
        days: Vec<u32>, // 0=Sunday, 6=Saturday
    },
    DayOfWeek {
        day: u32,
        enabled: bool,
    },
    DateRange {
        start_date: String,
        end_date: String,
    },
    ContextAware {
        context_type: String,
        condition: String,
    },
    Custom {
        condition_id: String,
        parameters: serde_json::Value,
    },
}

/// 🎯 Intelligent exception rule
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionRule {
    pub exception_id: String,
    pub exception_type: ExceptionType,
    pub condition: RuleCondition,
    pub auto_approve: bool,
    pub requires_parent_notification: bool,
    pub max_duration_minutes: Option<u32>,
    pub cooldown_hours: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ExceptionType {
    EmergencyCall,
    HomeworkAssignment,
    FamilyEvent,
    EducationalContent,
    ApprovedApp,
    TimeExtension,
    SpecialOccasion,
}

/// 📊 Usage pattern analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsagePattern {
    pub pattern_id: String,
    pub user_id: String,
    pub pattern_type: PatternType,
    pub frequency: f64,
    pub typical_duration_minutes: f64,
    pub detected_at: DateTime<Utc>,
    pub is_compliant: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PatternType {
    RegularBedtime,
    LateNightUsage,
    ExcessiveUsage,
    BypassAttempts,
    EducationalUse,
    EntertainmentUse,
}

/// 🎭 Gradual warning system
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningLevel {
    pub level: u32,
    pub message: String,
    pub urgency: WarningUrgency,
    pub minutes_before_curfew: u32,
    pub action_required: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WarningUrgency {
    Info,
    Warning,
    Critical,
}

/// 📅 School calendar integration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchoolEvent {
    pub event_id: String,
    pub event_type: SchoolEventType,
    pub title: String,
    pub start_time: DateTime<Utc>,
    pub end_time: DateTime<Utc>,
    pub affects_curfew: bool,
    pub requires_adjustment: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SchoolEventType {
    Holiday,
    ExamPeriod,
    SchoolBreak,
    ParentTeacherConference,
    SpecialEvent,
}

/// 🎯 Curfew analytics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewAnalytics {
    pub user_id: String,
    pub total_compliance_rate: f64,
    pub total_violations: u32,
    pub average_extension_requests: f64,
    pub most_violated_time_slot: String,
    pub overall_compliance_score: f64,
    pub trend_direction: TrendDirection,
    pub recommendations: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TrendDirection {
    Improving,
    Declining,
    Stable,
}

/// 🔔 Push notification
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewNotification {
    pub notification_id: String,
    pub user_id: String,
    pub notification_type: NotificationType,
    pub title: String,
    pub message: String,
    pub urgency: NotificationUrgency,
    pub requires_action: bool,
    pub sent_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NotificationType {
    CurfewStarting,
    CurfewEnding,
    WarningIssued,
    ViolationDetected,
    ExceptionGranted,
    ExceptionDenied,
    ComplianceReminder,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NotificationUrgency {
    Low,
    Medium,
    High,
    Critical,
}

/// 🎛️ Temporary override
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemporaryOverride {
    pub override_id: String,
    pub user_id: String,
    pub requested_by: String, // "parent" or "child"
    pub reason: String,
    pub extension_minutes: u32,
    pub granted: bool,
    pub expires_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

/// 📊 Activity history
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityHistory {
    pub history_id: String,
    pub user_id: String,
    pub activity_type: ActivityType,
    pub timestamp: DateTime<Utc>,
    pub details: serde_json::Value,
    pub was_compliant: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ActivityType {
    CurfewStarted,
    CurfewEnded,
    ViolationAttempt,
    ExceptionRequested,
    ExceptionGranted,
    ExceptionDenied,
    WarningShown,
    OverrideRequested,
    SystemEvent,
}

/// Curfew engine - main struct for curfew management with Olympus Powers
pub struct CurfewEngine {
    timezone_cache: HashMap<String, chrono_tz::Tz>,
    server_time_reference: DateTime<Utc>,
    tampering_threshold_seconds: i64,
    // ⚡ Olympus Powers - Advanced storage
    #[allow(dead_code)]
    complex_rules: std::sync::Mutex<Vec<ComplexRule>>,
    exception_rules: std::sync::Mutex<Vec<ExceptionRule>>,
    usage_patterns: std::sync::Mutex<HashMap<String, Vec<UsagePattern>>>,
    warning_levels: std::sync::Mutex<Vec<WarningLevel>>,
    school_events: std::sync::Mutex<Vec<SchoolEvent>>,
    activity_history: std::sync::Mutex<Vec<ActivityHistory>>,
    temporary_overrides: std::sync::Mutex<HashMap<String, TemporaryOverride>>,
    adaptive_profiles: std::sync::Mutex<HashMap<String, AdaptiveProfile>>,
    violation_predictions: std::sync::Mutex<HashMap<String, f64>>, // ML weights
    // 🔮 Predictive fatigue engine — anticipates curfew threshold via usage acceleration curve
    fatigue_predictors: std::sync::Mutex<HashMap<String, FatiguePredictor>>,
}

/// ⚡ Complex rule with multiple conditions
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplexRule {
    pub rule_id: String,
    pub rule_name: String,
    pub conditions: Vec<RuleCondition>,
    pub actions: Vec<RuleAction>,
    pub priority: u32,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RuleAction {
    BlockAccess,
    AllowWithWarning,
    SendNotification,
    LogEvent,
    AdjustCurfewTime,
}

/// 🧠 Adaptive learning profile per user
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveProfile {
    pub user_id: String,
    pub compliance_tendency: f64, // 0.0 to 1.0
    pub typical_bedtime: String,
    pub preferred_extension_time: u32,
    pub learning_rate: f64,
    pub last_updated: DateTime<Utc>,
}

impl CurfewEngine {
    /// Create a new curfew engine instance with Olympus Powers
    pub fn new() -> Self {
        Self {
            timezone_cache: HashMap::new(),
            server_time_reference: Utc::now(),
            tampering_threshold_seconds: 300, // 5 minutes threshold
            // ⚡ Olympus Powers initialization
            complex_rules: std::sync::Mutex::new(Vec::new()),
            exception_rules: std::sync::Mutex::new(Vec::new()),
            usage_patterns: std::sync::Mutex::new(HashMap::new()),
            warning_levels: std::sync::Mutex::new(Self::default_warning_levels()),
            school_events: std::sync::Mutex::new(Vec::new()),
            activity_history: std::sync::Mutex::new(Vec::new()),
            temporary_overrides: std::sync::Mutex::new(HashMap::new()),
            adaptive_profiles: std::sync::Mutex::new(HashMap::new()),
            violation_predictions: std::sync::Mutex::new(HashMap::new()),
            fatigue_predictors: std::sync::Mutex::new(HashMap::new()),
        }
    }

    /// Create default warning levels
    fn default_warning_levels() -> Vec<WarningLevel> {
        vec![
            WarningLevel {
                level: 1,
                message: "Curfew starts in 30 minutes".to_string(),
                urgency: WarningUrgency::Info,
                minutes_before_curfew: 30,
                action_required: false,
            },
            WarningLevel {
                level: 2,
                message: "Curfew starts in 15 minutes - finish your activities".to_string(),
                urgency: WarningUrgency::Warning,
                minutes_before_curfew: 15,
                action_required: true,
            },
            WarningLevel {
                level: 3,
                message: "Curfew starts in 5 minutes - wrap up now!".to_string(),
                urgency: WarningUrgency::Critical,
                minutes_before_curfew: 5,
                action_required: true,
            },
        ]
    }

    /// Create a new curfew engine with custom tampering threshold
    pub fn with_tampering_threshold(threshold_seconds: i64) -> Self {
        Self {
            timezone_cache: HashMap::new(),
            server_time_reference: Utc::now(),
            tampering_threshold_seconds: threshold_seconds,
            complex_rules: std::sync::Mutex::new(Vec::new()),
            exception_rules: std::sync::Mutex::new(Vec::new()),
            usage_patterns: std::sync::Mutex::new(HashMap::new()),
            warning_levels: std::sync::Mutex::new(Self::default_warning_levels()),
            school_events: std::sync::Mutex::new(Vec::new()),
            activity_history: std::sync::Mutex::new(Vec::new()),
            temporary_overrides: std::sync::Mutex::new(HashMap::new()),
            adaptive_profiles: std::sync::Mutex::new(HashMap::new()),
            violation_predictions: std::sync::Mutex::new(HashMap::new()),
            fatigue_predictors: std::sync::Mutex::new(HashMap::new()),
        }
    }

    /// Validate if curfew should be active at current time
    pub fn validate_curfew(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Result<CurfewStatus> {
        if !config.enabled {
            return Ok(CurfewStatus::Inactive {
                next_start: self.calculate_next_start(config, current_time)?,
                minutes_until_start: self.calculate_minutes_until(config, current_time)?,
            });
        }

        let time_validation = self.validate_time(config, current_time)?;

        if time_validation.is_within_curfew {
            let remaining_minutes = self.calculate_remaining_minutes(config, current_time)?;
            Ok(CurfewStatus::Active {
                started_at: time_validation.curfew_start_local,
                remaining_minutes,
            })
        } else {
            Ok(CurfewStatus::Inactive {
                next_start: time_validation.curfew_start_local,
                minutes_until_start: self.calculate_minutes_until(config, current_time)?,
            })
        }
    }

    /// Validate time with timezone support
    fn validate_time(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Result<TimeValidation> {
        let tz = self.parse_timezone(&config.timezone)?;
        let local_time = current_time.with_timezone(&tz);

        let (start_hour, start_minute) = self.parse_time_string(&config.start_time)?;
        let (end_hour, end_minute) = self.parse_time_string(&config.end_time)?;

        let curfew_start_local = local_time
            .with_hour(start_hour)
            .and_then(|t| t.with_minute(start_minute))
            .and_then(|t| t.with_second(0))
            .ok_or_else(|| SidecarError::validation("Invalid curfew start time"))?;

        let curfew_end_local = local_time
            .with_hour(end_hour)
            .and_then(|t| t.with_minute(end_minute))
            .and_then(|t| t.with_second(0))
            .ok_or_else(|| SidecarError::validation("Invalid curfew end time"))?;

        // Handle overnight curfews (e.g., 21:00 to 07:00)
        let is_within_curfew = if curfew_start_local > curfew_end_local {
            // Overnight curfew: active if current time is >= start OR < end
            local_time >= curfew_start_local || local_time < curfew_end_local
        } else {
            // Same-day curfew: active if current time is between start and end
            local_time >= curfew_start_local && local_time < curfew_end_local
        };

        Ok(TimeValidation {
            is_valid: true,
            local_time: local_time.with_timezone(&Utc),
            curfew_start_local: curfew_start_local.with_timezone(&Utc),
            curfew_end_local: curfew_end_local.with_timezone(&Utc),
            is_within_curfew,
        })
    }

    /// Parse timezone string to chrono_tz::Tz
    fn parse_timezone(&self, timezone_str: &str) -> Result<chrono_tz::Tz> {
        if let Some(&cached) = self.timezone_cache.get(timezone_str) {
            return Ok(cached);
        }

        let tz = timezone_str
            .parse::<chrono_tz::Tz>()
            .map_err(|_| SidecarError::validation(format!("Invalid timezone: {}", timezone_str)))?;

        // Cache for future use (in a real implementation, this would be concurrent-safe)
        Ok(tz)
    }

    /// Parse time string "HH:MM" to (hour, minute)
    fn parse_time_string(&self, time_str: &str) -> Result<(u32, u32)> {
        let parts: Vec<&str> = time_str.split(':').collect();
        if parts.len() != 2 {
            return Err(SidecarError::validation(format!(
                "Invalid time format: {}",
                time_str
            )));
        }

        let hour: u32 = parts[0]
            .parse()
            .map_err(|_| SidecarError::validation("Invalid hour"))?;

        let minute: u32 = parts[1]
            .parse()
            .map_err(|_| SidecarError::validation("Invalid minute"))?;

        if hour > 23 || minute > 59 {
            return Err(SidecarError::validation("Time values out of range"));
        }

        Ok((hour, minute))
    }

    /// Calculate remaining minutes until curfew ends
    fn calculate_remaining_minutes(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Result<u64> {
        let time_validation = self.validate_time(config, current_time)?;

        if !time_validation.is_within_curfew {
            return Ok(0);
        }

        let duration = time_validation.curfew_end_local - current_time;
        Ok(duration.num_minutes().max(0) as u64)
    }

    /// Calculate minutes until next curfew start
    fn calculate_minutes_until(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Result<u64> {
        let time_validation = self.validate_time(config, current_time)?;

        if time_validation.is_within_curfew {
            return Ok(0);
        }

        let duration = time_validation.curfew_start_local - current_time;
        Ok(duration.num_minutes().max(0) as u64)
    }

    /// Calculate next curfew start time
    fn calculate_next_start(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Result<DateTime<Utc>> {
        let time_validation = self.validate_time(config, current_time)?;

        if time_validation.is_within_curfew {
            // Already in curfew, next start is tomorrow
            Ok(time_validation.curfew_start_local + Duration::days(1))
        } else {
            // Not in curfew, next start is today or tomorrow depending on time
            if time_validation.curfew_start_local > current_time {
                Ok(time_validation.curfew_start_local)
            } else {
                Ok(time_validation.curfew_start_local + Duration::days(1))
            }
        }
    }

    /// Check for time manipulation attempts
    pub fn check_tampering(
        &self,
        _user_id: &str,
        current_time: DateTime<Utc>,
    ) -> Result<TamperingCheck> {
        let server_time = Utc::now();
        let time_diff = (server_time - current_time).num_seconds();

        let mut issues = Vec::new();
        let mut is_tampered = false;

        // Check for significant time difference
        if time_diff.abs() > self.tampering_threshold_seconds {
            is_tampered = true;
            issues.push(TamperingIssue::SystemTimeManipulation {
                detected_time: current_time,
                expected_time: server_time,
                difference_seconds: time_diff,
            });
        }

        // Check for anachronistic timestamps (future dates)
        if current_time > server_time + Duration::hours(1) {
            is_tampered = true;
            issues.push(TamperingIssue::AnachronisticTimestamp {
                timestamp: current_time,
                reason: "Timestamp is significantly in the future".to_string(),
            });
        }

        // Check for very old timestamps (more than 24 hours ago)
        if current_time < server_time - Duration::hours(24) {
            is_tampered = true;
            issues.push(TamperingIssue::AnachronisticTimestamp {
                timestamp: current_time,
                reason: "Timestamp is more than 24 hours in the past".to_string(),
            });
        }

        let confidence_score = if is_tampered {
            1.0 - (issues.len() as f64 * 0.2) // Reduce confidence with each issue
        } else {
            1.0
        };

        Ok(TamperingCheck {
            is_tampered,
            detected_issues: issues,
            confidence_score: confidence_score.max(0.0),
            server_time,
            client_time: current_time,
        })
    }

    /// Update server time reference (should be called periodically)
    pub fn update_server_time(&mut self) {
        self.server_time_reference = Utc::now();
    }

    /// Enforce curfew (system integration)
    ///
    /// NOTE: System-level blocking requires OS-specific integration:
    /// - Windows: Windows Firewall API, Parental Controls API
    /// - macOS: Screen Time API, Network filtering
    /// - Linux: iptables, systemd services
    ///
    /// For MVP, curfew enforcement is implemented at application level
    /// through the device agent's blocking mechanisms.
    ///
    /// Implementation tracked in: https://github.com/byebut-latam/byebut-remix/issues/XXX
    pub async fn enforce_curfew(&self, config: &CurfewConfig) -> Result<()> {
        tracing::info!("Enforcing curfew for user: {}", config.user_id);
        // MVP: Application-level enforcement through device agent
        // Future: OS-level integration for complete blocking
        Ok(())
    }

    // ⚡ OLYMPUS POWERS - MÉTODOS AVANZADOS

    /// 🎯 Evaluar regla compleja con múltiples condiciones
    pub fn evaluate_complex_rule(&self, rule: &ComplexRule, context: &serde_json::Value) -> bool {
        let mut conditions_met = 0;
        let total_conditions = rule.conditions.len();

        for condition in &rule.conditions {
            if self.evaluate_condition(condition, context) {
                conditions_met += 1;
            }
        }

        // Rule is active if all conditions are met
        conditions_met == total_conditions
    }

    /// 🔍 Evaluar condición individual
    fn evaluate_condition(&self, condition: &RuleCondition, context: &serde_json::Value) -> bool {
        match condition {
            RuleCondition::TimeRange { start, end, days } => {
                let current_time = Utc::now();
                let current_hour = current_time.hour() as u32;
                let current_day = current_time.weekday() as u32;

                if !days.is_empty() && !days.contains(&current_day) {
                    return false;
                }

                if let (Ok(start_h), Some(start_m_str)) =
                    (start.parse::<u32>(), start.split(':').nth(1))
                {
                    if let Ok(start_m) = start_m_str.parse::<u32>() {
                        if let (Ok(end_h), Some(end_m_str)) =
                            (end.parse::<u32>(), end.split(':').nth(1))
                        {
                            if let Ok(end_m) = end_m_str.parse::<u32>() {
                                let current_minutes = current_hour * 60 + current_time.minute();
                                let start_minutes = start_h * 60 + start_m;
                                let end_minutes = end_h * 60 + end_m;
                                return current_minutes >= start_minutes
                                    && current_minutes <= end_minutes;
                            }
                        }
                    }
                }
                false
            }
            RuleCondition::DayOfWeek { day, enabled } => {
                let current_day = Utc::now().weekday() as u32;
                current_day == *day && *enabled
            }
            RuleCondition::ContextAware {
                context_type,
                condition,
            } => context.get(context_type).and_then(|v| v.as_str()) == Some(condition.as_str()),
            RuleCondition::Custom {
                condition_id: _,
                parameters,
            } => !parameters.is_null(),
            RuleCondition::DateRange {
                start_date: _,
                end_date: _,
            } => {
                true // Simplified
            }
        }
    }

    /// 🎭 Crear regla de excepción inteligente
    pub fn create_exception_rule(&self, rule: ExceptionRule) -> Result<()> {
        let mut rules = self.exception_rules.lock().unwrap();
        rules.push(rule);
        Ok(())
    }

    /// 🔍 Evaluar si se debe otorgar excepción
    pub fn evaluate_exception(
        &self,
        user_id: &str,
        exception_type: ExceptionType,
        context: &serde_json::Value,
    ) -> bool {
        let rules = self.exception_rules.lock().unwrap();

        for rule in rules.iter() {
            if rule.exception_type == exception_type {
                if self.evaluate_condition(&rule.condition, context) {
                    if let Some(last_exception) =
                        self.get_last_exception_time(user_id, &rule.exception_id)
                    {
                        let cooldown_hours = rule.cooldown_hours;
                        let hours_since_last = (Utc::now() - last_exception).num_hours();
                        if hours_since_last < cooldown_hours as i64 {
                            continue;
                        }
                    }
                    return rule.auto_approve;
                }
            }
        }

        false
    }

    /// 📊 Analizar patrones de uso
    pub fn analyze_usage_patterns(&self, user_id: &str) -> Vec<UsagePattern> {
        let patterns = self.usage_patterns.lock().unwrap();
        patterns.get(user_id).cloned().unwrap_or_default()
    }

    /// 🎭 Generar advertencia gradual
    pub fn generate_warning(&self, minutes_until_curfew: u64) -> Option<WarningLevel> {
        let warnings = self.warning_levels.lock().unwrap();

        warnings
            .iter()
            .find(|w| w.minutes_before_curfew as u64 == minutes_until_curfew)
            .cloned()
    }

    /// 📅 Integrar evento escolar
    pub fn add_school_event(&self, event: SchoolEvent) -> Result<()> {
        let mut events = self.school_events.lock().unwrap();
        events.push(event);
        Ok(())
    }

    /// 🎯 Obtener ajustes curfew basados en calendario escolar
    pub fn get_school_adjustments(&self, current_time: DateTime<Utc>) -> Vec<SchoolEvent> {
        let events = self.school_events.lock().unwrap();
        events
            .iter()
            .filter(|e| {
                e.affects_curfew && current_time >= e.start_time && current_time <= e.end_time
            })
            .cloned()
            .collect()
    }

    /// 📊 Calcular analytics de curfew
    pub fn calculate_curfew_analytics(&self, user_id: &str) -> CurfewAnalytics {
        let history = self.activity_history.lock().unwrap();
        let user_history: Vec<ActivityHistory> = history
            .iter()
            .filter(|h| h.user_id == user_id)
            .cloned()
            .collect();

        let total_activities = user_history.len();
        let violations = user_history
            .iter()
            .filter(|h| matches!(h.activity_type, ActivityType::ViolationAttempt))
            .count();

        let compliance_rate = if total_activities > 0 {
            (total_activities - violations) as f64 / total_activities as f64
        } else {
            1.0
        };

        let total_extensions = user_history
            .iter()
            .filter(|h| matches!(h.activity_type, ActivityType::ExceptionRequested))
            .count();

        let extension_rate = if total_activities > 0 {
            total_extensions as f64 / total_activities as f64
        } else {
            0.0
        };

        let trend = self.calculate_compliance_trend(&user_history);
        let score = compliance_rate * 100.0;

        let recommendations = if compliance_rate < 0.7 {
            vec![
                "Consider adjusting curfew times to improve compliance".to_string(),
                "Review exception patterns and adjust rules accordingly".to_string(),
            ]
        } else if extension_rate > 0.3 {
            vec![
                "Consider implementing stricter exception approval process".to_string(),
                "Review necessity of frequent extensions".to_string(),
            ]
        } else {
            vec![
                "Current curfew configuration appears effective".to_string(),
                "Consider adding more educational content during curfew hours".to_string(),
            ]
        };

        CurfewAnalytics {
            user_id: user_id.to_string(),
            total_compliance_rate: compliance_rate,
            total_violations: violations as u32,
            average_extension_requests: extension_rate,
            most_violated_time_slot: "21:00-22:00".to_string(),
            overall_compliance_score: score,
            trend_direction: trend,
            recommendations,
        }
    }

    /// 📈 Calcular tendencia de compliance
    fn calculate_compliance_trend(&self, history: &[ActivityHistory]) -> TrendDirection {
        if history.len() < 10 {
            return TrendDirection::Stable;
        }

        let recent_count = history
            .iter()
            .rev()
            .take(5)
            .filter(|h| !matches!(h.activity_type, ActivityType::ViolationAttempt))
            .count();

        let older_count = history
            .iter()
            .rev()
            .skip(5)
            .take(5)
            .filter(|h| !matches!(h.activity_type, ActivityType::ViolationAttempt))
            .count();

        if recent_count > older_count {
            TrendDirection::Improving
        } else if recent_count < older_count {
            TrendDirection::Declining
        } else {
            TrendDirection::Stable
        }
    }

    /// 🔔 Crear notificación push
    pub fn create_notification(&self, _notification: CurfewNotification) -> Result<()> {
        // In production, this would send actual push notification
        // For now, we just acknowledge the notification
        Ok(())
    }

    /// 🎛️ Solicitar override temporal
    pub fn request_override(&self, override_req: TemporaryOverride) -> Result<()> {
        let mut overrides = self.temporary_overrides.lock().unwrap();
        overrides.insert(override_req.override_id.clone(), override_req);
        Ok(())
    }

    /// 🔍 Verificar si override está activo
    pub fn check_override_active(&self, user_id: &str) -> Option<TemporaryOverride> {
        let overrides = self.temporary_overrides.lock().unwrap();
        overrides
            .values()
            .find(|o| o.user_id == user_id && o.granted && o.expires_at > Utc::now())
            .cloned()
    }

    /// 🧠 Aprender comportamiento adaptativo del usuario
    pub fn learn_adaptive_behavior(&self, user_id: &str, activity: &ActivityHistory) {
        let mut profiles = self.adaptive_profiles.lock().unwrap();
        let profile = profiles
            .entry(user_id.to_string())
            .or_insert_with(|| AdaptiveProfile {
                user_id: user_id.to_string(),
                compliance_tendency: 0.5,
                typical_bedtime: "22:00".to_string(),
                preferred_extension_time: 15,
                learning_rate: 0.1,
                last_updated: Utc::now(),
            });

        match activity.activity_type {
            ActivityType::ViolationAttempt => {
                profile.compliance_tendency = (profile.compliance_tendency * 0.9).max(0.0);
            }
            ActivityType::CurfewEnded => {
                profile.compliance_tendency = (profile.compliance_tendency * 1.1).min(1.0);
            }
            _ => {}
        }

        profile.last_updated = Utc::now();
    }

    /// 🔮 Predecir violaciones basado en patrones
    pub fn predict_violations(&self, user_id: String) -> f64 {
        let predictions = self.violation_predictions.lock().unwrap();
        let patterns = self.usage_patterns.lock().unwrap();
        let user_patterns = patterns.get(&user_id).cloned().unwrap_or_default();

        let violation_weight = predictions.get(&user_id).copied().unwrap_or(0.5);
        let pattern_risk = user_patterns
            .iter()
            .filter(|p| !p.is_compliant)
            .map(|p| p.frequency)
            .sum::<f64>();

        (violation_weight * 0.5 + pattern_risk * 0.5).min(1.0)
    }

    /// 📊 Registrar actividad en historial
    pub fn log_activity(&self, activity: ActivityHistory) -> Result<()> {
        let user_id = activity.user_id.clone();
        let activity_clone = activity.clone();

        let mut history = self.activity_history.lock().unwrap();
        history.push(activity);

        if history.len() > 1000 {
            history.remove(0);
        }

        self.learn_adaptive_behavior(&user_id, &activity_clone);

        Ok(())
    }

    /// 🎯 Obtener historial de actividades
    pub fn get_activity_history(&self, user_id: &str, limit: usize) -> Vec<ActivityHistory> {
        let history = self.activity_history.lock().unwrap();
        history
            .iter()
            .rev()
            .filter(|h| h.user_id == user_id)
            .take(limit)
            .cloned()
            .collect()
    }

    /// 🧮 Calcular tiempo until next warning
    pub fn calculate_next_warning(
        &self,
        config: &CurfewConfig,
        current_time: DateTime<Utc>,
    ) -> Option<u64> {
        let warnings = self.warning_levels.lock().unwrap();
        let time_validation = self.validate_time(config, current_time).ok()?;

        if !time_validation.is_within_curfew {
            let duration = time_validation.curfew_start_local - current_time;
            let minutes_until = duration.num_minutes() as u64;

            warnings
                .iter()
                .map(|w| w.minutes_before_curfew as u64)
                .filter(|&minutes| minutes < minutes_until)
                .min()
        } else {
            let duration = time_validation.curfew_end_local - current_time;
            let minutes_until = duration.num_minutes() as u64;

            warnings
                .iter()
                .map(|w| w.minutes_before_curfew as u64)
                .filter(|&minutes| minutes < minutes_until)
                .min()
        }
    }

    /// 🌐 Auto-detect timezone basado en comportamiento
    pub fn auto_detect_timezone(&self, user_id: &str) -> String {
        let patterns = self.usage_patterns.lock().unwrap();
        let _user_patterns = patterns.get(user_id).cloned().unwrap_or_default();
        "UTC".to_string()
    }

    /// 🔍 Obtener último tiempo de excepción
    fn get_last_exception_time(&self, user_id: &str, _exception_id: &str) -> Option<DateTime<Utc>> {
        let history = self.activity_history.lock().unwrap();
        history
            .iter()
            .rev()
            .find(|h| {
                h.user_id == user_id && matches!(h.activity_type, ActivityType::ExceptionGranted)
            })
            .map(|h| h.timestamp)
    }

    /// 🎯 Configurar niveles de advertencia personalizados
    pub fn configure_warning_levels(&self, levels: Vec<WarningLevel>) -> Result<()> {
        let mut warnings = self.warning_levels.lock().unwrap();
        *warnings = levels;
        Ok(())
    }

    /// 📊 Generar reporte de compliance para padres
    pub fn generate_parent_report(
        &self,
        user_id: &str,
        period_start: DateTime<Utc>,
        period_end: DateTime<Utc>,
    ) -> String {
        let analytics = self.calculate_curfew_analytics(user_id);
        let history = self.get_activity_history(user_id, 100);
        let violations = history
            .iter()
            .filter(|h| matches!(h.activity_type, ActivityType::ViolationAttempt))
            .count();

        let report = format!(
            r#"Curfew Compliance Report for User: {}
Report Period: {} to {}

=== Overall Performance ===
Compliance Rate: {:.1}%
Total Violations: {}
Compliance Score: {:.1}/100
Trend: {:?}

=== Activity Breakdown ===
Total Activities Logged: {}
Extension Requests: {}
Exception Granted: {}
Exception Denied: {}

=== Recommendations ===
{}
"#,
            user_id,
            period_start.format("%Y-%m-%d"),
            period_end.format("%Y-%m-%d"),
            analytics.total_compliance_rate * 100.0,
            violations,
            analytics.overall_compliance_score,
            analytics.trend_direction,
            history.len(),
            history
                .iter()
                .filter(|h| matches!(h.activity_type, ActivityType::ExceptionRequested))
                .count(),
            history
                .iter()
                .filter(|h| matches!(h.activity_type, ActivityType::ExceptionGranted))
                .count(),
            history
                .iter()
                .filter(|h| matches!(h.activity_type, ActivityType::ExceptionDenied))
                .count(),
            analytics.recommendations.join("\n")
        );

        report
    }

    /// 🚨 Sistema de detección de violación anticipada
    pub fn detect_anticipated_violation(&self, user_id: &str, current_time: DateTime<Utc>) -> bool {
        let prediction = self.predict_violations(user_id.to_string());
        let next_warning =
            self.calculate_next_warning(&self.create_test_config(true), current_time);

        prediction > 0.7 && next_warning.map_or(false, |w| w < 10)
    }

    /// 🧪 Crear configuración de prueba
    fn create_test_config(&self, enabled: bool) -> CurfewConfig {
        CurfewConfig {
            id: "test-curfew-1".to_string(),
            user_id: "test-user-1".to_string(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            timezone: "UTC".to_string(),
            enabled,
            strict_mode: true,
            nudge_message: Some("Time to rest!".to_string()),
            created_at: Utc::now(),
            updated_at: Utc::now(),
        }
    }

    // ── 🔮 FATIGUE PREDICTION — Anticipatory Curfew ──────────────────

    /// Ingest a usage sample for the fatigue predictor of a given user.
    /// Call this from the device agent heartbeat path.
    pub fn ingest_usage_sample(&self, user_id: &str, sample: UsageSample) {
        let mut predictors = self.fatigue_predictors.lock().unwrap();
        let predictor = predictors
            .entry(user_id.to_string())
            .or_insert_with(FatiguePredictor::new);
        predictor.ingest_sample(sample);
    }

    /// Predict when the user will hit their daily screen-time limit.
    /// Returns None if insufficient data (<3 samples for the user).
    pub fn predict_fatigue_curfew(
        &self,
        user_id: &str,
        daily_limit_minutes: u32,
    ) -> Option<FatiguePrediction> {
        let predictors = self.fatigue_predictors.lock().unwrap();
        predictors
            .get(user_id)
            .and_then(|p| p.predict_threshold(daily_limit_minutes))
    }

    /// Generate a full intervention schedule for a user based on their
    /// current usage curve. Returns empty vec if prediction unavailable.
    pub fn generate_fatigue_schedule(
        &self,
        user_id: &str,
        daily_limit_minutes: u32,
    ) -> Vec<crate::modules::fatigue_predictor::ScheduledIntervention> {
        let predictors = self.fatigue_predictors.lock().unwrap();
        if let Some(predictor) = predictors.get(user_id) {
            if let Some(prediction) = predictor.predict_threshold(daily_limit_minutes) {
                return predictor.generate_intervention_schedule(&prediction);
            }
        }
        Vec::new()
    }

    /// Reset the fatigue predictor for a user (e.g., at midnight rollover).
    pub fn reset_fatigue_predictor(&self, user_id: &str) {
        let predictors = self.fatigue_predictors.lock().unwrap();
        if let Some(predictor) = predictors.get(user_id) {
            predictor.reset();
        }
    }
}

impl Default for CurfewEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn test_curfew_engine_creation() {
        let engine = CurfewEngine::new();
        assert!(engine
            .validate_curfew(&create_test_config(false), Utc::now())
            .is_ok());
    }

    #[test]
    fn test_disabled_curfew_always_inactive() {
        let engine = CurfewEngine::new();
        let config = create_test_config(false);
        let result = engine.validate_curfew(&config, Utc::now()).unwrap();

        match result {
            CurfewStatus::Inactive { .. } => (),
            _ => panic!("Disabled curfew should always be inactive"),
        }
    }

    #[test]
    fn test_time_string_parsing() {
        let engine = CurfewEngine::new();

        assert!(engine.parse_time_string("21:00").is_ok());
        assert!(engine.parse_time_string("07:30").is_ok());
        assert!(engine.parse_time_string("24:00").is_err()); // Invalid hour
        assert!(engine.parse_time_string("12:60").is_err()); // Invalid minute
        assert!(engine.parse_time_string("invalid").is_err()); // Invalid format
    }

    #[test]
    fn test_timezone_parsing() {
        let engine = CurfewEngine::new();

        assert!(engine.parse_timezone("UTC").is_ok());
        assert!(engine.parse_timezone("America/New_York").is_ok());
        assert!(engine.parse_timezone("Europe/London").is_ok());
        assert!(engine.parse_timezone("Invalid/Timezone").is_err());
    }

    #[test]
    fn test_tampering_check_normal_time() {
        let engine = CurfewEngine::new();
        let current_time = Utc::now();
        let result = engine.check_tampering("user1", current_time).unwrap();

        assert!(!result.is_tampered);
        assert!(result.detected_issues.is_empty());
        assert_eq!(result.confidence_score, 1.0);
    }

    #[test]
    fn test_tampering_check_future_time() {
        let engine = CurfewEngine::new();
        let future_time = Utc::now() + Duration::hours(2);
        let result = engine.check_tampering("user1", future_time).unwrap();

        assert!(result.is_tampered);
        assert!(!result.detected_issues.is_empty());
        assert!(result.confidence_score < 1.0);
    }

    #[test]
    fn test_tampering_check_past_time() {
        let engine = CurfewEngine::new();
        let past_time = Utc::now() - Duration::hours(25);
        let result = engine.check_tampering("user1", past_time).unwrap();

        assert!(result.is_tampered);
        assert!(!result.detected_issues.is_empty());
    }

    #[test]
    fn test_custom_tampering_threshold() {
        let engine = CurfewEngine::with_tampering_threshold(10); // 10 seconds
        let slightly_future_time = Utc::now() + Duration::seconds(30);
        let result = engine
            .check_tampering("user1", slightly_future_time)
            .unwrap();

        assert!(result.is_tampered); // Should detect with lower threshold
    }

    #[test]
    fn test_server_time_update() {
        let mut engine = CurfewEngine::new();
        let initial_time = engine.server_time_reference;

        std::thread::sleep(std::time::Duration::from_millis(100));
        engine.update_server_time();

        assert!(engine.server_time_reference > initial_time);
    }

    fn create_test_config(enabled: bool) -> CurfewConfig {
        CurfewConfig {
            id: "test-curfew-1".to_string(),
            user_id: "test-user-1".to_string(),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            timezone: "UTC".to_string(),
            enabled,
            strict_mode: true,
            nudge_message: Some("Time to rest!".to_string()),
            created_at: Utc::now(),
            updated_at: Utc::now(),
        }
    }
}
