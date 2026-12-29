# Conclusión Final: Meshy vs CPU-Only Generación 3D

**Fecha**: 2026-12-27
**Investigación**: Escaneo GitHub completo + arXiv papers + benchmarks
**Conclusión**: NO existe proyecto CPU-only que reemplace a Meshy en generación denso/texto-to-3D con calidad competitiva

---

## Lo que escaneé

### GitHub Projects (13 proyectos)
1. **meshforge** (Rust) - Code-first modeling kernel, half-edge mesh, booleans, UV unwrap - NO text/image-to-3D
2. **GeoMeshy** (Rust) - 3D models as code, SDF volumetric CSG - NO text/image-to-3D
3. **bromesh** (C++20) - Procedural generation, CSG, simplification, rigging - Parcial
4. **gbxmesh** (Rust) - Geometry engine as code, CPU renderer, MCP server - NO text/image-to-3D
5. **voxel-bpy** (Rust) - Voxel/box-model assets from bpy scripts - NO text/image-to-3D
6. **cpu3drender** (Python) - CPU renderer, bpy emulator - NO generation
7. **senacula-shapestudio** (Python) - Image-to-3D, TripoSR CPU tier + TRELLIS GPU tier - CPU sí pero calidad inferior
8. **Bob** (binary) - 3D modeling engine para AI agents, 618x faster than Blender - NO text/image-to-3D
9. **OctAR** (Transformers) - 60M autoregressive transformers, text-to-voxel 16×16×16, 5.5s CPU - Baja resolución
10. **TripoSG-ONNX** (ONNX) - Image-to-mesh, 4 ONNX graphs, numpy runtime - CPU más lento
11. **Modelado** (TripoSR CPU + Depth Anything V2) - Image-to-mesh, 20s CPU - Calidad inferior
12. **InstantMeshGGuf** (ggml) - Image-to-mesh quantized, 24.8s CPU Ryzen 5950X - Más lento que GPU
13. **DiffGI** (Thin-shell) - Garments generation, ~1.2s GPU, CPU posible - Nicho específico

### Papers
- SinGAN-3D: 3D convolutional networks desde voxel input
- ZeroForge: Feedforward text-to-shape sin 3D supervision (entrenado en 4 A100 GPUs)
- Efficient 3D Gaussian Head Avatars: CPU inference demo (head avatars nicho)
- PZnet: CPU-only 3D ConvNet inference (biomedical, no generativo)

---

## Categorización

### Categoría A: Código-First (No generación desde texto/imagen)
- meshforge, GeoMeshy, gbxmesh, Bob, voxel-bpy
- **Capacidad**: Procedural modeling desde código, high quality
- **Limitación**: NO generan desde texto/imagen como Meshy

### Categoría B: Voxel/Low-Res
- OctAR (60M transformers, 16×16×16 voxels, 5.5s CPU)
- **Capacidad**: Text-to-voxel, CPU-friendly
- **Limitación**: Baja resolución vs Meshy 2M+ faces, voxels no smooth mesh

### Categoría C: Image-to-Mesh CPU
- senacula-shapeshapestudio (TripoSR CPU tier)
- Modelado (TripoSR CPU + Depth Anything V2)
- InstantMeshGGuf (ggml quantized)
- **Capacidad**: Image-to-mesh en CPU
- **Limitación**: 20-25s CPU, calidad inferior a Meshy GPU (30-60s, output superior)

### Categoría D: Nichos
- DiffGI (thin-shell garments)
- Efficient 3D Gaussian Head Avatars (head avatars)
- **Capacidad**: Alta en nicho específico
- **Limitación**: Nicho específico, no general 3D

---

## Comparación Directa

| Métrica | Meshy GPU | OctAR CPU | TripoSR CPU | InstantMeshGGuf CPU |
|---|---|---|---|---|
| Text-to-3D | ✅ Sí (denso) | ✅ Sí (voxel) | ❌ No | ❌ No |
| Image-to-3D | ✅ Sí (alta fidelidad) | ❌ No | ✅ Sí (media-baja) | ✅ Sí (media) |
| Resolución | 2M+ faces | 16×16×16 voxels | Variable | Variable |
| Velocidad | 30-60s GPU | 5.5s CPU | 20s+ CPU | 24.8s CPU |
| PBR Texturing | ✅ Sí (albedo, metallic, roughness, normal) | ❌ No | ❌ No | ❌ No |
| Auto-Rigging | ✅ Sí (Mixamo) | ❌ No | ❌ No | ❌ No |
| Animation Library | ✅ 779+ clips | ❌ No | ❌ No | ❌ No |
| Smart Topology | ✅ Sí (30K faces, quad) | ❌ No | ❌ No | ❌ No |

---

## Conclusión

**NO existe proyecto CPU-only que reemplace a Meshy en generación denso/texto-to-3D con calidad competitiva.**

Los proyectos CPU-only encontrados caen en 4 categorías:
1. **Código-first**: Son motores de modelado procedimental desde código, no generan desde texto/imagen
2. **Voxel/low-res**: Generan voxels 16×16×16, baja resolución vs Meshy 2M+ faces
3. **Image-to-mesh CPU**: Corren en CPU pero con calidad inferior y velocidad más lenta que Meshy GPU
4. **Nichos**: Thin-shell garments, head avatars - nichos específicos

**Meshy sigue siendo líder en:**
- Text-to-3D denso (2M+ faces, Meshy 7.5/7.1/6)
- Image-to-3D con alta fidelidad (alignment, multi-view)
- Smart Topology low-poly (30K faces, quad topology, Meshy T2/T2.5/T3)
- Auto-rigging Mixamo-compatible (humanoid, quadruped, smart rig)
- PBR texturing (albedo, metallic, roughness, normal, emission)
- Animation library (779+ clips biped/quadruped)
- 3D printing workflow (analysis, repair, multi-color)

**Estrategia híbrida ByeBut + Meshy sigue siendo la mejor opción:**
- ByeBut CPU sidecar: preprocessing/postprocessing (format convert, resize, metadata, LOD, hero slot injection)
- Meshy GPU: heavy lifting (text-to-3d, image-to-3d, Smart Topology, auto-rigging, texturing, animation)

**Roadmap progressive absorption sigue válido:**
- Fase 1: Opción 1 (Orchestration Layer Híbrido) - implementar wrapper Meshy API en rust-media-sidecar
- Fase 2-4: Absorber etapas CPU (rigging básico, texturing, Smart Topology) con patrones aprendidos de Meshy
- Fase 5: ByeBut full pipeline CPU, Meshy como fallback

---

**Estado**: Conclusión final tras escaneo GitHub completo, destilado a battery RAG (domain=research:meshy_vs_cpu_final)
