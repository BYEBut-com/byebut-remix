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
    pub async fn record_decision(&mut self, decision: &crate::knowledge::unified_knowledge_base::AgentDecisionRecord) -> Result<()> {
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
        
