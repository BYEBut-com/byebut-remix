# Game Dev Sidecar — contrato y capacidades

> Movido desde `AGENTS.md` §3 (poda 2026-11-30). Estado volátil (online/offline, puertos pm2) → `docs/STATE.md` §"Sidecars y puertos".

`rust-game-dev-sidecar/` — sidecar Rust para desarrollo de juegos (:8090).

## API real

- `/api/v1/{unity,unreal,godot}/generate` → AssetGenerator → media-sidecar:8083
- `/api/v1/media/{generate-image,generate-video}` — SOvereign Render/BSRE. Contrato verificado end-to-end 2026-11-13: PNG/JPG real base64, ~7s, 512x512.
- `/api/v1/assets/{generate,{id},formats}` → store en memoria
- `/api/v1/game-dev/{design,translate,consistency}` → LLM Ollama/rust-llm-sidecar. GameDesigner/CodeTranslator son LLM-first con fallback template/pattern-match; la respuesta incluye `source` + `degraded` honestos.
- `/api/v1/game-dev/learning/{metrics,insights,sync}` → GameLearningEngine
- `/api/v1/game-dev/history{,/{id},/{id}/restore}` — versionado, cap 500, JSONL opt via `BYEBUT_GAME_DEV_HISTORY_PATH`
- `/api/v1/assets/manifest` + `/{id}/manifest` — proveniencia (prompt/provider/params/carbon), JSONL opt via `BYEBUT_GAME_DEV_MANIFEST_PATH`
- `POST /api/v1/game-dev/consistency/palette` — histograma RGB 4x4x4 cosine similarity real via crate `image` (NO heurística)
- `asset_context: string[]` en design/translate — assets existentes del proyecto inyectados en el prompt LLM (anti "código que referencia assets inexistentes")

## Model routing

- design → `BYEBUT_GAME_DEV_DESIGN_MODEL` (default byebut-mistral)
- translate → `BYEBUT_GAME_DEV_TRANSLATE_MODEL` (default qwen2.5-coder:7b)
- `"fast":true` en body → `BYEBUT_GAME_DEV_FAST_MODEL` (default qwen2.5:1.5b-instruct, ~7s vs ~6min en CPU)
- `LlmCache` en memoria: respuestas ollama:* se sirven en ~ms con `"cached":true` (TTL 24h, max 500, `BYEBUT_GAME_DEV_CACHE=off`)

## Carbon

media-sidecar reporta `carbon_footprint_g` + `carbon_source` (`"cpu_time_estimate_65w_gridavg"` — estimación por tiempo CPU, no medición real). game-dev propaga y declara origen en metadata/manifest.

## Learning

`record_event` → battery canónico `self_generated/game_dev_learning.jsonl` (domain `gamedev:*`, dedup por task_id; `BYEBUT_GAME_DEV_BATTERY=off` desactiva).

## SDK

`crates/byebut-game-dev-sdk` (cdylib FFI C ABI) — sin consumidores aún.

## Plugins

- **Godot** (`godot-addon/byebut_ai/`, MVP 2026-11-13): panel editor → `POST :8090/api/v1/assets/generate` → `res://byebut_assets/`. Godot 4.x GDScript puro. v2: galería draggeable (type "files" → Sprite2D al drop), style anchor, tab History con restore, manifest viewer. E2E verificado 2026-11-13 (Godot 4.7.2 headless): asset PNG 631KB reimportado, GDD vía fast model, traducción OK pero tier fast da GDScript mediocre — para código real usar `fast=false`. 13/13 cargo tests + gallery headless PASS.
- **Unity** (`unity-plugin/`, MVP 2026-11-13): EditorWindow C# "Window > ByeBut AI" — assets/design/translate contra :8090. UPM package `com.byebut.ai`. **NO COMPILADO** (Unity no instalado) — schemas JSON verificados contra Rust real; validar en Unity 2021.3+ antes de usar. Video assets → `.bin` (Unity no importa).

## OJO — trampas conocidas

- `/api/v1/fusion/dpg/generate` NO es generador de imágenes (devuelve `Vec<f32>` procedural) — no usar para assets.
- Las rutas `/api/v1/game-dev/*` deben registrarse ANTES de `configure_routes` en main.rs (scopes actix sin backtracking → 404 si van después).
- `slots.rs`/casino games documentados en `docs/STATE.md` (v4.x Hold&Win, math cert, Tier A) y `docs/CASINO_GAMES.md`, `docs/GAMES_ENGINE_V4_ARCHITECTURE.md`.

## Análisis de nicho

`docs/GAME_DEV_NICHE_FRICTION_ANALYSIS_2026-11-13.md` — fricciones del mercado (undo ausente, samey, proveniencia, lock-in) mapeadas a soluciones ByeBut.

## Proxy Express

`server/routes/game_dev.ts` → `/api/v1/game-dev/*` (auth JWT requerida).
