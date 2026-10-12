//! Goal Validator - Validación de código generado contra goal del usuario
//!
//! Este módulo valida que el código generado realmente cumpla con el goal
//! usando el LLM para evaluar semánticamente el resultado.
//!
//! Funcionalidades:
//! - Validación semántica de código contra goal
//! - Scoring de cumplimiento (0-100)
//! - Reasoning de por qué cumple o no
//! - Timeout y fallback heurístico

use crate::modules::code_generator::CodeGenerator;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// Resultado de validación de goal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoalValidationResult {
    pub fulfills_goal: bool,
    pub reasoning: String,
    pub score: f64, // 0-100
}

/// Validador de goals
pub struct GoalValidator {
    code_generator: Arc<CodeGenerator>,
}

impl GoalValidator {
    pub fn new(code_generator: Arc<CodeGenerator>) -> Self {
        Self { code_generator }
    }

    /// Validar que el código generado cumpla con el goal
    pub async fn validate_code_against_goal(&self, code: &str, goal: &str) -> GoalValidationResult {
        let prompt = format!(
            "GOAL: {}\n\nGENERATED CODE:\n{}\n\nDoes this code fulfill the goal? \
            Respond with JSON containing 'fulfills_goal' (bool), 'reasoning' (string), and 'score' (0-100).",
            goal, code
        );

        tracing::info!("[GoalValidator] Validating code against goal: {}", goal);

        // Usar CodeGenerator internamente para validar
        match self
            .code_generator
            .generate(
                &prompt,
                Some("json"), // Esperar respuesta JSON
                Some("Goal validation mode"),
                Some(512),
            )
            .await
        {
            Ok(result) => {
                // Intentar parsear JSON
                if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&result.code) {
                    GoalValidationResult {
                        fulfills_goal: parsed["fulfills_goal"].as_bool().unwrap_or(false),
                        reasoning: parsed["reasoning"]
                            .as_str()
                            .unwrap_or("No reasoning provided")
                            .to_string(),
                        score: parsed["score"].as_f64().unwrap_or(0.0),
                    }
                } else {
                    // Fallback heurístico si JSON falla
                    tracing::warn!(
                        "[GoalValidator] Failed to parse JSON response, using heuristic"
                    );
                    self.heuristic_validation(code, goal)
                }
            }
            Err(e) => {
                tracing::warn!(
                    "[GoalValidator] LLM validation failed: {}, using heuristic",
                    e
                );
                self.heuristic_validation(code, goal)
            }
        }
    }

    /// Validación heurística de fallback
    fn heuristic_validation(&self, code: &str, goal: &str) -> GoalValidationResult {
        let goal_lower = goal.to_lowercase();
        let code_lower = code.to_lowercase();

        // Keywords del goal
        let goal_keywords: Vec<&str> = goal_lower
            .split_whitespace()
            .filter(|keyword| !matches!(*keyword, "a" | "an" | "the" | "to" | "of" | "for"))
            .collect();

        // Contar matches
        let matches = goal_keywords
            .iter()
            .filter(|kw| code_lower.contains(*kw))
            .count();

        let score = if goal_keywords.is_empty() {
            0.0
        } else {
            (matches as f64 / goal_keywords.len() as f64) * 100.0
        };

        let fulfills_goal = score >= 50.0;
        let reasoning = if fulfills_goal {
            format!(
                "Heuristic validation: {}% keyword match ({}/{} keywords)",
                score as u32,
                matches,
                goal_keywords.len()
            )
        } else {
            format!(
                "Heuristic validation: {}% keyword match ({}/{} keywords) - insufficient",
                score as u32,
                matches,
                goal_keywords.len()
            )
        };

        GoalValidationResult {
            fulfills_goal,
            reasoning,
            score,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::llm_integration::{AdvancedLLMClient, LLMConfig, LLMProvider};

    #[test]
    fn test_heuristic_validation() {
        let config = LLMConfig {
            provider: LLMProvider::Groq,
            api_key: "test_key".to_string(),
            model: "llama3-8b-8192".to_string(),
            ..Default::default()
        };
        let llm_client = Arc::new(AdvancedLLMClient::new(config));
        let code_generator = Arc::new(CodeGenerator::new(llm_client));
        let validator = GoalValidator::new(code_generator);

        let code = "function createUser() { return user; }";
        let goal = "Create a user function";

        let result = validator.heuristic_validation(code, goal);

        assert!(result.fulfills_goal);
        assert!(result.score > 50.0);
    }

    #[test]
    fn test_heuristic_validation_fail() {
        let config = LLMConfig {
            provider: LLMProvider::Groq,
            api_key: "test_key".to_string(),
            model: "llama3-8b-8192".to_string(),
            ..Default::default()
        };
        let llm_client = Arc::new(AdvancedLLMClient::new(config));
        let code_generator = Arc::new(CodeGenerator::new(llm_client));
        let validator = GoalValidator::new(code_generator);

        let code = "function deleteDatabase() { return deleted; }";
        let goal = "Create a user function";

        let result = validator.heuristic_validation(code, goal);

        assert!(!result.fulfills_goal);
        assert!(result.score < 50.0);
    }
}
