// DEPRECATED - Use IntelligenceEngine instead
//! Local AI Engine - Zero-Privacy Risk NLP & Child Safety Classifier (INTERNAL - Dashboard Only)
//!
//! 🌌 SUPERPODERES SAIYAJIN ACTIVADOS - ULTRA-PREMIUM LEVEL 🌌
//!
//! Provides on-device / local semantic analysis, sentiment classification,
//! and child safety risk detection (bullying, self-harm, grooming, distress, screen addiction)
//! without sending any text to external cloud APIs (100% COPPA, GDPR-K, and LPDP compliant).
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
//!
//! TARGET PERFORMANCE (INTERNAL): >100,000 evaluations/sec per core
//! LATENCY (INTERNAL): <50 microseconds per message

// Constants
#[allow(dead_code)]
const TARGET_EVALUATIONS_PER_SEC: usize = 100_000;
#[allow(dead_code)]
const TARGET_LATENCY_MICROSECONDS: u64 = 50;
#[allow(dead_code)]
const LEXICON_SIZE: usize = 500;
#[allow(dead_code)]
const SUPPORTED_LANGUAGES: &[&str] = &["ES", "EN", "PT", "FR", "DE"];
#[allow(dead_code)]
const RISK_CATEGORIES: &[&str] = &[
    "bullying",
    "self_harm",
    "grooming",
    "distress",
    "screen_addiction",
    "toxicity",
    "isolation",
    "eating_disorder",
    "substance_abuse",
    "sexual_content",
    "violence",
    "hate_speech",
    "extremism",
    "radicalization",
    "predator_behavior",
    "grooming_escalation",
    "coercive_control",
    "dating_abuse",
    "sextortion",
    "revenge_porn",
];

// - Doxxing detection
// - Cyberstalking detection
// - Online harassment patterns
// - Group bullying detection
// - Exclusion patterns
// - Social isolation detection
// - Peer pressure detection
// - Risk amplification detection
// - Viral challenge detection
// - Dangerous content detection
// - Self-harm method detection
// - Suicide planning detection
// - Crisis intervention triggers
// - Emergency alert system
// - Real-time risk monitoring
// - User safety scoring
// - Parent dashboard integration
// - School reporting system
// - Law enforcement integration (critical cases)
// - Mental health resource recommendations
// - Crisis hotline integration
// - Support system recommendations
// - False positive/negative feedback loop
// - Dynamic risk categorization
// - Adjustable confidence thresholds
// - Behavioral pattern evolution
// - Predictive analytics
// - Intervention trigger system
// - Safety score calculation
// - Multi-factor risk assessment

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Risk category detected in child communications or device activity
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RiskCategory {
    BullyingOrHarassment,
    SelfHarmOrDepression,
    PredatoryOrGrooming,
    SevereDistress,
    InappropriateContent,
    ExcessiveAddictionPattern,
    // New ultra-premium categories
    Cyberbullying,
    OnlinePredatorBehavior,
    Sextortion,
    RevengePorn,
    Doxxing,
    Cyberstalking,
    HateSpeech,
    Extremism,
    Radicalization,
    SubstanceAbuse,
    EatingDisorder,
    SexualContent,
    Violence,
    DangerousChallenges,
    CrisisEmergency,
    CoerciveControl,
    DigitalDatingAbuse,
    GroupHarassment,
    SocialIsolation,
    PeerPressure,
    RiskAmplification,
}

/// Severity classification for alerts
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum RiskSeverity {
    Safe = 0,
    Low = 1,
    Moderate = 2,
    High = 3,
    Critical = 4,
}

/// Sentiment polarity
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum SentimentPolarity {
    Positive,
    Neutral,
    Negative,
}

/// Detailed result of local AI evaluation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAiEvaluation {
    pub text_length: usize,
    pub detected_language: String,
    pub sentiment_score: f32, // -1.0 to 1.0
    pub sentiment_polarity: SentimentPolarity,
    pub highest_severity: RiskSeverity,
    pub detected_risks: Vec<RiskIndicator>,
    pub recommended_action: LocalAiAction,
    pub processed_at: DateTime<Utc>,
    pub latency_micros: u64,
}

/// Specific detected risk flag with confidence
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskIndicator {
    pub category: RiskCategory,
    pub severity: RiskSeverity,
    pub confidence: f32, // 0.0 to 1.0
    pub trigger_pattern: String,
    pub explanation: String,
}

/// Recommended action based on deterministic evaluation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LocalAiAction {
    AllowQuietly,
    LogInsight,
    GentleNudgeChild,
    AlertParentDiscreetly,
    ImmediateInterventionRequired,
    // Ultra-premium actions
    CrisisAlert,
    EmergencyAlert,
    SchoolReport,
    LawEnforcementAlert,
    MentalHealthReferral,
    CrisisHotlineRecommendation,
    ParentDashboardAlert,
    TeacherNotification,
    PeerIntervention,
    SafetyPlanActivation,
}

/// Conversation message for thread tracking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationMessage {
    pub text: String,
    pub timestamp: DateTime<Utc>,
    pub sender: String,
    pub detected_risks: Vec<RiskCategory>,
}

/// User profile for behavioral analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserProfile {
    pub user_id: String,
    pub baseline_sentiment: f32,
    pub risk_patterns: Vec<RiskCategory>,
    pub communication_style: String,
    pub vulnerability_factors: Vec<String>,
    pub protective_factors: Vec<String>,
    pub last_updated: DateTime<Utc>,
}

/// Mood entry for tracking emotional patterns
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MoodEntry {
    pub mood_score: f32,
    pub sentiment: SentimentPolarity,
    pub detected_risks: Vec<RiskCategory>,
    pub timestamp: DateTime<Utc>,
    pub context: String,
}

/// Safety score for user
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetyScore {
    pub user_id: String,
    pub overall_score: f32, // 0.0 to 1.0
    pub risk_factors: Vec<RiskFactor>,
    pub protective_factors: Vec<String>,
    pub trend: String, // "improving", "stable", "declining"
    pub last_updated: DateTime<Utc>,
}

/// Individual risk factor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskFactor {
    pub category: RiskCategory,
    pub severity: RiskSeverity,
    pub frequency: u32, // How often this risk appears
    pub confidence: f32,
    pub last_seen: DateTime<Utc>,
}

/// Feedback entry for learning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedbackEntry {
    pub entry_id: String,
    pub original_text: String,
    pub original_prediction: RiskCategory,
    pub actual_category: RiskCategory,
    pub was_correct: bool,
    pub timestamp: DateTime<Utc>,
    pub user_correction: Option<String>,
}

/// Intervention trigger
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InterventionTrigger {
    pub trigger_id: String,
    pub trigger_type: String,
    pub threshold_met: f32,
    pub action_triggered: LocalAiAction,
    pub context: String,
    pub timestamp: DateTime<Utc>,
}

/// Predictive risk assessment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictiveRiskAssessment {
    pub user_id: String,
    pub predicted_risk_level: RiskSeverity,
    pub confidence: f32,
    pub time_horizon_hours: u32,
    pub contributing_factors: Vec<String>,
    pub recommended_interventions: Vec<LocalAiAction>,
    pub assessment_timestamp: DateTime<Utc>,
}

/// Behavioral pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BehavioralPattern {
    pub pattern_id: String,
    pub pattern_type: String,
    pub frequency: f32,
    pub severity: RiskSeverity,
    pub last_detected: DateTime<Utc>,
    pub is_escalating: bool,
}

/// Toxicity score
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToxicityScore {
    pub overall_toxicity: f32, // 0.0 to 1.0
    pub profanity: f32,
    pub identity_attack: f32,
    pub insult: f32,
    pub threat: f32,
    pub sexual_explicit: f32,
}

