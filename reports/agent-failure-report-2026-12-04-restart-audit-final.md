# Agent Failure Report — 2026-12-04

Fuente: `rust-prediction-sidecar/data/agent_perf.jsonl` (18038 ejecuciones); registry: `rust-autonomous-sidecar/src/agent_contracts.rs` (53 agentes).

Cobertura temporal: 2/18038 filas con timestamp; 18036 filas históricas sin fecha verificable.
Periodo observable solo en filas timestamped: 2026-12-04T21:08:09.014Z — 2026-12-04T21:10:53.439Z.

**Clasificación**: caller_error, agent_error e infra_error se cuentan por separado. Los fallos sin `failure_kind` quedan como `unclassified`; no se atribuyen al agente por defecto.

| Agente | exec | fallos | ok% | caller | agent | infra | sin clasificar | ms prom |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| WiringAuditAgent | 2696 | 467 | 83% | 0 | 0 | 0 | 467 | 5753 |
| UnitTestAgent | 1603 | 170 | 89% | 0 | 0 | 0 | 170 | 58113 |
| WebSearchAgent | 1143 | 98 | 91% | 0 | 0 | 0 | 98 | 15486 |
| CodeGenerationAgent | 115 | 82 | 29% | 4 | 0 | 0 | 78 | 96804 |
| ChronosAgent | 158 | 80 | 49% | 4 | 0 | 0 | 76 | 29 |
| DuoOrchestrator | 77 | 73 | 5% | 0 | 0 | 0 | 73 | 77095 |
| SecurityTestAgent | 348 | 73 | 79% | 0 | 0 | 0 | 73 | 23113 |
| DocumentationAgent | 1070 | 66 | 94% | 0 | 0 | 0 | 66 | 4474 |
| DocsVerifierAgent | 65 | 34 | 48% | 0 | 0 | 0 | 34 | 2802 |
| E2ETestAgent | 30 | 30 | 0% | 0 | 0 | 0 | 30 | 57973 |
| RepoInspectorAgent | 492 | 23 | 95% | 0 | 0 | 0 | 23 | 8493 |
| CasinoGameAgent | 824 | 20 | 98% | 0 | 0 | 0 | 20 | 529 |
| SecurityAgent | 67 | 19 | 72% | 0 | 0 | 0 | 19 | 10 |
| WorkspaceWriterAgent | 47 | 17 | 64% | 3 | 0 | 0 | 14 | 4 |
| PredictionValidationAgent | 1693 | 12 | 99% | 0 | 0 | 0 | 12 | 14359 |
| CompilerFixAgent | 22 | 11 | 50% | 0 | 0 | 0 | 11 | 15848 |
| DiffReviewAgent | 21 | 9 | 57% | 0 | 0 | 0 | 9 | 45005 |
| CompassAgent | 574 | 8 | 99% | 0 | 0 | 0 | 8 | 6440 |
| PatchAgent | 61 | 8 | 87% | 0 | 0 | 0 | 8 | 14 |
| MigrationValidatorAgent | 17 | 7 | 59% | 0 | 0 | 0 | 7 | 8 |
| FusionDelegateAgent | 943 | 6 | 99% | 0 | 0 | 0 | 6 | 1297 |
| IntegrationTestAgent | 17 | 6 | 65% | 0 | 0 | 0 | 6 | 60140 |
| CodeAnalysisAgent | 63 | 5 | 92% | 0 | 0 | 0 | 5 | 763 |
| DebtTrackerAgent | 178 | 5 | 97% | 0 | 0 | 0 | 5 | 4231 |
| EnvMeshAgent | 279 | 3 | 99% | 0 | 0 | 0 | 3 | 10334 |

## Cobertura del registry

- Agentes sin ejecuciones registradas: 0.
- Fallos: 1359; caller_error: 11; agent_error: 0; infra_error: 0; sin clasificar: 1348.
- Proporción caller_error entre fallos clasificados: 100%.

## Correlación con tareas retenidas

- Fuente: `.agents/data/async_tasks.json` (200 tareas retenidas).
- Fallos sin clasificar correlacionados por `task_id` con tareas fallidas retenidas: 9/1348.
- Fallos sin clasificar con `task_id` presente: 369/1348.
- Agente y código de respuesta: `CodeGenerationAgent/EXECUTION_FAILED`=9.
- Códigos guardados en la respuesta: `EXECUTION_FAILED`=9.
- Tareas correlacionadas con `created_at` o `completed_at` válidos: 9/9.
- Filas JSONL históricas no modificadas; los códigos genéricos no se convierten en caller/agent/infra: continúan como sin clasificar salvo que una fuente identifique la causa.
- Rango de fechas recuperable solo por join de task_id: 2026-12-04T01:49:59.042Z — 2026-12-04T18:22:45.236Z.
