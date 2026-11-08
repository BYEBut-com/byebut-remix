# Disabled Media Modules

These modules are archived here because they were not declared in `modules/mod.rs` and are therefore not compiled into the final binary. This likely indicates:

1. **Dead code** — The functionality was superseded by other implementations
2. **Work-in-progress** — Implementation was started but not completed
3. **Experimental variants** — Multiple implementations existed but only one is used

## Files

- `audio_generator.rs` — Audio generation (undeclared)
- `asset_library.rs` — Asset management (undeclared)
- `brand_identity_engine.rs` — Brand consistency (undeclared)
- `character_consistency.rs` — Character consistency variant (undeclared)
- `chat_editor.rs` — Chat interface (undeclared)
- `cross_platform_export.rs` — Export functionality (undeclared)
- `image_editor.rs` — Image editing (undeclared)
- `image_generator.rs` — Image generation variant (undeclared)
- `local_image_generator.rs` — Local image generation variant (undeclared)
- `media_cache.rs` — Cache layer (undeclared)
- `media_subagent.rs` — Media subagent (undeclared)
- `multi_reference.rs` — Multi-reference processing (undeclared)
- `openai_adapter.rs` — OpenAI integration (undeclared)
- `pollinations_adapter.rs` — Pollinations adapter (undeclared)
- `predictive_assets.rs` — Predictive asset generation (undeclared)
- `provider_adapter.rs` — Generic provider adapter (undeclared)
- `quality_checker.rs` — Quality validation (undeclared)
- `stable_diffusion_adapter.rs` — Stable Diffusion adapter (undeclared)
- `style_transfer.rs` — Style transfer variant (undeclared)
- `video_generator.rs` — Video generation variant (undeclared)

## Active Modules (in mod.rs)

- `adaptive_video.rs` — Primary video module
- `sovereign_render_engine.rs` — BSRE — Primary render engine
- `media_learning_engine.rs` — Learning and adaptation
- `fusion/` — Fusion engines

## Recovery

If any of these modules are needed:

1. Move the file back to `src/modules/`
2. Declare it in `src/modules/mod.rs` with `pub mod <name>`
3. Import where needed
4. Run `cargo build --package rust-media-sidecar` to verify

## Cleanup Date

**2026-11-08** — Placeholder removal FRENTE 3
