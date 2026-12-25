> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Especificación — Theme Manager + Arquitectura modular de tragamonedas web

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Estado: **PROPUESTA** (2026-11-28). No implementada.
> Audiencia: agentes y devs que vayan a construir la Fase 1-2 del roadmap casino.
> Relacionados: `rust-game-dev-sidecar/src/modules/casino/manifest.rs`,
> `.../games/slots.rs`, `landing-next/src/components/ide/casino/{skins.ts,symbols.tsx,reelEngine.ts}`.

---

## 0. Problema que resuelve

Hoy el sistema tiene **dos capas de "tema" desconectadas y parciales**:

- **Backend** (`GameManifest.theme`): `palette: Vec<String>` + `symbol_set: Option<String>` +
  `background_asset_id`. El `symbol_set` se guarda pero **nadie lo consume** — los juegos
  generados (`POST /games/generate`) reutilizan `default_olympus()`/`default_classic()`,
  o sea un "slot egipcio" sale con Zeus y Poseidón.
- **Frontend** (`skins.ts` + `symbols.tsx`): 5 skins hardcodeadas por nombre/regExp y ~20
  SVGs dibujados a mano. Un `symbol_id` desconocido cae a un fallback de 2 letras.

Lo que falta es un **tercer artefacto declarativo**: un _Theme Package_ JSON que diga
"para este juego, el símbolo `zeus` se ve así (sprite/imagen), suena así, brilla así,
y el fondo/ruleta/botones usan esta paleta". Con eso, el mismo motor Rust ejecuta
Olympus, Aliens o Fútbol sin tocar una línea de matemática.

Regla de oro (ya es doctrina del repo): **la matemática nunca lee el tema**.
`SlotsConfig` decide resultados; el Theme Package decide cómo se ven y suenan.

---

## 1. Theme Manager — qué es

Un **Theme Manager** es el resolvedor que, dado un `GameManifest`, produce un
`ResolvedTheme` completo y tipado que la capa visual consume. Tres responsabilidades:

1. **Resolución**: manifest → theme package (JSON) → skin CSS → defaults.
   Mismo patrón que `resolveCasinoSkin()` pero con assets reales, no solo clases.
2. **Validación**: schema JSON + checks de integridad (los `asset_id` referenciados
   existen en el bundle; todo símbolo del `SlotsConfig` tiene representación visual).
3. **Degradación honesta**: si falta un asset, cae a SVG built-in → fallback tipográfico.
   Nunca rompe la máquina (doctrina actual de `SlotIcon`).

### 1.1 Jerarquía de resolución (por precedencia)

```
1. manifest.theme_package        → package completo referenciado por id+version
2. manifest.theme (legacy)       → palette + symbol_set (compat v1)
3. skin implícita por nombre     → resolveCasinoSkin() actual (5 skins)
4. defaults                      → olympus + symbols.tsx built-ins
```

Cada nivel puede _override_ campos del anterior, nunca romper tipos.

### 1.2 Contrato del Theme Package (JSON)

Un theme package es UN archivo JSON autocontenido + un bundle de assets opcional.
Schema propuesto (`theme.schema.json`):

