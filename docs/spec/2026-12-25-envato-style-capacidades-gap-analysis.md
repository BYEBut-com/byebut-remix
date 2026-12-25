# Gap Analysis: ByeBut vs Envato Elements — Catálogo completo de capacidades

**Fecha**: 2026-12-25
**Estado**: Draft — inventario de capacidades existentes vs faltantes
**Objetivo**: Que el swarm implemente TODO el catálogo de Envato usando capacidades propias

---

## Catálogo Envato Elements (referencia)

### Stock Libraries
- Photos: 16.7M+
- Sound Effects: 950K+
- Video Templates: 160K+
- Graphic Templates: 440K+
- Stock Videos: 10.2M+
- Fonts: 83K+
- Graphics: 300K+
- Presentation Templates: 220K+
- Royalty-Free Music: 380K+
- 3D: 380K+
- LUTs: 53K+

### AI Tools
- AI Image
- AI Sound
- AI Image editor
- AI Voice
- AI Video
- AI Graphics
- AI Music
- Burst Mode (6 direcciones creativas)
- Style Transfer
- Outfit Change
- Generate B-roll
- Background Swap
- Apparel Mockup
- Merch Mockup
- Relight & Recolour
- Packaging Mockup
- Device Mockup
- Product Shot
- Character Swap

---

## Capacidades ByeBut existentes (verificadas en disco)

### ✅ Media Generation (rust-media-sidecar :8083)
- `POST /api/v1/media/generate-image` — SovereignRenderEngine (BSRE), imagen PNG/JPG base64, 100% local
- `POST /api/v1/media/generate-video` — SovereignRenderEngine, video MP4 base64, 100% local
- `POST /api/v1/media/adaptive/generate` — AdaptiveVideoEngine
- `POST /api/v1/media/postprocess` — chroma key, filtros, postproceso

### ✅ Audio (rust-media-sidecar :8083)
- `POST /api/v1/audio/record/start` — grabación del mic
- `POST /api/v1/audio/record/stop` — detener grabación
- `GET /api/v1/audio/record/list` — listar grabaciones
- `GET /api/v1/audio/record/{id}/transcript` — STT acumulado
- `GET /api/v1/audio/record/{id}` — descargar WAV

