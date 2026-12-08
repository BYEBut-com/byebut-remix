# Duo Engine — proposer ↔ verifier debate loop

> **Qué es**: capa de ejecución donde **dos agentes del registry se proponen y verifican mutuamente** en rondas acotadas. El proposer ejecuta la tarea; los verifiers la auditan con **herramientas reales** (cargo check, tests, grep del workspace, servicios :8087) — nunca otro LLM opinando en el aire. El veredicto es determinista.
>
> **Código**: `rust-autonomous-sidecar/src/subagents/duo/` (`mod.rs` spec/resolución, `orchestrator.rs` loop, `verdict.rs` juez). Pares canónicos en `agent_contracts.rs` → `DUO_PAIRS`.
>
> **Estado**: implementado y testeado (17 tests en `cargo test --lib duo`). Verificado contra disco 2026-11-26.

## Por qué existe

Un agente solo propone y se auto-perdona. Con contraparte, la propuesta enfrenta **fricción útil**: el verifier tiene write_scope restringido (`read_only`/`llm_generate`/`delegates_http` — forzado por test `every_duo_verifier_is_safe`) y tools distintas, así que sus objeciones vienen de evidencia, no de correlación de sesgo. Es el análogo local del patrón proposer–critic / generator–verifier de la literatura multi-agente.

## Cómo se dispara

`SubagentOrchestrator::execute()` desvía al dúo cuando `duo::is_duo_request(task)` es true — mismo slot que `parameters.chain`, antes del routing normal:

| Trigger                        | Ejemplo                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `parameters.duo` presente      | `{"duo": {"pair": "patch-verify"}}` o `{"duo": {"proposer": "X", "verifiers": ["Y"]}}`                                              |
| `task_type` = `duo` / `debate` | `task_type: "duo"` + `parameters.duo.pair`                                                                                          |
| `task_type` namespaced         | `duo_analysis`, `duo_codegen`, `duo_patch`, `duo_plan`, `duo_security`, `duo_docs`, `duo_facts`/`duo_research` (o alias `debate_*`) |

También por `agent_name`: si el request nombra un proposer que encabeza un par (`duo_pair_for_proposer`) y `parameters.duo` está presente.

### Auto-dúo (`BYEBUT_DUO_AUTO`)

Con la variable seteada, `execute()` envuelve **sin opt-in** cualquier task cuyo agente efectivo (`agent_name` explícito o el que resuelve el routing por `task_type`) sea proposer de un par permitido — el request corre como debate con `parameters.duo = {"pair": <par>, "auto": true}` inyectado. El resultado lleva `auto_duo: true` y la traza lo marca igual.

- Valores: `off`/unset (default, opt-in como siempre) · `all`/`on`/`true`/`1`/`*` · lista por comas de nombres de par (`patch-verify,security-duo`).
- El explícito siempre gana: `parameters.duo`, `task_type duo_*`/`debate_*` y `parameters.chain` no se re-envuelven (chain se evalúa antes).
- `BYEBUT_DUO=off` también desactiva el auto-wrap: con él, los tasks normales siguen su curso y solo los requests explícitos de dúo fallan `DUO_DISABLED`.
- Uso típico: `BYEBUT_DUO_AUTO=patch-verify,codegen-verify,security-duo` para que todo cambio de código/documento que pase por esos agentes quede verificado por defecto en vez de revisión manual.

## El loop

```text
por ronda (1..=max_rounds, default 3, clamp 1..=5):
  1. PROPOSER ejecuta la task completa vía execute_for_agent
     (predictor + nervio + carbon + battery + learning hooks —
      cada ejecución aprende igual que un task normal).
  2. Cada VERIFIER recibe la task original + context:
       duo_proposal   = result del proposer (capado)
       duo_round      = número de ronda
       duo_feedback   = objeciones acumuladas de rondas previas
     y devuelve un SubagentResult cuyo `result` se juzga.
  3. verdict.rs juzga cada verifier (determinista):
       approve | revise (con issues) | reject | inconclusive
     approve de TODOS los verifiers → converged, fin.
     revise → las objeciones van a duo_feedback del proposer
     y se itera. reject/inconclusive cuentan como no-aprueba.
  4. Al agotar rondas sin approve → DUO_NOT_CONVERGED (fail
     honesto con la traza completa adjunta).
```

Los verifiers **no proponen fixes**: reportan issues concretos
(`issues[]`, `changes_requested`, `passed:false` + `output`) y el
proposer decide cómo corregir en la ronda siguiente.

### RepoInspector como verifier

Cuando un par usa `RepoInspectorAgent`, la verificación requiere `parameters.pattern`
y `parameters.paths` explícitos. El wrapper `scripts/strategy/duo-loop.mjs` los
reenvía y activa `require_match`: el resultado incluye `passed:true` si encontró
evidencia y `passed:false` si no hubo coincidencias. Sin esos parámetros, el wrapper
rechaza el request antes de abrir una tarea; no sustituye un par desconocido por otro.

