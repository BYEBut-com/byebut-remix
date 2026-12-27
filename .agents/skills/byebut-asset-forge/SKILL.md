---
name: byebut-asset-forge
description: USE WHEN generating game assets (images, sprites, sprite sheets, tilesets), applying chroma-key/trim/resize/grid-slice postprocessing, choosing genre playbooks, or integrating rust-media-sidecar postprocess into rust-game-dev-sidecar. NOT for 3D assets or Unity Editor work.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# ByeBut Asset Forge

Pipeline determinista de assets: `generate → postprocess → validate → register`.
Detalle completo en `docs/ASSET_FORGE.md` y `docs/GAME_GENRE_PLAYBOOKS.md`
(leer on-demand según el género — no cargar todo siempre).

## Endpoint

`POST http://127.0.0.1:8083/api/v1/media/postprocess`

```json
{
  "image_base64": "...",
  "ops": [
    { "op": "chroma_key", "color": "#00FF00", "tolerance": 60, "despill": true },
    { "op": "trim" },
    { "op": "resize", "width": 128, "height": 128, "fit": "exact" },
    { "op": "slice_grid", "cols": 4, "rows": 4, "trim_cells": true }
  ]
}
```

## Reglas rápidas

- Ops deterministas y ordenadas; `slice_grid` es terminal (devuelve `cells[]`).
- `ops_applied` en la respuesta = provenance para auditoría/replay.
- Validar `cells_meta` post-slice: celdas de 0px = sheet malo → regenerar.
- Prompts de generación: paleta limitada + estilo explícito por género
  (ver playbooks). Consistencia > variedad.

## Módulo

`rust-media-sidecar/src/modules/asset_postprocess.rs`. Integración con
`rust-game-dev-sidecar/src/modules/asset_generator.rs` pendiente de
`postprocess` field en `AssetGenerationRequest` (ver ASSET_FORGE.md §Integración).
