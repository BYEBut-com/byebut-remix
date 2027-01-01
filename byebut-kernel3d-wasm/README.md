# byebut-kernel3d-wasm

WebAssembly bindings for byebut-kernel3d — proprietary parametric 3D geometry, integrity, provenance & quoting engine.

**License**: LicenseRef-ByeBut-Commercial (ZERO GPL, ZERO GPU, 100% CPU)

## Build

```bash
cargo build --release --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/byebut_kernel3d_wasm.wasm --out-dir pkg --target web --no-typescript
```

Output: `pkg/byebut_kernel3d_wasm.js` + `pkg/byebut_kernel3d_wasm_bg.wasm`

## Usage in JavaScript

```js
import init, { evaluate_and_export_wasm } from './byebut_kernel3d_wasm.js';

await init();

const req = {
    name: "caja_test",
    primitive: { Box3d: { width: 100.0, depth: 50.0, height: 20.0 } },
    format: "glb",
    strict: true,
    color_rgba: [0.22, 0.74, 0.97, 1.0],
    metallic: 0.1,
    roughness: 0.4
};

const result = evaluate_and_export_wasm(JSON.stringify(req));
const evaluation = JSON.parse(result.evaluation());
const bytes = result.bytes(); // Vec<u8> -> Uint8Array
```

## Demo

Open `pkg/index.html` in a browser to test WASM execution.

## Features

- 8 watertight primitives (Box3d, HollowBox, Cylinder, Cone, Sphere, Torus, Gear, ExtrudedPolygon)
- Export formats: glb, stl, obj, 3mf, dxf, svg
- DFM/printability score (0-100) for FDM, SLA, CNC, Laser
- Manufacturing quote with material pricing (PLA, PETG, ABS, Resin, Melamina, MDF, etc.)
- Cutlist/nesting for standard 2750×1830 mm sheets
- Deterministic geometry SHA-256 for provenance
- Zero GPU, 100% CPU, <10ms latency per evaluation
