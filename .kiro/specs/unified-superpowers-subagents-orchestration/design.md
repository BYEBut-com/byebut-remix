# Documento de Diseño: Orquestación Unificada de Superpoderes y Subagentes Rust

**Feature**: `unified-superpowers-subagents-orchestration`  
**Arquitectura**: Multi-Agent Event-Driven Sidecar con Task Queue Asíncrona  
**Crate**: `byebut-sidecar` (Rust)

---

## 1. Arquitectura General del Sistema

```
                  ┌─────────────────────────────────────────┐
                  │          IDE Dashboard (/ide)           │
                  │       & Express Backend (:3002)         │
                  └────────────────────┬────────────────────┘
                                       │ HTTP / WebSocket (:8080)
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │             Actix-Web REST              │
                  │    /api/v1/subagents/* & /autonomous/*  │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │          SubagentOrchestrator           │
                  │      (Concurrent Task Queue & Reg)      │
                  └──────┬──────────────┬─────────────┬─────┘
                         │              │             │
        ┌────────────────▼──┐    ┌──────▼──────┐   ┌──▼────────────────┐
        │ Generator Subagents│    │ Predictions │   │ Testing & Invest. │
        │ (React, Next, SQL)│    │ (7 Motores) │   │ (AST, Lint, k6)   │
        └───────────────────┘    └─────────────┘   └───────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │       Extraordinary Orchestrator        │
                  │   (21 Superpoderes + Nervio Bridge)     │
                  └─────────────────────────────────────────┘
```

---

## 2. Componentes Clave

### 2.1 SubagentOrchestrator (`src/autonomous/subagents/mod.rs`)

- **Estructura**:
  - `registry: Arc<RwLock<HashMap<String, Box<dyn Subagent + Send + Sync>>>>`
  - `task_queue: Arc<RwLock<VecDeque<Task>>>`
  - `active_tasks: Arc<RwLock<HashMap<String, Task>>>`
  - `results: Arc<RwLock<HashMap<String, SubagentResult>>>`
  - `semaphore: Arc<Semaphore>` (limita a `max_concurrency` simultáneos)
- **Ciclo de Vida**:
  - Inicializado durante el boot de `main.rs`.
  - Hilo de orquestación en segundo plano (`tokio::spawn(orchestrator.run())`) que despacha tareas continuamente según prioridad (`Critical` → `High` → `Normal` → `Low`) y capacidades requeridas.

### 2.2 Integración con los 21 Superpoderes

Los 21 superpoderes se conectan de la siguiente manera:

1. **Local AI / Intelligence Engine**: Sirve como clasificador determinístico y evaluador NLP local para los subagentes.
2. **Rule Engine**: Aplica validaciones de AST sin requerir llamadas externas.
3. **Crypto Envelope**: Firma y verifica tokens de autorización para tareas de subagentes.
4. **CO2 Tracker**: Mide el impacto energético y huella de cómputo de la ejecución de subagentes.
5. **Security Sentry**: Bloquea rutas protegidas del filesystem contra modificaciones no autorizadas.
6. **Predictions Engines (7)**: Proporcionan análisis estático, detección de deuda técnica, prevención de errores y sugerencias de diseño.
7. **Autonomous Developer Agent Modules**: `web_browser`, `git_operations`, `command_executor`, `code_generator`, `debugger`, `iterative_refinement`.

---

## 3. Contratos de API (`src/api/subagents.rs`)

### 3.1 `POST /api/v1/subagents/task`

**Request Payload**:

```json
{
  "description": "Análisis de deuda técnica y líneas largas",
  "parameters": {
    "target_path": "src/modules"
  },
  "priority": 2,
  "required_capability": "static_analysis"
}
```

**Response (202 Accepted)**:

```json
{
  "status": "queued",
  "task_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "queue_position": 1,
  "estimated_start_ms": 50
}
```

### 3.2 `GET /api/v1/subagents/task/{id}`

**Response (200 OK)**:

```json
{
  "task_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "status": "completed",
  "assigned_subagent": "CodeAnalysisAgent",
  "duration_ms": 142,
  "result": {
    "analysis_type": "static_analysis",
    "metrics": {
      "files_analyzed": 12,
      "total_lines": 3450,
      "complexity_score": 0.3
    },
    "suggestions": []
  }
}
```

### 3.3 `GET /api/v1/subagents/metrics`

**Response (200 OK)**:

```json
{
  "registered_subagents": 22,
  "tasks_queued": 0,
  "tasks_running": 1,
  "tasks_completed": 48,
  "tasks_failed": 0,
  "average_duration_ms": 115
}
```
