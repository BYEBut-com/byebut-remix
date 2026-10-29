//! Knowledge Synthesizer - Convert extracted knowledge into Rust agent capabilities
//!
//! This module transforms raw knowledge from the knowledge base into:
//! - Enhanced lexicons for local_ai.rs
//! - AST rules for rule_engine.rs
//! - Rust code that can be included directly in the agents
//!
//! This is the bridge between extraction and autonomous operation.

use crate::error::{Result, SidecarError};
use crate::modules::unified_knowledge_engine::{LocalKnowledgeBase, PatternRecord};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;

/// Configuration for Knowledge Synthesizer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizerConfig {
    pub output_path: PathBuf,
    pub target_modules: Vec<String>,
}

impl Default for SynthesizerConfig {
    fn default() -> Self {
        Self {
            output_path: PathBuf::from("src/knowledge"),
            target_modules: vec![
                "local_ai".to_string(),
                "rule_engine".to_string(),
                "sentiment_analyzer".to_string(),
            ],
        }
    }
}

/// Synthesized lexicon for local_ai.rs
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizedLexicon {
    pub category: String,
    pub language: String,
    pub patterns: Vec<String>,
    pub confidence: f32,
    pub source: String,
}

/// Synthesized rule for rule_engine.rs
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesizedRule {
    pub id: String,
    pub name: String,
    pub condition_ast: String, // Rust code for condition
    pub action_code: String,   // Rust code for action
    pub priority: u32,
    pub source: String,
}

/// Synthesis result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesisResult {
    pub lexicons_generated: usize,
    pub rules_generated: usize,
    pub rust_code: String,
    pub synthesis_duration_secs: f64,
}

/// Knowledge Synthesizer
pub struct KnowledgeSynthesizer {
    config: SynthesizerConfig,
    knowledge_base: LocalKnowledgeBase,
}

impl KnowledgeSynthesizer {
    /// Create a new Knowledge Synthesizer
    pub async fn new(
        config: SynthesizerConfig,
        knowledge_base: LocalKnowledgeBase,
    ) -> Result<Self> {
        // Create output directory
        std::fs::create_dir_all(&config.output_path).map_err(SidecarError::Io)?;

        Ok(Self {
            config,
            knowledge_base,
        })
    }

    /// Synthesize all knowledge into Rust code
    pub async fn synthesize_all(&self) -> Result<SynthesisResult> {
        let start = std::time::Instant::now();
        let mut lexicons_generated = 0;
        let mut rules_generated = 0;
        let mut rust_code = String::new();

        // Synthesize lexicons for local_ai.rs
        if self.config.target_modules.contains(&"local_ai".to_string()) {
            let lexicons = self.synthesize_lexicons().await?;
            lexicons_generated = lexicons.len();

            let lexicon_code = self.generate_lexicon_rust_code(&lexicons)?;
            rust_code.push_str(&lexicon_code);
            rust_code.push_str("\n\n");
        }

        // Synthesize rules for rule_engine.rs
        if self
            .config
            .target_modules
            .contains(&"rule_engine".to_string())
        {
            let rules = self.synthesize_rules().await?;
            rules_generated = rules.len();

            let rule_code = self.generate_rule_rust_code(&rules)?;
            rust_code.push_str(&rule_code);
            rust_code.push_str("\n\n");
        }

        // Write synthesized code to file
        let output_file = self.config.output_path.join("synthesized_knowledge.rs");
        std::fs::write(&output_file, &rust_code).map_err(SidecarError::Io)?;

        let duration = start.elapsed().as_secs_f64();

        Ok(SynthesisResult {
            lexicons_generated,
            rules_generated,
            rust_code,
            synthesis_duration_secs: duration,
        })
    }

    /// Synthesize lexicons from reasoning patterns
    async fn synthesize_lexicons(&self) -> Result<Vec<SynthesizedLexicon>> {
        let mut lexicons = Vec::new();

        // Get safety reasoning patterns
        let safety_patterns = self
            .knowledge_base
            .get_patterns_by_category("safety_reasoning")
            .await?;
        let safety_lexicon =
            self.extract_lexicon_from_patterns(&safety_patterns, "safety", "es")?;
        lexicons.push(safety_lexicon);

        // Get habit reasoning patterns
        let habit_patterns = self
            .knowledge_base
            .get_patterns_by_category("habit_reasoning")
            .await?;
        let habit_lexicon = self.extract_lexicon_from_patterns(&habit_patterns, "habit", "es")?;
        lexicons.push(habit_lexicon);

        // Get emotion reasoning patterns
        let emotion_patterns = self
            .knowledge_base
            .get_patterns_by_category("emotion_reasoning")
            .await?;
        let emotion_lexicon =
            self.extract_lexicon_from_patterns(&emotion_patterns, "emotion", "es")?;
        lexicons.push(emotion_lexicon);

        Ok(lexicons)
    }

