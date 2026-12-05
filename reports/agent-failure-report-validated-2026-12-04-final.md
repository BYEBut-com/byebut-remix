# Agent Failure Report — 2026-12-04

Fuente: `rust-prediction-sidecar/data/agent_perf.jsonl` (17978 ejecuciones); registry: `rust-autonomous-sidecar/src/agent_contracts.rs` (53 agentes).

Freshness temporal no verificable: las filas de la fuente no incluyen timestamp.

**Clasificación**: caller_error, agent_error e infra_error se cuentan por separado. Los fallos sin `failure_kind` quedan como `unclassified`; no se atribuyen al agente por defecto.

| Agente | exec | fallos | ok% | caller | agent | infra | sin clasificar | ms prom |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| WiringAuditAgent | 2689 | 467 | 83% | 0 | 0 | 0 | 467 | 5740 |
| UnitTestAgent | 1598 | 169 | 89% | 0 | 0 | 0 | 169 | 57900 |
| WebSearchAgent | 1140 | 98 | 91% | 0 | 0 | 0 | 98 | 15518 |
| CodeGenerationAgent | 115 | 82 | 29% | 4 | 0 | 0 | 78 | 96804 |
| ChronosAgent | 155 | 80 | 48% | 4 | 0 | 0 | 76 | 28 |
| DuoOrchestrator | 77 | 73 | 5% | 0 | 0 | 0 | 73 | 77095 |
| SecurityTestAgent | 347 | 73 | 79% | 0 | 0 | 0 | 73 | 23084 |
| DocumentationAgent | 1067 | 66 | 94% | 0 | 0 | 0 | 66 | 4480 |
| DocsVerifierAgent | 62 | 34 | 45% | 0 | 0 | 0 | 34 | 2771 |
| E2ETestAgent | 30 | 30 | 0% | 0 | 0 | 0 | 30 | 57973 |
| RepoInspectorAgent | 492 | 23 | 95% | 0 | 0 | 0 | 23 | 8493 |
| CasinoGameAgent | 821 | 20 | 98% | 0 | 0 | 0 | 20 | 530 |

## Cobertura del registry

- Agentes sin ejecuciones registradas: 0.
- Fallos: 1358; caller_error: 11; agent_error: 0; infra_error: 0; sin clasificar: 1347.
- Proporción caller_error entre fallos clasificados: 100%.
