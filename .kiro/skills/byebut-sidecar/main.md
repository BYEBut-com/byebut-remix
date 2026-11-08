# ByeBut Autonomous Sidecar Skill

## Overview

Esta skill te permite orquestar **delegación paralela de tareas** a tu `rust-autonomous-sidecar` (puerto 8084) con 21 agentes autónomos y training concurrente.

El sidecar expone una API REST que coordina:

- **NexusAgent**: Orquestador principal
- **DebtTrackerAgent**: Análisis de código y auditorías
- **AutoDiscoveryAgent**: Escaneo de filesystem
- **AutoRepairAgent**: Modificaciones de código
- **SecurityAgent**: Auditorías de seguridad
- **TestExecutionAgent**: Compilación y tests
- **+ 15 agentes más** para tareas especializadas

---

## 🚀 Operaciones Principales

### 1. Listar Agentes Disponibles

```bash
# Ver capacidades de todos los agentes
GET http://localhost:8084/api/v1/autonomous/capabilities
```

**Uso desde Kiro:**

```
Quiero ver qué agentes están disponibles en el sidecar
```

**Respuesta esperada:**

```json
{
  "agents": [
    {
      "name": "NexusAgent",
      "status": "ready",
      "capabilities": ["orchestration", "routing", "decision-making"],
      "max_concurrent_tasks": 5
    },
    {
      "name": "DebtTrackerAgent",
      "status": "ready",
      "capabilities": ["audit", "metrics", "code-analysis"],
      "max_concurrent_tasks": 3
    }
    ...
  ],
  "total_agents": 21,
  "dataset_examples": 284
}
```

---

### 2. Enviar una Tarea

```bash
# Submitir tarea de tests paralelos
POST http://localhost:8084/api/v1/autonomous/tasks

{
  "task_id": "test-execution-parallel-20261108",
  "task_type": "execute_tests",
  "agent_name": "TestExecutionAgent",
  "priority": "high",
  "params": {
    "workspace": "full",
    "command": "cargo test --workspace",
    "report_format": "json"
  }
}
```

**Uso desde Kiro:**

```
Ejecuta tests en paralelo usando TestExecutionAgent con prioridad alta
```

**Respuesta esperada:**

```json
{
  "task_id": "test-execution-parallel-20261108",
  "status": "submitted",
  "agent": "TestExecutionAgent",
  "created_at": "2026-11-08T10:20:00Z",
  "estimated_duration_ms": 300000
}
```

---

### 3. Monitorear una Tarea

```bash
# Verificar estado de una tarea
GET http://localhost:8084/api/v1/autonomous/tasks/{task_id}
```

**Respuesta esperada:**

```json
{
  "task_id": "test-execution-parallel-20261108",
  "status": "running",
  "agent": "TestExecutionAgent",
  "progress": 45,
  "started_at": "2026-11-08T10:20:00Z",
  "last_heartbeat": "2026-11-08T10:22:15Z",
  "estimated_completion": "2026-11-08T10:25:00Z"
}
```

---

### 4. Stream de Output en Tiempo Real

```bash
# Ver output en vivo
GET http://localhost:8084/api/v1/autonomous/tasks/{task_id}/stream
```

**Uso desde Kiro:**

```
Muéstrame el output en vivo de task-123
```

---

### 5. Listar Todas las Tareas

```bash
# Ver estado de todas las tareas
GET http://localhost:8084/api/v1/autonomous/tasks
```

**Respuesta:**

```json
{
  "tasks": [
    {
      "task_id": "test-execution-parallel-20261108",
      "status": "running",
      "agent": "TestExecutionAgent",
      "progress": 45
    },
    {
      "task_id": "staging-validation-20261108",
      "status": "queued",
      "agent": "NexusAgent",
      "progress": 0
    }
  ],
  "total": 2,
  "completed": 0,
  "running": 1,
  "queued": 1,
  "failed": 0
}
```

---

## 📊 Estrategia de Delegación Paralela

La skill soporta **3 streams de trabajo concurrentes** + training:

### Stream 1: Test Execution

```json
{
  "task_id": "phase-test-execution",
  "task_type": "execute_tests",
  "agent_name": "TestExecutionAgent",
  "priority": "high",
  "params": {
    "command": "cargo test --workspace",
    "capture_output": true,
    "learning_enabled": true
  }
}
```

