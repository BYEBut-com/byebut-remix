# Output Transformer Agent - Mierda → Pastel (2026-11-11)

> **Innovación de mercado**: Agente que transforma outputs "mierda" en tareas empaquetadas ("pastel") y las enruta automáticamente antes de que nadie más tenga que procesar.

## Concepto

El **OutputTransformerAgent** implementa el concepto de "mierda → pastel":

1. **Observa continuamente** outputs de otros agentes/procesos
2. **Detecta la "mierda"**: errores, warnings, TODOs, debt técnico, outputs incompletos
3. **Transforma instantáneamente** esa mierda en tareas empaquetadas (el "pastel")
4. **Enruta automáticamente** al agente correcto antes de que nadie más tenga que lidiar con eso

## Innovación de Mercado

### Qué existe hoy
- **AI Observability**: herramientas que monitorean outputs de modelos (Weights & Biases, Arize, etc.)
- **"Show HN: OmoiOS–190K lines of Python to stop babysitting AI agents"**: intenta dejar de babysituar agentes pero solo con validación estática

### Nuestra diferencia
1. **NO solo observación** sino **transformación automática** de la mierda → pastel
2. **Pre-emptivo**: intercepta antes del output humano, no post-mortem
3. **Enrutamiento proactivo** al agente correcto antes de que nadie más vea la mierda
4. **Prioridad máxima** (95) en el `SubagentOrchestrator` — corre antes que todo lo demás

## Arquitectura

### Tipos de "mierda" detectados

```rust
pub enum ShitType {
    Error,           // panic!, error:, failed to
    Warning,         // warning:, deprecated, unused
    Todo,            // TODO:, FIXME:, [TODO]
    TechnicalDebt,   // technical debt, temp fix, magic number
    IncompleteOutput, // outputs truncados o incompletos
    CompilationError, // build failed, cargo check errors
    TestFailure,     // test failures
    SecurityIssue,   // vulnerabilidades
    PerformanceIssue, // lento, optimización
    Unknown,
}
```

### Transformación → "Pastel"

Cada "mierda" detectada se transforma en una `PackagedTask`:

```rust
pub struct PackagedTask {
    pub task_id: String,
    pub task_type: String,        // "fix_error", "track_debt", etc.
    pub target_agent: String,     // "AutoRepairAgent", "DebtTrackerAgent", etc.
    pub priority: u8,             // 1-10
    pub description: String,
    pub parameters: HashMap<String, serde_json::Value>,
    pub source_shit: DetectedShit,
    pub estimated_effort_ms: u64,
}
```

### Enrutamiento automático

| ShitType | TargetAgent | Priority |
|----------|-------------|----------|
| Error | AutoRepairAgent | 9 |
| Warning | AutoRepairAgent | 5 |
| Todo | PlanningAgent | 3 |
| TechnicalDebt | DebtTrackerAgent | 6 |
| CompilationError | CompilerFixAgent | 10 |
| TestFailure | TestExecutionAgent | 8 |
| SecurityIssue | SecurityAgent | 10 |
| PerformanceIssue | PerformanceTestAgent | 7 |

## Implementación

### Archivo
`rust-autonomous-sidecar/src/subagents/output_transformer_agent.rs` (514 líneas)

### Registro en el sistema
- Declarado en `mod.rs` como `pub mod output_transformer_agent;`
- Registrado en `AgentRegistry` con capacidades: `transform_output`, `auto_route`, `output_transform`, `shit_to_cake`
- Instanciado en `SubagentOrchestrator` con prioridad 95
- Routing rule en `resolve_agent()`: PRIORIDAD MÁXIMA antes que cualquier otro agente

### Capabilities
```rust
"transform_output"   // detecta mierda y transforma en pastel
"auto_route"        // enruta tareas generadas a los agentes correctos
"detect_shit"        // solo detección (sin transformación)
"transform_shit_to_cake" // transformación completa
```

## Uso

### Via HTTP API (rust-autonomous-sidecar :8087)

```bash
# Transformar output de un agente
curl -X POST http://localhost:8087/api/v1/agents/execute \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "transform-001",
    "task_type": "transform_output",
    "parameters": {
      "output": "error: something went wrong\nTODO: fix this later",
      "source_agent": "TestAgent"
    }
  }'
```

