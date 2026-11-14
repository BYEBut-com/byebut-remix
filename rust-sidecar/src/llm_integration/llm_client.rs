//! Advanced LLM Integration - Multi-provider support for OpenAI, Anthropic, and more
//!
//! This module provides:
//! - Multi-provider LLM support (OpenAI, Anthropic, local models)
//! - Advanced code generation and analysis
//! - Streaming responses for real-time interaction
//! - Function calling and tool use
//! - Context management with RAG support
//! - Rate limiting and cost tracking
//! - Dialogue-aware system prompts (chat vs code modes)

use crate::error::{Result, SidecarError};
use crate::modules::system_prompts::{format_system_prompt, get_few_shots};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{RwLock, Semaphore};

/// LLM Provider types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum LLMProvider {
    OpenAI,
    Anthropic,
    XAI,
    Groq,
    LocalLlama,
    Mistral,
    /// DeepSeek hosted API. Sends prompts to DeepSeek when selected.
    DeepSeek,
    /// DeepSeek-V2 inference using local Candle weights and no model API calls.
    LocalDeepSeek,
    Custom(String),
}

/// Message role
#[derive(Debug, Clone, PartialEq)]
pub enum MessageRole {
    System,
    User,
    Assistant,
    Tool,
}

impl Serialize for MessageRole {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        match self {
            MessageRole::System => serializer.serialize_str("system"),
            MessageRole::User => serializer.serialize_str("user"),
            MessageRole::Assistant => serializer.serialize_str("assistant"),
            MessageRole::Tool => serializer.serialize_str("tool"),
        }
    }
}

impl<'de> Deserialize<'de> for MessageRole {
    fn deserialize<D>(deserializer: D) -> std::result::Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        let s = String::deserialize(deserializer)?;
        match s.to_lowercase().as_str() {
            "system" => Ok(MessageRole::System),
            "user" => Ok(MessageRole::User),
            "assistant" => Ok(MessageRole::Assistant),
            "tool" => Ok(MessageRole::Tool),
            _ => Err(serde::de::Error::custom(format!(
                "Unknown message role: {}",
                s
            ))),
        }
    }
}

/// Chat message
#[derive(Debug, Clone, Deserialize)]
pub struct ChatMessage {
    pub role: MessageRole,
    pub content: String,
    pub tool_calls: Option<Vec<ToolCall>>,
    pub tool_call_id: Option<String>,
}

impl Serialize for ChatMessage {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        use serde::ser::SerializeMap;

        let mut map = serializer.serialize_map(None)?;
        map.serialize_entry("role", &self.role)?;
        map.serialize_entry("content", &self.content)?;

        // Only include tool_calls for non-system roles (Groq doesn't support tool_calls in system messages)
        if self.role != MessageRole::System {
            if let Some(ref tool_calls) = self.tool_calls {
                map.serialize_entry("tool_calls", tool_calls)?;
            }
        }

        if let Some(ref tool_call_id) = self.tool_call_id {
            map.serialize_entry("tool_call_id", tool_call_id)?;
        }

        map.end()
    }
}

/// Tool call
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCall {
    pub id: String,
    pub function: FunctionCall,
}

/// Function call
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionCall {
    pub name: String,
    pub arguments: String,
}

/// Tool definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub parameters: serde_json::Value,
}

/// Generation parameters
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationParams {
    pub temperature: f32,
    pub max_tokens: u32,
    pub top_p: f32,
    pub frequency_penalty: f32,
    pub presence_penalty: f32,
    pub stop_sequences: Vec<String>,
}

impl Default for GenerationParams {
    fn default() -> Self {
        Self {
            temperature: 0.7,
            max_tokens: 2048,
            top_p: 1.0,
            frequency_penalty: 0.0,
            presence_penalty: 0.0,
            stop_sequences: Vec::new(),
        }
    }
}

/// LLM configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LLMConfig {
    pub provider: LLMProvider,
    pub api_key: String,
    pub model: String,
    pub base_url: Option<String>,
    pub max_retries: u32,
    pub timeout_seconds: u64,
    pub rate_limit_rpm: u32,
}

impl Default for LLMConfig {
    fn default() -> Self {
        Self {
            provider: LLMProvider::OpenAI,
            api_key: String::new(),
            model: "gpt-4".to_string(),
            base_url: None,
            max_retries: 3,
            timeout_seconds: 30,
            rate_limit_rpm: 60,
        }
    }
}