```jsonc
{
  "schema": "byebut.theme/v1",
  "theme_id": "olympus-gold",
  "version": "1.2.0",
  "display_name": "Olympus Gold",
  "author": "byebut-games",

  // ── Identidad visual ──────────────────────────────────────────
  "palette": {
    "bg_deep": "#0B1020",
    "bg_panel": "#18181b",
    "primary": "#F5C542",
    "primary_soft": "rgba(245,197,66,0.35)",
    "secondary": "#10B981",
    "accent": "#FDE68A",
    "danger": "#F87171",
    "text": "#F8FAFC",
    "text_dim": "#A1A1AA",
  },

  // ── Fondos / escenarios ───────────────────────────────────────
  "background": {
    "kind": "gradient|image|video|canvas3d",
    "asset_id": null, // ref al bundle si kind=image/video
    "gradient": ["#0B1020", "#1E1B4B", "#0B1020"],
    "overlay": { "vignette": 0.6, "grain": 0.15 },
  },

  // ── Símbolos ──────────────────────────────────────────────────
  // Clave = symbol_id EXACTO del SlotsConfig ("zeus", "seven", "wild_trident").
  // Todo símbolo del config DEBE tener entrada aquí o un `symbol_fallback`.
  "symbols": {
    "zeus": {
      "label": "Zeus",
      "tier": "premium", // premium|high|mid|low|wild|scatter
      "visual": {
        "kind": "image", // image|spritesheet|svg|animated|emoji-free
        "asset_id": "sym-zeus-v3", // → bundle.assets[sym-zeus-v3]
        "frames": 8, // si es spritesheet animado
        "fps": 12,
        "svg_fallback": "zeus", // id en symbols.tsx si el asset falta
      },
      "tint": { "hue": 0, "sat": 1.0 },
      "sfx": {
        "land": "sfx-reel-stop-heavy",
        "win": "sfx-win-premium",
        "anticipate": "sfx-near-miss",
      },
    },
    "wild_trident": {
      "label": "Tridente Wild",
      "tier": "wild",
      "visual": { "kind": "image", "asset_id": "sym-wild-trident", "frames": 6, "fps": 10 },
      "behavior_hint": "substitutes_all", // informativo p/ UI ("Sustituye a todos")
    },
    "scatter_bolt": {
      "label": "Rayo Scatter",
      "tier": "scatter",
      "visual": { "kind": "image", "asset_id": "sym-scatter-bolt", "frames": 4, "fps": 8 },
      "behavior_hint": "free_spins_trigger",
    },
  },

  // Fallback global para symbol_ids no declarados (juegos generados).
  "symbol_fallback": {
    "visual": { "kind": "svg", "svg_fallback": "generic" },
    "label_from_id": true, // muestra las 2 letras como hoy
  },

  // ── Presentación de wins / eventos ────────────────────────────
  "presentation": {
    "win_line": {
      "style": "beam|frame|particles",
      "color": "${palette.primary}",
      "duration_ms": 900,
    },
    "scatter_count": { "style": "ring_pulse", "interval_ms": 350 },
    "bigwin_tiers": [
      { "min_x_bet": 5, "label": "GRAN WIN", "burst": "coins", "sfx": "sfx-bigwin" },
      { "min_x_bet": 20, "label": "MEGA WIN", "burst": "coins_heavy", "sfx": "sfx-megawin" },
      { "min_x_bet": 50, "label": "EPIC WIN", "burst": "jackpot_rain", "sfx": "sfx-epic" },
    ],
    "jackpot": { "style": "full_screen_takeover", "sfx": "sfx-jackpot" },
    "free_spins": { "banner": "GIROS GRATIS", "accent": "${palette.secondary}" },
  },

  // ── Audio: mapa evento → asset ─────────────────────────────────
  "audio": {
    "master_gain": 0.8,
    "music_lobby": { "asset_id": "mus-lobby-olympus", "loop": true, "gain": 0.5 },
    "music_bonus": { "asset_id": "mus-bonus-temple", "loop": true, "gain": 0.6 },
    "events": {
      "spin_start": "sfx-spin-start",
      "reel_stop": "sfx-reel-stop",
      "reel_stop_last": "sfx-reel-stop-final",
      "win_small": "sfx-win-small",
      "win_big": "sfx-win-big",
      "scatter_3": "sfx-scatter-trigger",
      "cascade": "sfx-cascade-drop",
      "ui_click": "sfx-ui-click",
      "no_more_bets": "sfx-no-more-bets",
    },
  },

  // ── Motion / juice (timings en ms) ─────────────────────────────
  "motion": {
    "reel_decel_ms": 430,
    "anticipation_ms": 650, // creep de scatter (ver reelEngine creep)
    "bounce_cells": 0.13,
    "symbol_idle_anim": "none|sway|pulse|spin_slow",
    "win_shake_px": 4,
  },

  // ── Layout / formato ──────────────────────────────────────────
  "layout": {
    "grid": "5x3", // informativo — la verdad es SlotsConfig
    "paylines_style": "classic_lines|ways|cluster",
    "chrome": "classic_cabinet|modern|minimal",
    "bet_chips": [1, 5, 25, 100],
    "show_paytable_button": true,
  },
}
```

