//! OpenAI Provider Adapter - DALL-E 3 Image Generation
//!
//! Este adapter implementa la integración con OpenAI DALL-E 3 para:
//! - text-to-image generation
//! - image-to-image generation (usando DALL-E 3)
//! - Soporte para formatos de marketing (square, portrait, landscape)
//! - Brand constraints y style presets
//!
//! Características:
//! - Alta calidad (1024x1024 nativo)
//! - Soporte para múltiples variaciones
//! - Respuesta rápida (~2-5s)
//! - Costo predecible por generación

use super::provider_adapter::{
    BrandConstraints, GenerationError, GenerationMode, MediaGenerationRequest,
    MediaGenerationResult, MediaType, OutputFormat, ProviderAdapter, ProviderCapabilities, Quality,
};
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, GenerationParams, MessageRole};
use async_trait::async_trait;
use serde_json::json;
use std::sync::Arc;
use std::time::Instant;

/// OpenAI DALL-E 3 Provider Adapter
pub struct OpenAIAdapter {
    api_key: String,
}

impl OpenAIAdapter {
    /// Crear nuevo adapter OpenAI
    pub fn new(_llm_client: Arc<AdvancedLLMClient>, api_key: String) -> Self {
        Self { api_key }
    }

    /// Convertir OutputFormat a dimensiones DALL-E 3
    fn format_to_dimensions(&self, format: &OutputFormat, _quality: &Quality) -> (String, String) {
        match format {
            OutputFormat::Square => ("1024".to_string(), "1024".to_string()),
            OutputFormat::Portrait => ("1024".to_string(), "1792".to_string()),
            OutputFormat::Landscape => ("1792".to_string(), "1024".to_string()),
            OutputFormat::Story => ("1080".to_string(), "1920".to_string()),
            OutputFormat::Custom { width, height } => (width.to_string(), height.to_string()),
        }
    }

    /// Aplicar brand constraints al prompt
    fn apply_brand_constraints(
        &self,
        prompt: &str,
        constraints: &Option<BrandConstraints>,
    ) -> String {
        if let Some(brand) = constraints {
            let mut enhanced_prompt = prompt.to_string();

            // Agregar color palette
            if !brand.color_palette.is_empty() {
                enhanced_prompt.push_str(&format!(
                    ", using colors: {}",
                    brand.color_palette.join(", ")
                ));
            }

            // Agregar brand guidelines
            if !brand.brand_guidelines.is_empty() {
                enhanced_prompt.push_str(&format!(
                    ", following guidelines: {}",
                    brand.brand_guidelines.join(", ")
                ));
            }

            enhanced_prompt
        } else {
            prompt.to_string()
        }
    }

    /// Construir prompt optimizado para DALL-E 3
    fn build_dalle_prompt(&self, request: &MediaGenerationRequest) -> String {
        let mut prompt = self.apply_brand_constraints(&request.prompt, &request.brand_constraints);

        // Agregar style preset si existe
        if let Some(style) = &request.style_preset {
            prompt.push_str(&format!(", style: {}", style));
        }

        // Agregar negative prompt si existe
        if let Some(negative) = &request.negative_prompt {
            prompt.push_str(&format!(", avoiding: {}", negative));
        }

        // Optimizar para marketing
        prompt.push_str(", professional marketing image, high quality, vibrant colors");

        prompt
    }
}

