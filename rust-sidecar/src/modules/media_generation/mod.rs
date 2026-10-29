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

pub mod audio_generator;        // ✅ AudioGenerator — Generación de audio standalone
pub mod brand_identity_engine;     // ✅ BISE — Brand Identity Engine (determinístico)
pub mod image_generator;
pub mod local_image_generator;
pub mod media_cache;
pub mod openai_adapter;
pub mod pollinations_adapter;
pub mod provider_adapter;
pub mod quality_checker;
pub mod stable_diffusion_adapter;
pub mod sovereign_render_engine; // ✅ BSRE — Motor soberano sin LLM
pub mod video_generator;
pub mod media_subagent;           // ✅ Sub-agente delegable desde SevenStepExecutor
pub mod cross_platform_export;    // ✅ CPAE — CrossPlatformExporter multi-plataforma
pub mod predictive_assets;        // ✅ PAP — Predictive Asset Engine
pub mod asset_library;            // ✅ IAL-VC — Asset Library with versioning
pub mod image_editor;             // ✅ FASE 1 — Image Editor with layer composition & blend modes
pub mod multi_reference;          // ✅ FASE 1 — Multi-Reference Engine for feature extraction
pub mod character_consistency;    // ✅ FASE 2 — Character Consistency Module for visual consistency
pub mod style_transfer;           // ✅ FASE 2 — Style Transfer Module for artistic style application
pub mod chat_editor;              // Chat-guided directive classification for deterministic style transfer
pub mod gif_generator;            // GIF Generator for explanatory GIFs

pub use audio_generator::{AudioFormat, AudioRequest, AudioResult, AudioType, generate_audio};
pub use brand_identity_engine::{generate_brand_identity, BrandIdentity, BrandRequest, ColorPalette, TypographyConfig, UITheme};
pub use openai_adapter::OpenAIAdapter;
pub use provider_adapter::{
    GenerationError, MediaGenerationRequest, MediaGenerationResult, ProviderAdapter,
};
pub use image_generator::ImageGenerator;
pub use local_image_generator::LocalImageGenerator;
pub use media_cache::{CacheStatus, MediaCache};
pub use quality_checker::{QualityChecker, QualityMetrics};
pub use video_generator::{generate_video, VideoRequest, VideoResult};
pub use sovereign_render_engine::{generate_image as sovereign_generate_image, generate_video as sovereign_generate_video, SovereignRequest, SovereignResult};
pub use media_subagent::{MediaGenerationSubAgent, MediaSubAgentTask, MediaSubAgentResult};
pub use cross_platform_export::{
    CrossPlatformExporter, ExportRequest, ExportResult, ExportedAsset, AssetMetadata,
    ExportError, MediaType as ExportMediaType, TargetPlatform, OutputFormat as ExportOutputFormat,
    ExportQuality, IconConfig,
};
pub use predictive_assets::{PredictiveAssetEngine, PredictionConfig, CostPrediction, AppBlueprint, GenerationRequest as PredictiveGenerationRequest, AssetType as PredictiveAssetType, UsagePattern, PredictedAsset};
pub use asset_library::{AssetLibrary, AssetVersion, AddAssetRequest, RollbackRequest, BranchRequest, LineageGraph};
pub use image_editor::{modify_image, Layer, LayerType, BlendMode, AdjustmentType, EffectType, ImageEditorError, ModifyImageRequest, ModifyImageResponse, ImageMetadata};
pub use multi_reference::{analyze_reference, ReferenceRole, ReferenceFeatures, ReferenceImage, MultiRefError, AnalyzeReferenceRequest};
pub use character_consistency::{
    CharacterConsistencyError, ConsistencyCheckRequest, ConsistencyCheckResponse,
    FrameConsistency, DriftAnalysis, CorrectionSuggestion,
    FocusArea, DriftLevel, TrendDirection,
    FacialLandmarks, PoseAngles, CharacterEmbedding,
    AnalyzeCharacterRequest, AnalyzeCharacterResponse,
    ValidateConsistencyRequest, ValidateConsistencyResponse,
    check_consistency, check_consistency_handler,
};
pub use style_transfer::{
    transfer_style, style_transfer_handler, StyleTransferError, StyleTransferRequest,
    StyleTransferResponse, StyleMetadata, StyleFocus, TextureProfile,
};
pub use chat_editor::{
    edit_chat_handler, edit_chat_image, ChatEditorError, ChatEditorRequest, ChatEditorResponse,
    ChatEditorStyleData,
};
pub use gif_generator::{
    generate_gif_from_video, generate_gif_from_frames, GifGenerationRequest, GifGenerationResult,
    GifQuality, CaptionPosition, GifEffect, validate_gif_request,
};
