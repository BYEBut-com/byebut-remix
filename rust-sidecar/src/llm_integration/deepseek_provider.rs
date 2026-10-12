//! DeepSeek Provider for AdvancedLLMClient
//!
//! Integrates DeepSeek-V2 local inference engine with the existing LLM system.

use std::sync::Arc;
use std::time::Instant;

use anyhow::{anyhow, Result};
use async_trait::async_trait;
use tokio::sync::RwLock;

use super::llm_client::{
    ChatMessage, GenerationParams, GenerationResult, LLMConfig, MessageRole, TokenUsage,
};
use crate::modules::deepseek_loader::{DeepSeekConfig, DeepSeekEngine};

/// DeepSeek provider for local DeepSeek-V2 inference
pub struct DeepSeekProvider {
    engine: Arc<RwLock<DeepSeekEngine>>,
    config: LLMConfig,
    is_initialized: bool,
}

impl DeepSeekProvider {
    /// Create a new DeepSeek provider
    pub fn new(config: LLMConfig) -> Self {
        let deepseek_config = DeepSeekConfig {
            model_path: config.model.clone(),
            device: crate::modules::deepseek_loader::infer_device_from_config(&config),
            allow_download: std::env::var("DEEPSEEK_LOCAL_DOWNLOAD")
                .is_ok_and(|value| value.eq_ignore_ascii_case("true")),
            ..DeepSeekConfig::default()
        };

        Self {
            engine: Arc::new(RwLock::new(DeepSeekEngine::with_config(deepseek_config))),
            config,
            is_initialized: false,
        }
    }

    /// Initialize the DeepSeek engine
    pub async fn initialize(&mut self) -> Result<()> {
        if self.is_initialized {
            return Ok(());
        }

        let mut engine = self.engine.write().await;
        engine.load_model().await?;
        self.is_initialized = true;

        Ok(())
    }

    /// Check if provider is ready
    pub fn is_ready(&self) -> bool {
        self.is_initialized
    }

    /// Get cache statistics
    pub async fn get_cache_stats(&self) -> (usize, usize) {
        let engine = self.engine.read().await;
        engine.get_cache_stats().await
    }

    /// Clear cache
    pub async fn clear_cache(&self) {
        let engine = self.engine.read().await;
        engine.clear_cache().await;
    }
}

#[async_trait]
impl crate::llm_integration::model_provider::ModelProvider for DeepSeekProvider {
    fn backend(&self) -> super::model_provider::ReviewBackend {
        super::model_provider::ReviewBackend::Local
    }

    fn model_id(&self) -> &str {
        "deepseek-coder-v2-lite-instruct"
    }

    async fn complete(
        &self,
        req: super::model_provider::CompletionRequest,
    ) -> Result<super::model_provider::CompletionResponse, super::model_provider::ProviderError>
    {
        if !self.is_initialized {
            return Err(super::model_provider::ProviderError::Disabled);
        }

        let mut engine = self.engine.write().await;

        // Combine system and user prompts
        let prompt = if req.system.is_empty() {
            req.user
        } else {
            format!("{}\n\n{}", req.system, req.user)
        };

        let params = GenerationParams {
            temperature: req.temperature,
            max_tokens: req.max_tokens,
            ..GenerationParams::default()
        };
        match engine.generate_response(&prompt, &params).await {
            Ok(response) => Ok(super::model_provider::CompletionResponse { content: response }),
            Err(e) => Err(super::model_provider::ProviderError::Other(e.to_string())),
        }
    }
}

/// Helper to infer device from LLMConfig
pub fn infer_device_from_config(_config: &LLMConfig) -> candle_core::Device {
    // Try CUDA first
    if let Ok(device) = candle_core::Device::new_cuda(0) {
        return device;
    }

    // Try Metal (Apple Silicon)
    if let Ok(device) = candle_core::Device::new_metal(0) {
        return device;
    }

    // Fallback to CPU
    candle_core::Device::Cpu
}

/// Integration with AdvancedLLMClient
impl DeepSeekProvider {
    /// Generate a response using DeepSeek engine
    pub async fn generate(
        &self,
        messages: Vec<ChatMessage>,
        params: GenerationParams,
        _tools: Option<Vec<super::llm_client::ToolDefinition>>,
    ) -> Result<GenerationResult> {
        let start = Instant::now();

        if !self.is_initialized {
            return Err(anyhow!("DeepSeek provider not initialized"));
        }

        // Format messages into a single prompt
        let prompt = format_messages_to_prompt(&messages);

        let mut engine = self.engine.write().await;
        let content = engine.generate_response(&prompt, &params).await?;

        let latency = start.elapsed().as_millis() as u64;

        // Estimate token usage (rough approximation)
        let estimated_tokens = content.split_whitespace().count() as u32 * 2;

        Ok(GenerationResult {
            content,
            finish_reason: "stop".to_string(),
            tokens_used: TokenUsage {
                prompt_tokens: 0, // Not tracked locally
                completion_tokens: estimated_tokens,
                total_tokens: estimated_tokens,
            },
            tool_calls: Vec::new(),
            model: self.config.model.clone(),
            latency_ms: latency,
        })
    }
}

/// Format chat messages into a single prompt for DeepSeek
fn format_messages_to_prompt(messages: &[ChatMessage]) -> String {
    let mut prompt = String::new();

    for message in messages {
        match message.role {
            MessageRole::System => {
                prompt.push_str(&format!("System: {}\n\n", message.content));
            }
            MessageRole::User => {
                prompt.push_str(&format!("User: {}\n\n", message.content));
            }
            MessageRole::Assistant => {
                prompt.push_str(&format!("Assistant: {}\n\n", message.content));
            }
            MessageRole::Tool => {
                // Skip tool messages for DeepSeek
                continue;
            }
        }
    }

    prompt.push_str("Assistant: ");
    prompt
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::llm_integration::LLMProvider;

    #[test]
    fn test_format_messages_to_prompt() {
        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: "You are a helpful assistant.".to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: "Hello, how are you?".to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let prompt = format_messages_to_prompt(&messages);
        assert!(prompt.contains("System: You are a helpful assistant."));
        assert!(prompt.contains("User: Hello, how are you?"));
        assert!(prompt.ends_with("Assistant: "));
    }

    #[test]
    fn test_deepseek_provider_creation() {
        let config = LLMConfig {
            provider: LLMProvider::LocalDeepSeek,
            api_key: "".to_string(),
            model: "models/deepseek-v2".to_string(),
            ..Default::default()
        };

        let provider = DeepSeekProvider::new(config);
        assert!(!provider.is_ready());
    }
}
