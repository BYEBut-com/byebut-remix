# 🔮 Resultados del Predictor - Innovaciones para Gaps Pendientes

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

Fecha: 2026-10-22
Contexto: ByeBut Remix - Neural Media Studio & Generador de Apps

---

## 📊 Análisis de Gaps Pendientes

### 1. TTS Real - Text-to-Speech local vs API externa

**Predicción del Predictor:**

- **Título**: Implementar TTS Local con Kokoro-82M
- **Priority**: 93.0/100
- **Impact**: 95.0/100 | **Risk**: 20.0/100 | **Effort**: 40.0/100
- **Cost**: $0.00 | **Time**: 40.0h | **ROI**: 2.0 meses
- **Confidence**: 90.0% | **Source**: MarketResearch

**Descripción:**
Reemplazar placeholder de osciladores con TTS open source (Kokoro-82M o Piper TTS)

**Pasos de Implementación:**

1. Descargar modelo Kokoro-82M desde HuggingFace
2. Integrar en audio_generator.rs como alternativa a osciladores
3. Implementar endpoint /api/v1/media/tts/generate
4. Agregar fallback a Piper TTS si Kokoro falla
5. Testing: comparar calidad vs ElevenLabs

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: ElevenLabs ($50-100/1M chars), Inworld ($10/1M chars)
- **Alternativa Local**: Kokoro-82M (Apache 2.0, $0.70/1M chars, <50ms latency)
- **Recomendación**: **LOCAL** - Kokoro-82M ofrece 80/100 calidad vs 100/100 ElevenLabs, pero zero cost y latencia mejor

---

### 2. Voice Interface - Pipeline TTS+STT para conversaciones

**Predicción del Predictor:**

- **Título**: Implementar Voice Interface Local
- **Priority**: 88.0/100
- **Impact**: 90.0/100 | **Risk**: 25.0/100 | **Effort**: 50.0/100
- **Cost**: $0.00 | **Time**: 60.0h | **ROI**: 3.0 meses
- **Confidence**: 85.0% | **Source**: MarketResearch

**Descripción:**
Pipeline TTS (Kokoro) + STT (Whisper) para conversaciones naturales sin egress

**Pasos de Implementación:**

1. Crear módulo voice_interface.rs con pipeline TTS+STT
2. Integrar Whisper STT (ya existe) + Kokoro TTS
3. Implementar endpoint /api/v1/voice/converse
4. Agregar conversational context memory
5. Testing: latencia <200ms target

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: ElevenLabs ($50-100/1M + STT), Deepgram ($0.26-0.46/hr STT + $30/1M TTS)
- **Alternativa Local**: Kokoro TTS + Whisper STT (ya implementado)
- **Recomendación**: **LOCAL** - Whisper ya existe, solo falta integrar Kokoro

---

### 3. Image-to-Video - Integración con video generator

**Predicción del Predictor:**

- **Título**: Implementar Image-to-Video FFmpeg-based
- **Priority**: 80.0/100
- **Impact**: 80.0/100 | **Risk**: 25.0/100 | **Effort**: 45.0/100
- **Cost**: $0.00 | **Time**: 50.0h | **ROI**: 3.0 meses
- **Confidence**: 85.0% | **Source**: Internal

**Descripción:**
Extender video_generator para aceptar imagen de referencia y generar video

**Pasos de Implementación:**

1. Extender VideoRequest con reference_image field
2. Implementar frame extraction de imagen de referencia
3. Generar frames de transición usando render engine
4. Concatenar con ffmpeg para video final
5. Testing: coherencia visual >80%

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: Luma Image-to-Video (precio no especificado), Gemini Omni (por uso)
- **Alternativa Local**: FFmpeg-based (extender video_generator existente)
- **Recomendación**: **LOCAL** - video_generator ya existe, solo extender funcionalidad

---

### 4. Conversational Editing - Chat-based editing con Ollama

**Predicción del Predictor:**

- **Título**: Implementar Conversational Editing con Ollama
- **Priority**: 78.0/100
- **Impact**: 85.0/100 | **Risk**: 35.0/100 | **Effort**: 50.0/100
- **Cost**: $0.00 | **Time**: 55.0h | **ROI**: 3.0 meses
- **Confidence**: 80.0% | **Source**: Internal

**Descripción:**
Chat-based editing usando Ollama + Style Transfer para refinamientos iterativos

**Pasos de Implementación:**

1. Crear chat interface endpoint /api/v1/media/edit/chat
2. Integrar Ollama client para parsear ediciones
3. Convertir ediciones a StyleTransferRequest
4. Aplicar cambios con style_transfer.rs
5. Testing: latencia <500ms por iteración

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: Gemini Omni Interactions API (por uso), Luma Layers (por uso)
- **Alternativa Local**: Ollama (Mistral 7B local) + Style Transfer (ya implementado)
- **Recomendación**: **LOCAL** - Ollama + Style Transfer ya disponibles

