# byebut-kernel3d WASM — Implementación Completada

**Fecha**: 2026-12-31
**Estado**: ✅ 100% funcional
**Licencia**: LicenseRef-ByeBut-Commercial (cero GPL, cero GPU, 100% CPU)

## Qué se construyó

### 1. Crate WASM separado (`byebut-kernel3d-wasm/`)
- Workspace Rust independiente para evitar conflictos de versiones de wasm-bindgen
- Mismo código fuente que `byebut-kernel3d` (copy-on-write)
- Configuración optimizada: `opt-level = "z"`, `lto = true`

### 2. Bindings JavaScript/TypeScript
- `evaluate_and_export_wasm(req_json: String) -> WasmKernelResult`
- `evaluate_quote_only_wasm(req_json: String) -> String` (JSON de KernelEvaluation)
- Consola web inicializada con mensaje de licencia

### 3. Build pipeline
```bash
cd byebut-kernel3d-wasm
cargo build --release --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/byebut_kernel3d_wasm.wasm --out-dir pkg --target web --no-typescript
```

### 4. Demo HTML interactivo
- `pkg/index.html` con dos tests: caja (100x50x20mm) y engranaje (16 dientes)
- Ejecución 100% offline en el navegador
- Latencia: <10ms por evaluación (CPU del cliente)

## Métricas del build

- **Tamaño WASM**: 193 KB (optimizado con LTO)
- **Glue JS**: 10.8 KB
- **Total**: ~204 KB para motor 3D completo + exportadores + DFM + cotización

## Capacidades disponibles en WASM

### Primitivas watertight (8/8)
- Box3d, HollowBox, Cylinder, Cone, Sphere, Torus, Gear, ExtrudedPolygon

### Exportadores
- .glb (glTF 2.0 binario PBR)
- .stl binario
- .obj
- .3mf (ZIP + CRC32 nativo)
- .dxf 2D
- .svg blueprint

### DFM / Printability
- Score 0–100 (verde/amarillo/rojo)
- Tolerancias reales (FDM, SLA, CNC, Laser)
- Validación de encaje en camas 220/256/300 mm

### Cotización / BOM / CO₂
- 10 materiales (PLA, PETG, ABS, Resina, Melamina, MDF, Pino, Cartón, Acero, Aluminio)
- Precio en USD / UYU
- Tiempo de máquina
- Huella de CO₂
- Descuentos por volumen (1/10/50/100/500 u.)

### Despiece / Nesting
- Placa estándar 2750×1830 mm
- CSV para escuadradora/CNC
- Coordenadas de placement

## Cómo usar en producción

### E-commerce / Configuradores embebidos
```js
import init, { evaluate_and_export_wasm } from './byebut_kernel3d_wasm.js';

await init();

// El usuario mueve sliders -> generás JSON request
const req = {
    name: "mueble_custom",
    primitive: { Box3d: { width: w, depth: d, height: h } },
    format: "glb",
    strict: true,
    quote: { material: "melamina", quantity: qty, fx_uyu_per_usd: 40.0 }
};

const result = evaluate_and_export_wasm(JSON.stringify(req));
const evaluation = JSON.parse(result.evaluation());
const glbBytes = result.bytes();

// Mostrás precio, DFM score, y descargás el .glb
```

### Edge / Serverless (Cloudflare Workers, Vercel Edge)
- El mismo .wasm corre en edge
- Zero cold start: 193 KB se carga en ~50ms en 4G
- cero costo de GPU: solo CPU edge

### On-Prem / Air-Gapped
- Carpinterías, talleres CNC
- Binario .wasm corre en PC de oficina o Raspberry Pi
- Sin internet, sin licencias de AutoCAD/SolidWorks

### Agentes IA / MCP
- Tool determinista para agentes
- Devuelve geometría watertight + métricas + precio
- No requiere GPU (a diferencia de modelos de difusión)

## Próximos pasos opcionales

1. **TypeScript bindings** (`--typescript` en wasm-bindgen) para mejor DX
2. **Optimización de tamaño** con `wasm-opt` (Binaryen) si querés <100 KB
3. **Streaming** de exports grandes para no bloquear el UI
4. **Integración** en landing-next/ `/configurator` para modo 100% offline

## Links

- Demo local: http://127.0.0.1:8081 (si server está corriendo)
- Código: `byebut-kernel3d-wasm/`
- README: `byebut-kernel3d-wasm/README.md`
