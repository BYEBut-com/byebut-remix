# Tareas de Implementación: Orquestación Unificada de Superpoderes y Subagentes

**Feature**: `unified-superpowers-subagents-orchestration`  
**Estado**: Planificado  
**Prioridad**: P0

---

## Fase 1: Desbloqueo y Validación Base (Completada)

- [x] **Task 1.1**: Corregir discrepancia de tipos en `src/autonomous/subagents/predictions.rs` (`task.parameters` y desestructuración de `WalkDir`).
- [x] **Task 1.2**: Ejecutar `cargo check` y confirmar compilación limpia (0 errores).

## Fase 2: Módulo de API para Subagentes (`src/api/subagents.rs`)

- [x] **Task 2.1**: Crear `src/api/subagents.rs` con los endpoints REST:
  - `POST /api/v1/subagents/task`
  - `POST /api/v1/subagents/execute`
  - `GET /api/v1/subagents/metrics`
  - `GET /api/v1/subagents/list`
  - `GET /api/v1/subagents/health`
- [x] **Task 2.2**: Exportar el módulo en `src/api/mod.rs`.

## Fase 3: Registro y Arranque en `main.rs`

- [x] **Task 3.1**: Instanciar `SubagentOrchestrator` durante el boot de `main.rs`.
- [x] **Task 3.2**: Registrar los subagentes de las 4 fases (Generators, Predictions, Testing, Investigation).
- [x] **Task 3.3**: Montar las rutas `/api/v1/subagents` en el servidor Actix-Web.
- [x] **Task 3.4**: Iniciar el loop asíncrono de procesamiento de tareas (`tokio::spawn`).

## Fase 4: Enlace con Extraordinary Orchestrator y Nervio Bridge

- [x] **Task 4.1**: Conectar los eventos de salud y auto-reparación de `ExtraordinaryOrchestrator` con el catálogo completo de los 21 superpoderes unificados.
- [x] **Task 4.2**: Emitir telemetría de ejecución a `NervioBridge` para visibilidad en tiempo real sin consumo de cuota externa.

## Fase 5: Verificación y Tests

- [x] **Task 5.1**: Ejecutar `cargo test -p byebut-sidecar --lib autonomous::subagents` para validar los tests unitarios del orquestador (9 passed, 0 failed).
- [x] **Task 5.2**: Validar compilación completa y contratos de API REST de subagentes en el sidecar.
