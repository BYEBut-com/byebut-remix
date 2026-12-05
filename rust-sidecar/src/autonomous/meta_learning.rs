//! Meta-Learning System for Continuous Agent Improvement
//!
//! This module provides:
//! - Learning from past experiences
//! - Performance pattern recognition
//! - Adaptive strategy selection
//! - Knowledge consolidation
//! - Transfer learning between tasks
//! - Continuous model improvement

use crate::error::Result;
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Learning experience
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningExperience {
    pub experience_id: String,
    pub timestamp: String,
    pub task_type: String,
    pub strategy_used: String,
    pub outcome: TaskOutcome,
    pub performance_metrics: PerformanceMetrics,
    pub context: TaskContext,
    pub lessons_learned: Vec<String>,
    pub confidence_before: f32,
    pub confidence_after: f32,
}

/// Task outcome
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TaskOutcome {
    Success,
    PartialSuccess,
    Failure,
    Timeout,
    Error,
}

/// Performance metrics for a task
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub execution_time_ms: u64,
    pub memory_used_mb: usize,
    pub cpu_usage_percent: f32,
    pub quality_score: f32,
    pub efficiency_score: f32,
    pub resource_utilization: f32,
}

/// Task context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskContext {
    pub task_complexity: f32,
    pub domain: String,
    pub dependencies: Vec<String>,
    pub constraints: Vec<String>,
    pub available_resources: f32,
}

/// Learning strategy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningStrategy {
    pub strategy_id: String,
    pub name: String,
    pub description: String,
    pub success_rate: f32,
    pub average_performance: f32,
    pub best_for_domains: Vec<String>,
    pub last_updated: String,
}

/// Meta-learning configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaLearningConfig {
    pub max_experiences: usize,
    pub learning_rate: f32,
    pub adaptation_threshold: f32,
    pub consolidation_interval_ms: u64,
    pub enable_transfer_learning: bool,
    pub pattern_recognition_enabled: bool,
}

impl Default for MetaLearningConfig {
    fn default() -> Self {
        Self {
            max_experiences: 1000,
            learning_rate: 0.1,
            adaptation_threshold: 0.7,
            consolidation_interval_ms: 3600000, // 1 hour
            enable_transfer_learning: true,
            pattern_recognition_enabled: true,
        }
    }
}

/// Meta-learning engine
pub struct MetaLearningEngine {
    config: MetaLearningConfig,
    llm_client: Arc<AdvancedLLMClient>,
    experiences: Arc<RwLock<VecDeque<LearningExperience>>>,
    strategies: Arc<RwLock<HashMap<String, LearningStrategy>>>,
    performance_history: Arc<RwLock<VecDeque<f32>>>,
    learning_patterns: Arc<RwLock<HashMap<String, Pattern>>>,
}

/// Learning pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Pattern {
    pattern_id: String,
    pattern_type: PatternType,
    frequency: usize,
    success_rate: f32,
    contexts: Vec<TaskContext>,
    last_observed: String,
}

/// Pattern type
#[derive(Debug, Clone, Serialize, Deserialize)]
enum PatternType {
    Success,
    Failure,
    Efficiency,
    Quality,
    Resource,
}

