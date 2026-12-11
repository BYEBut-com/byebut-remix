# Sovereign Media Generation Technology Analysis

> **Documento point-in-time** — la fecha del nombre/título es la del análisis. El estado volátil actual del sistema vive en `docs/STATE.md`; este archivo queda como registro histórico.

**Fecha**: 2026-11-02
**Contexto**: rust-media-sidecar (puerto 8083) - ByeBut Remix
**Objetivo**: Generación de imágenes y videos sin dependencias externas (no OpenAI, no Stable Diffusion, no cloud APIs)

---

## 1. Diagnóstico Actual

### 1.1 Estado de BSRE (ByeBut Sovereign Render Engine)

- **Arquitectura**: Render procedural matemático determinístico en Rust puro
- **Técnicas**: Voronoi, Fractal Noise (FBM), SDF, interferencia de ondas, plasma, tipografía bitmap 5×7
- **Ventajas**: <50ms por imagen, 0 costos API, 100% reproducible
- **Limitaciones**: No puede generar imágenes fotográficas, personas, objetos complejos; solo patrones abstractos geométricos

### 1.2 Estado de Video Generation

- **Arquitectura**: Render de frames Rust + FFmpeg local
- **Capacidades**: Clips 1-15s, 480p/720p/1080p, 7 estilos, animación procedural (80 partículas)
- **Limitaciones**: No es video generativo IA; requiere FFmpeg instalado; calidad forzada a "draft"

---

## 2. Tecnologías Innovadoras Analizadas

### 2.1 NeRF (Neural Radiance Fields) 🌟

**Estado**: Implementaciones Rust disponibles

#### Repositorios Rust

- **cadddr/nerf-rs**: Implementación NeRF en Rust (3 stars)
- **utilForever/nerf-rs**: Implementación NeRF + extensiones (11 stars)
- **oxicuda-nerf**: Primitivas de NeRF para OxiCUDA (Pure Rust CUDA replacement)
  - Features: Multi-frequency positional encoding, Instant-NGP hash grid, Mip-NeRF, TensoRF
  - Networks: NeRF MLP, TinyNeRF
  - Rendering: Pinhole camera, stratified sampling, volume rendering, alpha compositing

#### Ventajas

- Representación continua de escenas 3D
- View synthesis de alta calidad
- Re-rendering desde nuevos ángulos sin re-training
- Posible integración con OxiCUDA para aceleración GPU sin CUDA oficial

#### Desventajas

- Requiere dataset de imágenes multi-view para training
- Inference time ~ segundos por frame (lento para real-time)
- Training computacionalmente intensivo

#### Potencial para ByeBut

- **Corto plazo**: Implementar NeRF viewer para renderizar escenas pre-entrenadas
- **Mediano plazo**: NeRF-from-text usando embeddings de prompt como latents
- **Largo plazo**: Integración con BSRE para generar escenas procedurales y convertirlas a NeRF

---

### 2.2 Differentiable Rendering 🌟🌟

**Estado**: Implementaciones Rust/Vulkan disponibles

#### Repositorios Rust

- **oxigaf-render**: Rasterizador diferenciable de 3D Gaussian Splatting usando wgpu compute shaders
  - Forward: project → sort → rasterize (per-tile alpha-blending)
  - Backward: gradient computation through rasterizer
  - Supports FLAME mesh binding for parametric head models
- **Rendervous**: Integración Vulkan ray-tracing + PyTorch (no puro Rust)
- **VkDiffGaussianRasterizer**: Rasterizador diferenciable Vulkan para 3DGS (C++/Vulkan)

#### Ventajas

- Gradient-based optimization para inverse rendering
- Hardware-agnostic (Vulkan/WGPU cross-platform)
- Backward pass para aprendizaje de escenas
- Muy rápido con GPU acceleration

#### Desventajas

- Requiere GPU con Vulkan/WGPU support
- Complejidad de implementación alta
- Modelos pre-entrenados necesarios para results de alta calidad

#### Potencial para ByeBut