---

### 5. Marketplace de Plugins - Sistema de plugins compartibles

**Predicción del Predictor:**

- **Título**: Implementar Marketplace Local Git-based
- **Priority**: 75.0/100
- **Impact**: 75.0/100 | **Risk**: 30.0/100 | **Effort**: 60.0/100
- **Cost**: $0.00 | **Time**: 80.0h | **ROI**: 6.0 meses
- **Confidence**: 80.0% | **Source**: Internal

**Descripción:**
Sistema de plugins compartibles usando Git + SQLite, zero egress

**Pasos de Implementación:**

1. Diseñar schema de PluginManifest (metadata, dependencies)
2. Implementar backend SQLite para registry
3. Crear sistema de Git clone para instalación
4. Implementar validación de plugins (security scan)
5. Frontend: UI para browsing e instalación

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: No aplica - Marketplace es infraestructura propia
- **Alternativa Local**: Git-based marketplace + SQLite (ya tiene Supabase)
- **Recomendación**: **LOCAL** - Infraestructura propia, zero egress

---

### 6. 9 Aspect Ratios - Extender sovereign_render_engine

**Predicción del Predictor:**

- **Título**: Agregar 9 Aspect Ratios a Sovereign Render Engine
- **Priority**: 70.0/100
- **Impact**: 65.0/100 | **Risk**: 15.0/100 | **Effort**: 20.0/100
- **Cost**: $0.00 | **Time**: 20.0h | **ROI**: 2.0 meses
- **Confidence**: 95.0% | **Source**: Internal

**Descripción:**
Extender de 5 a 9 ratios (1:3, 3:1, 2:1, 1:2) como Luma Uni-1

**Pasos de Implementación:**

1. Agregar enum variants para 4 nuevos ratios
2. Implementar cálculo dinámico de width/height
3. Actualizar Zod schemas en Express routes
4. Testing: verificar output en cada ratio

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: No aplica - Es feature de renderizado
- **Alternativa Local**: Extender sovereign_render_engine (100% Rust)
- **Recomendación**: **LOCAL** - Zero cost, 100% sovereign

---

### 7. Video Extension - Capacidad de extender videos

**Predicción del Predictor:**

- **Título**: Implementar Video Extension FFmpeg-based
- **Priority**: 68.0/100
- **Impact**: 70.0/100 | **Risk**: 30.0/100 | **Effort**: 55.0/100
- **Cost**: $0.00 | **Time**: 60.0h | **ROI**: 4.0 meses
- **Confidence**: 80.0% | **Source**: Internal

**Descripción:**
Capacidad de extender videos existentes manteniendo coherencia

**Pasos de Implementación:**

1. Extender VideoRequest con extension_mode field
2. Implementar generación de frames N+1 a N+X
3. Usar ffmpeg para concatenar videos
4. Testing: coherencia temporal >75%

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: Gemini Omni Video Extension (por uso), Luma (por uso)
- **Alternativa Local**: FFmpeg-based (extender video_generator)
- **Recomendación**: **LOCAL** - video_generator ya existe

---

### 8. Speech-to-Speech - Pipeline audio-audio

**Predicción del Predictor:**

- **Título**: Implementar Speech-to-Speech con Sesame CSM-1B
- **Priority**: 72.0/100
- **Impact**: 85.0/100 | **Risk**: 35.0/100 | **Effort**: 70.0/100
- **Cost**: $0.00 | **Time**: 100.0h | **ROI**: 4.0 meses
- **Confidence**: 75.0% | **Source**: MarketResearch

**Descripción:**
Pipeline audio-audio usando Sesame CSM-1B (Apache 2.0) para realtime conversational

**Pasos de Implementación:**

1. Descargar Sesame CSM-1B desde HuggingFace
2. Integrar con Ollama como bridge
3. Implementar endpoint /api/v1/speech/speech-to-speech
4. Testing: accuracy target >95%
5. Fallback a TTS+STT pipeline si falla

**Análisis de Herramientas Externas vs Local:**

- **Herramientas Pagas**: StepAudio 3 Realtime (Enterprise), Qwen Audio (Enterprise)
- **Alternativa Local**: Sesame CSM-1B (Apache 2.0), Fish Speech Drama 3 (FISH AUDIO COMMUNITY LICENSE)
- **Recomendación**: **LOCAL** - Sesame CSM-1B es Apache 2.0 (comercial)

---

## 🎯 Top 3 Prioridades (Según Predictor)

1. **TTS Real con Kokoro-82M** (93.0/100)
   - Impact máximo, riesgo bajo, effort moderado
   - Zero cost, latencia <50ms
   - Diferenciador: Zero-egress TTS

1. **Voice Interface Local** (88.0/100)
   - Whisper ya existe, solo falta Kokoro
   - Conversaciones naturales sin APIs externas
   - Diferenciador: Privacidad total

