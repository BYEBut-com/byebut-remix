# ByeBut Compass — Motor de Navegación Estratégica

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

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
  strategy.ts   → alineación con .harness/strategy/portfolio.json (north-star real + replan_proposals)
  predictions.ts→ forecast determinista de scores (regresión lineal sobre history.jsonl)
  duo.ts        → dúo dinámico: sugiere par proposer↔verifier por campo débil
  domains.ts    → compass multi-dominio: pulso por vertical del portfolio
  outcomes.ts   → loop cerrado: outcome de intervenciones → interventions.jsonl
  actions.ts    → derivación y ejecución de acciones según modo de autonomía
  engine.ts     → orquestador del sweep + persistencia (.agents/data/compass/)

server/routes/compass.ts      → GET /api/v1/compass/* (auth dual: admin JWT o x-sidecar-key)
rust-autonomous-sidecar       → CompassAgent (48º agente, delegates_http al Compass)
server/routes/system.ts       → + GET /api/v1/system/network (mismo snapshot)
server/services/batteryStats.ts → walk de battery compartido (system + compass)
server/services/wiringAuditShared.ts → runner+caché del audit (route + compass)
```

## Los 4 campos (scoring determinista, sin LLM)

| Campo                                | Peso principal                                        | Señales                                                                   |
| ------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------- |
| `connect` Conectar actores y escalas | servicios up, edge vivo, infra, wiring gaps           | probes /health ×11, power/status, redis/ollama/supabase, wiring-audit     |
| `community` Comunidad de la red      | battery fresca, dataset, cobertura agentes, contratos | .agents/training, event_stream, missions, /capacity, /dataset, /contracts |
| `coproduce` Co-producción            | duo approve-rate, tasks, ejecuciones por agente       | /duo/stats, /tasks, /capacity, missions duo-*                             |
| `innovate` Innovación en la red      | evolution ledger, smoke, MAE predicción, learning     | /evolution/status, /smoke/last, /capacity, /learning/metrics, :8087       |

Cada `FieldSignal` lleva `source` + `status` (`ok|degraded|down|asleep|unknown`)
— **nunca se promedian caídas**. `asleep` (Power Monitor) no es `down`.

## Modos de autonomía (`BYEBUT_COMPASS_MODE` o `POST /api/v1/compass/mode`)

| Modo                | Comportamiento                                                            |
| ------------------- | ------------------------------------------------------------------------- |
| `observe` (default) | Solo reporta. Cero side-effects.                                          |
| `recommend`         | Ejecuta acciones `auto` de riesgo `safe_write` (power_ensure, run_smoke). |
| `propose`           | Idem + crea proposals (quedan `pending_approval`).                        |
| `act`               | Reservado — hoy equivale a `propose`.                                     |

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

## Auth dual ( CompassAgent + admin )

`compassAuth` en `routes/compass.ts` acepta dos credenciales:

1. **Admin JWT** (Supabase, rol admin/owner) → acceso completo.
2. **`x-sidecar-key` == `SIDECAR_API_KEY`** → scope reducido:
   `GET *` + `POST /sweep` solamente. Las mutations (`/mode`,
   `/actions/:id/approve`) quedan reservadas al humano.

OJO: el router se monta **sin** `extractJWT()` en `loader.ts` —
`extractJWT` rechaza requests sin Bearer token con 401 antes de que
`compassAuth` pueda evaluar el service key (bug real encontrado
2026-11-27: CompassAgent recibía 401 → fix: JWT chain aplicado solo
en el branch no-service).

## Estado persistido

`.agents/data/compass/`:

- `state-latest.json` — último CompassState
- `history.jsonl` — serie temporal (cap 1000 puntos / 2MB)
- `actions.json` — ledger (cap 500)
- `interventions.jsonl` — loop cerrado: outcome por acción ejecutada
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
- **`replan_proposals[]`** — portfolio vivo: cada trigger activo y cada
  oportunidad vencida (score ≥40, no done/rejected) genera una propuesta
  concreta con evidencia + acción sugerida. El Compass propone; el humano
  (o evolution ledger) decide — nunca re-planifica solo.

## Acciones derivadas (actions.ts)

| Trigger                        | Acción              | Riesgo          | Auto                 |
| ------------------------------ | ------------------- | --------------- | -------------------- |
| Servicio dormible `down`       | `power_ensure`      | safe_write      | sí (mode≥recommend)  |
| Smoke failed o >60min stale    | `run_smoke`         | safe_write      | sí                   |
| Aprobaciones pendientes        | `suggest` (visible) | read_only       | no                   |
| Battery sin writes >48h        | `trigger_mission`   | safe_write      | no (gasta cómputo)   |
| Oportunidad top overdue        | `create_proposal`   | process_control | nunca sin aprobación |
| Replan triggers activos        | `suggest` (visible) | read_only       | no                   |
| Campo débil → par duo sugerido | `run_duo`           | process_control | nunca sin aprobación |

## Features v2 (implementadas 2026-11-27)

- **CompassAgent** — el Compass es el 48º agente del swarm
  (`subagents/compass_agent.rs`, `delegates_http` → `/api/v1/compass/*`).
  Routing por keywords compass/heading/swarm_compass; contrato + smoke
  probe en `agent_contracts.rs`. Cualquier agente puede pedirle el rumbo.
- **`predictions.ts`** — forecast por campo: regresión lineal sobre
  `history.jsonl` (ventana 50, horizonte 24 sweeps), confidence por R².
  `<5` puntos → `insufficient_data` honesto. Expone `state.forecasts`.
- **Dúo dinámico (`duo.ts`)** — `DUO_PAIRS` sigue estático en Rust, pero
  el Compass elige QUÉ par conviene por campo débil (community→docs/facts,
  coproduce→plan/patch/analysis, innovate→analysis/facts) rankeando por
  diversidad de corridas + necesidad de convergencia (`/duo/stats by_pair`).
  Resultado: `state.duo.suggestions` + acción `run_duo` aprobable →
  `POST /api/v1/subagents/duo {duo:{pair}}` en :8084.
- **Portfolio vivo** — `strategy.replan_proposals[]` (ver arriba).
- **Multi-dominio (`domains.ts`)** — `state.domains[]`: pulso por vertical
  (ai-swarm, video-studio, casino-gaming, carbon-esg, web3-blockchain,
  product-verticals) derivado del backing service real. Honesto: mide
  salud del backing, no métricas de uso por vertical (pendiente).
- **Loop cerrado (`outcomes.ts`)** — cada acción executed/auto_executed
  se compara contra el sweep anterior: `interventions.jsonl` guarda
  score_before/after/delta/verdict por campo. `state.learning` resume
  improve_rate + avg_delta. **Correlación, no causalidad** — se declara
  en el propio summary.
- **Fix auth** — `extractJWT` ya no monta antes del router (401 a
  agentes); `compassAuth` aplica la cadena JWT solo en el branch admin.
- **Fix merge acciones** — las `suggested` viejas se descartan si no se
  re-derivan (antes quedaban sugeridas para siempre).

## UI

- `/dashboard/system` → tab **Compass** (default, admin-only): rumbo,
  4 campos expandibles con signals, gaps, acciones con approve, estrategia,
  mapa de servicios.
- `/dashboard` → `CompassSummaryCard` (solo internal admins): rumbo +
  4 scores + gaps críticos + link al Control Center.

## Fuentes de verdad consumidas (sin duplicar)

| Fuente                                                       | Uso                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------- |
| `:8084 /api/v1/power/status`                                 | estados dormible/asleep del governor                                |
| `:8084 /api/v1/subagents/*`                                  | verdict, capacity, contracts, duo, evolution, dataset, tasks, smoke |
| `:8080 /api/swarm/*`                                         | swarm producto + Nervio metrics                                     |
| `:8087 /live` + autopilot/meta-orchestrator                  | prediction sidecar                                                  |
| `scripts/wiring-audit/audit-wiring.mjs`                      | gaps estáticos (vía wiringAuditShared, mismo caché 10min)           |
| `.agents/training`, `event_stream`, `missions`, `duo_traces` | comunidad de la red                                                 |
| `.harness/strategy/portfolio.json`                           | norte estratégico                                                   |

## Features v3 (implementadas 2026-11-27, iteración 2)

- **Scheduler (`scheduler.ts`)** — sweep programado: tick cada
  `BYEBUT_COMPASS_SWEEP_INTERVAL_MIN` min (default 15;
  `BYEBUT_COMPASS_SCHEDULER=off` desactiva). Orden por tick:
  **Escuadra → Compass** — `collectSquare()` lee el state de disco,
  así el Compass ve el squareness fresco. Enganchado post-listen en
  `server/index.ts` (no depende de `backgroundJobsEnabled`). El
  scheduler no cambia el modo de autonomía — solo la cadencia.
- **Gaps de wiring enriquecidos** — `collectWiring()` devuelve
  `detail` con secciones del reporte completo (rust_orphans por
  sidecar, proxy_never_proxied, env_missing names, uncalled sample)
  → `detectGaps` emite `wiring-rust-orphans`, `wiring-proxy-gaps`,
  `wiring-env-missing` (area `repo`).
- **Signal `square_trend`** — el Compass consume el `forecast` de la
  Escuadra: squareness cayendo aparece como signal degraded en
  `connect`, no solo la foto estática.
- **Escuadra v2** — la Escuadra ganó forecast propio
  (`square/forecast.ts`, `state.forecast`) y producers
  (`square/producers.ts` + `POST /square/refresh` admin-only que
  regenera reportes stale). Detalle en `docs/SQUARE.md`.

## Iteraciones futuras (roadmap del compás)

1. **Predicción con :8087** — enchufar `meta_orchestrator`/`business_oracle`
   cuando `history.jsonl` tenga historia suficiente (hoy: regresión lineal
   local determinista).
2. **Métricas de uso por dominio** — `domains.ts` mide salud del backing;
   el siguiente nivel son KPIs por vertical (renders/día, huella CO2,
   engagement) desde Supabase/sidecars.
3. **Autonomía act**: auto-aprobación de `safe_write` con guardrails
   (p.ej. máx N power_ensure/hora, ventana horaria).
4. ~~**Wiring-audit → compass gaps**~~ — hecho (v3): secciones
   proxy/orphans/env del reporte completo.
5. ~~**Sweep programado**~~ — hecho (v3): `scheduler.ts`, interval
   `BYEBUT_COMPASS_SWEEP_INTERVAL_MIN` (default 15min).


---

## Auditoría de frescura — 2026-12-29 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-28
> - Último commit del archivo: 2026-12-21
> - Commits del repo en la ventana de auditoría: 424
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-29T12-53-13Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-30 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-28
> - Último commit del archivo: 2026-12-29
> - Commits del repo en la ventana de auditoría: 437
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-30T00-03-30Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-31 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-28
> - Último commit del archivo: 2026-12-30
> - Commits del repo en la ventana de auditoría: 428
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-31T00-09-35Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
