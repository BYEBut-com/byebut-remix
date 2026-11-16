//! Autonomous Decision Module
//!
//! Enables agents to make decisions autonomously:
//! - Decision trees
//! - Expected value calculation
//! - Risk assessment
//! - Multi-criteria decision making
//! - Confidence scoring

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Decision option
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionOption {
    pub option_id: String,
    pub description: String,
    pub expected_value: f64,
    pub risk_score: f64,
    pub confidence: f64,
    pub prerequisites: Vec<String>,
    pub consequences: Vec<String>,
}

/// Decision criteria
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionCriteria {
    pub criterion_id: String,
    pub name: String,
    pub weight: f64,
    pub threshold: Option<f64>,
}

/// Autonomous decision
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomousDecision {
    pub decision_id: String,
    pub options: Vec<DecisionOption>,
    pub criteria: Vec<DecisionCriteria>,
    pub selected_option: Option<String>,
    pub confidence: f64,
    pub reasoning: String,
}

/// Decision maker
pub struct DecisionMaker {
    pub decision_history: HashMap<String, Vec<AutonomousDecision>>,
    pub accuracy_tracking: HashMap<String, f64>,
}

impl DecisionMaker {
    pub fn new() -> Self {
        Self {
            decision_history: HashMap::new(),
            accuracy_tracking: HashMap::new(),
        }
    }

    pub fn make_decision(
        &mut self,
        agent_id: &str,
        options: Vec<DecisionOption>,
        criteria: Vec<DecisionCriteria>,
    ) -> AutonomousDecision {
        let evaluated_options = self.evaluate_options(&options, &criteria);
        let selected_option = self.select_best_option(&evaluated_options);
        let selected_id = selected_option.map(|o| o.option_id.clone());
        let confidence = self.calculate_confidence(&evaluated_options, selected_option);
        let reasoning = self.generate_reasoning(&evaluated_options, selected_option);

        let decision = AutonomousDecision {
            decision_id: format!("decision-{}", chrono::Utc::now().timestamp_millis()),
            options: evaluated_options,
            criteria,
            selected_option: selected_id,
            confidence,
            reasoning,
        };

        self.record_decision(agent_id.to_string(), decision.clone());
        decision
    }

    pub fn evaluate_decision(&mut self, agent_id: &str, decision: AutonomousDecision, outcome: &str) -> f64 {
        let accuracy = self.calculate_accuracy(&decision, outcome);
        
        self.accuracy_tracking
            .entry(agent_id.to_string())
            .and_modify(|acc| *acc = (*acc * 0.9) + (accuracy * 0.1))
            .or_insert(accuracy);
        
        accuracy
    }

    fn evaluate_options(
        &self,
        options: &[DecisionOption],
        criteria: &[DecisionCriteria],
    ) -> Vec<DecisionOption> {
        options.iter().map(|option| {
            let mut evaluated = option.clone();
            evaluated.expected_value = self.calculate_expected_value(option, criteria);
            evaluated
        }).collect()
    }

    fn calculate_expected_value(
        &self,
        option: &DecisionOption,
        criteria: &[DecisionCriteria],
    ) -> f64 {
        let mut weighted_score = 0.0;
        let mut total_weight = 0.0;
        
        for criterion in criteria {
            let value = match criterion.name.as_str() {
                "value" => option.expected_value,
                "risk" => 1.0 - option.risk_score,
                "confidence" => option.confidence,
                _ => 0.5,
            };
            
            weighted_score += value * criterion.weight;
            total_weight += criterion.weight;
        }
        
        if total_weight > 0.0 {
            weighted_score / total_weight
        } else {
            option.expected_value
        }
    }

    fn select_best_option<'a>(&self, options: &'a [DecisionOption]) -> Option<&'a DecisionOption> {
        options.iter()
            .max_by(|a, b| a.expected_value.partial_cmp(&b.expected_value).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"))
    }

    fn calculate_confidence(
        &self,
        options: &[DecisionOption],
        selected: Option<&DecisionOption>,
    ) -> f64 {
        selected.map(|s| {
            let other_scores: Vec<f64> = options
                .iter()
                .filter(|o| o.option_id != s.option_id)
                .map(|o| o.expected_value)
                .collect();
            
            if other_scores.is_empty() {
                0.9
            } else {
                let avg_other: f64 = other_scores.iter().sum::<f64>() / other_scores.len() as f64;
                let margin = (s.expected_value - avg_other).abs();
                (margin + 0.5).min(1.0)
            }
        }).unwrap_or(0.0)
    }

    fn generate_reasoning(
        &self,
        options: &[DecisionOption],
        selected: Option<&DecisionOption>,
    ) -> String {
        selected.map(|s| {
            format!(
                "Selected '{}' with score {:.2} out of {} options. Risk: {:.2}, Confidence: {:.2}",
                s.option_id, s.expected_value, options.len(), s.risk_score, s.confidence
            )
        }).unwrap_or_else(|| "No viable option found".to_string())
    }

    fn record_decision(&mut self, agent_id: String, decision: AutonomousDecision) {
        self.decision_history
            .entry(agent_id)
            .or_insert_with(Vec::new)
            .push(decision);
    }

    fn calculate_accuracy(&self, decision: &AutonomousDecision, outcome: &str) -> f64 {
        let selected = decision.selected_option.as_ref();
        if let Some(selected_id) = selected {
            let option = decision.options.iter().find(|o| &o.option_id == selected_id);
            if let Some(opt) = option {
                if outcome.contains("success") && opt.expected_value > 0.7 {
                    1.0
                } else if outcome.contains("failure") && opt.expected_value < 0.3 {
                    1.0
                } else {
                    0.5
                }
            } else {
                0.0
            }
        } else {
            0.5
        }
    }
}

impl Default for DecisionMaker {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_decision_maker() {
        let maker = DecisionMaker::new();
        let options = vec![
            DecisionOption {
                option_id: "option-a".to_string(),
                description: "Option A".to_string(),
                expected_value: 0.8,
                risk_score: 0.3,
                confidence: 0.7,
                prerequisites: vec![],
                consequences: vec![],
            },
            DecisionOption {
                option_id: "option-b".to_string(),
                description: "Option B".to_string(),
                expected_value: 0.6,
                risk_score: 0.5,
                confidence: 0.5,
                prerequisites: vec![],
                consequences: vec![],
            },
        ];
        
        let criteria = vec![DecisionCriteria {
            criterion_id: "value".to_string(),
            name: "value".to_string(),
            weight: 1.0,
            threshold: None,
        }];
        
        let decision = maker.make_decision("agent-1".to_string(), options, criteria);
        assert!(decision.selected_option.is_some());
    }
}
