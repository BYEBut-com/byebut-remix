# Rust Game Dev Sidecar

Game Development SDK Sidecar for Unity, Unreal, and Godot integration.

## Overview

This sidecar provides HTTP API endpoints for game engine plugins to communicate with ByeBut's core services, particularly the Sovereign Render Engine for real-time asset generation.

## Architecture

```
rust-game-dev-sidecar (port 8090)
├── crates/byebut-game-dev-sdk/ (cdylib library for FFI)
│   ├── src/ffi/ (C ABI surface)
│   ├── src/core/ (bridges to rust-sidecar modules)
│   └── src/utils/ (asset conversion utilities)
├── src/api/ (HTTP endpoints)
│   ├── unity.rs (Unity-specific endpoints)
│   ├── unreal.rs (Unreal-specific endpoints)
│   ├── godot.rs (Godot-specific endpoints)
│   └── assets.rs (general asset endpoints)
├── src/modules/ (internal modules)
│   ├── asset_generator.rs (bridge to Sovereign Render)
│   ├── character_consistency.rs (ML-based tracking)
│   ├── code_translator.rs (cross-platform code gen)
│   └── game_designer.rs (AI-assisted design)
└── src/services/ (Service Bridge to other sidecars)
```

## API Endpoints

### Unity

- `POST /api/v1/unity/generate` - Generate asset for Unity
- `GET /api/v1/unity/status` - Unity plugin status

### Unreal

- `POST /api/v1/unreal/generate` - Generate asset for Unreal
- `GET /api/v1/unreal/status` - Unreal plugin status

### Godot

- `POST /api/v1/godot/generate` - Generate asset for Godot
- `GET /api/v1/godot/status` - Godot plugin status

### Assets

- `POST /api/v1/assets/generate` - General asset generation
- `GET /api/v1/assets/{asset_id}` - Get asset by ID
- `GET /api/v1/assets/formats` - Supported formats

## Running

```bash
# Development
cargo run

# Production
cargo run --release

# With environment variables
cp .env.example .env
# Edit .env with your configuration
cargo run
```

## Dependencies

- rust-media-sidecar:8083 (Sovereign Render Engine)
- rust-sidecar-core:8080 (main orchestrator)

## Patents

This sidecar implements patented technologies:

1. Real-time Asset Generation in Editor (Patent Pending)
2. ESG Carbon-Negative Asset Generation (Patent Pending)

See `docs/GAME_DEV_SDK_PATENT_ANALYSIS_2026-10-22.md` for details.
