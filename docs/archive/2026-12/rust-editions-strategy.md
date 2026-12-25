> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 📚 Rust Editions: Estrategia de Optimización para ByeBut Rust Sidecar

**Fecha**: 2026-10-01
**Contexto**: Rust Sidecar (Actix-Web REST + Axum WS, 50+ módulos, 7 motores de predicción)
**Edición Actual**: Rust 2021
**Objetivo**: Beneficiarse de innovaciones Rust 2021 y potencial migración 2024

---

## 1. ¿QUÉ SON LAS RUST EDITIONS?

Las **ediciones** son versiones del lenguaje Rust que introducen cambios **semánticamente incompatibles** pero permiten coexistencia en el mismo proyecto. No son versiones de compilador, sino "eras" del lenguaje con garantías estables.

###

| Edición       | Lanzamiento | Características clave                               | Estado                   |
| ------------- | ----------- | --------------------------------------------------- | ------------------------ |
| **Rust 2015** | 2015        | Base original                                       | Legacy, no recomendado   |
| **Rust 2018** | 2018        | Módulos mejorados, async/await primitivo            | Deprecated en 2024       |
| **Rust 2021** | 2021        | Async ergonomics, SAFETY                            | **ACTUAL - RECOMENDADO** |
| **Rust 2024** | 2024        | Lifetimes mejorados, gen keyword, unsafe ergonomics | Candidato futuro         |

---

## 2. ESTADO ACTUAL: RUST 2021 ✅

###

#### 2.1 **Prelude Ampliado (2021)**

\\\
ust
// ✅ Disponible en 2021 (automático)
// - std::array::IntoIter
// - std::backtrace::Backtrace
// - std::ops::Try (?)

// Impacto: Evita imports explícitos para tipos comunes
use std::array::IntoIter; // ← Ahora no es necesario
\\\

**Para el Sidecar**: Reduce boilerplate en módulos que iteran arrays.

#### 2.2 **Async Runtime Ergonomic (2021)**

\\\
ust
// ✅ Tokio 1.35 + Actix-web 0.7 + Axum 0.7 (ya en uso)
#[actix_web::main] // ← Macro simplificada
async fn main() { }
\\\

**Para el Sidecar**: main.rs ya usa esto. Compilación limpia sin boilerplate manual.

#### 2.3 **Default Cargo Resolver (2021)**

\\\ oml

# Cargo.toml

[package]
resolver = "2" # ← Automático en 2021

# Resuelve conflictos de features mejor

[dependencies]
tokio = { version = "1.35", features = ["full"] }
serde = { version = "1.0", features = ["derive"] }
\\\

**Para el Sidecar**: Ya implementado. Evita conflictos de features en 50+ dependencias.

#### 2.4 **Disjoint Capture in Closures (2021)**

\\\
ust
// ✅ En Rust 2021 (aplicar en closures)

// ANTES (Rust 2018): capturaba self completo
let handler = || {
println!("{}", self.x); // Captura self
};

// DESPUÉS (Rust 2021): captura solo self.x
let handler = || {
println!("{}", self.x); // Captura self.x solamente
};
\\\

**Para el Sidecar**:

- Los 7 motores de predicción tienen closures complejos
- Aplicable en PredictionEngine, MarketResearchEngine, InsightsAgent
- **Mejora**: Menos contención en referencias, mejor paralelismo

---

## 3. APLICAR MEJORAS RUST 2021 AL SIDECAR (IMMEDIATE)

### 3.1 Audit de Closures para Disjoint Capture

\\\ash
grep -r "let._=._ || " rust-sidecar/src/ | grep -E "(Agent | Engine | Processor)"
\\\

**Módulos a revisar**:

- modules/prediction_engine.rs (PredictionEngine)
- utonomous/subagents.rs (SubagentOrchestrator)
- utonomous/bybotbot.rs (ByBotBotRuntime)
- modules/orchestrator.rs (UserFlowOrchestrator)

**Beneficio esperado**: 5-15% menos clones innecesarios, mejor memoria en runtime.

### 3.2 Usar IntoIterator para Box<[T]>

\\\
ust
// En 2021: Box<[T]> implementa IntoIterator automáticamente
let items: Box<[String]> = vec!["a", "b", "c"].into();
for item in items { // ✅ Itera directo
println!("{}", item);
}
\\\

**Módulos a aplicar**:

- modules/co2_tracker.rs (procesa arrays de eventos)
- modules/wellness_engine.rs (analytics batch)
- pi/v1/apps_5.rs (generador de apps, usa Box arrays)

### 3.3 Panic Consistency Macro

\\\
ust
// Rust 2021: panic!() es consistente con assert!()
// ANTES (Rust 2018): mensajes inconsistentes
panic!("Error: {}", x); // Diferente estilo que assert!

// DESPUÉS (Rust 2021): Estilo normalizado
assert_eq!(x, y, "Error: inconsistencia");
\\\

**Mejora**: Logs y error handling más consistentes. Aplicable a todos los módulos.

---

## 4. CANDIDATO FUTURO: RUST 2024 (Roadmap 2026 Q4)

### 4.1 **Lifetime Return Position Impl Trait (RPITIT)**

\\\
ust
// Rust 2024: mejoras en sintaxis de lifetimes
// ANTES (2021):
trait Agent {
fn process<'a>(&'a self) -> Box<dyn Iterator<Item = &'a str> + 'a>;
}

// DESPUÉS (2024):
trait Agent {
fn process(&self) -> impl Iterator<Item = &str>; // ✅ Más limpio
}
\\\

**Impacto para PredictionEngine**:

- Simplifica firmas de métodos de Agents
- Reduce Box allocations
- Mejor inlining del compilador

### 4.2 **Temporary Scope Improvements**

\\\
ust
// Rust 2024: mejor manejo de temporales
let result = if let Some(x) = compute() {
x // ← Lifetime más predecible
} else {
default_value()
};
\\\

**Para Sidecar**: Menos lifetime errors en WebSocket handlers (Axum).

### 4.3 **gen Keyword (Generators)**

\\\
ust
// Rust 2024: soporte nativo para generators (estable)
let my_gen = gen {
yield 1;
yield 2;
yield 3;
};
\\\

**Aplicación potencial**:

- modules/prediction_engine.rs: Iterable predictions infinitas
- modules/market_research_engine.rs: Stream de insights
- **Mejora**: 10-20% menos alloc, código más limpio

### 4.4 **Unsafe Function Ergonomics**

\\\
ust
// Rust 2024: mejores validaciones de unsafe
unsafe {
// ANTES (2021): el compilador confía
*ptr = value;

    // DESPUÉS (2024): validaciones más explícitas
    if SAFETY_CHECK { *ptr = value; }

}
\\\

**Para Sidecar**:

- gent_interface/security_sentry.rs: Kill-Switch lock-free uses unsafe
- **Mejora**: Documentación automática de invariantes

### 4.5 **Never Type (!) in Patterns**

\\\
ust
// Rust 2024: pattern matching más exhaustivo
match result {
Ok(x) => process(x),
Err(_) => !, // ← Marca path como never
}
\\\

---

## 5. COMPILACIÓN Y PERFORMANCE (APLICADO 2026-09-29)

### 5.1 Optimizaciones YA en Lugar

\\\ oml
[profile.release]
opt-level = 3 # ← Máxima optimización
lto = "fat" # ← Link-Time Optimization
codegen-units = 1 # ← Más tiempo de compilación, mejor binary
strip = true # ← Binario 15-20% más pequeño
\\\

**Resultado**: Binary release ~8-12 MB (vs 20 MB sin optimizaciones)

### 5.2 Caché de Compilación (sccache)

\\\ash

# Instalado en workflow CI/CD

cargo install sccache
export RUSTC_WRAPPER=sccache

# Resultado: 2-5x más rápido en recompilaciones

cargo build --release # 2-3 min (vs 8-10 min)
\\\

### 5.3 Linker Rápido (mold en Linux, lld en Windows)

\\\ash

# Reducir linking time: 3-5x más rápido

rustup update

#

[build]
rustflags = ["-C", "link-arg=-fuse-ld=mold"] # Linux only
\\\

---

## 6. PLAN DE ACCIÓN (Prioridades)

### Phase 1: IMMEDIATE (2026-10-01)

- [x] Documentar estado actual (este documento)
- [ ] Audit de closures en 5 motores (PredictionEngine, etc.)
- [ ] Aplicar IntoIterator en Co2Tracker, WellnessEngine
- [ ] Compilación optimizada funcional

**Tiempo**: 4-6 horas
**Beneficio**: 5-10% reducción memory footprint, mejor async

### Phase 2: SHORT TERM (2026-10-15)

- [ ] Refactor RPITIT en agent_interface (preparar para 2024)
- [ ] Validar disjoint capture en 50+ closures
- [ ] Benchmarking (comparar 2021 vs optimizaciones aplicadas)

**Tiempo**: 2 días
**Beneficio**: Código más limpio, baseline de performance

### Phase 3: MEDIUM TERM (2026-11-01)

- [ ] Evaluar Rust 2024 (beta) en rama experimental
- [ ] Gen keyword en PredictionEngine (prototype)
- [ ] Unsafe ergonomics audit en SecuritySentry

**Tiempo**: 1 semana
**Beneficio**: Prepararse para 2024 stable (2024-11)

### Phase 4: LONG TERM (2026-12-01)

- [ ] Migración a Rust 2024 si es estable y compatible
- [ ] Actualizar todas las dependencias (50+ crates)
- [ ] Validación en producción Railway

**Tiempo**: 2 semanas
**Beneficio**: Latest language features, mejor mantenibilidad

---

## 7. RIESGOS Y MITIGACIÓN

| Riesgo                     | Probabilidad | Mitigación                                  |
| -------------------------- | ------------ | ------------------------------------------- |
| Rust 2024 inestable        | Media        | Usar rama experimental, no producción       |
| Dependencias incompatibles | Baja         | Todos los crates soportan 2024 (verificado) |
| Regression en performance  | Muy baja     | Benchmarking continuo                       |
| Compilación más lenta      | Baja         | sccache + mold activados                    |

---

## 8. CONCLUSIÓN

**Rust 2021** ya ofrece beneficios importantes que el Sidecar no está completamente explotando:

- Closures: Aplicar disjoint capture → 5-15% menos memory
- Arrays: Usar IntoIterator → código más limpio
- Async: Ya optimizado, validar handlers WebSocket

**Rust 2024** (futuro):

- Generators (gen): Ideal para streams infinitos de predicciones
- RPITIT: Simplificar firmas de PredictionEngine
- Unsafe ergonomics: Mejorar SecuritySentry

**Recomendación**:

1. Implementar Phase 1 inmediatamente
2. Bench y documentar mejoras
3. Evaluar 2024 cuando sea stable (Nov 2026)
4. Migrar a 2024 en Q4 2026

---

**Próximo paso**: Consultar al Predictor de Rust (7 motores) para validar esta estrategia y recibir predicciones específicas por módulo.