### 1.3 Bundles de assets

El JSON referencia assets por `asset_id`. El paquete vendible los lleva en un
manifest de assets (extender `manifest.assets: Vec<AssetRef>`):

```jsonc
// dentro del paquete del juego (manifest.assets)
{ "asset_id": "sym-zeus-v3",   "kind": "symbol_sheet", "path": "assets/sym-zeus-v3.webp", "frames": 8, "ops_applied": ["chroma_key","trim","resize_128"] }
{ "asset_id": "sfx-win-premium","kind": "audio",       "path": "assets/sfx-win-premium.ogg" }
{ "asset_id": "bg-olympus",    "kind": "background",   "path": "assets/bg-olympus.webp" }
```

Reglas:

- `kind ∈ symbol_sheet | symbol_image | background | ui | logo | audio`.
- Todo `asset_id` referenciado por el theme DEBE existir en `manifest.assets`
  o el validador lo reporta (`validate_theme` → warnings, no errores fatales).
- Formatos target: **WebP** para imágenes estáticas (o spritesheet), **OGG/MP3**
  para audio, SVG solo como fallback vectorial. Nada de PNGs de 2MB en runtime.

### 1.4 Ejemplo mínimo — tres variantes del MISMO motor

**Olympus** (ya existe, se formaliza): `theme_id: olympus-gold`, símbolos
`zeus/poseidon/...`, audio épico, paleta dorada.

**Aliens** (`theme_id: xeno-hive`):

```jsonc
"symbols": {
  "zeus":       { "visual": {"kind":"image","asset_id":"sym-alien-queen"}, "label":"Reina Xenomorfa" },
  "wild_trident":{ "visual": {"kind":"image","asset_id":"sym-alien-wild"},  "behavior_hint":"substitutes_all" },
  "scatter_bolt":{ "visual": {"kind":"image","asset_id":"sym-alien-egg"},   "behavior_hint":"free_spins_trigger" }
}
```

→ Mismo `SlotsConfig` (mismos ids `zeus`/`wild_trident`/`scatter_bolt`, mismos
pesos, misma paytable, mismos scatters→free spins), distinto theme package.
El slot juega idéntico; se ve y suena completamente distinto.

**Fútbol** (`theme_id: mundial`): mismos ids, assets de balón/botas/arco,
paleta verde-césped, audio de estadio.

**Conclusión clave**: con symbol_ids estables como contrato, un "reskin" es
100% declarativo — es exactamente lo que `default_fruity()` ya demuestra en el
backend ("mecánicas idénticas, solo cambia el set de símbolos"), pero a nivel
de assets reales en vez de solo re-etiquetar ids.

### 1.5 Generación asistida

`POST /games/generate` debería extenderse para producir theme packages:

1. LLM (Ollama byebut-mistral, ya usado en `llm_design`) devuelve:
   `theme_id`, `display_name`, `palette`, `symbol_concepts[]` (qué debe ser
   cada símbolo: "alien queen", "fútbol: balón"), `audio_mood`.
2. `rust-media-sidecar:8083` (Sovereign Render) genera las imágenes de símbolos
   y fondos (genre `casino` ya existe en `genre_playbook.rs`).
3. Un paso de postproceso (`rust-media-sidecar` postprocess / byebut-asset-forge)
   hace chroma-key + trim + resize a spritesheet.
4. El Theme Manager ensambla el JSON y lo valida.
5. `SlotsConfig` se sigue eligiendo de un catálogo de _math templates_
   (`olympus`, `classic`, `megaways`, y futuros generados con paytable
   calibrada por simulación — NUNCA paytable inventada por LLM sin validar RTP).

