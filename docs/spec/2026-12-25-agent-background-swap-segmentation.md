# Spec: Background Swap Agent — Segmentación + Reemplazo de fondo

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / computer vision
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Segmentación: YOLOv8n-seg (ultralytics), DeepLabV3, U-Net (ResNet-34)
- Background swap: composición alpha blending
- Repos referencia:
  - https://github.com/yas-sim/openvino-semantic-segmentation-demos
  - https://github.com/Rufaida-Kassem/background_changer
  - https://github.com/vishnu-tppr/Camouflage-AI

## Arquitectura clave

### Pipeline
1. **Segmentación**: detectar persona/objeto y generar máscara binaria
2. **Refinamiento de máscara**: erode, sharpen, guided filter (edge-aware)
3. **Composición**: alpha composite de foreground sobre nuevo background
4. **Opciones de background**:
   - Imagen custom
   - Blur del original
   - Color sólido
   - Gradiente

### Modelos
- **YOLOv8n-seg**: rápido, lightweight, 640x640 input
- **DeepLabV3 (ResNet-50)**: más preciso, más lento
- **U-Net (ResNet-34)**: fine-tuned para person segmentation, IoU 0.93

## Contrato del agente

### Entrada
```json
{
  "input_image": "base64 o URL",
  "background_type": "image | blur | color | gradient",
  "background_image": "base64 o URL (opcional, si background_type=image)",
  "background_color": "#FF0000 (opcional, si background_type=color)",
  "blur_strength": 10,
  "model": "yolov8n-seg | deeplabv3 | unet-resnet34",
  "edge_refinement": true
}
```

### Salida
```json
{
  "result_image": "base64 PNG (con transparencia)",
  "mask_image": "base64 PNG (máscara refinada)",
  "raw_mask": "base64 PNG (máscara cruda)",
  "latency_ms": 2341,
  "iou_score": 0.93
}
```

## Implementación propuesta

### Fase 1: Python wrapper (YOLOv8 + OpenCV)
- Crear `rust-media-sidecar/src/modules/background_swap.rs`
- Wrapper Python con ultralytics YOLO
- Pipeline:
  1. Cargar modelo YOLOv8n-seg
  2. Segmentar persona (class ID 0)
  3. Refinar máscara (erode, guided filter)
  4. Componer con background elegido
  5. Guardar PNG con alpha

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/background-swap`
- Bridge a subprocess Python
- Opcional: migrar a Rust (ort + onnx-runtime) si modelo se exporta a ONNX

### Fase 3: Video support
- Loop frame-by-frame para video
- Progress tracking (time remaining estimate)
- Export MP4/WebM

## Dependencias
- Python: ultralytics, opencv-python, numpy
- Modelos: yolov8n-seg.pt (auto-download)
- OpenCV: alpha blending, Gaussian blur, guided filter

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local
3. [ ] Implementar endpoint Rust (imagen estática)
4. [ ] Implementar soporte de video
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
