//! Context-aware decision assessment for adaptive agent runs.
//!
//! This layer evaluates proposals without treating confidence as permission to execute.
//! It is intentionally independent from tool execution and approval persistence.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum EvidenceLevel {
    Observed,
    Inferred,
    Proposed,
    Validated,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceItem {
    pub source: String,
    pub level: EvidenceLevel,
    pub reliability: f64,
    pub relevance: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ActionClass {
    ReversibleExperiment,
    NormalChange,
    SensitiveChange,
    DestructiveChange,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveDecisionInput {
    pub description: String,
    pub success_probability: f64,
    pub benefit: f64,
    pub failure_probability: f64,
    pub failure_impact: f64,
    pub cost: f64,
    pub reversibility_minutes: Option<u32>,
    pub action_class: ActionClass,
    pub evidence: Vec<EvidenceItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveDecisionAssessment {
    pub description: String,
    pub expected_value: f64,
    pub evidence_quality: f64,
    pub confidence_range: (f64, f64),
    pub should_explore: bool,
    pub requires_approval: bool,
    pub rationale: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InterpretationReview {
    pub original_goal: String,
    pub interpretation: String,
    pub goal_overlap: f64,
    pub preserves_goal: bool,
    pub needs_clarification: bool,
    pub rationale: Vec<String>,
}

/// Reviews an agent interpretation before it becomes an implementation plan.
/// The original goal remains authoritative; low overlap becomes a clarification,
/// never a silent scope change.
pub fn review_interpretation(
    original_goal: &str,
    interpretation: &str,
) -> Result<InterpretationReview, String> {
    let goal_tokens = meaningful_tokens(original_goal);
    let interpretation_tokens = meaningful_tokens(interpretation);
    if goal_tokens.is_empty() || interpretation_tokens.is_empty() {
        return Err("Both the original goal and interpretation are required".to_string());
    }

    let shared = goal_tokens.intersection(&interpretation_tokens).count() as f64;
    let overlap = shared / goal_tokens.len().max(1) as f64;
    let preserves_goal = overlap >= 0.20;
    let needs_clarification = overlap < 0.50;
    let mut rationale = vec![format!("Goal overlap: {overlap:.3}")];
    if preserves_goal && needs_clarification {
        rationale
            .push("The interpretation may preserve the goal but needs clarification".to_string());
    } else if preserves_goal {
        rationale.push("The interpretation preserves the original goal".to_string());
    } else {
        rationale.push(
            "The interpretation drifts from the original goal; replan is blocked".to_string(),
        );
    }

    Ok(InterpretationReview {
        original_goal: original_goal.trim().to_string(),
        interpretation: interpretation.trim().to_string(),
        goal_overlap: overlap,
        preserves_goal,
        needs_clarification,
        rationale,
    })
}

fn meaningful_tokens(value: &str) -> std::collections::HashSet<String> {
    value
        .split(|character: char| !character.is_alphanumeric())
        .map(str::to_lowercase)
        .filter(|token| token.len() > 2)
        .collect()
}

pub fn assess(input: AdaptiveDecisionInput) -> Result<AdaptiveDecisionAssessment, String> {
    validate_probability("success_probability", input.success_probability)?;
    validate_probability("failure_probability", input.failure_probability)?;
    validate_non_negative("benefit", input.benefit)?;
    validate_non_negative("failure_impact", input.failure_impact)?;
    validate_non_negative("cost", input.cost)?;

    if input.evidence.is_empty() {
        return Err("At least one evidence item is required".to_string());
    }

    let evidence_quality = input
        .evidence
        .iter()
        .map(|item| item.reliability.clamp(0.0, 1.0) * item.relevance.clamp(0.0, 1.0))
        .sum::<f64>()
        / input.evidence.len() as f64;

    let expected_value = input.success_probability * input.benefit
        - input.failure_probability * input.failure_impact
        - input.cost;

    let uncertainty = (1.0 - evidence_quality).clamp(0.0, 1.0) * 0.25;
    let confidence_center = (input.success_probability * evidence_quality).clamp(0.0, 1.0);
    let confidence_range = (
        (confidence_center - uncertainty).clamp(0.0, 1.0),
        (confidence_center + uncertainty).clamp(0.0, 1.0),
    );

    let reversible = input.reversibility_minutes.is_some();
    let high_impact = matches!(
        input.action_class,
        ActionClass::SensitiveChange | ActionClass::DestructiveChange
    );
    let requires_approval = high_impact || !reversible || confidence_range.0 < 0.60;
    let should_explore = expected_value > 0.0 && reversible && !high_impact;

    let mut rationale = Vec::new();
    rationale.push(format!("Expected value: {expected_value:.3}"));
    rationale.push(format!("Evidence quality: {evidence_quality:.3}"));
    if should_explore {
        rationale.push("A reversible experiment is favored before adoption".to_string());
    }
    if requires_approval {
        rationale.push("Approval is required before execution".to_string());
    }

    Ok(AdaptiveDecisionAssessment {
        description: input.description,
        expected_value,
        evidence_quality,
        confidence_range,
        should_explore,
        requires_approval,
        rationale,
    })
}

fn validate_probability(name: &str, value: f64) -> Result<(), String> {
    if !(0.0..=1.0).contains(&value) {
        return Err(format!("{name} must be between 0 and 1"));
    }
    Ok(())
}

fn validate_non_negative(name: &str, value: f64) -> Result<(), String> {
    if value < 0.0 {
        return Err(format!("{name} must be non-negative"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn evidence(level: EvidenceLevel) -> EvidenceItem {
        EvidenceItem {
            source: "unit-test".to_string(),
            level,
            reliability: 1.0,
            relevance: 1.0,
        }
    }

    #[test]
    fn favors_reversible_experiment_when_value_is_positive() {
        let assessment = assess(AdaptiveDecisionInput {
            description: "Try a faster build tool".to_string(),
            success_probability: 0.75,
            benefit: 10.0,
            failure_probability: 0.25,
            failure_impact: 2.0,
            cost: 1.0,
            reversibility_minutes: Some(5),
            action_class: ActionClass::ReversibleExperiment,
            evidence: vec![evidence(EvidenceLevel::Observed)],
        })
        .expect("valid assessment");

        assert!(assessment.expected_value > 0.0);
        assert!(assessment.should_explore);
        assert!(!assessment.requires_approval);
    }

    #[test]
    fn does_not_treat_high_probability_as_permission_for_destructive_change() {
        let assessment = assess(AdaptiveDecisionInput {
            description: "Drop legacy data".to_string(),
            success_probability: 0.95,
            benefit: 10.0,
            failure_probability: 0.05,
            failure_impact: 1.0,
            cost: 0.1,
            reversibility_minutes: None,
            action_class: ActionClass::DestructiveChange,
            evidence: vec![evidence(EvidenceLevel::Validated)],
        })
        .expect("valid assessment");

        assert!(assessment.requires_approval);
        assert!(!assessment.should_explore);
    }

    #[test]
    fn rejects_missing_evidence() {
        let result = assess(AdaptiveDecisionInput {
            description: "Unvalidated idea".to_string(),
            success_probability: 0.75,
            benefit: 1.0,
            failure_probability: 0.25,
            failure_impact: 1.0,
            cost: 0.0,
            reversibility_minutes: Some(1),
            action_class: ActionClass::ReversibleExperiment,
            evidence: Vec::new(),
        });

        assert!(result.is_err());
    }

    #[test]
    fn flags_interpretation_drift_before_replanning() {
        let review = review_interpretation(
            "Create a digital wellbeing platform for students and young people",
            "Research unrelated astronomy images",
        )
        .expect("valid interpretation review");

        assert!(!review.preserves_goal);
        assert!(review.needs_clarification);
    }

    #[test]
    fn accepts_a_rephrased_goal() {
        let review = review_interpretation(
            "Create a digital wellbeing platform for students and young people",
            "Build a digital wellbeing platform that can start with schools and expand to families and other youth communities",
        )
        .expect("valid interpretation review");

        assert!(review.preserves_goal);
    }
}
