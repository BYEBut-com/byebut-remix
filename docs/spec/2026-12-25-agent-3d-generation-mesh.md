# Spec: 3D Generation Agent — Mesh Generation

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / 3D generation
**Figura**: Pigmalión (extends AssetGeneratorAgent)
**Skill**: rust-media-sidecar

## Referencia técnica

- MeshDiffusion: score-based generative 3D mesh modeling (ICLR 2023)
- MeshFlow: artistic mesh generation via MeshVAE + DiT (CVPR 2026)
- Direct3D-V3: native voxel domain diffusion transformers
- LN3Diff: latent neural fields 3D diffusion (ECCV 2024)
- UltraShape: two-stage coarse + refinement pipeline

## Arquitectura clave

### MeshDiffusion
- Direct parametrization of Deep Marching Tetrahedra (DMTet)
- Diffusion model en cubic grids
- DMTet extraction → mesh

### MeshFlow
- MeshVAE: encode/decode mesh topology
- Flow-matching DiT: latent space flow matching
- DINOv3 encoder: visual tokens para image conditioning

### Direct3D-V3
- Latent-free diffusion transformers
- Raw SDF voxel grids (sin VAE bottleneck)
- Stage cascade: 512 → 1024 → 1536

## Contrato del agente

### Entrada (text-to-3D)
```json
{
  "prompt": "modern chair, minimalist design",
  "model": "meshdiffusion | meshflow | direct3d-v3 | ln3diff",
  "resolution": 64,
  "steps": 20,
  "guidance_scale": 7.5
}
```

### Entrada (image-to-3D)
```json
{
  "reference_image": "base64 o URL",
  "coarse_mesh": "opcional: PLY/OBJ/GLB",
  "model": "meshflow | direct3d-v3",
  "steps": 28,
  "guidance_scale": 2.5
}
```

### Salida
```json
{
  "mesh": "base64 GLB/OBJ",
  "mesh_format": "glb",
  "model_used": "meshflow",
  "latency_ms": 12345
}
```

## Implementación propuesta

### Fase 1: Python wrapper (MeshFlow/DMTet)
- Crear `rust-media-sidecar/src/modules/3d_generation.rs`
- Wrapper Python con PyTorch3D + MeshFlow pipeline
- Pipeline:
  1. Cargar modelo (MeshFlow pipeline)
  2. Procesar input (texto o imagen)
  3. Generar mesh (surface sampling → flow matching → VAE decode)
  4. Exportar GLB/OBJ

### Fase 2: Integración Rust
- Endpoint: `POST /api/v1/media/generate-3d`
- Bridge a subprocess Python
- Opcional: migrar a Rust (torch-rs) si es factible

### Fase 3: Refinement (UltraShape)
- Coarse mesh + refinement pipeline
- Hunyuan3D-2.1 para coarse, UltraShape para refined

## Dependencias
- Python: torch, pytorch3d, trimesh
- Modelos: MeshFlow checkpoint, Direct3D-V3 models
- GPU recomendada para tiempo razonable

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear wrapper Python + test local (MeshFlow)
3. [ ] Implementar endpoint Rust (text-to-3D)
4. [ ] Implementar image-to-3D (opcional)
5. [ ] Integrar en rust-media-sidecar
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/MEDIA_CAPABILITIES.md
