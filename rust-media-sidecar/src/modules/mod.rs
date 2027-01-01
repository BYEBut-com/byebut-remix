//! Media Generation Module - Image & Video Generation
//!
//! ## Arquitectura Soberana Especializada (Media Sidecar)

pub mod adaptive_video;
pub mod asset_postprocess; // asset-forge: postproceso determinista (chroma-key/trim/resize/grid)
pub mod background_swap; // Background swap (segmentación por color)
pub mod burst_mode; // Burst mode (variantes paralelas BSRE)
pub mod bsre_scenes; // BSRE Scenes — escenas compuestas con arquetipos + paralaje
pub mod character_swap; // Character swap (composición 2D/video)
pub mod font_gen; // Font generation (SVG + Google Fonts tokens)
pub mod fusion; // Ultimate Fusion Engine - 10 fusiones revolucionarias (2026-11-02)
pub mod ic_light; // IC-Light (relighting & recolouring 2D)
pub mod inpainting; // Inpainting/Outpainting (BSRE síntesis procedural)
pub mod luts; // LUTs color grading (.cube Adobe/Resolve)
pub mod media_learning_engine;
pub mod mockup_generator; // Mockup generator (composición de capas)
pub mod music; // Music generation (BSRE audio synthesis)
pub mod outfit_anyone; // OutfitAnyone (virtual try-on 2D compositor)
pub mod oss_backends; // Detección de backends open-source de GitHub
pub mod sovereign_render_engine; // BSRE — Motor soberano sin LLM
pub mod video_storyboard; // Multi-shot BSRE storyboard + Ken Burns + xfade + mood audio
pub mod stock_library; // Stock library ingesta (HTTP fetch + cache)
pub mod style_transfer; // Style transfer (HSL palettes + FBM)
pub mod super_resolution; // Super-resolution (bicubic + sharpen)
pub mod templates; // Templates generation (composición procedural)
pub mod three_d_gen; // 3D generation (glTF/OBJ procedural)
pub mod byebut_sculpt; // 3D generation CPU-only (byebut-sculpt Rust engine)
pub mod byebut_templates; // byebut-sculpt parametric templates (50+ shapes, procedural DSL)
pub mod byebut_textures; // byebut-sculpt procedural textures (30+ PBR presets, CPU-only)
pub mod byebut_scene; // byebut-sculpt scene composition (multi-part 3D scenes)
pub mod byebut_cad; // byebut-sculpt parametric CAD (gears, pipes, supports, export STEP)
pub mod byebut_fem; // byebut-sculpt FEM (static stress/deflection analysis, port de sculta-fem)
pub mod byebut_sheet; // byebut-sculpt sheet metal (bend calc, unfold DXF, fold STEP, port de sculta-sheet)
pub mod byebut_kernel_bridge; // byebut-kernel3d in-process (quote/cutlist/generate CAD, tier-gated)
pub mod tts; // TTS (BSRE audio synthesis)
