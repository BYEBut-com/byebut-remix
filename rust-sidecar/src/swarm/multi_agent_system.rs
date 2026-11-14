//! Multi-Agent Collaboration System
//!
//! This module provides:
//! - Specialized agents with different roles and capabilities
//! - Agent coordination and communication protocols
//! - Task distribution and load balancing
//! - Consensus mechanisms for decision making
//! - Hierarchical and flat collaboration patterns
//! - Agent lifecycle management

use crate::error::{Result, SidecarError};
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{mpsc, RwLock};

/// Agent role types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Hash, Eq)]
pub enum AgentRole {
    Architect,   // System design and architecture
    Developer,   // Code implementation
    Reviewer,    // Code review and quality
    Tester,      // Testing and validation
    Analyst,     // Code analysis and optimization
    Security,    // Security analysis
    Researcher,  // Technology research
    Coordinator, // Task coordination
    Specialist,  // Domain-specific expertise
    Generalist,  // General problem solving
}

/// Agent specialization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentSpecialization {
    pub role: AgentRole,
    pub expertise_areas: Vec<String>,
    pub skill_level: f32, // 0.0 to 1.0
    pub preferred_tasks: Vec<String>,
}

/// Agent state
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AgentState {
    Idle,
    Busy,
    Thinking,
    Waiting,
    Error(String),
}

/// Agent task
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTask {
    pub task_id: String,
    pub task_type: String,
    pub description: String,
    pub priority: f32,
    pub required_roles: Vec<AgentRole>,
    pub context: HashMap<String, String>,
    pub dependencies: Vec<String>,
    pub deadline: Option<String>,
    pub created_at: String,
}

/// Task result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskResult {
    pub task_id: String,
    pub agent_id: String,
    pub success: bool,
    pub output: String,
    pub artifacts: Vec<String>,
    pub metrics: TaskMetrics,
    pub completed_at: String,
}

/// Task metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskMetrics {
    pub duration_ms: u64,
    pub tokens_used: u32,
    pub quality_score: f32,
    pub confidence: f32,
}

/// Agent message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentMessage {
    pub from_agent: String,
    pub to_agent: String,
    pub message_type: MessageType,
    pub content: String,
    pub metadata: HashMap<String, String>,
    pub timestamp: String,
}

/// Message types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum MessageType {
    TaskAssignment,
    TaskCompletion,
    RequestHelp,
    ProvideHelp,
    StatusUpdate,
    Coordination,
    Consensus,
    Error,
}

/// Collaboration pattern
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CollaborationPattern {
    Hierarchical, // Coordinator -> Workers
    PeerToPeer,   // All agents equal
    Pipeline,     // Sequential processing
    Swarm,        // Emergent behavior
    Consensus,    // Voting-based decisions
}

/// Specialized agent
pub struct SpecializedAgent {
    pub agent_id: String,
    pub specialization: AgentSpecialization,
    pub state: Arc<RwLock<AgentState>>,
    pub llm_client: Arc<AdvancedLLMClient>,
    pub message_sender: mpsc::UnboundedSender<AgentMessage>,
    pub task_queue: Arc<RwLock<Vec<AgentTask>>>,
    pub completed_tasks: Arc<RwLock<Vec<TaskResult>>>,
}

