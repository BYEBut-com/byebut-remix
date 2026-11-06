# SUBAGENT REGISTRY — rust-autonomous-sidecar (verificado 2026-11-06)

Registry ejecutable: `rust-autonomous-sidecar/src/subagents/mod.rs` (`AgentRegistry::new`).
Health endpoint: `GET /health` → `subagents_count: 12` (puerto default 8084).

## Los 12 agentes registrados

| #   | Agente                    | Archivo                                    | Estado                                                                                                                                                          |
| --- | ------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | AutoDiscoveryAgent        | `subagents/autodiscovery.rs`               | REAL — escanea deps/tests/config/security/debt; excluye node_modules/target/dirs ocultos (fix Ola 3)                                                            |
| 2   | SecurityAgent             | `subagents/security_agent.rs`              | REAL — wrapper GUARDIAN                                                                                                                                         |
| 3   | TestExecutionAgent        | `subagents/test_execution_agent.rs`        | REAL (2026-11-06) — OMNI-TEST (análisis impacto/flaky) + ejecución real de tests con `target_path` (cargo/npm/pytest/go, timeout, exit code real)               |
| 4   | DocumentationAgent        | `subagents/documentation_agent.rs`         | REAL                                                                                                                                                            |
| 5   | InsightsAgent             | `subagents/predictions.rs`                 | REAL — Ollama `byebut-mistral` + RAG canónico (`generate_with_rag`)                                                                                             |
| 6   | TechnologyAgent           | `subagents/predictions.rs`                 | REAL — Ollama `byebut-mistral` + RAG canónico                                                                                                                   |
| 7   | NexusAgent                | `subagents/nexus_agent.rs`                 | REAL — routing/mesh                                                                                                                                             |
| 8   | DebtTrackerAgent          | `subagents/debt_tracker.rs`                | REAL — wrapper DIANA (`rust-shared-modules::diana`)                                                                                                             |
| 9   | AutoRepairAgent           | `subagents/auto_repair_agent.rs`           | REAL — findings estilo SPARK                                                                                                                                    |
| 10  | PlanningAgent             | `subagents/planning_agent.rs`              | REAL — realineado al registry; mapea asignaciones aspiracionales a agentes reales                                                                               |
| 11  | PredictionValidationAgent | `subagents/prediction_validation_agent.rs` | REAL — valida predictores, política NO ESPECULACIÓN                                                                                                             |
| 12  | ChronosAgent              | `subagents/chronos_agent.rs`               | REAL — orquestación de builds CHRONOS (DependencyResolver, ConflictDetector, BuildOptimizer, manifest BICC); `auto_workspace` deriva inputs del Cargo.toml raíz |

## Reglas para consumidores del registry

- **NO están registrados** en `SubagentOrchestrator` los structs del panel de predicciones `PredictionsAgent`, `WorkflowAgent`, `CreativityAgent`, `MarketAgent` (`predictions.rs`) — son agentes del PredictionsPanel, no del orchestrator. Desde 2026-11-06 son **REALES** (Ollama `byebut-mistral` + RAG canónico, `"simulated": false`); antes devolvían placeholders.
- **Los 12 agentes registrados son REALES**: InsightsAgent y TechnologyAgent usan Ollama + RAG canónico; TestExecutionAgent ejecuta análisis OMNI-TEST real (`test_execution_agent.rs`); ChronosAgent orquesta builds vía `ChronosIntegration`.
- `testing.rs`: `UnitTestAgent` es REAL (ejecuta el test runner del ecosistema: cargo/npm/pytest/go, timeout, exit code, output tail) pero **no está registrado** — sus helpers `detect_test_command`/`run_test_command`/`parse_test_summary` son usados por `TestExecutionAgent`. Siguen `[SIMULATED]` y no registrados: `IntegrationTestAgent`, `E2ETestAgent`, `PerformanceTestAgent`, `SecurityTestAgent`, `AccessibilityTestAgent`. Sus outputs llevan `"simulated": true` — no citarlos como resultados reales ni alimentar datasets.
- `CodeQualityAgent` está deshabilitado (dependencias faltantes) — `DebtTrackerAgent` cubre deuda técnica vía DIANA.

## Canonical dataset wiring (2026-11-06)

- `predictions.rs` expone `canonical_dataset()` (cache `RwLock<Arc<CanonicalDataset>>`), `reload_canonical_dataset()`, `canonical_dataset_len()` y `canonical_source_fingerprint()`.
- Endpoints dataset: `GET /api/v1/subagents/dataset` (examples + self_generated + fingerprint), `POST /api/v1/subagents/reload-dataset`, `GET/POST /api/v1/subagents/dataset/examples` (self-training, ver `subagents/self_training.rs`). Aliases `/api/v1/autonomous/*` y proxy Express `/api/v1/autonomous-rust/dataset*`.
- `main.rs` precarga el dataset al startup y `spawn_dataset_refresher()` lo recarga automáticamente cuando cambia el fingerprint del corpus (intervalo `DATASET_REFRESH_SECS`, default 600s).
- `/health` ahora reporta `dataset_examples`.

## Innovation Engines endpoint (2026-11-06)

`POST /api/v1/subagents/engine/{engine}/execute` (alias `/api/v1/autonomous/engine/{engine}/execute`) mapea los 6 engines a agentes registrados: `diana`→DebtTrackerAgent, `spark`→AutoRepairAgent, `omni-test`→TestExecutionAgent, `nexus`→NexusAgent, `chronos`→ChronosAgent, `guardian`→SecurityAgent. Body = `AgentExecutionRequest` (`task_type`, `parameters`, `context`, `task_id`); `agent_name` se fuerza al del engine salvo override explícito. Engine desconocido → 404 `ENGINE_NOT_FOUND`. Proxy Express: `POST /api/v1/autonomous-rust/engine/:engine/execute`.
