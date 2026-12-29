# byebut-sculpt Motor de Generación 3D — Documentación de API

## Visión General

**byebut-sculpt** es un motor de generación 3D completamente procedural integrado en `rust-media-sidecar` que permite generar assets 3D complejos desde parámetros estructurados, sin IA, sin GPU, optimizado para ejecución en CPU.

Comprende **4 módulos Rust** + **1 compositor de escenas** implementados end-to-end:

1. **byebut-templates** — Motor de templates paramétricos (50+ formas)
2. **byebut-textures** — Sintetizador de texturas procedurales PBR (30+ presets)
3. **byebut-scene** — Compositor de escenas multi-parte
4. **byebut-cad** — Motor CAD paramétrico con export STEP
5. **byebut-fem** — Análisis estructural FEM estático (port de `sculta-fem` upstream)
6. **byebut-sheet** — Chapas: cálculo de doblez, flat-pattern DXF, fold STEP (port de `sculta-sheet` upstream)

---

## 1. API de Templates Paramétricos

**Endpoint**: `POST /api/v1/media/byebut-templates`

### Request

```json
{
  "template_type": "chair|table|lamp|sphere|box|cylinder|...",
  "dimensions": {
    "width": 50.0,
    "depth": 50.0,
    "height": 80.0,
    "radius": null,
    "diameter": null,
    "thickness": null
  },
  "material": "wood|metal|glass|plastic|ceramic|fabric|leather|stone|concrete",
  "modifiers": {
    "smooth": true,
    "bevel": false,
    "texture": "smooth|rough|bumpy|wood_grain|marble",
    "color": "#FF0000",
    "roughness": 0.3,
    "metallic": 0.0
  }
}
```

### Response

```json
{
  "template_type": "chair",
  "byebut_script": "shape = box(...) | mat(...) | ...",
  "dimensions": { "width": 50.0, ... },
  "material": "wood",
  "vertex_estimate": 500,
  "face_estimate": 1000
}
```

### Ejemplos de Uso

#### Silla de Madera 50cm Ancho

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-templates \
  -H "Content-Type: application/json" \
  -d '{
    "template_type": "chair",
    "dimensions": {
      "width": 50.0,
      "depth": 50.0,
      "height": 80.0
    },
    "material": "wood"
  }'
```

#### Mesa de Metal Grande

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-templates \
  -d '{
    "template_type": "table",
    "dimensions": {
      "width": 120.0,
      "depth": 80.0,
      "height": 75.0
    },
    "material": "metal",
    "modifiers": {
      "bevel": true,
      "smooth": true
    }
  }'
```

### 50+ Templates Soportados

**Muebles**: silla, mesa, lámpara, estante, cama, sofá
**Primitivas**: esfera, caja, cilindro, botella, taza, plato, bowl
**Accesorios de Mesa**: cuchillo, tenedor, cuchara, libro, lápiz
**Electrónica**: teléfono, laptop, cámara, reloj
**Joyería**: anillo, collar, pulsera, corona
**Armas**: espada, escudo, casco, armadura
**Arquitectura**: puerta, ventana, escalera, columna, arco
**Mecánica**: engranaje, caño, tanque
**Vehículos**: automóvil, aeronave, barco
**Edificios**: edificio, habitación, mueble, herramienta, instrumento

---

## 2. API de Texturas Procedurales

**Endpoint**: `POST /api/v1/media/byebut-textures`

### Request

```json
{
  "preset": "marble|oak|steel|leather|...",
  "layers": [
    {
      "texture": {
        "name": "wood",
        "base_color": [0.6, 0.4, 0.2],
        "roughness": 0.3,
        "metallic": 0.0,
        "normal_scale": 0.4,
        "displacement_scale": 0.2,
        "ao_strength": 0.3
      },
      "mask": "top|bottom|edges|cavity",
      "opacity": 1.0
    }
  ],
  "generate_normal_map": true,
  "generate_displacement": true,
  "scale": 0.1
}
```

### Response

```json
{
  "preset": "marble",
  "byebut_script": "paint(\"marble\", colors=[(0.9,0.9,0.9),(0.7,0.7,0.75)], scale=0.1) | normal_map(...) | displacement_map(...)",
  "base_color": [0.9, 0.9, 0.9],
  "roughness": 0.2,
  "metallic": 0.0,
  "file_format": "glb",
  "description": "Marble"
}
```

