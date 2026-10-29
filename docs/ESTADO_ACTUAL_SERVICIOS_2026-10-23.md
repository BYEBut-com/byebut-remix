# Estado Actual de Servicios - 2026-10-23

**Fecha**: 2026-10-23
**Hora**: 08:56 UTC

---

## 📊 Servicios Activos

| Servicio                | Puerto | PID   | Estado                     | Respuesta /health |
| ----------------------- | ------ | ----- | -------------------------- | ----------------- |
| rust-sidecar-core       | 8080   | 15156 | ✅ Activo                  | healthy           |
| rust-autonomous-sidecar | 8084   | 11800 | ⚠️ Activo pero no responde | Timeout           |
| rust-media-sidecar      | 8083   | -     | ❌ Inactivo                | -                 |
| rust-prediction-sidecar | 8087   | -     | ❌ Inactivo                | -                 |
| rust-sidecar original   | -      | -     | ❌ No corriendo            | -                 |

---

## 🔍 Observaciones

### 1. Puerto 8080 - rust-sidecar-core (NO el monolito original)

El proceso corriendo en el puerto 8080 es `rust-sidecar-core.exe`, NO el monolito original `byebut-sidecar.exe`.

**Respuesta de /health**:

````json
{
  "status": "healthy",
  "service": "rust-sidecar-core",
  "version": "0.1.0",
  "timestamp": "2026-10-23T08:56:27.611348700+00:00",
  "dependencies": [
    {
      "name": "rust-media-sidecar",
      "status": "healthy",
      "version": "0.1.0",
      "timestamp": "2026-10-23T08:56:27.610944300Z"
    }
  ]
}

```text
**Implicación**: El rust-sidecar-core (puerto 8090 en el plan) está corriendo en el puerto 8080, reemplazando al monolito original.

### 2. Puerto 8084 - rust-autonomous-sidecar

El proceso está corriendo pero no responde a `/health`. Posibles causas:

- El health check endpoint no está implementado
- El servicio está en modo de inicialización
- Hay un problema de configuración

### 3. Puerto 8083 - rust-media-sidecar

No está corriendo, pero rust-sidecar-core reporta que está healthy como dependencia. Esto es inconsistente.

---

## 🚀 Cómo Probar el IDE Ahora

### Opción 1: Solo Backend + Frontend (Sin sidecars Rust)

```bash
# Terminal 1: Express Backend

cd server
npm run dev:server

# Terminal 2: Next.js Frontend

cd landing-next
npm run dev

```text
**Ventajas**: Más simple, menos dependencias
**Desventajas**: Sin funcionalidades que requieren Rust sidecars

### Opción 2: Con rust-sidecar-core (8080)

```bash
# rust-sidecar-core ya está corriendo en 8080


cd server
npm run dev:server


cd landing-next
npm run dev

```text
**Ventajas**: 5 Superpoderes + DRP + ESG funcionales
**Desventajas**: Sin Neural Media Studio, sin Autonomous subagents

### Opción 3: Con todos los sidecars Rust

```bash
# Terminal 1: Levantar todos los sidecars

powershell -ExecutionPolicy Bypass -File scripts/setup/start-all-sidecars.ps1

# Terminal 2: Express Backend

cd server
npm run dev:server

# Terminal 3: Next.js Frontend

cd landing-next
npm run dev

