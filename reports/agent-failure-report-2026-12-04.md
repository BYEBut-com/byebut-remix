# Agent Failure Report — 2026-12-04

Fuente: `rust-prediction-sidecar/data/agent_perf.jsonl` (17733 ejecuciones)

**Regla de lectura**: `caller%` = % de fallos clasificados `caller_error` (params inválidos, capability, overwrite — culpa del que llama). El resto son `agent_error` (el agente falló de verdad).

| Agente | exec | fallos | ok% | caller% de fallos | ms prom |
|---|---|---|---|---|---|
| WiringAuditAgent | 2667 | 467 | 82% | 0% | 5699 |
| UnitTestAgent | 1584 | 168 | 89% | 0% | 57781 |
| WebSearchAgent | 1132 | 98 | 91% | 0% | 15603 |
| ChronosAgent | 146 | 80 | 45% | 5% | 29 |
| CodeGenerationAgent | 107 | 78 | 27% | 5% | 103246 |
| SecurityTestAgent | 344 | 73 | 79% | 0% | 23083 |
| DuoOrchestrator | 77 | 73 | 5% | 0% | 77095 |
| DocumentationAgent | 1059 | 66 | 94% | 0% | 4494 |
| DocsVerifierAgent | 50 | 33 | 34% | 0% | 2581 |
| E2ETestAgent | 24 | 24 | 0% | 0% | 55162 |
| RepoInspectorAgent | 492 | 23 | 95% | 0% | 8493 |
| CasinoGameAgent | 813 | 20 | 98% | 0% | 523 |
| SecurityAgent | 64 | 19 | 70% | 0% | 10 |
| WorkspaceWriterAgent | 47 | 17 | 64% | 18% | 4 |
| PredictionValidationAgent | 1672 | 12 | 99% | 0% | 14378 |
| CompilerFixAgent | 21 | 11 | 48% | 0% | 16602 |
| DiffReviewAgent | 15 | 9 | 40% | 0% | 62021 |
| PatchAgent | 60 | 8 | 87% | 0% | 14 |
| CompassAgent | 563 | 8 | 99% | 0% | 6480 |
| MigrationValidatorAgent | 15 | 7 | 53% | 0% | 9 |
| FusionDelegateAgent | 932 | 6 | 99% | 0% | 1311 |
| IntegrationTestAgent | 17 | 6 | 65% | 0% | 60140 |
| DebtTrackerAgent | 170 | 5 | 97% | 0% | 3122 |
| CodeAnalysisAgent | 63 | 5 | 92% | 0% | 763 |
| EnvMeshAgent | 274 | 3 | 99% | 0% | 10450 |

## Hallazgos

- Fallos totales en top 25: 1319; caller_error total: 11 (1% — **la gran mayoría de los fallos son del agente, no del caller**.
- Agentes con ok% < 50: ChronosAgent (45%, 80 fallos), CodeGenerationAgent (27%, 78 fallos), DuoOrchestrator (5%, 73 fallos), DocsVerifierAgent (34%, 33 fallos), E2ETestAgent (0%, 24 fallos), CompilerFixAgent (48%, 11 fallos), DiffReviewAgent (40%, 9 fallos).
- Con 0 ejecuciones exitosas en perf: E2ETestAgent.

## Recomendación

Priorizar fixes de agente (no de callers) para los de ok% < 50. caller_error <5% generalizado ⇒ el pipeline de validación de contratos funciona; el problema es capacidad real de los agentes.
