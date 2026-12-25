# Spec: OutfitAnyone Agent — Virtual Try-On (Outfit Change)

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / diffusion
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- Paper: OutfitAnyone: Ultra-high Quality Virtual Try-On for Any Clothing and Any Person (arXiv:2407.16224)
- Repos: https://github.com/HumanAIGC/OutfitAnyone
- Arquitectura: Dual-path conditional diffusion model basado en Stable Diffusion/SDXL

## Arquitectura clave (del paper)

1. **ReferenceNet**: red espejo de U-Net para procesar features de la prenda
   - Entrada: imagen de prenda → encoder SD → latent features
   - ReferenceNet: arquitectura U-Net con spatial attention + cross attention
   - Inyecta features de prenda en el pipeline de denoising

2. **Dual-path model**:
   - Path 1: modelo (persona) + openpose/densepose + initmask
   - Path 2: prenda (garment) + ReferenceNet
   - Fusion network: mezcla ambos paths

3. **Zero-shot Try-on Network**: generación inicial
4. **Post-hoc Refiner**: refinamiento de textura de piel y detalles de prenda

## Contrato del agente

### Entrada
```json
{
  "model_image": "base64 o URL",
  "garment_image": "base64 o URL",
  "pose_type": "openpose | densepose | smpl",
  "prompt": "opcional: descripción semántica",
  "negative_prompt": "blurry, worst quality, low quality",
  "strength": 0.6,
  "steps": 20,
  "guidance_scale": 7.5
}
```

### Salida
```json
{
  "result_image": "base64 PNG",
  "model_used": "outfit-anyone-sd15",
  "latency_ms": 12345,
  "pose_features": {
    "openpose": "data",
    "initmask": "data"
  }
}
```

## Implementación propuesta

### Fase 1: Python wrapper (bridge a modelo HuggingFace)
- Crear `rust-media-sidecar/src/modules/outfit_anyone.rs`
- Wrapper Python que carga modelo HF: `HumanAIGC/OutfitAnyone`
- Pipeline:
  1. Detectar pose del modelo (OpenPose ControlNet)
  2. Extraer features de prenda (ReferenceNet)
  3. Fusion + diffusion denoising
  4. Refiner post-hoc

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/virtual-try-on`
- Bridge a subprocess Python o ONNX runtime
- Opcional: migrar a torch-rs si el modelo se exporta a ONNX

### Fase 3: Testing
- Test con imágenes de prueba (person + garment)
- Verificar preservación de textura de prenda
- Medir latencia (target < 30s en GPU, < 120s en CPU)

## Dependencias
- Python: torch, diffusers, controlnet, opencv-python
- Modelos HF: HumanAIGC/OutfitAnyone (checkpoint)
- ControlNet: OpenPose, DensePose
- GPU recomendada para tiempo razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local
3. [ ] Implementar endpoint Rust
4. [ ] Integrar en rust-media-sidecar
5. [ ] Deploy blue-green
6. [ ] Documentar en GAME_DEV_SIDECAR.md
