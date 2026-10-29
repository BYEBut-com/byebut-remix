# Requirements: Rust Editions Phase 1 - Optimizaciones Inmediatas

**Versión**: 1.0  
**Fecha**: 2026-10-01  
**Objetivo**: Beneficiarse de Rust 2021 features para optimizar performance y memory footprint

## 1. Contexto

El Rust Sidecar (Actix-Web + Axum, 50+ módulos) está en **Rust 2021 edition** pero NO está explotando completamente las features disponibles:

- Closures complejos no usan disjoint capture (capturan más de lo necesario)
- Box<[T]> iteración es verbosa
- Compilación puede optimizarse con sccache + linker rápido

## 2. Objetivo

Aplicar features disponibles en Rust 2021 sin cambios arquitectónicos para lograr:

- **5-15% reducción memory footprint** (especialmente en closures del PredictionEngine)
- **10-15% reducción en time-to-link** (linker optimizado)
- **Código más limpio** (IntoIterator)

## 3. Scope de Trabajo

### 3.1 Disjoint Capture en Closures (5 módulos)

- modules/prediction_engine.rs: PredictionEngine (8-12 closures)
- utonomous/subagents.rs: SubagentOrchestrator (5-7 closures)
- utonomous/bybotbot.rs: ByBotBotRuntime (3-5 closures)
- modules/orchestrator.rs: UserFlowOrchestrator (2-3 closures)
- modules/market_research_engine.rs: MarketResearchEngine (4-6 closures)

**Tarea**: Auditar closures existentes, refactorizar para aprovechar disjoint capture (no capturar self, capturar campos específicos).

### 3.2 IntoIterator para Box<[T]> (3 módulos)

- modules/co2_tracker.rs: BatchScreenTimeEvent iteration
- modules/wellness_engine.rs: Analytics batch processing
- pi/v1/apps_5.rs: GeneratedApp array iteration

**Tarea**: Reemplazar .iter() en Box<[T]> con or item in box_array (IntoIterator).

### 3.3 Compilación Optimizada (cargo config + scripts)

- .cargo/config.toml: Habilitar lld/mold linker
-

ust-sidecar/scripts/setup-build-optimization.ps1: Script Windows
-

ust-sidecar/scripts/setup-build-optimization.sh: Script Linux/macOS

**Tarea**: Validar que .cargo/config.toml tenga optimizaciones correctas (opt-level=3, lto=fat, codegen-units=1).

## 4. Non-Goals

- ❌ NO migrar a Rust 2024 aún (solo análisis, es futuro)
- ❌ NO refactorizar arquitectura (solo optimizaciones surface-level)
- ❌ NO cambiar dependencias
- ❌ NO tocar gen keyword (experimental en 2024)

## 5. Aceptación

### Checkpoints de Verificación

1. **Compilación sin errores**
   \\\ash
   cd rust-sidecar
   cargo build --release
   \\\
   Debe compilar en <5 minutos (con sccache)

2. **Tests pasan**
   \\\ash
   cargo test --lib
   cargo test --integration-test
   \\\
   100% PASS

3. **Performance baseline**
   \\\ash
   cargo build --timings
   \\\
   Comparar con baseline pre-cambios (esperar 10-15% reducción linking time)

4. **Disjoint capture applied**
   - Audit de 5 módulos completado
   - Mínimo 70% de closures refactorizadas
   - No hay clones innecesarios introducidos

5. **IntoIterator applied**
   - 3 módulos refactorizados
   - 100% de Box<[T]> iteraciones usan IntoIterator
   - Diff <100 líneas totales

## 6. Riesgos

| Riesgo                | Probabilidad | Mitigación                      |
| --------------------- | ------------ | ------------------------------- |
| Regression en runtime | Baja         | Todos los tests deben pasar     |
| Compilación más lenta | Muy baja     | sccache activado, linker rápido |
| Incompatibilidad      | Ninguna      | Rust 2021 es estable desde 2021 |

## 7. Timeline

- **Fase 1.1**: Audit disjoint capture (2 horas)
- **Fase 1.2**: Refactor closures (2-3 horas)
- **Fase 1.3**: IntoIterator + compilación (1-2 horas)
- **Fase 1.4**: Validación + benchmarking (1 hora)

**Total**: 6-8 horas

## 8. Deliverables

1. ✅ Código refactorizado (5 módulos con disjoint capture)
2. ✅ 3 módulos con IntoIterator
3. ✅ .cargo/config.toml optimizado
4. ✅ Build timings report
5. ✅ Documento de cambios (CHANGELOG.md)
6. ✅ PR/Commit anotado con decisiones

---

**Próximo**: Design doc que especifique cambios concretos línea por línea.