/// Generation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationResult {
    pub content: String,
    pub finish_reason: String,
    pub tokens_used: TokenUsage,
    pub tool_calls: Vec<ToolCall>,
    pub model: String,
    pub latency_ms: u64,
}

/// Token usage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenUsage {
    pub prompt_tokens: u32,
    pub completion_tokens: u32,
    pub total_tokens: u32,
}

/// Streaming chunk
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamingChunk {
    pub content: String,
    pub finish_reason: Option<String>,
    pub is_complete: bool,
}

/// Advanced LLM client with multi-provider support
pub struct AdvancedLLMClient {
    config: LLMConfig,
    rate_limiter: Arc<Semaphore>,
    conversation_history: Arc<RwLock<Vec<ChatMessage>>>,
    cost_tracker: Arc<RwLock<CostTracker>>,
    http_client: reqwest::Client,
    local_deepseek:
        Option<Arc<tokio::sync::Mutex<crate::modules::deepseek_loader::DeepSeekEngine>>>,
}

/// Cost tracker
#[derive(Debug, Clone, Serialize, Deserialize)]
struct CostTracker {
    total_tokens: u64,
    total_cost_usd: f64,
    request_count: u64,
}

impl AdvancedLLMClient {
    pub fn new(config: LLMConfig) -> Self {
        let rate_limiter = Arc::new(Semaphore::new(config.rate_limit_rpm as usize));

        let http_client = reqwest::Client::builder()
            .timeout(Duration::from_secs(config.timeout_seconds))
            .build()
            .expect("HTTP client build failed");

        Self {
            config,
            rate_limiter,
            conversation_history: Arc::new(RwLock::new(Vec::new())),
            cost_tracker: Arc::new(RwLock::new(CostTracker {
                total_tokens: 0,
                total_cost_usd: 0.0,
                request_count: 0,
            })),
            http_client,
            local_deepseek: None,
        }
    }

    pub fn new_with_local_deepseek(
        config: LLMConfig,
        engine: crate::modules::deepseek_loader::DeepSeekEngine,
    ) -> Self {
        let mut client = Self::new(config);
        client.local_deepseek = Some(Arc::new(tokio::sync::Mutex::new(engine)));
        client
    }

    /// Generate response with streaming
    pub async fn generate_stream(
        &self,
        messages: Vec<ChatMessage>,
        params: GenerationParams,
        tools: Option<Vec<ToolDefinition>>,
    ) -> Result<tokio::sync::mpsc::Receiver<StreamingChunk>> {
        let _permit = self
            .rate_limiter
            .acquire()
            .await
            .map_err(|_| SidecarError::rate_limit("Rate limit exceeded".to_string()))?;

        let (tx, rx) = tokio::sync::mpsc::channel(100);
        let config = self.config.clone();
        let http_client = self.http_client.clone();
        let cost_tracker = self.cost_tracker.clone();
        let local_deepseek = self.local_deepseek.clone();

        tokio::spawn(async move {
            let start = std::time::Instant::now();

            match Self::make_request(
                &config,
                &http_client,
                &messages,
                &params,
                tools,
                local_deepseek,
            )
            .await
            {
                Ok(result) => {
                    let _latency = start.elapsed().as_millis() as u64;

                    // Update cost tracker
                    {
                        let mut tracker = cost_tracker.write().await;
                        tracker.total_tokens += result.tokens_used.total_tokens as u64;
                        tracker.total_cost_usd +=
                            Self::calculate_cost(&config.model, &result.tokens_used);
                        tracker.request_count += 1;
                    }

                    // PHASE 4 OPTIMIZATION: Lazy iterator streaming without intermediate allocations
                    // Instead of: Vec<char> allocation + chunks + map + collect
                    // Use: Direct char iterator windowing with lazy evaluation
                    let total_len = result.content.len();
                    let chars_iter = result.content.chars();
                    let mut char_count = 0;
                    let mut current_chunk = String::with_capacity(10);

                    for ch in chars_iter {
                        current_chunk.push(ch);
                        char_count += 1;

                        if current_chunk.len() >= 10 {
                            let is_complete = char_count >= total_len;
                            let _ = tx
                                .send(StreamingChunk {
                                    content: current_chunk.clone(),
                                    finish_reason: if is_complete {
                                        Some(result.finish_reason.clone())
                                    } else {
                                        None
                                    },
                                    is_complete,
                                })
                                .await;
                            current_chunk.clear();
                        }
                    }

                    // Send final chunk if any remaining
                    if !current_chunk.is_empty() {
                        let _ = tx
                            .send(StreamingChunk {
                                content: current_chunk,
                                finish_reason: Some(result.finish_reason.clone()),
                                is_complete: true,
                            })
                            .await;
                    }
                }
                Err(e) => {
                    let _ = tx
                        .send(StreamingChunk {
                            content: format!("Error: {}", e),
                            finish_reason: Some("error".to_string()),
                            is_complete: true,
                        })
                        .await;
                }
            }
        });

        Ok(rx)
    }

