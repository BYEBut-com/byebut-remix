# Spec: TTS Agent — AI Voice (Text-to-Speech)

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: audio processing / TTS
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Modelos: Whisper TTS, Coqui TTS, ElevenLabs (API)
- Open-source recomendado: Coqui TTS (XTTS v2)
- Whisper: también tiene TTS capabilities

## Arquitectura clave

### Coqui TTS XTTS v2
- Multilingüe (inglés, español, portugués, etc.)
- Voice cloning desde audio sample
- Fast inference (GPU recomendada)
- Modelos: tts_models/multilingual/multi-dataset/xtts_v2

### Whisper TTS
- Built-in en OpenAI Whisper (small/medium/large)
- Menos flexible que Coqui pero más simple

## Contrato del agente

### Entrada (tts básico)
```json
{
  "text": "Hola, esto es una prueba de síntesis de voz",
  "language": "es | en | pt",
  "voice": "default | custom_voice_id",
  "speed": 1.0,
  "sample_rate": 24000
}
```

### Entrada (voice cloning)
```json
{
  "text": "Hola, esto es una prueba de síntesis de voz",
  "reference_audio": "base64 o URL (sample de voz)",
  "language": "es",
  "speed": 1.0
}
```

### Salida
```json
{
  "audio": "base64 WAV",
  "duration_ms": 2345,
  "sample_rate": 24000,
  "model_used": "xtts_v2",
  "latency_ms": 5678
}
```

## Implementación propuesta

### Fase 1: Python wrapper (Coqui TTS)
- Crear `rust-media-sidecar/src/modules/tts.rs`
- Wrapper Python con TTS library
- Pipeline:
  1. Cargar modelo XTTS v2
  2. Procesar texto → audio
  3. Guardar WAV
  4. (opcional) voice cloning desde reference audio

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/audio/tts`
- Bridge a subprocess Python
- Soporte para múltiples voces predefinidas

### Fase 3: Voice cloning (opcional)
- Pipeline para entrenar/customizar voz desde audio sample
- Guardar custom voices en `voices/`

## Dependencias
- Python: TTS (pip install TTS), torch
- Modelos: XTTS v2 (auto-download)
- GPU recomendada para velocidad razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local
3. [ ] Implementar endpoint Rust (tts básico)
4. [ ] Implementar voice cloning (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/AUDIO_CAPABILITIES.md
