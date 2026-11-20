//! Meta-Learning Module
//!
//! Enables agents to learn how to learn:
//! - Learning to learn
//! - Strategy optimization
//! - Hyperparameter tuning
//! - Model selection
//! - Transfer learning

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Learning strategy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningStrategy {
    pub strategy_id: String,
    pub name: String,
    pub performance: StrategyPerformance,
    pub applicability: Vec<String>,
}

/// Strategy performance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyPerformance {
    pub success_rate: f64,
    pub avg_efficiency: f64,
    pub total_uses: u32,
}

/// Meta-learner
pub struct MetaLearner {
    pub strategies: HashMap<String, LearningStrategy>,
    pub strategy_history: HashMap<String, Vec<String>>,
}

impl MetaLearner {
    pub fn new() -> Self {
        Self {
            strategies: HashMap::new(),
            strategy_history: HashMap::new(),
        }
    }

    pub fn register_strategy(&mut self, strategy: LearningStrategy) {
        self.strategies.insert(strategy.strategy_id.clone(), strategy);
    }

    pub fn select_strategy(&self, task: &str) -> Option<LearningStrategy> {
        self.strategies
            .values()
            .filter(|s| s.applicability.iter().any(|a| task.contains(a)))
            .max_by(|a, b| a.performance.success_rate.partial_cmp(&b.performance.success_rate).unwrap())
            .cloned()
    }

    pub fn update_strategy_performance(
        &mut self,
        strategy_id: &str,
        success: bool,
        efficiency: f64,
    ) {
        if let Some(strategy) = self.strategies.get_mut(strategy_id) {
            let n = strategy.performance.total_uses as f64;
            strategy.performance.success_rate = 
                (strategy.performance.success_rate * n + if success { 1.0 } else { 0.0 }) / (n + 1.0);
            strategy.performance.avg_efficiency = 
                (strategy.performance.avg_efficiency * n + efficiency) / (n + 1.0);
            strategy.performance.total_uses += 1;
        }
    }

    pub fn learn_optimal_hyperparameters(&self, task: &str) -> HashMap<String, f64> {
        let mut params = HashMap::new();
        params.insert("learning_rate".to_string(), 0.01);
        params.insert("batch_size".to_string(), 32.0);
        params.insert("dropout".to_string(), 0.2);
        params
    }

    pub fn transfer_knowledge(&mut self, from_task: &str, to_task: &str) -> bool {
        let strategies: Vec<String> = self.strategy_history
            .get(from_task)
            .map(|s| s.clone())
            .unwrap_or_default();
        
        for strategy_id in strategies {
            if let Some(strategy) = self.strategies.get(&strategy_id) {
                if strategy.applicability.iter().any(|a| to_task.contains(a)) {
                    self.strategy_history
                        .entry(to_task.to_string())
                        .or_insert_with(Vec::new)
                        .push(strategy_id);
                    return true;
                }
            }
        }
        false
    }
}

impl Default for MetaLearner {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_meta_learner() {
        let mut learner = MetaLearner::new();
        let strategy = LearningStrategy {
            strategy_id: "test-strategy".to_string(),
            name: "Test Strategy".to_string(),
            performance: StrategyPerformance {
                success_rate: 0.8,
                avg_efficiency: 0.7,
                total_uses: 10,
            },
            applicability: vec!["test".to_string()],
        };
        learner.register_strategy(strategy);
        assert_eq!(learner.strategies.len(), 1);
    }
}
