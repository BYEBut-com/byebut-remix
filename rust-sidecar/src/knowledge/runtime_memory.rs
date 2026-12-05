//! Runtime Memory
//!
//! Persistent learning and experience memory for autonomous agents.
//! Records agent experiences, learns from outcomes, and builds patterns
//! for improved decision making over time.

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;

/// Runtime memory status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeMemoryStatus {
    pub total_experiences: usize,
    pub successful_patterns: usize,
    pub failed_attempts: usize,
    pub learned_thresholds: usize,
    pub last_updated: String,
}

/// Agent experience record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentExperience {
    pub experience_id: String,
    pub agent_id: String,
    pub agent_role: String,
    pub task_description: String,
    pub approach_taken: String,
    pub outcome: ExperienceOutcome,
    pub effectiveness: f64,
    pub lessons_learned: Vec<String>,
    pub context: HashMap<String, String>,
    pub timestamp: String,
    pub confidence: f64,
}

/// Experience outcome
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ExperienceOutcome {
    Success,
    PartialSuccess,
    Failure,
    Timeout,
    Error(String),
}

/// Successful pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessfulPattern {
    pub pattern_id: String,
    pub description: String,
    pub task_type: String,
    pub agent_role: String,
    pub approach: String,
    pub success_rate: f64,
    pub total_attempts: usize,
    pub successful_attempts: usize,
    pub context_requirements: Vec<String>,
    pub last_used: String,
}

/// Failed attempt
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailedAttempt {
    pub attempt_id: String,
    pub task_type: String,
    pub agent_role: String,
    pub approach: String,
    pub failure_reason: String,
    pub context: HashMap<String, String>,
    pub timestamp: String,
    pub recurrence_count: usize,
}

/// Learned threshold
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearnedThreshold {
    pub threshold_id: String,
    pub name: String,
    pub domain: String,
    pub current_value: f64,
    pub min_value: f64,
    pub max_value: f64,
    pub confidence: f64,
    pub adjustment_history: Vec<ThresholdAdjustment>,
    pub last_adjusted: String,
}

/// Threshold adjustment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThresholdAdjustment {
    pub old_value: f64,
    pub new_value: f64,
    pub reason: String,
    pub outcome: String,
    pub timestamp: String,
}

/// Runtime context for queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeContext {
    pub similar_past_tasks: Vec<PastTaskResult>,
    pub successful_approaches: Vec<SuccessfulApproach>,
    pub learned_thresholds: HashMap<String, f64>,
    pub risk_factors: Vec<RiskFactor>,
    pub recommendations: Vec<Recommendation>,
}

/// Past task result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PastTaskResult {
    pub task_description: String,
    pub agent_role: String,
    pub approach: String,
    pub outcome: ExperienceOutcome,
    pub effectiveness: f64,
    pub similarity: f64,
    pub timestamp: String,
}

/// Successful approach
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessfulApproach {
    pub approach_name: String,
    pub description: String,
    pub applicable_context: String,
    pub success_rate: f64,
    pub average_effectiveness: f64,
    pub usage_count: usize,
}

/// Risk factor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskFactor {
    pub risk_type: String,
    pub description: String,
    pub mitigation: String,
    pub severity: f64,
    pub probability: f64,
}

/// Recommendation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Recommendation {
    pub recommendation_type: String,
    pub description: String,
    pub confidence: f64,
    pub priority: u8,
    pub rationale: String,
}

/// Runtime Memory
pub struct RuntimeMemory {
    experiences: Vec<AgentExperience>,
    successful_patterns: Vec<SuccessfulPattern>,
    failed_attempts: Vec<FailedAttempt>,
    learned_thresholds: HashMap<String, LearnedThreshold>,
    memory_path: PathBuf,
}

impl Default for RuntimeMemory {
    fn default() -> Self {
        Self::new()
    }
}

