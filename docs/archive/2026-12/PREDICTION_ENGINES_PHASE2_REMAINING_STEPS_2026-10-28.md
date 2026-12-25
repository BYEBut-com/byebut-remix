> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Prediction Engines - Fase 2: Pasos Pendientes

**Fecha**: 2026-10-28
**Estado**: 🟡 70% Completado
**Pasos Restantes**: 5

---

## 🎯 Resumen de Estado Actual

La Fase 2 está al 70% de completitud. La infraestructura base está implementada:

- ✅ API de NEXUS expuesta en gateway
- ✅ Health checks periódicos
- ✅ Auto-healing automático
- ✅ Cliente de heartbeat para sidecars
- ✅ Scripts de orquestación

**Faltan**:

- 🟡 Ejecución real de tareas en subagentes
- 🟡 CHRONOS para optimización de builds
- 🟡 Suite de tests de integración
- 🟡 Simulación de fallos de agentes
- 🟡 Benchmark de performance

---

## 📋 Plan de Implementación de Pasos Pendientes

### Paso 1: Ejecución Real de Tareas en Subagentes

**Objetivo**: Los subagentes deben recibir, procesar y retornar resultados de tareas.

**Arquitectura Requerida**:

````Gateway → Task Request → NEXUS Router → Subagent → Process → Result → Gateway

```text
**Implementación**:

1. **Definir protocolo de tareas** en `rust-shared-modules/src/nexus/task_protocol.rs`:
   ```rust
   pub struct TaskRequest {
       pub task_id: String,
       pub task_type: TaskType,
       pub payload: serde_json::Value,
       pub timeout_ms: u64,
   }

   pub struct TaskResponse {
       pub task_id: String,
       pub result: serde_json::Value,
       pub success: bool,
       pub error: Option<String>,
       pub execution_time_ms: u64,
   }

   pub enum TaskType {
       DebtScan,
       SecurityAudit,
       PerformanceProfile,
       MediaGeneration,
       Prediction,
   }
````

1. **Implementar cola de tareas** en cada sidecar:
   - Cada sidecar debe tener un endpoint `/tasks/poll`
   - El sidecar consulta periódicamente por tareas pendientes
   - Procesa la tarea y envía el resultado al gateway

1. **Extender API del gateway**:
   - `POST /api/gateway/nexus/tasks/submit` - Submit task to queue
   - `GET /api/gateway/nexus/tasks/{task_id}` - Get task status
   - `POST /api/gateway/nexus/tasks/{task_id}/result` - Submit task result

**Archivos a Crear/Modificar**:

- `rust-shared-modules/src/nexus/task_protocol.rs` (NUEVO)
- `rust-prediction-sidecar/src/api/tasks.rs` (NUEVO)
- `rust-dev-core-gateway/src/api/tasks.rs` (NUEVO)
- Cada sidecar debe implementar endpoint `/tasks/poll`

**Estimación**: 4-6 horas

---

### Paso 2: Configurar CHRONOS para Optimización de Builds

**Objetivo**: Integrar CHRONOS con builds de Cargo para optimización real.

**Implementación**:

1. **Crear plugin de Cargo** que use CHRONOS:
   - `chronos-build-plugin` - Plugin personalizado de Cargo
   - Analiza `Cargo.toml` y `Cargo.lock`
   - Genera DAG de dependencias
   - Ejecuta compilación paralela

1. **Integrar con BICC cache**:
   - Cache de dependencias ya implementado en BICC
   - CHRONOS debe consultar BICC antes de compilar
   - Si dependencia está cacheada, usar versión cacheada

1. **Hook en workflow de CI/CD**:
   - Usar `cargo chronos-build` en lugar de `cargo build`
   - Reportar métricas de optimización
   - Comparar tiempo vs build secuencial

**Archivos a Crear/Modificar**:

- `chronos-build-plugin/` (NUEVO - crate separado)
- `rust-shared-modules/src/chronos/cargo_integration.rs` (NUEVO)
- `.github/workflows/prediction-engines-ci.yml` (MODIFICAR - usar CHRONOS)

**Estimación**: 6-8 horas

---

### Paso 3: Crear Suite de Tests de Integración

**Objetivo**: Verificar que la malla de subagentes funcione correctamente end-to-end.

**Tests Requeridos**:

1. **Test de Registro de Agentes**:

   ```rust
   #[tokio::test]
   async fn test_agent_registration() {
       // Registrar agente
       // Verificar que aparezca en lista
       // Verificar capabilities
   }
   ```

1. **Test de Routing de Tareas**:

   ```rust
   #[tokio::test]
   async fn test_task_routing() {
       // Submit tarea con capability específica
       // Verificar que se rutea al agente correcto
       // Verificar score de routing
   }
   ```

1. **Test de Auto-Healing**:

   ```rust
   #[tokio::test]
   async fn test_auto_healing() {
       // Registrar agente
       // Detener heartbeat
       // Esperar timeout
       // Verificar que se marque como Offline
       // Reanudar heartbeat
       // Verificar que se recupere
   }
   ```

1. **Test de Health Checks**:
   ```rust
   #[tokio::test]
   async fn test_health_checks() {
       // Iniciar health monitor
       // Esperar 2 ciclos de checks
       // Verificar logs de health
   }
   ```

**Archivos a Crear**:

- `rust-dev-core-gateway/tests/integration_nexus.rs` (NUEVO)
- `rust-dev-core-gateway/tests/integration_tasks.rs` (NUEVO)

**Estimación**: 4-6 horas

