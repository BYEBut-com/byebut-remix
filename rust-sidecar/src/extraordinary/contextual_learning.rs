//! Contextual Learning - Deep learning of user patterns and style
//!
//! This system implements:
//! - Learning user communication patterns
//! - Understanding user intuition and preferences
//! - Adapting to user's unique style
//! - Context-aware responses
//! - Personalized assistance

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// User profile
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserProfile {
    pub user_id: String,
    pub communication_style: CommunicationStyle,
    pub preferences: UserPreferences,
    pub expertise_areas: Vec<ExpertiseArea>,
    pub learning_patterns: LearningPatterns,
    pub interaction_history: InteractionHistory,
}

/// Communication style
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunicationStyle {
    pub formality_level: f64,  // 0.0 (informal) to 1.0 (formal)
    pub verbosity_level: f64,  // 0.0 (concise) to 1.0 (detailed)
    pub directness_level: f64, // 0.0 (indirect) to 1.0 (direct)
    pub emoji_usage: f64,      // 0.0 (rare) to 1.0 (frequent)
    pub language_patterns: Vec<String>,
}

/// User preferences
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPreferences {
    pub code_style_preferences: CodeStylePreferences,
    pub workflow_preferences: WorkflowPreferences,
    pub learning_preferences: LearningPreferences,
    pub collaboration_preferences: CollaborationPreferences,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeStylePreferences {
    pub naming_convention: String,
    pub comment_style: String,
    pub error_handling_preference: String,
    pub testing_approach: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkflowPreferences {
    pub preferred_editor: String,
    pub work_sessions: Vec<WorkSession>,
    pub break_patterns: Vec<String>,
    pub productivity_hours: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkSession {
    pub start_time: String,
    pub duration_hours: f64,
    pub focus_areas: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningPreferences {
    pub learning_style: String, // visual, auditory, kinesthetic, etc.
    pub preferred_explanation_depth: f64,
    pub question_frequency: f64,
    pub feedback_preference: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollaborationPreferences {
    pub communication_channels: Vec<String>,
    pub code_review_style: String,
    pub meeting_preferences: String,
    pub documentation_style: String,
}

/// Expertise area
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpertiseArea {
    pub area: String,
    pub proficiency_level: f64, // 0.0 to 1.0
    pub years_experience: f64,
    pub recent_activity: f64, // 0.0 to 1.0
}

/// Learning patterns
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningPatterns {
    pub problem_solving_approach: String,
    pub debugging_style: String,
    pub research_method: String,
    pub decision_making_process: String,
}

/// Interaction history
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InteractionHistory {
    pub total_interactions: u32,
    pub successful_predictions: u32,
    pub user_satisfaction_score: f64,
    pub recent_contexts: Vec<String>,
}

/// Contextual learning system
pub struct ContextualLearning {
    user_profile: Option<UserProfile>,
    interaction_contexts: HashMap<String, InteractionContext>,
    adaptation_level: f64,
    learning_accumulator: f64,
}

#[derive(Debug, Clone)]
pub struct InteractionContext {
    pub context_id: String,
    pub situation: String,
    pub user_response: String,
    pub agent_response: String,
    pub effectiveness: f64,
}

impl ContextualLearning {
    pub fn new() -> Self {
        Self {
            user_profile: None,
            interaction_contexts: HashMap::new(),
            adaptation_level: 0.5,
            learning_accumulator: 0.0,
        }
    }

    /// Learn from user interaction
    pub fn learn_from_interaction(&mut self, interaction: &InteractionContext) -> Result<()> {
        self.interaction_contexts
            .insert(interaction.context_id.clone(), interaction.clone());

        // Update learning accumulator
        self.learning_accumulator += interaction.effectiveness * 0.1;

        // Adapt response style based on user's communication
        self.adapt_communication_style(interaction)?;

        Ok(())
    }

    /// Adapt communication style to user
    fn adapt_communication_style(&mut self, interaction: &InteractionContext) -> Result<()> {
        // Analyze user's communication style before mutable borrow
        let user_formality = self.analyze_formality(&interaction.user_response);
        let user_verbosity = self.analyze_verbosity(&interaction.user_response);
        let user_directness = self.analyze_directness(&interaction.user_response);

        if let Some(profile) = &mut self.user_profile {
            // Gradually adapt to user's style
            profile.communication_style.formality_level =
                (profile.communication_style.formality_level * 0.9) + (user_formality * 0.1);
            profile.communication_style.verbosity_level =
                (profile.communication_style.verbosity_level * 0.9) + (user_verbosity * 0.1);
            profile.communication_style.directness_level =
                (profile.communication_style.directness_level * 0.9) + (user_directness * 0.1);
        }

        Ok(())
    }

    /// Analyze formality level
    fn analyze_formality(&self, text: &str) -> f64 {
        let formal_indicators = ["please", "would you", "could you", "thank you"];
        let informal_indicators = ["hey", "yo", "sup", "cool"];

        let formal_count = formal_indicators
            .iter()
            .filter(|&word| text.to_lowercase().contains(word))
            .count() as f64;
        let informal_count = informal_indicators
            .iter()
            .filter(|&word| text.to_lowercase().contains(word))
            .count() as f64;

        if formal_count + informal_count == 0.0 {
            return 0.5; // Neutral
        }

        formal_count / (formal_count + informal_count)
    }

    /// Analyze verbosity level
    fn analyze_verbosity(&self, text: &str) -> f64 {
        let word_count = text.split_whitespace().count() as f64;
        let sentence_length = word_count / (text.matches('.').count().max(1) as f64);

        (sentence_length / 20.0).min(1.0)
    }

    /// Analyze directness level
    fn analyze_directness(&self, text: &str) -> f64 {
        let direct_indicators = ["do this", "fix", "change", "implement"];
        let indirect_indicators = ["maybe", "could", "might", "perhaps"];

        let direct_count = direct_indicators
            .iter()
            .filter(|&word| text.to_lowercase().contains(word))
            .count() as f64;
        let indirect_count = indirect_indicators
            .iter()
            .filter(|&word| text.to_lowercase().contains(word))
            .count() as f64;

        if direct_count + indirect_count == 0.0 {
            return 0.5; // Neutral
        }

        direct_count / (direct_count + indirect_count)
    }

    /// Generate personalized response
    pub fn generate_personalized_response(&self, content: &str, context: &str) -> String {
        if let Some(profile) = &self.user_profile {
            let style = &profile.communication_style;

            // Adapt based on user's style
            let mut response = content.to_string();

            // Adjust formality
            if style.formality_level < 0.3 {
                response = response
                    .replace("Please", "")
                    .replace("would you", "can you");
            } else if style.formality_level > 0.7 {
                response = format!("Please {}", response);
            }

            // Adjust verbosity
            if style.verbosity_level < 0.3 {
                response = self.concise_response(&response);
            } else if style.verbosity_level > 0.7 {
                response = self.detailed_response(&response, context);
            }

            // Adjust directness
            if style.directness_level > 0.7 {
                response = self.make_direct(&response);
            } else if style.directness_level < 0.3 {
                response = self.make_polite(&response);
            }

            response
        } else {
            content.to_string()
        }
    }

    /// Make response more concise
    fn concise_response(&self, response: &str) -> String {
        response.lines().take(3).collect::<Vec<_>>().join("\n")
    }

    /// Make response more detailed
    fn detailed_response(&self, response: &str, context: &str) -> String {
        format!("{}\n\nContext: {}\n\nThis suggestion is based on your current workflow and preferences.", response, context)
    }

    /// Make response more direct
    fn make_direct(&self, response: &str) -> String {
        response
            .replace("I suggest", "")
            .replace("You might want to", "")
    }

    /// Make response more polite
    fn make_polite(&self, response: &str) -> String {
        format!("I would suggest that {}", response.to_lowercase())
    }

    /// Predict user's next need based on context
    pub fn predict_user_need(&self, context: &str) -> String {
        if let Some(profile) = &self.user_profile {
            match context {
                "debugging" => {
                    if profile.learning_patterns.debugging_style == "systematic" {
                        "You might want to add systematic logging and breakpoints".to_string()
                    } else {
                        "You might prefer to use print statements and quick fixes".to_string()
                    }
                }
                "development" => {
                    if profile.preferences.code_style_preferences.testing_approach == "tdd" {
                        "I suggest writing tests first before implementing".to_string()
                    } else {
                        "You might want to implement first and test later".to_string()
                    }
                }
                _ => "Based on your patterns, I suggest continuing with your current approach"
                    .to_string(),
            }
        } else {
            "I'm still learning your patterns. Continue working and I'll adapt to your style."
                .to_string()
        }
    }

    /// Create or update user profile
    pub fn update_user_profile(&mut self, profile: UserProfile) {
        self.user_profile = Some(profile);
    }

    /// Get current adaptation level
    pub fn get_adaptation_level(&self) -> f64 {
        self.adaptation_level
    }

    /// Increase adaptation level
    pub fn increase_adaptation(&mut self) {
        self.adaptation_level = (self.adaptation_level + 0.05).min(1.0);
    }

    /// Get learning insights
    pub fn get_learning_insights(&self) -> LearningInsights {
        LearningInsights {
            total_learned_interactions: self.interaction_contexts.len() as u32,
            adaptation_level: self.adaptation_level,
            learning_accumulator: self.learning_accumulator,
            communication_style_match: self
                .user_profile
                .as_ref()
                .map(|p| p.communication_style.formality_level)
                .unwrap_or(0.5),
        }
    }
}

/// Learning insights
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningInsights {
    pub total_learned_interactions: u32,
    pub adaptation_level: f64,
    pub learning_accumulator: f64,
    pub communication_style_match: f64,
}

impl Default for ContextualLearning {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_contextual_learning_creation() {
        let learning = ContextualLearning::new();
        assert!(learning.user_profile.is_none());
    }

    #[test]
    fn test_formality_analysis() {
        let learning = ContextualLearning::new();
        let formal = "Please could you help me with this?";
        let informal = "hey can you fix this?";

        let formal_score = learning.analyze_formality(formal);
        let informal_score = learning.analyze_formality(informal);

        assert!(formal_score > informal_score);
    }
}