impl RuntimeMemory {
    pub fn new() -> Self {
        let memory_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("data")
            .join("runtime_memory.json");

        let mut memory = Self {
            experiences: Vec::new(),
            successful_patterns: Vec::new(),
            failed_attempts: Vec::new(),
            learned_thresholds: HashMap::new(),
            memory_path,
        };

        // Load existing memory if available
        memory.load_memory();

        memory
    }

    /// Record an agent decision experience
    pub async fn record_decision(
        &mut self,
        decision: &crate::knowledge::unified_knowledge_base::AgentDecisionRecord,
    ) -> Result<()> {
        let experience = AgentExperience {
            experience_id: format!("exp-{}", uuid::Uuid::new_v4()),
            agent_id: decision.agent_id.clone(),
            agent_role: decision.agent_role.clone(),
            task_description: decision.task_description.clone(),
            approach_taken: decision.decision.clone(),
            outcome: self.parse_outcome(&decision.outcome),
            effectiveness: decision.confidence,
            lessons_learned: self.extract_lessons(decision),
            context: decision.task_context.clone(),
            timestamp: decision.timestamp.clone(),
            confidence: decision.confidence,
        };

        self.experiences.push(experience.clone());

        // Update patterns based on outcome
        self.update_patterns(&experience).await;

        // Persist memory
        self.persist_memory();

        Ok(())
    }

    /// Parse outcome string to ExperienceOutcome
    fn parse_outcome(&self, outcome: &str) -> ExperienceOutcome {
        let outcome_lower = outcome.to_lowercase();

        if outcome_lower.contains("success") || outcome_lower.contains("completed") {
            ExperienceOutcome::Success
        } else if outcome_lower.contains("partial") || outcome_lower.contains("mostly") {
            ExperienceOutcome::PartialSuccess
        } else if outcome_lower.contains("fail") || outcome_lower.contains("error") {
            ExperienceOutcome::Error(outcome.to_string())
        } else if outcome_lower.contains("timeout") {
            ExperienceOutcome::Timeout
        } else {
            ExperienceOutcome::Failure
        }
    }

    /// Extract lessons from decision
    fn extract_lessons(
        &self,
        decision: &crate::knowledge::unified_knowledge_base::AgentDecisionRecord,
    ) -> Vec<String> {
        let mut lessons = Vec::new();

        // Extract lessons from context used
        if let Some(ref code_ctx) = decision.context_used.code_context {
            if !code_ctx.relevant_modules.is_empty() {
                let modules: Vec<String> = code_ctx
                    .relevant_modules
                    .iter()
                    .map(|m| m.path.clone())
                    .collect();
                lessons.push(format!("Code modules involved: {}", modules.join(", ")));
            }
        }

        if let Some(ref hist_ctx) = decision.context_used.historical_context {
            if !hist_ctx.past_decisions.is_empty() {
                lessons.push(format!(
                    "Historical context: {} past decisions considered",
                    hist_ctx.past_decisions.len()
                ));
            }
        }

        // Extract lessons from confidence
        if decision.confidence > 0.8 {
            lessons.push("High confidence decision - approach validated".to_string());
        } else if decision.confidence < 0.5 {
            lessons.push("Low confidence decision - requires more context".to_string());
        }

        lessons
    }

    /// Update patterns based on experience
    async fn update_patterns(&mut self, experience: &AgentExperience) {
        match experience.outcome {
            ExperienceOutcome::Success | ExperienceOutcome::PartialSuccess => {
                self.update_successful_patterns(experience).await;
            }
            ExperienceOutcome::Failure
            | ExperienceOutcome::Error(_)
            | ExperienceOutcome::Timeout => {
                self.update_failed_attempts(experience).await;
            }
        }
    }

