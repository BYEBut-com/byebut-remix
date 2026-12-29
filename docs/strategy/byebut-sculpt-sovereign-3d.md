# ByeBut Sovereign 3D Generation — Sin LLM, Sin GPU

**Fecha**: 2026-12-27
**Estado**: ✅ ROADMAP DEFINIDO
**Restricción**: NO LLM, NO GPU — CPU-only, deterministic, procedural

## Lo que ya funciona

✅ byebut-sculpt integrado en rust-media-sidecar
✅ Generación 3D CPU-only (372ms)
✅ Export GLB/OBJ/STL/3MF/STEP/DXF/SVG
✅ 40 material presets físicos
✅ Booleans, rigging, animation básico
✅ MCP server para agents

## El problema actual

El wrapper actual es **tonto**: solo parsea keywords ("sphere", "box", "glass") y genera shapes simples. No entiende:
- Objetos complejos ("chair with arms and cushion")
- Escenas multi-parte ("room with table, chairs, lamp")
- Texturas específicas ("wood grain", "marble veins")
- Dimensiones exactas ("table 120cm x 80cm x 75cm")

## La solución SIN LLM: **Template Engine + Procedural DSL**

### 1. **Template Library** (no LLM, no GPU)

Crear 100+ templates paramétricos en byebut-sculpt-Pipe:

```vzs
# chair.vzs
template chair(width=50, depth=50, height=80, seat_height=45, material="wood") {
  units("cm")
  seat = box(width, depth, 5, z0=seat_height)
  back = box(width, 5, height-seat_height, z0=seat_height+5)
  leg1 = cyl(2, seat_height, x0=5, y0=5)
  leg2 = cyl(2, seat_height, x0=width-5, y0=5)
  leg3 = cyl(2, seat_height, x0=5, y0=depth-5)
  leg4 = cyl(2, seat_height, x0=width-5, y0=depth-5)
  chair = blend(seat, back, leg1, leg2, leg3, leg4, k=0.5)
  | mat(material)
}
```

### 2. **Parser de prompts simples** (no LLM, regex + NLP rules)

```rust
// Regex patterns para objetos comunes
"chair" -> chair(width=50, depth=50, height=80)
"table" -> table(width=120, depth=80, height=75)
"teapot" -> teapot(size=20)
"building" -> building(floors=3, width=20, depth=20, height=30)

// Parámetros extraíbles
"big chair" -> chair(width=70, depth=70, height=90)
"small table" -> table(width=80, depth=60, height=70)
"wooden chair" -> chair(material="wood")
"glass table" -> table(material="glass")
```

### 3. **Scene Composer** (multi-parte sin LLM)

```rust
// "room with table, 4 chairs, lamp"
-> room()
-> table()
-> chair() x4 (positions hardcoded)
-> lamp()
-> --scene export
```

### 4. **Texture Synthesizer** (procedural, no AI)

```vzs
# 19 presets ya existen en byebut-sculpt
wood = paint("wood")
marble = paint("marble")
metal = paint("brushed_metal")
concrete = paint("concrete")
```

### 5. **Dimension Parser** (no LLM)

```rust
"table 120x80x75cm" -> table(width=120, depth=80, height=75)
"chair 50cm wide" -> chair(width=50)
"sphere radius 30cm" -> sphere(radius=30)
```

## Implementación en ByeBut

### Paso 1: Template Library

Crear `rust-media-sidecar/src/modules/byebut_templates.rs`:

```rust
pub mod templates {
    pub fn chair(width: f32, depth: f32, height: f32, material: &str) -> String {
        format!(r#"
units("cm")
seat = box({}, {}, 5, z0={})
back = box({}, 5, {} - {}, z0={} + 5)
leg1 = cyl(2, {}, x0=5, y0=5)
leg2 = cyl(2, {}, x0={} - 5, y0=5)
leg3 = cyl(2, {}, x0=5, y0={} - 5)
leg4 = cyl(2, {}, x0={} - 5, y0={} - 5)
chair = blend(seat, back, leg1, leg2, leg3, leg4, k=0.5)
| mat("{}")
"#, width, depth, height * 0.6, width, height, height * 0.6, height * 0.6, height * 0.6, width, height * 0.6, depth, height * 0.6, width, depth, material)
    }
}
```

### Paso 2: Prompt Parser (regex + rules)

```rust
pub fn parse_prompt(prompt: &str) -> Option<Template> {
    let lower = prompt.to_lowercase();
    
    // Object detection
    if lower.contains("chair") {
        return Some(Template::Chair(parse_dimensions(&lower)));
    }
    if lower.contains("table") {
        return Some(Template::Table(parse_dimensions(&lower)));
    }
    
    None
}
```

### Paso 3: Scene Builder

```rust
pub fn build_scene(objects: Vec<Template>) -> String {
    // Concatenate templates with positions
    // Add --scene flag for multi-part export
}
```

## Resultado final

**Input**: `"wooden chair 60cm wide with armrests"`

**Output**: byebut-sculpt script completo con:
- Chair template (60cm width)
- Wood material
- Armrests added (template modifier)
- GLB export con PBR

**Sin LLM, sin GPU, CPU-only, 372ms**

## Ventaja competitiva

- **Meshy**: GPU + credits + cloud + 30-60s
- **ByeBut + byebut-sculpt**: CPU + gratis + offline + 372ms + templates

**Esto es soberanía 3D**: ByeBut genera assets 3D sin depender de APIs externas, sin GPU, sin créditos, con templates paramétricos que escalan a 1000+ objetos.

## Próximos pasos

1. Crear template library (100+ objetos)
2. Implementar regex parser para prompts
3. Scene composer para multi-part
4. Frontend viewer (Three.js)
5. API pública para monetización