---

### Paso 4: Simular Fallos de Agentes

**Objetivo**: Verificar que el sistema maneje fallos gracefully.

**Escenarios de Fallo**:

1. **Sidecar crash mid-task**:
   - Submit tarea a agente
   - Matar proceso del sidecar
   - Verificar que gateway detecte fallo
   - Verificar que tarea se re-rutee a otro agente

1. **Gateway crash**:
   - Detener gateway
   - Verificar que sidecars continúen operativos
   - Reanudar gateway
   - Verificar que se recupere estado

1. **Network partition**:
   - Simular desconexión entre gateway y sidecar
   - Verificar timeout handling
   - Verificar reintentos

**Implementación**:

- Script `tests/simulate-failure-scenarios.ps1`
- Tests de integración que simulan fallos
- Verificación de logs y métricas

**Archivos a Crear**:

- `tests/simulate-failure-scenarios.ps1` (NUEVO)
- `rust-dev-core-gateway/tests/failure_scenarios.rs` (NUEVO)

**Estimación**: 3-4 horas

---

### Paso 5: Benchmark de Performance

**Objetivo**: Medir y comparar performance de la malla vs ejecución monolítica.

**Métricas a Medir**:

1. **Latencia de Routing**:
   - Tiempo desde submit task hasta que llega al agente
   - Target: < 10ms

1. **Throughput de Tareas**:
   - Tareas por segundo que puede procesar la malla
   - Comparar vs ejecución monolítica

1. **Escalabilidad**:
   - Agregar más agentes y medir throughput
   - Verificar que scale linealmente

1. **Overhead de Orquestación**:
   - Tiempo extra agregado por NEXUS routing
   - Target: < 5% overhead

**Implementación**:

- Benchmark suite en `benches/nexus_performance.rs`
- Comparación directa monolito vs malla
- Reporte de métricas

**Archivos a Crear**:

- `rust-dev-core-gateway/benches/nexus_performance.rs` (NUEVO)
- `docs/PREDICTION_ENGINES_BENCHMARK_RESULTS_2026-10-28.md` (NUEVO)

**Estimación**: 4-5 horas

---

## 📊 Resumen de Estimaciones

| Paso                     | Estimación | Prioridad |
| ------------------------ | ---------- | --------- |
| Ejecución real de tareas | 4-6h       | Alta      |
| CHRONOS para builds      | 6-8h       | Media     |
| Tests de integración     | 4-6h       | Alta      |
| Simulación de fallos     | 3-4h       | Media     |
| Benchmark de performance | 4-5h       | Baja      |

**Total Estimado**: 21-29 horas (3-4 días de trabajo)

---

## 🎯 Estrategia Recomendada

**Orden de Implementación**:

1. **Primero**: Tests de integración (4-6h)
   - Esencial para validar que la infraestructura base funcione
   - Facilitará debugging de pasos posteriores

1. **Segundo**: Ejecución real de tareas (4-6h)
   - Core functionality de la malla
   - Requerido para otros pasos

1. **Tercero**: Simulación de fallos (3-4h)
   - Valida resiliencia del sistema
   - Relativamente rápido una vez que tasks funcionan

1. **Cuarto**: Benchmark de performance (4-5h)
   - Nice-to-have para medir éxito
   - Puede ser incremental

1. **Quinto**: CHRONOS para builds (6-8h)
   - Más complejo, separado de NEXUS
   - Puede ser fase separada

---

## 🔗 Referencias

- **Documentación Fase 2**: <ref_file file="C:\Users\byebu\Desktop\ByeBut Remix\docs\PREDICTION_ENGINES_PHASE2_IMPLEMENTATION_2026-10-28.md" />
- **API de NEXUS**: <ref_file file="C:\Users\byebu\Desktop\ByeBut Remix\rust-dev-core-gateway\src\api\nexus.rs" />
- **Health Monitor**: <ref_file file="C:\Users\byebu\Desktop\ByeBut Remix\rust-dev-core-gateway\src\health_monitor.rs" />
- **Heartbeat Client**: <ref_file file="C:\Users\byebu\Desktop\ByeBut Remix\rust-shared-modules\src\nexus\heartbeat_client.rs" />

---

## ✅ Checklist de Pasos Pendientes

- [ ] Definir protocolo de tareas (TaskRequest/TaskResponse)
- [ ] Implementar cola de tareas en cada sidecar
- [ ] Extender API del gateway con endpoints de tareas
- [ ] Crear plugin de Cargo CHRONOS
- [ ] Integrar CHRONOS con BICC cache
- [ ] Hook CHRONOS en workflow de CI/CD
- [ ] Test de registro de agentes
- [ ] Test de routing de tareas
- [ ] Test de auto-healing
- [ ] Test de health checks
- [ ] Script de simulación de fallos
- [ ] Tests de escenarios de fallo
- [ ] Benchmark suite de performance
- [ ] Reporte de métricas de benchmark

---

**Estado**: 🟡 **Fase 2: Plan de Pasos Pendientes Documentado**

La infraestructura base de la Fase 2 está completa (70%). Los 5 pasos restantes están claramente definidos con estimaciones y estrategia de implementación. El trabajo restante se estima en 21-29 horas (3-4 días).

**Próximo Paso Recomendado**: Comenzar con tests de integración para validar la infraestructura base antes de implementar ejecución real de tareas.

**Generado con**: Devin - AI Coding Assistant
**Timestamp**: 2026-10-28T11:00:00Z
**Estado**: 🟡 Plan documentado
