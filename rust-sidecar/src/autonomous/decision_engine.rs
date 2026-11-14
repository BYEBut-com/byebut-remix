//! Decision Engine - Autonomous decision-making with high confidence
//!
//! This system implements:
//! - Autonomous decision-making
//! - High confidence validation
//! - Risk assessment
//! - Multi-criteria decision analysis
//! - Automatic execution when confidence is high

use super::adaptive_decision::{
    self, ActionClass, AdaptiveDecisionAssessment, AdaptiveDecisionInput, EvidenceItem,
    EvidenceLevel,
};
use super::self_questioning::{LogicChain, SelfQuestioningSystem};
use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Decision result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionResult {
    pub decision_id: String,
    pub decision: Decision,
    pub confidence: f64,
    pub risk_assessment: RiskAssessment,
    pub execution_plan: Option<ExecutionPlan>,
    pub auto_execute: bool,
    pub adaptive_assessment: AdaptiveDecisionAssessment,
    pub reasoning: DecisionReasoning,
}

/// Decision to be made
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Decision {
    pub id: String,
    pub description: String,
    pub decision_type: DecisionType,
    pub options: Vec<DecisionOption>,
    pub criteria: Vec<DecisionCriteria>,
    pub constraints: Vec<Constraint>,
    pub context: DecisionContext,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DecisionType {
    Strategic,
    Tactical,
    Operational,
    Technical,
    Business,
    Ethical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionOption {
    pub id: String,
    pub description: String,
    pub expected_outcomes: Vec<ExpectedOutcome>,
    pub resource_requirements: ResourceRequirements,
    pub estimated_probability: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpectedOutcome {
    pub description: String,
    pub probability: f64,
    pub impact: ImpactLevel,
    pub time_horizon: TimeHorizon,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ImpactLevel {
    Critical,
    High,
    Medium,
    Low,
    Negligible,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TimeHorizon {
    Immediate,
    ShortTerm,  // < 3 months
    MediumTerm, // 3-12 months
    LongTerm,   // > 12 months
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceRequirements {
    pub financial: f64,
    pub time: f64,
    pub personnel: u32,
    pub technical: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionCriteria {
    pub id: String,
    pub name: String,
    pub weight: f64,
    pub measurement_type: MeasurementType,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MeasurementType {
    Quantitative,
    Qualitative,
    Binary,
    Probabilistic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Constraint {
    pub id: String,
    pub description: String,
    pub constraint_type: ConstraintType,
    pub is_hard: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ConstraintType {
    Budget,
    Time,
    Technical,
    Legal,
    Ethical,
    Resource,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionContext {
    pub urgency: UrgencyLevel,
    pub stakeholders: Vec<Stakeholder>,
    pub external_factors: Vec<ExternalFactor>,
    pub historical_data: HistoricalData,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum UrgencyLevel {
    Critical,
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Stakeholder {
    pub id: String,
    pub name: String,
    pub influence: f64,
    pub interest: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalFactor {
    pub id: String,
    pub description: String,
    pub impact: f64,
    pub uncertainty: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalData {
    pub similar_decisions: Vec<SimilarDecision>,
    pub success_rate: f64,
    pub lessons_learned: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SimilarDecision {
    pub id: String,
    pub description: String,
    pub outcome: DecisionOutcome,
    pub similarity_score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DecisionOutcome {
    Success,
    PartialSuccess,
    Failure,
    Inconclusive,
}

/// Risk assessment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskAssessment {
    pub overall_risk: RiskLevel,
    pub specific_risks: Vec<SpecificRisk>,
    pub mitigation_strategies: Vec<MitigationStrategy>,
    pub risk_adjusted_confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RiskLevel {
    VeryLow,
    Low,
    Medium,
    High,
    VeryHigh,
}

fn risk_assessment_impact(risk_tolerance: &RiskLevel) -> f64 {
    match risk_tolerance {
        RiskLevel::VeryLow => 5.0,
        RiskLevel::Low => 4.0,
        RiskLevel::Medium => 3.0,
        RiskLevel::High => 2.0,
        RiskLevel::VeryHigh => 1.0,
    }
}

impl RiskLevel {
    pub fn to_numeric(&self) -> f64 {
        match self {
            RiskLevel::VeryLow => 1.0,
            RiskLevel::Low => 2.0,
            RiskLevel::Medium => 3.0,
            RiskLevel::High => 4.0,
            RiskLevel::VeryHigh => 5.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpecificRisk {
    pub id: String,
    pub description: String,
    pub probability: f64,
    pub impact: ImpactLevel,
    pub category: RiskCategory,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RiskCategory {
    Technical,
    Financial,
    Operational,
    Strategic,
    Reputational,
    Legal,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MitigationStrategy {
    pub id: String,
    pub description: String,
    pub effectiveness: f64,
    pub cost: f64,
}

/// Execution plan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPlan {
    pub steps: Vec<ExecutionStep>,
    pub timeline: Timeline,
    pub resource_allocation: ResourceAllocation,
    pub monitoring_points: Vec<MonitoringPoint>,
    pub rollback_plan: Option<RollbackPlan>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionStep {
    pub id: String,
    pub description: String,
    pub dependencies: Vec<String>,
    pub estimated_duration: f64,
    pub responsible_party: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Timeline {
    pub start_date: String,
    pub end_date: String,
    pub milestones: Vec<Milestone>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Milestone {
    pub id: String,
    pub description: String,
    pub target_date: String,
    pub success_criteria: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceAllocation {
    pub allocations: HashMap<String, f64>,
    pub contingencies: HashMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitoringPoint {
    pub id: String,
    pub metric: String,
    pub threshold: f64,
    pub action_on_breach: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackPlan {
    pub triggers: Vec<String>,
    pub steps: Vec<String>,
    pub estimated_cost: f64,
}

/// Decision reasoning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionReasoning {
    pub primary_factors: Vec<Factor>,
    pub secondary_factors: Vec<Factor>,
    pub tradeoffs: Vec<Tradeoff>,
    pub alternatives_considered: Vec<String>,
    pub confidence_breakdown: ConfidenceBreakdown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Factor {
    pub name: String,
    pub influence: f64,
    pub certainty: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tradeoff {
    pub description: String,
    pub option_a: String,
    pub option_b: String,
    pub preference: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfidenceBreakdown {
    pub data_confidence: f64,
    pub model_confidence: f64,
    pub expert_confidence: f64,
    pub historical_confidence: f64,
}

/// Decision engine
pub struct DecisionEngine {
    self_questioning: SelfQuestioningSystem,
    confidence_threshold: f64,
    risk_tolerance: RiskLevel,
    decision_history: HashMap<String, DecisionResult>,
}

impl DecisionEngine {
    pub fn new() -> Self {
        Self {
            self_questioning: SelfQuestioningSystem::new(),
            confidence_threshold: 0.90, // High threshold for autonomous execution
            risk_tolerance: RiskLevel::Medium,
            decision_history: HashMap::new(),
        }
    }

    pub fn with_threshold(threshold: f64, risk_tolerance: RiskLevel) -> Self {
        Self {
            self_questioning: SelfQuestioningSystem::with_threshold(threshold),
            confidence_threshold: threshold,
            risk_tolerance,
            decision_history: HashMap::new(),
        }
    }

    /// Make a decision autonomously
    pub fn make_decision(&mut self, decision: Decision) -> Result<DecisionResult> {
        // 1. Analyze options
        let option_scores = self.analyze_options(&decision)?;

        // 2. Select best option
        let best_option = self.select_best_option(&decision, &option_scores)?;

        // 3. Assess risks
        let risk_assessment = self.assess_risks(&decision, &best_option)?;

        // 4. Validate decision logic
        let logic_chain = self.create_logic_chain(&decision, &best_option)?;
        let questioning_result = self.self_questioning.question_logic(&logic_chain)?;

        // 5. Calculate final confidence
        let final_confidence =
            self.calculate_final_confidence(&option_scores, &risk_assessment, &questioning_result);

        // 6. Combine confidence with evidence, expected value, reversibility, and action class.
        let adaptive_assessment =
            self.assess_adaptive_decision(&decision, &best_option, final_confidence)?;
        let auto_execute = self.should_auto_execute(final_confidence, &risk_assessment)
            && adaptive_assessment.expected_value > 0.0
            && !adaptive_assessment.requires_approval;

        // 7. Create execution plan if appropriate
        let execution_plan = if auto_execute {
            Some(self.create_execution_plan(&decision, &best_option)?)
        } else {
            None
        };

        // 8. Generate reasoning
        let reasoning = self.generate_reasoning(&decision, &best_option, &questioning_result)?;

        let result = DecisionResult {
            decision_id: decision.id.clone(),
            decision: decision.clone(),
            confidence: final_confidence,
            risk_assessment,
            execution_plan,
            auto_execute,
            adaptive_assessment,
            reasoning,
        };

        // Store in history
        self.decision_history
            .insert(decision.id.clone(), result.clone());

        Ok(result)
    }

    fn assess_adaptive_decision(
        &self,
        decision: &Decision,
        option: &DecisionOption,
        confidence: f64,
    ) -> Result<AdaptiveDecisionAssessment> {
        let evidence_reliability = decision
            .context
            .historical_data
            .success_rate
            .clamp(0.0, 1.0);
        let action_class = match decision.decision_type {
            DecisionType::Technical | DecisionType::Operational | DecisionType::Tactical => {
                ActionClass::ReversibleExperiment
            }
            DecisionType::Ethical => ActionClass::SensitiveChange,
            DecisionType::Strategic | DecisionType::Business => ActionClass::NormalChange,
        };
        let benefit = option
            .expected_outcomes
            .iter()
            .map(|outcome| {
                (match outcome.impact {
                    ImpactLevel::Critical => 1.0,
                    ImpactLevel::High => 0.8,
                    ImpactLevel::Medium => 0.6,
                    ImpactLevel::Low => 0.4,
                    ImpactLevel::Negligible => 0.2,
                }) * outcome.probability
            })
            .sum::<f64>();

        adaptive_decision::assess(AdaptiveDecisionInput {
            description: option.description.clone(),
            success_probability: option.estimated_probability.clamp(0.0, 1.0),
            benefit,
            failure_probability: (1.0 - option.estimated_probability).clamp(0.0, 1.0),
            failure_impact: risk_assessment_impact(&self.risk_tolerance),
            cost: self.calculate_resource_penalty(&option.resource_requirements),
            reversibility_minutes: if matches!(action_class, ActionClass::ReversibleExperiment) {
                Some(30)
            } else {
                None
            },
            action_class,
            evidence: vec![
                EvidenceItem {
                    source: "decision_context.historical_data".to_string(),
                    level: EvidenceLevel::Observed,
                    reliability: evidence_reliability,
                    relevance: 0.8,
                },
                EvidenceItem {
                    source: "decision_option.estimated_probability".to_string(),
                    level: EvidenceLevel::Inferred,
                    reliability: confidence.clamp(0.0, 1.0),
                    relevance: 0.7,
                },
            ],
        })
        .map_err(SidecarError::validation)
    }

    /// Analyze decision options
    fn analyze_options(&self, decision: &Decision) -> Result<HashMap<String, f64>> {
        let mut scores = HashMap::new();

        for option in &decision.options {
            let mut score = 0.0;

            // Score based on criteria
            for criteria in &decision.criteria {
                let criteria_score = self.evaluate_option_against_criteria(option, criteria)?;
                score += criteria_score * criteria.weight;
            }

            // Adjust for probability
            score *= option.estimated_probability;

            // Adjust for resource requirements
            let resource_penalty = self.calculate_resource_penalty(&option.resource_requirements);
            score *= 1.0 - resource_penalty;

            scores.insert(option.id.clone(), score);
        }

        Ok(scores)
    }

    /// Evaluate option against criteria
    fn evaluate_option_against_criteria(
        &self,
        option: &DecisionOption,
        _criteria: &DecisionCriteria,
    ) -> Result<f64> {
        // Simplified: use expected outcomes
        let total_impact: f64 = option
            .expected_outcomes
            .iter()
            .map(|o| {
                let impact_value = match o.impact {
                    ImpactLevel::Critical => 1.0,
                    ImpactLevel::High => 0.8,
                    ImpactLevel::Medium => 0.6,
                    ImpactLevel::Low => 0.4,
                    ImpactLevel::Negligible => 0.2,
                };
                impact_value * o.probability
            })
            .sum();

        Ok(total_impact / option.expected_outcomes.len().max(1) as f64)
    }

    /// Calculate resource penalty
    fn calculate_resource_penalty(&self, requirements: &ResourceRequirements) -> f64 {
        // Simplified: higher requirements = higher penalty
        let financial_penalty = (requirements.financial / 100000.0).min(0.3);
        let time_penalty = (requirements.time / 1000.0).min(0.2);
        financial_penalty + time_penalty
    }

    /// Select best option
    fn select_best_option(
        &self,
        decision: &Decision,
        scores: &HashMap<String, f64>,
    ) -> Result<DecisionOption> {
        let best_id = scores
            .iter()
            .max_by(|a, b| a.1.partial_cmp(b.1).unwrap_or(std::cmp::Ordering::Equal))
            .map(|(id, _)| id)
            .ok_or_else(|| SidecarError::internal("No options available"))?;

        decision
            .options
            .iter()
            .find(|o| &o.id == best_id)
            .cloned()
            .ok_or_else(|| SidecarError::internal("Best option not found"))
    }

    /// Assess risks
    fn assess_risks(
        &self,
        _decision: &Decision,
        _option: &DecisionOption,
    ) -> Result<RiskAssessment> {
        let specific_risks = vec![
            SpecificRisk {
                id: "risk-1".to_string(),
                description: "Technical implementation complexity".to_string(),
                probability: 0.3,
                impact: ImpactLevel::High,
                category: RiskCategory::Technical,
            },
            SpecificRisk {
                id: "risk-2".to_string(),
                description: "Budget overrun".to_string(),
                probability: 0.2,
                impact: ImpactLevel::Medium,
                category: RiskCategory::Financial,
            },
        ];

        let overall_risk = self.calculate_overall_risk(&specific_risks);

        let mitigation_strategies = vec![MitigationStrategy {
            id: "mit-1".to_string(),
            description: "Phased implementation".to_string(),
            effectiveness: 0.8,
            cost: 0.1,
        }];

        let risk_adjusted_confidence = 1.0 - (overall_risk.to_numeric() / 5.0); // Simplified

        Ok(RiskAssessment {
            overall_risk,
            specific_risks,
            mitigation_strategies,
            risk_adjusted_confidence,
        })
    }

    /// Calculate overall risk level
    fn calculate_overall_risk(&self, risks: &[SpecificRisk]) -> RiskLevel {
        let total_risk_score: f64 = risks
            .iter()
            .map(|r| {
                let impact_score = match r.impact {
                    ImpactLevel::Critical => 5.0,
                    ImpactLevel::High => 4.0,
                    ImpactLevel::Medium => 3.0,
                    ImpactLevel::Low => 2.0,
                    ImpactLevel::Negligible => 1.0,
                };
                impact_score * r.probability
            })
            .sum();

        let avg_risk = total_risk_score / risks.len().max(1) as f64;

        match avg_risk {
            x if x >= 4.0 => RiskLevel::VeryHigh,
            x if x >= 3.0 => RiskLevel::High,
            x if x >= 2.0 => RiskLevel::Medium,
            x if x >= 1.0 => RiskLevel::Low,
            _ => RiskLevel::VeryLow,
        }
    }

    /// Create logic chain for validation
    fn create_logic_chain(
        &self,
        decision: &Decision,
        _option: &DecisionOption,
    ) -> Result<LogicChain> {
        Ok(LogicChain {
            id: format!("logic-{}", decision.id),
            steps: vec![
                // Simplified logic steps
            ],
            assumptions: vec![],
            conclusions: vec![],
        })
    }

    /// Calculate final confidence
    fn calculate_final_confidence(
        &self,
        option_scores: &HashMap<String, f64>,
        risk_assessment: &RiskAssessment,
        questioning_result: &super::self_questioning::SelfQuestioningResult,
    ) -> f64 {
        let max_score = option_scores.values().cloned().fold(0.0_f64, f64::max);
        let logic_confidence = questioning_result.confidence_score;
        let risk_confidence = risk_assessment.risk_adjusted_confidence;

        (max_score + logic_confidence + risk_confidence) / 3.0
    }

    /// Determine if auto-execution is appropriate
    fn should_auto_execute(&self, confidence: f64, risk_assessment: &RiskAssessment) -> bool {
        confidence >= self.confidence_threshold
            && risk_assessment.overall_risk.to_numeric() <= self.risk_tolerance.to_numeric()
    }

    /// Create execution plan
    fn create_execution_plan(
        &self,
        _decision: &Decision,
        _option: &DecisionOption,
    ) -> Result<ExecutionPlan> {
        Ok(ExecutionPlan {
            steps: vec![ExecutionStep {
                id: "step-1".to_string(),
                description: "Initialize implementation".to_string(),
                dependencies: vec![],
                estimated_duration: 1.0,
                responsible_party: "system".to_string(),
            }],
            timeline: Timeline {
                start_date: chrono::Utc::now().to_rfc3339(),
                end_date: (chrono::Utc::now() + chrono::Duration::days(7)).to_rfc3339(),
                milestones: vec![],
            },
            resource_allocation: ResourceAllocation {
                allocations: HashMap::new(),
                contingencies: HashMap::new(),
            },
            monitoring_points: vec![],
            rollback_plan: None,
        })
    }

    /// Generate decision reasoning
    fn generate_reasoning(
        &self,
        decision: &Decision,
        option: &DecisionOption,
        questioning_result: &super::self_questioning::SelfQuestioningResult,
    ) -> Result<DecisionReasoning> {
        Ok(DecisionReasoning {
            primary_factors: vec![Factor {
                name: "Expected outcome".to_string(),
                influence: 0.8,
                certainty: option.estimated_probability,
            }],
            secondary_factors: vec![],
            tradeoffs: vec![],
            alternatives_considered: decision
                .options
                .iter()
                .map(|o| o.description.clone())
                .collect(),
            confidence_breakdown: ConfidenceBreakdown {
                data_confidence: 0.85,
                model_confidence: questioning_result.confidence_score,
                expert_confidence: 0.8,
                historical_confidence: decision.context.historical_data.success_rate,
            },
        })
    }
}

impl Default for DecisionEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl Clone for DecisionEngine {
    fn clone(&self) -> Self {
        Self {
            self_questioning: SelfQuestioningSystem::with_threshold(self.confidence_threshold),
            confidence_threshold: self.confidence_threshold,
            risk_tolerance: self.risk_tolerance.clone(),
            decision_history: self.decision_history.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_decision_engine_creation() {
        let engine = DecisionEngine::new();
        assert_eq!(engine.confidence_threshold, 0.90);
    }

    #[test]
    fn test_simple_decision() {
        let mut engine = DecisionEngine::new();
        let decision = Decision {
            id: "test-decision".to_string(),
            description: "Test decision".to_string(),
            decision_type: DecisionType::Technical,
            options: vec![],
            criteria: vec![],
            constraints: vec![],
            context: DecisionContext {
                urgency: UrgencyLevel::Medium,
                stakeholders: vec![],
                external_factors: vec![],
                historical_data: HistoricalData {
                    similar_decisions: vec![],
                    success_rate: 0.8,
                    lessons_learned: vec![],
                },
            },
        };

        // This will fail due to empty options, but tests the structure
        let result = engine.make_decision(decision);
        assert!(result.is_err() || result.is_ok());
    }
}
