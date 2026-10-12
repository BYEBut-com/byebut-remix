//! Creativity Engine - Generate innovative and creative solutions
//!
//! This system implements:
//! - Creative problem solving
use crate::error::Result;
/// - Innovative solution generation
/// - Lateral thinking approaches
/// - Idea combination and synthesis
/// - Creative constraint handling
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Creative solution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreativeSolution {
    pub solution_id: String,
    pub problem: String,
    pub solution: String,
    pub creativity_score: f64,
    pub feasibility_score: f64,
    pub innovation_level: InnovationLevel,
    pub approach: CreativeApproach,
    pub alternatives: Vec<AlternativeSolution>,
    pub implementation_ideas: Vec<ImplementationIdea>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum InnovationLevel {
    Incremental,
    Evolutionary,
    Revolutionary,
    Disruptive,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CreativeApproach {
    LateralThinking,
    AnalogicalReasoning,
    ConstraintRelaxation,
    ReverseEngineering,
    CrossPollination,
    FirstPrinciples,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlternativeSolution {
    pub solution_id: String,
    pub description: String,
    pub pros: Vec<String>,
    pub cons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImplementationIdea {
    pub idea_id: String,
    pub description: String,
    pub complexity: Complexity,
    pub potential_impact: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Complexity {
    Trivial,
    Simple,
    Moderate,
    Complex,
    VeryComplex,
}

/// Creativity engine
pub struct CreativityEngine {
    #[allow(dead_code)]
    idea_database: HashMap<String, Idea>,
    creative_patterns: HashMap<String, CreativePattern>,
    innovation_history: Vec<CreativeSolution>,
    creativity_boost: f64,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
struct Idea {
    idea_id: String,
    description: String,
    domain: String,
    novelty: f64,
    applicability: Vec<String>,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
struct CreativePattern {
    pattern_id: String,
    pattern_name: String,
    description: String,
    examples: Vec<String>,
}

impl CreativityEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            idea_database: HashMap::new(),
            creative_patterns: HashMap::new(),
            innovation_history: Vec::new(),
            creativity_boost: 1.0,
        };
        engine.initialize_patterns();
        engine
    }

    fn initialize_patterns(&mut self) {
        self.creative_patterns.insert(
            "lateral-thinking".to_string(),
            CreativePattern {
                pattern_id: "lateral-thinking".to_string(),
                pattern_name: "Lateral Thinking".to_string(),
                description: "Approach problems from indirect, creative angles".to_string(),
                examples: vec![
                    "Challenge assumptions".to_string(),
                    "Use random input".to_string(),
                    "Reverse the problem".to_string(),
                ],
            },
        );

        self.creative_patterns.insert(
            "cross-pollination".to_string(),
            CreativePattern {
                pattern_id: "cross-pollination".to_string(),
                pattern_name: "Cross-Pollination".to_string(),
                description: "Combine ideas from different domains".to_string(),
                examples: vec![
                    "Biomimicry".to_string(),
                    "Technology transfer".to_string(),
                    "Domain fusion".to_string(),
                ],
            },
        );

        self.creative_patterns.insert(
            "first-principles".to_string(),
            CreativePattern {
                pattern_id: "first-principles".to_string(),
                pattern_name: "First Principles".to_string(),
                description: "Break down to fundamental truths and build up".to_string(),
                examples: vec![
                    "Question assumptions".to_string(),
                    "Identify core principles".to_string(),
                    "Reconstruct from basics".to_string(),
                ],
            },
        );
    }

    /// Generate creative solution for a problem
    pub fn generate_creative_solution(
        &mut self,
        problem: &str,
        constraints: &[String],
    ) -> Result<CreativeSolution> {
        let approach = self.select_creative_approach(problem)?;
        let solution = self.apply_creative_approach(problem, &approach, constraints)?;
        let creativity_score = self.calculate_creativity_score(&solution, &approach);
        let feasibility_score = self.assess_feasibility(&solution, constraints);
        let innovation_level = self.determine_innovation_level(&solution, &approach);
        let alternatives = self.generate_alternatives(problem, constraints);
        let implementation_ideas = self.generate_implementation_ideas(&solution);

        let creative_solution = CreativeSolution {
            solution_id: uuid::Uuid::new_v4().to_string(),
            problem: problem.to_string(),
            solution,
            creativity_score,
            feasibility_score,
            innovation_level,
            approach,
            alternatives,
            implementation_ideas,
        };

        self.innovation_history.push(creative_solution.clone());
        Ok(creative_solution)
    }

    /// Select creative approach
    fn select_creative_approach(&self, problem: &str) -> Result<CreativeApproach> {
        // Analyze problem type and select appropriate approach
        if problem.contains("performance") || problem.contains("speed") {
            Ok(CreativeApproach::FirstPrinciples)
        } else if problem.contains("design") || problem.contains("architecture") {
            Ok(CreativeApproach::CrossPollination)
        } else if problem.contains("limitation") || problem.contains("constraint") {
            Ok(CreativeApproach::ConstraintRelaxation)
        } else {
            Ok(CreativeApproach::LateralThinking)
        }
    }

    /// Apply creative approach to generate solution
    fn apply_creative_approach(
        &self,
        problem: &str,
        approach: &CreativeApproach,
        constraints: &[String],
    ) -> Result<String> {
        match approach {
            CreativeApproach::LateralThinking => {
                Ok(format!(
                    "Lateral thinking approach for '{}': Challenge the assumption that the problem must be solved directly. Consider: What if we inverted the problem? What if we solved a different problem that makes this one irrelevant? What constraints are self-imposed?",
                    problem
                ))
            }
            CreativeApproach::AnalogicalReasoning => {
                Ok(format!(
                    "Analogical reasoning for '{}': How does nature solve similar problems? What other industries face similar challenges? What patterns from other domains can be applied here?",
                    problem
                ))
            }
            CreativeApproach::ConstraintRelaxation => {
                let relaxed_constraints = constraints.iter()
                    .map(|c| format!("What if we relaxed: {}?", c))
                    .collect::<Vec<_>>()
                    .join("\n");
                Ok(format!(
                    "Constraint relaxation for '{}':\n{}\nSometimes constraints are artificial. What would the solution look like without them?",
                    problem, relaxed_constraints
                ))
            }
            CreativeApproach::ReverseEngineering => {
                Ok(format!(
                    "Reverse engineering for '{}': Start from the ideal solution and work backwards. What would the perfect outcome look like? What would need to be true for that to happen?",
                    problem
                ))
            }
            CreativeApproach::CrossPollination => {
                Ok(format!(
                    "Cross-pollination for '{}': Combine concepts from different domains. What if we applied principles from biology, physics, or art to this technical problem?",
                    problem
                ))
            }
            CreativeApproach::FirstPrinciples => {
                Ok(format!(
                    "First principles for '{}': Break down to fundamental truths. What are the core components? What are the basic laws governing this system? Build up from there.",
                    problem
                ))
            }
        }
    }

    /// Calculate creativity score
    fn calculate_creativity_score(&self, solution: &str, approach: &CreativeApproach) -> f64 {
        let base_score = match approach {
            CreativeApproach::LateralThinking => 0.85,
            CreativeApproach::AnalogicalReasoning => 0.80,
            CreativeApproach::ConstraintRelaxation => 0.75,
            CreativeApproach::ReverseEngineering => 0.70,
            CreativeApproach::CrossPollination => 0.90,
            CreativeApproach::FirstPrinciples => 0.85,
        };

        let novelty_boost = if solution.contains("innovative") || solution.contains("novel") {
            0.1
        } else {
            0.0
        };

        (base_score + novelty_boost) * self.creativity_boost
    }

    /// Assess feasibility
    fn assess_feasibility(&self, solution: &str, constraints: &[String]) -> f64 {
        let mut feasibility: f64 = 0.8;

        // Check if solution respects constraints
        for constraint in constraints {
            if !solution.contains(constraint) {
                feasibility -= 0.1;
            }
        }

        feasibility.max(0.0)
    }

    /// Determine innovation level
    fn determine_innovation_level(
        &self,
        solution: &str,
        approach: &CreativeApproach,
    ) -> InnovationLevel {
        let creativity_score = self.calculate_creativity_score(solution, approach);

        if creativity_score > 0.9 {
            InnovationLevel::Disruptive
        } else if creativity_score > 0.8 {
            InnovationLevel::Revolutionary
        } else if creativity_score > 0.7 {
            InnovationLevel::Evolutionary
        } else {
            InnovationLevel::Incremental
        }
    }

    /// Generate alternative solutions
    fn generate_alternatives(
        &self,
        problem: &str,
        _constraints: &[String],
    ) -> Vec<AlternativeSolution> {
        vec![
            AlternativeSolution {
                solution_id: "alt-1".to_string(),
                description: format!("Traditional approach to '{}'", problem),
                pros: vec![
                    "Well-understood".to_string(),
                    "Low risk".to_string(),
                    "Quick to implement".to_string(),
                ],
                cons: vec![
                    "May not be optimal".to_string(),
                    "Limited innovation".to_string(),
                ],
            },
            AlternativeSolution {
                solution_id: "alt-2".to_string(),
                description: format!(
                    "Hybrid approach combining multiple methods for '{}'",
                    problem
                ),
                pros: vec![
                    "Balanced approach".to_string(),
                    "Reduces risk".to_string(),
                    "Can leverage strengths".to_string(),
                ],
                cons: vec![
                    "More complex".to_string(),
                    "Requires coordination".to_string(),
                ],
            },
        ]
    }

    /// Generate implementation ideas
    fn generate_implementation_ideas(&self, _solution: &str) -> Vec<ImplementationIdea> {
        vec![
            ImplementationIdea {
                idea_id: "impl-1".to_string(),
                description: "Prototype the core concept first".to_string(),
                complexity: Complexity::Simple,
                potential_impact: 0.7,
            },
            ImplementationIdea {
                idea_id: "impl-2".to_string(),
                description: "Create a proof of concept".to_string(),
                complexity: Complexity::Moderate,
                potential_impact: 0.8,
            },
            ImplementationIdea {
                idea_id: "impl-3".to_string(),
                description: "Implement incrementally with feedback loops".to_string(),
                complexity: Complexity::Complex,
                potential_impact: 0.9,
            },
        ]
    }

    /// Brainstorm ideas for a topic
    pub fn brainstorm(&self, topic: &str, count: u32) -> Vec<String> {
        let mut ideas = Vec::new();

        let base_ideas = [
            format!("Apply {} principles to {}", "biomimicry", topic),
            format!("What if {} were inverted?", topic),
            format!("Combine {} with an unrelated concept", topic),
            format!(
                "Remove the most essential part of {} and see what happens",
                topic
            ),
            format!("How would a child solve {}?", topic),
            format!("What constraints on {} are actually unnecessary?", topic),
            format!("Apply first principles thinking to {}", topic),
            format!("What would the opposite of {} look like?", topic),
        ];

        for i in 0..count.min(base_ideas.len() as u32) {
            ideas.push(base_ideas[i as usize].clone());
        }

        ideas
    }

    /// Combine ideas to create new concepts
    pub fn combine_ideas(&self, ideas: &[String]) -> Vec<String> {
        let mut combinations = Vec::new();

        for i in 0..ideas.len() {
            for j in (i + 1)..ideas.len() {
                combinations.push(format!("Combination: {} + {}", ideas[i], ideas[j]));
            }
        }

        combinations
    }

    /// Increase creativity boost
    pub fn increase_creativity(&mut self) {
        self.creativity_boost = (self.creativity_boost + 0.1).min(2.0);
    }

    /// Get innovation statistics
    pub fn get_innovation_stats(&self) -> InnovationStats {
        let total_solutions = self.innovation_history.len();
        let disruptive_count = self
            .innovation_history
            .iter()
            .filter(|s| matches!(s.innovation_level, InnovationLevel::Disruptive))
            .count();
        let avg_creativity = if total_solutions > 0 {
            self.innovation_history
                .iter()
                .map(|s| s.creativity_score)
                .sum::<f64>()
                / total_solutions as f64
        } else {
            0.0
        };

        InnovationStats {
            total_solutions: total_solutions as u32,
            disruptive_solutions: disruptive_count as u32,
            average_creativity_score: avg_creativity,
            current_creativity_boost: self.creativity_boost,
        }
    }
}

/// Innovation statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InnovationStats {
    pub total_solutions: u32,
    pub disruptive_solutions: u32,
    pub average_creativity_score: f64,
    pub current_creativity_boost: f64,
}

impl Default for CreativityEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_creativity_engine_creation() {
        let engine = CreativityEngine::new();
        assert!(!engine.creative_patterns.is_empty());
    }

    #[test]
    fn test_creative_solution_generation() {
        let mut engine = CreativityEngine::new();
        let solution = engine
            .generate_creative_solution("Improve performance", &["budget".to_string()])
            .unwrap();
        assert!(solution.creativity_score > 0.0);
    }

    #[test]
    fn test_brainstorming() {
        let engine = CreativityEngine::new();
        let ideas = engine.brainstorm("user authentication", 5);
        assert_eq!(ideas.len(), 5);
    }
}
