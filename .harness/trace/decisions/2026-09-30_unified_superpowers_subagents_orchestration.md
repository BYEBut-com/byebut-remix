# Registro de Decisión: Orquestación Unificada de Superpoderes y Subagentes

**Fecha**: 2026-09-30  
**Contexto**: Se requería unificar los 21 Superpoderes del sistema ByeBut y habilitar la red de 22 subagentes autónomos organizados en 4 fases (Generators, Predictions, Testing, Investigation) en el runtime de Rust (`rust-sidecar`), delegando la ejecución en el motor local sin consumir cuota de APIs externas para tareas determinísticas.

## Decisiones Tomadas

1. **Desbloqueo de Compilación**:
   - Se corrigió el acceso de `task.parameters` en `predictions.rs` y la desestructuración de `WalkDir`.
   - Se corrigieron los imports de `TaskType` y `TaskPriority` en el módulo de pruebas de `bybotbot_runtime.rs`.

2. **Arquitectura de API REST (`/api/v1/subagents/*`)**:
   - Implementado en `src/api/subagents.rs` con soporte para encolado asíncrono (`POST /task`) y ejecución síncrona inmediata (`POST /execute`).
   - Métricas y consulta de inventario expuestas vía `GET /metrics`, `GET /list`, `GET /health`.

3. **Runtime Integrado en `main.rs`**:
   - `SubagentOrchestrator` inicializado con 4 workers concurrentes y loop de procesamiento en background (`tokio::spawn`).
   - Registro de los 22 subagentes especializados.

4. **Catálogo Unificado en `ExtraordinaryOrchestrator`**:
   - Registro formal de los 21 superpoderes en `initialize_superpowers` para gobernanza, auto-desbloqueo y monitoreo continuo.

## Verificación

- `cargo check`: 0 errores, compilación dev limpia en 1m 04s.
- `cargo test -p byebut-sidecar --lib autonomous::subagents`: 9/9 tests pasados en 0.00s.