### Ejemplos

#### Textura de Mármol

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-textures \
  -H "Content-Type: application/json" \
  -d '{
    "preset": "marble",
    "generate_normal_map": true,
    "generate_displacement": true,
    "scale": 0.1
  }'
```

#### Textura de Metal Cromado

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-textures \
  -d '{
    "preset": "chrome",
    "generate_normal_map": false,
    "generate_displacement": false
  }'
```

### 30+ Presets de Texturas

**Madera** (5): roble, pino, nogal, caoba, bambú
**Metal** (6): acero, aluminio, cobre, latón, titanio, cromo
**Piedra** (5): mármol, granito, caliza, arenisca, pizarra
**Tela** (5): algodón, lana, seda, denim, cuero
**Plástico** (4): ABS, PVC, acrílico, policarbonato
**Vidrio** (4): transparente, esmerilado, tintado, emplomado

---

## 3. API de Compositor de Escenas

**Endpoint**: `POST /api/v1/media/byebut-scene`

### Request

```json
{
  "description": "sala de estar con sofá, mesa, 2 sillas, lámpara, estantería",
  "primitives": [
    {
      "type": "room",
      "width": 4.0,
      "depth": 5.0,
      "height": 3.0,
      "wall_material": "drywall",
      "floor_material": "wood",
      "ceil_material": "drywall"
    },
    {
      "type": "furniture_set",
      "set_type": "sala"
    }
  ],
  "placement": {
    "type": "grid",
    "quantity_x": 2,
    "quantity_y": 2,
    "spacing_x": 1.0,
    "spacing_y": 1.0
  },
  "use_instancing": true
}
```

### Response

```json
{
  "scene_graph": {
    "root_id": "root",
    "nodes": {
      "prim_0": {
        "id": "prim_0",
        "name": "Room",
        "position": [0.0, 0.0, 0.0],
        "rotation": [0.0, 0.0, 0.0],
        "scale": [1.0, 1.0, 1.0],
        "children": [],
        "instancing_count": null
      }
    },
    "total_instances": 1
  },
  "byebut_script": "scene = {}; ...",
  "total_parts": 2,
  "total_instances": 1,
  "bounds": [[-2.0, -2.5, -1.5], [2.0, 2.5, 1.5]]
}
```

### Patrones de Colocación Soportados

**Grid**: Grilla rectangular `(quantity_x, quantity_y, spacing_x, spacing_y)`
**Circle**: Circular `(radius, quantity, angle_offset)`
**Random**: Aleatorio `(seed, quantity, bounds)`
**AlongPath**: A lo largo de camino `(path_points, spacing)`

### Ejemplos

#### Sala Simple

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-scene \
  -H "Content-Type: application/json" \
  -d '{
    "description": "sala con mesa",
    "primitives": [
      {
        "type": "room",
        "width": 4.0,
        "depth": 5.0,
        "height": 3.0,
        "wall_material": "drywall",
        "floor_material": "wood"
      },
      {
        "type": "furniture_set",
        "set_type": "sala"
      }
    ]
  }'
```

#### Círculo de Objetos (8 objetos)

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-scene \
  -d '{
    "description": "círculo de decoraciones",
    "primitives": [
      {"type": "furniture_set", "set_type": "exterior"}
    ],
    "placement": {
      "type": "circle",
      "radius": 5.0,
      "quantity": 8,
      "angle_offset": 0.0
    }
  }'
```

---

## 4. API de CAD Paramétrico

**Endpoint**: `POST /api/v1/media/byebut-cad`

### Request

```json
{
  "part_type": "gear|pipe|support|cabinet|shaft|bearing|spring|screw",
  "parameters": {
    "teeth": 20,
    "module": 2.0,
    "thickness": 10.0,
    "bore_diameter": 10.0,
    "helical_angle": 0.0
  },
  "output_format": "step|glb|obj",
  "apply_tolerances": true,
  "generate_drawing": false
}
```

### Response

```json
{
  "part_name": "gear_part",
  "part_type": "gear",
  "byebut_script": "// Gear: 20 teeth, module 2\npitch_diameter = 40; ...",
  "vertex_count": 400,
  "face_count": 800,
  "output_format": "step",
  "file_path": null,
  "tolerance_applied": true
}
```

