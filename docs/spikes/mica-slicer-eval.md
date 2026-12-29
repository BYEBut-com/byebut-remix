# Spike: mica-slicer Evaluación
**Fecha**: 2026-12-29  
**Propósito**: Evaluar si `mica-slicer` es viable como backend de slicing para ByeBut Agent (T1 del roadmap).

---

## Resultado del Clone

```bash
cd byebut-sculpt
git clone --depth 1 https://github.com/steenfeldt/mica-slicer.git spikes/mica-slicer-eval
```

- Tamaño: ~1059 archivos, workspace Rust multi-crate
- Licencia: **AGPL-3.0-only** (más restrictiva que GPL-3.0 de byebut-sculpt)
- Estado: Alpha (pre-release), testeado contra PrusaSlicer/OrcaSlicer

---

## Arquitectura de mica-slicer

| Crate | Propósito |
|-------|-----------|
| `mica-core` | Engine: mesh loading/repair, slicing, regions, walls, infill, supports, seams, toolpaths, 3MF projects |
| `mica-gcode` | Output: text G-code (Marlin 2/Klipper), Prusa binary G-code, thumbnails, time estimates, validation |
| `mica-profiles` | Profiles: PrusaSlicer INI bundles, OrcaSlicer JSON vendors, inheritance, user profiles |
| `mica-cli` | CLI: `mica slice`, `mica calibrate`, `mica validate`, `mica profiles`, `mica print`, **MCP server** |
| `mica-gui` | Desktop app (no relevante para backend) |
| `mica-printhost` | Printer connections (PrusaLink, Prusa Connect, Moonraker) |
| `mica-template` | G-code template language (custom G-code) |
| `clipper2`, `boostvoronoi` | Vendored polygon clipping / Voronoi libs |

---

## API CLI (Relevante para ByeBut)

```bash
mica slice model.stl                                   # Default: Prusa CORE One, 0.20mm SPEED, Prusament PLA
mica slice model.stl --printer 'Original Prusa XL - 5T Input Shaper 0.4 nozzle' \
  --print '0.20mm SPEED @XLIS 0.4' --filament 'Prusament PLA @XLIS'
mica slice project.3mf                                 # Slices with project's own settings
mica slice model.stl --vendor Snapmaker --printer 'Snapmaker U1 (0.4 nozzle)'
```

Soporta:
- STL y 3MF (modelos y proyectos PrusaSlicer/OrcaSlicer)
- Perfiles de OrcaSlicer (Snapmaker, RatRig, Bambu Lab, Creality, Voron, Elegoo, Anycubic, QIDI, Sovol)
- Perfiles de Prusa (descargados on-demand, verificados por SHA-256)
- Fallback a PrusaSlicer/OrcaSlicer instalado si faltan perfiles

No soporta aún:
- Absolute extrusion (M82) — requiere "Use relative E distances"
- MMU (single-extruder multi-material)
- Post-processing scripts
- G-code flavors no-Marlin/Klipper

---

## Licencia: AGPL-3.0 vs GPL-3.0

| Proyecto | Licencia |
|----------|----------|
| byebut-sculpt | GPL-3.0 |
| mica-slicer | AGPL-3.0-only |

**Implicación**: AGPL-3.0 requiere que cualquier software que deriva (linkea, modifica, o incorpora código de mica-slicer) también sea AGPL-3.0. Sin embargo, **invocar mica-slicer como subprocess CLI** no constituye derivado, por lo que byebut-sculpt puede seguir siendo GPL-3.0.

---

## Opciones de Integración

### Opción A: Subprocess CLI (Recomendada)
- ByeBut/byebut-sculpt invoca `mica slice model.stl` como proceso separado
- Captura stdout G-code o escribe a archivo temporal
- Ventajas:
  - Sin contagio de licencia AGPL
  - Implementación simple (wrapper subprocess)
  - mica-slicer ya tiene CLI bien diseñada
- Desventajas:
  - Overhead de proceso nuevo por slice
  - Dependencia externa (binario `mica` debe estar instalado o bundleado)

### Opción B: Crate Dependency (No recomendada)
- Agregar `mica-core` como dependency en `byebut-sculpt-server`
- Ventajas:
  - Integración tight, sin overhead de proceso
- Desventajas:
  - **Contagio de licencia AGPL** → byebut-sculpt tendría que relicenciarse a AGPL-3.0
  - Complejidad de integración (workspace vs workspace, resolver conflicts)
  - mica-slicer es workspace de 11 crates, no una lib simple

---

## MCP Server (Bonus)

`mica-cli` incluye un **MCP server**. Si mica-slicer se ejecuta como MCP, ByeBut podría conectar via MCP directamente sin subprocess wrapper. Esto requiere más investigación (endpoint, schema).

---

## Conclusión del Spike

**Opción A (subprocess CLI) es viable y recomendada**:

1. mica-slicer produce G-code byte-for-byte idéntico a PrusaSlicer/OrcaSlicer (probado en impresoras reales)
2. CLI `mica slice` acepta STL/3MF y args `--printer`, `--print`, `--filament`
3. Integración en ByeBut:
   - Endpoint `/v1/print/slice` → recibe GLB/3MF base64 o URL
   - Convierte a STL (byebut-sculpt ya exporta STL)
   - Ejecuta `mica slice model.stl --printer X --print Y --filament Z`
   - Devuelve G-code stdout o archivo
4. Licencia: subprocess no contagia AGPL, byebut-sculpt sigue GPL-3.0

**Próximo paso (T1.2)**: Implementar endpoint `/v1/print/slice` en `byebut-sculpt-server` con wrapper subprocess a `mica`.

---

## Depende de

- Binario `mica` instalado en PATH o bundleado en byebut-sculpt release
- Perfiles de impresora (OrcaSlicer/Prusa) disponibles (mica los descarga on-demand)
- Impresora física de prueba para validar G-code generado

---

## Referencias

- mica-slicer repo: https://github.com/steenfeldt/mica-slicer
- Docs: `spikes/mica-slicer-eval/README.md`, `ROADMAP.md`
- Licencia: `spikes/mica-slicer-eval/LICENSE` (AGPL-3.0-only)