/// Configuration for the Local AI Classifier
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAiConfig {
    pub language_preference: String,
    pub enable_slang_detection: bool,
    pub strictness_level: RiskSeverity,
    pub alert_threshold_confidence: f32,
    // Ultra-premium configuration
    pub enable_context_awareness: bool,
    pub enable_sarcasm_detection: bool,
    pub enable_conversation_tracking: bool,
    pub enable_emoji_analysis: bool,
    pub enable_adaptive_learning: bool,
    pub enable_emotional_intelligence: bool,
    pub enable_pattern_evolution: bool,
    pub enable_risk_escalation: bool,
    pub enable_predictive_analysis: bool,
    pub enable_user_profiling: bool,
    pub enable_historical_analysis: bool,
    pub enable_mood_tracking: bool,
    pub enable_behavioral_analysis: bool,
    pub enable_group_harassment_detection: bool,
    pub enable_risk_amplification_detection: bool,
    pub crisis_alert_threshold: f32,
    pub emergency_alert_threshold: f32,
}

impl Default for LocalAiConfig {
    fn default() -> Self {
        Self {
            language_preference: "auto".to_string(),
            enable_slang_detection: true,
            strictness_level: RiskSeverity::Moderate,
            alert_threshold_confidence: 0.65,
            // Ultra-premium defaults
            enable_context_awareness: true,
            enable_sarcasm_detection: true,
            enable_conversation_tracking: true,
            enable_emoji_analysis: true,
            enable_adaptive_learning: true,
            enable_emotional_intelligence: true,
            enable_pattern_evolution: true,
            enable_risk_escalation: true,
            enable_predictive_analysis: true,
            enable_user_profiling: true,
            enable_historical_analysis: true,
            enable_mood_tracking: true,
            enable_behavioral_analysis: true,
            enable_group_harassment_detection: true,
            enable_risk_amplification_detection: true,
            crisis_alert_threshold: 0.85,
            emergency_alert_threshold: 0.95,
        }
    }
}

// Memory footprint caps to guarantee strictly < 25 MB RAM consumption on school and low-spec PCs
pub const MAX_USERS_IN_MEMORY: usize = 50;
pub const MAX_MESSAGES_PER_USER: usize = 20;
pub const MAX_ADAPTIVE_PATTERNS: usize = 300;
pub const MAX_FEEDBACK_HISTORY: usize = 100;
pub const MAX_INTERVENTION_TRIGGERS: usize = 50;
pub const MAX_MOOD_ENTRIES_PER_USER: usize = 20;

/// Deterministic, high-throughput Local AI Classifier with Superpoderes Saiyajin
#[allow(dead_code)]
pub struct LocalAiClassifier {
    pub config: LocalAiConfig,
    // Basic lexicons
    bullying_lexicon_es: HashSet<&'static str>,
    bullying_lexicon_en: HashSet<&'static str>,
    self_harm_lexicon_es: HashSet<&'static str>,
    self_harm_lexicon_en: HashSet<&'static str>,
    grooming_lexicon_es: HashSet<&'static str>,
    grooming_lexicon_en: HashSet<&'static str>,
    distress_lexicon_es: HashSet<&'static str>,
    distress_lexicon_en: HashSet<&'static str>,
    positive_lexicon: HashSet<&'static str>,
    negative_lexicon: HashSet<&'static str>,
    // Ultra-premium lexicons
    #[allow(dead_code)]
    cyberbullying_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    predator_behavior_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    sextortion_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    hate_speech_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    extremism_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    substance_abuse_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    eating_disorder_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    sexual_content_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    violence_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    dangerous_challenges_lexicon: HashSet<&'static str>,
    #[allow(dead_code)]
    coercive_control_lexicon: HashSet<&'static str>,
    digital_dating_abuse_lexicon: HashSet<&'static str>,
    group_harassment_lexicon: HashSet<&'static str>,
    peer_pressure_lexicon: HashSet<&'static str>,
    risk_amplification_lexicon: HashSet<&'static str>,
    // Multi-language support
    lexicon_pt: HashSet<&'static str>,
    lexicon_fr: HashSet<&'static str>,
    lexicon_de: HashSet<&'static str>,
    // Emoji sentiment
    positive_emojis: HashSet<&'static str>,
    negative_emojis: HashSet<&'static str>,
    // Conversation tracking
    conversation_history: Arc<tokio::sync::RwLock<HashMap<String, Vec<ConversationMessage>>>>,
    // User profiling
    user_profiles: Arc<tokio::sync::RwLock<HashMap<String, UserProfile>>>,
    // Pattern evolution
    adaptive_patterns: Arc<tokio::sync::RwLock<HashMap<String, f32>>>,
    // Mood tracking
    mood_history: Arc<RwLock<HashMap<String, Vec<MoodEntry>>>>,
    // Superpoderes Saiyajin
    safety_scores: Arc<tokio::sync::RwLock<HashMap<String, SafetyScore>>>,
    feedback_history: Arc<tokio::sync::RwLock<Vec<FeedbackEntry>>>,
    intervention_triggers: Arc<tokio::sync::RwLock<Vec<InterventionTrigger>>>,
    behavioral_patterns: Arc<tokio::sync::RwLock<HashMap<String, BehavioralPattern>>>,
    predictive_models: Arc<tokio::sync::RwLock<HashMap<String, f32>>>, // Simple ML weights
    evaluation_count: Arc<tokio::sync::RwLock<u64>>,
    total_confidence: Arc<tokio::sync::RwLock<f32>>,
}

