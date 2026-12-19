# PROCEDURAL NEURAL LITE (PNL) — Spec v3

> Motor propio de generación de media: capas editables, imagen→video, transcripción (archivo + live), texto→video. **100% self-hosted, CPU-only, soberano.** Sin Google en runtime. Inspirado en lo que Gemini hace con granjas de GPUs — nosotros lo hacemos con matemática procedural + una capa neural liviana.

**Estado**: ✅ Spec activo — investigación cerrada (R2/R8 + barrido exótico §3.5), ejecución delegada al swarm (GoalOrchestrator :8084).

---

## 0. Contexto y restricción dura

- Hardware: Intel UHD 630, **sin NVIDIA, sin GPU dedicada**. Diffusion de píxeles (Sora-style) es inviable — horas por clip en CPU.
- Los 4 casos de uso objetivo son **motion graphics** (reels, UI/UX, broadcast, explicativos), NO fotorrealismo. Motion graphics se compone procedural con calidad de agencia.
- Tesis del usuario: no aceptar "no se puede" — encontrar el espacio donde difundir sea barato. **La mutación: difundir el programa que produce los píxeles, no los píxeles.**

## 1. Arquitectura

Nuevo crate **`rust-pnl-sidecar`** en `:8095`, aditivo (no toca sidecars existentes salvo wiring):

| Subsistema | Función | Tecnología |
|---|---|---|
| **Oído (STT)** | Transcripción archivo + live | whisper.cpp local, PCM 16kHz, modelo GGML small, CPU-only |
| **Cerebro (LLM)** | Genera scene-specs JSON y SVG por capas | rust-llm-sidecar `:8092` (Groq/Claude — NO Google), `task_type` nuevo `pnl_svg` |
| **Escena** | Scene-graph declarativo: layers, keyframes, easing (spring/cubic-bezier), cámara 2D/2.5D, partículas, máscaras, blend modes, física-lite | Formato propio versionado (más rico que Lottie) |
| **Render/Export** | Rasterizer CPU en Rust (shapes/text/gradientes) → frames → ffmpeg → MP4. **+ export Lottie JSON y SVG animado** del mismo spec | ffmpeg 9.0.2 ya instalado |

Endpoints objetivo:
- `GET /health`, `/live`, `/ready` — convención sidecars + auth `x-sidecar-key`
- `POST /stt/transcribe` — audio (wav/mp3/webm/ogg) → texto ES
- `WS /stt/live` — streaming PCM → interim/final transcripts
- `POST /pnl/svg-layers` — prompt → SVG por capas (`<g>` por elemento, `<text>` editables). Sanitizar con DOMPurify en frontend.
- `POST /pnl/render` — scene-spec JSON → MP4 + Lottie JSON
- `POST /pnl/scene` — prompt → scene-spec JSON (vía :8092)

## 2. Endpoints (contrato)

```jsonc
// POST /pnl/svg-layers
{ "prompt": "...", "aspect": "9:16", "style": "..." }
→ { "svg": "<svg .....</svg>", "layers": [{"id","type","name"}], "preview_png_b64": "..." }

// POST /pnl/render
{ "spec": { /* scene-graph v1 */ }, "format": "mp4|lottie|svg", "duration_s": 10 }
→ { "mp4_url": "...", "lottie_url": "...", "frames": 300 }

// POST /stt/transcribe  (multipart o b64)
{ "audio_b64": "...", "mime": "audio/wav", "language": "es" }
→ { "text": "...", "segments": [{"start","end","text"}], "duration_s": 12.3 }
```

## 3. Frente de investigación — mecanismos de otros dominios

La pregunta del usuario: ¿qué mecanismo existe para OTRA función que sea equivalente o mejor? Barrido completo, prior art verificado:

### 3.1 Candidatos de "diffusión liviana" (R1–R8)