```text
**Ventajas**: Máxima funcionalidad
**Desventajas**: Más complejo, más recursos

---

## 🤖 Orquestación con Subagentes Rust

### Sistema de Subagentes Disponible

El sistema de subagentes está implementado en `rust-sidecar/src/autonomous/subagents/`:

- **42 subagentes especializados** registrados
- **SubagentOrchestrator** con cola de tareas
- **TaskRouter** para enrutamiento inteligente
- **SubagentExecutorEngine** con Git Sandbox
- **CodeExecutionBridge** para aplicar mutaciones
- **WorkspaceWriterAgent** para escribir archivos

### Endpoints Disponibles

```POST /api/v1/subagents/execute      - Ejecutar tarea directamente
POST /api/v1/subagents/task         - Enqueue tarea async
GET  /api/v1/subagents/list         - Listar subagentes registrados
GET  /api/v1/subagents/metrics      - Métricas de ejecución
GET  /api/v1/subagents/health       - Health check
POST /api/v1/subagents/route        - Enrutar tarea a agente específico
POST /api/v1/subagents/executor/run-all-roadmaps - Ejecutar roadmaps
GET  /api/v1/subagents/executor/metrics - Métricas del executor
POST /api/v1/subagents/{task_id}/cancel - Cancelar tarea
GET  /api/v1/subagents/state        - Snapshot del estado interno
WS   /api/v1/subagents/logs/ws      - Streaming de logs en tiempo real

```text
### Restricción Importante

Los endpoints de subagentes están protegidos por `AgentAuth` (loopback only). Solo aceptan requests desde `127.0.0.1`.

### Ejemplo de Uso

```bash
# Listar subagentes registrados

curl [http://127.0.0.1:8080/api/v1/subagents/list](http://127.0.0.1:8080/api/v1/subagents/list)

# Ejecutar tarea con WorkspaceWriterAgent

curl -X POST [http://127.0.0.1:8080/api/v1/subagents/execute](http://127.0.0.1:8080/api/v1/subagents/execute) \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Escribir archivo TypeScript",
    "parameters": {
      "file_path": "src/example.ts",
      "content": "export const hello = () => console.log(\"Hello\");",
      "mode": "create"
    },
    "required_capability": "code_write"
  }'

```text
---

## 📝 Archivos Creados

1. **`scripts/setup/start-all-sidecars.ps1`** - Script para levantar todos los sidecars Rust
2. **`docs/SIDECARS_ARCHITECTURE_GUIDE_2026-10-23.md`** - Guía completa de arquitectura de sidecars
3. **`docs/ESTADO_ACTUAL_SERVICIOS_2026-10-23.md`** - Este documento

---

## 🎯 Próximos Pasos Sugeridos

### Prioridad 1: Probar el IDE

Para probar el IDE ahora mismo:

```bash

cd server
npm run dev:server


cd landing-next
npm run dev

```text
Luego abrir `[http://localhost:3000/ide`](http://localhost:3000/ide`) en el navegador.

### Prioridad 2: Completar Predictive UX del IDE

Tareas pendientes:

- CodeAnalysisAgent hook en Monaco
- Inline hints component
- Smart hover decorations
- Terminal command prediction
- Relevance-based panel ordering

### Prioridad 3: Completar Loops de Aprendizaje del IDE

Tareas pendientes:

- MetaLearningEngine integration
- User style learning hook
- Pattern detection system
- Feedback loop implementation

### Prioridad 4: Diagnosticar 15 Fallos de Suite Next.js

```bash
cd landing-next
npm test

```text
### Prioridad 5: Completar Paridad de Rutas del rust-sidecar-core

Reactivar:

- TickScheduler infrastructure
- TickTask implementations (co2_tracker, drp_orchestrator)
- fatigue_predictor
- Full API handlers
- Swarm integration (opcional)

### Prioridad 6: Re-habilitar Rust Sidecar Original

Aplicar parche para deshabilitar Self-Play Training durante startup.

---

## 🚦 Recomendación Final

**Para probar el IDE ahora mismo**: Usa la Opción 1 (solo Backend + Frontend). Es la más simple y suficiente para probar la interfaz del IDE.

**Para usar funcionalidades que requieren Rust**: Usa la Opción 2 (con rust-sidecar-core en 8080, que ya está corriendo).

**Para máxima funcionalidad**: Usa la Opción 3 (con todos los sidecars Rust usando el script `start-all-sidecars.ps1`).

**Para orquestar con subagentes**: Usa los endpoints `/api/v1/subagents/*` del rust-sidecar (8080) pero recuerda que están protegidos por loopback.
````
