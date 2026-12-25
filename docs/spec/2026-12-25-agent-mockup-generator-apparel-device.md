# Spec: Mockup Generator Agent — Apparel, Device, Product Shots

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / compositing
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Repos apparel: https://github.com/zyadhajaji/threadforge (Next.js + Fabric.js)
- Repos device: https://github.com/blaineam/Monkr (Svelte, browser-based)
- Repos general: https://github.com/Uday-vadehra/Product-MockUp-Generator

## Arquitectura clave

### Apparel mockups (ThreadForge)
- Canvas editor con Fabric.js
- 100+ garment templates (t-shirts, hoodies, hats, joggers, jackets)
- Drag-and-drop de logo/design
- Photorealistic compositing
- Export PNG/WebP/PDF hasta 6000px

### Device mockups (Monkr)
- 20+ device frames (iPhone, Android, iPad, Mac, iMac, Watch)
- Pixel-perfect Apple bezels
- Screenshot placement con perspectiva
- Background customization
- Local-only, privacy-first

## Contrato del agente

### Entrada (apparel)
```json
{
  "mockup_type": "apparel",
  "garment_template": "t-shirt | hoodie | hat | jogger | jacket",
  "design_image": "base64 o URL",
  "brand_kit": {
    "logo": "base64 o URL",
    "palette": ["#FF0000", "#00FF00"],
    "font": "font-family"
  },
  "resolution": 3000,
  "format": "png | webp | pdf"
}
```

### Entrada (device)
```json
{
  "mockup_type": "device",
  "device_model": "iphone-18-pro-max | pixel-7-pro | ipad-pro-13 | macbook-pro-16",
  "screenshot": "base64 o URL",
  "background_type": "image | color | blur",
  "background_image": "base64 o URL (opcional)",
  "resolution": 4000
}
```

### Salida
```json
{
  "mockup_image": "base64 PNG",
  "template_used": "t-shirt-v2",
  "latency_ms": 1234,
  "render_info": {
    "resolution": "3000x3000",
    "format": "png"
  }
}
```

## Implementación propuesta

### Fase 1: Apparel mockups (template-based compositing)
- Crear `rust-media-sidecar/src/modules/mockup_apparel.rs`
- Sistema de templates: directorio `templates/apparel/` con PSD/PNG con smart objects
- Pipeline:
  1. Cargar template base (photorealistic garment)
  2. Detectar smart object area (manual coordinates en metadata)
  3. Componer design/logo con transform (perspective, lighting match)
  4. Aplicar shadows/highlights para realismo
  5. Exportar

### Fase 2: Device mockups (frame compositing)
- Crear `rust-media-sidecar/src/modules/mockup_device.rs`
- Sistema de frames: directorio `templates/devices/` con PNG frames transparentes
- Pipeline:
  1. Cargar frame de dispositivo (bezel + screen area)
  2. Redimensionar screenshot al área de pantalla
  3. Componer con perspectiva (si el frame tiene ángulo)
  4. Aplicar reflection/glare
  5. Exportar

### Fase 3: Product shots (3D-like compositing)
- Crear `rust-media-sidecar/src/modules/mockup_product.rs`
- Templates de packaging (boxes, bottles)
- Composición 2.5D con shadows/perspective

## Dependencias
- Rust: image crate, imageproc
- Templates: directorio de assets (PSD/PNG con metadata JSON)
- Opcional: Python + Pillow para PSD parsing si se usan smart objects Photoshop

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear directorio de templates + metadata JSON
3. [ ] Implementar compositing apparel (5 templates iniciales)
4. [ ] Implementar compositing device (5 frames iniciales)
5. [ ] Implementar endpoint Rust unificado
6. [ ] Integrar en rust-media-sidecar
7. [ ] Deploy blue-green
8. [ ] Documentar en docs/MOCKUP_CAPABILITIES.md
