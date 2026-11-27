# ByeBut Compass — Motor de Navegación Estratégica

> Implementado 2026-11-27. Inspirado en el **Network Compass** de la
> Academia Suiza de Ciencias (4 campos: conectar actores/escalas, comunidad
> de la red, co-producción, innovación en la red) pero extendido: el Compass
> ByeBut no solo mide — **predice gaps, rankea estrategia y actúa** dentro
> de límites de autonomía configurables.

## Arquitectura (3 capas)

```
server/services/compass/
  types.ts      → contratos compartidos (ProbeStatus, CompassField, Gap, CompassAction…)
  network.ts    → DATA PLANE: snapshot unificado de TODO el stack (probes paralelos)
  scoring.ts    → 4 campos × score 0-100 determinista + signals auditables + gaps
  strategy.ts   → alineación con .harness/strategy/portfolio.json (north-star real)
  actions.ts    → derivación y ejecución de acciones según modo de autonomía
  engine.ts     → orquestador del sweep + persistencia (.agents/data/compass/)

server/routes/compass.ts      → GET /api/v1/compass/* (admin-only)
server/routes/system.ts       → + GET /api/v1/system/network (mismo snapshot)
server/services/batteryStats.ts → walk de battery compartido (system + compass)
server/services/wiringAuditShared.ts → runner+caché del audit (route + compass)
```

## Los 4 campos (scoring determinista, sin LLM)

| Campo | Peso principal | Señales |
|---|---|---|
| `connect` Conectar actores y escalas | servicios up, edge vivo, infra, wiring gaps | probes /health ×11, power/status, redis/ollama/supabase, wiring-audit |
| `community` Comunidad de la red | battery fresca, dataset, cobertura agentes, contratos | .agents/training, event_stream, missions, /capacity, /dataset, /contracts |
| `coproduce` Co-producción | duo approve-rate, tasks, ejecuciones por agente | /duo/stats, /tasks, /capacity, missions duo-* |
| `innovate` Innovación en la red | evolution ledger, smoke, MAE predicción, learning | /evolution/status, /smoke/last, /capacity, /learning/metrics, :8087 |

Cada `FieldSignal` lleva `source` + `status` (`ok|degraded|down|asleep|unknown`)
— **nunca se promedian caídas**. `asleep` (Power Governor) no es `down`.

## Modos de autonomía (`BYEBUT_COMPASS_MODE` o `POST /api/v1/compass/mode`)

| Modo | Comportamiento |
|---|---|
| `observe` (default) | Solo reporta. Cero side-effects. |
| `recommend` | Ejecuta acciones `auto` de riesgo `safe_write` (power_ensure, run_smoke). |
| `propose` | Idem + crea proposals (quedan `pending_approval`). |
| `act` | Reservado — hoy equivale a `propose`. |

Las acciones `process_control` (create_proposal, trigger_mission) **siempre**
requieren aprobación humana vía `POST /api/v1/compass/actions/:id/approve`.

## Endpoints

```
GET  /api/v1/compass/state              → CompassState completo (o sweep si >60s)
POST /api/v1/compass/sweep              → fuerza sweep fresco
GET  /api/v1/compass/network?force=1    → NetworkSnapshot crudo
GET  /api/v1/compass/history?limit=N    → serie temporal (.agents/data/compass/history.jsonl)
GET  /api/v1/compass/actions            → ledger de acciones
POST /api/v1/compass/actions/:id/approve→ ejecuta pending_approval
GET  /api/v1/compass/mode               → modo actual + override
POST /api/v1/compass/mode {mode}        → cambia modo (runtime, persiste mode.json)
GET  /api/v1/system/network             → mismo snapshot (vía Control Center)
```

Todo bajo `requireAdmin` — telemetría interna, nunca usuarios finales.

## Estado persistido

`.agents/data/compass/`:
- `state-latest.json` — último CompassState
- `history.jsonl` — serie temporal (cap 1000 puntos / 2MB)
- `actions.json` — ledger (cap 500)
- `mode.json` — override de modo runtime

## Heading (rumbo)

Vector de 8 direcciones derivado de los scores: `x = connect − community`,
`y = innovate − coproduce`. N=innovación, E=conexión, S=co-producción,
W=comunidad. El campo más débil se reporta explícitamente.

## Estrategia (strategy.ts)

Lee `.harness/strategy/portfolio.json` y cruza:
- `north_star_metrics` → `measured` vivo si existe señal mapeada
  (agents_with_data, smoke, verdict, battery, pending, dataset).
  **Si no hay señal → `value:null, status:'unknown'`** — honesto > inventado.
- `opportunities[]` → ranking por score + flag `overdue` vs `next_review_at`.
- `decision_policy.replan_triggers` → `trigger_candidates` machine-checkables
  (verdict rojo/amarillo, aprobaciones pendientes, servicios críticos down,
  battery stale >72h).

## Acciones derivadas (actions.ts)

| Trigger | Acción | Riesgo | Auto |
|---|---|---|---|
| Servicio dormible `down` | `power_ensure` | safe_write | sí (mode≥recommend) |
| Smoke failed o >60min stale | `run_smoke` | safe_write | sí |
| Aprobaciones pendientes | `suggest` (visible) | read_only | no |
| Battery sin writes >48h | `trigger_mission` | safe_write | no (gasta cómputo) |
| Oportunidad top overdue | `create_proposal` | process_control | nunca sin aprobación |

## UI

- `/dashboard/system` → tab **Compass** (default, admin-only): rumbo,
  4 campos expandibles con signals, gaps, acciones con approve, estrategia,
  mapa de servicios.
- `/dashboard` → `CompassSummaryCard` (solo internal admins): rumbo +
  4 scores + gaps críticos + link al Control Center.

## Fuentes de verdad consumidas (sin duplicar)

| Fuente | Uso |
|---|---|
| `:8084 /api/v1/power/status` | estados dormible/asleep del governor |
| `:8084 /api/v1/subagents/*` | verdict, capacity, contracts, duo, evolution, dataset, tasks, smoke |
| `:8080 /api/swarm/*` | swarm producto + Nervio metrics |
| `:8087 /live` + autopilot/meta-orchestrator | prediction sidecar |
| `scripts/wiring-audit/audit-wiring.mjs` | gaps estáticos (vía wiringAuditShared, mismo caché 10min) |
| `.agents/training`, `event_stream`, `missions`, `duo_traces` | comunidad de la red |
| `.harness/strategy/portfolio.json` | norte estratégico |

## Iteraciones futuras (roadmap del compás)

1. **Duo dinámico**: `DUO_PAIRS` hoy es estático (`agent_contracts.rs`) —
   seleccionar pares por matching de capabilities del task.
2. **Predicciones**: `predictions.ts` dedicado — forecast de scores
   (trend de history.jsonl → "connect va a degradar si battery sigue stale").
3. **Autonomía act**: auto-aprobación de `safe_write` con guardrails
   (p.ej. máx N power_ensure/hora, ventana horaria).
4. **Wiring-audit → compass gaps**: enriquecer `Gap[]` con secciones
   proxy/orphans/env del reporte completo (hoy solo summary).
5. **Sweep programado**: `setInterval` interno o cron — hoy es on-demand
   (GET state hace sweep si >60s).