impl SpecializedAgent {
    pub fn new(
        agent_id: String,
        specialization: AgentSpecialization,
        llm_client: Arc<AdvancedLLMClient>,
        message_sender: mpsc::UnboundedSender<AgentMessage>,
    ) -> Self {
        Self {
            agent_id,
            specialization,
            state: Arc::new(RwLock::new(AgentState::Idle)),
            llm_client,
            message_sender,
            task_queue: Arc::new(RwLock::new(Vec::new())),
            completed_tasks: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Process a task
    pub async fn process_task(&self, task: &AgentTask) -> Result<TaskResult> {
        let start = std::time::Instant::now();

        // Update state
        *self.state.write().await = AgentState::Busy;

        // Generate task-specific response based on role
        let output = match self.specialization.role {
            AgentRole::Architect => self.process_architect_task(task).await?,
            AgentRole::Developer => self.process_developer_task(task).await?,
            AgentRole::Reviewer => self.process_reviewer_task(task).await?,
            AgentRole::Tester => self.process_tester_task(task).await?,
            AgentRole::Analyst => self.process_analyst_task(task).await?,
            AgentRole::Security => self.process_security_task(task).await?,
            AgentRole::Researcher => self.process_researcher_task(task).await?,
            AgentRole::Coordinator => self.process_coordinator_task(task).await?,
            AgentRole::Specialist => self.process_specialist_task(task).await?,
            AgentRole::Generalist => self.process_generalist_task(task).await?,
        };

        let duration = start.elapsed().as_millis() as u64;

        // Calculate quality score based on role expertise
        let quality_score = self.calculate_quality_score(&output, task).await;

        let result = TaskResult {
            task_id: task.task_id.clone(),
            agent_id: self.agent_id.clone(),
            success: true,
            output,
            artifacts: Vec::new(),
            metrics: TaskMetrics {
                duration_ms: duration,
                tokens_used: 0, // Would be tracked from LLM calls
                quality_score,
                confidence: self.specialization.skill_level,
            },
            completed_at: chrono::Utc::now().to_rfc3339(),
        };

        // Update state back to idle
        *self.state.write().await = AgentState::Idle;

        // Store completed task
        self.completed_tasks.write().await.push(result.clone());

        Ok(result)
    }

    /// Process architect task
    async fn process_architect_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a software architect. Design systems with focus on scalability, maintainability, and best practices. Provide detailed architectural recommendations.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

    /// Process developer task
    async fn process_developer_task(&self, task: &AgentTask) -> Result<String> {
        let language = task
            .context
            .get("language")
            .unwrap_or(&"rust".to_string())
            .clone();
        self.llm_client
            .generate_code(&language, &task.description, None, None)
            .await
    }

    /// Process reviewer task
    async fn process_reviewer_task(&self, task: &AgentTask) -> Result<String> {
        let code = task.context.get("code").unwrap_or(&String::new()).clone();
        let language = task
            .context
            .get("language")
            .unwrap_or(&"rust".to_string())
            .clone();

        let analysis = self
            .llm_client
            .analyze_code(&code, &language, Vec::new())
            .await?;
        Ok(format!(
            "Code Analysis:\nScore: {:.2}\nIssues: {:?}\nSuggestions: {:?}\nSummary: {}",
            analysis.score, analysis.issues, analysis.suggestions, analysis.summary
        ))
    }

    /// Process tester task
    async fn process_tester_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt =
            "You are a QA specialist. Generate comprehensive test cases and testing strategies.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process analyst task
    async fn process_analyst_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a code analyst. Analyze code for performance, maintainability, and optimization opportunities.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process security task
    async fn process_security_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a security expert. Analyze code for vulnerabilities, security issues, and compliance with security best practices.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process researcher task
    async fn process_researcher_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a technology researcher. Research and provide information about technologies, frameworks, and best practices.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process coordinator task
    async fn process_coordinator_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a task coordinator. Break down complex tasks, assign subtasks, and coordinate between different agents.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process specialist task
    async fn process_specialist_task(&self, task: &AgentTask) -> Result<String> {
        let expertise = self
            .specialization
            .expertise_areas
            .first()
            .unwrap_or(&"general".to_string())
            .clone();
        let system_prompt = format!(
            "You are a specialist in {}. Provide expert-level solutions and insights.",
            expertise
        );
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt,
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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Process generalist task
    async fn process_generalist_task(&self, task: &AgentTask) -> Result<String> {
        let system_prompt = "You are a generalist AI assistant. Help with a wide range of tasks using your broad knowledge base.";
        let user_prompt = format!("Task: {}\nContext: {:?}", task.description, task.context);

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

        let result = self
            .llm_client
            .generate(messages, Default::default(), None)
            .await?;
        Ok(result.content)
    }

    /// Calculate quality score for task output
    async fn calculate_quality_score(&self, output: &str, _task: &AgentTask) -> f32 {
        // Simple quality calculation based on output length and task requirements
        let base_score = if output.len() > 50 { 0.7 } else { 0.3 };
        let expertise_boost = self.specialization.skill_level * 0.3;

        (base_score + expertise_boost).min(1.0)
    }

    /// Get current state
    pub async fn get_state(&self) -> AgentState {
        self.state.read().await.clone()
    }

    /// Send message to another agent
    pub async fn send_message(
        &self,
        to_agent: String,
        message_type: MessageType,
        content: String,
        metadata: HashMap<String, String>,
    ) -> Result<()> {
        let message = AgentMessage {
            from_agent: self.agent_id.clone(),
            to_agent,
            message_type,
            content,
            metadata,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };

        self.message_sender
            .send(message)
            .map_err(|_| SidecarError::internal("Failed to send message".to_string()))?;

        Ok(())
    }
}

/// Multi-agent system coordinator
pub struct MultiAgentSystem {
    agents: Arc<RwLock<HashMap<String, SpecializedAgent>>>,
    collaboration_pattern: CollaborationPattern,
    _message_bus: mpsc::UnboundedSender<AgentMessage>,
    task_queue: Arc<RwLock<Vec<AgentTask>>>,
    completed_tasks: Arc<RwLock<Vec<TaskResult>>>,
    _llm_client: Arc<AdvancedLLMClient>,
}

impl MultiAgentSystem {
    pub fn new(
        collaboration_pattern: CollaborationPattern,
        llm_client: Arc<AdvancedLLMClient>,
    ) -> Self {
        let (message_sender, _message_receiver) = mpsc::unbounded_channel();

        Self {
            agents: Arc::new(RwLock::new(HashMap::new())),
            collaboration_pattern,
            _message_bus: message_sender,
            task_queue: Arc::new(RwLock::new(Vec::new())),
            completed_tasks: Arc::new(RwLock::new(Vec::new())),
            _llm_client: llm_client,
        }
    }

    /// Add a specialized agent to the system
    pub async fn add_agent(&self, agent: SpecializedAgent) {
        self.agents
            .write()
            .await
            .insert(agent.agent_id.clone(), agent);
    }

    /// Submit a task to the system
    pub async fn submit_task(&self, task: AgentTask) -> Result<String> {
        self.task_queue.write().await.push(task.clone());
        Ok(task.task_id.clone())
    }

    /// Execute a task using the collaboration pattern
    pub async fn execute_task(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        match self.collaboration_pattern {
            CollaborationPattern::Hierarchical => self.execute_hierarchical(task).await,
            CollaborationPattern::PeerToPeer => self.execute_peer_to_peer(task).await,
            CollaborationPattern::Pipeline => self.execute_pipeline(task).await,
            CollaborationPattern::Swarm => self.execute_swarm(task).await,
            CollaborationPattern::Consensus => self.execute_consensus(task).await,
        }
    }

    /// Hierarchical execution pattern
    async fn execute_hierarchical(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        let agents = self.agents.read().await;

        // Find coordinator agent
        let coordinator = agents
            .values()
            .find(|agent| agent.specialization.role == AgentRole::Coordinator)
            .ok_or_else(|| SidecarError::validation("No coordinator agent found".to_string()))?;

        // Coordinator breaks down task
        let coordinator_result = coordinator.process_task(task).await?;

        // Find specialized agents for subtasks
        let mut results = vec![coordinator_result];

        for required_role in &task.required_roles {
            if let Some(agent) = agents
                .values()
                .find(|a| a.specialization.role == *required_role)
            {
                let result = agent.process_task(task).await?;
                results.push(result);
            }
        }

        Ok(results)
    }

    /// Peer-to-peer execution pattern
    async fn execute_peer_to_peer(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        let agents = self.agents.read().await;
        let mut results = Vec::new();

        // All agents work on the task independently
        for agent in agents.values() {
            if task.required_roles.is_empty()
                || task.required_roles.contains(&agent.specialization.role)
            {
                let result = agent.process_task(task).await?;
                results.push(result);
            }
        }

        Ok(results)
    }

    /// Pipeline execution pattern
    async fn execute_pipeline(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        let agents = self.agents.read().await;
        let mut results = Vec::new();
        let mut context = task.context.clone();

        // Sequential processing through different roles
        let pipeline_order = vec![
            AgentRole::Architect,
            AgentRole::Developer,
            AgentRole::Reviewer,
            AgentRole::Tester,
        ];

        for role in pipeline_order {
            if task.required_roles.is_empty() || task.required_roles.contains(&role) {
                if let Some(agent) = agents.values().find(|a| a.specialization.role == role) {
                    let mut pipeline_task = task.clone();
                    pipeline_task.context = context.clone();

                    let result = agent.process_task(&pipeline_task).await?;
                    context.insert(format!("{:?}_output", role), result.output.clone());
                    results.push(result);
                }
            }
        }

        Ok(results)
    }

    /// Swarm execution pattern (emergent behavior)
    async fn execute_swarm(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        let agents = self.agents.read().await;
        let mut results = Vec::new();

        // Agents self-organize based on task requirements
        for agent in agents.values() {
            // Simple self-selection based on expertise match
            let expertise_match = agent.specialization.expertise_areas.iter().any(|area| {
                task.description
                    .to_lowercase()
                    .contains(&area.to_lowercase())
            });

            if expertise_match || task.required_roles.contains(&agent.specialization.role) {
                let result = agent.process_task(task).await?;
                results.push(result);
            }
        }

        Ok(results)
    }

    /// Consensus execution pattern (voting)
    async fn execute_consensus(&self, task: &AgentTask) -> Result<Vec<TaskResult>> {
        let agents = self.agents.read().await;
        let mut results = Vec::new();

        // All agents provide their solution
        for agent in agents.values() {
            if task.required_roles.is_empty()
                || task.required_roles.contains(&agent.specialization.role)
            {
                let result = agent.process_task(task).await?;
                results.push(result);
            }
        }

        // In a real implementation, we would aggregate and vote on the best solution
        // For now, we return all results with quality scores
        results.sort_by(|a, b| {
            b.metrics
                .quality_score
                .partial_cmp(&a.metrics.quality_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        Ok(results)
    }

    /// Get system status
    pub async fn get_system_status(&self) -> SystemStatus {
        let agents = self.agents.read().await;
        let task_queue = self.task_queue.read().await;
        let completed_tasks = self.completed_tasks.read().await;

        let mut agent_states: HashMap<String, AgentState> = HashMap::new();
        for (id, agent) in agents.iter() {
            agent_states.insert(id.clone(), agent.get_state().await);
        }

        SystemStatus {
            total_agents: agents.len(),
            active_agents: agent_states
                .values()
                .filter(|s| matches!(s, AgentState::Busy))
                .count(),
            pending_tasks: task_queue.len(),
            completed_tasks: completed_tasks.len(),
            collaboration_pattern: self.collaboration_pattern.clone(),
            agent_states,
        }
    }
}

/// System status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemStatus {
    pub total_agents: usize,
    pub active_agents: usize,
    pub pending_tasks: usize,
    pub completed_tasks: usize,
    pub collaboration_pattern: CollaborationPattern,
    pub agent_states: HashMap<String, AgentState>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_agent_specialization_creation() {
        let specialization = AgentSpecialization {
            role: AgentRole::Developer,
            expertise_areas: vec!["rust".to_string(), "typescript".to_string()],
            skill_level: 0.8,
            preferred_tasks: vec!["code_generation".to_string()],
        };

        assert_eq!(specialization.role, AgentRole::Developer);
        assert_eq!(specialization.skill_level, 0.8);
    }
}