- **Innovación única**: Combining BSRE procedural generation + differentiable rendering
- **Corto plazo**: Implementar 3DGS viewer con wgpu-3dgs-core (library Rust listo)
- **Mediano plazo**: Training pipeline para convertir BSRE scenes → 3D Gaussians
- **Largo plazo**: Text-to-3DGS usando gradient-based optimization

---

### 2.3 Implicit Neural Representations (INR) 🌟

**Estado**: Implementaciones Rust parciales vía Candle/Hugging Face

#### Repositorios Rust

- **blazen-3d-core**: Primitivas Candle para 3D reconstruction/generation
  - `triplane`: Triplane feature container + per-point sampling
  - `marching_cubes`: Convierte SDF/occupancy en triangle mesh
  - `gsplat`: Gaussian-splat representation + GsplatRasterizer
  - `image_encoders`: DINOv2 wrapper para image conditioning

#### Implementaciones Python (Referencia)

- **Trans-INR**: Transformers as Meta-Learners for INR (ECCV 2022)
- **SHACIRA**: Scalable Hash-grid Compression for INR (ICCV 2023)

#### Ventajas

- Representación continua y resolution-independent
- Multi-dimensional (image, video, 3D, audio)
- Compression altamente eficiente (hash-grids)
- No requiere dataset masivo para training

#### Desventajas

- Training lento (optimización por SGD/Adam)
- Requiere framework de ML (Candle, tch-rs, or PyTorch bindings)
- Menos maduro que GANs/Diffusion para image generation

#### Potencial para ByeBut

- **Corto plazo**: Usar blazen-3d-core para triplane features + SDF-based rendering
- **Mediano plazo**: Implementar hash-grid compression para representaciones compactas
- **Largo plazo**: INR-based video generation (spatiotemporal super-resolution)

---

### 2.4 Edge AI - Local Diffusion Models 🌟🌟🌟

**Estado**: Implementaciones Rust/C++ GGUF-listas para producción

#### Repositorios

- **SaientAI/saient-quartz**: Runtime Rust puro (no llama.cpp, no ggml, no Candle, no PyTorch)
  - LLM chat inference (GGUF models)
  - Image generation (SD1.5/SDXL) desde cero: CLIP text encoder, UNet, VAE, scheduler
  - Corre en stock Samsung Galaxy S24 Vulkan GPU (proof video disponible)
  - Single binary ~15k lines, mostly `unsafe`-free
  - HTTP API OpenAI-compatible

- **edge-dit.cpp**: Engine C/C++ para Diffusion Transformers (DiT)
  - Basado en ggml, no Python/PyTorch runtime
  - Multi-backend: CUDA, CPU, Vulkan, Metal
  - Soporta: FLUX.1/2, SD3/3.5, Qwen-Image, Wan, MiniMax-H3
  - Text-to-image, image editing, video generation

- **Bonsai Image 4B**: Modelos 1-bit/ternary FLUX.2 Klein 4B
  - Diseñado para phones, laptops, NVIDIA GPUs
  - Apple Silicon, iPhone, NVIDIA GPUs
  - CLI + HTTP API + iPhone app

#### Ventajas

- **Completamente sovereign**: No requiere cloud, no API keys
- **Producción-ready**: Implementaciones probadas en edge devices
- **Multi-platform**: CPU, CUDA, Vulkan, Metal
- **Modelos compactos**: 1-bit/ternary weights reduce VRAM requirement
- **Open source**: Apache 2.0 / MIT licenses

#### Desventajas

- Require descargar modelos pesados (2-18 GB)
- Training de nuevos modelos no trivial (require ML infrastructure)
- Quality ligeramente inferior a modelos de última generación cloud-hosted

#### Potencial para ByeBut 🚀

- **Recomendación principal**: Integrar Quartz (Rust puro) o edge-dit.cpp (C++ bindings)
- **Corto plazo**: SD1.5/SDXL image generation local con Quartz
- **Mediano plazo**: Text-to-video con Wan2.1 T2V (separate binary Quartz Wan)
- **Largo plazo**: Fine-tuning con dataset ByeBut (branding, logos, styles)

---

### 2.5 3D Gaussian Splatting (3DGS) 🌟🌟

**Estado**: Implementaciones Rust WGPU maduras