Separación estricta: **LLM diseña spec → media-sidecar produce assets →
Rust produce/valida matemática → theme JSON los ata**.

---

## 2. Arquitectura técnica modular — slots web

### 2.1 Principio rector

> El motor es un **productor de eventos determinista**; la presentación es un
> **consumidor de eventos**. Cero referencias cruzadas: el engine no sabe que
> existe React/Canvas/Unity, y la UI no calcula resultados.

Esto ya es casi verdad en ByeBut: el server decide el resultado completo y la
UI solo anima (`SlotsMachine` + `reelEngine`). La spec lo formaliza en 4 capas.

### 2.2 Las 4 capas

```
┌─────────────────────────────────────────────────────────────┐
│ L4 · PRESENTATION (por plataforma)                          │
│   Web DOM/Canvas · React adapter · PixiJS · Unity · Godot   │
│   Consume: GameEvent stream + ResolvedTheme                 │
├─────────────────────────────────────────────────────────────┤
│ L3 · THEME / ASSET LAYER                                    │
│   ThemeManager: resolve+validate theme package →            │
│   ResolvedTheme {palette, symbols→visual, audio map, motion}│
│   AssetLoader: fetch bundle, decode spritesheets/audio      │
├─────────────────────────────────────────────────────────────┤
│ L2 · PROTOCOL / API CONTRACT                                │
│   SpinRequest/SpinResponse · GameEvent schema ·             │
│   Fairness (commit-reveal) · SaveState (bonus/free spins)   │
├─────────────────────────────────────────────────────────────┤
│ L1 · GAME CORE (puro, sin I/O, sin reloj, sin DOM)          │
│   Math engine: RNG seeded, paytable eval, paylines/ways,    │
│   scatter/free-spins/jackpot/cascade state machines         │
│   Implementación: Rust (sidecar) o TS/WASM para client-side │
└─────────────────────────────────────────────────────────────┘
```

### 2.3 L1 — Game Core (el motor)

Responsabilidades ÚNICAS:

- `spin(config, rng_seed_material, bet, picks) → GameOutcome` — función pura.
- Evaluación de paylines/ways/cluster, wild/scatter, free spins (con su
  sub-stream determinista), cascadas, jackpot (recibe `pot_before`, devuelve
  `pot_after` — el pozo vive afuera, como ya hace `spin_with_pot`).
- State machine de juegos multi-paso (mines): `bet → reveal tiles → cashout/bust`,
  con nonce persistente por ronda.
- **Nada de**: timers, animación, audio, DOM, red, fechas. El tiempo y la
  presentación son problema de L4.

En ByeBut esto ya existe en Rust (`modules/casino/games/*.rs`). Para
integración client-side (demo offline, Unity), compilar el mismo core a
**WASM** o mantener un port TS espejo con tests de equivalencia
(mismos seeds → mismos grids; `reelEngine.test.ts` ya apunta a este patrón).

### 2.4 L2 — Protocol Contract

Contrato JSON estable entre core y cualquier presentación:

```ts
// Request (cliente → engine/API)
interface SpinRequest {
  game_id: string;
  bet: number;
  client_seed?: string; // fairness
  nonce?: number; // explícito = verify-mode (no consume contador)
  picks?: GamePicks; // roulette bets / dice pick / mines action / plinko risk
}

// Response (engine → cliente): resultado COMPLETO, reproducible
interface SpinResponse {
  game_type: string;
  nonce: number;
  client_seed: string;
  result: GameOutcome; // union por tipo — ver schemas por juego
  commit?: string; // server_seed_commit para fairness UI
}

// Stream de eventos para animación (L1 puede emitirlos o L4 los deriva)
type GameEvent =
  | { type: 'spin_started'; bet: number }
  | { type: 'reel_stopped'; reel: number; symbol_id: string }
  | { type: 'reel_window'; reel: number; symbols: string[] } // strip cosmético
  | { type: 'win_line'; line: number; symbol: string; amount: number; cells: [number, number][] }
  | { type: 'scatter_count'; count: number; needed: number }
  | { type: 'anticipation'; active: boolean } // 2 scatters en reels 1-4
  | { type: 'free_spins_triggered'; spins: number }
  | { type: 'bonus_spin'; index: number; total: number; win: number }
  | { type: 'cascade'; round: number; multiplier: number }
  | { type: 'jackpot_won'; amount: number; pot_before: number }
  | { type: 'bigwin_tier'; tier: 'big' | 'mega' | 'epic'; x_bet: number }
  | { type: 'round_result'; total_win: number; net: number }
  | { type: 'round_error'; code: string; message: string };
```

