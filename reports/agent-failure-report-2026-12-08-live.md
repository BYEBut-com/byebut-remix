# Agent Failure Report — 2026-12-08

Fuente: `rust-prediction-sidecar/data/agent_perf.jsonl` (11715 ejecuciones); registry: `rust-autonomous-sidecar/src/agent_contracts.rs` (55 agentes).

Cobertura temporal: 3428/11715 filas con timestamp; 8287 filas históricas sin fecha verificable.
Periodo observable solo en filas timestamped: 2026-12-04T21:08:09.014Z — 2026-12-08T03:01:39.746Z.

**Clasificación**: caller_error, agent_error e infra_error se cuentan por separado. Los fallos sin `failure_kind` quedan como `unclassified`; no se atribuyen al agente por defecto.

| Agente | exec | fallos | ok% | caller | agent | infra | sin clasificar | ms prom |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| UnitTestAgent | 601 | 179 | 70% | 0 | 124 | 0 | 55 | 37944 |
| CodeGenerationAgent | 166 | 112 | 33% | 16 | 2 | 0 | 94 | 67554 |
| DuoOrchestrator | 95 | 90 | 5% | 0 | 17 | 0 | 73 | 71942 |
| ChronosAgent | 238 | 80 | 66% | 4 | 0 | 0 | 76 | 25 |
| SecurityTestAgent | 387 | 73 | 81% | 0 | 0 | 0 | 73 | 24367 |
| DocsVerifierAgent | 204 | 35 | 83% | 1 | 0 | 0 | 34 | 7925 |
| E2ETestAgent | 30 | 30 | 0% | 0 | 0 | 0 | 30 | 57973 |
| RepoInspectorAgent | 524 | 27 | 95% | 0 | 4 | 0 | 23 | 8024 |
| WorkspaceWriterAgent | 50 | 20 | 60% | 3 | 0 | 0 | 17 | 4 |
| SecurityAgent | 69 | 19 | 72% | 0 | 0 | 0 | 19 | 20 |
| PatchAgent | 71 | 14 | 80% | 0 | 0 | 0 | 14 | 12 |
| CompassAgent | 541 | 12 | 98% | 0 | 1 | 0 | 11 | 6722 |
| PredictionValidationAgent | 583 | 12 | 98% | 0 | 0 | 0 | 12 | 12468 |
| WebSearchAgent | 543 | 12 | 98% | 0 | 0 | 0 | 12 | 5219 |
| WiringAuditAgent | 670 | 12 | 98% | 0 | 3 | 0 | 9 | 9737 |
| CompilerFixAgent | 39 | 11 | 72% | 0 | 0 | 0 | 11 | 8940 |
| DocumentationAgent | 543 | 11 | 98% | 0 | 0 | 0 | 11 | 3510 |
| DiffReviewAgent | 46 | 10 | 78% | 0 | 1 | 0 | 9 | 28595 |
| FusionDelegateAgent | 546 | 8 | 99% | 0 | 1 | 0 | 7 | 2248 |
| CodeAnalysisAgent | 68 | 7 | 90% | 0 | 2 | 0 | 5 | 716 |

## Cobertura del registry

- Agentes sin ejecuciones registradas: 0.
- Fallos: 840; caller_error: 24; agent_error: 165; infra_error: 0; sin clasificar: 651.
- Sin clasificar: failure_kind ausente=651; explícito unclassified=0; valor no reconocido=0.
- Proporción caller_error entre fallos clasificados: 13%.

## Correlación con tareas retenidas

- Fuente: `.agents/data/async_tasks.json` (170 tareas retenidas).
- Fallos sin clasificar correlacionados por `task_id` con tareas fallidas retenidas: 0/651.
- Fallos sin clasificar con `task_id` presente: 405/651.
- Agente y código de respuesta: ninguno.
- Códigos guardados en la respuesta: ninguno.
- Tareas correlacionadas con `created_at` o `completed_at` válidos: 0/0.
- Filas JSONL históricas no modificadas; los códigos genéricos no se convierten en caller/agent/infra: continúan como sin clasificar salvo que una fuente identifique la causa.
- El store retenido no aporta fechas válidas para los fallos correlacionados.
