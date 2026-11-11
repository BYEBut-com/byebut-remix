//! Personalization Engine - Adapt and personalize to user
//!
//! This system implements:
//! - User preference learning
/// - Adaptive behavior
/// - Personalized responses
/// - Style matching
/// - Custom experience tuning
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Personalization profile
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonalizationProfile {
    pub profile_id: String,
    pub user_id: String,
    pub communication_preferences: CommunicationPreferences,
    pub work_style: WorkStyle,
    pub learning_preferences: LearningPreferences,
    pub interaction_patterns: InteractionPatterns,
    pub adaptation_level: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunicationPreferences {
    pub formality: f64,   // 0.0 (casual) to 1.0 (formal)
    pub verbosity: f64,   // 0.0 (concise) to 1.0 (detailed)
    pub directness: f64,  // 0.0 (indirect) to 1.0 (direct)
    pub emoji_usage: f64, // 0.0 (rare) to 1.0 (frequent)
    pub response_speed: ResponseSpeed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ResponseSpeed {
    Immediate,
    Fast,
    Normal,
    Deliberate,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkStyle {
    pub focus_pattern: FocusPattern,
    pub decision_making: DecisionMakingStyle,
    pub problem_solving: ProblemSolvingStyle,
    pub collaboration_preference: CollaborationPreference,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FocusPattern {
    DeepWork,
    Multitasking,
    ContextSwitching,
    FlowState,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DecisionMakingStyle {
    Analytical,
    Intuitive,
    Collaborative,
    Decisive,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProblemSolvingStyle {
    Systematic,
    Creative,
    Experimental,
    Incremental,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CollaborationPreference {
    Independent,
    Collaborative,
    Leading,
    Supporting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningPreferences {
    pub learning_style: LearningStyle,
    pub information_density: f64, // 0.0 (sparse) to 1.0 (dense)
    pub example_preference: ExamplePreference,
    pub feedback_style: FeedbackStyle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LearningStyle {
    Visual,
    Auditory,
    Kinesthetic,
    Reading,
    Mixed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ExamplePreference {
    Minimal,
    Moderate,
    Extensive,
    RealWorld,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FeedbackStyle {
    Immediate,
    Periodic,
    Summary,
    OnDemand,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InteractionPatterns {
    pub active_hours: Vec<String>,
    pub session_duration: u32, // minutes
    pub question_frequency: f64,
    pub exploration_tendency: f64,
}

/// Personalization engine
pub struct PersonalizationEngine {
    user_profiles: HashMap<String, PersonalizationProfile>,
    adaptation_history: Vec<AdaptationEvent>,
    personalization_rules: HashMap<String, PersonalizationRule>,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
struct AdaptationEvent {
    event_id: String,
    event_type: String,
    timestamp: String,
    adaptation_delta: f64,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
struct PersonalizationRule {
    rule_id: String,
    condition: String,
    action: String,
    priority: f64,
}

impl PersonalizationEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            user_profiles: HashMap::new(),
            adaptation_history: Vec::new(),
            personalization_rules: HashMap::new(),
        };
        engine.initialize_rules();
        engine
    }

    fn initialize_rules(&mut self) {
        self.personalization_rules.insert(
            "formality-adaptation".to_string(),
            PersonalizationRule {
                rule_id: "formality-adaptation".to_string(),
                condition: "user_uses_informal_language".to_string(),
                action: "reduce_formality".to_string(),
                priority: 0.8,
            },
        );

        self.personalization_rules.insert(
            "verbosity-adaptation".to_string(),
            PersonalizationRule {
                rule_id: "verbosity-adaptation".to_string(),
                condition: "user_prefers_concise".to_string(),
                action: "reduce_verbosity".to_string(),
                priority: 0.7,
            },
        );
    }

    /// Create or update user profile
    pub fn update_profile(&mut self, profile: PersonalizationProfile) {
        self.user_profiles.insert(profile.user_id.clone(), profile);
    }

    /// Adapt response based on user profile
    pub fn adapt_response(&self, user_id: &str, content: &str) -> String {
        if let Some(profile) = self.user_profiles.get(user_id) {
            let mut adapted = content.to_string();

            // Adapt formality
            adapted = self.adapt_formality(&adapted, profile.communication_preferences.formality);

            // Adapt verbosity
            adapted = self.adapt_verbosity(&adapted, profile.communication_preferences.verbosity);

            // Adapt directness
            adapted = self.adapt_directness(&adapted, profile.communication_preferences.directness);

            // Add emojis if user prefers
            if profile.communication_preferences.emoji_usage > 0.5 {
                adapted = self.add_emojis(&adapted);
            }

            adapted
        } else {
            content.to_string()
        }
    }

    /// Adapt formality level
    fn adapt_formality(&self, content: &str, formality: f64) -> String {
        if formality < 0.3 {
            // More casual
            content
                .replace("Please", "")
                .replace("would you", "can you")
                .replace("I would suggest", "Try")
        } else if formality > 0.7 {
            // More formal
            format!("Please consider: {}", content.to_lowercase())
        } else {
            content.to_string()
        }
    }

    /// Adapt verbosity level
    fn adapt_verbosity(&self, content: &str, verbosity: f64) -> String {
        if verbosity < 0.3 {
            // More concise
            content.lines().take(3).collect::<Vec<_>>().join("\n")
        } else if verbosity > 0.7 {
            // More detailed
            format!("{}\n\nAdditional context: This suggestion is based on your preferences and current context.", content)
        } else {
            content.to_string()
        }
    }

    /// Adapt directness level
    fn adapt_directness(&self, content: &str, directness: f64) -> String {
        if directness > 0.7 {
            // More direct
            content
                .replace("I suggest", "")
                .replace("You might want to", "")
        } else if directness < 0.3 {
            // More indirect
            format!("One approach to consider: {}", content.to_lowercase())
        } else {
            content.to_string()
        }
    }

    /// Add emojis to content
    fn add_emojis(&self, content: &str) -> String {
        let emoji_map = HashMap::from([
            ("success", "✅"),
            ("error", "❌"),
            ("warning", "⚠️"),
            ("info", "ℹ️"),
            ("idea", "💡"),
            ("code", "💻"),
            ("bug", "🐛"),
            ("performance", "⚡"),
        ]);

        let mut result = content.to_string();
        for (keyword, emoji) in emoji_map {
            if result.to_lowercase().contains(keyword) {
                result = format!("{} {}", emoji, result);
            }
        }

        result
    }

    /// Learn from user interaction
    pub fn learn_from_interaction(&mut self, user_id: &str, interaction: &InteractionData) {
        let user_formality = self.analyze_user_formality(&interaction.user_message);
        let user_verbosity = self.analyze_user_verbosity(&interaction.user_message);

        if let Some(profile) = self.user_profiles.get_mut(user_id) {
            // Adapt formality based on user's language
            profile.communication_preferences.formality =
                (profile.communication_preferences.formality * 0.9) + (user_formality * 0.1);

            // Adapt verbosity based on user's message length
            profile.communication_preferences.verbosity =
                (profile.communication_preferences.verbosity * 0.9) + (user_verbosity * 0.1);

            // Increase adaptation level
            profile.adaptation_level = (profile.adaptation_level + 0.05).min(1.0);

            // Record adaptation event
            self.adaptation_history.push(AdaptationEvent {
                event_id: uuid::Uuid::new_v4().to_string(),
                event_type: "interaction_learning".to_string(),
                timestamp: chrono::Utc::now().to_rfc3339(),
                adaptation_delta: 0.05,
            });
        }
    }

    /// Analyze user's formality level
    fn analyze_user_formality(&self, message: &str) -> f64 {
        let formal_indicators = [
            "please",
            "would you",
            "could you",
            "thank you",
            "appreciate",
        ];
        let informal_indicators = ["hey", "yo", "sup", "cool", "awesome"];

        let formal_count = formal_indicators
            .iter()
            .filter(|&word| message.to_lowercase().contains(word))
            .count() as f64;
        let informal_count = informal_indicators
            .iter()
            .filter(|&word| message.to_lowercase().contains(word))
            .count() as f64;

        if formal_count + informal_count == 0.0 {
            return 0.5;
        }

        formal_count / (formal_count + informal_count)
    }

    /// Analyze user's verbosity level
    fn analyze_user_verbosity(&self, message: &str) -> f64 {
        let word_count = message.split_whitespace().count() as f64;
        (word_count / 20.0).min(1.0)
    }

    /// Predict user's preferred approach
    pub fn predict_user_preference(&self, user_id: &str, _context: &str) -> String {
        if let Some(profile) = self.user_profiles.get(user_id) {
            match profile.work_style.decision_making {
                DecisionMakingStyle::Analytical => {
                    "Based on your analytical style, here's a detailed breakdown with data and logic:".to_string()
                }
                DecisionMakingStyle::Intuitive => {
                    "Based on your intuitive style, here's the key insight:".to_string()
                }
                DecisionMakingStyle::Collaborative => {
                    "Let's explore this together - here are some options:".to_string()
                }
                DecisionMakingStyle::Decisive => {
                    "Here's the direct recommendation:".to_string()
                }
            }
        } else {
            "I'm still learning your preferences. This will become more personalized over time."
                .to_string()
        }
    }

    /// Get personalization insights
    pub fn get_personalization_insights(&self, user_id: &str) -> PersonalizationInsights {
        if let Some(profile) = self.user_profiles.get(user_id) {
            PersonalizationInsights {
                adaptation_level: profile.adaptation_level,
                communication_style_match: profile.communication_preferences.formality,
                learning_style_match: match profile.learning_preferences.learning_style {
                    LearningStyle::Visual => "Visual learner".to_string(),
                    LearningStyle::Auditory => "Auditory learner".to_string(),
                    LearningStyle::Kinesthetic => "Kinesthetic learner".to_string(),
                    LearningStyle::Reading => "Reading/writing learner".to_string(),
                    LearningStyle::Mixed => "Mixed learning style".to_string(),
                },
                total_adaptations: self.adaptation_history.len() as u32,
            }
        } else {
            PersonalizationInsights {
                adaptation_level: 0.0,
                communication_style_match: 0.5,
                learning_style_match: "Not yet determined".to_string(),
                total_adaptations: 0,
            }
        }
    }

    /// Create default profile for new user
    pub fn create_default_profile(&self, user_id: &str) -> PersonalizationProfile {
        PersonalizationProfile {
            profile_id: uuid::Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            communication_preferences: CommunicationPreferences {
                formality: 0.5,
                verbosity: 0.5,
                directness: 0.5,
                emoji_usage: 0.3,
                response_speed: ResponseSpeed::Normal,
            },
            work_style: WorkStyle {
                focus_pattern: FocusPattern::DeepWork,
                decision_making: DecisionMakingStyle::Analytical,
                problem_solving: ProblemSolvingStyle::Systematic,
                collaboration_preference: CollaborationPreference::Collaborative,
            },
            learning_preferences: LearningPreferences {
                learning_style: LearningStyle::Mixed,
                information_density: 0.5,
                example_preference: ExamplePreference::Moderate,
                feedback_style: FeedbackStyle::Periodic,
            },
            interaction_patterns: InteractionPatterns {
                active_hours: vec!["09:00-17:00".to_string()],
                session_duration: 60,
                question_frequency: 0.5,
                exploration_tendency: 0.5,
            },
            adaptation_level: 0.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct InteractionData {
    pub user_message: String,
    pub agent_response: String,
    pub context: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonalizationInsights {
    pub adaptation_level: f64,
    pub communication_style_match: f64,
    pub learning_style_match: String,
    pub total_adaptations: u32,
}

impl Default for PersonalizationEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_personalization_engine_creation() {
        let engine = PersonalizationEngine::new();
        assert!(!engine.personalization_rules.is_empty());
    }

    #[test]
    fn test_adapt_response() {
        let engine = PersonalizationEngine::new();
        let adapted = engine.adapt_response("user", "Please consider this suggestion");
        assert!(!adapted.is_empty());
    }
}