    /// Update successful patterns
    async fn update_successful_patterns(&mut self, experience: &AgentExperience) {
        // Look for existing pattern
        let pattern_key = format!("{}_{}", experience.agent_role, experience.task_description);

        if let Some(pattern) = self
            .successful_patterns
            .iter_mut()
            .find(|p| p.pattern_id == pattern_key)
        {
            // Update existing pattern
            pattern.total_attempts += 1;
            pattern.successful_attempts += 1;
            pattern.success_rate =
                pattern.successful_attempts as f64 / pattern.total_attempts as f64;
            pattern.last_used = experience.timestamp.clone();
        } else {
            // Create new pattern
            self.successful_patterns.push(SuccessfulPattern {
                pattern_id: pattern_key,
                description: format!("Successful approach for: {}", experience.task_description),
                task_type: experience.task_description.clone(),
                agent_role: experience.agent_role.clone(),
                approach: experience.approach_taken.clone(),
                success_rate: 1.0,
                total_attempts: 1,
                successful_attempts: 1,
                context_requirements: experience.context.keys().cloned().collect(),
                last_used: experience.timestamp.clone(),
            });
        }
    }

    /// Update failed attempts
    async fn update_failed_attempts(&mut self, experience: &AgentExperience) {
        // Look for similar failed attempts
        if let Some(failed) = self.failed_attempts.iter_mut().find(|f| {
            f.approach == experience.approach_taken && f.agent_role == experience.agent_role
        }) {
            // Update existing failed attempt
            failed.recurrence_count += 1;
            failed.timestamp = experience.timestamp.clone();
        } else {
            // Create new failed attempt
            self.failed_attempts.push(FailedAttempt {
                attempt_id: format!("failed-{}", uuid::Uuid::new_v4()),
                task_type: experience.task_description.clone(),
                agent_role: experience.agent_role.clone(),
                approach: experience.approach_taken.clone(),
                failure_reason: format!("{:?}", experience.outcome),
                context: experience.context.clone(),
                timestamp: experience.timestamp.clone(),
                recurrence_count: 1,
            });
        }
    }

    /// Get runtime context for a query
    pub async fn get_context_for_query(
        &self,
        query: &str,
        agent_role: &str,
    ) -> Result<RuntimeContext> {
        let query_lower = query.to_lowercase();

        // Find similar past tasks
        let similar_past_tasks: Vec<PastTaskResult> = self
            .experiences
            .iter()
            .filter(|exp| {
                exp.agent_role == agent_role
                    && exp.task_description.to_lowercase().contains(&query_lower)
            })
            .map(|exp| PastTaskResult {
                task_description: exp.task_description.clone(),
                agent_role: exp.agent_role.clone(),
                approach: exp.approach_taken.clone(),
                outcome: exp.outcome.clone(),
                effectiveness: exp.effectiveness,
                similarity: self.calculate_similarity(&exp.task_description, query),
                timestamp: exp.timestamp.clone(),
            })
            .collect();

        // Find successful approaches
        let successful_approaches: Vec<SuccessfulApproach> = self
            .successful_patterns
            .iter()
            .filter(|pattern| {
                pattern.agent_role == agent_role
                    && pattern.task_type.to_lowercase().contains(&query_lower)
            })
            .map(|pattern| SuccessfulApproach {
                approach_name: pattern.approach.clone(),
                description: pattern.description.clone(),
                applicable_context: pattern.context_requirements.join(", "),
                success_rate: pattern.success_rate,
                average_effectiveness: pattern.success_rate, // Simplified
                usage_count: pattern.total_attempts,
            })
            .collect();

        // Get learned thresholds
        let learned_thresholds: HashMap<String, f64> = self
            .learned_thresholds
            .iter()
            .filter(|(domain, _)| domain.to_lowercase().contains(&query_lower))
            .map(|(domain, threshold)| (domain.clone(), threshold.current_value))
            .collect();

        // Extract risk factors
        let risk_factors = self.extract_risk_factors(&query_lower, agent_role);

        // Generate recommendations
        let recommendations =
            self.generate_recommendations(&query_lower, agent_role, &similar_past_tasks);

        Ok(RuntimeContext {
            similar_past_tasks,
            successful_approaches,
            learned_thresholds,
            risk_factors,
            recommendations,
        })
    }