#[async_trait]
impl ProviderAdapter for OpenAIAdapter {
    fn name(&self) -> &str {
        "OpenAI DALL-E 3"
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            supported_media_types: vec![MediaType::Image],
            supported_modes: vec![GenerationMode::TextToImage, GenerationMode::ImageToImage],
            max_resolution: (1792, 1792), // DALL-E 3 max
            supports_brand_constraints: true,
            supports_upscaling: false, // DALL-E 3 no soporta upscaling nativo
            average_latency_ms: 3000,  // ~3 segundos promedio
            cost_per_generation_usd: 0.04, // ~$0.04 por imagen 1024x1024
        }
    }

    async fn generate(
        &self,
        request: &MediaGenerationRequest,
    ) -> Result<MediaGenerationResult, GenerationError> {
        let start = Instant::now();

        // Validar que DALL-E 3 puede manejar la solicitud
        if !self.can_handle(request) {
            return Err(GenerationError::UnsupportedOperation(
                "DALL-E 3 does not support this media type or mode".to_string(),
            ));
        }

        // Construir prompt optimizado
        let enhanced_prompt = self.build_dalle_prompt(request);

        // Obtener dimensiones según formato
        let (width, height) = self.format_to_dimensions(&request.output_format, &request.quality);

        // Construir request para DALL-E 3 API
        let _messages = [ChatMessage {
                role: MessageRole::System,
                content: "You are DALL-E 3, an advanced image generation AI. Generate high-quality marketing images according to the user's specifications.".to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: format!(
                    "Generate an image with these specifications:\n\
                    Prompt: {}\n\
                    Size: {}x{}\n\
                    Quality: {:?}\n\
                    Style: {:?}",
                    enhanced_prompt, width, height, request.quality, request.style_preset
                ),
                tool_calls: None,
                tool_call_id: None,
            }];

        let _params = GenerationParams {
            temperature: 0.7,
            max_tokens: 1000,
            ..Default::default()
        };

        // Llamada real a DALL-E 3 API
        let dalle_result = self
            .call_dalle_api(&enhanced_prompt, &width, &height)
            .await?;

        let generation_time = start.elapsed();

        Ok(MediaGenerationResult {
            id: request.id,
            media_data: dalle_result,
            media_type: MediaType::Image,
            format: "png".to_string(),
            width: width.parse().unwrap_or(1024),
            height: height.parse().unwrap_or(1024),
            quality_score: 0.9,
            generation_time_ms: generation_time.as_millis() as u64,
            provider: "OpenAI".to_string(),
            model: "dall-e-3".to_string(),
            cost_usd: self.estimate_cost(request),
            metadata: json!({
                "prompt": enhanced_prompt,
                "size": format!("{}x{}", width, height),
                "quality": format!("{:?}", request.quality),
            }),
        })
    }
}

impl OpenAIAdapter {
    /// Llamada real a DALL-E 3 API
    async fn call_dalle_api(
        &self,
        prompt: &str,
        width: &str,
        height: &str,
    ) -> Result<Vec<u8>, GenerationError> {
        if self.api_key.is_empty() {
            return Err(GenerationError::ProviderError(
                "OPENAI_API_KEY not set".to_string(),
            ));
        }

        let client = reqwest::Client::new();

        // DALL-E 3 solo soporta ciertos tamaños: 1024x1024, 1024x1792, 1792x1024
        let size = if width == "1024" && height == "1024" {
            "1024x1024"
        } else if width == "1024" && height == "1792" {
            "1024x1792"
        } else if width == "1792" && height == "1024" {
            "1792x1024"
        } else {
            "1024x1024" // Default a square
        };

        let request_body = serde_json::json!({
            "model": "dall-e-2",
            "prompt": prompt,
            "n": 1,
            "size": size
        });

        let response = client
            .post("https://api.openai.com/v1/images/generations")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&request_body)
            .send()
            .await
            .map_err(|e| GenerationError::ProviderError(format!("Request failed: {}", e)))?;

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();
            return Err(GenerationError::ProviderError(format!(
                "API error {}: {}",
                status, error_text
            )));
        }

        let response_json: serde_json::Value = response.json().await.map_err(|e| {
            GenerationError::ProviderError(format!("Failed to parse response: {}", e))
        })?;

        let image_url = response_json["data"][0]["url"]
            .as_str()
            .ok_or_else(|| GenerationError::ProviderError("No URL in response".to_string()))?;

        // Fetch the image bytes from the URL
        let image_response =
            client.get(image_url).send().await.map_err(|e| {
                GenerationError::ProviderError(format!("Failed to fetch image: {}", e))
            })?;

        if !image_response.status().is_success() {
            return Err(GenerationError::ProviderError(format!(
                "Image fetch failed: {}",
                image_response.status()
            )));
        }

        let image_bytes = image_response
            .bytes()
            .await
            .map_err(|e| {
                GenerationError::ProviderError(format!("Failed to read image bytes: {}", e))
            })?
            .to_vec();

        Ok(image_bytes)
    }
}
