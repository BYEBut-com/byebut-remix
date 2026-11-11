# SUBAGENT REGISTRY — rust-autonomous-sidecar (verificado 2026-11-11, v5)

Registry ejecutable: `rust-autonomous-sidecar/src/subagents/mod.rs` (`SubagentOrchestrator::with_prediction_bridge`).
Health endpoint: `GET /health` → `subagents_count` (puerto default 8084).

## Estado 2026-11-11 v5 — 31 agentes

- **`ContextBrokerAgent` NUEVO** (`context_broker.rs`): el broker
  multi-fuente que conecta "buscar" con "generar". En UNA llamada
  delega en paralelo a: (a) dataset canónico vía
  `context_agent::assemble_context` (~22ms) y (b) investigación web vía
  `search_agents::run_research` → `:8087 /research/query` → 7 APIs
  públicas (~0.5s medido en vivo). Mergea con provenance
  (`origin: canonical|web`), deduplica findings y devuelve UN paquete:
  `result.context`/`assembled_context` + `canonical{}` + `web{}` +
  `timings_ms` por branch. Degrada honesto: si :8087 cae devuelve el
  canónico con `web.degraded`; solo falla si ambas fuentes fallan.
  Medido en vivo: **504ms total** (canonical 22ms + web 481ms,
  6 ejemplos + 10 findings de 2 fuentes).
- **Handoff agente→agente real**: `parameters.chain` ahora soporta
  `context_from_previous: true` por step — inyecta el resultado del
  paso anterior en `task.context` (`previous_result` +
  `assembled_context`). Uso típico:
  `{"task_type":"deep_context","parameters":{"chain":[
{"agent_name":"ContextBrokerAgent"},
{"agent_name":"PredictionsAgent","context_from_previous":true,"parameters":{"mode":"llm"}}]}}`
- **PanelRagAgent consume contexto externo**: en modo LLM, si
  `task.context.assembled_context` (o `previous_result.assembled_context`)
  está presente, genera con ese paquete como prompt base en vez de
  re-hacer retrieve — el broker ya mergeó canónico + web. Resultado
  marca `external_context:true`.
- **Umbral de relevancia en retrieve()** (`canonical_rag.rs`):
  queries de 3+ términos ahora exigen >=2 matches significativos —
  una sola palabra coincidente (p.ej. "query", frecuente en el corpus)
  ya no califica. Verificado en vivo: query basura 5 hits → 0;
  queries reales mantienen hits relevantes. Queries de 1-2 términos
  siguen con min=1.
- **Flywheel del broker**: `ContextBrokerAgent` destila su contexto
  mergeado a `.agents/training/canonical/self_generated/
broker_contexts.jsonl` (esquema SFT canónico, dedup por query,
  confidence 0.5, opt-out `learn=false`). Verificado: el registro se
  auto-indexa en el próximo reload del dataset (1042→1043 ejemplos).
- **Corpus doc canónico expandido** (`canonical_rag.rs`):
  `CANONICAL_DOCS` ahora indexa 13 docs vivos de dominio (marketing
  autónomo, UDLP/patente, capability inventory, innovaciones,
  monetización, pitch) además de los 5 operativos — dataset 1.043 →
  1.193 ejemplos. `BYEBUT_RAG_EXTRA_DOCS` (separado por `;`/`,`,
  rutas relativas) agrega docs sin recompilar;
  `canonical_doc_relpaths()` es la fuente única compartida por
  `load_docs` y el fingerprint de reload (sin lista duplicada).
  Verificado: "sistema de marketing autonomo" 0 → 4 hits del plan.
- **`assemble_context()` compartido**: `context_agent.rs` expone la
  función de retrieval+formato que usan ContextAgent, el broker y el
  fast-path de los PanelRagAgent — una sola implementación.

## Estado 2026-11-11 v4 — 30 agentes

- **`ContextAgent` NUEVO** (`context_agent.rs`): ensamblado de contexto
  canónico SIN generación LLM (~ms vs ~300s de Ollama en CPU). Retrieval
  sobre `.agents/training/canonical` + docs del repo vía
  `predictions::canonical_dataset()` (dataset compartido ya cacheado).
  Parámetros: `query`/`focus`, `k` (default 8, max 25), `semantic`
  (opt-in, embeddings nomic-embed-text con fallback a keyword).
  Devuelve `result.context` (bloque few-shot listo para prompt) +
  `result.examples[]` estructurado + `llm_generation:false`.
  Routing: task_type contiene `context`/`rag_context`/`context_pack` o
  es `retrieve`. Es la respuesta directa a "necesitamos velocidad": el
  contexto canónico ya no exige pagar inferencia local.

