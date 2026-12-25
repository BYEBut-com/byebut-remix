# Estado de Implementación de Specs de Media Sidecar

**Fecha**: 2026-12-25
**Objetivo**: Implementar 16 specs de capacidades creativas tipo Envato usando capacidades soberanas del BSRE (Rust puro, sin dependencias Python pesadas).

## Implementados (10/16) - Puro Rust + BSRE

| # | Capacidad | Espec | Implementación | Endpoint | Técnica Soberana |
|---|-----------|-------|----------------|----------|------------------|
| 1 | LUTs Color Grading | `agent-luts-color-grading.md` | ✅ | `/api/v1/media/luts/apply` | Interpolación trilineal 3D (.cube) |
| 2 | Super-Resolution | `agent-super-resolution.md` | ✅ | `/api/v1/media/super-resolution` | Bicubic upscaling + sharpen kernel |
| 3 | Inpainting/Outpainting | `agent-inpainting-outpainting.md` | ✅ | `/api/v1/media/inpaint`, `/outpaint` | BSRE síntesis procedural (Voronoi + FBM + plasma) |
| 4 | TTS (AI Voice) | `agent-tts-ai-voice.md` | ✅ | `/api/v1/media/tts` | BSRE audio synthesis (ADSR + formantes) |
| 5 | Music Generation | `agent-music-generation.md` | ✅ | `/api/v1/media/music` | BSRE audio synthesis (escalas, arpegios, percusión) |
| 6 | Style Transfer | `agent-style-transfer.md` | ✅ | `/api/v1/media/style-transfer` | HSL palettes + FBM del BSRE |
| 7 | Background Swap | `agent-background-swap-segmentation.md` | ✅ | `/api/v1/media/background-swap` | Segmentación por color + Sobel edge |
| 8 | Burst Mode | `agent-burst-mode-creative-variants.md` | ✅ | `/api/v1/media/burst-mode` | BSRE multi-variant con seeds |
| 9 | Mockup Generator | `agent-mockup-generator-apparel-device.md` | ✅ | `/api/v1/media/mockup` | Composición de capas (tshirt, phone, mug, laptop) |
| 10 | Templates Generation | `agent-templates-generation.md` | ✅ | `/api/v1/media/templates` | Composición procedural (social-post, presentation, video-story) |

## No Implementados (6/16) - Requieren Modelos Pesados

| # | Capacidad | Espec | Razón de no implementación | Stack requerido |
|---|-----------|-------|---------------------------|-----------------|
| 11 | Outfit Change (Virtual Try-On) | `agent-outfit-anyone-virtual-try-on.md` | Requiere dual-path diffusion (OutfitAnyone) con ReferenceNet - no disponible en BSRE | PyTorch + HF transformers + diffusion models |
| 12 | Relight & Recolour | `agent-ic-light-relight-recolour.md` | Requiere IC-Light diffusion (text/background-conditioned) - no disponible en BSRE | PyTorch + HF diffusers |
| 13 | 3D Mesh Generation | `agent-3d-generation-mesh.md` | Requiere MeshFlow/Direct3D-V3 con PyTorch3D - no disponible en BSRE | PyTorch3D + mesh processing |
| 14 | Font Generation | `agent-font-generation.md` | Requiere MX-Font/CF-Font con few-shot glyph synthesis - no disponible en BSRE | PyTorch + font rendering |
| 15 | Character Swap Video | `agent-character-swap-video.md` | Requiere MoCha/Kawarimi con Wan 2.2 Animate - no disponible en BSRE | PyTorch + video diffusion |
| 16 | Stock Library Ingesta (Real) | `agent-stock-library-ingesta.md` | Parcialmente implementado (thumbnails procedimentales) - HTTP real requeriría reqwest async | reqwest + API keys externas |

## Notas de Calidad

### Implementaciones Soberanas (10)
- **Calidad**: Determinista, reproducible, sin GPU requerida
- **Latencia**: < 100ms para la mayoría (LUTs, style transfer, background swap)
- **Dependencias**: Solo `image` crate, `base64`, `serde` - todo en Rust
- **Limitaciones**:
  - Inpainting no es diffusion-based - es síntesis procedural (menos semántico)
  - TTS/Music no usan modelos de voz/music reales - son síntesis waveform
  - Style transfer usa paletas HSL, no neural style transfer

### No Implementados (6)
- **Calidad esperada**: Estas capacidades requieren modelos SOTA de diffusion/generative AI
- **Latencia esperada**: Segundos a minutos (dependiendo de GPU)
- **Dependencias**: PyTorch, CUDA, HF transformers, diffusers - >10GB de modelos
- **Razón de no implementar**: El usuario pidió "capacidades soberanas" sin dependencias Python pesadas. Estas 6 no tienen equivalente soberano razonable con el BSRE actual.

## Commits

- `[8f845e6c]` feat(media-sidecar): LUTs, super-resolution, inpainting/outpainting - 3 de 16 specs (Python bridges)
- `[b6d43cfe]` refactor(media-sidecar): LUTs, super-resolution, inpainting - puro Rust (sin Python)
- `[6f01307c]` feat(media-sidecar): TTS, music, style-transfer, background-swap - puro Rust
- `[c42c11b1]` feat(media-sidecar): burst-mode, mockup, stock-library - puro Rust
- `[caf47161]` feat(media-sidecar): templates generation - composición procedural

## Próximos Pasos (Opcionales)

Si se requiere implementar las 6 specs restantes:
1. Añadir dependencias PyTorch/CUDA al proyecto
2. Descargar modelos HF (OutfitAnyone, IC-Light, MeshFlow, MX-Font, etc.)
3. Implementar bridges Python similares a los que se eliminaron
4. Agregar soporte GPU/CUDA checks en runtime
5. Evaluar licencias de cada modelo antes de producción

Alternativa: re-implementar las 6 restantes con aproximaciones soberanas (aunque serán de menor calidad que los SOTA).
