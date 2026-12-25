# Media Innovation & GitHub Scraping Report — 2026-12-25

**Objetivo**: Mapear proyectos open-source de vanguardia en GitHub para potenciar las 16 capacidades de `rust-media-sidecar` y `MediaStudioPanel`.

## Hallazgos clave en GitHub

| Capacidad | Repositorio / Proyecto | Innovación / Ventaja para ByeBut |
|---|---|---|
| **3D Generation** | `DreamTechAI/Direct3D` (`Direct3D-S2`, `Direct3D-V3`) | Spatial Sparse Attention (SSA) para generación 3D nativa en hardware estándar; exportación directa a `.gltf`/`.glb`. |
| **3D Compositional** | `wgsxm/PartCrafter` (NeurIPS 2025) | Generación multi-parte desde una sola imagen RGB en un solo paso. |
| **Super-Resolution** | `xinntao/Real-ESRGAN-ncnn-vulkan` | Port Vulkan multiplataforma (sin CUDA obligatorio) ideal para invocar como subproceso desde Rust. |
| **Background Swap** | `danielgatis/rembg` | Segmentación U2-Net/IS-Net lista para CLI/ONNX sin GPU pesada. |
| **Music Generation** | `facebookresearch/audiocraft` (MusicGen) | Generación audio condicionada por texto/melodía. |
| **TTS** | `coqui-ai/TTS` | Síntesis multilingüe y clonación de voz local. |
| **IC-Light & OutfitAnyone** | Pipelines ComfyUI / ControlNet | Relighting implícito y try-on sobre modelos de difusión cuando se habilite GPU worker. |

## Estado de runtime verificado
- `http://127.0.0.1:8083/health` → `{"status":"healthy","service":"rust-media-sidecar","version":"0.1.0"}`
- Para activar los 5 endpoints nuevos en el proceso vivo de `:8083`, ejecutar rebuild/restart del sidecar (`cargo build --release --manifest-path rust-media-sidecar/Cargo.toml` o `scripts/setup/rebuild-sidecar.mjs`).
