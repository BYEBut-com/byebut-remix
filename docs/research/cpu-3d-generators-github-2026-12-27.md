# Proyectos CPU-Only de Generación 3D — GitHub

**Fecha**: 2026-12-27
**Propósito**: Escaneo completo de proyectos open-source CPU-only para generación 3D
**Conclusión**: Existen proyectos, pero ninguno reemplaza a Meshy en generación denso/texto-to-3D

---

## Proyectos Encontrados

### 1. meshforge (Rust)
- **URL**: https://github.com/PartiiGames/meshforge
- **Descripción**: Code-first 3D modelling kernel en Rust, half-edge mesh con edit ops (extrude, inset, loop cut, bevel, subdivide, mirror, merge), booleans exactos, modifier stack, UV unwrap, decimation, automatic skin weights, glTF 2.0 I/O
- **CPU-only**: Sí, pure Rust, no GPU, no C dependencies
- **Built for**: AI agents
- **Generación**: NO (procedural modeling, no text/image-to-3D)

### 2. GeoMeshy (Rust)
- **URL**: https://github.com/LucasLuchetta/GeoMeshy
- **Descripción**: 3D models as code for AI agents. Combina Rust geometry engine, lenguaje declarativo para static assemblies, Rhai para computed models, fixed-view CPU renders, geometry checks, GLB/OBJ/STL exports
- **CPU-only**: Sí, stable Rust, no GPU
- **Generación**: NO (procedural code-first, no text/image-to-3D)
- **Features**: SDF volumetric CSG, surface smoothing, mesh repair, PBR materials, UVs, skeletons, vertex weights, animation clips

### 3. bromesh (C++20)
- **URL**: https://github.com/wlejon/bromesh
- **Descripción**: C++20 static library para CPU mesh generation, editing, rigging, animation, baking, Gaussian splats, 3D I/O
- **CPU-only**: Sí, Windows/Linux/macOS
- **Generación**: Parcial (procedural: primitives, lathe, sweeps, voxel greedy meshing, marching cubes, procedural foliage, point-cloud reconstruction)
- **Features**: Half-edge N-gon editing, subdivision, smoothing, remeshing, simplification, CSG booleans, UVs, optimization

### 4. gbxmesh (Rust)
- **URL**: https://github.com/humolot/gbxmesh
- **Descripción**: Geometry engine as code. 3D models described in code, measured in numbers, exported in format engine loads. No GPU, no browser, no Python, no Blender
- **CPU-only**: Sí, Rust 1.80+
- **Generación**: NO (code-first declarative)
- **Features**: Fast meshers (narrow-band distance field, voxel), LOD with measured deviation, collision, manifest, deterministic CPU renderer, MCP server, reference-image input, UV baking, terrain erosion, rig with skinning, parametric bodies with morph targets

### 5. voxel-bpy (Rust)
- **URL**: https://github.com/Jon-Vii/voxel-bpy
- **Descripción**: Headless Rust CLI para crear, renderizar, lintear, exportar voxel, box-model, low-poly 3D assets desde Blender-Python scripts sin Blender
- **CPU-only**: Sí, propia implementación bpy/bmesh, no GPU
- **Generación**: NO (procedural voxel/box-model desde scripts)
- **Features**: Voxel, box-model, low-poly polygon meshes, MagicaVoxel .vox, Blockbench .bbmodel, Hytale, Minecraft formats

### 6. cpu3drender (Python)
- **URL**: https://pypi.org/project/cpu3drender/
- **Descripción**: CPU-only 3D renderer, live viewer y scene editor (NumPy + Numba). Corre scripts estilo Blender sin Blender
- **CPU-only**: Sí, NumPy + Numba
- **Generación**: NO (solo rendering, no generation)
- **Features**: Rasterization CPU, scene editing, bpy emulator