    /// Calculate similarity between two task descriptions
    fn calculate_similarity(&self, task1: &str, task2: &str) -> f64 {
        let words1: HashSet<&str> = task1.split_whitespace().collect();
        let words2: HashSet<&str> = task2.split_whitespace().collect();

        if words1.is_empty() || words2.is_empty() {
            return 0.0;
        }

        let intersection = words1.intersection(&words2).count();
        let union = words1.union(&words2).count();

        if union == 0 {
            0.0
        } else {
            intersection as f64 / union as f64
        }
    }

    /// Extract risk factors
    fn extract_risk_factors(&self, query: &str, agent_role: &str) -> Vec<RiskFactor> {
        let mut risk_factors = Vec::new();

        // Check for recurring failures
        for failed in &self.failed_attempts {
            if failed.agent_role == agent_role
                && failed.task_type.to_lowercase().contains(query)
                && failed.recurrence_count > 2
            {
                risk_factors.push(RiskFactor {
                    risk_type: "recurring_failure".to_string(),
                    description: format!(
                        "Approach '{}' has failed {} times",
                        failed.approach, failed.recurrence_count
                    ),
                    mitigation: "Consider alternative approaches".to_string(),
                    severity: 0.8,
                    probability: failed.recurrence_count as f64
                        / self.failed_attempts.len().max(1) as f64,
                });
            }
        }

        // Check for low confidence patterns
        for pattern in &self.successful_patterns {
            if pattern.agent_role == agent_role
                && pattern.task_type.to_lowercase().contains(query)
                && pattern.success_rate < 0.5
            {
                risk_factors.push(RiskFactor {
                    risk_type: "low_success_rate".to_string(),
                    description: format!(
                        "Pattern '{}' has low success rate: {:.1}%",
                        pattern.approach,
                        pattern.success_rate * 100.0
                    ),
                    mitigation: "Use with caution or consider alternatives".to_string(),
                    severity: 0.6,
                    probability: 1.0 - pattern.success_rate,
                });
            }
        }

        risk_factors
    }

