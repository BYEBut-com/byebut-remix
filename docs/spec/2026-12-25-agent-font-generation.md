# Spec: Font Generation Agent — Neural Font Generation

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / font generation
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- deep-fonts: deep learning font generation (analyzing 50k fonts)
- DG-Font: deformable generative networks for unsupervised font generation (CVPR 2021)
- MX-Font: few-shot font generation with multiple localized experts (ICCV 2021)
- CF-Font: content fusion for few-shot font generation (CVPR 2023)
- STEFANN: scene text editor using font adaptive neural network (CVPR 2020)

## Arquitectura clave

### DG-Font
- Deformable generative networks
- Unsupervised font generation
- 80x80 resolution (DGFont++ soporta 128x128 y 256x256)
- DCN (deformable convolution)

### MX-Font
- Multiple localized experts
- Few-shot font generation
- Captura diverse local styles automáticamente

### CF-Font
- Content fusion
- Few-shot font generation
- Basis fonts + content embeddings

## Contrato del agente

### Entrada (few-shot)
```json
{
  "reference_font": "base64 TTF o ruta",
  "target_characters": "ABCDEF",
  "style_model": "dg-font | mx-font | cf-font",
  "resolution": 128
}
```

### Entrada (text-to-font)
```json
{
  "prompt": "modern sans-serif font, bold",
  "characters": "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "model": "deep-fonts",
  "resolution": 256
}
```

### Salida
```json
{
  "font_glyphs": [
    {
      "character": "A",
      "image": "base64 PNG",
      "vector": "opcional: SVG path"
    }
  ],
  "font_file": "base64 TTF (opcional)",
  "model_used": "mx-font",
  "latency_ms": 5678
}
```

## Implementación propuesta

### Fase 1: Python wrapper (MX-Font)
- Crear `rust-media-sidecar/src/modules/font_generation.rs`
- Wrapper Python con PyTorch + MX-Font
- Pipeline:
  1. Cargar modelo MX-Font
  2. Procesar reference font + target characters
  3. Generar glyphs para cada character
  4. Guardar PNG/SVG por glyph
  5. (opcional) compilar TTF

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/generate-font`
- Bridge a subprocess Python
- Opcional: font compilation (fontTools)

### Fase 3: STEFANN (scene text editing)
- Scene text editor con font adaptive neural network
- Editar texto en escenas con font matching

## Dependencias
- Python: torch, opencv-python, scipy, pillow
- Modelos: MX-Font checkpoint, DG-Font checkpoint
- Dataset: fuentes de referencia (方正字库 non-commercial)

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (MX-Font)
3. [ ] Implementar endpoint Rust (few-shot font generation)
4. [ ] Implementar TTF compilation (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