### 7. senacula-shapestudio (Python)
- **URL**: https://github.com/senacula/senacula-shapestudio
- **Descripción**: Image-to-3D studio local. Una foto → textured mesh (GLB/OBJ), desktop app, web UI, CLI, MCP server
- **CPU-only**: Parcial - `standard` tier corre TripoSR en CPU, `best` tier corre TRELLIS en GPU (NVIDIA 16GB+)
- **Generación**: SÍ (image-to-3D via TripoSR CPU o TRELLIS GPU)
- **Licencias**: TripoSR MIT, TRELLIS MIT, PyTorch BSD, IS-Net/U²-Net Apache-2.0
- **Performance**: TripoSR CPU más lento que TRELLIS GPU

### 8. Bob (Single binary)
- **URL**: https://github.com/bndrwe/bob
- **Descripción**: 3D modeling, lighting y rendering engine para AI agents. Un solo archivo, 1.2MB, sin dependencias
- **CPU-only**: Sí
- **Generación**: NO (procedural modeling desde código)
- **Features**: Primitives, extrude, tubes, terrain, gears, sweeps, lofts, bevel, shell, subdivision, booleans, deformes, instancing, 3D text
- **Speed**: 618x faster than Blender (253x average)

### 9. OctAR (Transformers)
- **URL**: https://github.com/1234igor/octar
- **Descripción**: Two 60M-parameter autoregressive transformers que generan coloured 3D voxel objects from text como coarse-to-fine octrees
- **CPU-only**: SÍ, corre en laptop CPU en few seconds
- **Generación**: SÍ (text-to-voxel 3D)
- **Models**:
  - OctAR-16: 16×16×16 voxels, 60.2M params, ~5.5s CPU, 120 MB
  - OctAR-8: 8×8×8 voxels, 60.0M params, ~1.5s CPU, 120 MB
- **Conditioning**: OpenAI CLIP ViT-B/32 text embeddings
- **Output**: MagicaVoxel .vox, vertex-coloured .obj, PNG render, .npz

### 10. TripoSG-ONNX (ONNX Runtime)
- **URL**: https://huggingface.co/moonbox-dev/TripoSG-ONNX
- **Descripción**: TripoSG (1.5B rectified-flow transformer) como 4 ONNX graphs + numpy runtime para image-to-mesh
- **CPU-only**: Parcial - ONNX Runtime corre en CPU o GPU
- **Generación**: SÍ (image-to-mesh)
- **Performance**: CPU más lento que GPU (2.5x más lento que PyTorch CUDA), mesh extraction en numpy CPU

### 11. Modelado (TripoSR CPU + Depth Anything V2)
- **URL**: https://alegauss.com/modelado/
- **Descripción**: Photo to 3D model on PC, no NVIDIA GPU needed. TripoSR + Depth Anything V2 + U²-Net + Real-ESRGAN en ONNX Runtime
- **CPU-only**: SÍ, corre en CPU o DirectML (AMD/Intel GPU)
- **Performance**:
  - CPU Intel i7-14700: 20s para 3D object (grid 256), 25-32s grid 320
  - GPU RTX 4060 DirectML: 4s
  - Intel integrated: 65s
- **Generación**: SÍ (image-to-mesh)

### 12. InstantMeshGGuf (ggml quantized)
- **URL**: https://huggingface.co/Asher-1/InstantMeshGGuf
- **Descripción**: InstantMesh end-to-end reconstruction pipeline en ggml quantized (f32/f16/q8)
- **CPU-only**: SÍ, corre en CPU
- **Performance** (Ryzen 5950X):
  - f32: 24.8s
  - f16: 24.4s (más lento en CPU)
  - q8: 23.5s
- **GPU (RTX 3060)**: 3.0s f16, 2.9s q8
- **Memory**: 407.7 MB q8 (vs 1514.6 MB f32)

