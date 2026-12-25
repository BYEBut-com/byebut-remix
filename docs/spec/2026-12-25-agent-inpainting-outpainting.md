# Spec: Inpainting/Outpainting Agent — Image Editing

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / image editing
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Stable Diffusion web UI: inpainting, outpainting, color sketch
- stablediffusion-infinity: outpainting on infinite canvas
- ComfyUI workflows: in/out painting with ControlNet
- diffusers: outpainting with inpainting model + ControlNet + ZoeDepth

## Arquitectura clave

### Inpainting
- Modelo inpainting (RunwayML SD inpainting)
- Entrada: imagen + máscara
- VAE encode (for inpainting) + grow_mask_by
- Denoising solo en área de máscara

### Outpainting
- Extiende imagen más allá de límites originales
- Pad Image for Outpainting (añade espacio vacío)
- ControlNet-inpaint-dreamer-SDXL
- ZoeDepth estimator para depth conditioning

### Infinite canvas
- stablediffusion-infinity: canvas infinito
- Photometric correction para suprimir seams
- init_mode: patch_match (mejor que fill)

## Contrato del agente

### Entrada (inpainting)
```json
{
  "input_image": "base64 o URL",
  "mask": "base64 PNG (blanco=inpaint, negro=conservar)",
  "prompt": "red hair, detailed",
  "negative_prompt": "blurry, worst quality",
  "grow_mask_by": 8,
  "strength": 0.75,
  "steps": 20
}
```

### Entrada (outpainting)
```json
{
  "input_image": "base64 o URL",
  "outpaint_direction": "left | right | top | bottom | all",
  "prompt": "extend landscape, mountains in background",
  "negative_prompt": "blurry, worst quality",
  "pad_pixels": 256,
  "steps": 30
}
```

### Salida
```json
{
  "result_image": "base64 PNG",
  "model_used": "stable-diffusion-inpainting",
  "latency_ms": 3456
}
```

## Implementación propuesta

### Fase 1: Python wrapper (diffusers)
- Crear `rust-media-sidecar/src/modules/inpainting.rs`
- Wrapper Python con diffusers
- Pipeline (inpainting):
  1. Cargar modelo inpainting (SDXL)
  2. Encode imagen + máscara (VAE for inpainting)
  3. Denoise solo en área de máscara
  4. Decode resultado
  5. Guardar PNG

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/inpaint`
- Endpoint: `POST /api/v1/media/outpaint`
- Bridge a subprocess Python

### Fase 3: Infinite canvas (opcional)
- Implementar stablediffusion-infinity pipeline
- Canvas infinito con photometric correction

## Dependencias
- Python: diffusers, transformers, torch
- Modelos: stable-diffusion-inpainting, controlnet-inpaint-dreamer-sdxl
- GPU recomendada para tiempo razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (diffusers)
3. [ ] Implementar endpoint Rust (inpainting)
4. [ ] Implementar endpoint Rust (outpainting)
5. [ ] Implementar infinite canvas (opcional)
6. [ ] Integrar en rust-media-sidecar
7. [ ] Deploy blue-green
8. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