Ejemplo PowerShell:

```powershell
$parameters = '{"paths":["rust-autonomous-sidecar/src/subagents/duo"],"pattern":"DuoOrchestrator|verifier_param_overrides","regex_mode":true,"file_glob":".rs","max_results":20}'
node scripts/strategy/duo-loop.mjs --pair=plan-verify --max-rounds=1 "--instruction=Verificar referencias del orquestador" "--parameters=$parameters"
```

## Pares canónicos (`DUO_PAIRS`)

| Par              | Proposer             | Verifiers                                        | Rondas | Notas                                                                                                           |
| ---------------- | -------------------- | ------------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------- |
| `analysis-duo`   | CodeAnalysisAgent    | DebtTrackerAgent, RepoInspectorAgent             | 2      | El más barato: métricas estáticas vs evidencia grep real                                                        |
| `codegen-verify` | CodeGenerationAgent  | DiffReviewAgent, UnitTestAgent, CompilerFixAgent | 3      | `duo_code_verification`: revisión de imports/estructura/casos límite + tests reales + compilación cuando aplica |
| `docs-duo`       | WorkspaceWriterAgent | DocumentationAgent                               | 2      | Docs verificadas contra APIs/crates reales (:8087)                                                              |
| `facts-duo`      | PredictionsAgent     | DocumentationAgent, WebSearchAgent               | 2      | Afirmaciones del panel RAG verificadas contra docs + web                                                        |
| `patch-verify`   | PatchAgent           | CompilerFixAgent, UnitTestAgent                  | 3      | search/replace quirúrgico verificado por cargo check + tests                                                    |
| `plan-verify`    | PlanningAgent        | RepoInspectorAgent, ChronosAgent                 | 2      | Plan contrastado con código real y factibilidad de build                                                        |
| `security-duo`   | SecurityAgent        | SecurityTestAgent, WiringAuditAgent              | 2      | Findings sin evidencia de código no pasan                                                                       |

Agregar un par ⇒ proposer y verifiers **deben** existir en `CONTRACTS` y los verifiers deben tener write_scope no-mutante — forzado por tests.

## API

### Rust sidecar (:8084)

- `POST /api/v1/subagents/duo` — body `AgentExecutionRequest`-like: `{task_id?, agent_name?, task_type?, task?, parameters, context}`. La spec del dúo va en `parameters.duo` (objeto `DuoSpec`, string con nombre de par, o `true` para defaults). Responde `SubagentResult` del `DuoOrchestrator` con `result.rounds[]`, `final_verdict`, `converged`, `trace_path`, `next_steps`. Errores `DUO_SPEC:`/`DUO_*` → 400/409.
- `GET /api/v1/subagents/duo/pairs` — lista `DUO_PAIRS` con proposer, verifiers, task_types, max_rounds, notes.
- `GET /api/v1/subagents/duo/trace/{task_id}` — traza JSONL completa del debate.
- `GET /api/v1/subagents/duo/stats` — agregados de `.agents/data/duo_traces.jsonl`: total, `convergence_rate`, `avg_rounds`, breakdown `by_verdict`/`by_pair`/`by_origin` (auto vs opt-in), `last_recorded_at`. Pensado para evaluar el costo/beneficio de `BYEBUT_DUO_AUTO`.

### Express (:3002) — `server/routes/autonomous-rust.ts`

- `POST /api/v1/autonomous-rust/duo`
- `GET /api/v1/autonomous-rust/duo/pairs`
- `GET /api/v1/autonomous-rust/duo/trace/:id`
- `GET /api/v1/autonomous-rust/duo/stats`

POST exige admin (`requireAdmin` — mismo middleware que el resto de mutaciones del router).

## Persistencia y aprendizaje

- **Traza por debate**: `.agents/data/duo/{task_id}.json` (completa: spec, rondas, veredictos, issues, `auto`) + resumen append-only en `.agents/data/duo_traces.jsonl` (incluye `auto` para separar corridas de `BYEBUT_DUO_AUTO` de las opt-in).
- **Event bus**: eventos `duo.round` / `duo.completed` vía `event_hub::publish_custom` — visibles en `/capacity` y métricas.
- **Learning**: cada ejecución de proposer y verifier pasa por `execute_for_agent` → PredictionBridge + battery + `learning_hook` + feedback `duo:{pair}` a :8087 agent-performance. El debate alimenta el loop predict→execute→learn sin código extra.
- **Async**: el dúo puede tardar minutos (LLM en CPU). Para corridas largas usar el flujo async estándar (`POST /api/v1/subagents/tasks` con `parameters.duo` en el task) — el intercept en `execute()` aplica igual.

