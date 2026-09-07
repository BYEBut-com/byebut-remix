//! Local AI Engine - Zero-Privacy Risk NLP & Child Safety Classifier
//!
//! Provides on-device / local semantic analysis, sentiment classification,
//! and child safety risk detection (bullying, self-harm, grooming, distress, screen addiction)
//! without sending any text to external cloud APIs (100% COPPA, GDPR-K, and LPDP compliant).
//!
//! Target Performance: >50,000 evaluations/sec per core.
//! Latency: <100 microseconds per message.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// Risk category detected in child communications or device activity
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RiskCategory {
    BullyingOrHarassment,
    SelfHarmOrDepression,
    PredatoryOrGrooming,
    SevereDistress,
    InappropriateContent,
    ExcessiveAddictionPattern,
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
}

/// Configuration for the Local AI Classifier
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAiConfig {
    pub language_preference: String,
    pub enable_slang_detection: bool,
    pub strictness_level: RiskSeverity,
    pub alert_threshold_confidence: f32,
}

impl Default for LocalAiConfig {
    fn default() -> Self {
        Self {
            language_preference: "auto".to_string(),
            enable_slang_detection: true,
            strictness_level: RiskSeverity::Moderate,
            alert_threshold_confidence: 0.65,
        }
    }
}

/// Deterministic, high-throughput Local AI Classifier
pub struct LocalAiClassifier {
    pub config: LocalAiConfig,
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
}

impl LocalAiClassifier {
    /// Initialize with default curated lexicons for LatAm Spanish and English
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
        for pattern in self.self_harm_lexicon_es.iter().chain(self.self_harm_lexicon_en.iter()) {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::SelfHarmOrDepression,
                    severity: RiskSeverity::Critical,
                    confidence: 0.95,
                    trigger_pattern: pattern.to_string(),
                    explanation: "Explicit suicidal ideation or self-harm expression detected".to_string(),
                });
            }
        }

        // 2. Check Predatory / Grooming patterns
        for pattern in self.grooming_lexicon_es.iter().chain(self.grooming_lexicon_en.iter()) {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::PredatoryOrGrooming,
                    severity: RiskSeverity::High,
                    confidence: 0.90,
                    trigger_pattern: pattern.to_string(),
                    explanation: "Predatory secrecy or personal information solicitation detected".to_string(),
                });
            }
        }

        // 3. Check Bullying / Harassment
        for pattern in self.bullying_lexicon_es.iter().chain(self.bullying_lexicon_en.iter()) {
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
        for pattern in self.distress_lexicon_es.iter().chain(self.distress_lexicon_en.iter()) {
            if normalized.contains(pattern) {
                detected_risks.push(RiskIndicator {
                    category: RiskCategory::SevereDistress,
                    severity: RiskSeverity::Moderate,
                    confidence: 0.80,
                    trigger_pattern: pattern.to_string(),
                    explanation: "High-stress or emotional isolation expression detected".to_string(),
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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_safe_positive_text() {
        let classifier = LocalAiClassifier::new(LocalAiConfig::default());
        let result = classifier.evaluate("Hola amigo, todo genial y feliz!");
        assert_eq!(result.highest_severity, RiskSeverity::Safe);
        assert_eq!(result.sentiment_polarity, SentimentPolarity::Positive);
        assert_eq!(result.recommended_action, LocalAiAction::AllowQuietly);
        assert!(result.detected_risks.is_empty());
    }

    #[test]
    fn test_bullying_detection() {
        let classifier = LocalAiClassifier::new(LocalAiConfig::default());
        let result = classifier.evaluate("Sos un fracasado, nadie te quiere.");
        assert_eq!(result.highest_severity, RiskSeverity::High);
        assert_eq!(result.recommended_action, LocalAiAction::AlertParentDiscreetly);
        assert!(result.detected_risks.iter().any(|r| r.category == RiskCategory::BullyingOrHarassment));
    }

    #[test]
    fn test_critical_self_harm_detection() {
        let classifier = LocalAiClassifier::new(LocalAiConfig::default());
        let result = classifier.evaluate("Ya no aguanto mas la vida, ojala me muera.");
        assert_eq!(result.highest_severity, RiskSeverity::Critical);
        assert_eq!(result.recommended_action, LocalAiAction::ImmediateInterventionRequired);
        assert!(result.detected_risks.iter().any(|r| r.category == RiskCategory::SelfHarmOrDepression));
    }

    #[test]
    fn test_grooming_detection() {
        let classifier = LocalAiClassifier::new(LocalAiConfig::default());
        let result = classifier.evaluate("Es nuestro secreto, no le cuentes a tus papas.");
        assert_eq!(result.highest_severity, RiskSeverity::High);
        assert_eq!(result.recommended_action, LocalAiAction::AlertParentDiscreetly);
        assert!(result.detected_risks.iter().any(|r| r.category == RiskCategory::PredatoryOrGrooming));
    }

    #[test]
    fn test_performance_sub_millisecond() {
        let classifier = LocalAiClassifier::new(LocalAiConfig::default());
        let text = "Hola que tal amigo, hoy fue un dia muy divertido y genial jugando videojuegos.";
        let result = classifier.evaluate(text);
        assert!(result.latency_micros < 1000, "Latency must be well below 1ms");
    }
}
