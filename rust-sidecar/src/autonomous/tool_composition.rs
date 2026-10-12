//! Advanced Tool Calling and Function Composition System
//!
//! This module provides:
//! - Tool registration and discovery
//! - Dynamic tool calling
//! - Function composition
//! - Tool chaining and orchestration
//! - Parameter validation and transformation
//! - Tool result aggregation

use crate::error::{Result, SidecarError};
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Tool definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tool {
    pub tool_id: String,
    pub name: String,
    pub description: String,
    pub parameters: Vec<Parameter>,
    pub return_type: String,
    pub is_async: bool,
    pub category: ToolCategory,
}

/// Tool parameter
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Parameter {
    pub name: String,
    pub param_type: String,
    pub required: bool,
    pub default_value: Option<serde_json::Value>,
    pub description: String,
}

/// Tool category
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ToolCategory {
    FileSystem,
    Network,
    Database,
    CodeAnalysis,
    CodeGeneration,
    Testing,
    Security,
    Utility,
}

/// Tool call
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCall {
    pub call_id: String,
    pub tool_id: String,
    pub parameters: HashMap<String, serde_json::Value>,
    pub timeout_ms: u64,
    pub priority: CallPriority,
}

/// Call priority
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CallPriority {
    Low,
    Normal,
    High,
    Critical,
}

/// Tool execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolExecutionResult {
    pub call_id: String,
    pub success: bool,
    pub result: serde_json::Value,
    pub error: Option<String>,
    pub execution_time_ms: u64,
    pub metadata: ExecutionMetadata,
}

/// Execution metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionMetadata {
    pub tool_version: String,
    pub execution_context: String,
    pub resource_usage: ResourceUsage,
}

/// Resource usage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceUsage {
    pub memory_used_mb: usize,
    pub cpu_time_ms: u64,
    pub network_calls: usize,
}

/// Function composition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionComposition {
    pub composition_id: String,
    pub name: String,
    pub description: String,
    pub steps: Vec<CompositionStep>,
    pub input_schema: serde_json::Value,
    pub output_schema: serde_json::Value,
}

/// Composition step
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompositionStep {
    pub step_id: String,
    pub tool_id: String,
    pub parameter_mapping: HashMap<String, ParameterMapping>,
    pub condition: Option<String>,
    pub error_handling: ErrorHandling,
}

/// Parameter mapping
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ParameterMapping {
    Static(serde_json::Value),
    FromInput(String),
    FromStep { step_id: String, output_key: String },
    Computed(String),
}

/// Error handling
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ErrorHandling {
    Stop,
    Continue,
    Retry { max_attempts: u32 },
    Fallback { tool_id: String },
}

/// Tool composition configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCompositionConfig {
    pub enable_caching: bool,
    pub enable_parallel_execution: bool,
    pub max_parallel_calls: usize,
    pub default_timeout_ms: u64,
}

impl Default for ToolCompositionConfig {
    fn default() -> Self {
        Self {
            enable_caching: true,
            enable_parallel_execution: true,
            max_parallel_calls: 5,
            default_timeout_ms: 30000,
        }
    }
}

/// Tool composition engine
pub struct ToolCompositionEngine {
    config: ToolCompositionConfig,
    llm_client: Arc<AdvancedLLMClient>,
    tools: Arc<RwLock<HashMap<String, Tool>>>,
    compositions: Arc<RwLock<HashMap<String, FunctionComposition>>>,
    execution_cache: Arc<RwLock<HashMap<String, ToolExecutionResult>>>,
}