### Piezas CAD Soportadas

#### Engranaje
```json
{
  "part_type": "gear",
  "parameters": {
    "teeth": 20,
    "module": 2.0,
    "thickness": 10.0,
    "bore_diameter": 10.0,
    "helical_angle": 0.0
  }
}
```

#### Caño
```json
{
  "part_type": "pipe",
  "parameters": {
    "outer_diameter": 50.0,
    "length": 100.0,
    "wall_thickness": 2.0,
    "bend_radius": 100.0,
    "has_flanges": false
  }
}
```

#### Soporte
```json
{
  "part_type": "support",
  "parameters": {
    "width": 100.0,
    "height": 80.0,
    "depth": 50.0,
    "hole_diameter": 10.0,
    "hole_spacing": 30.0
  }
}
```

#### Rodamiento
```json
{
  "part_type": "bearing",
  "parameters": {
    "inner_diameter": 20.0,
    "outer_diameter": 47.0,
    "width": 14.0,
    "bearing_type": "ball"
  }
}
```

### Ejemplos

#### Engranaje 20 Dientes, Módulo 2mm

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-cad \
  -H "Content-Type: application/json" \
  -d '{
    "part_type": "gear",
    "parameters": {
      "teeth": 20,
      "module": 2.0,
      "thickness": 10.0,
      "bore_diameter": 10.0,
      "helical_angle": 0.0
    },
    "output_format": "step",
    "apply_tolerances": true
  }'
```

#### Caño 50mm OD, 2mm Espesor Pared

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-cad \
  -d '{
    "part_type": "pipe",
    "parameters": {
      "outer_diameter": 50.0,
      "length": 100.0,
      "wall_thickness": 2.0,
      "has_flanges": true
    },
    "output_format": "glb"
  }'
```

---

## 5. Parser Simple de Prompts

El sistema incluye un parser simple que convierte prompts naturales en parámetros:

```
"silla de madera 60cm ancho" → chair(ancho=60, material="wood")
"mesa de madera grande" → table(material="wood", dimensiones=grandes)
"esfera de vidrio radio 30cm" → sphere(radio=30, material="glass")
"habitación con mesa, 4 sillas, lámpara" → scene([room, table, 4x chair, lamp])
```

---

## 6. Formato de Output

### GLB (default)
Formato glTF binario con geometría, materiales y texturas baked.

### STEP
Export B-Rep exacto para SolidWorks/AutoCAD/Fusion 360 (CAD only).

### OBJ
Mesh solo, sin colores/materiales.

### 3MF
Microsoft 3D Manufacturing Format (future).

---

## 7. Mejores Prácticas

1. **Comienza con templates simple**
   - Genera templates individuales (silla, mesa) antes de componer escenas.

2. **Aplica texturas en dos pasos**
   - Genera textura base, luego agrega capas para detalles.

3. **Usa instancing para performance**
   - Si repites el mismo objeto, habilita `use_instancing: true` en escenas.

4. **Tolerancias CAD**
   - Aplica tolerancias (H7/g6) solo si exportas a STEP para manufactura.

5. **Escala consistente**
   - Todas las dimensiones en centímetros (cm) para consistencia.

6. **Bounds de Escena**
   - Verifica bounds retornados para evitar colocación fuera de rango.

---

## 8. Límites y Restricciones

| Parámetro | Mínimo | Máximo | Notas |
|-----------|--------|--------|-------|
| Dimensiones | 0.1 cm | 1000 cm | Escala sensible |
| Template complexity | 24 verts | 2000+ verts | Depende de tipo |
| Scene parts | 1 | 50+ | Cada parte = nodo grafo |
| Texture layers | 1 | 5 | Composición múltiple |
| Grid placement | 1x1 | 20x20 | 400 máximo instancias |

---

## 9. Integración MCP (Future)

Se planea integración con servidor MCP para:
- Generar assets vía `generar_3d(prompt, formato, escena)`
- Previsualizar GLB con PNG
- Exportar múltiples formatos
- Integración con game-dev sidecar

---

## 10. Troubleshooting

### "Unknown template type"
Verifica que `template_type` esté en la lista de 50+ soportados.

