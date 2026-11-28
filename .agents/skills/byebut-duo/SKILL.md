---
name: byebut-duo
description: USE WHEN running or debugging a duo (proposer↔verifier debate) on the ByeBut swarm — POST /api/v1/subagents/duo, parameters.duo spec, DUO_PAIRS selection, duo_* task_types, reading duo traces in .agents/data/duo/, or when a task needs two agents to question/verify each other before converging. NOT for plain single-agent execution or chain pipelines.
---

# ByeBut Duo — proposer ↔ verifier debate loop

El Duo Engine (`rust-autonomous-sidecar/src/subagents/duo/`) ejecuta dos
agentes del registry en rondas de debate acotadas: el **proposer**
ejecuta la tarea y los **verifiers** la auditan con herramientas reales
(tests, cargo check, grep, :8087) — el veredicto es determinista
(`verdict.rs`), no otro LLM opinando.

Doc completa: `docs/DUO_ENGINE.md`.

## Cuándo usar dúo vs agente solo vs chain

- **Agente solo**: default. Barato, una pasada.
- **`parameters.chain`**: pasos secuenciales donde el output de uno es
  input del siguiente — NO hay verificación, es pipeline.
- **Dúo**: la tarea tiene **respuesta verificable** y el costo del error
  justifica 2× ejecuciones por ronda (código que se mergea, seguridad,
  docs que se publican, planes que se ejecutan). Si el verifier no puede
  verificar con tools, el dúo degenera en debate de opiniones — no lo
  uses para eso.

## Cómo invocar

### Par canónico (recomendado)

`task_type` namespaced resuelve el par solo:

```json
POST :8084/api/v1/subagents/duo
{
  "task_type": "duo_patch",
  "parameters": { "target_path": "...", "find": "...", "replace": "..." }
}
```

`duo_*`/`debate_*` disponibles: `duo_analysis`, `duo_codegen`,
`duo_docs`, `duo_facts`, `duo_research`, `duo_patch`, `duo_plan`,
`duo_security`. Lista viva: `GET /api/v1/subagents/duo/pairs`.

### Dúo custom

```json
{
  "task_type": "duo",
  "parameters": {
    "duo": {
      "proposer": "PlanningAgent",
      "verifiers": ["RepoInspectorAgent", "ChronosAgent"],
      "max_rounds": 2
    },
    "goal": "..."
  }
}
```

`parameters.duo` también acepta string (`"patch-verify"`) o `true`
(defaults vía `agent_name`/`task_type`).

### Por missions

`.agents/missions/duo-*.json` → `POST /api/v1/subagents/mission/{name}`.

## Reglas duras

- **Verifiers jamás mutan**: su write_scope debe ser
  `read_only`/`llm_generate`/`delegates_http` — forzado por
  `every_duo_verifier_is_safe`. Si necesitás un verifier que escribe,
  no es un verifier: es un chain.
- **`BYEBUT_DUO=off`** mata el engine (falla honesto `DUO_DISABLED`).
- **`max_rounds` clamp 1..=5**, default 3 (`BYEBUT_DUO_MAX_ROUNDS`).
  `BYEBUT_DUO_TIMEOUT_MS` (default 10min) es el presupuesto total.
- **`allow_mutation:false`** en el spec → error si el proposer tiene
  write_scope mutante.
- Convergencia = approve de **todos** los verifiers en la misma ronda.
  Sin approve tras agotar rondas → `DUO_NOT_CONVERGED` (fail honesto,
  traza adjunta — no es un falso éxito).
- Errores de spec vuelven `DUO_SPEC:` → HTTP 400.

## Leer una corrida

- `result.rounds[]` — por ronda: proposer_result, verifiers[{agent,
  verdict, issues[]}], feedback.
- `result.final_verdict`: `approve` | `revise_exhausted` | `reject` |
  `inconclusive`.
- `result.trace_path` → `.agents/data/duo/{task_id}.json` (completo) +
  `.agents/data/duo_traces.jsonl` (resumenes append-only).
- `GET /api/v1/subagents/duo/trace/{task_id}` (o vía Express
  `/api/v1/autonomous-rust/duo/trace/:id`).
- `GET /api/v1/subagents/duo/stats` (o `/duo/stats` en Express) —
  convergencia agregada por par/veredicto/origen; usarla para evaluar
  `BYEBUT_DUO_AUTO` (auto-wrap de tasks de proposers, ver
  `docs/DUO_ENGINE.md` §Auto-dúo).
- Event bus: `duo.round` / `duo.completed` → visibles en `/capacity`.

## Agregar un par nuevo

1. `DUO_PAIRS` en `agent_contracts.rs`: proposer + verifiers existentes
   (forzado por tests), task_types namespaced `duo_*`, max_rounds.
2. `cargo test --lib agent_contracts` + `--lib duo` deben pasar.
3. Documentar en `docs/DUO_ENGINE.md` §pares y
   `docs/SUBAGENT_REGISTRY.md`.

## Debugging rápido

- `DUO_SPEC: ...` → spec malformada, par desconocido, verifier mutante
  o falta de verifiers. `GET /duo/pairs` lista los válidos.
- `DUO_NOT_CONVERGED` → mirá `rounds[].verifiers[].issues`: el proposer
  no logró satisfacer al verifier; la traza dice qué objetó cada ronda.
- Verifier siempre `reject` → el agente verifier está caído o su
  sidecar no responde; `GET /capacity` muestra sus últimas ejecuciones.
- Dúo lento → esperable (N agentes × rondas × LLM en CPU). Para tareas
  baratas usá el agente solo; el dúo es para alto valor.