    /// Extract lexicon patterns from reasoning records
    fn extract_lexicon_from_patterns(
        &self,
        patterns: &[PatternRecord],
        category: &str,
        language: &str,
    ) -> Result<SynthesizedLexicon> {
        let mut extracted_patterns = HashSet::new();

        for pattern in patterns {
            // Extract key phrases from the response
            let phrases = self.extract_key_phrases(&pattern.response);
            for phrase in phrases {
                extracted_patterns.insert(phrase);
            }
        }

        Ok(SynthesizedLexicon {
            category: category.to_string(),
            language: language.to_string(),
            patterns: extracted_patterns.into_iter().collect(),
            confidence: 0.85,
            source: "synthesized".to_string(),
        })
    }

    /// Extract key phrases from text
    fn extract_key_phrases(&self, text: &str) -> Vec<String> {
        let mut phrases = Vec::new();

        // Simple phrase extraction: look for sentences with keywords
        let keywords = vec![
            "detectar",
            "identificar",
            "analizar",
            "evaluar",
            "reconocer",
            "patrón",
            "señal",
            "indicador",
            "síntoma",
            "comportamiento",
            "riesgo",
            "peligro",
            "amenaza",
            "preocupación",
            "alerta",
        ];

        for sentence in text.split('.') {
            let sentence = sentence.trim();
            if sentence.len() > 10 && sentence.len() < 100 {
                for keyword in &keywords {
                    if sentence.to_lowercase().contains(keyword) {
                        phrases.push(sentence.to_string());
                        break;
                    }
                }
            }
        }

        phrases
    }

    /// Synthesize rules from reasoning patterns
    async fn synthesize_rules(&self) -> Result<Vec<SynthesizedRule>> {
        let mut rules = Vec::new();

        // Get rule reasoning patterns
        let rule_patterns = self
            .knowledge_base
            .get_patterns_by_category("rule_reasoning")
            .await?;

        for (idx, pattern) in rule_patterns.iter().enumerate() {
            let rule = self.extract_rule_from_pattern(pattern, idx)?;
            rules.push(rule);
        }

        Ok(rules)
    }

    /// Extract rule from pattern
    fn extract_rule_from_pattern(
        &self,
        pattern: &PatternRecord,
        idx: usize,
    ) -> Result<SynthesizedRule> {
        // Generate condition AST from reasoning
        let condition_ast = self.generate_condition_ast(&pattern.response)?;

        // Generate action code from reasoning
        let action_code = self.generate_action_code(&pattern.response)?;

        Ok(SynthesizedRule {
            id: format!("synthesized-rule-{}", idx),
            name: format!("Rule from pattern {}", pattern.id),
            condition_ast,
            action_code,
            priority: 50,
            source: pattern.id.clone(),
        })
    }

