# Spec: Super-Resolution Agent — Image/Video Upscaling

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / super-resolution
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Real-ESRGAN: practical algorithms for general image/video restoration
- ESRGAN: enhanced SRGAN (ECCV 2018)
- BasicSR: open source image/video restoration toolbox (EDSR, RCAN, SRResNet, SRGAN, ESRGAN, EDVR, SwinIR)

## Arquitectura clave

### Real-ESRGAN
- Pure synthetic data training
- General images: RealESRGAN_x4plus, RealESRGAN_x2plus
- Anime images: RealESRGAN_x4plus_anime_6B
- Anime videos: RealESRGAN AnimeVideo-v3
- Interpolación: tile inference, alpha channel support, 16-bit images

### ESRGAN
- Enhanced SRGAN (perceptual loss + adversarial loss)
- PSNR-oriented model (RRDB_PSNR_x4)
- Perceptual model (RRDB_ESRGAN_x4)

## Contrato del agente

### Entrada (imagen)
```json
{
  "input_image": "base64 o URL",
  "model": "realesrgan-x4plus | realesrgan-x2plus | realesrgan-anime-6b",
  "scale": 4,
  "denoise_strength": 0.5,
  "face_enhance": false
}
```

### Entrada (video)
```json
{
  "input_video": "base64 MP4 o URL",
  "model": "realesrgan-animevideo-v3",
  "scale": 2,
  "denoise_strength": 0.3
}
```

### Salida
```json
{
  "upscaled_image": "base64 PNG",
  "scale": 4,
  "model_used": "realesrgan-x4plus",
  "latency_ms": 1234
}
```

## Implementación propuesta

### Fase 1: Python wrapper (Real-ESRGAN)
- Crear `rust-media-sidecar/src/modules/super_resolution.rs`
- Wrapper Python con Real-ESRGAN
- Pipeline:
  1. Cargar modelo (RealESRGAN_x4plus)
  2. Procesar imagen (tile inference para memoria)
  3. Upscale
  4. (opcional) face enhancement con GFPGAN
  5. Guardar PNG

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/super-resolution`
- Bridge a subprocess Python
- Opcional: ncnn implementation (Real-ESRGAN-ncnn-vulkan) para GPU más rápido

### Fase 3: Video super-resolution
- Anime video models (RealESRGAN AnimeVideo-v3)
- Frame-by-frame processing

## Dependencias
- Python: torch, opencv-python, basicsr
- Modelos: Real-ESRGAN_x4plus.pth, RealESRGAN_x4plus_anime_6B.pth
- GPU recomendada para tiempo razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (Real-ESRGAN)
3. [ ] Implementar endpoint Rust (imagen)
4. [ ] Implementar video super-resolution (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
