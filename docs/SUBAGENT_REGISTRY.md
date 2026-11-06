# SUBAGENT REGISTRY — rust-autonomous-sidecar (verificado 2026-11-06)

Registry ejecutable: `rust-autonomous-sidecar/src/subagents/mod.rs` (`AgentRegistry::new`).
Health endpoint: `GET /health` → `subagents_count: 11` (puerto default 8084).

## Los 11 agentes registrados

| #   | Agente                    | Archivo                                    | Estado                                                                                                                                            |
| --- | ------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | AutoDiscoveryAgent        | `subagents/autodiscovery.rs`               | REAL — escanea deps/tests/config/security/debt; excluye node_modules/target/dirs ocultos (fix Ola 3)                                              |
| 2   | SecurityAgent             | `subagents/security_agent.rs`              | REAL — wrapper GUARDIAN                                                                                                                           |
| 3   | TestExecutionAgent        | `subagents/test_execution_agent.rs`        | REAL (2026-11-06) — OMNI-TEST (análisis impacto/flaky) + ejecución real de tests con `target_path` (cargo/npm/pytest/go, timeout, exit code real) |
| 4   | DocumentationAgent        | `subagents/documentation_agent.rs`         | REAL                                                                                                                                              |
| 5   | InsightsAgent             | `subagents/predictions.rs`                 | REAL (2026-11-06) — Ollama `byebut-mistral` + RAG canónico; antes `[SIMULATED]`                                                                   |
| 6   | TechnologyAgent           | `subagents/predictions.rs`                 | REAL (2026-11-06) — Ollama `byebut-mistral` + RAG canónico; antes `[SIMULATED]`                                                                   |
| 7   | NexusAgent                | `subagents/nexus_agent.rs`                 | REAL — routing/mesh                                                                                                                               |
| 8   | DebtTrackerAgent          | `subagents/debt_tracker.rs`                | REAL — wrapper DIANA (`rust-shared-modules::diana`)                                                                                               |
| 9   | AutoRepairAgent           | `subagents/auto_repair_agent.rs`           | REAL — findings estilo SPARK                                                                                                                      |
| 10  | PlanningAgent             | `subagents/planning_agent.rs`              | REAL — realineado al registry; mapea asignaciones aspiracionales a agentes reales                                                                 |
| 11  | PredictionValidationAgent | `subagents/prediction_validation_agent.rs` | REAL — valida predictores, política NO ESPECULACIÓN                                                                                               |

## Reglas para consumidores del registry

- **NO existen** `PredictionsAgent`, `CodeGenerationAgent`, `CodeAnalysisAgent`, `DocumentWriterAgent`, `DataVizAgent` como agentes ejecutables del sidecar — son nombres aspiracionales del metadata registry (`agent_registry.rs`) o de crates legacy (`rust-sidecar`).
- **Los 11 agentes registrados son REALES** (2026-11-06): InsightsAgent y TechnologyAgent migrados a Ollama `byebut-mistral` + RAG canónico; TestExecutionAgent ejecuta tests reales vía `target_path`.
- Siguen `[SIMULATED]` (NO registrados en `SubagentOrchestrator`): `PredictionsAgent`, `WorkflowAgent`, `CreativityAgent`, `MarketAgent` (`predictions.rs`), `UnitTestAgent` e `IntegrationTestAgent`/`E2ETestAgent`/etc (`testing.rs`). Sus outputs llevan `"simulated": true` — no citarlos como resultados reales ni alimentar datasets.
- `CodeQualityAgent` está deshabilitado (dependencias faltantes) — `DebtTrackerAgent` cubre deuda técnica vía DIANA.