Puntos de diseño:

- **El outcome llega completo** (ya es así: `/play` devuelve todo el grid +
  bonus + cascades). L4 anima un resultado ya decidido — por eso es
  reproducible y verificable. La animación es "teatro" sobre datos reales.
- **`reel_window` vs grid**: el strip de fillers es cosmético (L4 lo genera
  con el symbol pool del config); el grid final es sagrado (viene del engine).
- **Multi-step** (mines): `picks.action` + mismo `nonce` = la ronda es una
  secuencia de eventos, no un solo spin.
- **Fairness**: `commit` en GET /games, `verify` reproduce cualquier nonce.
  El Theme Manager jamás toca seeds.

### 2.5 L3 — Theme/Asset Layer (donde vive el Theme Manager)

```ts
interface ResolvedTheme {
  palette: Palette;
  background: BackgroundSpec;
  symbols: Map<string, ResolvedSymbolVisual>; // symbol_id → sprite/svg/audio
  presentation: PresentationSpec; // win styles, tiers, banners
  audio: AudioMap; // evento → AudioBuffer/URL
  motion: MotionSpec; // timings del juice
  layout: LayoutSpec;
}

class ThemeManager {
  async resolve(manifest: GameManifest, bundle?: AssetBundle): Promise<ResolvedTheme>;
  validate(theme: ThemePackage, config: SlotsConfig): ValidationReport;
}
```

`validate()` chequea (warnings, no fatales):

- todo `symbol_id` de `SlotsConfig.symbols + wild + scatter` tiene entrada en
  `theme.symbols` o cae a `symbol_fallback` (reporta cuáles);
- todo `asset_id` referenciado existe en `manifest.assets`;
- `paylines_style` coherente con `SlotsConfig` (cluster theme + ways config = warn).

`AssetLoader` (L3 también): resuelve `asset_id → URL`, decodifica
spritesheets (frames × fps → animación), precachea audio con
`AudioContext.decodeAudioData`. Cache por `theme_id@version`.

### 2.6 L4 — Presentation adapters

Mismo `ResolvedTheme` + mismo stream de `GameEvent`, distinta piel de render:

| Adapter                       | Target                  | Notas                                                                                                                                                                         |
| ----------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WebSlotsAdapter` (DOM/React) | `/ide/casino`           | El actual: SlotsMachine + reelEngine + SlotIcon. Se refactoriza para consumir `ResolvedSymbolVisual` en vez de `SlotIcon` hardcodeado.                                        |
| `Canvas2DAdapter`             | embeds ligeros          | Para iframes de terceros sin React.                                                                                                                                           |
| `PixiAdapter`                 | juegos "premium"        | Partículas, shaders de win, cascadas con fisica. Mismo event stream.                                                                                                          |
| `UnityAdapter`/`GodotAdapter` | paquetes B2B exportados | Consume el manifest + theme JSON + asset bundle; el engine Rust se expone como API del lado servidor (modelo casino real: server-authoritative) o WASM client-side para demo. |

Contrato del adapter:

```ts
interface GameAdapter {
  mount(el: HTMLElement, ctx: { theme: ResolvedTheme; events: GameEventSource }): void;
  unmount(): void;
  // L4 NUNCA llama al engine directamente — recibe events del host
}
```

### 2.7 Estado del juego (dónde vive)

- **Server-authoritative (casino real)**: créditos, nonce, pot, stats → sidecar.
  El cliente es presentacional puro. (Modelo actual de ByeBut — correcto.)
- **Client-side demo**: mismo L1 compilado a WASM/TS con seed local; el
  `client_seed` lo elige el usuario y `/verify` sigue funcionando contra el
  mismo algoritmo. Útil para el "Jugar demo" de `/games` sin backend.
- **Estado efímero de UI** (reel positions, anim phase, hover): L4 local,
  nunca se persiste ni se confía para payouts.

### 2.8 Estructura de código propuesta (monorepo)

```
rust-game-dev-sidecar/src/modules/casino/
  games/           # L1 math (ya existe)
  manifest.rs      # + theme_package_id, theme_version
  theme/           # NUEVO — validación de theme packages (schema check,
                   #   symbol coverage vs SlotsConfig, asset refs)