| # | Mecanismo | Dominio origen | Qué aporta a PNL |
|---|---|---|---|
| R1 | **Scene-Space Diffusion (SSD)** | Nuestro invento | Flow-matching sobre parámetros del scene-graph (~KB) en vez de píxeles. Denoise en ms-CPU → renderer produce video. Duración arbitraria (t = parámetro). Dataset auto-generado por P2-P4. **Nadie lo tiene como producto.** |
| R2/R3 | **NeRV / FFNeRV / NeRV++ / E-NeRV / DS-NeRV / STF-NeRV** | Compresión de video neuronal | Un clip = pesos de MLP implícita (frame_idx,x,y → RGB). ~100KB-1MB. Decode = evaluar red por píxel (paralelizable CPU). |
| R3b | **NeRV-Diffusion** (arXiv 2509.24353, UMD) | Diffusion sobre INR | **EXISTE**: tokenizer = hypernetwork que comprime video → weight tokens (kernels INR); denoiser = DiT vanilla sin cross-frame attention. Generador 3.5M/14M/55M params. Time-interpolation → 128 frames desde 16 de training (**duración libre**). Weight-space liso → morphing entre videos. Papers relacionados: NeRV++ (VCIP'24), E-NeRV (2022), DS-NeRV (CVPR'24), STF-NeRV (JVCIR'26). |
| R4 | Neural video codecs real-time | Compresión | GRACE, LiVeAction (DCC'26) — decoders INR CPU-eficientes. |
| R5 | Neural audio codecs | Audio | SoundStream/EnCodec/AudioDec/LDCodec — audio → tokens discretos; misma idea para scene-graphs. Soundtracks/SFX neuronales en CPU. |
| R6 | Games: baked sims, flipbooks, WFC | Games | Calidad + hardware débil hace 30 años. Filosofía demoscene: dominar matemática > importar modelos. |
| R7 | SDF (signed distance fields) | Fonts/graphics | Resolución infinita a costo constante. |
| R8 | **LottieGPT** (CVPR 2026, arXiv 2604.11792, Tsinghua/BIGAI) | Tokenización de animación vectorial | **EXISTE**: tokenizer Lottie — jerarquía layers→shapes→primitives + **keyframe-based motion compression** (300 frames → 5 keyframes = 98%). Dataset LottieAnimation-660K (de After Effects vía Bodymovin — pipeline existe), LottieImage-15M. LottieGPT = Qwen2.5-VL-7B finetuneado (8×H20 × ~1sem/stage — NO replicable local). **Pero el tokenizer se adopta sin entrenar** y el generador ya lo tenemos (:8092 autoregresivo). Métricas: JSON-validity ~0.93. |

### 3.2 Barrido exótico (segunda investigación — "desde donde menos lo imaginamos")

| Mecanismo | Origen | Hallazgo |
|---|---|---|
| **Deep Video Prior** (CVPR 2018) | Restoration/compression | Parametriza UN video como pesos de CNN y los optimiza on-the-fly, sin dataset. Complemento de NeRV-Diffusion: ellos generan pesos con modelo; DIP entrena pesos por instancia. → modo render alternativo PNL para restyling de video existente. |
| **Neural Cellular Automata (NCA)** | ALife/biología | Autómatas celulares con micro-redes → texturas que crecen/se regeneran/se auto-reparan. Inferencia = reglas locales con redes diminutas → CPU-trivial, corre en device-agents débiles (TVs). → `layer.type: "nca"` para fondos orgánicos. Nadie lo tiene en motion graphics. |
| **Motion Graphs** | Graphics clásico (2000s) | Grafo de clips recombinables con transiciones válidas. → biblioteca de fragmentos scene-spec en `.agents/data/` + grafo de transiciones puntuadas por el predictor. Determinista, infinito, editable, CPU-trivial. |
| **SNN / neuromórfico** | Neuroscience/hardware | Spiking NNs de ultra-bajo consumo → device-agents always-on (TVs, laptops). Larga data, encaja en hardware débil. |
| **INR frontier** | NeRF/graphics | KAN, HOSC, activaciones sinusoidales (SIREN) → mejoran decoder neuronal si P6 avanza. |
| **Demoscene** | Demo culture | Prueba viviente de la tesis: intros de 64KB con raytracing y música tracker en CPUs de los 90. |

### 3.3 Conclusión del research

Ningún mecanismo es "imposible" — todos tienen prior art publicado. El hueco desocupado: **soberano + CPU-viable + scene-graph más rico que Lottie (física, partículas, cámara, NCA) + dataset auto-generado + priors del predictor**. Eso es PNL.

## 4. Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| **P0** | `rust-pnl-sidecar` :8095 + `POST /stt/transcribe` (whisper.cpp, ES) | En curso (swarm) |
| **P1** | `POST /pnl/svg-layers` vía :8092 (`pnl_svg`) | En curso (swarm) |
| **P2** | Scene-graph v1 + renderer CPU → MP4 + Lottie export | En curso (swarm) |
| **P3** | STT live (WS, PCM 16kHz, interim/final) | Pendiente |
| **P4** | Motor completo: partículas, máscaras, blend modes, cámara 2.5D, física-lite | Pendiente |
| **P5** | **Scene-Space Diffusion v0**: tokenizer scene-graph (R8-style, keyframe compression) + flow-matching chico → genera specs que el renderer produce. Dataset = outputs P2-P4. | Research→Build |
| **P6** | Capa neural: NeRV-DINR decode para clips existentes (Deep Video Prior), backend wgpu para iGPU | Pendiente |
| **P7** | Device-agent tier: NCA + SNN-lite para TVs/laptops débiles | Pendiente |

**Regla**: cada fase = output real verificado (wav→texto, SVG editado, MP4 reproducible, Lottie corriendo, spec generado por SSD que renderiza).

## 5. Integraciones

- **Proxy Express**: `server/routes/` → `/api/v1/pnl/*` → `:8095` (mismo patrón que `/api/v1/subagents/*`).
- **pm2**: entrada en `ecosystem.config.cjs` con `SIDECAR_API_KEY` inyectada.
- **Billing**: consumo medido vía llm-sidecar :8092 (task_type `pnl_svg`); render es CPU-local → costo ~0.
- **Outputs**: `media_assets` + hash-chain (soberanía ya resuelta en rust-sidecar).
- **Frontend**: editor de capas SVG (ocultar/mostrar/reordenar `<g>`, editar `<text>`), sanitización DOMPurify obligatoria.

## 6. Lo que NO es (honestidad)

- No es difusión de píxeles fotorrealista — eso requiere GPU o API remota, punto.
- La "calidad extraordinaria" acá = calidad de motion graphics profesional (After Effects/Cavalry-class), no photoreal Sora.
- Si en el futuro hay GPU, el scene-graph ya es el formato correcto para escalar a difusión de video real.

## 7. Decisiones registradas

- **Motor procedural > difusión pesada** para este hardware — decisión de arquitectura, no de render.
- **Lottie como export target** además de MP4 — un solo spec produce video + animación web (diferencial vs AE/Cavalry).
- **NCA como layer-type** — investigación aplicada, nadie lo tiene en motion graphics.
- **Motion graphs con predictor** — recombinación inteligente de fragmentos propios.
