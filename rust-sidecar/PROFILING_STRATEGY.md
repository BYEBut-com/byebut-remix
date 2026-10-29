# 🔬 Profiling Strategy: Encontrar Hotspots Reales en ByeBut Rust Sidecar

**Fecha**: 2026-10-01  
**Objetivo**: Identificar dónde realmente se gasta CPU/memory usando profiling real, no teoría  
**Scope**: 50+ módulos, 7 motores de predicción, Actix-Web REST + Axum WebSocket

---

## 1. HERRAMIENTAS DE PROFILING DISPONIBLES

### 1.1 Flamegraph (CPU Time Profiling)

- **Qué mide**: Dónde se gasta CPU (call stacks)
- **Instalación**: `cargo install flamegraph`
- **Uso**: `cargo flamegraph --release -- <args>`
- **Salida**: SVG interactivo mostrando % de tiempo por función
- **Mejor para**: Encontrar funciones que consumen CPU

### 1.2 Criterion (Benchmarking)

- **Qué mide**: Performance de función específica con statistical analysis
- **Instalación**: Agregar `criterion` a `[dev-dependencies]`
- **Uso**: `cargo bench --bench <nombre>`
- **Salida**: Gráficos de tendencia, comparación pre/post
- **Mejor para**: Validar mejoras en funciones específicas

### 1.3 Perf (Linux/WSL Only)

- **Qué mide**: CPU cycles, cache misses, branch predictions
- **Instalación**: `sudo apt install linux-tools-generic`
- **Uso**: `perf record ./target/release/byebut-sidecar`
- **Salida**: `perf report` con hot functions
- **Mejor para**: Profiling a nivel de CPU/cache

### 1.4 Memory Profiling (Valgrind/Heaptrack)

- **Qué mide**: Allocations, memory leaks, heap usage
- **Instalación**: `cargo install heaptrack` (o valgrind)
- **Uso**: `heaptrack /path/to/binary`
- **Salida**: Gráficos de memoria en el tiempo
- **Mejor para**: Encontrar leaks y consumption patterns

### 1.5 Cargo Flamegraph con Alloc Info

- **Qué mide**: Memory allocations (quién lloca qué)
- **Instalación**: `cargo install flamegraph`
- **Uso**: `CARGO_PROFILE_RELEASE_DEBUG=true cargo flamegraph --bin byebut-sidecar -- --memory`
- **Mejor para**: Hotspots de memoria

---

## 2. MÓDULOS A PERFILAR (Prioridad por Riesgo)

### Tier 1: Riesgo Alto (perfilar primero)

**2.1 PredictionEngine** (`modules/prediction_engine.rs`)

- 7 métodos públicos con cálculos complejos
- Usa `Arc<RwLock<HashMap>>`
- Probable hotspot: `.write()` locks y recálculos

**Pregunta**: ¿Cuánto tiempo se gasta en locks vs cálculos?

---

**2.2 SubagentOrchestrator** (`autonomous/subagents.rs`)

- Orquesta 12+ subagents en paralelo
- Usa `tokio::spawn` frecuentemente
- Probable hotspot: Context switching, channel overhead

**Pregunta**: ¿Hay contención en channels entre agentes?

---

**2.3 MarketResearchEngine** (`modules/market_research_engine.rs`)

- Análisis de competidores y oportunidades
- Iteración sobre datos grandes
- Probable hotspot: Vectores/colecciones grandes

**Pregunta**: ¿Hay allocations innecesarias?

---

### Tier 2: Riesgo Medio

**2.4 Co2Tracker** (`modules/co2_tracker.rs`)

- Procesa `BatchScreenTimeEvent` en lotes
- Calcula huellas de carbono
- Probable hotspot: Iteraciones anidadas

**2.5 LLMClient** (`llm_integration/llm_client.rs`)

- Rate limiting, streaming, cost tracking
- I/O bound pero con overhead
- Probable hotspot: Lock contention en cost_tracker

---

## 3. PLAN DE PROFILING EJECUTABLE

### Fase 1: Setup (30 min)

```bash
# 1. Instalar herramientas
cargo install flamegraph
cargo install cargo-criterion

# 2. Agregar dev-dependencies a Cargo.toml
# [dev-dependencies]
# criterion = { version = "0.5", features = ["html_reports"] }
# pprof = { version = "0.13", features = ["flamegraph", "criterion"] }

# 3. Crear baseline
cargo build --release
```

### Fase 2: CPU Profiling con Flamegraph (1-2 horas)

#### 2.1 Crear workload representativo

Crear `benches/prediction_engine_profile.rs`:

```rust
use criterion::{black_box, criterion_group, criterion_main, Criterion};
use byebut_sidecar::modules::prediction_engine::PredictionEngine;

fn benchmark_prediction_generation(c: &mut Criterion) {
    let engine = PredictionEngine::new();

    // Simular 100 oportunidades
    let opportunities = (0..100)
        .map(|i| create_mock_opportunity(i))
        .collect();

    c.bench_function("predict_100_opportunities", |b| {
        b.iter(|| {
            engine.generate_predictions_from_opportunities(
                black_box(opportunities.clone())
            )
        })
    });
}

criterion_group!(benches, benchmark_prediction_generation);
criterion_main!(benches);
```

#### 2.2 Ejecutar profiling

```bash
# Genera flamegraph
cargo flamegraph --bench prediction_engine_profile --release

# Genera criterion report
cargo criterion --bench prediction_engine_profile
```

