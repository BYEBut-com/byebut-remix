//! Knowledge Bridge
//!
//! This module provides the bridge between the UnifiedKnowledgeBase and agent systems.
//! It enables agents to access contextual information from documentation, code analysis,
//! git history, and runtime experiences for informed decision making.

use crate::error::Result;
use crate::knowledge::unified_knowledge_base::{
    UnifiedKnowledgeBase, UnifiedKnowledgeRequest, UnifiedKnowledgeResponse,
};
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Agent type identifiers
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum AgentType {
    Architect,
    Developer,
    Reviewer,
    Security,
    Tester,
    Analyst,
    Coordinator,
    Specialist,
    Generalist,
}

/// Agent task information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTask {
    pub task_id: String,
    pub agent_type: AgentType,
    pub description: String,
    pub context: HashMap<String, String>,
    pub priority: f32,
}

/// Enhanced agent context with knowledge
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnhancedAgentContext {
    pub task: AgentTask,
    pub knowledge_response: UnifiedKnowledgeResponse,
    pub system_prompt: String,
    pub relevant_files: Vec<String>,
    pub recommendations: Vec<String>,
    pub constraints: Vec<String>,
    pub confidence: f64,
}

/// Knowledge Bridge
pub struct KnowledgeBridge {
    knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>,
    #[allow(dead_code)]
    llm_client: Arc<AdvancedLLMClient>,
    cache: Arc<RwLock<HashMap<String, EnhancedAgentContext>>>,
}