    /// Generate response without streaming
    pub async fn generate(
        &self,
        messages: Vec<ChatMessage>,
        params: GenerationParams,
        tools: Option<Vec<ToolDefinition>>,
    ) -> Result<GenerationResult> {
        let _permit = self
            .rate_limiter
            .acquire()
            .await
            .map_err(|_| SidecarError::rate_limit("Rate limit exceeded".to_string()))?;

        let start = std::time::Instant::now();
        let result = Self::make_request(
            &self.config,
            &self.http_client,
            &messages,
            &params,
            tools,
            self.local_deepseek.clone(),
        )
        .await?;
        let latency = start.elapsed().as_millis() as u64;

        // Update cost tracker
        {
            let mut tracker = self.cost_tracker.write().await;
            tracker.total_tokens += result.tokens_used.total_tokens as u64;
            tracker.total_cost_usd += Self::calculate_cost(&self.config.model, &result.tokens_used);
            tracker.request_count += 1;
        }

        Ok(GenerationResult {
            latency_ms: latency,
            ..result
        })
    }

    /// Generate response with dialogue-aware system prompt
    pub async fn generate_with_dialogue(
        &self,
        user_message: &str,
        mode: &str,
        state_json: &str,
        conversation_history: Vec<(String, String)>,
        grounding_snippet: Option<&str>,
        params: Option<GenerationParams>,
    ) -> Result<GenerationResult> {
        let _permit = self
            .rate_limiter
            .acquire()
            .await
            .map_err(|_| SidecarError::rate_limit("Rate limit exceeded".to_string()))?;

        // Format system prompt with context
        let history_text = conversation_history
            .iter()
            .map(|(role, content)| format!("{}: {}", role, content))
            .collect::<Vec<_>>()
            .join("\n");

        let system_prompt =
            format_system_prompt(mode, state_json, &history_text, grounding_snippet);

        // Add few-shot examples
        let few_shots = get_few_shots();
        let few_shot_text = few_shots
            .iter()
            .map(|(q, a)| format!("User: {}\nAssistant: {}", q, a))
            .collect::<Vec<_>>()
            .join("\n\n");

        let enhanced_system = format!("{}\n\nFEW-SHOT EXAMPLES:\n{}", system_prompt, few_shot_text);

        // Build messages
        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: enhanced_system,
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: user_message.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let generation_params = params.unwrap_or_default();
        let start = std::time::Instant::now();
        let result = Self::make_request(
            &self.config,
            &self.http_client,
            &messages,
            &generation_params,
            None,
            self.local_deepseek.clone(),
        )
        .await?;
        let latency = start.elapsed().as_millis() as u64;

        // Update cost tracker
        {
            let mut tracker = self.cost_tracker.write().await;
            tracker.total_tokens += result.tokens_used.total_tokens as u64;
            tracker.total_cost_usd += Self::calculate_cost(&self.config.model, &result.tokens_used);
            tracker.request_count += 1;
        }

        Ok(GenerationResult {
            latency_ms: latency,
            ..result
        })
    }

