//! Media Generation Module - Image & Video Generation
//!
//! ## Arquitectura Soberana Especializada (Media Sidecar)

pub mod adaptive_video;
pub mod asset_postprocess; // asset-forge: postproceso determinista (chroma-key/trim/resize/grid)
pub mod background_swap; // Background swap (segmentación por color)
pub mod burst_mode; // Burst mode (variantes paralelas BSRE)
pub mod fusion; // Ultimate Fusion Engine - 10 fusiones revolucionarias (2026-11-02)
pub mod inpainting; // Inpainting/Outpainting (BSRE síntesis procedural)
pub mod luts; // LUTs color grading (.cube Adobe/Resolve)
pub mod media_learning_engine;
pub mod mockup_generator; // Mockup generator (composición de capas)
pub mod music; // Music generation (BSRE audio synthesis)
pub mod sovereign_render_engine; // BSRE — Motor soberano sin LLM
pub mod stock_library; // Stock library ingesta (HTTP fetch + cache)
pub mod style_transfer; // Style transfer (HSL palettes + FBM)
pub mod super_resolution; // Super-resolution (bicubic + sharpen)
pub mod templates; // Templates generation (composición procedural)
pub mod tts; // TTS (BSRE audio synthesis)
