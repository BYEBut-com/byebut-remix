# Spec: IC-Light Agent — Image Relighting & Recolour

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / diffusion
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Repos: https://github.com/lllyasviel/IC-Light
- Paper: Scaling In-the-Wild Training for Diffusion-based Illumination Harmonization (ICLR 2025)
- Arquitectura: Latent diffusion con text-conditioned y background-conditioned relighting

## Arquitectura clave (del README)

### Modelos disponibles
1. **iclight_sd15_fc.safetensors** — modelo default (text + foreground condition)
2. **iclight_sd15_fcon.safetensors** — offset noise variant
3. **iclight_sd15_fbc.safetensors** — text + foreground + background condition

### Consistencia de luz
- En HDR space, light transports son independientes
- Blending de diferentes light sources = appearance con mixed sources
- MLPs en latent space imponen consistencia
- Relightings pueden mergearse como normal maps

## Contrato del agente

### Entrada (text-conditioned)
```json
{
  "foreground_image": "base64 o URL",
  "prompt": "beautiful woman, detailed face, warm atmosphere, at home, bedroom",
  "lighting_preference": "left | right | bottom | top",
  "negative_prompt": "blurry, worst quality",
  "strength": 0.6,
  "steps": 20
}
```

### Entrada (background-conditioned)
```json
{
  "foreground_image": "base64 o URL",
  "background_image": "base64 o URL",
  "prompt": "handsome man, cinematic lighting",
  "negative_prompt": "blurry, worst quality"
}
```

### Salida
```json
{
  "relit_image": "base64 PNG",
  "model_used": "iclight_sd15_fc | iclight_sd15_fbc",
  "lighting_preference": "left",
  "latency_ms": 5432
}
```

## Implementación propuesta

### Fase 1: Python wrapper (bridge a Gradio/HF model)
- Crear `rust-media-sidecar/src/modules/ic_light.rs`
- Wrapper Python que carga modelo HF: `lllyasviel/IC-Light`
- Pipeline:
  1. Cargar modelo iclight_sd15_fc.safetensors
  2. Procesar foreground + lighting preference (initial latent)
  3. Diffusion denoising con text condition
  4. (opcional) background-conditioned mode con fbc model

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/relight`
- Bridge a subprocess Python o ONNX runtime
- Background removal opcional via BRIA RMBG 1.4 o BiRefNet (comercial vs open)

### Fase 3: Advanced features
- **Consistency experiment**: generar 4 relightings y mergear como normal map
- **HDR consistency**: verificar blending de light sources
- **Batch relighting**: generar variaciones de iluminación en lote

## Dependencias
- Python: torch, diffusers, gradio
- Modelos HF: lllyasviel/IC-Light (auto-download en gradio_demo.py)
- Background removal: BRIA RMBG 1.4 (non-commercial) o BiRefNet (comercial)

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local con demo
3. [ ] Implementar endpoint Rust (text-conditioned)
4. [ ] Implementar background-conditioned mode
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