impl MetaLearningEngine {
    pub fn new(config: MetaLearningConfig, llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self {
            config,
            llm_client,
            experiences: Arc::new(RwLock::new(VecDeque::with_capacity(1000))),
            strategies: Arc::new(RwLock::new(HashMap::new())),
            performance_history: Arc::new(RwLock::new(VecDeque::with_capacity(100))),
            learning_patterns: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Record a learning experience
    pub async fn record_experience(&self, experience: LearningExperience) -> Result<()> {
        // Add to experiences
        {
            let mut experiences = self.experiences.write().await;
            experiences.push_back(experience.clone());
            if experiences.len() > self.config.max_experiences {
                experiences.pop_front();
            }
        }

        // Update performance history
        {
            let mut history = self.performance_history.write().await;
            history.push_back(experience.performance_metrics.quality_score);
            if history.len() > 100 {
                history.pop_front();
            }
        }

        // Update strategy performance
        self.update_strategy_performance(&experience).await?;

        // Extract and update patterns
        if self.config.pattern_recognition_enabled {
            self.extract_patterns(&experience).await?;
        }

        Ok(())
    }

    /// Update strategy performance based on experience
    async fn update_strategy_performance(&self, experience: &LearningExperience) -> Result<()> {
        let mut strategies = self.strategies.write().await;

        let strategy = strategies
            .entry(experience.strategy_used.clone())
            .or_insert_with(|| LearningStrategy {
                strategy_id: format!("strategy-{}", uuid::Uuid::new_v4()),
                name: experience.strategy_used.clone(),
                description: format!("Strategy for {}", experience.task_type),
                success_rate: 0.0,
                average_performance: 0.0,
                best_for_domains: vec![],
                last_updated: chrono::Utc::now().to_rfc3339(),
            });

        // Update success rate with exponential moving average
        let success = experience.outcome == TaskOutcome::Success;
        let new_success_rate = strategy.success_rate * (1.0 - self.config.learning_rate)
            + if success { 1.0 } else { 0.0 } * self.config.learning_rate;
        strategy.success_rate = new_success_rate;

        // Update average performance
        let new_performance = strategy.average_performance * (1.0 - self.config.learning_rate)
            + experience.performance_metrics.quality_score * self.config.learning_rate;
        strategy.average_performance = new_performance;

        // Update domain preferences
        if !strategy
            .best_for_domains
            .contains(&experience.context.domain)
        {
            strategy
                .best_for_domains
                .push(experience.context.domain.clone());
        }

        strategy.last_updated = chrono::Utc::now().to_rfc3339();

        Ok(())
    }

    /// Extract learning patterns from experience
    async fn extract_patterns(&self, experience: &LearningExperience) -> Result<()> {
        let mut patterns = self.learning_patterns.write().await;

        // Success pattern
        if experience.outcome == TaskOutcome::Success {
            let pattern_id = format!("success-{}", experience.task_type);
            let pattern = patterns
                .entry(pattern_id.clone())
                .or_insert_with(|| Pattern {
                    pattern_id: pattern_id.clone(),
                    pattern_type: PatternType::Success,
                    frequency: 0,
                    success_rate: 0.0,
                    contexts: vec![],
                    last_observed: chrono::Utc::now().to_rfc3339(),
                });

            pattern.frequency += 1;
            pattern.success_rate = (pattern.success_rate * (pattern.frequency - 1) as f32 + 1.0)
                / pattern.frequency as f32;
            pattern.contexts.push(experience.context.clone());
            pattern.last_observed = chrono::Utc::now().to_rfc3339();
        }

        // Failure pattern
        if experience.outcome == TaskOutcome::Failure {
            let pattern_id = format!("failure-{}", experience.task_type);
            let pattern = patterns
                .entry(pattern_id.clone())
                .or_insert_with(|| Pattern {
                    pattern_id: pattern_id.clone(),
                    pattern_type: PatternType::Failure,
                    frequency: 0,
                    success_rate: 0.0,
                    contexts: vec![],
                    last_observed: chrono::Utc::now().to_rfc3339(),
                });

            pattern.frequency += 1;
            pattern.success_rate = (pattern.success_rate * (pattern.frequency - 1) as f32 + 0.0)
                / pattern.frequency as f32;
            pattern.contexts.push(experience.context.clone());
            pattern.last_observed = chrono::Utc::now().to_rfc3339();
        }

        Ok(())
    }

    /// Recommend best strategy for a task
    pub async fn recommend_strategy(
        &self,
        _task_type: &str,
        context: &TaskContext,
    ) -> Result<String> {
        let strategies = self.strategies.read().await;

        // Find strategies that have worked well for this domain
        let relevant_strategies: Vec<&LearningStrategy> = strategies
            .values()
            .filter(|s| s.best_for_domains.contains(&context.domain))
            .collect();

        if relevant_strategies.is_empty() {
            // If no domain-specific strategies, return the best overall strategy
            let best_strategy = strategies
                .values()
                .max_by(|a, b| {
                    a.success_rate
                        .partial_cmp(&b.success_rate)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
                .map(|s| s.name.clone())
                .unwrap_or_else(|| "default".to_string());
            return Ok(best_strategy);
        }

        // Select the best strategy from relevant ones
        let best_strategy = relevant_strategies
            .iter()
            .max_by(|a, b| {
                a.success_rate
                    .partial_cmp(&b.success_rate)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|s| s.name.clone())
            .unwrap_or_else(|| "default".to_string());

        Ok(best_strategy)
    }

    /// Get top performing domains
    async fn get_top_domains(&self) -> Vec<String> {
        let strategies = self.strategies.read().await;
        let mut domain_scores: HashMap<String, f32> = HashMap::new();

        for strategy in strategies.values() {
            for domain in &strategy.best_for_domains {
                *domain_scores.entry(domain.clone()).or_insert(0.0) += strategy.success_rate;
            }
        }

        let mut domains: Vec<(String, f32)> = domain_scores.into_iter().collect();
        domains.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        domains.into_iter().take(5).map(|(d, _)| d).collect()
    }

    /// Get learning insights
    pub async fn get_learning_insights(&self) -> Result<LearningInsights> {
        let experiences = self.experiences.read().await;
        let strategies = self.strategies.read().await;
        let history = self.performance_history.read().await;

        let total_experiences = experiences.len();
        let success_rate = if total_experiences > 0 {
            experiences
                .iter()
                .filter(|e| e.outcome == TaskOutcome::Success)
                .count() as f32
                / total_experiences as f32
        } else {
            0.0
        };

        let average_quality = if !history.is_empty() {
            history.iter().sum::<f32>() / history.len() as f32
        } else {
            0.0
        };

        let learning_trend = if history.len() >= 10 {
            let recent: f32 = history.iter().rev().take(5).sum::<f32>() / 5.0;
            let older: f32 = history.iter().take(5).sum::<f32>() / 5.0;
            recent - older
        } else {
            0.0
        };

        let best_strategies: Vec<String> = strategies
            .values()
            .filter(|s| s.success_rate > 0.7)
            .map(|s| s.name.clone())
            .collect();

        Ok(LearningInsights {
            total_experiences,
            success_rate,
            average_quality,
            learning_trend,
            best_strategies,
            top_domains: self.get_top_domains().await,
            improvement_suggestions: vec![], // Will be filled separately
        })
    }

    /// Generate improvement suggestions using LLM
    pub async fn generate_improvement_suggestions(
        &self,
        insights: &LearningInsights,
    ) -> Result<Vec<String>> {
        let system_prompt = "You are a meta-learning AI. Analyze the learning insights and provide specific suggestions for improving the agent's performance.";
        let user_prompt = format!(
            "Learning Insights:\n\
            - Total experiences: {}\n\
            - Success rate: {:.2}\n\
            - Average quality: {:.2}\n\
            - Learning trend: {:.2}\n\
            - Best strategies: {:?}\n\
            - Top domains: {:?}\n\n\
            Provide 3-5 specific improvement suggestions.",
            insights.total_experiences,
            insights.success_rate,
            insights.average_quality,
            insights.learning_trend,
            insights.best_strategies,
            insights.top_domains
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.5,
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        Ok(result
            .content
            .lines()
            .filter(|line| !line.trim().is_empty())
            .map(|line| line.trim().to_string())
            .collect())
    }

    /// Consolidate learning experiences
    pub async fn consolidate_learning(&self) -> Result<ConsolidationResult> {
        let experiences = self.experiences.read().await;
        let strategies = self.strategies.read().await;

        // Identify successful patterns
        let successful_patterns: Vec<&LearningExperience> = experiences
            .iter()
            .filter(|e| {
                e.outcome == TaskOutcome::Success && e.performance_metrics.quality_score > 0.8
            })
            .collect();

        // Identify areas for improvement
        let improvement_areas: Vec<&LearningExperience> = experiences
            .iter()
            .filter(|e| {
                e.outcome == TaskOutcome::Failure || e.performance_metrics.quality_score < 0.5
            })
            .collect();

        let consolidated_knowledge = self.summarize_knowledge(&successful_patterns).await?;
        let improvement_plan = self.create_improvement_plan(&improvement_areas).await?;

        Ok(ConsolidationResult {
            consolidated_knowledge,
            improvement_plan,
            strategies_updated: strategies.len(),
            experiences_processed: experiences.len(),
            timestamp: chrono::Utc::now().to_rfc3339(),
        })
    }

    /// Summarize knowledge from successful experiences
    async fn summarize_knowledge(&self, experiences: &[&LearningExperience]) -> Result<String> {
        if experiences.is_empty() {
            return Ok("No successful experiences to consolidate".to_string());
        }

        let system_prompt = "You are a knowledge consolidation AI. Summarize the key lessons and patterns from successful learning experiences.";
        let user_prompt = format!(
            "Successful experiences: {}\n\nSummarize the key lessons learned and successful patterns.",
            serde_json::to_string_pretty(experiences)?
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.3,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Create improvement plan from failed experiences
    async fn create_improvement_plan(&self, experiences: &[&LearningExperience]) -> Result<String> {
        if experiences.is_empty() {
            return Ok("No improvement areas identified".to_string());
        }

        let system_prompt = "You are an improvement planning AI. Analyze failed or poor-performing experiences and create a concrete improvement plan.";
        let user_prompt = format!(
            "Areas for improvement: {}\n\nCreate a specific improvement plan to address these issues.",
            serde_json::to_string_pretty(experiences)?
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.4,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Transfer learning between domains
    pub async fn transfer_learning(
        &self,
        source_domain: &str,
        target_domain: &str,
    ) -> Result<TransferResult> {
        if !self.config.enable_transfer_learning {
            return Ok(TransferResult {
                transferred_knowledge: "Transfer learning disabled".to_string(),
                confidence: 0.0,
                applicable_strategies: vec![],
            });
        }

        let strategies = self.strategies.read().await;

        // Find successful strategies in source domain
        let source_strategies: Vec<&LearningStrategy> = strategies
            .values()
            .filter(|s| {
                s.best_for_domains.contains(&source_domain.to_string()) && s.success_rate > 0.7
            })
            .collect();

        if source_strategies.is_empty() {
            return Ok(TransferResult {
                transferred_knowledge: format!(
                    "No successful strategies found in source domain: {}",
                    source_domain
                ),
                confidence: 0.0,
                applicable_strategies: vec![],
            });
        }

        // Generate transfer learning analysis
        let system_prompt = "You are a transfer learning AI. Analyze successful strategies from a source domain and determine their applicability to a target domain.";
        let user_prompt = format!(
            "Source domain: {}\nTarget domain: {}\nSuccessful strategies: {:?}\n\nAnalyze transferability and provide recommendations.",
            source_domain, target_domain, source_strategies
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.5,
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        let applicable_strategies: Vec<String> =
            source_strategies.iter().map(|s| s.name.clone()).collect();

        Ok(TransferResult {
            transferred_knowledge: result.content,
            confidence: 0.7, // Default confidence for transfer learning
            applicable_strategies,
        })
    }
}

/// Learning insights
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningInsights {
    pub total_experiences: usize,
    pub success_rate: f32,
    pub average_quality: f32,
    pub learning_trend: f32,
    pub best_strategies: Vec<String>,
    pub top_domains: Vec<String>,
    pub improvement_suggestions: Vec<String>,
}

/// Consolidation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsolidationResult {
    pub consolidated_knowledge: String,
    pub improvement_plan: String,
    pub strategies_updated: usize,
    pub experiences_processed: usize,
    pub timestamp: String,
}

/// Transfer learning result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferResult {
    pub transferred_knowledge: String,
    pub confidence: f32,
    pub applicable_strategies: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_meta_learning_config_default() {
        let config = MetaLearningConfig::default();
        assert_eq!(config.max_experiences, 1000);
        assert_eq!(config.learning_rate, 0.1);
        assert!(config.enable_transfer_learning);
    }
}