## Estado 2026-11-11 v3 — 29 agentes (runtime-verified)

Tercera ola — smoke runtime ejecutado contra los binarios rebuild:

- **`WebSearchAgent` + `DocumentationAgent` REALES** (`search_agents.rs`):
  reemplazan los stubs de `investigation.rs`. Delegan en
  `POST :8087 /api/v1/predictions/research/query` → 7 APIs públicas
  (HackerNews, Wikipedia es/en, arXiv, DuckDuckGo, GitHub, Reddit,
  StackExchange). `interpret=false` por defecto (evidencia rápida);
  `parameters.interpret=true` pide síntesis LLM. `doc_source`:
  auto/rust/js/ms/python/crate:<name>. Smoke real: 2 fuentes,
  `simulated:false`.
- **Bug HTTP del chain corregido**: `execute_agent_request` llamaba
  `execute_for_agent` directo y `parameters.chain` nunca se disparaba
  por HTTP. Ahora detecta `chain` y pasa por `orchestrator.execute()`.
  Verificado en vivo: `ChainOrchestrator` con `chain_results[]` por paso.
- **Bug de routing corregido**: `task_type:"migration_validation"`
  contenía `"validation"` → caía a `TestExecutionAgent`. Reglas
  específicas para migration/compiler-fix/warning-cleaner/web-search/
  doc-search agregadas ANTES de los branches genéricos. Verificado:
  paso 0 del chain ahora resuelve `MigrationValidatorAgent`.
- **PredictionState compartido en :8087**: el state se creaba dentro del
  factory de `HttpServer::new` → cada worker Actix tenía su propia copia
  y `/agent-performance/record` no era visible para `/agent-performance`.
  State hoisteado fuera del factory (`Arc` compartido). Verificado:
  record → predict muestra `samples` incrementando, `source` cambia de
  `prior_uninformed` a `agent_metrics`.
- **MetaOrchestrator stats reales** (`dispatcher.rs`): `total_requests`,
  `successful_requests`, `failed_requests`, `average_execution_time_ms`
  ahora se computan de contadores actualizados en `execute()` — antes
  devolvían 0 hardcodeado. Verificado: 3 requests → 2 ok / 1 fail / 0.06ms.
- **BlockchainPlugin honesto**: `get_chain_status` devuelve contadores
  reales por estado + `backend:"in_memory_ledger"` +
  `chain_deployed:false`. `byebut-chain-node` existe como librería MVP
  (sin red/persistencia/HTTP) — no se infla el claim.

## Los 31 agentes registrados