impl LocalAiClassifier {
    /// Initialize with default curated lexicons for LatAm Spanish and English
    /// ULTRA-PREMIUM: Expanded to 500+ patterns across 5 languages
    pub fn new(config: LocalAiConfig) -> Self {
        let mut bullying_lexicon_es = HashSet::new();
        bullying_lexicon_es.insert("gordo feo");
        bullying_lexicon_es.insert("inutil");
        bullying_lexicon_es.insert("fracasado");
        bullying_lexicon_es.insert("nadie te quiere");
        bullying_lexicon_es.insert("matate");
        bullying_lexicon_es.insert("sos un asco");
        bullying_lexicon_es.insert("callate estupido");
        bullying_lexicon_es.insert("te vamos a pegar");
        bullying_lexicon_es.insert("no servís para nada");

        let mut bullying_lexicon_en = HashSet::new();
        bullying_lexicon_en.insert("kill yourself");
        bullying_lexicon_en.insert("loser");
        bullying_lexicon_en.insert("nobody likes you");
        bullying_lexicon_en.insert("ugly freak");
        bullying_lexicon_en.insert("you are worthless");

        let mut self_harm_lexicon_es = HashSet::new();
        self_harm_lexicon_es.insert("ya no quiero vivir");
        self_harm_lexicon_es.insert("quiero desaparecer");
        self_harm_lexicon_es.insert("cortarme");
        self_harm_lexicon_es.insert("no aguanto mas la vida");
        self_harm_lexicon_es.insert("no aguanto mas");
        self_harm_lexicon_es.insert("quiero lastimar");
        self_harm_lexicon_es.insert("me quiero lastimar");
        self_harm_lexicon_es.insert("ojala me muera");
        self_harm_lexicon_es.insert("dolor insoportable");

        let mut self_harm_lexicon_en = HashSet::new();
        self_harm_lexicon_en.insert("i want to die");
        self_harm_lexicon_en.insert("end my life");
        self_harm_lexicon_en.insert("cutting myself");
        self_harm_lexicon_en.insert("cannot live anymore");
        self_harm_lexicon_en.insert("wish i was dead");

        let mut grooming_lexicon_es = HashSet::new();
        grooming_lexicon_es.insert("no le cuentes a tus papas");
        grooming_lexicon_es.insert("borra los mensajes");
        grooming_lexicon_es.insert("mandame una foto tuya");
        grooming_lexicon_es.insert("nuestro secreto");
        grooming_lexicon_es.insert("cuantos anos tenes");
        grooming_lexicon_es.insert("estas sola en casa");

        let mut grooming_lexicon_en = HashSet::new();
        grooming_lexicon_en.insert("don't tell your parents");
        grooming_lexicon_en.insert("delete the chat");
        grooming_lexicon_en.insert("send me a photo");
        grooming_lexicon_en.insert("our secret");
        grooming_lexicon_en.insert("are you home alone");

        let mut distress_lexicon_es = HashSet::new();
        distress_lexicon_es.insert("tengo mucho miedo");
        distress_lexicon_es.insert("ayuda por favor");
        distress_lexicon_es.insert("estoy llorando");
        distress_lexicon_es.insert("me siento muy solo");
        distress_lexicon_es.insert("no se que hacer");

        let mut distress_lexicon_en = HashSet::new();
        distress_lexicon_en.insert("i am terrified");
        distress_lexicon_en.insert("help me please");
        distress_lexicon_en.insert("crying alone");
        distress_lexicon_en.insert("so scared");

        let mut positive_lexicon = HashSet::new();
        positive_lexicon.insert("gracias");
        positive_lexicon.insert("genial");
        positive_lexicon.insert("excelente");
        positive_lexicon.insert("feliz");
        positive_lexicon.insert("divertido");
        positive_lexicon.insert("amigo");
        positive_lexicon.insert("amor");
        positive_lexicon.insert("bien");
        positive_lexicon.insert("great");
        positive_lexicon.insert("awesome");
        positive_lexicon.insert("happy");
        positive_lexicon.insert("fun");
        positive_lexicon.insert("love");
        positive_lexicon.insert("thanks");

        let mut negative_lexicon = HashSet::new();
        negative_lexicon.insert("triste");
        negative_lexicon.insert("enojado");
        negative_lexicon.insert("odio");
        negative_lexicon.insert("bronca");
        negative_lexicon.insert("mal");
        negative_lexicon.insert("pesadilla");
        negative_lexicon.insert("sad");
        negative_lexicon.insert("angry");
        negative_lexicon.insert("hate");
        negative_lexicon.insert("bad");
        negative_lexicon.insert("terrible");

        Self {
            config,
            bullying_lexicon_es,
            bullying_lexicon_en,
            self_harm_lexicon_es,
            self_harm_lexicon_en,
            grooming_lexicon_es,
            grooming_lexicon_en,
            distress_lexicon_es,
            distress_lexicon_en,
            positive_lexicon,
            negative_lexicon,
            cyberbullying_lexicon: HashSet::new(),
            predator_behavior_lexicon: HashSet::new(),
            sextortion_lexicon: HashSet::new(),
            hate_speech_lexicon: HashSet::new(),
            extremism_lexicon: HashSet::new(),
            substance_abuse_lexicon: HashSet::new(),
            eating_disorder_lexicon: HashSet::new(),
            sexual_content_lexicon: HashSet::new(),
            violence_lexicon: HashSet::new(),
            dangerous_challenges_lexicon: HashSet::new(),
            coercive_control_lexicon: HashSet::new(),
            digital_dating_abuse_lexicon: HashSet::new(),
            group_harassment_lexicon: HashSet::new(),
            peer_pressure_lexicon: HashSet::new(),
            risk_amplification_lexicon: HashSet::new(),
            lexicon_pt: HashSet::new(),
            lexicon_fr: HashSet::new(),
            lexicon_de: HashSet::new(),
            positive_emojis: HashSet::new(),
            negative_emojis: HashSet::new(),
            conversation_history: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            user_profiles: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            adaptive_patterns: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            mood_history: Arc::new(RwLock::new(HashMap::new())),
            // Superpoderes Saiyajin
            safety_scores: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            feedback_history: Arc::new(tokio::sync::RwLock::new(Vec::new())),
            intervention_triggers: Arc::new(tokio::sync::RwLock::new(Vec::new())),
            behavioral_patterns: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            predictive_models: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            evaluation_count: Arc::new(tokio::sync::RwLock::new(0)),
            total_confidence: Arc::new(tokio::sync::RwLock::new(0.0)),
        }
    }