## Config

| Env                     | Default | Efecto                                                                        |
| ----------------------- | ------- | ----------------------------------------------------------------------------- |
| `BYEBUT_DUO`            | on      | `off`/`0`/`false`/`no` → kill-switch, el request falla honesto `DUO_DISABLED` |
| `BYEBUT_DUO_AUTO`       | off     | Auto-wrap de tasks de proposers: `all` o lista de pares (`patch-verify,...`)  |
| `BYEBUT_DUO_MAX_ROUNDS` | 3       | Rondas default (clamp 1..=5)                                                  |
| `BYEBUT_DUO_TIMEOUT_MS` | 600000  | Presupuesto wall-clock total del debate                                       |

`DuoSpec.allow_mutation=false` → error si el proposer tiene write_scope mutante (`workspace_write`/`service_control`); default `true` porque la mutación verificada es justamente el punto de `patch-verify`/`codegen-verify`.

## Veredictos (`verdict.rs`)

Deterministas, en orden:

- **approve** — señal positiva (`passed:true`, `success:true`, `verdict:"approve"`, `converged:true`, `issues:[]`) sin issues bloqueantes.
- **revise** — cualquier fail (`passed:false`, `success:false`, `verdict:"revise"`/`"changes_requested"`, issues no-vacíos, `changes_requested` no-vacío). Las `issues[].description`/`message` alimentan `duo_feedback`.
- **reject** — todas las verificaciones del verifier terminaron en error (agente caído, sidecar sin respuesta).
- **inconclusive** — resultado sin señal recognizable: cuenta como no-aprueba pero no genera feedback (no hay nada concreto que objetar).

Convergencia = approve de **todos** los verifiers en la misma ronda. Si todos los verifiers caen → reject inmediato (no tiene sentido re-proponer sin quien verifique).

## Ejemplos

```bash
# Par canónico por task_type namespaced
curl -X POST :8084/api/v1/subagents/duo -H 'content-type: application/json' -d '{
  "task_type": "duo_patch",
  "parameters": {
    "target_path": "rust-autonomous-sidecar/src/lib.rs",
    "find": "viejo", "replace": "nuevo",
    "duo": { "max_rounds": 3 }
  }
}'

# Dúo custom: proposer explícito + verifiers explícitos
curl -X POST :8084/api/v1/subagents/duo -d '{
  "task_type": "duo",
  "parameters": {
    "duo": { "proposer": "PlanningAgent",
             "verifiers": ["RepoInspectorAgent", "ChronosAgent"] },
    "goal": "plan de migración X"
  }
}'

# Listar pares
curl :8084/api/v1/subagents/duo/pairs

# Traza de una corrida
curl :8084/api/v1/subagents/duo/trace/<task_id>
```

### Verificación de código generado

`scripts/strategy/codegen-with-duo.mjs` envía el código a `CodeGenerationAgent`
con `task_type: "duo_code_verification"` y capability
`local_code_generation`. El task type resuelve el par `codegen-verify`:
`DiffReviewAgent` cuestiona imports, estructura, tipos y edge cases sobre los
archivos permitidos; `UnitTestAgent` ejecuta las pruebas disponibles y
`CompilerFixAgent` comprueba compilación cuando el archivo pertenece a un
crate Rust.

Resultado esperado: `converged: true` y `final_verdict: "approve"`, con las
revisiones por ronda en `rounds[].verifiers`. Si hay objeciones, CodeGeneration
recibe el feedback y vuelve a proponer hasta 3 rondas. Si no converge o algún
verificador falla, el runner termina con código distinto de cero; no presenta una
propuesta no aprobada como éxito. Ejemplo:

```powershell
node scripts/strategy/codegen-with-duo.mjs --instruction-file specs\change.txt --allowed src\new-module.js --mode Create
```

## Missions

`.agents/missions/duo-*.json` — ejecuciones versionadas del dúo vía
`POST /api/v1/subagents/mission/{name}`:

- `duo-codebase-audit` — `duo_analysis` sobre el repo.
- `duo-security-review` — `duo_security` sobre el workspace.
- `duo-docs-freshness` — `duo_docs` para docs vs APIs/crates reales.

## Limitaciones conocidas (fase 1)

- `verifier_mode` solo `"tools"` (agentes reales). `"llm"`/`"factcheck"` (:8087 `/factcheck`) quedan para fase 2.
- Los verifiers son agentes existentes — no hay un "verifier LLM genérico" que opine sobre texto libre; para eso está el modo futuro.
- Una ronda = proposer + N verifiers completos (cada uno con sus hooks) — reservar el dúo para tareas de alto valor (código que se mergea, seguridad, docs que se publican), no para cada query.