| #    | Agente                    | Implementación                   | Estado                                                                                    |
| ---- | ------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------- |
| 1    | AutoDiscoveryAgent        | `autodiscovery.rs`               | REAL — escaneo deps/tests/config/security/debt                                            |
| 2    | SecurityAgent             | `security_agent.rs`              | REAL — wrapper GUARDIAN                                                                   |
| 3    | TestExecutionAgent        | `test_execution_agent.rs`        | REAL — OMNI-TEST + runner real                                                            |
| 4    | CodeAnalysisAgent         | `predictions.rs`                 | REAL — métricas regex por archivo (Complementa DIANA: AST vs métricas)                    |
| 5    | PredictionsAgent          | `predictions.rs`                 | REAL — :8087 `/predictions/generate` + fallback RAG                                       |
| 6–10 | PanelRagAgent ×5          | `predictions.rs`                 | REAL — Ollama+RAG canónico (insights/workflow/creativity/technology/market)               |
| 11   | UnitTestAgent             | `testing.rs`                     | REAL — cargo/npm/pytest/go                                                                |
| 12   | IntegrationTestAgent      | `testing.rs`                     | REAL                                                                                      |
| 13   | E2ETestAgent              | `testing.rs`                     | REAL                                                                                      |
| 14   | PerformanceTestAgent      | `testing.rs`                     | REAL                                                                                      |
| 15   | SecurityTestAgent         | `testing.rs`                     | REAL — cargo audit + npm audit                                                            |
| 16   | AccessibilityTestAgent    | `testing.rs`                     | REAL                                                                                      |
| 17   | NexusAgent                | `nexus_agent.rs`                 | REAL — routing/mesh                                                                       |
| 18   | DebtTrackerAgent          | `debt_tracker.rs`                | REAL — DIANA AST scan                                                                     |
| 19   | AutoRepairAgent           | `auto_repair_agent.rs`           | REAL — SPARK findings                                                                     |
| 20   | PlanningAgent             | `planning_agent.rs`              | REAL — planes + consulta :8087                                                            |
| 21   | PredictionValidationAgent | `prediction_validation_agent.rs` | REAL — NO ESPECULACIÓN, paths derivados de CARGO_MANIFEST_DIR                             |
| 22   | ChronosAgent              | `chronos_agent.rs`               | REAL — builds BICC                                                                        |
| 23   | CompilerFixAgent          | `compiler_fix_agent.rs`          | REAL (rescatado) — parsea errores rustc E-codes + cargo check                             |
| 24   | MigrationValidatorAgent   | `migration_validator_agent.rs`   | REAL (rescatado) — validación SQL por dialecto                                            |
| 25   | WarningCleanerAgent       | `warning_cleaner_agent.rs`       | REAL (rescatado) — rustfmt + clippy --fix, conteo real de warnings                        |
| 26   | CodeGenerationAgent       | `code_generation_agent.rs`       | REAL (condicional) — Ollama `qwen2.5-coder:7b` (BYEBUT_CODEGEN_MODEL) + escritura acotada |
| 27   | WorkspaceWriterAgent      | `document_writer_agent.rs`       | REAL (condicional) — escritura docs acotada                                               |
| 28   | WebSearchAgent            | `search_agents.rs`               | REAL — :8087 research/query, 7 APIs públicas, `simulated:false`                           |
| 29   | DocumentationAgent        | `search_agents.rs`               | REAL — búsqueda docs técnica con `doc_source` (rust/js/ms/python/crate)                   |
| 30   | ContextAgent              | `context_agent.rs`               | REAL (v4) — contexto canónico determinista, sin LLM (~22ms)                               |
| 31   | ContextBrokerAgent        | `context_broker.rs`              | REAL (v5) — canónico+web en paralelo, handoff por chain (~0.5s medido)                    |

## Capacidades transversales

- **Loop predict→execute→learn** (verificado en vivo):
  `POST :8087 /api/v1/predictions/agent-performance` predice score
  `0.75·success_rate + 0.25·speed_score` por (agent, task_type); sin datos
  → `source:"prior_uninformed"`. `PredictionBridge` reporta
  `/agent-performance/record` tras cada ejecución — `samples` crece y el
  `source` cambia a `agent_metrics`.
- **`next_steps` en cada resultado**: continuaciones ejecutables
  (agent/endpoint/hint) para encadenar trabajo sin interpretar output.
- **Chain multi-agente**: `parameters.chain = [{agent_name|task_type,
parameters?, context?}]` — cada paso pasa por predictor + cache +
  feedback. Respuesta en `result.chain_results[]` (agente
  `ChainOrchestrator`).
- **Engine aliases** (:8084 `engine/{engine}/execute`): diana, spark,
  omni-test, nexus, chronos, guardian, code_analysis, predictions,
  insights, workflow, creativity, technology, market, unit-test,
  integration-test, e2e, performance-test, security-test,
  accessibility-test, document-writer, code-generation, compiler-fix,
  migration-validator, warning-cleaner, web-search, documentation.
- **MetaOrchestrator :8087**: `/execute`, `/plugins`, `/health`,
  `/stats` — stats reales desde v3; plugins user_flow/ai/
  biological_recovery/blockchain/drp.

## `_attic/` — código preservado fuera del build

27+ archivos: stubs hardcodeados, demos, o código que importa módulos del
monolito `rust-sidecar/` eliminado. Rescatados los que tenían capacidad
única. Para revivir algo del attic hay que re-escribir dependencias
contra `rust-shared-modules` — nada se perdió definitivamente.

## Reglas para consumidores

- La fuente de verdad de lo ejecutable es `subagents/mod.rs` + este archivo.
- `agent_registry.rs` (metadata) ya no existe en build — era el catálogo
  inflado que causaba confusión de conteos.
- Outputs con `"simulated": true` no alimentan datasets canónicos.
- Dataset canónico: `GET /api/v1/subagents/dataset`,
  `POST /api/v1/subagents/reload-dataset`.
- Proxy Express: `/api/v1/autonomous-rust/*` → :8084.
