# Requisitos del Sistema: Orquestación Unificada de Superpoderes y Subagentes Rust

**Feature**: `unified-superpowers-subagents-orchestration`  
**Estado**: Aprobado para Implementación  
**Fecha**: 2026-09-30  
**Motor**: Rust Sidecar (Actix-Web + Tokio) + Autonomous Agent

---

## 1. Contexto y Objetivos

El ecosistema ByeBut cuenta con 21 superpoderes en Rust y un framework de subagentes especializados (`subagents/`) estructurado en 4 fases operativas:

1. **Generator Subagents**: Frontend, Backend, Migrations, Tests, Docs.
2. **Predictions Subagents**: 7 motores de predicción (CodeAnalysis, Predictions, Insights, Workflow, Creativity, Technology, Market).
3. **Testing Subagents**: Unit, Integration, E2E, Performance, Security, Accessibility.
4. **Investigation Subagents**: CodeSearch, WebSearch, StackOverflow, Docs, GitHub, ErrorPattern.

Actualmente, estos módulos están implementados a nivel de biblioteca (`lib.rs`), pero requieren una orquestación centralizada en `main.rs` y puntos de entrada HTTP/WS unificados en el sidecar (puerto 8080) para que el Agente Rust pueda resolver tareas de forma 100% autónoma, sin quemar cuota de API externa de LLM en tareas determinísticas locales.

---

## 2. Requerimientos Funcionales (RF)

### RF-1: Registro Activo de Subagentes en Runtime

- El sidecar debe inicializar una instancia singleton de `SubagentOrchestrator` en `main.rs` con concurrencia controlada (default: 4 workers).
- Debe registrar automáticamente todos los subagentes disponibles de las 4 fases:
  - Fase 2 (Generator): `FrontendGeneratorAgent`, `BackendGeneratorAgent`, `MigrationGeneratorAgent`, `DocGeneratorAgent`.
  - Fase 3 (Predictions): Los 7 motores vinculados a `PredictionsPanel`.
  - Fase 4 (Testing): `UnitTestAgent`, `IntegrationTestAgent`, `E2ETestAgent`, `PerformanceTestAgent`, `SecurityTestAgent`, `AccessibilityTestAgent`.
  - Fase 5 (Investigation): `CodeSearchAgent`, `WebSearchAgent`, `StackOverflowAgent`, `DocumentationAgent`, `GitHubAgent`, `ErrorPatternAgent`.

### RF-2: Endpoints REST para Subagentes (`/api/v1/subagents/*`)

- `POST /api/v1/subagents/task`: Recibe una tarea (`description`, `parameters`, `priority`, `required_capability`), la encola en el `SubagentOrchestrator` y retorna `task_id` y `status`.
- `GET /api/v1/subagents/task/{id}`: Consulta el estado y resultado (`SubagentResult`) de una tarea específica.
- `GET /api/v1/subagents/metrics`: Obtiene las métricas en tiempo real (`registered_subagents`, `tasks_queued`, `tasks_running`, `tasks_completed`, `tasks_failed`, `average_duration_ms`).

### RF-3: Orquestación con Extraordinary Orchestrator

- Vincular el `SubagentOrchestrator` con `ExtraordinaryOrchestrator` para que las tareas de auto-desbloqueo de archivos, análisis de salud y escaneo de vulnerabilidades se deleguen en subagentes en lugar de hilos estáticos bloqueantes.

### RF-4: Cero Quema de Cuota Externa (Local-First Agent)

- Toda tarea de análisis estático, parseo AST, verificación de regex y ejecución de tests locales debe resolverse íntegramente con computación Rust local.
- Las llamadas a LLM externo solo se activan si están presentes las variables de entorno (`GROQ_API_KEY` o `OPENAI_API_KEY`), con fallback automático y seguro a generadores de plantillas determinísticos locales.

---

## 3. Requerimientos No Funcionales (RNF)

- **Latencia de encolado**: < 5ms para recepción y asignación de tareas a subagentes.
- **Concurrencia Segura**: Sin deadlocks utilizando `Arc<RwLock<_>>` y canales `tokio::sync::mpsc`.
- **Compatibilidad**: Integración limpia con el Dashboard IDE (`/ide`) y los contratos vigentes de `AGENTS.md`.
- **Idioma**: Respuestas de auditoría, logs y reportes estructurados en español según directrices del repo.
