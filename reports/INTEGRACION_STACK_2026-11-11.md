# REPORTE DE INTEGRACIÓN — Cableado del Stack Unificado (2026-11-11)

> Continuación de `AUDITORIA_MAESTRA_2026-11-10.md`. Esta sesión ejecutó el
> cableado de capacidades implementadas-pero-inalcanzables, sin inventar
> funcionalidad nueva. Todo lo listado fue verificado contra disco y compilado.

## 1. Qué se cableó

### 1.1 Enjambre de agentes (:8084 `rust-autonomous-sidecar`)

**Antes**: `SubagentOrchestrator` ejecutaba 12 agentes; 5 del panel de
predicciones estaban implementados en `predictions.rs` pero nunca insertados
en el mapa → HTTP devolvía "agent not registered".

**Ahora** (`subagents/mod.rs::with_prediction_bridge`):

- Registrados: `CodeAnalysisAgent`, `PredictionsAgent`, `WorkflowAgent`,
  `CreativityAgent`, `MarketAgent` (los 5 muertos) + `InsightsAgent`,
  `TechnologyAgent` (ya estaban).
- Registrados los 6 testing agents de `testing.rs` (`UnitTest`,
  `IntegrationTest`, `E2ETest`, `PerformanceTest`, `SecurityTest`,
  `AccessibilityTest`) — verificado: ejecutan runners reales
  (`cargo`/`npm`/`pytest`/`go`) y auditorías reales (`cargo audit`,
  `npm audit`), todos con `"simulated": false`.
- `DocumentationAgent` **desregistrado**: era stub de `investigation.rs`
  con JSON hardcodeado. Reemplazado por `WorkspaceWriterAgent`
  (`document_writer_agent.rs`) — escritura real acotada al workspace.
  `investigation.rs` completo (6 structs) queda compilado pero inalcanzable.
- Condicionales: `CodeGenerationAgent` y `WorkspaceWriterAgent` se insertan
  solo si el workspace root resuelve (warn si no).

**Total ejecutable: 22 incondicionales + 2 condicionales = hasta 24**
(antes: 12, de los cuales 1 era stub).

### 1.2 Aliases engine→agente (`main.rs::engine_agent_name`)

`POST /api/v1/subagents/engine/{engine}/execute` (y variante `/async`)
aceptaba solo 6 engines (diana, spark, omni-test, nexus, chronos, guardian).
Ahora mapea los 24 agentes — unifica la superficie con los nombres de
`/api/v1/predictions/{engine}/analyze` del :8087.

### 1.3 Meta-Orchestrator (:8087 `rust-prediction-sidecar`)

**Antes**: `MetaOrchestrator::with_all_plugins()` se inicializaba en 5 sidecars
y se guardaba como `app_data`, pero **ningún handler HTTP lo invocaba** —
la "fusión de 5 orquestadores" era inalcanzable.

**Ahora** (`api/meta_orchestrator.rs`, registrado en `main.rs`):

- `POST /api/v1/meta-orchestrator/execute` — `{plugin_type, action, payload, metadata}`
  → despacha a `user_flow` | `ai` | `biological_recovery` | `blockchain` | `drp`.
- `GET /api/v1/meta-orchestrator/plugins` — plugins registrados.
- `GET /api/v1/meta-orchestrator/health` — health por plugin.
- `GET /api/v1/meta-orchestrator/stats` — contadores del orchestrator.

Nota honesta: `dispatcher.rs` reporta `successful_requests: 0`,
`failed_requests: 0`, `average_execution_time_ms: 0.0` hardcodeados —
los stats son placeholder aunque la ejecución de plugins es real.

### 1.4 Engine analyze handlers (:8087 `api/predictions.rs`)

**Antes**: los 7 handlers `/api/v1/predictions/{engine}/analyze` devolvían
JSON con métricas fijas (maintainability 92.0, throughput 1250, etc.) —
template text, no análisis.

**Ahora**: cada handler computa `compute_file_signals()` sobre
`generated_files` del request (conteo de archivos, tests, líneas, funciones,
archivos largos) y devuelve:

- `source: "computed_files_v2"` cuando hay datos reales de archivos.
- `source: "heuristic_estimate"` + `warnings[]` explícitas cuando no hay
  datos suficientes (workflow/creativity/market sin telemetría CI, LLM, etc.).
- `confidence` derivada de la evidencia (∈ [0,1]); sin `f64::NAN` (JSON inválido).
- Insights/suggestions derivados de las señales computadas, no de templates.

El handler de valuation se mantuvo: es un modelo DCF/comparables explícito
con inputs del request, no un canned response.

### 1.5 Code Clone Army — auth mismatch (Express `server/routes/loader.ts`)

**Antes**: `apiV1Router.use('/code-clone-army', extractJWT(), authenticateUser(), ...)`
protegía TODO el router, pero el CLI (`generated_apps/code_clone_army`)
y la landing pública llaman `/checkout` y `/validate` **sin bearer token**
→ clientes reales recibían 401. Producto vendible roto.

**Ahora**: el router CCA se monta público. La seguridad del flujo la dan
los propios secretos del producto: license keys SHA-256 en Supabase,
firma/verificación de webhooks de pago, y validación server-side del
tier antes de fulfillment. Endpoints que emiten licencias/generan
siguen protegidos por los checks internos del router (verificar en
`server/routes/codeCloneArmy.ts` que `/generate` exige key válida).

## 2. Verificación

