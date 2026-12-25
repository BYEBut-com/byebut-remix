# Spec: Style Transfer Agent — Neural Style Transfer

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / neural style transfer
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Paper: A Neural Algorithm of Artistic Style (Gatys et al.)
- Paper: Perceptual Losses for Real-Time Style Transfer (Johnson et al.)
- Repos:
  - https://github.com/pytorch/examples/tree/main/fast_neural_style
  - https://github.com/ProGamerGov/neural-style-pt
  - https://github.com/gordicaleksa/pytorch-neural-style-transfer-johnson

## Arquitectura clave

### Fast Neural Style Transfer (Johnson et al.)
- Feed-forward network: TransformerNet
- Perceptual loss: VGG19 features (content + style)
- Instance Normalization
- Pretrained models: mosaic, starry_night, la_muse, etc.

### Optimization-based (Gatys et al.)
- Iterative optimization: content image + style image → output
- Gram matrices para style loss
- Más lento pero más flexible

## Contrato del agente

### Entrada (fast style transfer)
```json
{
  "content_image": "base64 o URL",
  "style_model": "mosaic | starry_night | la_muse | udnie",
  "content_scale": 1,
  "style_scale": 1
}
```

### Entrada (optimization-based)
```json
{
  "content_image": "base64 o URL",
  "style_image": "base64 o URL",
  "content_weight": 1,
  "style_weight": 1000,
  "tv_weight": 0.01,
  "num_iterations": 500
}
```

### Salida
```json
{
  "styled_image": "base64 PNG",
  "model_used": "mosaic.pth",
  "latency_ms": 4567,
  "content_loss": 0.023,
  "style_loss": 0.156
}
```

## Implementación propuesta

### Fase 1: Python wrapper (fast style transfer)
- Crear `rust-media-sidecar/src/modules/style_transfer.rs`
- Wrapper Python con pytorch
- Pipeline (fast):
  1. Cargar TransformerNet + VGG19
  2. Cargar content image
  3. Forward pass → stylized image
  4. Guardar PNG

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/style-transfer`
- Bridge a subprocess Python
- Cargar modelos pretrained desde `models/style_transfer/`

### Fase 3: Training (opcional)
- Pipeline para entrenar nuevos estilos desde dataset
- Dataset: COCO 2014 Training images (80K/13GB)
- Guardar modelos custom

## Dependencias
- Python: torch, torchvision, scipy
- Modelos pretrained: pytorch/examples (auto-download)
- VGG19 model (auto-download via script)

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local
3. [ ] Implementar endpoint Rust (fast mode)
4. [ ] Implementar optimization mode (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
