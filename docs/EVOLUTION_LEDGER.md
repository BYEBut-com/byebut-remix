# Evolution Ledger — gobernanza de auto-mejora de la plataforma

> Implementado 2026-11-26 en `rust-autonomous-sidecar`
> (`src/subagents/evolution/mod.rs` + rutas en `src/main.rs`).

## Qué es

Ledger gobernado de **propuestas de evolución** del sistema: el objeto de
evolución es la plataforma entera (skills, rules, routing, topología del
swarm, config del harness, poda de memoria), no un agente suelto.

Cierra el loop **OBSERVAR → PROPONER → DEBATIR → VERIFICAR → GOBERNAR →
APRENDER**:

| Etapa             | Pieza existente que la ejecuta                                              |
| ----------------- | --------------------------------------------------------------------------- |
| PROPONER          | `POST .../proposals` (humano o agente, p.ej. ImprovementDiscoveryAgent)     |
| DEBATIR/VERIFICAR | Duo Engine real (`POST .../{id}/debate`) — veredicto determinista por tools |
| GOBERNAR          | `POST .../{id}/decision` — decisión humana obligatoria                      |
| AUDITAR           | Eventos Nervio `custom:evolution:*` + `.agents/data/evolution_traces.jsonl` |

**Regla de oro**: ninguna propuesta se aplica sola. `applied` es una marca
de ledger (con `applied_at` + actor); la mutación real del artefacto pasa
por los canales existentes (PatchAgent, edición manual, missions).
Auto-deploy queda como fase 2 detrás del mismo gate.

## API (:8084, auth `X-Sidecar-Key`)

- `POST /api/v1/subagents/evolution/proposals` — crear.
  `{kind, title, rationale?, evidence?[], target?, proposed_by?, duo_pair?, duo_proposer?, duo_verifiers?}`
  `kind` ∈ `skill_patch | rule_update | routing_change | agent_spawn |
harness_config | memory_prune | doc_update`.
  `duo_pair` ∈ `plan-verify | analysis-duo | security-duo` (default `plan-verify`).
- `GET  /api/v1/subagents/evolution/proposals?status=` — listar (filtro opcional).
- `GET  /api/v1/subagents/evolution/proposals/{id}` — detalle.
- `POST /api/v1/subagents/evolution/proposals/{id}/debate` — corre el dúo
  proposer↔verifier sobre la propuesta. Deja `debate.final_verdict` +
  `trace_path` del dúo y pasa a `awaiting_approval`. Si el dúo falla por
  spec/config, la propuesta vuelve a `proposed` con el error.
- `POST /api/v1/subagents/evolution/proposals/{id}/decision` —
  `{decision: approve|reject|applied|rollback, note?, actor?}`.
  Transiciones: `approve` solo desde `awaiting_approval`; `applied` solo
  desde `approved`; `rollback` solo desde `applied`.
- `GET  /api/v1/subagents/evolution/status` — conteos por status/kind,
  `total_compute_ms` acumulado de los debates, config efectiva.

## Estados

`proposed → debating → awaiting_approval → approved → applied → rolled_back`
(+ `rejected` terminal desde cualquier estado no aplicado).

## Persistencia

- `.agents/data/evolution/{id}.json` — una propuesta por archivo.
- `.agents/data/evolution_traces.jsonl` — transiciones append-only.
- `BYEBUT_EVOLUTION_DIR` — override del dir (tests).

## Feed automático

`evolution::maybe_feed_discovery` corre en el punto de convergencia del
orchestrator (junto a battery/learning/nervio hooks): cuando
`ImprovementDiscoveryAgent` termina un scan exitoso, sus `top_proposals`
se convierten en propuestas `proposed` del ledger.

- Dedup por marker `pattern:{pattern_id}` en `evidence[0]` — un reject
  humano NO resucita en el próximo scan.
- `kind` se mapea del pattern_id (`missing_tests`→`test_coverage`,
  `stale_docs`→`doc_update`, `env_var_undeclared`→`harness_config`,
  resto→`code_improvement`).
- Config: `BYEBUT_EVOLUTION_FEED=off`, `BYEBUT_EVOLUTION_FEED_MAX`
  (default 5/ejecución, cap 20), `BYEBUT_EVOLUTION_FEED_MIN_SCORE`.

## Panel IDE

`landing-next/src/components/ide/EvolutionLedgerPanel.tsx` — montado en
`/ide` como panel **"Evolución"** (grupo Inteligencia del SemanticSidebar).
Consume el proxy Express `server/routes/subagents.ts` → :8084. Muestra la
cola `awaiting_approval` por defecto con acciones Debate/Aprobar/Rechazar/
Marcar aplicada/Rollback.

## Config

- `BYEBUT_EVOLUTION=off` — kill-switch: todos los endpoints devuelven 503.
- El debate hereda la config del Duo Engine (`BYEBUT_DUO*`).

## Costo y gobernanza

Cada debate ejecuta N agentes × rondas por LLM — el `compute_ms` por
propuesta y `total_compute_ms` del status son la base para el futuro
presupuesto de energía (CO2) por ciclo de evolución. El costo real de
carbono ya lo registra `CarbonEngine` por ejecución de agente.