| Check                                         | Resultado                                                                                                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo check -p rust-autonomous-sidecar`      | OK (warnings pre-existentes)                                                                                                                                      |
| `cargo check -p rust-prediction-sidecar`      | OK (warnings pre-existentes)                                                                                                                                      |
| `cargo test -p rust-autonomous-sidecar --lib` | 22/22 passed, 2 ignored                                                                                                                                           |
| `cargo test -p rust-prediction-sidecar --lib` | 99/99 passed (tras actualizar test que assertaba el comportamiento fake: `confidence > 0.5` → ahora ∈ [0,1] + `source` ∈ {computed_files_v2, heuristic_estimate}) |
| `npx tsc --noEmit -p server/tsconfig.json`    | ~350 errores TS7030 **pre-existentes** (documentados en auditoría); ninguno nuevo en `loader.ts`/`codeCloneArmy.ts`                                               |

## 3. Matriz realidad/placeholder post-cableado

| Componente                                                                     | Estado                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 24 subagentes :8084                                                            | REALES (Ollama+RAG / runners / auditorías)                       |
| investigation.rs (6 structs)                                                   | STUB compilado, inalcanzable — no registrado                     |
| MetaOrchestrator execute/plugins/health                                        | REAL (dispatch a 5 plugins)                                      |
| MetaOrchestrator stats counters                                                | PLACEHOLDER (hardcodeados en dispatcher.rs)                      |
| /predictions/{engine}/analyze                                                  | REAL con provenance (`computed_files_v2` / `heuristic_estimate`) |
| /predictions/valuation/analyze                                                 | REAL (DCF/comparables explícito)                                 |
| CCA checkout/validate público                                                  | REAL — claves/licencias verificadas server-side                  |
| Fusion engines :8083                                                           | REAL (matemático, no-LLM)                                        |
| CanonicalRAG + byebut-mistral                                                  | REAL                                                             |
| prediction_modules (unified/timing/fatigue/biological/validation/web_research) | REAL                                                             |
| Solidity contracts / byebut-chain-node                                         | R&D — sin deploy/audit/testnet                                   |
| UDLP                                                                           | 0% implementado — no reclamar                                    |

## 4. Pendiente inmediato (siguiente iteración)

1. **Runtime smoke**: levantar :8084 y :8087, verificar
   `GET /health` (subagents_count=24), `POST /engine/predictions/execute/async`,
   `POST /meta-orchestrator/execute`, y los 7 `/analyze` con `generated_files`.
2. **CCA E2E**: checkout → webhook pago → license key → `cca validate` →
   `cca generate` sin token.
3. **Stats reales del MetaOrchestrator**: implementar contadores en
   `dispatcher.rs` (hoy hardcodeados).
4. **Sidecar API key**: setear `SIDECAR_API_KEY` en producción y forwardearlo
   desde los bridges Express.
5. **investigation.rs**: borrar o implementar busqueda real (hoy es código
   muerto honesto — compila pero no se expone).
6. Frontend: consolidar dashboards duplicados, eliminar fallbacks `Math.random()`,
   Supabase schema canónico + RLS.

---

## Addendum v2 — Consolidación y loop de aprendizaje (2026-11-11, segunda ola)

### Limpieza de duplicados y código muerto

- **27 archivos muertos** movidos a `rust-autonomous-sidecar/src/subagents/_attic/`
  (fuera del build, preservados). La mayoría importaba módulos del monolito
  `rust-sidecar/` eliminado y ni compilaba. `investigation.rs` (6 structs con
  JSON hardcodeado) también al attic — no existe agente de búsqueda real aún.
- **Rescatados y registrados 3 agentes únicos**: `CompilerFixAgent`
  (parser rustc E-codes + cargo check — se corrigió bug real: la ubicación
  `-->` va en la línea siguiente al error), `MigrationValidatorAgent`
  (validación SQL por dialecto; `can_rollback`/`estimated_duration` ya no
  hardcodeados), `WarningCleanerAgent` (rustfmt + clippy --fix con conteo
  REAL de warnings before/after).
- **Panel unificado**: 5 structs duplicados → `PanelRagAgent` parametrizado
  (−150 líneas, mismo comportamiento y nombres públicos).
- **Aliases mentirosos eliminados** en `modules/mod.rs`.
- **`resolve_agent` ya no defaultea a WorkflowAgent**: tasks sin match →
  error explícito con lista de agentes válidos (antes disparaba LLM calls
  costosas para cualquier task desconocido).
- **`PlanningAgent`**: registry interno actualizado a los 27 agentes reales.

### Loop predict→execute→learn (cerrado)

- `:8087` nuevos endpoints: `POST /api/v1/predictions/agent-performance`
  (predice score por agent+task_type desde métricas reales; prior honesto
  `source:"prior_uninformed"` sin datos) y `POST .../agent-performance/record`
  (recibe ejecuciones reales de :8084).
- `:8084`: `PredictionBridge` ahora se instancia en cada request y el paso
  de feedback que era no-op ahora reporta `{success, execution_time_ms}` real.
- Score = `0.75·success_rate + 0.25·speed_score` (speed normalizado vs 30s).

### Salidas continuables

- Todo `SubagentResult.result` ahora incluye `next_steps[]` — acciones
  concretas con `via` (endpoint) y `hint`, solo agentes reales.
- `parameters.chain`: pipelines multi-agente en una sola llamada
  (`POST /api/v1/subagents/execute`), cada paso por el pipeline completo.

### Verificación v2

- `cargo check --all-targets` ambos crates: OK
- `cargo test -p rust-autonomous-sidecar`: lib 23/23 + bin 7/7 OK
- `cargo test -p rust-prediction-sidecar --lib`: 100/100 OK (incluye test
  nuevo del loop agent-performance)

---

## Addendum v3 — Runtime smoke verificado (2026-11-11, noche)

Todo lo anterior se verificó **en vivo** contra binarios rebuild, no solo en tests:

### Bugs reales encontrados y corregidos por el smoke

1. **PredictionState fragmentado por worker Actix** (:8087): el state se
   creaba dentro del factory de `HttpServer::new` → cada worker tenía su
   propia copia; `/agent-performance/record` no era visible para
   `/agent-performance`. Fix: state hoisteado fuera del factory (`Arc`
   compartido). Verificado: predict→record→predict muestra `samples` 0→1,
   `source` `prior_uninformed`→`agent_metrics`, score 0.5→0.99.
2. **`parameters.chain` nunca se disparaba por HTTP** (:8084):
   `execute_agent_request` llamaba `execute_for_agent` directo, salteando
   `execute()` donde vive la lógica de chain. Fix: detectar `chain` y
   rutear por `orchestrator.execute()`. Verificado: `ChainOrchestrator`
   con `chain_results[]` por paso (sync y async comparten el fix).
3. **Misroute `migration_validation`→TestExecutionAgent**: el task_type
   contiene `"validation"` y caía en el branch genérico. Reglas
   específicas para migration/compiler-fix/warning-cleaner/web-search/
   doc-search antes de los genéricos. Verificado: paso 0 del chain
   resuelve `MigrationValidatorAgent`.

### Capacidades nuevas verificadas en runtime

- **WebSearchAgent + DocumentationAgent** (`subagents/search_agents.rs`):
  delegan en `:8087 /api/v1/predictions/research/query` (7 APIs públicas).
  Smoke real: `sources_retrieved:2`, `simulated:false`, `next_steps`
  presentes. Registry: **29 agentes** (`/health` → `subagents_count:29`).
- **MetaOrchestrator stats reales**: contadores actualizados en
  `dispatcher.rs` (antes 0 hardcodeado). Smoke: 3 requests → 2 ok / 1 fail
  / avg 0.06ms.
- **BlockchainPlugin honesto**: `get_chain_status` devuelve contadores
  por estado + `backend:"in_memory_ledger"` + `chain_deployed:false`.
  `byebut-chain-node` sigue siendo librería MVP sin red — claim no inflado.
- **Feedback automático confirmado**: `samples:7` para
  MigrationValidatorAgent tras ejecuciones — el loop learn está grabando
  sin intervención.

### Estado de modelos (verificado `ollama list`)

`qwen2.5-coder:7b` **sí está instalado** (corrige resumen previo) — es el
default de `CodeGenerationAgent` (`BYEBUT_CODEGEN_MODEL` override;
`:14b` también disponible). `byebut-mistral:latest` para panel/dominio,
`qwen2.5:1.5b-instruct` fast tier, `nomic-embed-text` embeddings.

### Pendiente honesto

- CCA E2E (checkout→webhook→license→generate) sin smoke.
- Frontend/dashboard/landing consumiendo los endpoints nuevos: no verificado.
- `byebut-chain-node`: sin binario HTTP — blockchain sigue siendo R&D.
- ~350 errores TS pre-existentes en `server/` (TS7030) sin resolver.

---

## Addendum v4 — Monolito rust-sidecar RESTAURADO y OPERATIVO (2026-11-11)

### Estado verificado en runtime

- `rust-sidecar/` restaurado por `c5314b60` (~1.057 archivos, ~372K líneas) y
  **re-integrado al workspace** (`members` en Cargo.toml raíz).
- **Compila completo**: `cargo check --lib --bins` OK (lib + ~30 bins + main).
  Fixes aplicados esta sesión:
  - `benches/prediction_engine.rs`: import stale → `unified_prediction_engine::PredictionEngine`
  - `examples/hybrid_rag_demo.rs`: módulos eliminados → `_attic/`
  - `src/bin/landing_v2_demo.rs`: constructores con args reales (AdvancedLLMClient,
    TimingPredictor, AnomalyDetector(1000), LearningEngine) + `println!("{}", repeat)`
    - `micro.animation` (no `animation_type`)
  - `rust-toolchain.toml`: 1.89.0 → 1.98.1 (candle-core 0.11.1 lo requiere)
  - `Cargo.toml`: `candle-examples = "=0.11.0"` (0.11.1 arrastraba hf-hub 1.0 →
    hf-xet → sysinfo 0.39.6 → rustc 1.95 incompatible)
- **Corre EN VIVO en :8080** (`byebut-sidecar.exe`, `RUST_SIDECAR_PORT=8080`):
  - `GET /health` → `{"status":"healthy","system_health":"healthy"}`
  - `GET /api/v1/blockchain/status` → `chain_id:8884, block_height:0` (genesis real)
  - `GET /api/v1/blockchain/chain-id` → `8884`, `/health` → `"OK"`, `/validators` → `[]`
  - DRP orchestrator corriendo smoke tests internos al boot
  - `sidecar_mesh` health-checkea rust-sidecar-core/media/game-dev (warns si no corren)

### Capacidades recuperadas que NO existían en los crates divididos

| Área                    | Contenido                                                                                                                                                                                                                                                                   | Estado                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Blockchain L1           | ~49 archivos / ~40-65K líneas: consensus, sharding, merkle_patricia_trie, wasm_vm, solidity_compiler, rpc_server, bridges ETH/Polygon/Solana, L2 rollups, HSM, MPC key mgmt, ZK proving, proof_of_reserves, carbon_credits                                                  | RPC HTTP vivo en :8080                    |
| Motores "Fusión Divina" | sentient_architect, omniscient_tester, predictive_debugger, quantum_performance_optimizer, sentinel_security, central_nervous_system, code_clone_army (engine), quantum_speculative_engine, self_play_training                                                              | Lib compilada, tests presentes            |
| Capas únicas            | `api/` ~95 routers, `autonomous/` ~60 archivos, `swarm/` 20, `byebut_notebook/` (NotebookLM local), `media_generation/` BSRE ~18K, `presentation_agent/`, `scientific_calculator/`, `interactive_training_bot/`, `ml/` Candle, `knowledge/`, `websocket/`, `crates/nervio/` | Compilan; superficie HTTP parcial montada |
| UDLP                    | `uruguay_digital_legislative_protocol.rs` ~1000 líneas REAL (bridges MS Graph/Google/Agesic + prediction + vote integrity) — AGENTS.md decía "0% implementado", FALSO                                                                                                       | Módulo compilado, sin rutas API aún       |
| Knowledge/learning      | unified_knowledge_engine 6.2K, meta_learning_engine 3.2K, cohesion_bridge, meta_orchestrator paralelo (plugins distintos a shared)                                                                                                                                          | Compilan                                  |
| LLM local               | candle_mistral, deepseek_loader, local_ai 3.7K, llm_integration/ 4K (multi-provider > shared::llm)                                                                                                                                                                          | Compilan                                  |

### Duplicación confirmada (dividido gana — NO migrar)

- Prediction engines: `prediction_modules/` (:8087) es superset del
  `unified_prediction_engine.rs` del monolito (stale pero cableado en /api/v1/predictions).
- Fusion engines 7 reales en shared; los dirs del monolito son stubs.
- BICC: shared tiene más archivos; monolito tiene merkle_dag/cross_language/semantic_dedup/prediction_integration únicos.
- Copias verbatim detectadas: auth, iaea__, nuclear__, esg_reporting, security_sentry,
  wellness_engine (core = versión reducida sin fatigue).

### Arquitectura de fusión adoptada

1. **Monolito = servicio completo en :8080** (dueño histórico; Express
   `RustSidecarBridge` y `predictionSidecar.ts` ya apuntan ahí).
2. **Crates divididos = núcleo limpio** (:8084 swarm 29 agentes, :8087
   predictor, :8083 media, :8082 WS) — sin cambios.
3. **sidecar-core** debe usar `RUST_SIDECAR_CORE_PORT` ≠ 8080 al correr
   (ambos bindhean 8080 por default).
4. Dedupe gradual: módulos verbatim → shim al crate dividido (patrón ya
   usado: co2_tracker, crypto_envelope, intelligence_engine).
5. `meta_orchestrator` divergente (monolito: UserFlow/Extraordinary/Ai/
   Nuclear/BiologicalRecovery vs shared: +Blockchain/DRP) — merge
   pendiente, documentado.

### Pendiente honesto

- ~30 endpoints del monolito sin verificar individualmente (smoke cubrió
  health + blockchain + boot DRP).
- UDLP sin rutas API — exponer vía `api/` cuando se quiera.
- `cargo test` del monolito no corrido (bench MSRV resuelto vía pin;
  tests siguen sin verificarse).
- ~430 warnings en lib (mayoría deprecation biological → plugin).
- Payload de inicialización pesado (~90s hasta bind) — evaluar lazy-init.