#### Repositorios Rust

- **KeKsBoTer/web-splat**: 3DGS Renderer en WebGPU/WGPU (309 stars)
  - Fuchsia RadixSort ported a WGPU
  - > 200 FPS on NVIDIA 3090 RTX
  - ~130 FPS on AMD Radeon R9 380 (8 años old)
  - Web demo disponible

- **LioQing/wgpu-3dgs-viewer**: Viewer Rust wgpu con pipeline modular
  - Preprocess: cull off-screen points, indirect draw data
  - Sort and draw: depth sorting, render modes (splat, ellipse, point)
  - Optional: multi-model, selection, lampshade-sort

- **LioQing/wgpu-3dgs-core**: Library backbone para 3DGS
  - PLY/SPZ file parsing
  - GPU buffer management
  - Compute pipeline abstractions

#### Ventajas

- **Extremadamente rápido**: >200 FPS en GPUs modernas
- **Cross-platform**: WGPU (Vulkan, Metal, DirectX, WebGPU)
- **Photorealistic**: High-fidelity rendering de escenas 3D
- **Interactive**: Real-time manipulation y editing

#### Desventajas

- Require dataset de imágenes multi-view para reconstruction
- No es text-to-3D nativo (es reconstruction, no generation)
- File sizes grandes (PLY/SPZ files)

#### Potencial para ByeBut

- **Corto plazo**: Integrar wgpu-3dgs-viewer para visualizar escenas 3D
- **Mediano plazo**: Integrar con oxigaf-render para differentiable 3DGS training
- **Largo plazo**: Text-to-3DGS usando DiT + Gaussian Splatting

---

### 2.6 GANs (Generative Adversarial Networks) 🌟

**Estado**: Implementaciones Rust educacionales, no producción-ready

#### Repositorios Rust

- **vaktibabat/rustgan**: GANs from scratch en Rust (educational)
- **tch-rs/examples/gan**: Relativistic DCGAN usando PyTorch bindings
- **sklears-neural::gan**: Basic GAN implementation

#### Ventajas

- Training rápido comparado con diffusion
- Fácil de implementar en Rust con tch-rs o Candle
- Generación one-shot (no iterative sampling)

#### Desventajas

- Training inestable (mode collapse, vanishing gradients)
- Quality inferior a diffusion models modernos
- No hay implementaciones Rust producción-ready con modelos pre-entrenados

#### Potencial para ByeBut

- **Bajo**: Solo como complemento para tasks específicos (style transfer, image-to-image)
- **No recomendado** como primario technology stack

---

## 3. Comparación de Tecnologías

| Tecnología                   | Calidad               | Velocidad             | Complejidad | Sovereignty | Rust-Ready | Recomendación          |
| ---------------------------- | --------------------- | --------------------- | ----------- | ----------- | ---------- | ---------------------- |
| **BSRE Actual**              | 2/10 (abstract)       | 10/10 (<50ms)         | 3/10        | 10/10       | 10/10      | Mantener como fallback |
| **NeRF**                     | 8/10 (photorealistic) | 4/10 (segundos/frame) | 8/10        | 9/10        | 7/10       | Mediano plazo          |
| **Differentiable Rendering** | 7/10                  | 8/10 (GPU)            | 9/10        | 9/10        | 8/10       | Corto plazo (3DGS)     |
| **INR**                      | 6/10                  | 5/10                  | 7/10        | 9/10        | 6/10       | Mediano plazo          |
| **Edge Diffusion (Quartz)**  | 9/10 (SDXL quality)   | 7/10 (GPU)            | 6/10        | 10/10       | 10/10      | **ALTA PRIORIDAD**     |
| **3DGS**                     | 9/10 (photorealistic) | 10/10 (>200 FPS)      | 6/10        | 9/10        | 9/10       | Corto plazo            |
| **GANs**                     | 5/10                  | 7/10                  | 5/10        | 9/10        | 5/10       | Baja prioridad         |

---

## 4. Roadmap de Implementación

### Fase 1: Quick Wins (Corto Plazo - 1-2 semanas)

#### 1.1 Integrar 3D Gaussian Splatting Viewer