### ✅ Game Dev Assets (rust-game-dev-sidecar :8090)
- `POST /api/v1/assets/generate` — delega a media-sidecar (DPG/BSRE)
- `GET /api/v1/assets/{id}` — metadata del asset generado
- `POST /api/v1/game-dev/design` — GameDesigner (GDD via LLM)
- `POST /api/v1/game-dev/translate` — CodeTranslator (C#/C++/GDScript)
- `POST /api/v1/game-dev/consistency/palette` — histograma RGB 4x4x4
- Plugins Godot/Unity

### ✅ LLM Routing (rust-llm-sidecar :8092)
- Modelos remotos: Gemini, Claude, Groq, DeepSeek, Qwen, MiniMax, GLM
- Modelos locales: nomic-embed-text:latest, qwen2.5:1.5b
- Routing por task_type (design, codegen, etc.)
- Cache + UCB1 learned

### ✅ Swarm Orchestration (rust-autonomous-sidecar :8084)
- 12+ agentes del swarm (SpecAgent, CodeGenerationAgent, GitAgent, etc.)
- Goal pipeline, task chaining, duo verification
- Nervio multi-agente

### ✅ 5 Superpoderes Rust
- Local AI NLP
- Crypto Envelope
- Rule Engine
- CO2 Tracker
- Security Sentry

---

## Gaps críticos vs Envato

### ❌ Stock Libraries masivas
- Photos stock (16.7M) — NO tenemos librería
- Sound Effects stock (950K) — NO tenemos librería
- Stock Videos (10.2M) — NO tenemos librería
- Fonts (83K) — NO tenemos librería
- Graphics (300K) — NO tenemos librería
- 3D assets (380K) — NO tenemos librería
- LUTs (53K) — NO tenemos librería
- Royalty-Free Music (380K) — NO tenemos librería

### ❌ Templates
- Video Templates (160K) — NO tenemos
- Graphic Templates (440K) — NO tenemos
- Presentation Templates (220K) — NO tenemos

### ❌ Mockup Generators
- Apparel Mockup — NO tenemos
- Merch Mockup — NO tenemos
- Packaging Mockup — NO tenemos
- Device Mockup — NO tenemos
- Product Shot — NO tenemos

### ❌ AI Tools faltantes
- AI Voice (TTS) — TENEMOS STT pero NO TTS
- AI Music generación — NO tenemos (solo grabación/STT)
- AI Graphics editor — NO tenemos (solo generación desde cero)
- Burst Mode (6 variantes) — NO tenemos
- Style Transfer — NO tenemos
- Background Swap — NO tenemos
- Character Swap — NO tenemos
- Outfit Change — NO tenemos
- Relight & Recolour — NO tenemos

### ❌ Marketplace/subscriptions
- No tenemos marketplace de assets
- No tenemos sistema de créditos/plans tipo Envato

---

## Plan de implementación (swarm-first)

### Fase 1: Stock Libraries (ingestión y curaduría)
1. **StockLibraryAgent** — ingesta de assets libres de regalías desde fuentes públicas:
   - Unsplash (photos)
   - Freesound (audio)
   - Pexels (videos)
   - Google Fonts (fuentes)
   - Sketchfab (3D, parcial)
   - BlenderKit (3D, parcial)
   - LUTs desde presets de DaVinci Resolve/OpenColorIO
2. Store en Supabase o sistema local (`.agents/data/stock-library/`)
3. Metadata indexing (tags, estilo, paleta, mood)
4. Search API (`GET /api/v1/stock/search`)

### Fase 2: Templates System
1. **TemplateForgeAgent** — generar templates desde LLM + media-sidecar:
   - Video templates (motion graphics, intros, outros)
   - Graphic templates (social media, banners, posters)
   - Presentation templates (slides, decks)
2. Preview generation + downloadable export
3. Metadata para search (category, style, industry)

### Fase 3: Mockup Generators
1. **MockupAgent** — generación de mockups:
   - Apparel (t-shirts, hoodies)
   - Merch (mugs, stickers)
   - Packaging (boxes, bottles)
   - Device (phone, tablet, laptop)
   - Product shot (photorealistic)
2. Composición con assets generados + backgrounds
3. Smart objects (usuario sube logo → se coloca en mockup)

### Fase 4: AI Tools faltantes
1. **TTS Agent** — text-to-speech ( Whisper TTS, Coqui, o ElevenLabs vía API)
2. **MusicAgent** — generación musical (MusicGen, AudioLDM)
3. **ImageEditorAgent** — edición de imágenes existentes (inpainting, outpainting, style transfer)
4. **BurstModeAgent** — 6 variantes creativas desde un prompt (paralelización LLM)
5. **BackgroundSwapAgent** — remove background + reemplazo
6. **CharacterSwapAgent** — intercambio de personajes en escenas

### Fase 5: Marketplace Layer
1. **CreditsSystem** — créditos por plan (1 crédito = 1 generación o 1 descarga stock)
2. **SubscriptionEngine** — planes mensuales/anuales
3. **AssetUsageTracking** — tracking de uso por usuario
4. **LicenseManager** — licencias (commercial, editorial, personal)

---

## Priorización

### P0 (crítico para match Envato)
- Stock Libraries ingesta (photos, audio, videos, fonts)
- Mockup Generators (apparel, device, product)
- AI Voice (TTS)
- AI Music generación

### P1 (completar toolkit)
- Templates (video, graphic, presentation)
- Image Editor (style transfer, background swap)
- Burst Mode

### P2 (nice-to-have)
- 3D assets masivos
- LUTs library
- Marketplace layer (si se decide modelo de negocio tipo Envato)

---

## Dependencias técnicas

- Storage: Supabase (images/audio en buckets, metadata en tablas)
- Audio TTS: Whisper TTS (local) o Coqui TTS
- Music: MusicGen (local via rust-media-sidecar) o AudioLDM
- Image editing: Stable Diffusion img2img, ControlNet
- Mockups: plantillas PSD/Blender composables vía scripts
- Search: Postgres full-text search + embeddings (nomic-embed-text)

---

## Próximos pasos

✅ Specs creadas (2026-12-25) — absorción completa de conocimiento Envato + GitHub/papers:
1. `2026-12-25-agent-outfit-anyone-virtual-try-on.md` — Outfit Change (dual-path diffusion, ReferenceNet)
2. `2026-12-25-agent-ic-light-relight-recolour.md` — Relight & Recolour (text/background-conditioned, HDR consistency)
3. `2026-12-25-agent-background-swap-segmentation.md` — Background Swap (YOLOv8 + alpha composición)
4. `2026-12-25-agent-mockup-generator-apparel-device.md` — Mockup Generator (apparel + device + product shots)
5. `2026-12-25-agent-style-transfer.md` — Style Transfer (fast + optimization-based)
6. `2026-12-25-agent-tts-ai-voice.md` — AI Voice (Coqui TTS XTTS v2, voice cloning)
7. `2026-12-25-agent-music-generation.md` — AI Music (MusicGen, text-to-music)
8. `2026-12-25-agent-burst-mode-creative-variants.md` — Burst Mode (6 variantes paralelas, LLM + media)
9. `2026-12-25-agent-luts-color-grading.md` — LUTs Color Grading (.cube, tetrahedral interpolation)
10. `2026-12-25-agent-3d-generation-mesh.md` — 3D Mesh Generation (MeshFlow, Direct3D-V3, LN3Diff)
11. `2026-12-25-agent-font-generation.md` — Font Generation (MX-Font, CF-Font, STEFANN)
12. `2026-12-25-agent-character-swap-video.md` — Character Swap Video (MoCha, Kawarimi, SwapAnyone)
13. `2026-12-25-agent-inpainting-outpainting.md` — Inpainting/Outpainting (SD inpainting, ControlNet, infinite canvas)
14. `2026-12-25-agent-super-resolution.md` — Super-Resolution (Real-ESRGAN, ESRGAN)
15. `2026-12-25-agent-stock-library-ingesta.md` — Stock Library Ingesta (Unsplash, Freesound, Pexels, Google Fonts, Sketchfab)
16. `2026-12-25-agent-templates-generation.md` — Templates Generation (video/graphic/presentation)

Pendientes:
- Implementación de specs creadas (orden a definir por usuario)
- Marketplace layer (créditos, suscripciones, licencias)

---

**Estado**: ✅ Inventariado + 8 specs creadas. Falta priorizar y empezar implementación.
