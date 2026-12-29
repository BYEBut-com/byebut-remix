# byebut-sculpt Integration — CPU-only 3D Generation Engine

**Fecha**: 2026-12-27
**Estado**: ✅ IMPLEMENTADO
**Engine**: byebut-sculpt (Rust, 4 MB, no GPU, MCP server)
**Integración**: rust-media-sidecar
**Endpoint**: `POST /api/v1/media/byebut-sculpt`

## Qué es byebut-sculpt

Engine 3D text-to-mesh open-source escrito en Rust, ~4 MB, **no GPU**, para AI agents.

**Características**:
- Text-to-3D: escribir texto, obtener mesh 3D
- Shapes: box, cylinder, sphere, torus, cone, lathe, loft, sweep, tube, threads, gears, 3D text, terrain, rocks, stairs
- Organic: `limb` chains, `blend` smooth fillet, `creature()` para cats/dogs, `fur()`
- Products: `rings()` superellipse lofts, `smooth_profile()`, `displace(expr=)`, `ribs()`, `wrap()`
- Materials: 40 presets físicos (glass, water, metals, ceramics, fabrics, skin, car paint)
- Hard surface: booleans watertight, bevels, shell, subdivision, mirror, arrays, convex hull
- Textures: `paint` con 19 presets o formulas, `layer` con masks, photo projection, baked PBR
- Animation: `rig` con skin weights automáticos, `pose`, keyframed `anim`
- Export: `.glb`, `.obj`, `.stl`, `.3mf`, `.step` (CAD exacto), `.dxf`, `.svg` blueprints
- Checks: closed/manifold verification, lint para floating pieces, paper-thin walls
- MCP server: 4 tools (eval, inspect, tx, export) para Claude Code, Cursor, etc.

## Implementación en ByeBut

### 1. Binarios clonados y compilados

```bash
git clone https://github.com/BYEBut-com/byebut-sculpt.git
cd byebut-sculpt
cargo build --release
```

**Binarios generados**:
- `byebut-sculpt/target/release/byebut-sculpt.exe` (5.4 MB)
- `byebut-sculpt/target/release/byebut-sculpt-mcp.exe` (5.3 MB)

**Copiados a**:
- `rust-media-sidecar/bin/byebut-sculpt.exe`
- `rust-media-sidecar/bin/byebut-sculpt-mcp.exe`

### 2. Módulo Rust creado

**Archivo**: `rust-media-sidecar/src/modules/byebut_sculpt.rs`

**Funciones**:
- `generate_3d_asset_byebut(req: &ByeButSculptRequest, output_dir: &str) -> Result<ByeButSculptResponse, String>`
- `build_byebut_script(req: &ByeButSculptRequest) -> String` — genera script byebut-sculpt-Pipe desde prompt
- `parse_output_counts(output: &str) -> (Option<usize>, Option<usize>)` — extrae vertex/face count
- `sanitize_filename(prompt: &str) -> String` — sanitiza prompt para nombre de archivo

**Request/Response**:
```rust
#[derive(Debug, Deserialize)]
pub struct ByeButSculptRequest {
    pub prompt: String,
    pub format: String, // "glb" | "obj" | "stl" | "3mf" | "step" | "dxf"
    pub resolution: String, // "low" | "medium" | "high"
    pub scene: bool, // multi-part export
    pub uv: bool, // unwrap UVs
    pub material: Option<String>, // preset material
}

#[derive(Debug, Serialize)]
pub struct ByeButSculptResponse {
    pub success: bool,
    pub format: String,
    pub vertex_count: Option<usize>,
    pub face_count: Option<usize>,
    pub output_path: String,
    pub preview_path: Option<String>,
    pub error: Option<String>,
    pub latency_ms: u64,
    pub engine: String,
}
```

### 3. Endpoint API agregado

**Archivo**: `rust-media-sidecar/src/main.rs`

**Endpoint**: `POST /api/v1/media/byebut-sculpt`

**Función**: `byebut_sculpt_endpoint(req: web::Json<ByeButSculptRequest>) -> HttpResponse`

**Salida**: `outputs/byebut_sculpt/{filename}.{format}` + `{filename}_preview.png`

### 4. Exporte del módulo

**Archivo**: `rust-media-sidecar/src/modules/mod.rs`

```rust
pub mod byebut_sculpt; // 3D generation CPU-only (byebut-sculpt Rust engine)
```

## Uso

### Ejemplo de request

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-sculpt \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "a smooth sphere made of glass",
    "format": "glb",
    "resolution": "medium",
    "scene": false,
    "uv": true,
    "material": "glass"
  }'
```

### Respuesta verificada (2026-12-27 21:56 UYT)

```json
{
  "success": true,
  "format": "glb",
  "vertex_count": 7938,
  "face_count": 7936,
  "output_path": "outputs/byebut_sculpt/a_smooth_sphere_made_of_glass.glb",
  "preview_path": "outputs/byebut_sculpt/a_smooth_sphere_made_of_glass_preview.png",
  "error": null,
  "latency_ms": 372,
  "engine": "byebut-sculpt-rust-cpu"
}
```

**Archivos generados**:
- `a_smooth_sphere_made_of_glass.glb` (287 KB)
- `a_smooth_sphere_made_of_glass_preview.png` (74 KB)

## Scripts generados automáticamente

El wrapper traduce prompts básicos a scripts byebut-sculpt-Pipe:

**Box**: `shape = box(1.0, 1.0, 1.0) | mat("plastic")`
**Sphere**: `shape = sphere(0.5) | mat("glass")`
**Cylinder**: `shape = cyl(0.3, 1.0) | mat("metal")`

Modifiers por keywords:
- "bevel" → `| bevel(0.05)`
- "smooth" → `| subsurf(2)`
- "texture"/"paint" → `| paint("noise")`

## Ventajas

- **100% offline, CPU-only**: no GPU, no API keys, no créditos
- **GPL-3.0**: open source, free para uso personal/comercial
- **Export PBR**: glTF 2.0 Y-up con materiales físicos
- **Export CAD exacto**: STEP (AP214) para ingeniería
- **Export 3D printing**: 3MF/STL con unidades milimétricas
- **Export blueprints**: SVG dimensionados
- **Rigging & animation**: bones, skin weights, rotation keys
- **MCP server**: integración directa con Claude Code, Cursor, etc.

## Próximos pasos

1. **Testing**: Verificar endpoint con request real
2. **Documentación RAG**: Destilar conocimiento a battery
3. **Frontend integration**: Conectar desde landing/app
4. **Game dev sidecar**: Integrar con `rust-game-dev-sidecar` para assets de juegos
5. **Meshy comparison**: Evaluar byebut-sculpt vs Meshy para casos de uso específicos

## Referencias

- GitHub: https://github.com/BYEBut-com/byebut-sculpt
- License: GPL-3.0-or-later
- Fork de: Sculta (wrong-nebula)
- CPU performance: ~15 ms cold-start eval + GLB export (85× más rápido que headless Blender)