### 13. DiffGI (Thin-shell 3D)
- **URL**: https://ejshim.github.io/diffgi/
- **Descripción**: High-fidelity thin-shell 3D generation (garments) end-to-end from single image, en segundos, on CPU
- **CPU-only**: SÍ, escala desde servers hasta CPU-only edge devices
- **Performance**: ~1.2s en GPU, CPU posible pero más lento
- **Architecture**: TSDF geometry images, 32×32 latent, differentiable marching squares, transformer latent diffusion

---

## Categorización

### Código-First (No generación desde texto/imagen)
- meshforge (Rust)
- GeoMeshy (Rust)
- bromesh (C++20)
- gbxmesh (Rust)
- voxel-bpy (Rust)
- Bob (binary)

### Renderers (No generación)
- cpu3drender (Python)

### Generación desde texto/imagen (CPU posible)
- senacula-shapestudio (TripoSR CPU tier)
- OctAR (text-to-voxel, 60M transformers)
- TripoSG-ONNX (image-to-mesh)
- Modelado (TripoSR CPU + Depth Anything V2)
- InstantMeshGGuf (ggml quantized)
- DiffGI (thin-shell garments)

---

## Comparación con Meshy

| Proyecto | Generación | Calidad | Velocidad CPU | Output | Limitaciones |
|---|---|---|---|---|---|
| **Meshy** | Text-to-3D, Image-to-3D | Alta (2M+ faces, PBR) | 30-60s GPU | GLB/FBX/OBJ/STL/USDZ/3MF | GPU requerido |
| OctAR | Text-to-voxel | Baja (16×16×16 voxels) | 5.5s | .vox, .obj | Baja resolución, voxels no smooth mesh |
| senacula-shapestudio | Image-to-3D (TripoSR) | Media-baja | 20s+ | GLB/OBJ | Calidad inferior a TRELLIS GPU |
| Modelado | Image-to-3D (TripoSR) | Media-baja | 20s+ | GLB/OBJ/PLY/STL | Calidad inferior a Meshy |
| InstantMeshGGuf | Image-to-mesh | Media | 24.8s | Mesh | Más lento que GPU (3s) |
| DiffGI | Image-to-thin-shell (garments) | Alta (nichos) | 1.2s GPU, más lento CPU | Garment mesh | Solo thin-shell, no general 3D |
| meshforge/GeoMeshy | Código-first | Alta (procedural) | Segundos | GLB/OBJ/STL | No text/image-to-3D |

---

## Conclusión

**Existen proyectos CPU-only, pero:**

1. **Código-first** (meshforge, GeoMeshy, gbxmesh, Bob): Son motores de modelado procedimental desde código, no generan desde texto/imagen como Meshy.

2. **Voxel/low-res** (OctAR): Generan voxels 16×16×16 en 5.5s CPU, pero resolución muy baja comparado con meshes densos de Meshy (2M+ faces).

3. **Image-to-mesh CPU** (senacula-shapestudio, Modelado, InstantMeshGGuf): TripoSR/InstantMesh corren en CPU pero con calidad inferior y velocidad más lenta que Meshy GPU (20-25s vs 30-60s GPU, pero Meshy output es superior).

4. **Nichos** (DiffGI): Thin-shell garments en ~1.2s GPU, CPU posible pero nicho específico.

**Ninguno reemplaza a Meshy en generación denso/text-to-3D con calidad competitiva.** Meshy sigue siendo líder en:
- Text-to-3D denso (2M+ faces)
- Image-to-3D con alta fidelidad
- Smart Topology low-poly (30K faces, quad topology)
- Auto-rigging Mixamo-compatible
- PBR texturing (albedo, metallic, roughness, normal)
- Animation library (779+ clips)

**Estrategia híbrida sigue siendo válida**: ByeBut CPU sidecar para preprocessing/postprocessing, Meshy GPU para heavy lifting de generación.

---

**Estado**: Research completado, destilado a battery RAG (domain=research:cpu_3d_generators_github)
