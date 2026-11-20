//! Collaborative Learning Module
//!
//! Enables agents to learn from each other:
//! - Knowledge sharing
//! - Experience exchange
//! - Collective intelligence
//! - Swarm learning
//! - Distributed knowledge base

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Knowledge item
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeItem {
    pub item_id: String,
    pub agent_id: String,
    pub knowledge_type: KnowledgeType,
    pub content: String,
    pub confidence: f64,
    pub usage_count: u32,
    pub timestamp: i64,
}

/// Knowledge type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum KnowledgeType {
    Pattern,
    Solution,
    Heuristic,
    AntiPattern,
    BestPractice,
    Optimization,
    Strategy,
    Tactic,
    Technique,
    Method,
}

/// Learning contribution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningContribution {
    pub contribution_id: String,
    pub from_agent: String,
    pub to_agent: String,
    pub knowledge_items: Vec<String>,
    pub impact_score: f64,
}

/// Collaborative learner
pub struct CollaborativeLearner {
    pub knowledge_base: HashMap<String, KnowledgeItem>,
    pub contributions: HashMap<String, Vec<LearningContribution>>,
    pub agent_reputation: HashMap<String, f64>,
}

impl CollaborativeLearner {
    pub fn new() -> Self {
        Self {
            knowledge_base: HashMap::new(),
            contributions: HashMap::new(),
            agent_reputation: HashMap::new(),
        }
    }

    pub fn share_knowledge(&mut self, agent_id: String, item: KnowledgeItem) {
        self.knowledge_base.insert(item.item_id.clone(), item.clone());
        
        self.agent_reputation
            .entry(agent_id.clone())
            .and_modify(|rep| *rep += 0.01)
            .or_insert(0.5);
    }

    pub fn query_knowledge(&self, query: &str, agent_id: &str) -> Vec<KnowledgeItem> {
        let agent_rep = self.agent_reputation.get(agent_id).copied().unwrap_or(0.5);
        
        self.knowledge_base
            .values()
            .filter(|item| {
                item.content.to_lowercase().contains(&query.to_lowercase())
                    && item.confidence >= agent_rep
            })
            .cloned()
            .collect()
    }

    pub fn contribute_to_agent(
        &mut self,
        from_agent: String,
        to_agent: String,
        knowledge_items: Vec<String>,
    ) -> LearningContribution {
        let contribution = LearningContribution {
            contribution_id: format!("cont-{}", chrono::Utc::now().timestamp_millis()),
            from_agent: from_agent.clone(),
            to_agent: to_agent.clone(),
            knowledge_items: knowledge_items.clone(),
            impact_score: self.calculate_impact(&from_agent, &to_agent, &knowledge_items),
        };
        
        self.contributions
            .entry(to_agent.clone())
            .or_insert_with(Vec::new)
            .push(contribution.clone());
        
        contribution
    }

    pub fn aggregate_learnings(&self, domain: &str) -> AggregatedLearning {
        let relevant_items: Vec<_> = self.knowledge_base
            .values()
            .filter(|item| item.content.to_lowercase().contains(&domain.to_lowercase()))
            .collect();
        
        let total_confidence: f64 = relevant_items.iter().map(|i| i.confidence).sum();
        let avg_confidence = if !relevant_items.is_empty() {
            total_confidence / relevant_items.len() as f64
        } else {
            0.0
        };
        
        AggregatedLearning {
            domain: domain.to_string(),
            item_count: relevant_items.len(),
            avg_confidence,
            top_contributors: self.get_top_contributors(&relevant_items),
        }
    }

    fn calculate_impact(&self, from_agent: &str, to_agent: &str, items: &[String]) -> f64 {
        let from_rep = self.agent_reputation.get(from_agent).copied().unwrap_or(0.5);
        let to_rep = self.agent_reputation.get(to_agent).copied().unwrap_or(0.5);
        let item_count = items.len() as f64;
        
        (from_rep * item_count) / (to_rep + 0.1)
    }

    fn get_top_contributors(&self, items: &[&KnowledgeItem]) -> Vec<String> {
        let mut contributor_counts: HashMap<String, u32> = HashMap::new();
        
        for item in items {
            *contributor_counts.entry(item.agent_id.clone()).or_insert(0) += 1;
        }
        
        let mut contributors: Vec<_> = contributor_counts.into_iter().collect();
        contributors.sort_by(|a, b| b.1.cmp(&a.1));
        
        contributors.into_iter().take(5).map(|(id, _)| id).collect()
    }
}

impl Default for CollaborativeLearner {
    fn default() -> Self {
        Self::new()
    }
}

/// Aggregated learning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AggregatedLearning {
    pub domain: String,
    pub item_count: usize,
    pub avg_confidence: f64,
    pub top_contributors: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_collaborative_learner() {
        let mut learner = CollaborativeLearner::new();
        let item = KnowledgeItem {
            item_id: "test-item".to_string(),
            agent_id: "agent-1".to_string(),
            knowledge_type: KnowledgeType::Pattern,
            content: "Test pattern".to_string(),
            confidence: 0.8,
            usage_count: 0,
            timestamp: chrono::Utc::now().timestamp(),
        };
        
        learner.share_knowledge("agent-1".to_string(), item);
        assert_eq!(learner.knowledge_base.len(), 1);
    }
}
