//! Unified Orchestrator
//!
//! This module provides the central coordination for both SwarmOrchestrator and
//! MultiAgentSystem, enabling them to work together with shared knowledge context.

use crate::error::Result;
use crate::integration::knowledge_bridge::{
    AgentTask, AgentType, EnhancedAgentContext, KnowledgeBridge,
};
use crate::llm_integration::AdvancedLLMClient;
use crate::swarm::multi_agent_system::{
    AgentTask as MultiAgentTask, CollaborationPattern, MultiAgentSystem,
};
use crate::swarm::{SwarmMessage, SwarmOrchestrator};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Unified task that can be handled by either system
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedTask {
    pub task_id: String,
    pub description: String,
    pub agent_type: AgentType,
    pub context: HashMap<String, String>,
    pub priority: f32,
    pub requires_collaboration: bool,
}

/// Unified task result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedTaskResult {
    pub task_id: String,
    pub system_used: AgentSystem,
    pub success: bool,
    pub output: String,
    pub confidence: f64,
    pub execution_time_ms: u64,
    pub knowledge_used: bool,
}

/// Agent system type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AgentSystem {
    Swarm,
    MultiAgent,
    Hybrid,
}

/// Unified Orchestrator
pub struct UnifiedOrchestrator {
    swarm_orchestrator: Arc<SwarmOrchestrator>,
    multi_agent_system: Arc<RwLock<MultiAgentSystem>>,
    knowledge_bridge: Arc<KnowledgeBridge>,
    #[allow(dead_code)]
    llm_client: Arc<AdvancedLLMClient>,
    task_history: Arc<RwLock<Vec<UnifiedTaskResult>>>,
}