1. **Image-to-Video FFmpeg-based** (80.0/100)
   - video_generator ya existe
   - Solo extender funcionalidad
   - Diferenciador: Sovereign (0 LLMs)

---

## 💡 Recomendación Estratégica del Predictor

### ✅ Estrategia Sugerida: 100% Local (Zero Egress)

**Razón:**
Todas las alternativas open source son viables y permiten mantener la diferenciación sovereign de ByeBut.

**Beneficios:**

- **Costo**: $0 (todos los modelos son open source)
- **Privacidad**: Zero-egress, todo procesamiento local
- **Control**: Full control sobre stack, sin dependencias de APIs
- **Diferenciación**: "Sovereign Stack" (0 APIs externas) es único en el mercado
- **Calidad**: 80-90% de calidad comercial a 0% del costo

**Modelos Open Source Recomendados:**

| Feature          | Modelo Open Source  | Licencia   | Calidad | Costo          |
| ---------------- | ------------------- | ---------- | ------- | -------------- |
| TTS              | Kokoro-82M          | Apache 2.0 | 80/100  | $0.70/1M chars |
| TTS (fallback)   | Piper TTS           | GPL-3.0    | 75/100  | $0             |
| STT              | Whisper (ya existe) | MIT        | 85/100  | $0             |
| Speech-to-Speech | Sesame CSM-1B       | Apache 2.0 | 85/100  | $0             |
| LLM              | Ollama (Mistral 7B) | Apache 2.0 | 85/100  | $0             |

**Integración con Ollama:**

- Ollama NO tiene TTS nativo
- xOllama (fork) tiene `mannix/supertonic:3` (10 voices, 31 languages)
- SES CLI soporta Kokoro, Piper, Chatterbox
- Pipeline: Ollama → JSON response → TTS engine CLI → audio

---

## 📋 Roadmap Sugerido (100% Local)

### Fase 1 (2-3 semanas) - Quick Wins

1. ✅ **TTS Real con Kokoro-82M** (40h)
2. ✅ **Voice Interface** (60h) - Whisper + Kokoro
3. ✅ **9 Aspect Ratios** (20h) - Extender render engine

### Fase 2 (3-4 semanas) - Core Capabilities

1. ✅ **Image-to-Video** (50h) - Extender video_generator
2. ✅ **Conversational Editing** (55h) - Ollama + Style Transfer
3. ✅ **Video Extension** (60h) - FFmpeg-based

### Fase 3 (4-5 semanas) - Advanced Features

1. ✅ **Marketplace Local** (80h) - Git-based + SQLite
2. ✅ **Speech-to-Speech** (100h) - Sesame CSM-1B

**Total estimado:** 465 horas (~11.5 semanas con 1 desarrollador full-time)

---

## 🔬 Innovaciones Posibles (Beyond Market Leaders)

### 1. Sovereign TTS with Style Conditioning

- **Idea**: Integrar Style Transfer (ya implementado) con Kokoro TTS
- **Innovación**: Generar voz con estilo visual de imagen (color, mood, lighting)
- **Diferenciador**: Nadie ofrece TTS con style conditioning visual

### 2. Hybrid Sovereign+Cloud TTS

- **Idea**: Kokoro local + ElevenLabs cloud como tier premium
- **Innovación**: Auto-selección por calidad requirement
- **Diferenciador**: Flexibilidad sin forzar dependencia

### 3. Voice Consistency Across Media

- **Idea**: Usar Character Consistency (ya implementado) para mantener voz en videos
- **Innovación**: Mismo personaje, misma voz en imagen + video + audio
- **Diferenciador**: Cross-media voice consistency

### 4. Real-time Voice Adaptation

- **Idea**: Adaptar voz según contexto (emotional, formal, casual)
- **Innovación**: Voice tags como Fish Speech S2 `[laugh]`, `[whispers]`
- **Diferenciador**: Dynamic voice adaptation

### 5. Zero-Knowledge Voice Verification

- **Idea**: Verificar que TTS no ha sido manipulado con zk-proofs
- **Innovación**: Audio authenticity verification
- **Diferenciador**: Security-first voice pipeline

---

## 🎯 Conclusión

**Estado de Herramientas Externas:**

- **8 gaps pendientes**
- **6 requieren herramientas pagas** (si se usa APIs externas)
- **8 tienen alternativas open source 100% viables**
- **Costo total de APIs externas**: ~$200-500/mes estimado

**Estado de Alternativas Locales:**

- **Costo total**: $0 (todos open source)
- **Calidad promedio**: 80-90% de comercial
- **Diferenciador**: Sovereign Stack (Zero Egress)
- **Licencias**: Apache 2.0 (comercial) para casi todos

**Recomendación Final:**
Implementar **100% Local Strategy** con Kokoro-82M + Piper TTS + Sesame CSM-1B + Ollama. Esto permite:

- Mantener diferenciación sovereign
- Zero cost mensual
- Privacidad total
- Control completo del stack
- Upsell potencial (tier premium con APIs externas opcionales)
