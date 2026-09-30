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

pub mod provider_adapter;
pub mod openai_adapter;
pub mod stable_diffusion_adapter; // DISABLED: dependency conflicts with Candle/rand
pub mod pollinations_adapter;     // DISABLED: Payment Required (402)
pub mod local_image_generator;    // NEW: Local algorithmic image generation
pub mod image_generator;
pub mod video_generator;          // NEW: h264 video via ffmpeg + image crate frames
pub mod media_cache;
pub mod quality_checker;

pub use provider_adapter::{ProviderAdapter, MediaGenerationRequest, MediaGenerationResult, GenerationError};
pub use openai_adapter::OpenAIAdapter;
// pub use stable_diffusion_adapter::StableDiffusionAdapter; // DISABLED
// pub use pollinations_adapter::PollinationsAdapter; // DISABLED: Payment Required
pub use local_image_generator::LocalImageGenerator;
pub use image_generator::ImageGenerator;
pub use video_generator::{VideoRequest, VideoResult, generate_video};
pub use media_cache::MediaCache;
pub use quality_checker::QualityChecker;