    /// Generate condition AST from reasoning text
    fn generate_condition_ast(&self, reasoning: &str) -> Result<String> {
        // Simple heuristic: convert reasoning to condition
        let lower = reasoning.to_lowercase();

        if lower.contains("screen time") || lower.contains("tiempo de pantalla") {
            Ok(r#"ConditionExpr::And(vec![
                ConditionExpr::Predicate {
                    field: RuleField::ScreenTimeMinutesToday,
                    operator: RuleOperator::GreaterThan,
                    value: RuleValue::Number(120.0),
                },
            ])"#
            .to_string())
        } else if lower.contains("risk") || lower.contains("riesgo") {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::AiRiskSeverity,
                operator: RuleOperator::GreaterThanOrEqual,
                value: RuleValue::Number(3.0),
            }"#
            .to_string())
        } else if lower.contains("habit") || lower.contains("hábito") {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::HabitStreakDays,
                operator: RuleOperator::LessThan,
                value: RuleValue::Number(3.0),
            }"#
            .to_string())
        } else {
            Ok(r#"ConditionExpr::Predicate {
                field: RuleField::CurrentHour,
                operator: RuleOperator::GreaterThan,
                value: RuleValue::Number(22.0),
            }"#
            .to_string())
        }
    }

    /// Generate action code from reasoning text
    fn generate_action_code(&self, reasoning: &str) -> Result<String> {
        let lower = reasoning.to_lowercase();

        if lower.contains("notify") || lower.contains("notificar") {
            Ok(r#"RuleAction::NotifyParent {
                title: "Alerta generada".to_string(),
                message: "Se detectó un patrón que requiere atención".to_string(),
                severity: "Medium".to_string(),
            }"#
            .to_string())
        } else if lower.contains("block") || lower.contains("bloquear") {
            Ok(r#"RuleAction::BlockCategory {
                category: "SocialMedia".to_string(),
                duration_minutes: 30,
            }"#
            .to_string())
        } else if lower.contains("nudge") || lower.contains("recordar") {
            Ok(r#"RuleAction::SendChildNudge {
                message: "Es hora de tomar un descanso".to_string(),
            }"#
            .to_string())
        } else {
            Ok(r#"RuleAction::LogInsight"#.to_string())
        }
    }

    /// Generate Rust code for lexicons
    fn generate_lexicon_rust_code(&self, lexicons: &[SynthesizedLexicon]) -> Result<String> {
        let mut code = String::new();

        code.push_str("// Auto-generated lexicons from knowledge synthesis\n");
        code.push_str("// DO NOT EDIT MANUALLY - Regenerate with knowledge synthesizer\n\n");

        for lexicon in lexicons {
            code.push_str(&format!(
                "// {} lexicon for {}\n",
                lexicon.category, lexicon.language
            ));
            code.push_str("pub fn get_");
            code.push_str(&lexicon.category.replace(" ", "_"));
            code.push_str("_lexicon() -> HashSet<&'static str> {\n");
            code.push_str("    let mut lexicon = HashSet::new();\n");

            for pattern in &lexicon.patterns {
                code.push_str(&format!(
                    "    lexicon.insert(\"{}\");\n",
                    pattern.replace('"', "\\\"")
                ));
            }

            code.push_str("    lexicon\n");
            code.push_str("}\n\n");
        }

        Ok(code)
    }

    /// Generate Rust code for rules
    fn generate_rule_rust_code(&self, rules: &[SynthesizedRule]) -> Result<String> {
        let mut code = String::new();

        code.push_str("// Auto-generated rules from knowledge synthesis\n");
        code.push_str("// DO NOT EDIT MANUALLY - Regenerate with knowledge synthesizer\n\n");

        code.push_str("pub fn get_synthesized_rules() -> Vec<AutomationRule> {\n");
        code.push_str("    vec![\n");

        for rule in rules {
            code.push_str("        AutomationRule {\n");
            code.push_str(&format!("            id: \"{}\".to_string(),\n", rule.id));
            code.push_str(&format!(
                "            name: \"{}\".to_string(),\n",
                rule.name
            ));
            code.push_str("            enabled: true,\n");
            code.push_str(&format!("            condition: {},\n", rule.condition_ast));
            code.push_str(&format!("            action: {},\n", rule.action_code));
            code.push_str("            cooldown_seconds: 300,\n");
            code.push_str("        }},\n");
        }

        code.push_str("    ]\n");
        code.push_str("}\n");

        Ok(code)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::unified_knowledge_engine::{KnowledgeBaseConfig, LocalKnowledgeBase};
    use std::path::PathBuf;

    #[tokio::test]
    async fn test_key_phrase_extraction() {
        let config = SynthesizerConfig::default();
        let kb_config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let kb = LocalKnowledgeBase::new(kb_config).await.unwrap();
        let synthesizer = KnowledgeSynthesizer::new(config, kb).await.unwrap();
        let text = "Es importante detectar patrones de riesgo en el comportamiento del niño. Identificar señales de alerta temprano.";
        let phrases = synthesizer.extract_key_phrases(text);

        assert!(!phrases.is_empty());
        assert!(phrases
            .iter()
            .any(|p| p.contains("detectar") || p.contains("riesgo")));
    }

    #[tokio::test]
    async fn test_condition_ast_generation() {
        let config = SynthesizerConfig::default();
        let kb_config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let kb = LocalKnowledgeBase::new(kb_config).await.unwrap();
        let synthesizer = KnowledgeSynthesizer::new(config, kb).await.unwrap();
        let reasoning = "Si el tiempo de pantalla excede 120 minutos, debemos intervenir";
        let ast = synthesizer.generate_condition_ast(reasoning).unwrap();

        assert!(ast.contains("ScreenTimeMinutesToday"));
        assert!(ast.contains("GreaterThan"));
    }

    #[tokio::test]
    async fn test_action_code_generation() {
        let config = SynthesizerConfig::default();
        let kb_config = KnowledgeBaseConfig {
            db_path: PathBuf::from(":memory:"),
            ..Default::default()
        };
        let kb = LocalKnowledgeBase::new(kb_config).await.unwrap();
        let synthesizer = KnowledgeSynthesizer::new(config, kb).await.unwrap();
        let reasoning = "Debemos notificar a los padres sobre esta situación";
        let action = synthesizer.generate_action_code(reasoning).unwrap();

        assert!(action.contains("NotifyParent"));
    }
}