**Objetivo**: Visualizar escenas 3D photorealistic sin dependencias externas

**Implementación**:

- Integrar `wgpu-3dgs-viewer` en rust-media-sidecar
- Endpoint: `GET /api/v1/media/3dgs/viewer` → retorna viewer HTML/JS o render image
- Endpoint: `POST /api/v1/media/3dgs/render` → renderiza frame desde PLY/SPZ
- Storage: Guardar PLY/SPZ files en Supabase Storage

**Beneficios**:

- Photorealistic 3D rendering en tiempo real
- Base para future differentiable rendering
- Incrementa capabilities actuales de BSRE significativamente

**Riesgos**:

- Require GPU con WGPU support
- PLY/SPZ files son grandes (storage cost)

#### 1.2 Optimizar BSRE con SDF-based Rendering Avanzado

**Objetivo**: Mejorar calidad de render procedural actual

**Implementación**:

- Integrar `blazen-3d-core` marching_cubes para convertir SDF → mesh
- Implementar triplane features para representación más rica
- Añadir SDF-based animations (metaballs, morphing shapes)

**Beneficios**:

- Calidad mejorada sin cambiar arquitectura
- Foundation para INR-based approaches
- Zero dependencias externas

**Riesgos**:

- Riesgo bajo (incremental improvement)

---

### Fase 2: Integración de Diffusion Local (Mediano Plazo - 1-2 meses)

#### 2.1 Integrar Quartz Engine (Rust Puro)

**Objetivo**: Image generation SD1.5/SDXL completamente sovereign

**Implementación**:

- Clonar/integrar repo SaientAI/saient-quartz
- Compilar como static library en rust-media-sidecar
- Endpoint: `POST /api/v1/media/generate-image-diffusion`
  - Input: `{ prompt, model: "sd15" | "sdxl", size, seed }`
  - Output: `{ image_url, generation_time_ms }`
- Configurar model download from Hugging Face (on-demand)
- Cachear modelos en `/models/` local directory

**Beneficios**:

- **Photorealistic image generation real**
- Rust puro (no PyTorch, no Python runtime)
- Proven en edge devices (Samsung Galaxy S24)
- HTTP API OpenAI-compatible (easy integration)

**Riesgos**:

- Model size: SD1.5 ~2GB, SDXL ~6GB
- Require GPU con Vulkan/CUDA support
- Initial setup complexity

#### 2.2 Integrar Wan2.1 T2V para Video Generation

**Objetivo**: Text-to-video generation completamente sovereign

**Implementación**:

- Usar separate binary Quartz Wan (Wan2.1 T2V)
- Endpoint: `POST /api/v1/media/generate-video-diffusion`
  - Input: `{ prompt, duration, resolution, fps }`
  - Output: `{ video_url, generation_time_ms }`
- Implementar job queue (async processing):
  - `POST /api/v1/media/generate-video-diffusion` → `{ jobId, status: "processing" }`
  - `GET /api/v1/media/jobs/:id` → `{ status, progress, result }`

**Beneficios**:

- **Text-to-video real** (no FFmpeg procedural frames)
- Quality comparable a cloud-based solutions
- Zero external dependencies

**Riesgos**:

- Wan2.1 model size: 10-20 GB
- Video generation time: minutos por clip
- Require GPU con VRAM substantial

---

### Fase 3: Advanced Neural Rendering (Largo Plazo - 3-6 meses)

#### 3.1 Differentiable 3D Gaussian Splatting

**Objetivo**: Training pipeline para convertir BSRE scenes → 3D Gaussians

**Implementación**:

- Integrar `oxigaf-render` para backward pass
- Implementar training loop:
  - Generate BSRE procedural scene
  - Render multi-view images
  - Optimize 3D Gaussians via differentiable rendering
  - Export optimized PLY/SPZ
- Endpoint: `POST /api/v1/media/bsre-to-3dgs`

**Beneficios**:

- **Innovación única**: BSRE procedural → photorealistic 3DGS
- No requiere datasets externos
- Branding/style control total

**Riesgos**:

- Complejidad alta
- Training time significativo
- Requiere GPU con VRAM grande

