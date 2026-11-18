# ASSET_FORGE — Doctrina de generación de assets para ByeBut

> Estado: implementado (2026-11-18). Postproceso determinista en
> `rust-media-sidecar` (`POST /api/v1/media/postprocess`), doctrina propia —
> no copia de Grok Build.

## Principio

Todo asset que entra al engine de juego pasa por **generación → postproceso
determinista → validación → registro**. El postproceso es código puro
(`image` crate, cero LLM): mismo input + mismos parámetros = mismo output
binario. Esto hace los assets reproducibles, diffeables y medibles.

## Pipeline

```
prompt → BSRE (:8083 /media/generate-image|video)
       → postprocess (:8083 /media/postprocess)
       → asset final (PNG base64 + metadata)
```

### Ops disponibles (`POST /api/v1/media/postprocess`)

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

| Op           | Qué hace                                             | Cuándo usarla                                    |
| ------------ | ---------------------------------------------------- | ------------------------------------------------ |
| `chroma_key` | Fondo de color sólido → alpha transparente + despill | Sprites/personajes generados sobre verde/magenta |
| `trim`       | Recorta bordes 100% transparentes                    | Antes de normalizar tamaños                      |
| `resize`     | `exact` \| `contain` \| `cover`                      | Normalización a tamaño de engine                 |
| `slice_grid` | Corta sprite sheet en cols×rows, devuelve celdas PNG | Sheets de animación generados en una sola imagen |

`slice_grid` es terminal: devuelve `cells[]` + `cells_meta[]` (index, col,
row, w, h) en vez de `image_base64`.

## Contrato de salida

Toda respuesta incluye `ops_applied[]` — la lista ordenada de operaciones
aplicadas. Eso + el input hash permite replay exacto del asset.

## Reglas

1. **Determinismo**: no usar ops estocásticas. `chroma_key`/`trim`/`resize`/
   `slice_grid` son funciones puras de píxeles.
2. **Proveniencia**: el caller (game-dev `AssetGenerator`) debe propagar
   `ops_applied` al `asset_id`/metadata para auditoría.
3. **Validación**: post-`slice_grid`, verificar `cells_meta` — celdas de
   0px o counts inesperados = sheet mal generado → regenerar, no forzar.
4. **Carbono**: el postproceso corre local (~ms por imagen 1024²); la
   estimación de CO₂ sigue siendo `cpu_time_estimate` del media-sidecar.

## Integración game-dev — IMPLEMENTADA (2026-11-18)

`rust-game-dev-sidecar/src/modules/asset_generator.rs` ya corre el forge
completo: tras `generate-image` llama a `/api/v1/media/postprocess` cuando
hay ops. Prioridad: `postprocess` explícito (`Vec<PostOp>`, mismo JSON que
el media-sidecar) > playbook advisory del campo `genre`
(`modules/genre_playbook.rs`, espejo runtime de GAME_GENRE_PLAYBOOKS.md).
La respuesta expone `ops_applied`, `cells`/`cells_meta` (slice_grid) y
`postprocess_error`; el manifest registra `ops_applied` por asset.
Política: ops explícitas que fallan → generation falla; ops advisory que
fallan → asset crudo + `postprocess_error` (nunca se pierde el asset).

`character_consistency.rs` ahora compara histogramas RGB 4x4x4 entre
frames (intersección, ponderado por alpha) cuando `frames_data` son RGBA
crudos de `w*h*4` bytes — detecta drift de apariencia grosero, NO
verificación de identidad. Fallback declarado a uniformidad de tamaño.
