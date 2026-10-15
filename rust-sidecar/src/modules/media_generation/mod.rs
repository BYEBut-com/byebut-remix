//! Media Generation Module - Image & Video Generation
//!
//! Este módulo proporciona capacidades de generación de contenido multimodal:
//! - text-to-image e image-to-image (DALL-E 3, Stable Diffusion XL)
//! - text-to-video e image-to-video (Runway ML)
//! - Brand templates y marketing features
//! - Quality checks y optimización
//!
//! Fase 1: Foundation para generación de imágenes
//! Target: Marketing content generation
//!
//! ESTADO ACTUAL (2026-09-29):
//! ✅ OpenAI DALL-E 3: FUNCIONAL (tested end-to-end)
//! ⚠️ Stable Diffusion XL: DESHABILITADO (dependency conflicts with Candle/rand)
//!
//! NOTA: Stable Diffusion XL adapter está implementado en stable_diffusion_adapter.rs
//! pero deshabilitado debido a conflictos de dependencias entre Candle y las
//! versiones de rand en el proyecto. Para habilitar generación local en el futuro:
//! 1. Resolver conflictos de dependencias de Candle o usar librería alternativa
//! 2. O aislar dependencias en un crate separado
//! 3. El sistema actual con OpenAI DALL-E 3 es funcional y listo para producción

pub mod image_generator;
pub mod local_image_generator; // NEW: Local algorithmic image generation
pub mod media_cache;
pub mod openai_adapter;
pub mod pollinations_adapter; // DISABLED: Payment Required (402)
pub mod provider_adapter;
pub mod quality_checker;
pub mod stable_diffusion_adapter; // DISABLED: dependency conflicts with Candle/rand
pub mod video_generator; // NEW: h264 video via ffmpeg + image crate frames

pub use openai_adapter::OpenAIAdapter;
pub use provider_adapter::{
    GenerationError, MediaGenerationRequest, MediaGenerationResult, ProviderAdapter,
};
// pub use stable_diffusion_adapter::StableDiffusionAdapter; // DISABLED
// pub use pollinations_adapter::PollinationsAdapter; // DISABLED: Payment Required
pub use image_generator::ImageGenerator;
pub use local_image_generator::LocalImageGenerator;
pub use media_cache::{MediaCache, CacheStatus};
pub use quality_checker::QualityChecker;
pub use quality_checker::QualityMetrics;
pub use video_generator::{generate_video, VideoRequest, VideoResult};