#### 3.2 NeRF-from-Text usando BSRE Latents

**Objetivo**: Text-to-NeRF generation usando embeddings como scene latents

**Implementación**:

- Implementar prompt → latent space mapping
- Usar oxicuda-nerf para NeRF rendering
- Integrar con BSRE para inicializar scene geometry
- Endpoint: `POST /api/v1/media/generate-nerf`

**Beneficios**:

- Text-to-3D scenes
- High-quality view synthesis
- Continuously representable scenes

**Riesgos**:

- Complejidad muy alta
- Training computacionalmente intensivo
- Technology menos madura que 3DGS

---

## 5. Arquitectura Propuesta

### 5.1 rust-media-sidecar Enhanced

```
rust-media-sidecar (puerto 8083)
├── BSRE Engine (existente, mejorado)
│   ├── Voronoi, FBM, SDF
│   ├── SDF-based rendering con marching_cubes
│   └── Triplane features
│
├── 3DGS Viewer (nuevo)
│   ├── wgpu-3dgs-core integration
│   ├── PLY/SPZ file parser
│   └── Real-time rendering
│
├── Quartz Engine (nuevo)
│   ├── SD1.5/SDXL image generation
│   ├── Wan2.1 T2V video generation
│   └── Model management (download, cache)
│
├── Differentiable Rendering (futuro)
│   ├── oxigaf-render integration
│   ├── BSRE → 3DGS training pipeline
│   └── NeRF rendering (oxicuda-nerf)
│
└── Storage Integration
    ├── Supabase Storage (PLY/SPZ, models)
    ├── Local cache (/models/, /static/media/)
    └── CDN URL generation
```

### 5.2 API Endpoints

```rust
// Image Generation
POST /api/v1/media/generate-image
  - provider: "bsre" | "quartz-sd15" | "quartz-sdxl"
  - prompt: String
  - quality: "draft" | "standard" | "cinematic"
  - size: { width, height }
  → { image_url, generation_time_ms, provider_used }

// Video Generation
POST /api/v1/media/generate-video
  - provider: "bsre" | "quartz-wan"
  - prompt: String
  - duration: seconds
  - resolution: "480p" | "720p" | "1080p"
  → { jobId, status: "processing" }

GET /api/v1/media/jobs/:id
  → { status, progress, result: { video_url } }

// 3DGS Rendering
POST /api/v1/media/3dgs/render
  - model_url: String (PLY/SPZ from Supabase)
  - camera: { position, target, up }
  → { image_url, render_time_ms }

GET /api/v1/media/3dgs/viewer
  → { viewer_html_url } (Web-based 3DGS viewer)

// BSRE → 3DGS Training (futuro)
POST /api/v1/media/bsre-to-3dgs
  - bsre_config: { style, seed, parameters }
  - training_steps: number
  → { jobId, status: "training" }
```

---

## 6. Recomendaciones Finales

### 6.1 Stack Tecnológico Recomendado

| Componente           | Tecnología                       | Justificación                                |
| -------------------- | -------------------------------- | -------------------------------------------- |
| **Image Generation** | Quartz (Rust puro)               | Sovereign, production-ready, Rust-native     |
| **Video Generation** | Quartz Wan (separate binary)     | Text-to-video real, proven on edge           |
| **3D Rendering**     | wgpu-3dgs-viewer + oxigaf-render | Fastest photorealistic rendering, Rust/WGPU  |
| **Neural Fields**    | oxicuda-nerf (OxiCUDA)           | Pure Rust CUDA, no NVIDIA CUDA dependency    |
| **Procedural Base**  | BSRE mejorado + blazen-3d-core   | Foundation para training pipeline            |
| **Storage**          | Supabase Storage + CDN           | Escalable, ya integrado en proyecto          |
| **ML Framework**     | Candle (Hugging Face)            | Rust-native, lightweight, active development |

### 6.2 Prioridades de Implementación