### Stream 2: Staging Validation

```json
{
  "task_id": "phase-staging-prep",
  "task_type": "validate_environment",
  "agent_name": "AutoDiscoveryAgent",
  "priority": "high",
  "params": {
    "target": "staging",
    "checks": ["dependencies", "config", "secrets"]
  }
}
```

### Stream 3: Production Readiness

```json
{
  "task_id": "phase-prod-readiness",
  "task_type": "security_audit",
  "agent_name": "SecurityAgent",
  "priority": "high",
  "params": {
    "scope": "production",
    "depth": "comprehensive",
    "learning_enabled": true
  }
}
```

**Todos 3 streams ejecutan en paralelo** mientras cada agente aprende de los resultados.

---

## 🎓 Training Concurrente

Mientras las tareas ejecutan, los agentes:

1. **Registran observaciones** (errores, patrones, duración real)
2. **Actualizan modelos** (predictions, thresholds, strategies)
3. **Comparten aprendizaje** (cross-agent learning)
4. **Mejoran futuras predicciones** (feedback loop)

El training ocurre **sin bloquear** la ejecución de tareas.

---

## 🔄 Ciclo Completo: Tests → Staging → Production

### Fase 1: Tests (5-10 min)

1. Submitir `test-execution-parallel`
2. Monitorear progreso
3. Esperar completitud

### Fase 2: Staging Validation (2-3 min) — EN PARALELO

1. Submitir `staging-validation`
2. Verificar readiness checks
3. Capturar métricas

### Fase 3: Production Readiness (2-3 min) — EN PARALELO

1. Submitir `prod-security-audit`
2. Revisar hallazgos
3. Generar approval checklist

**Total tiempo real**: ~5-10 minutos (vs. 20+ si fueran secuenciales)

---

## 💬 Ejemplos de Uso en Chat

### Usar esta skill

#### Ejemplo 1: Iniciar tests en paralelo

```
Inicia ejecución de tests con TestExecutionAgent, monitorea en tiempo real
y dame updates cada minuto
```

#### Ejemplo 2: Delegar 3 streams

```
Orquesta los 3 streams:
- Tests (TestExecutionAgent)
- Staging (AutoDiscoveryAgent)
- Producción (SecurityAgent)

En paralelo, con training concurrente. Muéstrame dashboard de progreso.
```

#### Ejemplo 3: Ver agentes disponibles

```
¿Qué agentes tengo en el sidecar? Dame capacidades de cada uno.
```

#### Ejemplo 4: Stream de output

```
Muéstrame el output en vivo de la tarea test-execution-parallel-20261108
```

---

## 🔗 Endpoints de Referencia

| Operación      | Método | Endpoint                               | Descripción                      |
| -------------- | ------ | -------------------------------------- | -------------------------------- |
| Listar agentes | GET    | `/api/v1/autonomous/capabilities`      | Capacidades de todos los agentes |
| Crear tarea    | POST   | `/api/v1/autonomous/tasks`             | Submitir nueva tarea             |
| Ver tarea      | GET    | `/api/v1/autonomous/tasks/{id}`        | Estado de una tarea              |
| Listar tareas  | GET    | `/api/v1/autonomous/tasks`             | Todas las tareas                 |
| Stream output  | GET    | `/api/v1/autonomous/tasks/{id}/stream` | Output en vivo                   |
| Health check   | GET    | `/health`                              | Verificar sidecar en línea       |

---

## ⚠️ Consideraciones

- **Duración estimada de tests**: 5-10 minutos
- **Staging validation**: 2-3 minutos
- **Production audit**: 2-3 minutos
- **Concurrencia**: Hasta 5 tareas paralelas (limitado por NexusAgent)
- **Training overhead**: <5% de tiempo total

---

## 🚨 Si algo falla

1. **Verifica salud del sidecar**:

   ```
   GET http://localhost:8084/health
   ```

2. **Revisa logs del proceso**:

   ```
   get_process_output terminalId=2 lines=100
   ```

3. **Resubmite la tarea**:
   - La tarea es idempotente si usan mismo `task_id`

4. **Escala a Kiro si es necesario**:
   - Si > 2 fallos, contacta soporte

---

**Skill versión**: 1.0.0  
**Última actualización**: 2026-11-08  
**Sidecar version**: 0.1.0  
**Estado**: ✅ READY