impl KnowledgeBridge {
    pub fn new(
        knowledge_base: Arc<RwLock<UnifiedKnowledgeBase>>,
        llm_client: Arc<AdvancedLLMClient>,
    ) -> Self {
        Self {
            knowledge_base,
            llm_client,
            cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Get enhanced context for an agent task
    pub async fn get_context_for_agent(&self, task: &AgentTask) -> Result<EnhancedAgentContext> {
        // Check cache first
        let cache_key = format!("{}_{}", task.task_id, task.description);
        {
            let cache_read = self.cache.read().await;
            if let Some(cached) = cache_read.get(&cache_key) {
                return Ok(cached.clone());
            }
        }

        // Build knowledge request
        let knowledge_request = UnifiedKnowledgeRequest {
            query: task.description.clone(),
            agent_role: format!("{:?}", task.agent_type),
            task_context: task.context.clone(),
            include_code: true,
            include_history: true,
            include_runtime: true,
        };

        // Query knowledge base
        let knowledge_response = {
            let kb = self.knowledge_base.read().await;
            kb.query(knowledge_request).await?
        };

        // Generate system prompt based on agent type and knowledge
        let system_prompt = self
            .generate_system_prompt(task, &knowledge_response)
            .await?;

        // Extract relevant files
        let relevant_files = self.extract_relevant_files(&knowledge_response);

        // Generate recommendations
        let recommendations = self.generate_recommendations(&knowledge_response);

        // Extract constraints
        let constraints = self.extract_constraints(&knowledge_response);

        let enhanced_context = EnhancedAgentContext {
            task: task.clone(),
            knowledge_response,
            system_prompt,
            relevant_files,
            recommendations,
            constraints,
            confidence: 0.7, // Base confidence, would be calculated
        };

        // Cache the result
        {
            let mut cache_write = self.cache.write().await;
            cache_write.insert(cache_key, enhanced_context.clone());
        }

        Ok(enhanced_context)
    }

    /// Generate system prompt for agent based on context
    async fn generate_system_prompt(
        &self,
        task: &AgentTask,
        knowledge: &UnifiedKnowledgeResponse,
    ) -> Result<String> {
        let base_prompt = match task.agent_type {
            AgentType::Architect => {
                "You are a software architect for the ByeBut project. Design systems with focus on scalability, maintainability, and best practices."
            }
            AgentType::Developer => {
                "You are a software developer for the ByeBut project. Write clean, efficient, and well-documented code following the project's conventions."
            }
            AgentType::Reviewer => {
                "You are a code reviewer for the ByeBut project. Review code for quality, security, performance, and adherence to best practices."
            }
            AgentType::Security => {
                "You are a security expert for the ByeBut project. Analyze code for vulnerabilities, security issues, and compliance with security best practices."
            }
            AgentType::Tester => {
                "You are a QA specialist for the ByeBut project. Generate comprehensive test cases and testing strategies."
            }
            AgentType::Analyst => {
                "You are a code analyst for the ByeBut project. Analyze code for performance, maintainability, and optimization opportunities."
            }
            AgentType::Coordinator => {
                "You are a task coordinator for the ByeBut project. Break down complex tasks, assign subtasks, and coordinate between different agents."
            }
            AgentType::Specialist => {
                "You are a domain specialist for the ByeBut project. Provide expert-level solutions and insights in your area of expertise."
            }
            AgentType::Generalist => {
                "You are a generalist AI assistant for the ByeBut project. Help with a wide range of tasks using your broad knowledge base."
            }
        };

        let mut prompt = base_prompt.to_string();

        // Add documentation context
        if !knowledge.documentation.is_empty() {
            prompt.push_str("\n\n## Relevant Documentation\n");
            for doc in knowledge.documentation.iter().take(3) {
                prompt.push_str(&format!("- {}: {}\n", doc.doc.title, doc.doc.summary));
            }
        }

        // Add code context
        if let Some(ref code_ctx) = knowledge.code_context {
            if !code_ctx.relevant_modules.is_empty() {
                prompt.push_str("\n## Relevant Code Modules\n");
                for module in code_ctx.relevant_modules.iter().take(3) {
                    prompt.push_str(&format!(
                        "- {} ({}): {} functions\n",
                        module.path,
                        module.language,
                        module.functions.len()
                    ));
                }
            }
        }

        // Add historical context
        if let Some(ref hist_ctx) = knowledge.historical_context {
            if !hist_ctx.past_decisions.is_empty() {
                prompt.push_str("\n## Past Decisions\n");
                for decision in hist_ctx.past_decisions.iter().take(2) {
                    prompt.push_str(&format!(
                        "- {}: {}\n",
                        decision.description, decision.rationale
                    ));
                }
            }
        }

        // Add runtime context
        if let Some(ref runtime_ctx) = knowledge.runtime_context {
            if !runtime_ctx.successful_approaches.is_empty() {
                prompt.push_str("\n## Successful Approaches\n");
                for approach in runtime_ctx.successful_approaches.iter().take(2) {
                    prompt.push_str(&format!(
                        "- {}: {:.0}% success rate\n",
                        approach.approach_name,
                        approach.success_rate * 100.0
                    ));
                }
            }
        }

        prompt.push_str(&format!("\n## Current Task\n{}\n", task.description));

        Ok(prompt)
    }

    /// Extract relevant files from knowledge response
    fn extract_relevant_files(&self, knowledge: &UnifiedKnowledgeResponse) -> Vec<String> {
        let mut files = Vec::new();

        if let Some(ref code_ctx) = knowledge.code_context {
            for module in &code_ctx.relevant_modules {
                files.push(module.path.clone());
            }
        }

        if let Some(ref hist_ctx) = knowledge.historical_context {
            for commit in &hist_ctx.relevant_commits {
                // Extract file paths from commit message if available
                if commit.message.contains("file:") || commit.message.contains("src/") {
                    files.push(format!("commit: {}", commit.hash));
                }
            }
        }

        files.truncate(10); // Limit to 10 most relevant files
        files
    }

    /// Generate recommendations based on knowledge
    fn generate_recommendations(&self, knowledge: &UnifiedKnowledgeResponse) -> Vec<String> {
        let mut recommendations = Vec::new();

        // Documentation-based recommendations
        if !knowledge.documentation.is_empty() {
            recommendations
                .push("Consult the documented architecture before making changes".to_string());
        }

        // Code-based recommendations
        if let Some(ref code_ctx) = knowledge.code_context {
            if !code_ctx.relevant_modules.is_empty() {
                recommendations.push(format!(
                    "Consider impact on {} related modules",
                    code_ctx.relevant_modules.len()
                ));
            }
        }

        // History-based recommendations
        if let Some(ref hist_ctx) = knowledge.historical_context {
            if !hist_ctx.success_patterns.is_empty() {
                recommendations.push(format!(
                    "Follow {} successful patterns from history",
                    hist_ctx.success_patterns.len()
                ));
            }
        }

        // Runtime-based recommendations
        if let Some(ref runtime_ctx) = knowledge.runtime_context {
            if !runtime_ctx.recommendations.is_empty() {
                for rec in runtime_ctx.recommendations.iter().take(2) {
                    recommendations.push(rec.description.clone());
                }
            }
        }

        recommendations
    }

    /// Extract constraints from knowledge
    fn extract_constraints(&self, knowledge: &UnifiedKnowledgeResponse) -> Vec<String> {
        let mut constraints = Vec::new();

        // Architectural constraints from documentation
        for doc in &knowledge.documentation {
            if format!("{:?}", doc.doc.category) == "Architecture" {
                constraints.push(format!("Architecture constraint: {}", doc.doc.title));
            }
        }

        // Privacy constraints
        for doc in &knowledge.documentation {
            if format!("{:?}", doc.doc.category) == "Privacy" {
                constraints.push(format!("Privacy requirement: {}", doc.doc.title));
            }
        }

        // Code-based constraints
        if let Some(ref code_ctx) = knowledge.code_context {
            for rule in &code_ctx.style_guide.best_practices {
                constraints.push(format!("Best practice: {}", rule));
            }
        }

        constraints
    }

    /// Learn from agent decision
    pub async fn learn_from_decision(
        &self,
        task: &AgentTask,
        decision: &str,
        outcome: &str,
        confidence: f64,
    ) -> Result<()> {
        let decision_record = crate::knowledge::unified_knowledge_base::AgentDecisionRecord {
            agent_id: format!("agent-{}", uuid::Uuid::new_v4()),
            agent_role: format!("{:?}", task.agent_type),
            task_description: task.description.clone(),
            decision: decision.to_string(),
            outcome: outcome.to_string(),
            confidence,
            timestamp: chrono::Utc::now().to_rfc3339(),
            context_used: self.get_context_for_agent(task).await?.knowledge_response,
            task_context: task.context.clone(),
        };

        let kb = self.knowledge_base.write().await;
        kb.learn_from_decision(&decision_record).await?;

        Ok(())
    }

    /// Clear cache
    pub async fn clear_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
    }

    /// Get cache statistics
    pub async fn cache_stats(&self) -> CacheStats {
        let cache = self.cache.read().await;
        CacheStats {
            total_entries: cache.len(),
            cache_size_bytes: std::mem::size_of_val(&*cache) as u64,
        }
    }
}

/// Cache statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub total_entries: usize,
    pub cache_size_bytes: u64,
}
