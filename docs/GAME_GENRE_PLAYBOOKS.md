# GAME_GENRE_PLAYBOOKS — Playbooks por género para el asset-forge

> Cada playbook define: pipeline de assets, ops de postproceso, validaciones
> y qué agentes del enjambre intervienen. Complementa `docs/ASSET_FORGE.md`.

## 2D Pixel Art / Indie

- **Generación**: prompts con paleta limitada ("pixel art, 16 colors, SNES style").
- **Postproceso**: `chroma_key #00FF00 tol 40` → `trim` → `resize 32x32 exact`
  (o al tile size del engine) → `slice_grid` si es sheet.
- **Validación**: máx 32 colores por frame (quantize offline si excede);
  frames de animación con mismo tamaño.
- **Agentes**: `rust-game-dev` cell → `game_designer`/`asset_generator`;
  `rust-media` cell → postprocess.

## Visual Novel / Story-driven

- **Assets**: backgrounds 1920×1080 `resize contain`, sprites de personaje
  `chroma_key magenta` + `trim`, expresiones como `slice_grid` 1×N.
- **Validación**: consistencia de personaje vía `character_consistency.rs`
  (descriptor histogramas RGB 4x4x4 — drift de apariencia, no identidad)
  antes de aceptar el set.

## Roguelike / Dungeon Crawler

- **Tiles**: tilesets 16×16/32×32 — generar tile por tile o sheet 8×8 y
  `slice_grid 8 8`.
- **Validación**: tiles conectables (regla blob-47 o similar) — check
  determinista de bordes en el engine, no en postproceso.

## Platformer / Metroidvania

- **Sprites**: sheets de animación 4×N frames — `slice_grid cols=4 rows=N`
  con `trim_cells=true` para normalizar frames.
- **Tiles**: autotiling se resuelve en engine; el forge solo entrega tiles
  limpios (sin chroma residual: verificar alpha=0 en esquinas).

## Card Game / UI-heavy

- **Assets**: iconos 128×128 `resize exact`, fondos `resize contain`.
- **Prioridad**: consistencia de estilo > variedad — usar `style` fijo en
  generate-image (quality/style param del media-sidecar).

## 3D-lite / Isometric

- **Assets**: renders fijos isométricos — `resize contain` a tile isométrico
  (2:1), `trim` para hitbox ajustado.
- **Postproceso 3D real** (normales, LODs) queda fuera del forge 2D —
  eso es territory de `asset-transformer-toolkit` (Unity), no de este sidecar.

## Casino / Slots / Table Games (2026-11-19)

- **Alcance**: play-money/B2B únicamente — ver `docs/CASINO_GAMES.md`.
  La matemática del juego vive en `rust-game-dev-sidecar/src/modules/casino/`
  (Rust determinista, RNG provably-fair); el forge solo produce assets.
- **Fondos/UI**: prompt con "solid magenta background #FF00FF" →
  `chroma_key #FF00FF tol 60 despill` → `trim`. Aplicado automáticamente
  por `genre_playbook.rs` cuando `genre` contiene casino/slot/roulette/
  crash/gambling.
- **Symbol sheets** (slots): generar sheet y `slice_grid cols rows` con
  `trim_cells=true` — cols/rows SIEMPRE explícitos del caller (el playbook
  no los inventa: dependen del layout del engine).
- **Ruleta/crash**: fondos `resize contain`; assets de mesa/bote
  `resize exact` a pot size.
- **Validación**: símbolos del sheet deben ser visualmente distinguibles
  a 64×64 (check de histograma por celda post-slice — `palette_scorer`
  como referencia); consistencia vía `character_consistency.rs` si hay
  serie de frames.

## Reglas transversales

1. Todo asset persistido lleva `ops_applied` + prompt hash en metadata.
2. Assets rechazados por validación NO se registran — se loguea el motivo
   y se regenera con prompt ajustado (máx 3 intentos, luego escalar).
3. El playbook del género es advisory: el agente puede proponer ops
   distintas si la validación las justifica — pero el resultado siempre
   pasa por las mismas ops deterministas.
