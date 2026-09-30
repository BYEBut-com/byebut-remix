//! Image Generator - Orquestador de generación de imágenes
//!
//! Este módulo coordina la generación de imágenes usando múltiples providers:
//! - Selección inteligente de provider según contexto
//! - Fallback automático entre providers
//! - Multiple candidate generations para A/B testing
//! - Integración con brand constraints y style presets
//!
//! Enfoque marketing: optimizado para redes sociales y campañas

use std::sync::Arc;
use std::collections::HashMap;
use tokio::sync::RwLock;
use uuid::Uuid;
use tracing::{info, warn, error};

use super::provider_adapter::{
    ProviderAdapter, MediaGenerationRequest, MediaGenerationResult, GenerationError,
    ProviderCapabilities
};
use super::openai_adapter::OpenAIAdapter;
// use super::stable_diffusion_adapter::StableDiffusionAdapter; // Temporarily disabled

/// Image Generator - Orquestador de generación
pub struct ImageGenerator {
    providers: Arc<RwLock<HashMap<String, Arc<dyn ProviderAdapter>>>>,
    cache: Arc<super::media_cache::MediaCache>,
    default_provider: String,
}

impl ImageGenerator {
    /// Crear nuevo ImageGenerator
    pub fn new(llm_client: Arc<crate::llm_integration::AdvancedLLMClient>, openai_key: String) -> Self {
        let mut providers = HashMap::new();
        
        // Agregar OpenAI DALL-E 3
        let openai_adapter: Arc<dyn ProviderAdapter> = Arc::new(OpenAIAdapter::new(llm_client, openai_key));
        providers.insert("openai".to_string(), openai_adapter);

        // Agregar Stable Diffusion XL (local) - Temporarily disabled due to API mismatch
        // let sdxl_adapter: Arc<dyn ProviderAdapter> = Arc::new(StableDiffusionAdapter::new(
        //     "/models/sdxl".to_string(),
        //     "cpu".to_string() // Could be "cuda" if GPU available
        // ));
        // providers.insert("stable-diffusion".to_string(), sdxl_adapter);
        
        // Futuro: Agregar Stable Diffusion XL local
        // let sd_adapter = Arc::new(StableDiffusionAdapter::new(...));
        // providers.insert("stable-diffusion".to_string(), sd_adapter);
        
        Self {
            providers: Arc::new(RwLock::new(providers)),
            cache: Arc::new(super::media_cache::MediaCache::new()),
            default_provider: "openai".to_string(),
        }
    }
    
    /// Generar imagen con el provider específico
    pub async fn generate_with_provider(
        &self,
        request: &MediaGenerationRequest,
        provider_name: &str,
    ) -> Result<MediaGenerationResult, GenerationError> {
        let providers = self.providers.read().await;
        
        let provider = providers.get(provider_name)
            .ok_or_else(|| GenerationError::UnsupportedOperation(
                format!("Provider '{}' not found", provider_name)
            ))?;
        
        // Verificar si el provider puede manejar la solicitud
        if !provider.can_handle(request) {
            return Err(GenerationError::UnsupportedOperation(
                format!("Provider '{}' cannot handle this request", provider_name)
            ));
        }
        
        info!("Generating image with provider: {}", provider_name);
        
        // Intentar generar
        let result = provider.generate(request).await;
        
        match &result {
            Ok(result) => {
                info!("Image generated successfully in {}ms", result.generation_time_ms);
                // Cachear resultado exitoso
                let _ = self.cache.store(request, result).await;
            }
            Err(e) => {
                error!("Image generation failed: {}", e);
            }
        }
        
        result
    }
    
    /// Generar imagen con selección automática de provider
    pub async fn generate(&self, request: &MediaGenerationRequest) -> Result<MediaGenerationResult, GenerationError> {
        // Verificar caché primero
        if let Some(cached) = self.cache.get(request).await {
            info!("Returning cached image result");
            return Ok(cached);
        }
        
        // Usar provider por defecto
        self.generate_with_provider(request, &self.default_provider).await
    }
    
    /// Generar múltiples variaciones para A/B testing
    pub async fn generate_variations(
        &self,
        request: &MediaGenerationRequest,
    ) -> Result<Vec<MediaGenerationResult>, GenerationError> {
        let mut results = Vec::new();
        
        // Generar cada variación
        for i in 0..request.num_variations {
            let mut variation_request = request.clone();
            variation_request.id = Uuid::new_v4(); // ID único para cada variación
            
            // Variar ligeramente el prompt para diversidad
            if i > 0 {
                variation_request.prompt = format!("{} (variation {})", request.prompt, i);
            }
            
            match self.generate(&variation_request).await {
                Ok(result) => results.push(result),
                Err(e) => {
                    warn!("Failed to generate variation {}: {}", i, e);
                }
            }
        }
        
        if results.is_empty() {
            return Err(GenerationError::ProviderError("All variations failed".to_string()));
        }
        
        Ok(results)
    }
    
    /// Obtener provider más rápido para la solicitud
    pub async fn get_fastest_provider(&self, request: &MediaGenerationRequest) -> Option<String> {
        let providers = self.providers.read().await;
        
        let mut fastest = None;
        let mut min_latency = u64::MAX;
        
        for (name, provider) in providers.iter() {
            if provider.can_handle(request) {
                let caps = provider.capabilities();
                if caps.average_latency_ms < min_latency {
                    min_latency = caps.average_latency_ms;
                    fastest = Some(name.clone());
                }
            }
        }
        
        fastest
    }
    
    /// Obtener provider más económico para la solicitud
    pub async fn get_cheapest_provider(&self, request: &MediaGenerationRequest) -> Option<String> {
        let providers = self.providers.read().await;
        
        let mut cheapest = None;
        let mut min_cost = f64::MAX;
        
        for (name, provider) in providers.iter() {
            if provider.can_handle(request) {
                let cost = provider.estimate_cost(request);
                if cost < min_cost {
                    min_cost = cost;
                    cheapest = Some(name.clone());
                }
            }
        }
        
        cheapest
    }
    
    /// Agregar nuevo provider dinámicamente
    pub async fn add_provider(&self, name: String, provider: Arc<dyn ProviderAdapter>) {
        let mut providers = self.providers.write().await;
        providers.insert(name.clone(), provider);
        info!("Added provider: {}", name);
    }
    
    /// Obtener lista de providers disponibles
    pub async fn list_providers(&self) -> Vec<String> {
        let providers = self.providers.read().await;
        providers.keys().cloned().collect()
    }
    
    /// Obtener capacidades de un provider específico
    pub async fn get_provider_capabilities(&self, name: &str) -> Option<ProviderCapabilities> {
        let providers = self.providers.read().await;
        providers.get(name).map(|p| p.capabilities())
    }
}