1. **ALTA PRIORIDAD (Fase 1)**: Integrar 3DGS viewer + optimizar BSRE
2. **ALTA PRIORIDAD (Fase 2)**: Integrar Quartz para SD1.5/SDXL image generation
3. **MEDIA PRIORIDAD (Fase 2)**: Integrar Wan2.1 T2V para video generation
4. **MEDIA PRIORIDAD (Fase 3)**: Differentiable 3DGS training pipeline
5. **BAJA PRIORIDAD (Fase 3)**: NeRF-from-Text

### 6.3 Proof of Concept (POC) Recomendado

**POC 1 (1 semana)**: 3DGS Viewer Integration

- Integrar wgpu-3dgs-viewer en rust-media-sidecar
- Cargar un PLY de ejemplo (e.g., bonsai dataset)
- Exponer endpoint `/api/v1/media/3dgs/render`
- Verificar performance en hardware disponible

**POC 2 (2 semanas)**: Quartz SD1.5 Integration

- Compilar Quartz como static library
- Descargar SD1.5 model (~2GB)
- Implementar endpoint `/api/v1/media/generate-image-diffusion`
- Generar imágenes de prueba desde prompts
- Comparar calidad vs BSRE actual

**POC 3 (3 semanas)**: BSRE → 3DGS Training (simplified)

- Generate BSRE scene (simple sphere/cube)
- Render multi-view images
- Train 3D Gaussians usando existing PyTorch pipeline (temporal)
- Export PLY y renderizar con wgpu-3dgs-viewer
- Evaluar quality y feasibility

---

## 7. Referencias

### Repositorios Clave

- **SaientAI/saient-quartz**: https://github.com/SaientAI/saient-quartz
- **edge-dit.cpp**: https://github.com/THU-MIG/edge-dit.cpp
- **KeKsBoTer/web-splat**: https://github.com/KeKsBoTer/web-splat
- **LioQing/wgpu-3dgs-viewer**: https://github.com/LioQing/wgpu-3dgs-viewer
- **oxigaf-render**: https://docs.rs/oxigaf-render/latest/oxigaf_render/
- **oxicuda-nerf**: https://docs.rs/crate/oxicuda-nerf/latest
- **blazen-3d-core**: https://docs.rs/blazen-3d-core/latest/blazen_3d_core/

### Papers

- NeRF: https://arxiv.org/pdf/2003.08934
- 3D Gaussian Splatting: https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/
- Trans-INR: https://yinboc.github.io/trans-inr/
- SHACIRA: https://github.com/Sharath-girish/Shacira

### Productos Edge AI

- Bonsai Image 4B: https://docs.prismml.com/models/bonsai-image
- Imagine (browser-based): https://joeheyming.github.io/imagine/
- LumaBrowser: https://lumabyte.com/local-image-generation

---

## 8. Conclusión

**La tecnología soberana para generación de imágenes y videos sin dependencias externas existe y es production-ready hoy.**

La mejor estrategia para ByeBut es:

1. **Mantener BSRE como fallback** (extremadamente rápido, 0 costos)
2. **Integrar Quartz para SD1.5/SDXL** (photorealistic image generation, Rust puro)
3. **Integrar wgpu-3dgs-viewer** (photorealistic 3D rendering, >200 FPS)
4. **Desarrollar BSRE → 3DGS pipeline** (innovación única: procedural → photorealistic)
5. **Explorar Wan2.1 T2V** para video generation en el futuro

Este roadmap permite a ByeBut:

- **Ser completamente sovereign** (no OpenAI, no Stable Diffusion cloud APIs)
- **Mantener control total** sobre modelos, branding, styles
- **Escalar sin límites de API** (local inference, no per-image fees)
- **Innovar con tecnología única** (BSRE procedural → photorealistic conversion)

---

**Estado**: Documento v1.0 - Análisis completado
**Siguiente paso**: Implementar POC 1 (3DGS Viewer Integration)

---

## Auditoría de frescura — 2026-12-03 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-11-06
> - Commits del repo en la ventana de auditoría: 403
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-03T21-32-02Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-12-04 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-12-03
> - Commits del repo en la ventana de auditoría: 431
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-04T00-08-09Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-12-08 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 454
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-08T18-46-41Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-12-09 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 426
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-09T00-02-47Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-10 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-12-09
> - Commits del repo en la ventana de auditoría: 456
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-10T00-23-49Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
