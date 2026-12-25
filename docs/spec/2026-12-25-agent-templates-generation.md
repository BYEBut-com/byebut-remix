# Spec: Templates Generation Agent — Video/Graphic/Presentation Templates

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media generation / template generation
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Video templates: motion graphics, intros, outros, transitions
- Graphic templates: social media, banners, posters, business cards
- Presentation templates: slides, decks (PowerPoint/Keynote)
- Stack: LLM sidecar + media-sidecar + vector graphics

## Arquitectura clave

### Video templates
- Generación desde prompt LLM + media-sidecar
- Components: background, overlays, text animations, transitions
- Export: MP4/WebM con timeline editable

### Graphic templates
- Generación desde prompt LLM + composición
- Components: text hierarchy, color palette, imagery, layout
- Export: PNG/SVG/PDF (print-ready)

### Presentation templates
- Generación desde prompt LLM + slide structure
- Components: title slide, content slides, visual assets, closing
- Export: PPTX/Keynote/Google Slides

## Contrato del agente

### Entrada (video template)
```json
{
  "template_type": "video",
  "category": "intro | outro | transition | lower-third",
  "prompt": "modern tech intro, animated logo placeholder, dark background with gradient",
  "duration_seconds": 5,
  "style": "minimalist | corporate | energetic",
  "resolution": "1920x1080"
}
```

### Entrada (graphic template)
```json
{
  "template_type": "graphic",
  "category": "social-media | banner | poster | business-card",
  "prompt": "Instagram story for restaurant, food photography, warm colors, call-to-action button",
  "platform": "instagram | facebook | linkedin",
  "style": "elegant | playful | professional"
}
```

### Entrada (presentation template)
```json
{
  "template_type": "presentation",
  "category": "business | education | creative",
  "prompt": "pitch deck for fintech startup, 10 slides, modern design, data visualization",
  "num_slides": 10,
  "style": "minimalist | bold | gradient"
}
```

### Salida
```json
{
  "template_files": [
    {
      "file": "base64 o URL",
      "type": "mp4 | png | pptx",
      "description": "intro_template_v1.mp4"
    }
  ],
  "editable_layers": [
    {
      "layer": "logo_placeholder",
      "type": "image | text",
      "position": {"x": 100, "y": 50}
    }
  ],
  "model_used": "claude-sonnet-5",
  "latency_ms": 12345
}
```

## Implementación propuesta

### Fase 1: Python wrapper (LLM + composición)
- Crear `rust-media-sidecar/src/modules/template_generation.rs`
- Pipeline:
  1. LLM genera estructura del template (componentes, layout)
  2. Media-sidecar genera assets base (background, overlays)
  3. Composición (OpenCV/PIL/Manim para video, SVG/ReportLab para gráficos)
  4. Export template

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/generate-template`
- Bridge a subprocess Python
- Opcional: editable format (Figma/Canva-like JSON)

### Fase 3: Template library
- Directorio `templates/` con templates predefinidos
- Metadata: category, style, tags

## Dependencias
- Python: manim (video), reportlab (PDF), pillow (imágenes), svgwrite (SVG)
- LLM: claude-sonnet-5 o gemini-flash-lite
- Media-sidecar: assets base

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (graphic templates)
3. [ ] Implementar video templates (Manim)
4. [ ] Implementar presentation templates (python-pptx)
5. [ ] Implementar endpoint Rust unificado
6. [ ] Integrar en rust-media-sidecar
7. [ ] Deploy blue-green
8. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
