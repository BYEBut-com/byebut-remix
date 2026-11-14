//! Media Generation Module - Image & Video Generation
//!
//! ## Arquitectura Soberana (2026-10-19)
//!
//! ```
//!  Executor/CohesionBridge
//!         │
//!         ▼
//!  MediaGenerationSubAgent  ← sub-agente Rust delegado por SevenStepExecutor
//!         │
//!         ▼
//!  SovereignRenderEngine (BSRE)   ← pipeline multi-técnica, 0 LLM, 0 API externa
//!    ├─ Voronoi Diagram
//!    ├─ FBM Noise (Fractional Brownian Motion)
//!    ├─ SDF Geometry Primitives
//!    ├─ Plasma Field HSL
//!    ├─ Particle System
//!    ├─ Bitmap Font 5×7
//!    ├─ Vignette + Color Grading
//!    └─ Audio Synthesis ADSR
//!         │
//!         ├── generate_image() → PNG bytes
//!         └── generate_video() → MP4 bytes (via ffmpeg)
//! ```
//!
//! ESTADO (2026-10-19):
//! ✅ BSRE (ByeBut Sovereign Render Engine): LIVE — 0 LLM, 0 API externa
//! ✅ MediaGenerationSubAgent: LIVE — delegación desde SevenStepExecutor
//! ✅ OpenAI DALL-E 3: FUNCIONAL (fallback opcional)
//! ⚠️ Stable Diffusion XL: DESHABILITADO (dependency conflicts con Candle/rand)

pub mod asset_library; // ✅ IAL-VC — Asset Library with versioning
pub mod audio_generator; // ✅ AudioGenerator — Generación de audio standalone
pub mod brand_identity_engine; // ✅ BISE — Brand Identity Engine (determinístico)
pub mod character_consistency; // ✅ FASE 2 — Character Consistency Module for visual consistency
pub mod chat_editor; // Chat-guided directive classification for deterministic style transfer
pub mod cross_platform_export; // ✅ CPAE — CrossPlatformExporter multi-plataforma
pub mod frame_interpolator; // RIFE-ncnn-vulkan — interpolación de frames IA en iGPU/CPU
pub mod gif_generator;
pub mod hf_space_adapter; // Hugging Face Spaces — LTX-Video gratis sin API key (ZeroGPU anónimo)
pub mod image_editor; // ✅ FASE 1 — Image Editor with layer composition & blend modes
pub mod image_generator;
pub mod inferenceport_adapter; // InferencePort AI — video IA real (Wan/Kling/Seedance), plan free 3 videos/día
pub mod local_image_generator;
pub mod media_cache;
pub mod media_subagent; // ✅ Sub-agente delegable desde SevenStepExecutor
pub mod multi_reference; // ✅ FASE 1 — Multi-Reference Engine for feature extraction
pub mod openai_adapter;
pub mod pollinations_adapter;
pub mod predictive_assets; // ✅ PAP — Predictive Asset Engine
pub mod provider_adapter;
pub mod quality_checker;
pub mod sovereign_render_engine; // ✅ BSRE — Motor soberano sin LLM
pub mod style_transfer; // ✅ FASE 2 — Style Transfer Module for artistic style application
pub mod local_sd; // Stable Diffusion local vía Vulkan/iGPU — independencia total de externos
pub mod upscaler; // Real-ESRGAN-ncnn-vulkan — super-resolución IA en iGPU/CPU (DLSS trick)
pub mod video_evaluator; // métricas de calidad: consistencia temporal, scene cuts, brillo
pub mod video_generator; // GIF Generator for explanatory GIFs

pub use asset_library::{
    AddAssetRequest, AssetLibrary, AssetVersion, BranchRequest, LineageGraph, RollbackRequest,
};
pub use audio_generator::{generate_audio, AudioFormat, AudioRequest, AudioResult, AudioType};
pub use brand_identity_engine::{
    generate_brand_identity, BrandIdentity, BrandRequest, ColorPalette, TypographyConfig, UITheme,
};
pub use character_consistency::{
    check_consistency, check_consistency_handler, AnalyzeCharacterRequest,
    AnalyzeCharacterResponse, CharacterConsistencyError, CharacterEmbedding,
    ConsistencyCheckRequest, ConsistencyCheckResponse, CorrectionSuggestion, DriftAnalysis,
    DriftLevel, FacialLandmarks, FocusArea, FrameConsistency, PoseAngles, TrendDirection,
    ValidateConsistencyRequest, ValidateConsistencyResponse,
};
pub use chat_editor::{
    edit_chat_handler, edit_chat_image, ChatEditorError, ChatEditorRequest, ChatEditorResponse,
    ChatEditorStyleData,
};
pub use cross_platform_export::{
    AssetMetadata, CrossPlatformExporter, ExportError, ExportQuality, ExportRequest, ExportResult,
    ExportedAsset, IconConfig, MediaType as ExportMediaType, OutputFormat as ExportOutputFormat,
    TargetPlatform,
};
pub use gif_generator::{
    generate_gif_from_frames, generate_gif_from_video, validate_gif_request, CaptionPosition,
    GifEffect, GifGenerationRequest, GifGenerationResult, GifQuality,
};
pub use image_editor::{
    modify_image, AdjustmentType, BlendMode, EffectType, ImageEditorError, ImageMetadata, Layer,
    LayerType, ModifyImageRequest, ModifyImageResponse,
};
pub use image_generator::ImageGenerator;
pub use local_image_generator::LocalImageGenerator;
pub use media_cache::{CacheStatus, MediaCache};
pub use media_subagent::{MediaGenerationSubAgent, MediaSubAgentResult, MediaSubAgentTask};
pub use multi_reference::{
    analyze_reference, AnalyzeReferenceRequest, MultiRefError, ReferenceFeatures, ReferenceImage,
    ReferenceRole,
};
pub use openai_adapter::OpenAIAdapter;
pub use predictive_assets::{
    AppBlueprint, AssetType as PredictiveAssetType, CostPrediction,
    GenerationRequest as PredictiveGenerationRequest, PredictedAsset, PredictionConfig,
    PredictiveAssetEngine, UsagePattern,
};
pub use provider_adapter::{
    GenerationError, MediaGenerationRequest, MediaGenerationResult, ProviderAdapter,
};
pub use quality_checker::{QualityChecker, QualityMetrics};
pub use sovereign_render_engine::{
    generate_image as sovereign_generate_image, generate_video as sovereign_generate_video,
    SovereignRequest, SovereignResult,
};
pub use style_transfer::{
    style_transfer_handler, transfer_style, StyleFocus, StyleMetadata, StyleTransferError,
    StyleTransferRequest, StyleTransferResponse, TextureProfile,
};
pub use video_generator::{generate_video, VideoRequest, VideoResult};
