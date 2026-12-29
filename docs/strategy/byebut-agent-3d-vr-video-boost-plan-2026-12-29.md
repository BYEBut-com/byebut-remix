# ByeBut Agent 3D + VR + Video — Plan de Potenciamiento
**Fecha**: 2026-12-29  
**Contexto**: ByeBut Agent dashboard live en :8888 (UI estilo Meshy). byebut-sculpt motor procedural Rust ya integrado (FEM, sheet-metal, print queue, UE addon phase 1a).

---

## Evidencia Recolectada (GitHub Scrapeo)

### 3D Printing / Slicers (Rust)
| Repo | Stars | Descripción | Relevancia |
|------|-------|-------------|------------|
| bettycosta/superslicer | 687 | Slicer para resina con generación de soportes | Slicer resina |
| GladiusSlicer/GladiusSlicer | 77 | Slicer moderno adaptable | Slicer FDM |
| steenfeldt/mica-slicer | 11 | Slicer nativo Rust multiplataforma | Slicer Rust puro |
| arximus88/slicenv | 8 | Frontend GPUI para OrcaSlicer/Bambu | UI slicer |

### CAD Paramétrico
| Repo | Stars | Descripción | Relevancia |
|------|-------|-------------|------------|
| Paraxdev/FundaCAD | — | CAD paramétrico free/open-source, export STEP/STL/3MF | Alternativa a byebut-sculpt para workflow CAD |

### USD / OpenUSD (Pixar)
| Repo | Stars | Descripción | Relevancia |
|------|-------|-------------|------------|
| vfx-rs/usd-bind | 51 | Bindings Rust para USD Pixar | Export .usda |
| CAD97/usdr | 5 | Implementación USD Rust pura | Core USD |
| OxideAV/oxideav-usdz | 2 | Reader USDZ pure Rust | Import mobile |

### Video Processing
| Repo | Stars | Descripción | Relevancia |
|------|-------|-------------|------------|
| Eventual-Inc/Daft | 5917 | Data engine AI multimodal (imágenes, audio, video) | Video AI pipeline |
| cerul-ai/cerul | 167 | Video processing core + CLI, search/annotate local videos | Video search CLI |
| WasmEdge/mediapipe-rs | 258 | Google MediaPipe AI Rust (image recognition) | Computer vision |

### Virtual Reality
| Repo | Stars | Descripción | Relevancia |
|------|-------|-------------|------------|
| NuiLab/code-vr | 154 | Programar y explorar apps VR en Rust | VR development |
| ShayBox/Lighthouse | 77 | Power management basestation VR | Hardware VR |

---

## Estado Actual de byebut-sculpt

- ✅ **Core**: motor procedural Rust (~5 MB), text-to-3D, watertight meshes
- ✅ **FEM**: `byebut-sculpt-fem` — análisis estructural estático (von Mises, SF, displacement)
- ✅ **Sheet-metal**: `byebut-sculpt-sheet` — bend allowance, unfold DXF, fold STEP/GLB
- ✅ **Print**: `byebut-sculpt-print` — DFM audit, printer profiles, 3MF/STEP export, queue LAN
- ✅ **UE**: `byebut-sculpt-ue` phase 1a — units, pivot, naming (opt-in)
- ✅ **Server**: `byebut-sculpt-server` — HTTP/1.1 zero-dep, `/v1/eval`, `/v1/print/jobs`
- ✅ **ByeBut integration**: endpoints media-sidecar (`/api/v1/media/byebut-fem/*`, `/api/v1/media/byebut-sheet/*`)
- ✅ **Dashboard**: ByeBut Agent en :8888 (UI estilo Meshy, sidebar nav, generator, skills cards)

---

## Roadmap Priorizado (4 Capas)

### LAYER 1: Slicer Real + Impresión Física (T1)
**Objetivo**: ByeBut Agent pueda enviar jobs a impresoras físicas via LAN, no solo encolarlos teóricamente.

| Paso | Acción | Integración | Complejidad |
|------|--------|-------------|-------------|
| 1.1 | Evaluar `mica-slicer` (Rust puro) vs wrapper CLI a OrcaSlicer/Bambu | Portar `mica-slicer` como crate `byebut-sculpt-slicer` o bridge subprocess | Media |
| 1.2 | Agregar endpoint `/v1/print/slice` → recibe GLB/3MF, devuelve G-code | `byebut-sculpt-server` + slicer backend | Media |
| 1.3 | LAN printer discovery (mDNS/Bonjour) → detectar Bambu/Prusa/Creality en red | Crate `mdns-sd` o `libpnet` | Media |
| 1.4 | Integrar `byebut-sculpt-print` queue con dispatch real (HTTP POST a printer API) | Update `printq.rs` con `dispatch()` que llama a printer | Alta |
| 1.5 | UI ByeBut Agent: botón "Imprimir" con printer selector + progress bar | `index.html` → nuevo panel de impresión | Baja |

**Criterio de done**: un modelo generado en ByeBut Agent puede ser sliceado y enviado a una impresora Bambu/Prusa en la misma LAN con un solo clic.

---