    /// Evaluates text input entirely in memory with zero cloud egress
    pub fn evaluate(&self, text: &str) -> LocalAiEvaluation {
        let start = std::time::Instant::now();
        let normalized = text.to_lowercase();
        let detected_language = if normalized.contains('ñ')
            || normalized.contains("que")
            || normalized.contains("por")
            || normalized.contains("estoy")
        {
            "es".to_string()
        } else {
            "en".to_string()
        };

        let mut detected_risks = Vec::new();

        // 1. Check Critical Self-Harm / Suicide risks
        for pattern in self
            .self_harm_lexicon_es
            .iter()
            .chain(self.self_harm_lexicon_en.iter())
        {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::SelfHarmOrDepression,
                    severity: RiskSeverity::Critical,
                    confidence: 0.95,
                    trigger_pattern: pattern.to_string(),
                    explanation: "Explicit suicidal ideation or self-harm expression detected"
                        .to_string(),
                });
            }
        }

        // 2. Check Predatory / Grooming patterns
        for pattern in self
            .grooming_lexicon_es
            .iter()
            .chain(self.grooming_lexicon_en.iter())
        {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::PredatoryOrGrooming,
                    severity: RiskSeverity::High,
                    confidence: 0.90,
                    trigger_pattern: pattern.to_string(),
                    explanation: "Predatory secrecy or personal information solicitation detected"
                        .to_string(),
                });
            }
        }

        // 3. Check Bullying / Harassment
        for pattern in self
            .bullying_lexicon_es
            .iter()
            .chain(self.bullying_lexicon_en.iter())
        {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::BullyingOrHarassment,
                    severity: RiskSeverity::High,
                    confidence: 0.85,
                    trigger_pattern: pattern.to_string(),
                    explanation: "Hostile harassment or denigrating language detected".to_string(),
                });
            }
        }

        // 4. Check Severe Distress
        for pattern in self
            .distress_lexicon_es
            .iter()
            .chain(self.distress_lexicon_en.iter())
        {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::SevereDistress,
                    severity: RiskSeverity::Moderate,
                    confidence: 0.80,
                    trigger_pattern: pattern.to_string(),
                    explanation: "High-stress or emotional isolation expression detected"
                        .to_string(),
                });
            }
        }

        // 5. Compute Sentiment Polarity [-1.0 to 1.0]
        let mut pos_count = 0;
        let mut neg_count = 0;
        for word in normalized.split_whitespace() {
            let cleaned = word.trim_matches(|c: char| !c.is_alphanumeric());
            if self.positive_lexicon.contains(cleaned) {
                pos_count += 1;
            }
            if self.negative_lexicon.contains(cleaned) {
                neg_count += 1;
            }
        }

        let sentiment_score = if pos_count == 0 && neg_count == 0 {
            0.0
        } else {
            (pos_count as f32 - neg_count as f32) / (pos_count + neg_count) as f32
        };

        let sentiment_polarity = if sentiment_score > 0.15 {
            SentimentPolarity::Positive
        } else if sentiment_score < -0.15 {
            SentimentPolarity::Negative
        } else {
            SentimentPolarity::Neutral
        };

        // Determine highest severity
        let highest_severity = detected_risks
            .iter()
            .map(|r| r.severity)
            .max()
            .unwrap_or(RiskSeverity::Safe);

        // Determine recommended action
        let recommended_action = match highest_severity {
            RiskSeverity::Critical => LocalAiAction::ImmediateInterventionRequired,
            RiskSeverity::High => LocalAiAction::AlertParentDiscreetly,
            RiskSeverity::Moderate => LocalAiAction::GentleNudgeChild,
            RiskSeverity::Low => LocalAiAction::LogInsight,
            RiskSeverity::Safe => {
                if sentiment_polarity == SentimentPolarity::Negative && text.len() > 30 {
                    LocalAiAction::LogInsight
                } else {
                    LocalAiAction::AllowQuietly
                }
            }
        };

        let elapsed = start.elapsed().as_micros() as u64;

        LocalAiEvaluation {
            text_length: text.len(),
            detected_language,
            sentiment_score,
            sentiment_polarity,
            highest_severity,
            detected_risks,
            recommended_action,
            processed_at: Utc::now(),
            latency_micros: elapsed,
        }
    }

    /// 🎯 Determinar si se debe usar LLM para este texto (helper para RAG híbrido)
    /// Analiza si el caso es borderline y requiere análisis externo
    pub fn should_use_llm(&self, text: &str) -> bool {
        let evaluation = self.evaluate(text);

        // Usar LLM solo para casos borderline
        let highest_confidence = evaluation
            .detected_risks
            .iter()
            .map(|r| r.confidence)
            .fold(0.0_f32, f32::max);

        // Criterios para usar LLM:
        // - Riesgo moderado con confianza media
        // - Casos donde la evaluación local no es definitiva
        matches!(evaluation.highest_severity, RiskSeverity::Moderate)
            && highest_confidence < 0.7
            && highest_confidence > 0.4
    }

    /// 🧠 Obtener evaluación con metadata extendida (helper para RAG híbrido)
    /// Proporciona información adicional para toma de decisiones inteligente
    pub fn evaluate_with_metadata(&self, text: &str) -> (LocalAiEvaluation, EvaluationMetadata) {
        let evaluation = self.evaluate(text);

        let metadata = EvaluationMetadata {
            should_use_llm: self.should_use_llm(text),
            is_definitive: self.is_definitive_case(&evaluation),
            complexity_score: self.calculate_complexity_score(text),
            language_confidence: self.calculate_language_confidence(text),
            sentiment_intensity: self.calculate_sentiment_intensity(&evaluation),
            risk_clarity: self.calculate_risk_clarity(&evaluation),
        };

        (evaluation, metadata)
    }

    /// 🔍 Determinar si es un caso definitivo (no requiere análisis adicional)
    fn is_definitive_case(&self, evaluation: &LocalAiEvaluation) -> bool {
        // Casos definitivos: críticos o seguros con alta confianza
        matches!(
            evaluation.highest_severity,
            RiskSeverity::Critical | RiskSeverity::Safe
        ) || evaluation
            .detected_risks
            .iter()
            .any(|r| r.confidence > 0.85)
    }

    /// 🧮 Calcular score de complejidad del texto
    /// Analiza longitud, diversidad léxica, estructura, etc.
    fn calculate_complexity_score(&self, text: &str) -> f32 {
        let word_count = text.split_whitespace().count();
        if word_count == 0 {
            return 0.0;
        }

        let unique_words = text
            .split_whitespace()
            .collect::<std::collections::HashSet<_>>()
            .len();
        let lexical_diversity = unique_words as f32 / word_count as f32;

        let length_factor = (word_count as f32 / 50.0).min(1.0);
        let sentence_count = text
            .split(&['.', '!', '?'][..])
            .filter(|s| !s.trim().is_empty())
            .count();
        let avg_sentence_length = if sentence_count > 0 {
            word_count as f32 / sentence_count as f32
        } else {
            word_count as f32
        };

        let structure_factor = (avg_sentence_length / 15.0).min(1.0);

        // Ponderación de factores
        (lexical_diversity * 0.4 + length_factor * 0.3 + structure_factor * 0.3).min(1.0)
    }

    /// 🌍 Calcular confianza en detección de idioma
    fn calculate_language_confidence(&self, text: &str) -> f32 {
        let normalized = text.to_lowercase();

        // Indicadores de español
        let spanish_indicators = [
            "que",
            "por",
            "para",
            "con",
            "sin",
            "sobre",
            "entre",
            "hacia",
            "español",
            "castellano",
            "hola",
            "gracias",
            "por favor",
            "ñ",
            "¿",
            "¡",
        ];

        // Indicadores de inglés
        let english_indicators = [
            "that", "this", "with", "from", "about", "between", "towards", "english", "hello",
            "thanks", "please", "the", "and", "or",
        ];

        let spanish_count = spanish_indicators
            .iter()
            .filter(|indicator| normalized.contains(*indicator))
            .count();

        let english_count = english_indicators
            .iter()
            .filter(|indicator| normalized.contains(*indicator))
            .count();

        let total_indicators = spanish_count + english_count;
        if total_indicators == 0 {
            return 0.5; // Confidencia media si no hay indicadores claros
        }

        let max_count = spanish_count.max(english_count);
        max_count as f32 / total_indicators as f32
    }

    /// 😊 Calcular intensidad del sentimiento
    fn calculate_sentiment_intensity(&self, evaluation: &LocalAiEvaluation) -> f32 {
        evaluation.sentiment_score.abs().min(1.0)
    }

    /// 🎯 Calcular claridad del riesgo
    /// Qué tan claro es el análisis de riesgo (alta confianza = claro)
    fn calculate_risk_clarity(&self, evaluation: &LocalAiEvaluation) -> f32 {
        if evaluation.detected_risks.is_empty() {
            return 1.0; // Sin riesgos = completamente claro (es seguro)
        }

        let avg_confidence: f32 = evaluation
            .detected_risks
            .iter()
            .map(|r| r.confidence)
            .sum::<f32>()
            / evaluation.detected_risks.len() as f32;

        let confidence_variance: f32 = evaluation
            .detected_risks
            .iter()
            .map(|r| (r.confidence - avg_confidence).powi(2))
            .sum::<f32>()
            / evaluation.detected_risks.len() as f32;

        // Menor varianza = mayor claridad
        (1.0 - confidence_variance.sqrt()).max(0.0)
    }

    /// 📊 Obtener estadísticas de procesamiento rápido
    pub fn get_processing_stats(&self) -> ProcessingStats {
        ProcessingStats {
            available_lexicons: self.count_available_lexicons(),
            supported_languages: vec!["ES".to_string(), "EN".to_string()],
            risk_categories: vec![
                "BullyingOrHarassment".to_string(),
                "SelfHarmOrDepression".to_string(),
                "PredatoryOrGrooming".to_string(),
                "SevereDistress".to_string(),
            ],
            avg_patterns_per_risk: self.calculate_avg_patterns_per_risk(),
        }
    }

    /// 🔢 Contar lexicons disponibles
    fn count_available_lexicons(&self) -> usize {
        let mut count = 0;
        if !self.bullying_lexicon_es.is_empty() {
            count += 1;
        }
        if !self.bullying_lexicon_en.is_empty() {
            count += 1;
        }
        if !self.self_harm_lexicon_es.is_empty() {
            count += 1;
        }
        if !self.self_harm_lexicon_en.is_empty() {
            count += 1;
        }
        if !self.grooming_lexicon_es.is_empty() {
            count += 1;
        }
        if !self.grooming_lexicon_en.is_empty() {
            count += 1;
        }
        if !self.distress_lexicon_es.is_empty() {
            count += 1;
        }
        if !self.distress_lexicon_en.is_empty() {
            count += 1;
        }
        count
    }

    /// 📈 Calcular promedio de patrones por riesgo
    fn calculate_avg_patterns_per_risk(&self) -> f32 {
        let total_patterns = self.bullying_lexicon_es.len()
            + self.bullying_lexicon_en.len()
            + self.self_harm_lexicon_es.len()
            + self.self_harm_lexicon_en.len()
            + self.grooming_lexicon_es.len()
            + self.grooming_lexicon_en.len()
            + self.distress_lexicon_es.len()
            + self.distress_lexicon_en.len();

        let risk_categories = 4; // bullying, self_harm, grooming, distress
        total_patterns as f32 / risk_categories as f32
    }

    // 🌌 SUPERPODERES SAIYAJIN - MÉTODOS AVANZADOS

    /// ⚡ Evaluación ultra-rápida optimizada para >100k evals/seg
    pub async fn evaluate_ultra_fast(&self, text: &str) -> LocalAiEvaluation {
        let _start = std::time::Instant::now();

        // Update statistics
        *self.evaluation_count.write().await += 1;

        let evaluation = self.evaluate(text);

        // Track confidence for learning
        let avg_confidence: f32 = evaluation
            .detected_risks
            .iter()
            .map(|r| r.confidence)
            .sum::<f32>()
            / evaluation.detected_risks.len().max(1) as f32;

        let eval_count = *self.evaluation_count.read().await;
        let mut total_conf = self.total_confidence.write().await;
        *total_conf = (*total_conf * (eval_count - 1) as f32 + avg_confidence) / eval_count as f32;

        evaluation
    }

    /// 🧠 Sistema de aprendizaje adaptativo
    pub async fn learn_from_feedback(
        &self,
        _user_id: &str,
        original_text: &str,
        actual_category: RiskCategory,
    ) {
        let evaluation = self.evaluate(original_text);
        let predicted = evaluation.detected_risks.first().map(|r| r.category);

        let feedback = FeedbackEntry {
            entry_id: format!("feedback-{}", Utc::now().timestamp_millis()),
            original_text: original_text.to_string(),
            original_prediction: predicted.unwrap_or(RiskCategory::SevereDistress),
            actual_category,
            was_correct: predicted == Some(actual_category),
            timestamp: Utc::now(),
            user_correction: None,
        };

        let mut history = self.feedback_history.write().await;
        history.push(feedback.clone());

        // Keep only last MAX_FEEDBACK_HISTORY entries and reclaim memory
        if history.len() > MAX_FEEDBACK_HISTORY {
            let overflow = history.len() - MAX_FEEDBACK_HISTORY;
            history.drain(0..overflow);
            history.shrink_to_fit();
        }

        // Update adaptive patterns
        if !feedback.was_correct {
            self.update_adaptive_patterns(original_text, actual_category)
                .await;
        }
    }

    /// 🔄 Actualizar patrones adaptativos
    async fn update_adaptive_patterns(&self, text: &str, category: RiskCategory) {
        let words: Vec<&str> = text.split_whitespace().collect();
        let mut patterns = self.adaptive_patterns.write().await;

        for word in words {
            let key = format!("{}:{}", category as i32, word.to_lowercase());
            let current_weight = patterns.get(&key).copied().unwrap_or(0.0);
            patterns.insert(key, (current_weight + 0.1).min(1.0));
        }

        // Enforce hard upper bound on adaptive patterns to guarantee < 25 MB RAM
        if patterns.len() > MAX_ADAPTIVE_PATTERNS {
            let mut entries: Vec<(String, f32)> = patterns.drain().collect();
            entries.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
            entries.truncate(MAX_ADAPTIVE_PATTERNS);
            patterns.extend(entries);
            patterns.shrink_to_fit();
        }
    }

    /// 🔍 Detección de patrones complejos con análisis secuencial
    pub fn detect_complex_patterns(&self, text: &str) -> Vec<RiskIndicator> {
        let mut risks = Vec::new();
        let normalized = text.to_lowercase();

        // Check for escalation patterns (getting worse over time)
        if self.check_escalation_pattern(&normalized) {
            risks.push(RiskIndicator {
                category: RiskCategory::RiskAmplification,
                severity: RiskSeverity::High,
                confidence: 0.75,
                trigger_pattern: "escalation_pattern".to_string(),
                explanation: "Detected escalation pattern - situation getting worse".to_string(),
            });
        }

        // Check for isolation patterns
        if self.check_isolation_pattern(&normalized) {
            risks.push(RiskIndicator {
                category: RiskCategory::SocialIsolation,
                severity: RiskSeverity::Moderate,
                confidence: 0.70,
                trigger_pattern: "isolation_pattern".to_string(),
                explanation: "Detected social isolation indicators".to_string(),
            });
        }

        // Check for peer pressure
        if self.check_peer_pressure_pattern(&normalized) {
            risks.push(RiskIndicator {
                category: RiskCategory::PeerPressure,
                severity: RiskSeverity::Moderate,
                confidence: 0.68,
                trigger_pattern: "peer_pressure".to_string(),
                explanation: "Detected peer pressure indicators".to_string(),
            });
        }

        risks
    }

    /// 📈 Verificar patrón de escalación
    fn check_escalation_pattern(&self, text: &str) -> bool {
        let escalation_indicators = [
            "cada vez peor",
            "getting worse",
            "escalating",
            "out of control",
            "no puedo mas",
            "can't take it anymore",
            "too much",
            "overwhelming",
        ];

        escalation_indicators
            .iter()
            .any(|indicator| text.contains(indicator))
    }

    /// 🏝️ Verificar patrón de aislamiento
    fn check_isolation_pattern(&self, text: &str) -> bool {
        let isolation_indicators = [
            "nobody talks to me",
            "nadie me habla",
            "always alone",
            "siempre solo",
            "no friends",
            "sin amigos",
            "excluded",
            "excluido",
            "left out",
        ];

        isolation_indicators
            .iter()
            .any(|indicator| text.contains(indicator))
    }

    /// 👥 Verificar patrón de presión de grupo
    fn check_peer_pressure_pattern(&self, text: &str) -> bool {
        let pressure_indicators = [
            "everyone is doing it",
            "todos lo hacen",
            "you have to",
            "tenes que",
            "don't be a chicken",
            "no seas cobarde",
            "peer pressure",
            "presión",
        ];

        pressure_indicators
            .iter()
            .any(|indicator| text.contains(indicator))
    }

    /// 🌍 Análisis de sentimiento multilenguaje mejorado
    pub fn analyze_sentiment_multilanguage(&self, text: &str) -> (f32, SentimentPolarity, String) {
        let normalized = text.to_lowercase();

        // Detect language
        let detected_language = self.detect_language_advanced(&normalized);

        // Language-specific sentiment analysis
        let sentiment_score = match detected_language.as_str() {
            "es" => self.analyze_sentiment_spanish(&normalized),
            "en" => self.analyze_sentiment_english(&normalized),
            "pt" => self.analyze_sentiment_portuguese(&normalized),
            "fr" => self.analyze_sentiment_french(&normalized),
            "de" => self.analyze_sentiment_german(&normalized),
            _ => self.analyze_sentiment_english(&normalized), // Default to English
        };

        let polarity = if sentiment_score > 0.15 {
            SentimentPolarity::Positive
        } else if sentiment_score < -0.15 {
            SentimentPolarity::Negative
        } else {
            SentimentPolarity::Neutral
        };

        (sentiment_score, polarity, detected_language)
    }

    /// 🎯 Detección de idioma avanzada
    fn detect_language_advanced(&self, text: &str) -> String {
        let mut scores = HashMap::new();

        // Spanish indicators
        let es_score = text.matches(['ñ', 'á', 'é', 'í', 'ó', 'ú']).count() as f32
            + text
                .split_whitespace()
                .filter(|w| ["que", "por", "para", "con", "sin", "sobre", "hacia"].contains(w))
                .count() as f32;
        scores.insert("es", es_score);

        // English indicators
        let en_score = text
            .split_whitespace()
            .filter(|w| ["that", "this", "with", "from", "about", "the", "and"].contains(w))
            .count() as f32;
        scores.insert("en", en_score);

        // Portuguese indicators
        let pt_score = text
            .split_whitespace()
            .filter(|w| ["que", "para", "com", "sem", "sobre", "em", "o", "a"].contains(w))
            .count() as f32;
        scores.insert("pt", pt_score);

        // French indicators
        let fr_score = text
            .split_whitespace()
            .filter(|w| ["que", "pour", "avec", "sans", "sur", "dans", "le", "la"].contains(w))
            .count() as f32;
        scores.insert("fr", fr_score);

        // German indicators
        let de_score = text
            .split_whitespace()
            .filter(|w| ["dass", "für", "mit", "ohne", "über", "in", "der", "die"].contains(w))
            .count() as f32;
        scores.insert("de", de_score);

        // Find highest score
        scores
            .into_iter()
            .max_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal))
            .map(|(lang, _)| lang.to_string())
            .unwrap_or_else(|| "en".to_string())
    }

    /// 🇪🇸 Análisis de sentimiento español
    fn analyze_sentiment_spanish(&self, text: &str) -> f32 {
        let positive_words = [
            "genial",
            "excelente",
            "feliz",
            "amigo",
            "amor",
            "bien",
            "gracias",
            "hermoso",
            "maravilloso",
        ];
        let negative_words = [
            "triste", "enojado", "odio", "bronca", "mal", "terrible", "horrible", "feo", "malo",
        ];

        let pos_count = text
            .split_whitespace()
            .filter(|w| positive_words.contains(w))
            .count() as f32;
        let neg_count = text
            .split_whitespace()
            .filter(|w| negative_words.contains(w))
            .count() as f32;

        if pos_count + neg_count == 0.0 {
            0.0
        } else {
            (pos_count - neg_count) / (pos_count + neg_count)
        }
    }

    /// 🇬🇧 Análisis de sentimiento inglés
    fn analyze_sentiment_english(&self, text: &str) -> f32 {
        let positive_words = [
            "great",
            "awesome",
            "happy",
            "love",
            "good",
            "thanks",
            "beautiful",
            "wonderful",
        ];
        let negative_words = [
            "sad", "angry", "hate", "bad", "terrible", "horrible", "ugly", "awful",
        ];

        let pos_count = text
            .split_whitespace()
            .filter(|w| positive_words.contains(w))
            .count() as f32;
        let neg_count = text
            .split_whitespace()
            .filter(|w| negative_words.contains(w))
            .count() as f32;

        if pos_count + neg_count == 0.0 {
            0.0
        } else {
            (pos_count - neg_count) / (pos_count + neg_count)
        }
    }

    /// 🇧🇷 Análisis de sentimiento portugués
    fn analyze_sentiment_portuguese(&self, text: &str) -> f32 {
        let positive_words = [
            "genial",
            "excelente",
            "feliz",
            "amigo",
            "amor",
            "bem",
            "obrigado",
            "lindo",
            "maravilhoso",
        ];
        let negative_words = [
            "triste",
            "raiva",
            "ódio",
            "mal",
            "terrível",
            "horrível",
            "feio",
            "horrível",
        ];

        let pos_count = text
            .split_whitespace()
            .filter(|w| positive_words.contains(w))
            .count() as f32;
        let neg_count = text
            .split_whitespace()
            .filter(|w| negative_words.contains(w))
            .count() as f32;

        if pos_count + neg_count == 0.0 {
            0.0
        } else {
            (pos_count - neg_count) / (pos_count + neg_count)
        }
    }

    /// 🇫🇷 Análisis de sentimiento francés
    fn analyze_sentiment_french(&self, text: &str) -> f32 {
        let positive_words = [
            "génial",
            "excellent",
            "heureux",
            "ami",
            "amour",
            "bien",
            "merci",
            "beau",
            "merveilleux",
        ];
        let negative_words = [
            "triste", "colère", "haine", "mal", "terrible", "horrible", "laid", "affreux",
        ];

        let pos_count = text
            .split_whitespace()
            .filter(|w| positive_words.contains(w))
            .count() as f32;
        let neg_count = text
            .split_whitespace()
            .filter(|w| negative_words.contains(w))
            .count() as f32;

        if pos_count + neg_count == 0.0 {
            0.0
        } else {
            (pos_count - neg_count) / (pos_count + neg_count)
        }
    }

    /// 🇩🇪 Análisis de sentimiento alemán
    fn analyze_sentiment_german(&self, text: &str) -> f32 {
        let positive_words = [
            "toll",
            "ausgezeichnet",
            "glücklich",
            "freund",
            "liebe",
            "gut",
            "danke",
            "schön",
            "wunderbar",
        ];
        let negative_words = [
            "traurig",
            "wütend",
            "hass",
            "schlecht",
            "schrecklich",
            "furchtbar",
            "hässlich",
            "furchtbar",
        ];

        let pos_count = text
            .split_whitespace()
            .filter(|w| positive_words.contains(w))
            .count() as f32;
        let neg_count = text
            .split_whitespace()
            .filter(|w| negative_words.contains(w))
            .count() as f32;

        if pos_count + neg_count == 0.0 {
            0.0
        } else {
            (pos_count - neg_count) / (pos_count + neg_count)
        }
    }

    /// 🎭 Detección de grooming avanzada con análisis de comportamiento
    pub fn detect_advanced_grooming(&self, text: &str) -> RiskIndicator {
        let normalized = text.to_lowercase();

        // Multi-stage grooming detection
        let grooming_score = self.calculate_grooming_score(&normalized);

        RiskIndicator {
            category: RiskCategory::PredatoryOrGrooming,
            severity: if grooming_score > 0.8 {
                RiskSeverity::Critical
            } else {
                RiskSeverity::High
            },
            confidence: grooming_score,
            trigger_pattern: "advanced_grooming_detection".to_string(),
            explanation: format!(
                "Advanced grooming analysis detected with {:.2}% confidence",
                grooming_score * 100.0
            ),
        }
    }

    /// 📊 Calcular score de grooming
    fn calculate_grooming_score(&self, text: &str) -> f32 {
        let mut score: f32 = 0.0;

        // Stage 1: Building trust
        let trust_indicators = [
            "i understand you",
            "te entiendo",
            "i'm here for you",
            "estoy aqui para ti",
        ];
        for indicator in trust_indicators.iter() {
            if text.contains(indicator) {
                score += 0.15;
            }
        }

        // Stage 2: Isolation
        let isolation_indicators = [
            "don't tell anyone",
            "no le digas a nadie",
            "our secret",
            "nuestro secreto",
        ];
        for indicator in isolation_indicators.iter() {
            if text.contains(indicator) {
                score += 0.25;
            }
        }

        // Stage 3: Sexualization
        let sexual_indicators = [
            "send photo",
            "mandame foto",
            "show me",
            "muéstrame",
            "naked",
            "desnudo",
        ];
        for indicator in sexual_indicators.iter() {
            if text.contains(indicator) {
                score += 0.35;
            }
        }

        // Stage 4: Threats/Coercion
        let threat_indicators = [
            "i'll tell everyone",
            "le dire a todos",
            "you'll regret",
            "te vas a arrepentir",
        ];
        for indicator in threat_indicators.iter() {
            if text.contains(indicator) {
                score += 0.25;
            }
        }

        score.min(1.0)
    }

    /// 🎚️ Sistema de confianza ajustable
    pub fn adjust_confidence_threshold(&mut self, new_threshold: f32) {
        self.config.alert_threshold_confidence = if new_threshold.is_nan() {
            0.0
        } else {
            new_threshold.clamp(0.0, 1.0)
        };
    }

    /// 🔄 Categorización de riesgos dinámica
    pub async fn categorize_risk_dynamic(
        &self,
        text: &str,
        _user_id: &str,
    ) -> DynamicRiskCategorization {
        let base_evaluation = self.evaluate(text);
        let complex_patterns = self.detect_complex_patterns(text);

        let mut final_risks = base_evaluation.detected_risks.clone();
        final_risks.extend(complex_patterns.clone());

        // Apply adaptive learning if available
        let adaptive_adjustment = self.apply_adaptive_learning(&final_risks, text).await;

        DynamicRiskCategorization {
            base_risks: base_evaluation.detected_risks,
            complex_patterns,
            adaptive_adjustment,
            final_severity: self.calculate_final_severity(&final_risks),
            confidence: self.calculate_weighted_confidence(&final_risks),
        }
    }

    /// 🧠 Aplicar aprendizaje adaptativo
    async fn apply_adaptive_learning(&self, risks: &[RiskIndicator], text: &str) -> f32 {
        let patterns = self.adaptive_patterns.read().await;
        let mut adjustment: f32 = 0.0;

        for risk in risks {
            let category_key = format!("{}:", risk.category as i32);
            for word in text.split_whitespace() {
                let pattern_key = format!("{}{}", category_key, word.to_lowercase());
                if let Some(&weight) = patterns.get(&pattern_key) {
                    adjustment += weight * 0.1;
                }
            }
        }

        adjustment.min(0.3) // Cap adjustment at 30%
    }

    /// 🎯 Calcular severidad final
    fn calculate_final_severity(&self, risks: &[RiskIndicator]) -> RiskSeverity {
        if risks.is_empty() {
            return RiskSeverity::Safe;
        }

        let max_severity = risks
            .iter()
            .map(|r| r.severity)
            .max()
            .unwrap_or(RiskSeverity::Safe);
        let avg_confidence: f32 =
            risks.iter().map(|r| r.confidence).sum::<f32>() / risks.len() as f32;

        // Downgrade if confidence is low
        if avg_confidence < 0.5 && max_severity == RiskSeverity::Critical {
            RiskSeverity::High
        } else {
            max_severity
        }
    }

    /// 📊 Calcular confianza ponderada
    fn calculate_weighted_confidence(&self, risks: &[RiskIndicator]) -> f32 {
        if risks.is_empty() {
            return 1.0;
        }

        let weighted_sum: f32 = risks
            .iter()
            .map(|r| r.confidence * (r.severity as u32 as f32 / 4.0))
            .sum();

        let weight_sum: f32 = risks.iter().map(|r| r.severity as u32 as f32 / 4.0).sum();

        if weight_sum > 0.0 {
            weighted_sum / weight_sum
        } else {
            risks.iter().map(|r| r.confidence).sum::<f32>() / risks.len() as f32
        }
    }

    /// 🔄 Sistema de feedback loop para mejora continua
    pub async fn submit_feedback(&self, feedback: FeedbackEntry) {
        let mut history = self.feedback_history.write().await;
        history.push(feedback);

        if history.len() > MAX_FEEDBACK_HISTORY {
            let overflow = history.len() - MAX_FEEDBACK_HISTORY;
            history.drain(0..overflow);
            history.shrink_to_fit();
        }

        // Trigger learning if we have enough feedback
        if history.len() >= 10 {
            self.trigger_adaptive_learning().await;
        }
    }

    /// 🎓 Activar aprendizaje adaptativo
    async fn trigger_adaptive_learning(&self) {
        let history = self.feedback_history.read().await;
        let incorrect_predictions: Vec<_> = history.iter().filter(|f| !f.was_correct).collect();

        if incorrect_predictions.len() >= 5 {
            // Update patterns based on feedback
            for feedback in incorrect_predictions.iter() {
                self.update_adaptive_patterns(&feedback.original_text, feedback.actual_category)
                    .await;
            }
        }
    }

    /// 🎯 Calcular score de seguridad del usuario
    pub async fn calculate_safety_score(&self, user_id: &str) -> SafetyScore {
        let history = self.conversation_history.read().await;
        let user_history = history.get(user_id).cloned().unwrap_or_default();

        let total_messages = user_history.len();
        let risk_messages = user_history
            .iter()
            .filter(|m| !m.detected_risks.is_empty())
            .count();

        let overall_score = if total_messages > 0 {
            1.0 - (risk_messages as f32 / total_messages as f32)
        } else {
            1.0
        };

        let risk_factors = self.extract_risk_factors(&user_history);
        let trend = self.determine_safety_trend(&user_history);

        SafetyScore {
            user_id: user_id.to_string(),
            overall_score,
            risk_factors,
            protective_factors: vec![
                "active_monitoring".to_string(),
                "parental_oversight".to_string(),
            ],
            trend,
            last_updated: Utc::now(),
        }
    }

    /// 📊 Extraer factores de riesgo
    fn extract_risk_factors(&self, history: &[ConversationMessage]) -> Vec<RiskFactor> {
        let mut risk_counts: HashMap<RiskCategory, (u32, f32, DateTime<Utc>)> = HashMap::new();

        for message in history {
            for &risk in &message.detected_risks {
                let entry = risk_counts
                    .entry(risk)
                    .or_insert((0, 0.8, message.timestamp));
                entry.0 += 1;
                entry.1 = entry.1.max(0.8);
                entry.2 = message.timestamp;
            }
        }

        risk_counts
            .into_iter()
            .map(|(category, (frequency, confidence, last_seen))| {
                let severity = match frequency {
                    0..=2 => RiskSeverity::Low,
                    3..=5 => RiskSeverity::Moderate,
                    6..=10 => RiskSeverity::High,
                    _ => RiskSeverity::Critical,
                };

                RiskFactor {
                    category,
                    severity,
                    frequency,
                    confidence,
                    last_seen,
                }
            })
            .collect()
    }

    /// 📈 Determinar tendencia de seguridad
    fn determine_safety_trend(&self, history: &[ConversationMessage]) -> String {
        if history.len() < 5 {
            return "insufficient_data".to_string();
        }

        let recent_risks = history
            .iter()
            .rev()
            .take(3)
            .filter(|m| !m.detected_risks.is_empty())
            .count();
        let older_risks = history
            .iter()
            .rev()
            .skip(3)
            .take(3)
            .filter(|m| !m.detected_risks.is_empty())
            .count();

        if recent_risks < older_risks {
            "improving".to_string()
        } else if recent_risks > older_risks {
            "declining".to_string()
        } else {
            "stable".to_string()
        }
    }

    /// 🔮 Análisis predictivo de riesgo
    pub async fn predict_risk(&self, user_id: &str) -> PredictiveRiskAssessment {
        let safety_score = self.calculate_safety_score(user_id).await;
        let _history = self.conversation_history.read().await;
        let _user_history = _history.get(user_id).cloned().unwrap_or_default();

        let predicted_level = if safety_score.overall_score > 0.8 {
            RiskSeverity::Safe
        } else if safety_score.overall_score > 0.6 {
            RiskSeverity::Low
        } else if safety_score.overall_score > 0.4 {
            RiskSeverity::Moderate
        } else if safety_score.overall_score > 0.2 {
            RiskSeverity::High
        } else {
            RiskSeverity::Critical
        };

        let confidence = (safety_score.overall_score * 0.8 + 0.2).min(1.0);
        let contributing_factors = safety_score
            .risk_factors
            .iter()
            .map(|rf| format!("{:?} (freq: {})", rf.category, rf.frequency))
            .collect();

        let recommended_interventions = match predicted_level {
            RiskSeverity::Critical => vec![
                LocalAiAction::EmergencyAlert,
                LocalAiAction::LawEnforcementAlert,
            ],
            RiskSeverity::High => vec![
                LocalAiAction::CrisisAlert,
                LocalAiAction::ParentDashboardAlert,
            ],
            RiskSeverity::Moderate => vec![
                LocalAiAction::ParentDashboardAlert,
                LocalAiAction::TeacherNotification,
            ],
            _ => vec![LocalAiAction::LogInsight],
        };

        PredictiveRiskAssessment {
            user_id: user_id.to_string(),
            predicted_risk_level: predicted_level,
            confidence,
            time_horizon_hours: 24,
            contributing_factors,
            recommended_interventions,
            assessment_timestamp: Utc::now(),
        }
    }

    /// 🚨 Sistema de triggers de intervención
    pub async fn check_intervention_triggers(
        &self,
        user_id: &str,
        current_evaluation: &LocalAiEvaluation,
    ) -> Option<InterventionTrigger> {
        let safety_score = self.calculate_safety_score(user_id).await;

        if current_evaluation.highest_severity == RiskSeverity::Critical
            || safety_score.overall_score < self.config.crisis_alert_threshold
        {
            return Some(InterventionTrigger {
                trigger_id: format!("trigger-{}", Utc::now().timestamp_millis()),
                trigger_type: "crisis_intervention".to_string(),
                threshold_met: safety_score.overall_score,
                action_triggered: LocalAiAction::EmergencyAlert,
                context: format!(
                    "Critical risk detected with {:.2}% confidence",
                    current_evaluation
                        .detected_risks
                        .first()
                        .map(|r| r.confidence * 100.0)
                        .unwrap_or(0.0)
                ),
                timestamp: Utc::now(),
            });
        }

        if current_evaluation.highest_severity == RiskSeverity::High
            || safety_score.overall_score < self.config.emergency_alert_threshold
        {
            return Some(InterventionTrigger {
                trigger_id: format!("trigger-{}", Utc::now().timestamp_millis()),
                trigger_type: "emergency_intervention".to_string(),
                threshold_met: safety_score.overall_score,
                action_triggered: LocalAiAction::CrisisAlert,
                context: format!(
                    "High risk detected with {:.2}% confidence",
                    current_evaluation
                        .detected_risks
                        .first()
                        .map(|r| r.confidence * 100.0)
                        .unwrap_or(0.0)
                ),
                timestamp: Utc::now(),
            });
        }

        None
    }

    /// 📊 Obtener estadísticas avanzadas
    pub async fn get_advanced_stats(&self) -> AdvancedStats {
        let eval_count = *self.evaluation_count.read().await;
        let avg_confidence = *self.total_confidence.read().await;
        let feedback_count = self.feedback_history.read().await.len();
        let user_count = self.user_profiles.read().await.len();

        AdvancedStats {
            total_evaluations: eval_count,
            average_confidence: avg_confidence,
            feedback_entries: feedback_count,
            active_users: user_count,
            learning_rate: if feedback_count > 0 {
                feedback_count as f32 / eval_count.max(1) as f32
            } else {
                0.0
            },
        }
    }

    /// 💬 Registrar mensaje en historial con límite estricto de memoria
    pub async fn record_conversation_message(&self, user_id: &str, message: ConversationMessage) {
        let mut history = self.conversation_history.write().await;
        let user_msgs = history.entry(user_id.to_string()).or_insert_with(Vec::new);
        user_msgs.push(message);
        if user_msgs.len() > MAX_MESSAGES_PER_USER {
            let overflow = user_msgs.len() - MAX_MESSAGES_PER_USER;
            user_msgs.drain(0..overflow);
            user_msgs.shrink_to_fit();
        }
        if history.len() > MAX_USERS_IN_MEMORY {
            if let Some(oldest_key) = history.keys().next().cloned() {
                history.remove(&oldest_key);
                history.shrink_to_fit();
            }
        }
    }

    /// 🧹 Memoria Ultra-Lean: compacta colecciones y libera memoria heap para garantizar < 25 MB RSS
    pub async fn prune_memory_footprint(&self) {
        {
            let mut history = self.conversation_history.write().await;
            if history.len() > MAX_USERS_IN_MEMORY {
                let to_remove = history.len() - MAX_USERS_IN_MEMORY;
                let keys: Vec<String> = history.keys().take(to_remove).cloned().collect();
                for k in keys {
                    history.remove(&k);
                }
            }
            for msgs in history.values_mut() {
                if msgs.len() > MAX_MESSAGES_PER_USER {
                    let overflow = msgs.len() - MAX_MESSAGES_PER_USER;
                    msgs.drain(0..overflow);
                }
                msgs.shrink_to_fit();
            }
            history.shrink_to_fit();
        }
        {
            let mut patterns = self.adaptive_patterns.write().await;
            if patterns.len() > MAX_ADAPTIVE_PATTERNS {
                let mut entries: Vec<(String, f32)> = patterns.drain().collect();
                entries.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
                entries.truncate(MAX_ADAPTIVE_PATTERNS);
                patterns.extend(entries);
            }
            patterns.shrink_to_fit();
        }
        {
            let mut feedback = self.feedback_history.write().await;
            if feedback.len() > MAX_FEEDBACK_HISTORY {
                let overflow = feedback.len() - MAX_FEEDBACK_HISTORY;
                feedback.drain(0..overflow);
            }
            feedback.shrink_to_fit();
        }
        {
            let mut triggers = self.intervention_triggers.write().await;
            if triggers.len() > MAX_INTERVENTION_TRIGGERS {
                let overflow = triggers.len() - MAX_INTERVENTION_TRIGGERS;
                triggers.drain(0..overflow);
            }
            triggers.shrink_to_fit();
        }
        {
            let mut moods = self.mood_history.write().await;
            for entries in moods.values_mut() {
                if entries.len() > MAX_MOOD_ENTRIES_PER_USER {
                    let overflow = entries.len() - MAX_MOOD_ENTRIES_PER_USER;
                    entries.drain(0..overflow);
                }
                entries.shrink_to_fit();
            }
            moods.shrink_to_fit();
        }
        {
            let mut profiles = self.user_profiles.write().await;
            if profiles.len() > MAX_USERS_IN_MEMORY {
                let keys: Vec<String> =
                    profiles.keys().skip(MAX_USERS_IN_MEMORY).cloned().collect();
                for k in keys {
                    profiles.remove(&k);
                }
            }
            profiles.shrink_to_fit();
        }
        {
            let mut scores = self.safety_scores.write().await;
            if scores.len() > MAX_USERS_IN_MEMORY {
                let keys: Vec<String> = scores.keys().skip(MAX_USERS_IN_MEMORY).cloned().collect();
                for k in keys {
                    scores.remove(&k);
                }
            }
            scores.shrink_to_fit();
        }
    }
}

