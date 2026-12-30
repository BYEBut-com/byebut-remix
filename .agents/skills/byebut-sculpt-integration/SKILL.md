---
name: byebut-sculpt Integration
description: Headless 3D CAD modeling engine for AI agents — evaluates declarative Pipe language into strict watertight polyhedral geometry in 5-17ms
version: 1.0.0
agents: [AssetGeneratorAgent, CodeGenerationAgent, PluginBuilderAgent]
last_verified: 2026-12-28
primary_agent: AssetGeneratorAgent
inclusion: auto
---

# byebut-sculpt Integration Skill

**byebut-sculpt** is a lightweight pure-Rust headless 3D modeling engine (~1.7 MB native / ~0.8 MB WASM) built for AI agents. It evaluates a compact declarative pipe language (`byebut-sculpt-Pipe`) into strict, watertight polyhedral solid geometry in ~5–17 ms with zero GPU required.

## Quick Start

### CLI Interface (single-shot evaluation)

```bash
# Display core language reference (~485 tokens)
byebut-sculpt spec

# Display advanced topics
byebut-sculpt spec --topic deform       # deform | curves | uv | remesh | scene
byebut-sculpt spec --gbnf               # GBNF grammar for constrained decoding

# Lint a script (deterministic Layer A lint + contact graph)
byebut-sculpt lint --json script.vzs

# Evaluate & export with optional rendering
byebut-sculpt eval --strict --critique --scene \
  --unit mm \
  --out scene.glb \
  --render preview.png \
  --view iso \
  < script.vzs

# Paint/texture existing model
byebut-sculpt paint model.glb paint.vzs --out painted.glb --render preview.png --view iso
```

## API Endpoints (if byebut-sculpt-server is running)

```bash
# POST /eval — transactional execution
curl -X POST http://localhost:8099/eval \
  -H "Content-Type: application/json" \
  -d '{
    "script": "cube(1) | at=(0,0,0)",
    "unit": "mm",
    "strict": true,
    "export": {"path": "output.glb", "scene": true}
  }'

# POST /inspect — read scene invariants without mutation
curl -X POST http://localhost:8099/inspect \
  -H "Content-Type: application/json" \
  -d '{"topic": "deform"}'

# POST /tx — transactional control (checkpoint/rollback/undo/reset)
curl -X POST http://localhost:8099/tx \
  -H "Content-Type: application/json" \
  -d '{"action": "checkpoint", "tag": "before_risky_edit"}'
```

## Language Quick Reference

### Primitives
- `cube(size)` — axis-aligned cube, center origin
- `sphere(radius, segs=48)` — UV sphere
- `cylinder(radius, height, segs=48)` — infinite Z axis
- `cone(r_base, r_tip, height)` — cone or wedge
- `torus(r_major, r_minor, segs=48)` — donut
- `limb([(x,y,z,r), ...], k=0.1)` — metaball tube (organic curve)
- `gear(teeth=24, module=1.0, height=0.5, pressure_angle=20, bore=0, helix=0)` — involute gear (aliases: `z`/`n` for `teeth`, `m` for `module`, `h` for `height`, `pa` for `pressure_angle`, `bore_r` for `bore`)
- `thread(pitch=1.0, turns=5, profile="metric")` — metric or acme thread
- `box(dx, dy, dz)` — axis-aligned box (shorthand for `cube`)
- `polygon([(x,y), ...], thickness, height=0)` — 2D polygon extrusion
- `text3d("TEXT", height=0.3, depth=0.08)` — watertight 3D text

### Operations & Modifiers
- `at=(x, y, z)` — translate to position
- `rot=(rx, ry, rz)` — rotate by Euler angles (radians)
- `scale=(sx, sy, sz)` — non-uniform scale
- `add(other)` — boolean union
- `sub(other)` — boolean difference
- `cut(other)` — symmetric difference
- `blend(other, k=0.1, res=24)` — smooth blend/fillet
- `hollow(thickness, open_top=false)` — shell
- `fillet(r, edges=[...])` — round edges
- `chamfer(size)` — 45° edge bevel
- `solidify(offset, open_top=false)` — shell from offset
- `deform("bend"|"twist"|"taper"|"lattice", ...)` — advanced deformation

### Materials & Export
- `mat("name", color=(r,g,b[,a]), metallic=0.0, roughness=0.5, alpha=1.0, emissive=, ior=1.5)` — material definition
- `color(r, g, b, [a])` — set sRGB color (0..1 normalized)
- `export({path: "out.glb", scene: true})` — export all named parts
- `del("name")` — remove a named part

### Advanced: Parametric & Reuse
```byebut-sculpt
# Define reusable macro
def gear_stack(count, pitch_dia, spacing) =
  [gear(teeth=24, pitch_diameter=pitch_dia) | at=(0, 0, i*spacing) for i in range(count)]

# Use it
stacked = gear_stack(3, 1.0, 0.5)
```

## Best Practices

1. **Batch operations** — Define the entire part or assembly in 1–2 `eval` calls; reuse geometry with `def name(...) = expr` macros and comprehensions.
2. **Set units upfront** — `units("mm")` or `byebut-sculpt eval --unit mm` so exports open at the right size.
3. **Use `strict: true`** (default) — Auto-rolls back on any error or non-manifold result (`WT!=ok`, `NM>0`).
4. **Minimize temporary parts** — Prefix temporary cutters with `_` (e.g., `_tmp = ...`) so they stay local.
5. **Export with `--scene` or `scene: true`** for multi-part assemblies — never boolean-merge just to preview.
6. **Clean up** — Remove unwanted parts with `del("name")` before export.

## Supported Export Formats

- `.glb` (glTF binary with materials) — **recommended for web/game engines**
- `.blend` (Blender native) — full scene with materials & layers
- `.obj` (Wavefront OBJ) — static geometry, no materials
- `.3mf` (3D Manufacturing Format) — precise CAD exchange
- `.stl` (Stereolithography) — triangles only, no materials/colors
- `.step` (STEP/IGES) — precise CAD/CNC
- `.png` (preview rendering) — orthographic or perspective
- `.svg` (blueprint/drawing) — 2D cross-section or unfolded net

## References

- **byebut-sculpt Repo:** https://github.com/BYEBut-com/byebut-sculpt
- **Language Spec:** `byebut-sculpt spec` or see `SKILL.md` section 3
- **Examples:** `byebut-sculpt/examples/`
- **Goal Planner Guide:** `byebut-sculpt/examples/goal-planner/README.md` (cross-engine workflows)

## Integration Notes

- **MCP Server:** Configure in `mcp-config.json` with `@byebut/sculpt-mcp` (4 tools, ~900 `o200k` tokens).
- **CLI Binary:** Use `byebut-sculpt` directly for single-shot Unix pipes (batch operations).
- **API Server:** Optional `byebut-sculpt-server` on `:8099` for stateful interactive modeling.
- **Asset Pipeline:** Integrate with `AssetGeneratorAgent` for game assets, 3D UI components, or mechanical CAD.