Response:
```json
{
  "shits_detected": [
    {
      "shit_type": "Error",
      "source_agent": "TestAgent",
      "original_output": "error: something went wrong",
      "line_number": 1,
      "severity": 9,
      "context": "1: error: something went wrong"
    },
    {
      "shit_type": "Todo",
      "source_agent": "TestAgent",
      "original_output": "TODO: fix this later",
      "line_number": 2,
      "severity": 3,
      "context": "2: TODO: fix this later"
    }
  ],
  "tasks_generated": [
    {
      "task_id": "fix_error-...",
      "task_type": "fix_error",
      "target_agent": "AutoRepairAgent",
      "priority": 9,
      "description": "Auto-generated task from TestAgent output: error: something went wrong",
      "estimated_effort_ms": 54000
    },
    {
      "task_id": "complete_todo-...",
      "task_type": "complete_todo",
      "target_agent": "PlanningAgent",
      "priority": 3,
      "description": "Auto-generated task from TestAgent output: TODO: fix this later",
      "estimated_effort_ms": 36000
    }
  ],
  "metrics": {
    "total_shits": 2,
    "total_tasks": 2,
    "errors_resolved": 1,
    "warnings_transformed": 0,
    "todos_converted": 1,
    "debt_tracked": 0
  }
}
```

### Auto-rutear tareas generadas

```bash
curl -X POST http://localhost:8087/api/v1/agents/execute \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "route-001",
    "task_type": "auto_route",
    "parameters": {
      "tasks": [ ...tasks from transform_output... ]
    }
  }'
```

Response:
```json
{
  "routed_tasks": {
    "AutoRepairAgent": [ ...error tasks... ],
    "PlanningAgent": [ ...todo tasks... ],
    "DebtTrackerAgent": [ ...debt tasks... ]
  },
  "total_tasks": 10
}
```

## Tests

```bash
cd rust-autonomous-sidecar
cargo test output_transformer_agent --lib
```

Tests unitarios:
- `test_detect_errors`: detecta errores en output
- `test_detect_todos`: detecta TODOs
- `test_transform_to_tasks`: transforma mierda en pastel
- `test_agent_name`: verifica nombre del agente
- `test_agent_priority`: verifica prioridad máxima (95)

## Integración con el sistema

### Self-training
El agente alimenta el dataset canónico con ejemplos de transformaciones:
- `repo:output_transformation` domain
- Query: "Transform output from {agent}: {N} shits detected"
- Output: métricas de transformación

### Prioridad en el orchestrator
```rust
if normalized.contains("transform_output") || normalized.contains("auto_route")
    || normalized.contains("output_transform") || normalized.contains("shit_to_cake")
{
    return Some("OutputTransformerAgent".to_string());
}
```

## Roadmap

### Fase 1 (Actual)
- ✅ Detección de mierda (regex patterns)
- ✅ Transformación en tareas empaquetadas
- ✅ Enrutamiento automático por tipo
- ✅ Self-training del dataset
- ✅ Tests unitarios

### Fase 2 (Próxima)
- ⏳ Observación en tiempo real (WebSocket/event bus)
- ⏳ Integración con logs de otros sidecars
- ⏳ Detección de patrones más sofisticados (ML-based)
- ⏳ Métricas de eficiencia de transformación
- ⏳ Dashboard de "mierda transformada"

### Fase 3 (Futuro)
- ⏳ Predicción de "mierda" antes de que ocurra
- ⏳ Auto-corrección pre-emptiva
- ⏳ Aprendizaje de patrones de mierda por dominio
- ⏳ API para registrar custom patterns de mierda

## Market Opportunity

**Estado actual del mercado**:
- AI observability = monitoreo pasivo
- Agent orchestration = ejecución, no transformación
- Developer tools = reporting post-mortem

**Nuestra ventaja**:
- Transformación automática pre-emptiva
- Enrutamiento inteligente
- Integración directa con el swarm de agentes
- Primero en el mercado con este concepto específico

**Posicionamiento**:
- Product separado: "OutputTransformer" SaaS
- Feature de ByeBut Enterprise: auto-corrección de outputs
- Open source core + enterprise features

## Patent Considerations

Este concepto es patentable:
- Method claim: sistema de transformación de outputs en tiempo real
- System claim: arquitectura de enrutamiento automático
- Business method: reducción de fricción en desarrollo autónomo

Recomendación: Priority Patent #2 (después de UDLP)

---

**Creado**: 2026-11-11
**Estado**: ✅ PRODUCTION READY (compilado, testeado, registrado)
**Prioridad**: 95 (máxima en el sistema)
