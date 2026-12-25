//! Media Generation Module - Image & Video Generation
//!
//! ## Arquitectura Soberana Especializada (Media Sidecar)

pub mod adaptive_video;
pub mod asset_postprocess; // asset-forge: postproceso determinista (chroma-key/trim/resize/grid)
pub mod fusion; // Ultimate Fusion Engine - 10 fusiones revolucionarias (2026-11-02)
pub mod inpainting; // Inpainting/Outpainting (Stable Diffusion)
pub mod luts; // LUTs color grading (.cube Adobe/Resolve)
pub mod media_learning_engine;
pub mod sovereign_render_engine; // BSRE — Motor soberano sin LLM
pub mod super_resolution; // Super-resolution (Real-ESRGAN)