landing-next/src/components/ide/casino/
  engine/          # L2: tipos GameEvent, SpinRequest/Response, state machine UI
  theme/           # L3: ThemeManager.ts, AssetLoader.ts, theme.schema.ts
  adapters/web/    # L4: SlotsMachine (refactor), RouletteTable, etc.
  themes/          # packages JSON: olympus-gold.theme.json, xeno-hive.theme.json…
```

### 2.9 Integración B2B (lo que vende ByeBut Games)

Un paquete exportable = `manifest.json + theme package + asset bundle + engine`:

```
byebut-game-package/
  manifest.json          # GameManifest completo
  theme.theme.json       # Theme Package (sección 1.2)
  assets/                # symbol sheets, audio, backgrounds
  engine/                # spec del core (endpoints o WASM)
  INTEGRATION.md         # cómo embeber: REST + iframe | npm | Unity package
```

El integrador (casino licenciado) implementa solo un `GameEventSource` +
un adapter de su plataforma. La matemática es auditable (commit-reveal)
y el tema es swappeable sin tocarla.

---

## 3. Roadmap sugerido (encadenado con el análisis previo)

| Fase | Entregable                                                                                                                      | Depende de           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| T1   | `theme.schema.json` + `ThemeManager.resolve/validate` (TS) + `ResolvedTheme`                                                    | nada — puro frontend |
| T2   | `SlotIcon` → `SymbolRenderer` que consume `ResolvedSymbolVisual` (image/spritesheet/svg) manteniendo los 20 SVGs como built-ins | T1                   |
| T3   | `skins.ts` → genera `ResolvedTheme` desde skins existentes (compat: las 5 skins se expresan como theme packages mínimos)        | T1                   |
| T4   | `POST /games/generate` v2: LLM spec → media-sidecar assets → theme package JSON + math template                                 | T1-T3 + :8083        |
| T5   | Panel "Crear juego" en `/ide/casino` (prompt → preview con theme real → publish)                                                | T4                   |
| T6   | `/games` lee catálogo real (server-side fetch, sin sidecar-key en browser)                                                      | T5                   |
| T7   | Export B2B: zip manifest+theme+assets+INTEGRATION.md                                                                            | T4                   |

## 4. Decisiones abiertas

- **Spritesheets vs imágenes sueltas**: spritesheet (1 archivo, frames) es lo
  estándar y ahorra requests; definir pipeline de generación en media-sidecar
  para output en grilla (ej. 8 frames 128×128 en una hoja 1024×128).
- **Audio**: ¿generar SFX con media-sidecar o pack curado? Recomendado: pack
  curado base + slots por tema generados después.
- **WASM del core**: ¿compilar `slots.rs` a WASM para demo client-side, o
  mantener demo server-side? WASM es más trabajo pero habilita el embed B2B
  sin servidor de juego.
- **Versionado de themes**: `theme_id@version` inmutable; un juego publicado
  pinea su versión (un reskin = nuevo manifest o bump de versión).
