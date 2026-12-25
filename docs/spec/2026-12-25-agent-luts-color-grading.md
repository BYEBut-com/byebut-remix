# Spec: LUTs Agent — Color Grading (.cube LUTs)

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / color grading
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Libs: cubelut (JS/WebGL2), Unity PostProcessing/Shaders/Colors.hlsl, luma.gl (Adobe/Resolve LUT grading)
- LUTs: Adobe .cube, DaVinci Resolve format, 3D/1D LUTs
- Interpolación: tetrahedral (high-quality, Resolve/OpenColorIO), trilinear (default)

## Arquitectura clave

### .cube LUT format
- 3D lookup table (N x N x N, ej: 17x17x17, 33x33x33)
- 1D shaper curves (DOMAIN_*, LUT_*_INPUT_RANGE)
- Parseo spec-complete con line-numbered errors

### Rendering paths
- **GPU**: WebGL2 TEXTURE_3D + tetrahedral interpolation (O(1) per pixel)
- **CPU**: trilinear interpolation + blend
- **Shader**: HLSL/Metal shaders para video

## Contrato del agente

### Entrada
```json
{
  "input_image": "base64 o URL",
  "lut_file": "base64 .cube o ruta predefinida",
  "lut_preset": "teal-orange | soft-fujifilm | cinematic | vintage (opcional)",
  "intensity": 1.0,
  "mode": "3d | 1d | combined",
  "interpolation": "tetrahedral | trilinear"
}
```

### Salida
```json
{
  "graded_image": "base64 PNG",
  "lut_used": "teal-orange.cube",
  "intensity": 1.0,
  "latency_ms": 234
}
```

## Implementación propuesta

### Fase 1: Python wrapper (cubelut + OpenCV)
- Crear `rust-media-sidecar/src/modules/luts.rs`
- Wrapper Python que parsea .cube + aplica a imagen
- Pipeline:
  1. Parsear .cube (tetrahedral interpolation)
  2. Cargar imagen (OpenCV)
  3. Aplicar LUT en CPU (o GPU vía cubelut JS si hay contexto)
  4. Guardar PNG

### Fase 2: LUT library
- Directorio `luts/` con presets comunes (film emulation, cinematic, vintage)
- Metadata JSON para cada LUT (nombre, estilo, intensidad recomendada)

### Fase 3: GPU mode (opcional)
- Implementación WebGL2/OpenGL para aplicar LUT en GPU
- Más rápido para video processing

## Dependencias
- Python: opencv-python, numpy
- LUT library: cubelut (si se usa JS path) o custom parser
- Presets: colección de .cube files

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear directorio luts/ + presets .cube
3. [ ] Implementar wrapper Python + test local
4. [ ] Implementar endpoint Rust
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