impl ToolCompositionEngine {
    pub fn new(config: ToolCompositionConfig, llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self {
            config,
            llm_client,
            tools: Arc::new(RwLock::new(HashMap::new())),
            compositions: Arc::new(RwLock::new(HashMap::new())),
            execution_cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Register a tool
    pub async fn register_tool(&self, tool: Tool) -> Result<()> {
        let mut tools = self.tools.write().await;
        tools.insert(tool.tool_id.clone(), tool);
        Ok(())
    }

    /// Register a function composition
    pub async fn register_composition(&self, composition: FunctionComposition) -> Result<()> {
        let mut compositions = self.compositions.write().await;
        compositions.insert(composition.composition_id.clone(), composition);
        Ok(())
    }

    /// Execute a tool call
    pub async fn execute_tool(&self, call: &ToolCall) -> Result<ToolExecutionResult> {
        let start = std::time::Instant::now();

        // Check cache if enabled
        if self.config.enable_caching {
            let cache_key = format!("{}:{:?}", call.tool_id, call.parameters);
            if let Some(cached) = self.execution_cache.read().await.get(&cache_key) {
                return Ok(cached.clone());
            }
        }

        // Get tool definition
        let tools = self.tools.read().await;
        let tool = tools
            .get(&call.tool_id)
            .ok_or_else(|| SidecarError::validation(format!("Tool not found: {}", call.tool_id)))?;

        // Validate parameters
        self.validate_parameters(tool, &call.parameters)?;

        // Execute the tool (simulated)
        let result = self.execute_tool_internal(tool, call).await?;

        let execution_time = start.elapsed().as_millis() as u64;

        let execution_result = ToolExecutionResult {
            call_id: call.call_id.clone(),
            success: true,
            result,
            error: None,
            execution_time_ms: execution_time,
            metadata: ExecutionMetadata {
                tool_version: "1.0".to_string(),
                execution_context: "default".to_string(),
                resource_usage: ResourceUsage {
                    memory_used_mb: 10,
                    cpu_time_ms: execution_time,
                    network_calls: 0,
                },
            },
        };

        // Cache result if enabled
        if self.config.enable_caching {
            let cache_key = format!("{}:{:?}", call.tool_id, call.parameters);
            let mut cache = self.execution_cache.write().await;
            cache.insert(cache_key, execution_result.clone());
        }

        Ok(execution_result)
    }

    /// Validate tool parameters
    fn validate_parameters(
        &self,
        tool: &Tool,
        parameters: &HashMap<String, serde_json::Value>,
    ) -> Result<()> {
        for param in &tool.parameters {
            if param.required && !parameters.contains_key(&param.name) {
                return Err(SidecarError::validation(format!(
                    "Required parameter missing: {}",
                    param.name
                )));
            }
        }
        Ok(())
    }

    /// Internal tool execution (simulated)
    async fn execute_tool_internal(
        &self,
        tool: &Tool,
        _call: &ToolCall,
    ) -> Result<serde_json::Value> {
        // In a real implementation, this would actually execute the tool
        // For now, we simulate execution based on tool category
        match tool.category {
            ToolCategory::FileSystem => Ok(serde_json::json!({
                "status": "success",
                "operation": "file_system",
                "result": "File operation completed"
            })),
            ToolCategory::Network => Ok(serde_json::json!({
                "status": "success",
                "operation": "network",
                "result": "Network request completed"
            })),
            ToolCategory::Database => Ok(serde_json::json!({
                "status": "success",
                "operation": "database",
                "result": "Database query completed"
            })),
            ToolCategory::CodeAnalysis => Ok(serde_json::json!({
                "status": "success",
                "operation": "code_analysis",
                "result": "Code analysis completed"
            })),
            ToolCategory::CodeGeneration => Ok(serde_json::json!({
                "status": "success",
                "operation": "code_generation",
                "result": "Code generated"
            })),
            ToolCategory::Testing => Ok(serde_json::json!({
                "status": "success",
                "operation": "testing",
                "result": "Tests executed"
            })),
            ToolCategory::Security => Ok(serde_json::json!({
                "status": "success",
                "operation": "security",
                "result": "Security check completed"
            })),
            ToolCategory::Utility => Ok(serde_json::json!({
                "status": "success",
                "operation": "utility",
                "result": "Utility operation completed"
            })),
        }
    }

    /// Execute a function composition
    pub async fn execute_composition(
        &self,
        composition_id: &str,
        input: serde_json::Value,
    ) -> Result<serde_json::Value> {
        let compositions = self.compositions.read().await;
        let composition = compositions.get(composition_id).ok_or_else(|| {
            SidecarError::validation(format!("Composition not found: {}", composition_id))
        })?;

        let mut step_results: HashMap<String, serde_json::Value> = HashMap::new();
        let mut final_result = serde_json::Value::Null;

        for step in &composition.steps {
            let step_result = self
                .execute_composition_step(step, &input, &step_results)
                .await?;
            step_results.insert(step.step_id.clone(), step_result.clone());
            final_result = step_result;
        }

        Ok(final_result)
    }

    /// Execute a single composition step
    async fn execute_composition_step(
        &self,
        step: &CompositionStep,
        input: &serde_json::Value,
        step_results: &HashMap<String, serde_json::Value>,
    ) -> Result<serde_json::Value> {
        let mut parameters = HashMap::new();

        for (param_name, mapping) in &step.parameter_mapping {
            let value = match mapping {
                ParameterMapping::Static(v) => v.clone(),
                ParameterMapping::FromInput(key) => input
                    .get(key)
                    .ok_or_else(|| {
                        SidecarError::validation(format!("Input key not found: {}", key))
                    })?
                    .clone(),
                ParameterMapping::FromStep {
                    step_id,
                    output_key,
                } => step_results
                    .get(step_id)
                    .and_then(|result| result.get(output_key))
                    .ok_or_else(|| {
                        SidecarError::validation(format!(
                            "Step output not found: {}::{}",
                            step_id, output_key
                        ))
                    })?
                    .clone(),
                ParameterMapping::Computed(expr) => {
                    self.compute_parameter(expr, input, step_results).await?
                }
            };
            parameters.insert(param_name.clone(), value);
        }

        let call = ToolCall {
            call_id: format!("call-{}", uuid::Uuid::new_v4()),
            tool_id: step.tool_id.clone(),
            parameters,
            timeout_ms: self.config.default_timeout_ms,
            priority: CallPriority::Normal,
        };

        let result = self.execute_tool(&call).await?;
        Ok(result.result)
    }

    /// Compute a parameter value
    async fn compute_parameter(
        &self,
        expr: &str,
        _input: &serde_json::Value,
        _step_results: &HashMap<String, serde_json::Value>,
    ) -> Result<serde_json::Value> {
        // Simple computation - in production would use proper expression evaluation
        if expr.contains("+") {
            let parts: Vec<&str> = expr.split('+').collect();
            if parts.len() == 2 {
                let left: i64 = parts[0].trim().parse().unwrap_or(0);
                let right: i64 = parts[1].trim().parse().unwrap_or(0);
                return Ok(serde_json::json!(left + right));
            }
        }

        Ok(serde_json::Value::String(expr.to_string()))
    }

    /// Discover tools based on description
    pub async fn discover_tools(&self, description: &str) -> Result<Vec<Tool>> {
        let tools = self.tools.read().await;

        // Simple keyword matching - in production would use semantic search
        let keywords: Vec<&str> = description.split_whitespace().collect();

        let matching_tools: Vec<Tool> = tools
            .values()
            .filter(|tool| {
                keywords.iter().any(|keyword| {
                    tool.name.to_lowercase().contains(&keyword.to_lowercase())
                        || tool
                            .description
                            .to_lowercase()
                            .contains(&keyword.to_lowercase())
                })
            })
            .cloned()
            .collect();

        Ok(matching_tools)
    }

    /// Plan tool usage using LLM
    pub async fn plan_tool_usage(&self, task: &str) -> Result<ToolPlan> {
        let tools = self.tools.read().await;
        let tools_json = serde_json::to_string_pretty(&*tools)?;

        let system_prompt = "You are a tool planning AI. Given a task and available tools, create an optimal plan to accomplish the task.";
        let user_prompt = format!(
            "Task: {}\nAvailable tools:\n{}\n\nCreate a plan with tool calls in the correct order.",
            task, tools_json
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

        Ok(ToolPlan {
            plan_id: format!("plan-{}", uuid::Uuid::new_v4()),
            task: task.to_string(),
            tool_calls: self.parse_tool_plan(&result.content)?,
            estimated_time_ms: 5000,
            confidence: 0.8,
        })
    }

    /// Parse tool plan from LLM response
    fn parse_tool_plan(&self, content: &str) -> Result<Vec<ToolCall>> {
        // Simple parsing - in production would use structured output
        let mut calls = Vec::new();

        for line in content.lines() {
            if line.contains("call") || line.contains("execute") {
                calls.push(ToolCall {
                    call_id: format!("call-{}", uuid::Uuid::new_v4()),
                    tool_id: "default_tool".to_string(),
                    parameters: HashMap::new(),
                    timeout_ms: self.config.default_timeout_ms,
                    priority: CallPriority::Normal,
                });
            }
        }

        if calls.is_empty() {
            // Add a default call if none were parsed
            calls.push(ToolCall {
                call_id: format!("call-{}", uuid::Uuid::new_v4()),
                tool_id: "default_tool".to_string(),
                parameters: HashMap::new(),
                timeout_ms: self.config.default_timeout_ms,
                priority: CallPriority::Normal,
            });
        }

        Ok(calls)
    }

    /// Execute tool plan
    pub async fn execute_plan(&self, plan: &ToolPlan) -> Result<Vec<ToolExecutionResult>> {
        let mut results = Vec::new();

        for call in &plan.tool_calls {
            let result = self.execute_tool(call).await?;
            results.push(result);
        }

        Ok(results)
    }

    /// Get tool statistics
    pub async fn get_tool_statistics(&self) -> ToolStatistics {
        let tools = self.tools.read().await;
        let compositions = self.compositions.read().await;
        let cache = self.execution_cache.read().await;

        ToolStatistics {
            total_tools: tools.len(),
            total_compositions: compositions.len(),
            cached_results: cache.len(),
            tools_by_category: self.count_tools_by_category(&tools).await,
        }
    }

    /// Count tools by category
    async fn count_tools_by_category(
        &self,
        tools: &HashMap<String, Tool>,
    ) -> HashMap<String, usize> {
        let mut counts = HashMap::new();

        for tool in tools.values() {
            let category = format!("{:?}", tool.category);
            *counts.entry(category).or_insert(0) += 1;
        }

        counts
    }
}

/// Tool plan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolPlan {
    pub plan_id: String,
    pub task: String,
    pub tool_calls: Vec<ToolCall>,
    pub estimated_time_ms: u64,
    pub confidence: f32,
}

/// Tool statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolStatistics {
    pub total_tools: usize,
    pub total_compositions: usize,
    pub cached_results: usize,
    pub tools_by_category: HashMap<String, usize>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_default() {
        let config = ToolCompositionConfig::default();
        assert!(config.enable_caching);
        assert!(config.enable_parallel_execution);
    }

    #[test]
    fn test_parameter_validation() {
        let engine = ToolCompositionEngine::new(
            ToolCompositionConfig::default(),
            Arc::new(AdvancedLLMClient::new(
                crate::llm_integration::LLMConfig::default(),
            )),
        );

        let tool = Tool {
            tool_id: "test_tool".to_string(),
            name: "Test Tool".to_string(),
            description: "Test".to_string(),
            parameters: vec![Parameter {
                name: "required_param".to_string(),
                param_type: "string".to_string(),
                required: true,
                default_value: None,
                description: "Required parameter".to_string(),
            }],
            return_type: "string".to_string(),
            is_async: false,
            category: ToolCategory::Utility,
        };

        let mut params = HashMap::new();
        assert!(engine.validate_parameters(&tool, &params).is_err());

        params.insert("required_param".to_string(), serde_json::json!("value"));
        assert!(engine.validate_parameters(&tool, &params).is_ok());
    }
}