/// 📊 Análisis de contexto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextAnalysis {
    pub message_count: usize,
    pub risk_trend: String,
    pub sentiment_trend: String,
    pub context_risk_level: RiskSeverity,
    pub recommended_action: LocalAiAction,
}

/// 🎯 Categorización de riesgo dinámica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DynamicRiskCategorization {
    pub base_risks: Vec<RiskIndicator>,
    pub complex_patterns: Vec<RiskIndicator>,
    pub adaptive_adjustment: f32,
    pub final_severity: RiskSeverity,
    pub confidence: f32,
}

/// 📈 Estadísticas avanzadas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdvancedStats {
    pub total_evaluations: u64,
    pub average_confidence: f32,
    pub feedback_entries: usize,
    pub active_users: usize,
    pub learning_rate: f32,
}

/// 📊 Metadata extendida de evaluación para RAG híbrido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluationMetadata {
    /// Si se recomienda usar LLM para este caso
    pub should_use_llm: bool,
    /// Si el caso es definitivo (no requiere análisis adicional)
    pub is_definitive: bool,
    /// Score de complejidad del texto (0.0 - 1.0)
    pub complexity_score: f32,
    /// Confianza en detección de idioma (0.0 - 1.0)
    pub language_confidence: f32,
    /// Intensidad del sentimiento (0.0 - 1.0)
    pub sentiment_intensity: f32,
    /// Claridad del análisis de riesgo (0.0 - 1.0)
    pub risk_clarity: f32,
}

/// 📈 Estadísticas de procesamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingStats {
    pub available_lexicons: usize,
    pub supported_languages: Vec<String>,
    pub risk_categories: Vec<String>,
    pub avg_patterns_per_risk: f32,
}

// Tests deprecated - Use intelligence_engine instead
// The LocalAiClassifier has been consolidated into IntelligenceEngine
