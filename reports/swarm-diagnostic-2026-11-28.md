# Diagnóstico del swarm — 54 agentes (2026-11-28)

Fuente: `GET :8084/api/v1/subagents/capacity` (in-memory, se restaura vía
`/capacity/restore`) + `rust-prediction-sidecar/data/agent_perf.jsonl`
(8.066 records) + `.nervio/events.jsonl` (6.898 eventos `agent:execute`) +
trazas duo en `.agents/data/duo/`.

## Hallazgo central

La tabla de métricas es **lifetime-aggregated**: mezcla binarios viejos
con el actual. Gran parte del "rojo" histórico ya está corregida en
source. Verificado: los últimos 8 runs de SecurityTestAgent son
`success:true` — sus 101 fallos son de binarios viejos que contaban
"encontré vulnerabilidades" como fallo.

## Causas raíz reales (minería de eventos)

| Causa raíz                                                                                                                                                                                                             | Agentes                                                                                                                     | Volumen aprox.  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Sidecar dormido/caído (`error sending request` a :3002/:8087/:8090/:8092)                                                                                                                                              | WiringAudit (177), WebSearch+Documentation (148), CasinoGame (20), FusionDelegate (4), MarketAgent (3), CodeGeneration (22) | ~370            |
| Params faltantes/inválidos (`deny_unknown_fields`, callers sin `file_path`/`pattern`/`migration_file`, keys del orquestador inyectadas: `approval_id`, `duo`, `chain`, `nervio_cell`, `repo`, `context_from_previous`) | PatchAgent, RepoInspector, SecurityAgent, MigrationValidator, CodeGeneration                                                | ~60             |
| Ollama inalcanzable/lento (CPU, timeouts 300-600s)                                                                                                                                                                     | CodeGeneration (87%), MarketAgent, PlanningAgent, DebtTracker, DiffReview                                                   | ~70             |
| Semántica: "encontré vulnerabilidades" = fallo (binarios viejos)                                                                                                                                                       | SecurityTestAgent                                                                                                           | 101 (histórico) |
| Tests realmente rotos / timeouts de runners                                                                                                                                                                            | UnitTestAgent                                                                                                               | 56              |
| Sin inputs                                                                                                                                                                                                             | ChronosAgent                                                                                                                | 6               |

## DuoOrchestrator 0% — análisis

No es un bug simple: el judge exige ≥1 `Signal::Pass` de los verifiers
(`verdict.rs`); con verifiers `Inconclusive`/`Revise` agotado el debate
cuenta como fallo. Trazas: 8 approve / 8 revise_exhausted / 8 reject /
7 pending_approval — muestra chica (34 runs), el 0% es en parte
by-design + muestra insuficiente.

## Los 8 agentes en 0 ejecuciones

No están rotos ni huérfanos: están **gated por diseño**
(`main.rs:1627` los excluía de MAINTENANCE_PROBES):

- Read-only seguros → probes agregadas en `agent_contracts.rs`:
  ChronosAgent (`auto_workspace`), UptimeSentryAgent (`action:"sweep"`),
  ServiceGuardianAgent (`health_sweep`).
- Siguen fuera a propósito: WarningCleanerAgent (rustfmt/clippy --fix
  escribe archivos), Accessibility/E2E/Integration/PerformanceTest
  (runners pesados browser/load — demanda humana).

## Dependencias Ollama/LLM externo en el swarm

Agentes que delegan a Ollama hoy: `code_generation_agent`,
`planning_agent`, `debt_tracker`, `diff_review_agent`, `predictions.rs`
(Insights/Market/etc. vía `byebut_llm_client()`), `context_agent`
(embeddings), `PanelRagAgent` ×5, `FusionDelegateAgent` (:8092).

"Motor propio" disponible: **Adaptive Memory**
(`rust-shared-modules/src/llm/adaptive_memory.rs`) — sirve respuestas
verificadas por cosine similarity ≥0.90 sin LLM; hoy `BYEBUT_AM_MODE`
default `shadow` y solo 5 consultas registradas (todas miss) — no
justifica flip a `live` todavía. Canonical RAG + BatteryRecorder +
prediction engine (:8087) son la alternativa determinista.

## Fixes aplicados esta iteración

1. `subagents/mod.rs` (~línea 1607): stage pre-dispatch que limpia keys
   de metadata del orquestador (`approval_id`, `duo`, `chain`, etc.) de
   `task.parameters` → arregla `deny_unknown_fields` en schemas
   estrictos.
2. `code_generation_agent.rs` (~línea 154): pre-flight health check de
   Ollama antes de `generate_with_max_tokens` — falla en ms en vez de
   minutos (p95 histórico 2100s, éxito 6%).
3. `agent_contracts.rs` (~línea 915): probes para Chronos/UptimeSentry/
   ServiceGuardian.
4. `main.rs` (~línea 2022): `spawn_self_audit_scheduler` — job
   determinista que lee `capacity_snapshot()`, detecta agentes con baja
   capacidad/0 datos y crea proposal cards en el evolution ledger
   (gate humano intacto, kill-switch `BYEBUT_EVOLUTION`).

## Pendiente

- Rebuild **release** (pm2 corre `target/release/...exe`; el primer
  build fue debug y no actualizó el binario live).
- Reemplazo de dependencias LLM por maquinaria propia (decisión de
  arquitectura abierta: Adaptive Memory live vs templates
  deterministas vs delegación a engines :8087).
- Sweep post-rebuild para verificar probes nuevas.
