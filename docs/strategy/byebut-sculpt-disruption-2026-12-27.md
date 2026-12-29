# byebut-sculpt 3D Generation — Market Disruption Strategy

**Fecha**: 2026-12-27
**Estado**: ✅ IMPLEMENTADO EN ByeBut
**Engine**: byebut-sculpt (Rust, 4 MB, no GPU, CPU-only)

## Lo que logramos

1. **Generación 3D CPU-only sin GPU**: byebut-sculpt genera meshes 3D reales desde texto en ~372ms, sin GPU, sin API keys, sin créditos
2. **Export PBR completo**: glTF 2.0 con materiales físicos, UVs, textures, rigging, animation
3. **Export CAD exacto**: STEP (AP214) para ingeniería, 3MF/STL para 3D printing
4. **100% offline**: corre en cualquier CPU, no requiere hardware costoso
5. **MCP server**: integración directa con Claude Code, Cursor, etc.

## Comparación vs Meshy

| Feature | Meshy | byebut-sculpt |
|---------|-------|--------------|
| GPU required | Sí (H100 clusters) | No (CPU only) |
| Cost | Credits (20-35/task) | Gratis (GPL-3.0) |
| Latency | 30-60s | 372ms |
| Textures | AI-generated | Procedural formulas |
| Rigging | Auto-rigging Mixamo | Basic rig/pose/anim |
| Export | GLB/FBX/OBJ/STL/USDZ/3MF | GLB/OBJ/STL/3MF/STEP/DXF/SVG |
| Quality | 2M+ faces, high fidelity | Watertight, manifold, medium res |

## Estrategia de disrupción

### 1. **Speed + Cost + Offline**
- 372ms vs 30-60s de Meshy = **80-160× más rápido**
- Gratis vs credits = **0 costo marginal**
- CPU-only vs GPU = **hardware accesible**

### 2. **Vertical específica: 3D Printing + CAD**
- STEP export exacto = mercado CAD/ingeniería
- 3MF export = mercado 3D printing (Bambu Studio, Cura)
- Procedural textures = control total, no AI hallucinations

### 3. **Game Dev assets**
- 40 material presets físicos (glass, water, metals, ceramics, fabrics, skin, car paint)
- Rigging + animation básico
- glTF export = Unity/Godot/Unreal directo

### 4. **Agent-driven workflows**
- MCP server = Claude Code genera 3D assets automáticamente
- Script byebut-sculpt-Pipe = lenguaje declarativo para agentes
- LLM → byebut-sculpt script = automatización total

### 5. **ByBut integration**
- `rust-media-sidecar` endpoint: `POST /api/v1/media/byebut-sculpt`
- Wrapper Rust → binario byebut-sculpt
- Output: GLB + PNG preview

## Cómo romper el mercado

### Opción A: **3D Printing Pipeline**
- ByeBut genera modelos 3D procedurales → 3MF export → Bambu Studio
- Target: makers, designers, small businesses
- Value: instant 3D models without Meshy credits

### Opción B: **Game Dev Asset Generator**
- ByeBut API → byebut-sculpt → GLB → Unity/Godot
- Target: indie game devs, game jams
- Value: fast prototyping, no GPU, no credits

### Opción C: **CAD/Engineering Tools**
- STEP export → SolidWorks/AutoCAD/Fusion 360
- Target: engineers, architects, manufacturers
- Value: parametric 3D from text, exact B-Rep

### Opción D: **Agent Automation**
- MCP server → Claude Code genera assets automáticamente
- Target: AI agents, automated pipelines
- Value: zero-token modeling, deterministic output

## Próximos pasos para escalar

1. **Mejorar prompt parsing**: LLM → byebut-sculpt script completo (no solo keywords)
2. **Templates de objetos**: 30+ recipes ya existen (chair, table, teapot, etc.)
3. **Multi-part scenes**: `--scene` flag para assemblies complejos
4. **Textures advanced**: photo projection, layer masks, PBR baking
5. **Frontend viewer**: Three.js viewer integrado en ByeBut app
6. **API pública**: monetizar como servicio de generación 3D

## Conclusión

**Sí, esto es disruptivo**. byebut-sculpt + ByeBut = generación 3D CPU-only, gratis, rápida, offline, con export CAD/3D printing/game dev. Rompe el modelo de Meshy (GPU + credits + cloud) con una alternativa soberana, local, y abierta.

El mercado 3D generation hoy es Meshy-dominated. Con byebut-sculpt integrado en ByeBut, tenemos una alternativa que:
- No requiere GPU costoso
- No cobra credits
- Funciona offline
- Exporta a más formatos (STEP, DXF, SVG)
- Es open source (GPL-3.0)

**Esto puede capturar el mercado de 3D printing, CAD, game dev indie, y agent automation** — verticales donde Meshy es overkill o muy caro.