**Salida esperada**: `flamegraph.svg` mostrando dónde se gasta CPU

#### 2.3 Interpretar resultados

Buscar en el flamegraph:

- ¿Qué función consume >10% del tiempo?
- ¿Hay lock contention visible?
- ¿Hay iteraciones innecesarias?

---

### Fase 3: Memory Profiling (1 hora)

```bash
# Compilar con debug info para mejor simbolización
CARGO_PROFILE_RELEASE_DEBUG=true cargo build --release

# Heaptrack (mejor que valgrind)
heaptrack ./target/release/byebut-sidecar

# Ver reporte
heaptrack_gui heaptrack.byebut-sidecar.*.gz
```

**Buscar**:

- ¿Qué tipo de asignaciones son más frecuentes?
- ¿Hay leaks?
- ¿Dónde crecen las allocations a lo largo del tiempo?

---

### Fase 4: Async Task Profiling (1 hora)

```bash
# Tokio console para ver task spawning
# Agregar a Cargo.toml:
# [dev-dependencies]
# tokio-console = "0.1"

# Compilar con TOKIO_UNSTABLE
RUSTFLAGS="--cfg tokio_unstable" cargo run --release

# En otra terminal
tokio-console http://127.0.0.1:6669
```

**Buscar**:

- ¿Cuántos tasks activos hay?
- ¿Hay tasks que nunca complete?
- ¿Hay contención en wakers?

---

## 4. HOTSPOT DETECTION CHECKLIST

Para cada módulo perfilado, documentar:

```markdown
### Module: PredictionEngine

**CPU Profiling**:

- [ ] Top 3 funciones que consumen CPU
- [ ] % de tiempo en locks
- [ ] Allocations por función

**Memory Profiling**:

- [ ] Tamaño máximo de HashMap
- [ ] Frecuencia de reallocations
- [ ] Leaks detectados

**Async Profiling**:

- [ ] Número de tasks activos
- [ ] Latencia entre spawn y execution
- [ ] Contención en channels

**Conclusión**:

- Hotspot identificado: [SÍ/NO]
- Si SÍ: Descripción + línea de código
- Recomendación: [OPTIMIZE/MONITOR/ACCEPT]
```

---

## 5. REFACTORS BASADOS EN PROFILING

Solo después de profiling, refactorizar:

| Hotspot Encontrado         | Refactor Propuesto            | Validación Post |
| -------------------------- | ----------------------------- | --------------- |
| Lock contention en HashMap | Usar DashMap o shard HashMap  | Re-profile      |
| Allocations en loop        | Pre-allocate Vec con capacity | Memory profile  |
| Task explosion             | Spawn pool en lugar de 1:1    | Tokio console   |
| Copy semantics en closure  | Refactor captures             | Flamegraph      |

---

## 6. HERRAMIENTAS ESPECÍFICAS POR SISTEMA

### Windows (WSL2 Recomendado)

```bash
# En WSL2
cargo install flamegraph

# Usar perf en WSL2
sudo apt install linux-tools-generic

# Heaptrack
sudo apt install heaptrack
```

### Linux

```bash
# Flamegraph directo
cargo install flamegraph
cargo flamegraph --release

# Perf
perf record -g ./target/release/byebut-sidecar
perf report
```

### macOS

```bash
# Instruments (Xcode built-in)
cargo instruments -t "System Trace"

# Flamegraph (requiere perf equivalente)
# Usar https://github.com/jvm-profiling-tools/async-profiler
```

---

## 7. TIMELINE Y ESFUERZO

| Fase           | Herramienta            | Tiempo    | Entregable               |
| -------------- | ---------------------- | --------- | ------------------------ |
| **Setup**      | Cargo + flamegraph     | 30 min    | Benches creados          |
| **CPU**        | Flamegraph + criterion | 2 horas   | CPU flamegraph SVG       |
| **Memory**     | Heaptrack              | 1 hora    | Memory report            |
| **Async**      | Tokio console          | 1 hora    | Task profiling           |
| **Analysis**   | Documentación          | 1 hora    | Hotspot report           |
| **Refactor**   | Código                 | 2-4 horas | Optimizaciones           |
| **Re-profile** | Validación             | 1 hora    | Antes/después comparison |

**Total**: 8-12 horas

---

## 8. SALIDA ESPERADA

**Documento Final**: `PROFILING_REPORT_2026-10-01.md`

Conteniendo:

1. **Top 5 Hotspots** (CPU + Memory)
2. **Per-Module Analysis** (5 módulos Tier 1)
3. **Recommendations** (prioritized by impact/effort)
4. **Before/After Benchmarks** (si hay refactors)
5. **Líneas de Código** para cada hotspot

---

## 9. PRÓXIMOS PASOS

1. ✅ Leer este documento
2. ⏭️ Setup: Instalar herramientas (30 min)
3. ⏭️ CPU Profiling: Flamegraph (1-2 h)
4. ⏭️ Memory Profiling: Heaptrack (1 h)
5. ⏭️ Async Profiling: Tokio console (1 h)
6. ⏭️ Análisis: Documentar hotspots (1 h)
7. ⏭️ Refactor basado en datos reales (2-4 h)
8. ⏭️ Re-profile: Validar mejoras (1 h)

---

**Filosofía**: _"No optimizes lo que no has medido. No midas sin benchmarks claros."_

**Responsable**: Kiro (Autopilot)  
**Status**: READY TO EXECUTE
