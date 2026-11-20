//! Distributed Prediction Module
//!
//! Enables agents to predict together as a swarm:
//! - Distributed prediction
//! - Consensus building
//! - Ensemble prediction
//! - Prediction aggregation
//! - Swarm intelligence

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Distributed prediction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DistributedPrediction {
    pub prediction_id: String,
    pub agent_predictions: Vec<AgentPrediction>,
    pub consensus: ConsensusResult,
    pub confidence: f64,
}

/// Agent prediction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPrediction {
    pub agent_id: String,
    pub prediction: String,
    pub confidence: f64,
    pub reasoning: String,
}

/// Consensus result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusResult {
    pub agreed_prediction: String,
    pub agreement_level: AgreementLevel,
    pub dissenting_opinions: Vec<String>,
}

/// Agreement level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AgreementLevel {
    Unanimous,
    StrongConsensus,
    WeakConsensus,
    Split,
    NoConsensus,
}

/// Distributed predictor
pub struct DistributedPredictor {
    pub agent_predictions: HashMap<String, Vec<AgentPrediction>>,
    pub consensus_history: HashMap<String, Vec<ConsensusResult>>,
}

impl DistributedPredictor {
    pub fn new() -> Self {
        Self {
            agent_predictions: HashMap::new(),
            consensus_history: HashMap::new(),
        }
    }

    pub fn predict_with_swarm(
        &mut self,
        task: &str,
        agent_ids: &[String],
    ) -> DistributedPrediction {
        let agent_predictions: Vec<AgentPrediction> = agent_ids
            .iter()
            .map(|id| self.generate_agent_prediction(id, task))
            .collect();
        
        let consensus = self.build_consensus(&agent_predictions);
        let confidence = self.calculate_swarm_confidence(&agent_predictions, &consensus);
        
        let prediction = DistributedPrediction {
            prediction_id: format!("pred-{}", chrono::Utc::now().timestamp_millis()),
            agent_predictions: agent_predictions.clone(),
            consensus: consensus.clone(),
            confidence,
        };
        
        self.record_prediction(task, prediction.clone());
        
        prediction
    }

    fn generate_agent_prediction(&self, agent_id: &str, task: &str) -> AgentPrediction {
        AgentPrediction {
            agent_id: agent_id.to_string(),
            prediction: self.generate_prediction_for_agent(agent_id, task),
            confidence: 0.7 + (agent_id.len() as f64 % 0.3),
            reasoning: format!("Agent {} prediction for task {}", agent_id, task),
        }
    }

    fn generate_prediction_for_agent(&self, agent_id: &str, task: &str) -> String {
        format!("Predicted outcome for {} by agent {}", task, agent_id)
    }

    fn build_consensus(&self, predictions: &[AgentPrediction]) -> ConsensusResult {
        if predictions.is_empty() {
            return ConsensusResult {
                agreed_prediction: "No predictions".to_string(),
                agreement_level: AgreementLevel::NoConsensus,
                dissenting_opinions: vec![],
            };
        }
        
        let prediction_counts: HashMap<String, usize> = predictions
            .iter()
            .map(|p| (p.prediction.clone(), 1))
            .fold(HashMap::new(), |mut acc, (pred, count)| {
                *acc.entry(pred).or_insert(0) += count;
                acc
            });
        
        let (most_common, count) = prediction_counts
            .into_iter()
            .max_by_key(|(_, count)| *count)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        
        let agreement_level = if count == predictions.len() {
            AgreementLevel::Unanimous
        } else if count > predictions.len() * 3 / 4 {
            AgreementLevel::StrongConsensus
        } else if count > predictions.len() / 2 {
            AgreementLevel::WeakConsensus
        } else if count > predictions.len() / 3 {
            AgreementLevel::Split
        } else {
            AgreementLevel::NoConsensus
        };
        
        let dissenting_opinions = predictions
            .iter()
            .filter(|p| p.prediction != most_common)
            .map(|p| p.prediction.clone())
            .collect();
        
        ConsensusResult {
            agreed_prediction: most_common,
            agreement_level,
            dissenting_opinions,
        }
    }

    fn calculate_swarm_confidence(
        &self,
        predictions: &[AgentPrediction],
        consensus: &ConsensusResult,
    ) -> f64 {
        let avg_confidence: f64 = predictions.iter().map(|p| p.confidence).sum::<f64>() / predictions.len() as f64;
        
        let consensus_multiplier = match consensus.agreement_level {
            AgreementLevel::Unanimous => 1.2,
            AgreementLevel::StrongConsensus => 1.1,
            AgreementLevel::WeakConsensus => 1.0,
            AgreementLevel::Split => 0.8,
            AgreementLevel::NoConsensus => 0.5,
        };
        
        (avg_confidence * consensus_multiplier).min(1.0)
    }

    fn record_prediction(&mut self, task: &str, prediction: DistributedPrediction) {
        self.agent_predictions
            .entry(task.to_string())
            .or_insert_with(Vec::new)
            .extend(prediction.agent_predictions);
        
        self.consensus_history
            .entry(task.to_string())
            .or_insert_with(Vec::new)
            .push(prediction.consensus);
    }

    pub fn get_prediction_accuracy(&self, task: &str) -> f64 {
        self.consensus_history
            .get(task)
            .map(|history| {
                let unanimous = history.iter()
                    .filter(|c| c.agreement_level == AgreementLevel::Unanimous)
                    .count() as f64;
                unanimous / history.len() as f64
            })
            .unwrap_or(0.0)
    }
}

impl Default for DistributedPredictor {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_distributed_predictor() {
        let mut predictor = DistributedPredictor::new();
        let agents = vec!["agent-1".to_string(), "agent-2".to_string()];
        let prediction = predictor.predict_with_swarm("test task", &agents);
        assert!(!prediction.agent_predictions.is_empty());
    }
}
