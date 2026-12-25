# Spec: Music Generation Agent — AI Music

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: audio processing / music generation
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Modelos: MusicGen (Meta), AudioLDM (AudioCraft)
- MusicGen: small, medium, large (text-to-music)
- AudioLDM: text-to-audio con latents diffusion

## Arquitectura clave

### MusicGen (Meta)
- Transformer-based text-to-music
- Prompt text → audio (melody + ritmo)
- Modelos: facebook/musicgen-small, medium, large
- Continuation: generar más audio desde semilla

### AudioLDM
- Latent diffusion para audio
- Text conditioning + audio conditioning
- Más lento que MusicGen pero más flexible

## Contrato del agente

### Entrada (text-to-music)
```json
{
  "prompt": "upbeat electronic music, 120 BPM, synthwave",
  "duration_seconds": 10,
  "model": "musicgen-small | musicgen-medium | musicgen-large",
  "temperature": 0.7,
  "top_k": 250
}
```

### Entrada (continuation)
```json
{
  "prompt": "upbeat electronic music",
  "reference_audio": "base64 o URL (semilla)",
  "duration_seconds": 15,
  "model": "musicgen-medium"
}
```

### Salida
```json
{
  "audio": "base64 WAV",
  "duration_ms": 10000,
  "sample_rate": 32000,
  "model_used": "musicgen-medium",
  "latency_ms": 12345
}
```

## Implementación propuesta

### Fase 1: Python wrapper (MusicGen)
- Crear `rust-media-sidecar/src/modules/music_generation.rs`
- Wrapper Python con transformers + audiocraft
- Pipeline:
  1. Cargar modelo MusicGen
  2. Procesar prompt → audio
  3. Guardar WAV
  4. (opcional) continuation mode

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/audio/generate-music`
- Bridge a subprocess Python
- GPU recomendada para tiempo razonable

### Fase 3: Continuation + variation
- Generar múltiples variaciones desde mismo prompt
- Melody conditioning (opcional)

## Dependencias
- Python: transformers, audiocraft, torch
- Modelos: facebook/musicgen-* (auto-download)
- GPU recomendada para velocidad razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local
3. [ ] Implementar endpoint Rust (text-to-music)
4. [ ] Implementar continuation mode (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/AUDIO_CAPABILITIES.md