### "Texture synthesis failed"
Asegúrate que `preset` sea válido (ej: "marble", no "mármol").

### "Scene composition failed"
Verifica que `primitives` tenga al menos 1 elemento válido.

### "CAD generation failed"
Chequea que todos los parámetros requeridos estén presentes en `parameters`.

---

## 11. byebut-fem — Análisis estructural (FEM estático)

Port del crate upstream `sculta-fem` (v0.6.0) como path-dependency directa — sin binarios.
Elementos hexaédricos H8 + solver PCG matrix-free. Devuelve tensión von Mises, deflexión
máxima y factor de seguridad contra yield del material.

**Endpoints** (scope `/api/v1/media`):

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/byebut-fem/materials` | Lista materiales isótropas built-in (E, ν, yield, densidad) |
| POST | `/byebut-fem/check` | Corre el solver sobre un mesh en disco |

**Request `check`**: `{ "path": "...", "material": "aluminum_6061", "fixed": "min_x", "load_face": "max_x", "force_n": [0,0,-100], "max_grid_cells": 32, "target_safety_factor": 2.0, "displacement_limit_mm": null }`

- `path`: `.stl`/`.glb`/`.obj`/`.3mf`, relativo al cwd del sidecar o absoluto.
- `fixed`/`load_face`: caras del bounding box (`min_x|max_x|min_y|max_y|min_z|max_z`, también `-x`, `top`, etc.).
- `force_n`: fuerza total en Newtones `[Fx, Fy, Fz]`.
- `max_grid_cells`: celdas del lado más largo, 4–48 (default 32).

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-fem/check \
  -H "Content-Type: application/json" \
  -d '{"path":"outputs/byebut_sculpt/bracket.glb","material":"aluminum_6061","fixed":"min_x","load_face":"max_z","force_n":[0,0,-250]}'
```

---

## 12. byebut-sheet — Chapas metálicas

Port del crate upstream `sculta-sheet` (v0.6.0). Cálculo de bend allowance (BA),
outside setback (OSSB), bend deduction (BD), flat-pattern DXF R12 por capas
(`CUT`/`HOLE`/`BEND_UP`/`BEND_DOWN`) y sólido analítico watertight.

**Endpoints** (scope `/api/v1/media`):

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/byebut-sheet/materials` | Materiales de chapa built-in (K-factor default) |
| POST | `/byebut-sheet/bend` | `{thickness, inside_radius, angle_deg?, k_factor?}` → BA/OSSB/BD |
| POST | `/byebut-sheet/unfold` | `{part: SheetPart, out?: "nombre.dxf"}` → flat pattern + DXF |
| POST | `/byebut-sheet/fold` | `{part: SheetPart, out?: "nombre.step"}` → sólido watertight + export |

**`SheetPart`** (unidades mm): `{name, width, depth, thickness, bend_radius, material?, k_factor?, flanges: [{edge, length, angle_deg?, bend_radius?}], holes: [{x, y, diameter}]}`. `edge` ∈ `north|south|east|west`.

Los `out` se escriben en `outputs/byebut_sheet/` (path traversal bloqueado).

```bash
curl -X POST http://127.0.0.1:8083/api/v1/media/byebut-sheet/bend \
  -H "Content-Type: application/json" \
  -d '{"thickness":1.5,"inside_radius":2.0,"angle_deg":90}'
```

---

## Changelog

**2026-12-29 (v1.1)**
- ✅ byebut-fem: análisis FEM estático expuesto vía media-sidecar
- ✅ byebut-sheet: bend/unfold DXF/fold STEP expuesto vía media-sidecar

**2026-12-27 (v1.0)**
- ✅ Implementación end-to-end de 4 módulos byebut
- ✅ 50+ templates paramétricos
- ✅ 30+ presets de texturas PBR
- ✅ Compositor de escenas multi-parte
- ✅ Motor CAD con export STEP
- ✅ Parser simple de prompts
- ✅ 65+ tests de integración

---

## Contacto y Soporte

Archivo: `rust-media-sidecar/src/modules/byebut_*.rs`
Tests: `rust-media-sidecar/tests/byebut_integration_tests.rs`
Documentación: `docs/BYEBUT_SCULPT_API.md`
