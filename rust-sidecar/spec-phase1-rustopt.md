# SPEC: Rust Editions Phase 1 - Optimizaciones Inmediatas

**Fecha**: 2026-10-01
**Edición Actual**: Rust 2021
**Objective**: 5-15% performance gains sin cambios arquitectónicos

## CAMBIOS CONCRETOS

### 1. Disjoint Capture - 5 módulos

#### 1.1 modules/prediction_engine.rs
ANTES:
\\\ust
let predictor = || {
    self.process(x)  // Captura self completo
};
\\\

DESPUÉS:
\\\ust
let predictor = || {
    let config = &self.config;  // Captura config solamente
    config.process(x)
};
\\\

#### 1.2 autonomous/subagents.rs
Aplicar patrón anterior en 5-7 closures

#### 1.3 modules/market_research_engine.rs
Aplicar patrón anterior en 4-6 closures

#### 1.4 autonomous/bybotbot.rs
Aplicar patrón anterior en 3-5 closures

#### 1.5 modules/orchestrator.rs
Aplicar patrón anterior en 2-3 closures

### 2. IntoIterator para Box<[T]> - 3 módulos

#### 2.1 modules/co2_tracker.rs
ANTES:
\\\ust
fn process_batch(items: Box<[ScreenTimeEvent]>) {
    for item in items.iter() {
        process(item);
    }
}
\\\

DESPUÉS:
\\\ust
fn process_batch(items: Box<[ScreenTimeEvent]>) {
    for item in items {  // ✅ Rust 2021 IntoIterator
        process(&item);
    }
}
\\\

#### 2.2 modules/wellness_engine.rs
Aplicar IntoIterator en analytics arrays

#### 2.3 api/v1/apps_5.rs
Aplicar IntoIterator en generated_apps iteration

### 3. Compilación Optimizada

#### .cargo/config.toml
\\\	oml
[build]
rustflags = ["-C", "link-arg=-fuse-ld=lld"]  # Linux
# macOS: omitir (usa ld64)
# Windows: omitir (lld ya integrado)

[profile.release]
opt-level = 3
lto = "fat"
codegen-units = 1
strip = true
\\\

## VERIFICACIÓN

1. Compilar:
   \\\ash
   cargo build --release --timings
   \\\

2. Tests:
   \\\ash
   cargo test --lib
   \\\

3. Benchmarking:
   Comparar linking time pre/post

## ACEPTACIÓN

- ✅ Compilación exitosa sin warnings nuevos
- ✅ 100% tests PASS
- ✅ 70%+ closures refactorizadas
- ✅ 100% Box<[T]> usa IntoIterator
- ✅ Linking time <5 minutos