    /// Generate recommendations
    fn generate_recommendations(
        &self,
        query: &str,
        agent_role: &str,
        past_tasks: &[PastTaskResult],
    ) -> Vec<Recommendation> {
        let mut recommendations = Vec::new();

        // Recommend successful approaches
        if let Some(best_approach) = past_tasks
            .iter()
            .filter(|t| matches!(t.outcome, ExperienceOutcome::Success))
            .max_by(|a, b| {
                a.effectiveness
                    .partial_cmp(&b.effectiveness)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
        {
            recommendations.push(Recommendation {
                recommendation_type: "use_successful_approach".to_string(),
                description: format!("Consider using approach: {}", best_approach.approach),
                confidence: best_approach.effectiveness,
                priority: 1,
                rationale: format!(
                    "This approach had {:.1}% effectiveness in similar tasks",
                    best_approach.effectiveness * 100.0
                ),
            });
        }

        // Recommend avoiding failed approaches
        let failed_approaches: Vec<_> = self
            .failed_attempts
            .iter()
            .filter(|f| f.agent_role == agent_role && f.task_type.to_lowercase().contains(query))
            .collect();

        if !failed_approaches.is_empty() {
            let most_failed = failed_approaches
                .iter()
                .max_by_key(|f| f.recurrence_count)
                .unwrap();

            recommendations.push(Recommendation {
                recommendation_type: "avoid_failed_approach".to_string(),
                description: format!("Avoid approach: {}", most_failed.approach),
                confidence: 0.8,
                priority: 2,
                rationale: format!(
                    "This approach has failed {} times",
                    most_failed.recurrence_count
                ),
            });
        }

        // Recommend based on patterns
        for pattern in &self.successful_patterns {
            if pattern.agent_role == agent_role
                && pattern.task_type.to_lowercase().contains(query)
                && pattern.success_rate > 0.7
            {
                recommendations.push(Recommendation {
                    recommendation_type: "follow_pattern".to_string(),
                    description: format!("Follow pattern: {}", pattern.description),
                    confidence: pattern.success_rate,
                    priority: 3,
                    rationale: format!(
                        "Pattern has {:.1}% success rate",
                        pattern.success_rate * 100.0
                    ),
                });
            }
        }

        recommendations.sort_by(|a, b| a.priority.cmp(&b.priority));
        recommendations
    }

    /// Update learned threshold
    pub async fn update_threshold(
        &mut self,
        domain: &str,
        new_value: f64,
        reason: &str,
    ) -> Result<()> {
        let threshold_id = format!("threshold-{}", domain);

        if let Some(threshold) = self.learned_thresholds.get_mut(domain) {
            let old_value = threshold.current_value;
            threshold.current_value = new_value.clamp(threshold.min_value, threshold.max_value);
            threshold.confidence = (threshold.confidence + 0.1).min(1.0);
            threshold.last_adjusted = chrono::Utc::now().to_rfc3339();

            threshold.adjustment_history.push(ThresholdAdjustment {
                old_value,
                new_value: threshold.current_value,
                reason: reason.to_string(),
                outcome: "adjusted".to_string(),
                timestamp: threshold.last_adjusted.clone(),
            });
        } else {
            self.learned_thresholds.insert(
                domain.to_string(),
                LearnedThreshold {
                    threshold_id,
                    name: domain.to_string(),
                    domain: domain.to_string(),
                    current_value: new_value,
                    min_value: 0.0,
                    max_value: 1.0,
                    confidence: 0.5,
                    adjustment_history: vec![ThresholdAdjustment {
                        old_value: 0.5,
                        new_value,
                        reason: reason.to_string(),
                        outcome: "initialized".to_string(),
                        timestamp: chrono::Utc::now().to_rfc3339(),
                    }],
                    last_adjusted: chrono::Utc::now().to_rfc3339(),
                },
            );
        }

        self.persist_memory();
        Ok(())
    }

    /// Get memory status
    pub fn get_status(&self) -> RuntimeMemoryStatus {
        RuntimeMemoryStatus {
            total_experiences: self.experiences.len(),
            successful_patterns: self.successful_patterns.len(),
            failed_attempts: self.failed_attempts.len(),
            learned_thresholds: self.learned_thresholds.len(),
            last_updated: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Load memory from disk
    fn load_memory(&mut self) {
        if let Some(parent) = self.memory_path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        if let Ok(content) = fs::read_to_string(&self.memory_path) {
            if let Ok(data) = serde_json::from_str::<RuntimeMemoryData>(&content) {
                self.experiences = data.experiences;
                self.successful_patterns = data.successful_patterns;
                self.failed_attempts = data.failed_attempts;
                // Convert thresholds map format
                for (key, threshold) in data.learned_thresholds {
                    self.learned_thresholds.insert(key, threshold);
                }
            }
        }
    }

    /// Persist memory to disk
    fn persist_memory(&self) {
        if let Some(parent) = self.memory_path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        let data = RuntimeMemoryData {
            experiences: self.experiences.clone(),
            successful_patterns: self.successful_patterns.clone(),
            failed_attempts: self.failed_attempts.clone(),
            learned_thresholds: self.learned_thresholds.clone(),
        };

        let _ = fs::write(
            &self.memory_path,
            serde_json::to_string_pretty(&data).unwrap_or_default(),
        );
    }
}

/// Serializable memory data
#[derive(Debug, Clone, Serialize, Deserialize)]
struct RuntimeMemoryData {
    experiences: Vec<AgentExperience>,
    successful_patterns: Vec<SuccessfulPattern>,
    failed_attempts: Vec<FailedAttempt>,
    learned_thresholds: HashMap<String, LearnedThreshold>,
}
