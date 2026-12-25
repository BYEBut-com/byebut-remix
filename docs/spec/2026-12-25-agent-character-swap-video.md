# Spec: Character Swap Agent — Video Character Replacement

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / video processing
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- MoCha: end-to-end video character replacement without structural guidance (CVPR 2026)
- Kawarimi: open-source Viggle alternative (Wan 2.2 Animate, local GPU)
- SwapAnyone: consistent and realistic video synthesis for swapping any person

## Arquitectura clave

### MoCha
- Solo requiere single first-frame mask
- Condition-aware RoPE para multi-reference images
- Variable-length video generation
- Data synthesis pipeline: UE5 rendered + expression-driven + augmented

### Kawarimi
- Wan 2.2 Animate 14B on ComfyUI
- Prep: TransNetV2, RT-DETRv2, EdgeTAM, SAM 2.1 tiny, BiRefNet
- Rust + ONNX Runtime prep
- 4-30s clip, 480p draft then 16fps with original sound

### SwapAnyone
- Consistent and realistic video synthesis
- Swap any person into any video

## Contrato del agente

### Entrada (MoCha-style)
```json
{
  "source_video": "base64 MP4 o URL",
  "target_character_image": "base64 PNG o URL",
  "first_frame_mask": "base64 PNG (opcional, auto-detect si falta)",
  "model": "mocha | swapanyone",
  "steps": 28,
  "guidance_scale": 2.5
}
```

### Salida
```json
{
  "output_video": "base64 MP4",
  "model_used": "mocha",
  "latency_ms": 34567,
  "resolution": "480p"
}
```

## Implementación propuesta

### Fase 1: Python wrapper (Kawarimi local)
- Crear `rust-media-sidecar/src/modules/character_swap.rs`
- Wrapper Python con ComfyUI + Wan 2.2 Animate
- Pipeline:
  1. Prep models (TransNetV2, RT-DETRv2, EdgeTAM, SAM 2.1, BiRefNet)
  2. Procesar source video + target character
  3. Generate draft (480p)
  4. Render full clip (16fps, original sound)
  5. Guardar MP4

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/character-swap`
- Bridge a subprocess Python
- GPU recomendada (12GB VRAM)

### Fase 3: MoCha (avanzado)
- Implementar MoCha pipeline (single mask, condition-aware RoPE)
- Mejor generalización en occlusions, rare poses

## Dependencias
- Python: ComfyUI, torch, transformers
- Modelos: Wan 2.2 Animate 14B, prep models
- GPU: 12GB VRAM recomendada

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (Kawarimi)
3. [ ] Implementar endpoint Rust (short clip swap)
4. [ ] Implementar MoCha pipeline (opcional, avanzado)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