    /// Code generation with specific prompt engineering
    pub async fn generate_code(
        &self,
        language: &str,
        task: &str,
        context: Option<&str>,
        existing_code: Option<&str>,
    ) -> Result<String> {
        let system_prompt = format!(
            "You are an expert {} programmer. Generate clean, efficient, and well-documented code. \
            Follow best practices and modern patterns. Include error handling and comments where appropriate.",
            language
        );

        let user_prompt = if let (Some(ctx), Some(existing)) = (context, existing_code) {
            format!(
                "Task: {}\n\nContext:\n{}\n\nExisting Code:\n{}\n\nGenerate the solution:",
                task, ctx, existing
            )
        } else if let Some(ctx) = context {
            format!(
                "Task: {}\n\nContext:\n{}\n\nGenerate the solution:",
                task, ctx
            )
        } else {
            format!("Task: {}\n\nGenerate the solution:", task)
        };

        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: system_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = GenerationParams {
            temperature: 0.2, // Lower temperature for code
            max_tokens: 4096,
            ..Default::default()
        };

        let result = self.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Code analysis and review
    pub async fn analyze_code(
        &self,
        code: &str,
        language: &str,
        focus_areas: Vec<String>,
    ) -> Result<CodeAnalysis> {
        let system_prompt = format!(
            "You are an expert code reviewer and analyst for {}. Analyze the code for quality, \
            security, performance, and best practices. Provide specific, actionable feedback.",
            language
        );

        let user_prompt = if focus_areas.is_empty() {
            format!("Analyze this code:\n\n{}", code)
        } else {
            format!(
                "Analyze this code focusing on: {}\n\nCode:\n{}",
                focus_areas.join(", "),
                code
            )
        };

        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: system_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = GenerationParams {
            temperature: 0.3,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.generate(messages, params, None).await?;

        Ok(CodeAnalysis {
            summary: result.content.clone(),
            issues: Self::extract_issues(&result.content),
            suggestions: Self::extract_suggestions(&result.content),
            score: Self::calculate_code_score(&result.content),
        })
    }

    /// Get conversation history
    pub async fn get_history(&self) -> Vec<ChatMessage> {
        self.conversation_history.read().await.clone()
    }

    /// Clear conversation history
    pub async fn clear_history(&self) {
        self.conversation_history.write().await.clear();
    }

    /// Get cost statistics
    pub async fn get_cost_stats(&self) -> (u64, f64, u64) {
        let tracker = self.cost_tracker.read().await;
        (
            tracker.total_tokens,
            tracker.total_cost_usd,
            tracker.request_count,
        )
    }

    /// Make HTTP request to LLM API
    async fn make_request(
        config: &LLMConfig,
        http_client: &reqwest::Client,
        messages: &[ChatMessage],
        params: &GenerationParams,
        tools: Option<Vec<ToolDefinition>>,
        local_deepseek: Option<
            Arc<tokio::sync::Mutex<crate::modules::deepseek_loader::DeepSeekEngine>>,
        >,
    ) -> Result<GenerationResult> {
        if config.provider == LLMProvider::LocalDeepSeek {
            if tools.as_ref().is_some_and(|tools| !tools.is_empty()) {
                return Err(SidecarError::validation(
                    "Local DeepSeek does not support tool calls".to_string(),
                ));
            }
            let engine = local_deepseek.ok_or_else(|| {
                SidecarError::configuration(
                    "Local DeepSeek selected without an initialized Candle model".to_string(),
                )
            })?;
            let prompt = format_messages_for_local_model(messages);
            let mut engine = engine.lock().await;
            let content = engine
                .generate_response(&prompt, params)
                .await
                .map_err(|error| {
                    SidecarError::network(format!("Local DeepSeek generation failed: {error}"))
                })?;
            let completion_tokens = content.split_whitespace().count() as u32;
            return Ok(GenerationResult {
                content,
                finish_reason: "stop".to_string(),
                tokens_used: TokenUsage {
                    prompt_tokens: 0,
                    completion_tokens,
                    total_tokens: completion_tokens,
                },
                tool_calls: Vec::new(),
                model: config.model.clone(),
                latency_ms: 0,
            });
        }

        let url = match &config.provider {
            LLMProvider::OpenAI => config
                .base_url
                .as_ref()
                .map(|u| format!("{}/chat/completions", u))
                .unwrap_or_else(|| "https://api.openai.com/v1/chat/completions".to_string()),
            LLMProvider::Anthropic => config
                .base_url
                .as_ref()
                .map(|u| format!("{}/v1/messages", u))
                .unwrap_or_else(|| "https://api.anthropic.com/v1/messages".to_string()),
            LLMProvider::XAI => config
                .base_url
                .as_ref()
                .map(|u| format!("{}/chat/completions", u))
                .unwrap_or_else(|| "https://api.x.ai/v1/chat/completions".to_string()),
            LLMProvider::Groq => config
                .base_url
                .as_ref()
                .map(|u| format!("{}/chat/completions", u))
                .unwrap_or_else(|| "https://api.groq.com/openai/v1/chat/completions".to_string()),
            LLMProvider::Mistral => config
                .base_url
                .as_ref()
                .map(|u| format!("{}/chat/completions", u))
                .unwrap_or_else(|| "https://api.mistral.ai/v1/chat/completions".to_string()),
            LLMProvider::DeepSeek => config
                .base_url
                .as_ref()
                .map(|url| format!("{}/chat/completions", url.trim_end_matches('/')))
                .unwrap_or_else(|| "https://api.deepseek.com/chat/completions".to_string()),
            LLMProvider::LocalDeepSeek => unreachable!("handled before HTTP request setup"),
            LLMProvider::LocalLlama | LLMProvider::Custom(_) => {
                // Delegate to LocalLlamaProvider which reads LOCAL_AI_URL / LOCAL_AI_MODEL / LOCAL_AI_DIALECT
                use crate::llm_integration::local_llama::LocalLlamaProvider;
                use crate::llm_integration::model_provider::{CompletionRequest, ModelProvider};

                let provider = LocalLlamaProvider::from_env();

                // Build a single-turn prompt from the messages
                let system_content = messages
                    .iter()
                    .find(|m| matches!(m.role, MessageRole::System))
                    .map(|m| m.content.clone())
                    .unwrap_or_default();

                let user_content = messages
                    .iter()
                    .rev()
                    .find(|m| matches!(m.role, MessageRole::User))
                    .map(|m| m.content.clone())
                    .unwrap_or_default();

                let completion_req = CompletionRequest {
                    system: system_content,
                    user: user_content,
                    temperature: params.temperature,
                    max_tokens: params.max_tokens,
                    json_mode: false,
                };

                let resp = provider
                    .complete(completion_req)
                    .await
                    .map_err(|e| SidecarError::network(format!("LocalLlama error: {e}")))?;

                return Ok(GenerationResult {
                    content: resp.content,
                    finish_reason: "stop".to_string(),
                    tokens_used: TokenUsage {
                        prompt_tokens: 0,
                        completion_tokens: 0,
                        total_tokens: 0,
                    },
                    tool_calls: vec![],
                    model: provider.model_id().to_string(),
                    latency_ms: 0,
                });
            }
        };

        let mut request_body = serde_json::json!({
            "model": config.model,
            "messages": messages,
            "temperature": params.temperature,
            "max_tokens": params.max_tokens,
            "top_p": params.top_p,
            "frequency_penalty": params.frequency_penalty,
            "presence_penalty": params.presence_penalty,
        });

        if !params.stop_sequences.is_empty() {
            request_body["stop"] = serde_json::json!(params.stop_sequences);
        }

        if let Some(tools) = tools {
            request_body["tools"] = serde_json::json!(tools);
        }

        let mut request_builder = http_client
            .post(&url)
            .header("Authorization", format!("Bearer {}", config.api_key))
            .header("Content-Type", "application/json");

        if config.provider == LLMProvider::Anthropic {
            request_builder = request_builder.header("anthropic-version", "2023-06-01");
        }
        // XAI uses OpenAI-compatible API, no special headers needed

        let response = request_builder
            .json(&request_body)
            .send()
            .await
            .map_err(|e| SidecarError::network(format!("LLM request failed: {}", e)))?;

        if !response.status().is_success() {
            let error_text = response
                .text()
                .await
                .unwrap_or_else(|_| "Unknown error".to_string());
            return Err(SidecarError::network(format!(
                "LLM API error: {}",
                error_text
            )));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| SidecarError::network(format!("Failed to parse LLM response: {}", e)))?;

        Self::parse_response(response_json, &config.provider)
    }

    /// Parse LLM response
    fn parse_response(
        response: serde_json::Value,
        provider: &LLMProvider,
    ) -> Result<GenerationResult> {
        match provider {
            LLMProvider::OpenAI
            | LLMProvider::XAI
            | LLMProvider::Groq
            | LLMProvider::Mistral
            | LLMProvider::DeepSeek => {
                // XAI and Groq use OpenAI-compatible response format
                let choice = response["choices"][0].clone();
                let message = choice["message"].clone();

                let content = message["content"].as_str().unwrap_or("").to_string();
                let finish_reason = choice["finish_reason"]
                    .as_str()
                    .unwrap_or("stop")
                    .to_string();

                let usage = response["usage"].clone();
                let tokens_used = TokenUsage {
                    prompt_tokens: usage["prompt_tokens"].as_u64().unwrap_or(0) as u32,
                    completion_tokens: usage["completion_tokens"].as_u64().unwrap_or(0) as u32,
                    total_tokens: usage["total_tokens"].as_u64().unwrap_or(0) as u32,
                };

                let tool_calls = if let Some(calls) = message["tool_calls"].as_array() {
                    calls
                        .iter()
                        .filter_map(|call| {
                            Some(ToolCall {
                                id: call["id"].as_str()?.to_string(),
                                function: FunctionCall {
                                    name: call["function"]["name"].as_str()?.to_string(),
                                    arguments: call["function"]["arguments"].as_str()?.to_string(),
                                },
                            })
                        })
                        .collect()
                } else {
                    Vec::new()
                };

                Ok(GenerationResult {
                    content,
                    finish_reason,
                    tokens_used,
                    tool_calls,
                    model: response["model"].as_str().unwrap_or("unknown").to_string(),
                    latency_ms: 0,
                })
            }
            LLMProvider::Anthropic => {
                let content = response["content"][0]["text"]
                    .as_str()
                    .unwrap_or("")
                    .to_string();
                let finish_reason = response["stop_reason"]
                    .as_str()
                    .unwrap_or("end_turn")
                    .to_string();

                let usage = response["usage"].clone();
                let tokens_used = TokenUsage {
                    prompt_tokens: usage["input_tokens"].as_u64().unwrap_or(0) as u32,
                    completion_tokens: usage["output_tokens"].as_u64().unwrap_or(0) as u32,
                    total_tokens: (usage["input_tokens"].as_u64().unwrap_or(0)
                        + usage["output_tokens"].as_u64().unwrap_or(0))
                        as u32,
                };

                Ok(GenerationResult {
                    content,
                    finish_reason,
                    tokens_used,
                    tool_calls: Vec::new(),
                    model: response["model"].as_str().unwrap_or("unknown").to_string(),
                    latency_ms: 0,
                })
            }
            _ => Err(SidecarError::validation(
                "Provider not yet implemented".to_string(),
            )),
        }
    }

    /// Calculate cost based on token usage
    fn calculate_cost(model: &str, usage: &TokenUsage) -> f64 {
        // Simplified cost calculation (in USD)
        let (prompt_cost, completion_cost) = match model {
            "gpt-4" => (0.03, 0.06),
            "gpt-4-turbo" => (0.01, 0.03),
            "gpt-3.5-turbo" => (0.0015, 0.002),
            "claude-3-opus" => (0.015, 0.075),
            "claude-3-sonnet" => (0.003, 0.015),
            "grok-4.5" => (2.0, 6.0), // XAI Grok 4.5 pricing (per 1M tokens)
            "grok-4.3" => (1.25, 2.5), // XAI Grok 4.3 pricing (per 1M tokens)
            "openai/gpt-oss-20b" => (0.075, 0.30), // Groq GPT-OSS 20B pricing (per 1M tokens)
            "openai/gpt-oss-120b" => (0.15, 0.60), // Groq GPT-OSS 120B pricing (per 1M tokens)
            "llama-3.1-8b-instant" => (0.05, 0.08), // Groq Llama 3.1 8B pricing (per 1M tokens)
            "llama-3.3-70b-versatile" => (0.59, 0.79), // Groq Llama 3.3 70B pricing (per 1M tokens)
            _ => (0.001, 0.002),
        };

        (usage.prompt_tokens as f64 / 1_000_000.0) * prompt_cost
            + (usage.completion_tokens as f64 / 1_000_000.0) * completion_cost
    }

    /// Extract issues from code analysis
    fn extract_issues(content: &str) -> Vec<String> {
        // PHASE 4 OPTIMIZATION: Single pass filter instead of multiple
        // Consolidated patterns matching with efficient string operations
        content
            .lines()
            .filter(|line| {
                let lower = line.to_lowercase();
                lower.contains("issue") || lower.contains("problem") || lower.contains("bug")
            })
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Extract suggestions from code analysis
    fn extract_suggestions(content: &str) -> Vec<String> {
        // PHASE 4 OPTIMIZATION: Single pass filter instead of multiple
        // Consolidated patterns matching with efficient string operations
        content
            .lines()
            .filter(|line| {
                let lower = line.to_lowercase();
                lower.contains("suggest") || lower.contains("recommend") || lower.contains("should")
            })
            .map(|line| line.trim().to_string())
            .collect()
    }

    /// Calculate code score from analysis
    fn calculate_code_score(content: &str) -> f64 {
        // PHASE 4 OPTIMIZATION: Single pass iteration with lazy evaluation
        // instead of multiple iterations through the content
        let content_lower = content.to_lowercase();
        let positive_words = ["good", "excellent", "clean", "efficient", "well"];
        let negative_words = ["bad", "poor", "inefficient", "messy", "error"];

        // Use iterator chains with early counting instead of separate passes
        let positive_count: usize = positive_words
            .iter()
            .filter(|word| content_lower.contains(*word))
            .count();
        let negative_count: usize = negative_words
            .iter()
            .filter(|word| content_lower.contains(*word))
            .count();

        let base_score = 0.5;
        let adjustment = (positive_count as f64 - negative_count as f64) * 0.1;
        (base_score + adjustment).clamp(0.0, 1.0)
    }
}

fn format_messages_for_local_model(messages: &[ChatMessage]) -> String {
    let mut prompt = String::new();
    for message in messages {
        let role = match message.role {
            MessageRole::System => "System",
            MessageRole::User => "User",
            MessageRole::Assistant => "Assistant",
            MessageRole::Tool => "Tool",
        };
        prompt.push_str(role);
        prompt.push_str(": ");
        prompt.push_str(&message.content);
        prompt.push_str("\n\n");
    }
    prompt.push_str("Assistant: ");
    prompt
}

/// Code analysis result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeAnalysis {
    pub summary: String,
    pub issues: Vec<String>,
    pub suggestions: Vec<String>,
    pub score: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generation_params_default() {
        let params = GenerationParams::default();
        assert_eq!(params.temperature, 0.7);
        assert_eq!(params.max_tokens, 2048);
    }

    #[test]
    fn test_cost_calculation() {
        let usage = TokenUsage {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
        };
        let cost = AdvancedLLMClient::calculate_cost("gpt-4", &usage);
        assert!(cost > 0.0);
    }

    #[tokio::test]
    async fn deepseek_api_uses_openai_compatible_endpoint_and_response() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("POST", "/chat/completions")
            .match_header("authorization", "Bearer test-only-token")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(
                r#"{"model":"deepseek-chat","choices":[{"message":{"content":"API response"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":2,"total_tokens":4}}"#,
            )
            .create_async()
            .await;
        let config = LLMConfig {
            provider: LLMProvider::DeepSeek,
            api_key: "test-only-token".to_string(),
            model: "deepseek-chat".to_string(),
            base_url: Some(server.url()),
            ..LLMConfig::default()
        };
        let client = reqwest::Client::new();
        let messages = vec![ChatMessage {
            role: MessageRole::User,
            content: "hello".to_string(),
            tool_calls: None,
            tool_call_id: None,
        }];

        let result = AdvancedLLMClient::make_request(
            &config,
            &client,
            &messages,
            &GenerationParams::default(),
            None,
            None,
        )
        .await
        .unwrap();

        mock.assert_async().await;
        assert_eq!(result.content, "API response");
        assert_eq!(result.tokens_used.total_tokens, 4);
    }

    #[tokio::test]
    async fn local_deepseek_requires_loaded_candle_engine_without_remote_fallback() {
        let config = LLMConfig {
            provider: LLMProvider::LocalDeepSeek,
            api_key: "must-not-be-used".to_string(),
            model: "deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct".to_string(),
            base_url: Some("http://127.0.0.1:1".to_string()),
            ..LLMConfig::default()
        };
        let client = reqwest::Client::new();
        let messages = vec![ChatMessage {
            role: MessageRole::User,
            content: "hello".to_string(),
            tool_calls: None,
            tool_call_id: None,
        }];

        let result = AdvancedLLMClient::make_request(
            &config,
            &client,
            &messages,
            &GenerationParams::default(),
            None,
            None,
        )
        .await;

        assert!(result.is_err());
    }
}
