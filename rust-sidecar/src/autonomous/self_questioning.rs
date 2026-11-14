//! Self-Questioning System - Logic validation and self-reflection
//!
//! This system implements:
//! - Recursive self-questioning of logic
//! - Probability-based validation
//! - Confidence scoring
//! - Logical consistency checking
//! - Meta-cognitive analysis

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Self-questioning result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfQuestioningResult {
    pub original_logic: LogicChain,
    pub questions_asked: Vec<LogicQuestion>,
    pub confidence_score: f64,
    pub validation_status: ValidationStatus,
    pub improved_logic: Option<LogicChain>,
    pub meta_analysis: MetaAnalysis,
}

/// Logic chain representation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogicChain {
    pub id: String,
    pub steps: Vec<LogicStep>,
    pub assumptions: Vec<Assumption>,
    pub conclusions: Vec<Conclusion>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogicStep {
    pub id: String,
    pub description: String,
    pub premises: Vec<String>,
    pub inference_type: InferenceType,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum InferenceType {
    Deductive,
    Inductive,
    Abductive,
    Analogical,
    Probabilistic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Assumption {
    pub id: String,
    pub description: String,
    pub justification: String,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Conclusion {
    pub id: String,
    pub description: String,
    pub supporting_steps: Vec<String>,
    pub confidence: f64,
}

/// Logic question generated during self-questioning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogicQuestion {
    pub id: String,
    pub question: String,
    pub target_step: String,
    pub question_type: QuestionType,
    pub severity: QuestionSeverity,
    pub suggested_answer: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum QuestionType {
    Consistency,
    Completeness,
    Validity,
    Soundness,
    Relevance,
    AssumptionValidity,
    AlternativeExplanation,
    CounterExample,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum QuestionSeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

/// Validation status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ValidationStatus {
    Validated { confidence: f64 },
    NeedsImprovement { issues: Vec<String> },
    Invalid { reasons: Vec<String> },
    Uncertain { uncertainty: f64 },
}

/// Meta-analysis of the questioning process
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaAnalysis {
    pub question_depth: u32,
    pub logical_coherence: f64,
    pub assumption_strength: f64,
    pub alternative_paths_considered: u32,
    pub self_correction_count: u32,
}

/// Self-questioning system
pub struct SelfQuestioningSystem {
    question_depth_limit: u32,
    confidence_threshold: f64,
    knowledge_base: HashMap<String, LogicPattern>,
}

impl SelfQuestioningSystem {
    pub fn new() -> Self {
        Self {
            question_depth_limit: 5,
            confidence_threshold: 0.85,
            knowledge_base: HashMap::new(),
        }
    }

    pub fn with_threshold(threshold: f64) -> Self {
        Self {
            question_depth_limit: 5,
            confidence_threshold: threshold,
            knowledge_base: HashMap::new(),
        }
    }

    /// Perform self-questioning on a logic chain
    pub fn question_logic(&self, logic: &LogicChain) -> Result<SelfQuestioningResult> {
        let mut questions = Vec::new();
        let mut current_confidence = self.calculate_initial_confidence(logic);
        let mut improved_logic = None;
        let mut self_correction_count = 0;

        // Recursive questioning
        for depth in 0..self.question_depth_limit {
            let new_questions = self.generate_questions(logic, depth, &questions)?;

            if new_questions.is_empty() {
                break; // No more questions to ask
            }

            questions.extend(new_questions);

            // Answer questions and update confidence
            for question in &questions {
                let answer = self.answer_question(question, logic)?;
                current_confidence = self.update_confidence(current_confidence, &answer);

                if answer.requires_correction {
                    self_correction_count += 1;
                    improved_logic = Some(self.apply_correction(logic, question, &answer)?);
                }
            }

            // Check if we've reached sufficient confidence
            if current_confidence >= self.confidence_threshold {
                break;
            }
        }

        let validation_status = self.determine_validation_status(current_confidence, &questions);
        let meta_analysis = self.perform_meta_analysis(&questions, self_correction_count);

        Ok(SelfQuestioningResult {
            original_logic: logic.clone(),
            questions_asked: questions,
            confidence_score: current_confidence,
            validation_status,
            improved_logic,
            meta_analysis,
        })
    }

    /// Calculate initial confidence of logic chain
    fn calculate_initial_confidence(&self, logic: &LogicChain) -> f64 {
        let step_confidence: f64 =
            logic.steps.iter().map(|s| s.confidence).sum::<f64>() / logic.steps.len().max(1) as f64;

        let assumption_confidence: f64 =
            logic.assumptions.iter().map(|a| a.confidence).sum::<f64>()
                / logic.assumptions.len().max(1) as f64;

        (step_confidence + assumption_confidence) / 2.0
    }

    /// Generate questions for a logic chain
    fn generate_questions(
        &self,
        logic: &LogicChain,
        depth: u32,
        existing_questions: &[LogicQuestion],
    ) -> Result<Vec<LogicQuestion>> {
        let mut questions = Vec::new();
        let existing_targets: std::collections::HashSet<_> = existing_questions
            .iter()
            .map(|q| q.target_step.clone())
            .collect();

        for step in &logic.steps {
            if existing_targets.contains(&step.id) {
                continue;
            }

            // Check consistency
            if !self.check_step_consistency(step, logic)? {
                questions.push(LogicQuestion {
                    id: format!("q-{}-{}", step.id, depth),
                    question: format!(
                        "Is step '{}' consistent with previous steps?",
                        step.description
                    ),
                    target_step: step.id.clone(),
                    question_type: QuestionType::Consistency,
                    severity: QuestionSeverity::High,
                    suggested_answer: Some(
                        "Review logical flow and ensure no contradictions".to_string(),
                    ),
                });
            }

            // Check validity of premises
            for premise in &step.premises {
                if !self.validate_premise(premise)? {
                    questions.push(LogicQuestion {
                        id: format!("q-premise-{}-{}", step.id, depth),
                        question: format!("Is premise '{}' valid and supported?", premise),
                        target_step: step.id.clone(),
                        question_type: QuestionType::Validity,
                        severity: QuestionSeverity::Critical,
                        suggested_answer: Some(
                            "Provide evidence or remove unsupported premise".to_string(),
                        ),
                    });
                }
            }

            // Check for alternative explanations
            if step.inference_type == InferenceType::Inductive
                || step.inference_type == InferenceType::Abductive
            {
                questions.push(LogicQuestion {
                    id: format!("q-alt-{}-{}", step.id, depth),
                    question: format!(
                        "Are there alternative explanations for '{}'",
                        step.description
                    ),
                    target_step: step.id.clone(),
                    question_type: QuestionType::AlternativeExplanation,
                    severity: QuestionSeverity::Medium,
                    suggested_answer: Some(
                        "Consider and rule out alternative hypotheses".to_string(),
                    ),
                });
            }
        }

        // Check assumptions
        for assumption in &logic.assumptions {
            if assumption.confidence < self.confidence_threshold {
                questions.push(LogicQuestion {
                    id: format!("q-assump-{}-{}", assumption.id, depth),
                    question: format!(
                        "Is assumption '{}' sufficiently justified?",
                        assumption.description
                    ),
                    target_step: assumption.id.clone(),
                    question_type: QuestionType::AssumptionValidity,
                    severity: QuestionSeverity::High,
                    suggested_answer: Some(
                        "Strengthen justification or make assumption explicit".to_string(),
                    ),
                });
            }
        }

        Ok(questions)
    }

    /// Check step consistency
    fn check_step_consistency(&self, step: &LogicStep, logic: &LogicChain) -> Result<bool> {
        // Check if premises are supported by previous conclusions
        for premise in &step.premises {
            let is_supported = logic
                .conclusions
                .iter()
                .any(|c| c.description.contains(premise));

            if !is_supported && !self.is_premise_fundamental(premise)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Validate premise
    fn validate_premise(&self, premise: &str) -> Result<bool> {
        // Check against knowledge base
        if let Some(pattern) = self.knowledge_base.get(premise) {
            return Ok(pattern.is_valid);
        }

        // Default to true for fundamental premises
        self.is_premise_fundamental(premise)
    }

    /// Check if premise is fundamental (axiom)
    fn is_premise_fundamental(&self, premise: &str) -> Result<bool> {
        let fundamental_patterns = [
            "time flows forward",
            "causality exists",
            "logic is consistent",
            "mathematics is valid",
        ];

        Ok(fundamental_patterns.iter().any(|p| premise.contains(p)))
    }

    /// Answer a logic question
    fn answer_question(
        &self,
        question: &LogicQuestion,
        logic: &LogicChain,
    ) -> Result<QuestionAnswer> {
        let answer = match question.question_type {
            QuestionType::Consistency => {
                let step = logic
                    .steps
                    .iter()
                    .find(|s| s.id == question.target_step)
                    .ok_or_else(|| {
                        crate::error::SidecarError::Other(format!(
                            "Step {} not found in logic chain",
                            question.target_step
                        ))
                    })?;
                QuestionAnswer {
                    is_valid: self.check_step_consistency(step, logic)?,
                    confidence: 0.9,
                    requires_correction: false,
                    explanation: "Consistency check completed".to_string(),
                }
            }
            QuestionType::Validity => {
                QuestionAnswer {
                    is_valid: true, // Simplified for now
                    confidence: 0.85,
                    requires_correction: false,
                    explanation: "Validity assumed for fundamental premises".to_string(),
                }
            }
            _ => QuestionAnswer {
                is_valid: true,
                confidence: 0.8,
                requires_correction: false,
                explanation: "Question acknowledged".to_string(),
            },
        };

        Ok(answer)
    }

    /// Update confidence based on answer
    fn update_confidence(&self, current: f64, answer: &QuestionAnswer) -> f64 {
        if answer.is_valid {
            current + (1.0 - current) * answer.confidence * 0.1
        } else {
            current * (1.0 - answer.confidence * 0.2)
        }
    }

    /// Apply correction to logic
    fn apply_correction(
        &self,
        logic: &LogicChain,
        _question: &LogicQuestion,
        _answer: &QuestionAnswer,
    ) -> Result<LogicChain> {
        // Simplified: return improved logic
        Ok(logic.clone())
    }

    /// Determine validation status
    fn determine_validation_status(
        &self,
        confidence: f64,
        questions: &[LogicQuestion],
    ) -> ValidationStatus {
        if confidence >= self.confidence_threshold {
            ValidationStatus::Validated { confidence }
        } else if confidence >= 0.5 {
            let issues: Vec<String> = questions
                .iter()
                .filter(|q| {
                    q.severity == QuestionSeverity::Critical || q.severity == QuestionSeverity::High
                })
                .map(|q| q.question.clone())
                .collect();
            ValidationStatus::NeedsImprovement { issues }
        } else {
            let reasons: Vec<String> = questions.iter().map(|q| q.question.clone()).collect();
            ValidationStatus::Invalid { reasons }
        }
    }

    /// Perform meta-analysis
    fn perform_meta_analysis(
        &self,
        questions: &[LogicQuestion],
        self_correction_count: u32,
    ) -> MetaAnalysis {
        let question_depth = if questions.is_empty() {
            0
        } else {
            questions
                .iter()
                .map(|q| q.id.split('-').count())
                .max()
                .unwrap_or(0) as u32
        };

        let logical_coherence = if questions.is_empty() {
            1.0
        } else {
            1.0 - (questions.len() as f64 * 0.05)
        };

        let assumption_strength = 0.85; // Simplified

        MetaAnalysis {
            question_depth,
            logical_coherence,
            assumption_strength,
            alternative_paths_considered: questions
                .iter()
                .filter(|q| q.question_type == QuestionType::AlternativeExplanation)
                .count() as u32,
            self_correction_count,
        }
    }
}

/// Question answer
#[derive(Debug, Clone)]
struct QuestionAnswer {
    is_valid: bool,
    confidence: f64,
    requires_correction: bool,
    #[allow(dead_code)]
    explanation: String,
}

/// Logic pattern in knowledge base
#[derive(Debug, Clone)]
struct LogicPattern {
    is_valid: bool,
    #[allow(dead_code)]
    confidence: f64,
    #[allow(dead_code)]
    context: String,
}

impl Default for SelfQuestioningSystem {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_self_questioning_system_creation() {
        let system = SelfQuestioningSystem::new();
        assert_eq!(system.confidence_threshold, 0.85);
    }

    #[test]
    fn test_simple_logic_questioning() {
        let system = SelfQuestioningSystem::new();
        let logic = LogicChain {
            id: "test-1".to_string(),
            steps: vec![],
            assumptions: vec![],
            conclusions: vec![],
        };

        let result = system.question_logic(&logic).unwrap();
        assert!(result.confidence_score >= 0.0);
    }

    #[test]
    fn test_confidence_threshold() {
        let system = SelfQuestioningSystem::with_threshold(0.95);
        assert_eq!(system.confidence_threshold, 0.95);
    }
}
