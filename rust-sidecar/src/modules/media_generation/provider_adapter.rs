//! Provider Adapter Trait - Abstracción para proveedores de generación de media
//!
//! Este trait define la interfaz común para diferentes proveedores de generación
//! de imagen/video (OpenAI DALL-E, Stable Diffusion, Runway ML, etc.)
//!
//! Permite:
//! - Interchangeabilidad de proveedores
//! - Fallback automático entre providers
//! - Comparación de calidad/costo/latencia
//! - Selección inteligente según contexto

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use uuid::Uuid;

/// Tipo de media a generar
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MediaType {
    Image,
    Video,
    Audio,
}

/// Modo de generación
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum GenerationMode {
    TextToImage,
    ImageToImage,
    TextToVideo,
    ImageToVideo,
}

/// Formato de salida para marketing
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OutputFormat {
    Square,      // 1:1 - Instagram
    Portrait,    // 9:16 - Stories/TikTok
    Landscape,   // 16:9 - YouTube
    Story,       // 9:16 - Instagram Stories
    Custom { width: u32, height: u32 },
}

/// Calidad/resolución
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Quality {
    Standard,   // 720p
    High,       // 1080p
    HD,         // 1080p (alias for High)
    Ultra,      // 4K
}

/// Solicitud de generación de media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationRequest {
    pub id: Uuid,
    pub media_type: MediaType,
    pub mode: GenerationMode,
    pub prompt: String,
    pub reference_image: Option<Vec<u8>>, // Para image-to-image/video
    pub output_format: OutputFormat,
    pub quality: Quality,
    pub brand_constraints: Option<BrandConstraints>,
    pub style_preset: Option<String>,
    pub negative_prompt: Option<String>,
    pub num_variations: u32, // Para multiple candidate generations
}

/// Restricciones de marca
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrandConstraints {
    pub color_palette: Vec<String>, // Hex colors
    pub logo_position: Option<String>,
    pub brand_guidelines: Vec<String>,
    pub aspect_ratio: Option<String>,
}

/// Resultado de generación de media
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaGenerationResult {
    pub id: Uuid,
    pub media_data: Vec<u8>,
    pub media_type: MediaType,
    pub format: String, // "png", "jpg", "mp4", etc.
    pub width: u32,
    pub height: u32,
    pub quality_score: f64, // 0-1
    pub generation_time_ms: u64,
    pub provider: String,
    pub model: String,
    pub cost_usd: f64,
    pub metadata: serde_json::Value,
}

/// Capacidad del provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderCapabilities {
    pub supported_media_types: Vec<MediaType>,
    pub supported_modes: Vec<GenerationMode>,
    pub max_resolution: (u32, u32),
    pub supports_brand_constraints: bool,
    pub supports_upscaling: bool,
    pub average_latency_ms: u64,
    pub cost_per_generation_usd: f64,
}

/// Error de generación
#[derive(Debug, thiserror::Error)]
pub enum GenerationError {
    #[error("Provider error: {0}")]
    ProviderError(String),
    
    #[error("Invalid request: {0}")]
    InvalidRequest(String),
    
    #[error("Quality check failed: {0}")]
    QualityCheckFailed(String),
    
    #[error("Timeout after {0:?}")]
    Timeout(Duration),
    
    #[error("Rate limit exceeded")]
    RateLimitExceeded,
    
    #[error("Insufficient funds: required ${required}, available ${available}")]
    InsufficientFunds { required: f64, available: f64 },
    
    #[error("Unsupported operation: {0}")]
    UnsupportedOperation(String),
}

/// Trait para provider de generación de media
#[async_trait]
pub trait ProviderAdapter: Send + Sync {
    /// Nombre del provider
    fn name(&self) -> &str;
    
    /// Obtener capacidades del provider
    fn capabilities(&self) -> ProviderCapabilities;
    
    /// Generar media
    async fn generate(&self, request: &MediaGenerationRequest) -> Result<MediaGenerationResult, GenerationError>;
    
    /// Verificar si puede manejar la solicitud
    fn can_handle(&self, request: &MediaGenerationRequest) -> bool {
        let caps = self.capabilities();
        caps.supported_media_types.contains(&request.media_type)
            && caps.supported_modes.contains(&request.mode)
    }
    
    /// Calcular costo estimado
    fn estimate_cost(&self, request: &MediaGenerationRequest) -> f64 {
        let caps = self.capabilities();
        let base_cost = caps.cost_per_generation_usd;
        
        // Ajustar por calidad
        let quality_multiplier = match request.quality {
            Quality::Standard => 1.0,
            Quality::High => 2.0,
            Quality::HD => 2.0, // Alias for High
            Quality::Ultra => 4.0,
        };
        
        // Ajustar por número de variaciones
        let variations_multiplier = request.num_variations as f64;
        
        base_cost * quality_multiplier * variations_multiplier
    }
    
    /// Cancelar generación (si está en progreso)
    async fn cancel(&self, _job_id: Uuid) -> Result<(), GenerationError> {
        Err(GenerationError::UnsupportedOperation(
            "Cancellation not supported by this provider".to_string()
        ))
    }
}
