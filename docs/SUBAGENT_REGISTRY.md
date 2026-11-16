# Subagent Registry

> Registro verificado contra disco. Última actualización: 2026-11-15.
> Orquestador: `rust-autonomous-sidecar` (`SubagentOrchestrator`, :8084).
> Routing: `AgentRegistry` en `subagents/mod.rs` + `resolve_agent_with_prediction`.

## Event bus (2026-11-15)

- **`rust-shared-modules/src/events/`**: pub/sub sobre Redis Streams.
  - `AgentEvent` — envelope (event, source, task_id, agent_name, task_type,
    success, execution_time_ms, payload, timestamp RFC3339).
  - `publish()` — XADD a `BYEBUT_EVENTS_STREAM` (default `byebut:agent_events`,
    el stream histórico; campos retro-compatibles + `source`/`payload`).
  - `EventHub` — dispatcher in-process (`subscribe("*")` o por evento exacto).
  - `spawn_redis_consumer()` — XREAD BLOCK 5s → dispatch al hub, backoff
    1s→30s ante errores. `BYEBUT_EVENTS_FROM` = "$" (default) | "0" | ID.
- **`rust-autonomous-sidecar/src/event_hub.rs`**: runtime del sidecar.
  - `publish_agent_completed()` — dispatch local + XADD fire-and-forget.
  - Stats: totales, por tipo de evento, por agente (executions/successes/
  - failures/avg_ms), top failing (min 3 ejecuciones), últimos 100 eventos.
  - `GET /api/v1/subagents/events` y `/api/v1/autonomous/events`.

## Subagent: ObservabilityAgent (2026-11-15 — registry completo: **37 agentes** verificados vía `GET :8084/health` → `subagents_count` el 2026-11-16)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/observability_agent.rs`
- **Routing**: `observability`, `sre`, `alert*`, `alertmanager`, `prometheus`,
  `oncall`, `incident`, `triage` (task_type).
- **Qué hace**: `GET {ALERTMANAGER_URL}/api/v2/alerts` (default
  `http://127.0.0.1:9093`) → alertas clasificadas por severidad +
  `suggested_tasks` mapeados a agentes reales (security→SecurityAgent,
  latency/perf→PerformanceTestAgent, test/coverage→TestExecutionAgent,
  debt→DebtTrackerAgent, disk/memory/cpu→PlanningAgent, resto→AutoRepairAgent).
  Incluye `agent_events` = stats del event bus (top failure_rate del swarm).
- **Auto-dispatch** (opt-in): `parameters.auto_dispatch=true` o
  `BYEBUT_OBSERVABILITY_AUTODISPATCH=on` → dispara remediación vía
  `POST {SELF_URL}/api/v1/subagents/execute` solo para alertas `critical`
  (máx `max_dispatch`, default 3, cap 10). Env: `ALERTMANAGER_URL`,
  `SELF_URL` (default `http://127.0.0.1:{RUST_AUTONOMOUS_SIDECAR_PORT|8084}`),
  `x-sidecar-key` propagado si `SIDECAR_API_KEY` está seteada.
- **Fail-open**: Alertmanager caído → `reachable:false` + stats del bus igual.

## Registry legacy (placeholder original)

- `AgentX`: `cpu_usage`, `memory_usage`, `disk_space`
- `AgentY`: `incoming_traffic`, `outgoing_traffic`, `port_usage`
- `AgentZ`: `user_creation`, `user_deletion`, `user_update`
