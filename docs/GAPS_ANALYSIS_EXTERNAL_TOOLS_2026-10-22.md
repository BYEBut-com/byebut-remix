# Análisis de Gaps Pendientes - Herramientas Externas vs Innovación Local

Fecha: 2026-10-22
Contexto: ByeBut Remix - Neural Media Studio & Generador de Apps

---

## 🔴 Gaps Críticos Pendientes

### 1. TTS Real (Text-to-Speech)

**Estado Actual:**

- ❌ Placeholder de osciladores en `audio_generator.rs`
- ❌ Comentario: "Placeholder para integración TTS futura"

**Herramientas Externas Pagas:**

- ElevenLabs: $50-100/1M chars (MOS 4.8, #1 calidad)
- Inworld: $10-1M chars (155ms latency, 200+ languages)
- Deepgram Aura: $30/1M chars
- OpenAI TTS-1: $15/1M chars (~500ms latency)

**Alternativas Open Source (LOCAL):**

- ✅ **Kokoro-82M** (Apache 2.0, 82M params, $0.70/1M chars)
  - 54 voices, 8 languages
  - CPU-real-time, <50ms latency
  - ELO 1,059 (Top 10 TTS Arena)
  - Descargable desde HuggingFace
- ✅ **Piper TTS** (GPL-3.0, CPU-only)
  - 49 languages, ~30× real time
  - Raspberry Pi compatible
  - Many voices including Polish
- ✅ **Fish Speech S2** (FISH AUDIO COMMUNITY LICENSE)
  - 4B params, multi-character scenes
  - Voice cloning, natural-language control
  - Strong Chinese/Japanese/Korean
- ✅ **MOSS-TTS-Nano** (Apache 2.0, 100M params)
  - 20+ languages, 48 kHz
  - Real-time on 4 CPU cores
  - Voice cloning

**Integración con Ollama:**

- Ollama NO tiene TTS nativo
- xOllama (fork) tiene `mannix/supertonic:3` (10 voices, 31 languages)
- SES (`ses` CLI) soporta Kokoro, Piper, Chatterbox
- Pipeline: Ollama → JSON response → TTS engine CLI → audio

**Recomendación:**
Implementar TTS local con **Kokoro-82M** o **Piper TTS**:

- Costo: $0 (open source)
- Calidad: 80/100 (Kokoro) vs 100/100 (ElevenLabs)
- Latencia: <50ms (mejor que ElevenLabs 75ms)
- Licencia: Apache 2.0 (comercial)
- Diferenciador: Zero-egress, privacidad total

---

### 2. Voice Interface (TTS+STT Pipeline)

**Estado Actual:**

- ✅ STT local con Whisper (zero-egress)
- ❌ NO hay TTS real
- ❌ NO hay pipeline de conversaciones naturales

**Herramientas Externas Pagas:**

- ElevenLabs (TTS+STT): $50-100/1M chars + $6.67/1K min STT
- Deepgram (TTS+STT): $0.26-0.46/hr STT + $30/1M TTS
- OpenAI (TTS+STT): $15/1M TTS + $0.36/hr STT

**Alternativas Open Source (LOCAL):**

- ✅ **Kokoro-82M TTS** + **Whisper STT** (ya implementado)
- ✅ **Piper TTS** + **faster-whisper** (4× más rápido)
- ✅ **Sesame CSM-1B** (Apache 2.0, Llama+Mimi backbone) para realtime conversational
- ✅ **StepAudio 3 Realtime** (99.7% accuracy) - Speech-to-Speech

**Recomendación:**
Implementar pipeline local con:

- TTS: Kokoro-82M (Apache 2.0)
- STT: Whisper tiny (ya existe) o faster-whisper
- Speech-to-Speech: Implementar con CSM-1B o StepAudio

---

### 3. Marketplace de Plugins

**Estado Actual:**

- ✅ Plugins system existe (Meta-Orchestrator)
- ❌ NO hay marketplace para compartir plugins
- ❌ NO hay sistema de instalación/remoción

**Herramientas Externas Pagas:**

- No aplica - Marketplace es infraestructura propia

**Alternativas Open Source (LOCAL):**

- ✅ **Git-based marketplace** (plugins como repos Git)
- ✅ **GitHub Gist** para plugins simples
- ✅ **Local registry** (SQLite + JSON schema)
- ✅ **IPFS** para descentralización (opcional)

**Recomendación:**
Implementar marketplace local con:

- Backend: SQLite o Supabase (ya tiene)
- Storage: GitHub Gist o local filesystem
- Schema: Plugin manifest con metadata
- Installation: Git clone + validation
- Diferenciador: Marketplace sovereign (sin egress)

---

### 4. Speech-to-Speech (Audio-to-Audio)

**Estado Actual:**

- ❌ NO hay pipeline audio-audio
- ❌ NO hay integración con StepAudio o Qwen Audio

**Herramientas Externas Pagas:**

- StepAudio 3 Realtime: Enterprise license
- Qwen Audio 3.0: Enterprise license
- ElevenLabs Speech-to-Speech: $50-100/1M chars

**Alternativas Open Source (LOCAL):**

- ✅ **Sesame CSM-1B** (Apache 2.0)
  - Llama+Mimi backbone
  - Realtime conversational
  - Descargable desde HuggingFace
- ✅ **Fish Speech Drama 3** (FISH AUDIO COMMUNITY LICENSE)
  - 35B-A3B (3B active per token)
  - Multi-character scenes
  - Multi-turn revision
- ✅ **Canary-Qwen** (open source STT)
  - 5.76% WER (mejor accuracy)
  - Multi-language

**Recomendación:**
Implementar Speech-to-Speech con **Sesame CSM-1B**:

- Licencia: Apache 2.0 (comercial)
- Realtime conversational
- Integración con Ollama como bridge

---

### 5. Image-to-Video

**Estado Actual:**

- ✅ `ImageToVideo` existe en provider_adapter como enum
- ❌ NO implementado funcionalmente
- ❌ NO hay API endpoint

**Herramientas Externas Pagas:**

- Luma Image-to-Video: Parte de Luma API (precio no especificado)
- Gemini Omni Image-to-Video: Parte de Gemini API (precio por uso)
- Runway ML: Enterprise pricing

**Alternativas Open Source (LOCAL):**

- ✅ **Stable Video Diffusion** (Stability AI)
  - Open source (research release)
  - Image-to-video generation
  - Requiere GPU
- ✅ **AnimateDiff** (custom implementation)
  - Open source
  - Image-to-video con motion
  - Integración con Stable Diffusion
- ✅ **FFmpeg-based animation** (ya tiene video_generator)
  - Extendir video_generator para aceptar imagen de referencia
  - Implementar frame interpolation

**Recomendación:**
Implementar Image-to-Video con:

- Fase 1: FFmpeg-based (extender video_generator existente)
- Fase 2: Stable Video Diffusion (si GPU disponible)
- Diferenciador: Soberano (0 LLMs, 100% Rust)

---

### 6. 9 Aspect Ratios

**Estado Actual:**

- ✅ Cálculo de aspect ratio existe
- ❌ NO hay soporte para 1:3, 3:1 (ultra-tall/ultra-wide)

**Herramientas Externas Pagas:**

- No aplica - Es feature de renderizado

**Alternativas Open Source (LOCAL):**

- ✅ **Extender sovereign_render_engine**
  - Agregar 4 ratios: 1:3, 3:1, 2:1, 1:2
  - Calcular width/height dinámicamente
  - Zero cost

**Recomendación:**
Implementar en sovereign_render_engine:

- Agregar variantes de aspect ratio
- Calcular dimensiones dinámicamente
- Zero cost, 100% local

---

### 7. Video Extension

**Estado Actual:**

- ❌ NO hay capacidad de extender videos
- ❌ NO hay frame-specific generation

**Herramientas Externas Pagas:**

- Gemini Omni Video Extension: Parte de Gemini API
- Luma Video Extension: Parte de Luma API

**Alternativas Open Source (LOCAL):**

- ✅ **FFmpeg-based extension**
  - Usar video_generator existente
  - Generar frames adicionales
  - Concatenar con video original
- ✅ **Stable Video Diffusion**
  - Frame interpolation
  - Video extension
  - Requiere GPU

**Recomendación:**
Implementar con FFmpeg-based:

- Extender video_generator para "append mode"
- Generar frames N+1 a N+X
- Concatenar con ffmpeg
- Zero cost, 100% local

---

### 8. Conversational Editing

**Estado Actual:**

- ❌ NO hay chat-based editing
- ❌ NO hay Interactions API

**Herramientas Externas Pagas:**

- Gemini Omni Interactions API: Parte de Gemini API
- Luma Layers: Parte de Luma API

**Alternativas Open Source (LOCAL):**

- ✅ **LLM-based editing con Ollama**
  - Usar Ollama (Mistral 7B) local
  - Prompt engineering para editar media
  - Zero cost
- ✅ **Style Transfer** (ya implementado)
  - Extender para edit incrementales
  - Chat-based refinements

**Recomendación:**
Implementar con Ollama + Style Transfer:

- Chat interface para describir ediciones
- Parsear ediciones en StyleTransferRequest
- Aplicar cambios con style_transfer.rs
- Zero cost, 100% local

---

## 📊 Resumen: Herramientas Externas vs Local

| Gap                    | Herramientas Pagas   | Costo Estimado         | Alternativa Local       | Costo Local | Recomendación |
| ---------------------- | -------------------- | ---------------------- | ----------------------- | ----------- | ------------- |
| TTS Real               | ElevenLabs, Inworld  | $50-100/1M chars       | Kokoro-82M, Piper       | $0          | **Local**     |
| Voice Interface        | ElevenLabs, Deepgram | $50-100/1M + STT       | Kokoro + Whisper        | $0          | **Local**     |
| Marketplace            | N/A                  | Infraestructura propia | Git-based, SQLite       | $0          | **Local**     |
| Speech-to-Speech       | StepAudio, Qwen      | Enterprise             | Sesame CSM-1B           | $0          | **Local**     |
| Image-to-Video         | Luma, Gemini         | Per uso                | FFmpeg + SVD            | $0          | **Local**     |
| 9 Aspect Ratios        | N/A                  | N/A                    | Extender render engine  | $0          | **Local**     |
| Video Extension        | Gemini, Luma         | Per uso                | FFmpeg-based            | $0          | **Local**     |
| Conversational Editing | Gemini, Luma         | Per uso                | Ollama + Style Transfer | $0          | **Local**     |

---

## 💡 Estrategia Sugerida

### Opción A: 100% Local (Zero Egress, Zero Cost)

- Implementar todas las alternativas open source
- Diferenciador: **Sovereign Stack** (0 APIs externas)
- Ventajas: Privacidad total, costo $0, control completo
- Desventajas: Calidad ligeramente inferior en algunos casos

### Opción B: Híbrida (Local + APIs Selectivas)

- TTS: ElevenLabs para máxima calidad (opcional)
- STT: Whisper local (ya tiene)
- Resto: 100% local
- Ventajas: Calidad máxima donde importa
- Desventajas: Costo mensual, dependencia de API

### Opción C: Tiered (Free Tier + Premium)

- Implementar local (Kokoro, Piper) como default
- Opción premium: ElevenLabs para usuarios enterprise
- Ventajas: Flexibilidad, upsell
- Desventajas: Mantener dos stacks

---

## 🎯 Próximos Pasos

1. **Prioridad #1**: Implementar TTS local con Kokoro-82M
2. **Prioridad #2**: Implementar Voice Interface (Kokoro + Whisper)
3. **Prioridad #3**: Implementar Marketplace local (Git-based)
4. **Prioridad #4**: Implementar Speech-to-Speech con Sesame CSM-1B
5. **Prioridad #5**: Extender video_generator para Image-to-Video
6. **Prioridad #6**: Agregar 9 aspect ratios a sovereign_render_engine
7. **Prioridad #7**: Implementar Video Extension (FFmpeg-based)
8. **Prioridad #8**: Implementar Conversational Editing (Ollama + Style Transfer)

---

## 📚 Referencias

- Kokoro-82M: [https://huggingface.co/hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)
- Piper TTS: [https://github.com/rhasspy/piper](https://github.com/rhasspy/piper)
- Fish Speech: [https://github.com/fishaudio/fish-speech](https://github.com/fishaudio/fish-speech)
- Sesame CSM-1B: [https://huggingface.co/Sesame/CSM-1B](https://huggingface.co/Sesame/CSM-1B)
- Stable Video Diffusion: [https://github.com/Stability-AI/generative-models](https://github.com/Stability-AI/generative-models)
- Ollama: [https://ollama.com](https://ollama.com)
- SES CLI: [https://pypi.org/project/ses/](https://pypi.org/project/ses/)