impl UnifiedOrchestrator {
    pub fn new(
        swarm_orchestrator: Arc<SwarmOrchestrator>,
        llm_client: Arc<AdvancedLLMClient>,
        knowledge_bridge: Arc<KnowledgeBridge>,
    ) -> Self {
        let multi_agent_system = Arc::new(RwLock::new(MultiAgentSystem::new(
            CollaborationPattern::Swarm,
            llm_client.clone(),
        )));

        Self {
            swarm_orchestrator,
            multi_agent_system,
            knowledge_bridge,
            llm_client,
            task_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Execute a unified task
    pub async fn execute_task(&self, task: UnifiedTask) -> Result<UnifiedTaskResult> {
        let start = std::time::Instant::now();

        // Get enhanced context from knowledge bridge
        let agent_task = AgentTask {
            task_id: task.task_id.clone(),
            agent_type: task.agent_type.clone(),
            description: task.description.clone(),
            context: task.context.clone(),
            priority: task.priority,
        };

        let enhanced_context = self
            .knowledge_bridge
            .get_context_for_agent(&agent_task)
            .await?;

        // Decide which system to use
        let system = self.select_agent_system(&task, &enhanced_context).await?;

        // Execute with the selected system
        let result = match system {
            AgentSystem::Swarm => self.execute_with_swarm(&task, &enhanced_context).await?,
            AgentSystem::MultiAgent => {
                self.execute_with_multi_agent(&task, &enhanced_context)
                    .await?
            }
            AgentSystem::Hybrid => self.execute_with_hybrid(&task, &enhanced_context).await?,
        };

        let execution_time = start.elapsed().as_millis() as u64;

        // Learn from the result
        self.knowledge_bridge
            .learn_from_decision(
                &agent_task,
                &result.output,
                if result.success { "success" } else { "failure" },
                result.confidence,
            )
            .await?;

        // Store in history
        let task_result = UnifiedTaskResult {
            task_id: task.task_id.clone(),
            system_used: system,
            success: result.success,
            output: result.output,
            confidence: result.confidence,
            execution_time_ms: execution_time,
            knowledge_used: true,
        };

        let mut history = self.task_history.write().await;
        history.push(task_result.clone());

        Ok(task_result)
    }

    /// Select which agent system to use
    async fn select_agent_system(
        &self,
        task: &UnifiedTask,
        context: &EnhancedAgentContext,
    ) -> Result<AgentSystem> {
        // Simple selection logic - can be enhanced with ML
        if task.requires_collaboration {
            return Ok(AgentSystem::Hybrid);
        }

        // Use Swarm for domain-specific tasks
        match task.agent_type {
            AgentType::Architect | AgentType::Developer | AgentType::Security => {
                Ok(AgentSystem::MultiAgent)
            }
            AgentType::Coordinator | AgentType::Generalist => Ok(AgentSystem::Swarm),
            _ => {
                // Use system with higher confidence from knowledge
                if context.knowledge_response.confidence > 0.7 {
                    Ok(AgentSystem::MultiAgent)
                } else {
                    Ok(AgentSystem::Swarm)
                }
            }
        }
    }

    /// Execute task with Swarm system
    async fn execute_with_swarm(
        &self,
        task: &UnifiedTask,
        _context: &EnhancedAgentContext,
    ) -> Result<UnifiedTaskResult> {
        // Convert to Swarm message (using CurfewCheck as a generic task payload)
        let swarm_message = SwarmMessage {
            correlation_id: crate::swarm::CorrelationId(task.task_id.clone()),
            tenant_id: "default".to_string(),
            recipient: None, // Send to all agents
            payload: crate::swarm::SwarmMessagePayload::CurfewCheck {
                user_id: "agent".to_string(),
                device_id: task.task_id.clone(),
                timestamp: chrono::Utc::now().to_rfc3339(),
                requested_action: task.description.clone(),
            },
            priority: crate::swarm::MessagePriority::Normal,
            sender: crate::swarm::AgentRole::Orchestrator,
            timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
        };

        // Execute with swarm
        let decisions = self.swarm_orchestrator.dispatch(swarm_message).await;

        // Aggregate results
        let success = !decisions.is_empty()
            && decisions
                .iter()
                .all(|d| d.was_executed || !d.requires_user_approval);
        let output = if decisions.is_empty() {
            "No swarm agents available".to_string()
        } else {
            decisions
                .iter()
                .map(|d| format!("{}: {}", d.agent_role, d.action_proposed))
                .collect::<Vec<_>>()
                .join("\n")
        };

        let confidence = if decisions.is_empty() {
            0.0
        } else {
            decisions.iter().map(|d| d.confidence).sum::<f64>() / decisions.len() as f64
        };

        Ok(UnifiedTaskResult {
            task_id: task.task_id.clone(),
            system_used: AgentSystem::Swarm,
            success,
            output,
            confidence,
            execution_time_ms: 0, // Would track actual time
            knowledge_used: true,
        })
    }

    /// Execute task with MultiAgent system
    async fn execute_with_multi_agent(
        &self,
        task: &UnifiedTask,
        _context: &EnhancedAgentContext,
    ) -> Result<UnifiedTaskResult> {
        // Convert to MultiAgent task
        let multi_task = MultiAgentTask {
            task_id: task.task_id.clone(),
            task_type: format!("{:?}", task.agent_type),
            description: task.description.clone(),
            priority: task.priority,
            required_roles: vec![],
            context: task.context.clone(),
            dependencies: vec![],
            deadline: None,
            created_at: chrono::Utc::now().to_rfc3339(),
        };

        // Execute with multi-agent system
        let results = {
            let mas = self.multi_agent_system.read().await;
            mas.execute_task(&multi_task).await?
        };

        // Aggregate results
        let success = !results.is_empty() && results.iter().all(|r| r.success);
        let output = if results.is_empty() {
            "No multi-agents available".to_string()
        } else {
            results
                .iter()
                .map(|r| format!("Agent {}: {}", r.agent_id, r.output))
                .collect::<Vec<_>>()
                .join("\n")
        };

        let confidence = if results.is_empty() {
            0.0
        } else {
            results
                .iter()
                .map(|r| r.metrics.confidence as f64)
                .sum::<f64>()
                / results.len() as f64
        };

        Ok(UnifiedTaskResult {
            task_id: task.task_id.clone(),
            system_used: AgentSystem::MultiAgent,
            success,
            output,
            confidence,
            execution_time_ms: 0, // Would track actual time
            knowledge_used: true,
        })
    }

    /// Execute task with both systems (Hybrid)
    async fn execute_with_hybrid(
        &self,
        task: &UnifiedTask,
        context: &EnhancedAgentContext,
    ) -> Result<UnifiedTaskResult> {
        // Execute with both systems and combine results
        let swarm_result = self.execute_with_swarm(task, context).await?;
        let multi_result = self.execute_with_multi_agent(task, context).await?;

        // Combine results
        let success = swarm_result.success || multi_result.success;
        let output = format!(
            "SWARM RESULTS:\n{}\n\nMULTI-AGENT RESULTS:\n{}",
            swarm_result.output, multi_result.output
        );

        let confidence = (swarm_result.confidence + multi_result.confidence) / 2.0;

        Ok(UnifiedTaskResult {
            task_id: task.task_id.clone(),
            system_used: AgentSystem::Hybrid,
            success,
            output,
            confidence,
            execution_time_ms: 0, // Would track actual time
            knowledge_used: true,
        })
    }

    /// Get task history
    pub async fn get_task_history(&self) -> Vec<UnifiedTaskResult> {
        let history = self.task_history.read().await;
        history.clone()
    }

    /// Get performance statistics
    pub async fn get_performance_stats(&self) -> PerformanceStats {
        let history = self.task_history.read().await;

        if history.is_empty() {
            return PerformanceStats {
                total_tasks: 0,
                successful_tasks: 0,
                average_confidence: 0.0,
                average_execution_time_ms: 0,
                system_usage: HashMap::new(),
            };
        }

        let successful_tasks = history.iter().filter(|r| r.success).count();
        let average_confidence =
            history.iter().map(|r| r.confidence).sum::<f64>() / history.len() as f64;
        let average_execution_time =
            history.iter().map(|r| r.execution_time_ms).sum::<u64>() / history.len() as u64;

        let mut system_usage: HashMap<String, usize> = HashMap::new();
        for result in history.iter() {
            *system_usage
                .entry(format!("{:?}", result.system_used))
                .or_insert(0) += 1;
        }

        PerformanceStats {
            total_tasks: history.len(),
            successful_tasks,
            average_confidence,
            average_execution_time_ms: average_execution_time,
            system_usage,
        }
    }
}

/// Performance statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceStats {
    pub total_tasks: usize,
    pub successful_tasks: usize,
    pub average_confidence: f64,
    pub average_execution_time_ms: u64,
    pub system_usage: HashMap<String, usize>,
}