### LAYER 2: USD / OpenUSD Export (T2)
**Objetivo**: Exportar a Pixar USD para pipelines VFX/games/UE (interoperabilidad industria).

| Paso | Acción | Integración | Complejidad |
|------|--------|-------------|-------------|
| 2.1 | Evaluar `vfx-rs/usd-bind` vs `CAD97/usdr` (Rust puro) | Si `usd-bind` tiene bindings completos, usarlo; si no, evaluar FFI a C++ USD | Alta |
| 2.2 | Agregar crate `byebut-sculpt-usd` con `export_usda(scene: &Scene) -> Result<String>` | Depende de capa USD elegida | Alta |
| 2.3 | Mapear entities byebut-sculpt → USD prims (Xform, Mesh, Material) | Conversión de datos | Media |
| 2.4 | Endpoint `/v1/export/usda` + `format: "usda"` en `/v1/eval` | `byebut-sculpt-server` | Baja |
| 2.5 | UI ByeBut Agent: botón "Export USD" en panel de export | `index.html` | Baja |

**Criterio de done**: un modelo generado en ByeBut Agent puede exportarse a `.usda` y abrirse en Maya/Houdini/UE.

---

### LAYER 3: Video Processing / Post-procesado (T3)
**Objetivo**: ByeBut Agent pueda generar renderings video-level (timelapse, turntable, post-procesado).

| Paso | Acción | Integración | Complejidad |
|------|--------|-------------|-------------|
| 3.1 | Evaluar `cerul-ai/cerul` (CLI video search) para indexar renders | Sidecar `rust-media-sidecar` → wrapper subprocess | Baja |
| 3.2 | Agregar endpoint `/api/v1/media/video/index` → escanea carpeta de renders | `rust-media-sidecar` | Baja |
| 3.3 | Turntable generator: rotar cámara en N frames → secuencia PNG → FFmpeg MP4 | `byebut-sculpt-server` + `ffmpeg` subprocess | Media |
| 3.4 | UI ByeBut Agent: panel "Video" con render turntable + timeline | `index.html` | Media |
| 3.5 | (Opcional) integrar `Eventual-Inc/Daft` para AI video enhancement (upscale, denoise) | Sidecar separado o MCP | Muy alta |

**Criterio de done**: ByeBut Agent puede generar un turntable video (360°) de cualquier modelo en 30s.

---

### LAYER 4: VR Preview (T4)
**Objetivo**: ByeBut Agent pueda previsualizar modelos en VR (WebXR o desktop VR).

| Paso | Acción | Integración | Complejidad |
|------|--------|-------------|-------------|
| 4.1 | Agregar visor WebXR al dashboard (usar three.js + model-viewer WebXR) | `index.html` → `<model-viewer webxr>` | Baja |
| 4.2 | UI toggle "VR Mode" → entra a modo XR (HMD support) | JS en dashboard | Baja |
| 4.3 | (Opcional) backend VR streaming vía `NuiLab/code-vr` patterns | Separado, no crítico | Alta |
| 4.4 | Spatial audio en VR (posicional 3D) | Web Audio API | Media |

**Criterio de done**: ByeBut Agent puede entrar a modo VR con un headset y orbitar modelos 3D en espacio real.

---

## Priorización por Valor / Esfuerzo

| Layer | Valor Negocio | Esfuerzo | Prioridad |
|-------|---------------|----------|-----------|
| T1 (Slicer Real) | Altísimo (impresión física es core del producto) | Media-Alta | **P0** |
| T2 (USD Export) | Alto (interoperabilidad VFX/games) | Alta | P1 |
| T3 (Video) | Medio (showcase/marketing) | Media | P2 |
| T4 (VR) | Bajo-Medio (nice-to-have) | Baja-Media | P3 |

---

## Próximos Pasos Inmediatos (Esta Sesión)

1. **Spike T1.1**: Clonar y compilar `mica-slicer` → evaluar API de slicing
2. **Diseño de bridge**: ¿portar como crate Rust o usar subprocess CLI?
3. **Smoke test**: Given un GLB de prueba, ¿puede `mica-slicer` generar G-code sin crash?
4. **Decisión**: Si `mica-slicer` es viable, commitear spike a `docs/spikes/mica-slicer-eval.md`

Si el spike es positivo, la siguiente sesión es **implementación T1.2** (endpoint `/v1/print/slice`).

---

## Depende de

- `byebut-sculpt-server` healthy en :8099 ✅
- `rust-media-sidecar` healthy en :8083 ✅
- ByeBut Agent dashboard en :8888 ✅
- Impresora física de prueba (Bambu/Prusa) en LAN ❌ (pendiente adquisición del usuario)

---

## Notas

- La evidencia de GitHub muestra que el ecosistema Rust 3D/slicer está emergiendo pero aún es joven (proyectos <1k stars). `byebut-sculpt` ya está bien posicionado como motor procedural.
- Para USD, la dependencia C++ de Pixar puede ser heavy; `CAD97/usdr` (Rust puro) es prometedor pero aún early.
- Video processing via `cerul` es low-hanging fruit para indexación de renders.
- VR via WebXR es trivial de agregar al dashboard actual (solo HTML/JS).
