# ByeBut Square (Escuadra) — Motor de Conformidad

> Implementado 2026-11-27. Complemento del Compass: el Compass mide
> **hacia dónde va** el sistema (rumbo, scores, acciones); la Escuadra
> mide **si lo construido está alineado** — código ↔ contratos ↔ docs ↔
> config ↔ schema. En dibujo técnico: el compás traza dirección, la
> escuadra garantiza el ángulo recto.

## Principio

**Read-only por diseño.** La escuadra mide y reporta; no actúa (las
acciones son territorio del Compass). No tiene modes ni autonomy —
solo `squareness` + `findings`.

Regla de honestidad (heredada del Compass): fuente ausente o stale →
`status: 'unknown'`, nunca `down`. `unknown` no castiga el score global.

## Arquitectura

```text
server/services/square/
  types.ts    → SquareCheck, SquareFinding, SquareState, CheckStatus
  checks.ts   → registro CHECKS[] + 10 runners (estáticos/live/repo)
  engine.ts   → runSweep → aggregate → persist → getters

server/routes/square.ts → /api/v1/square/* (auth dual = compass)
```

Persistencia: `.agents/data/square/` → `state-latest.json` +
`history.jsonl` (cap 500 puntos).

## Score

`squareness` (0-100) = media ponderada de checks con `status != 'unknown'`.
Bandas: `square` ≥90 · `minor_deviation` ≥70 · `crooked` ≥40 · `critical` <40.

Cada check: `{ id, label, status, score, weight, findings[], source,
report_age_hours?, duration_ms? }`. Finding: `{ id, severity, title,
detail, evidence }`. Reportes >72h → `degraded` (stale ≠ falla).

## Checks v1

| id                     | Familia    | Fuente                                                  | Qué mide                                                                                             |
| ---------------------- | ---------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `wiring_contract`      | estático   | `reports/wiring-contract-latest.json` + `baseline.json` | Ratchet de deuda: métricas que suben vs baseline + regla absoluta `frontend_calls_missing_backend=0` |
| `wiring_audit`         | estático   | último `reports/wiring-audit-*.json`                    | Endpoints faltantes, rutas sin consumidor, env vars                                                  |
| `mock_audit`           | estático   | último `reports/mock-audit-*.json`                      | Mocks/hardcodes en producción (Math.random en auth/billing = critical)                               |
| `doc_freshness`        | estático   | último `reports/doc-freshness-*.json`                   | Docs stale vs git, referencias rotas, docs sin fecha                                                 |
| `envmesh`              | estático   | último `reports/envmesh-*.json`                         | env vars required faltantes, declaradas sin definir, undeclared                                      |
| `ground_truth`         | estático   | `reports/VALUATION_LATEST.json`                         | Ratio métricas verified/total (claimed/dead/simulated fuera)                                         |
| `agent_contracts`      | live :8084 | `GET /api/v1/subagents/contracts`                       | Coverage contrato↔agente, success_rate por agente, nunca ejecutados                                  |
| `smoke`                | live :8084 | `GET /api/v1/subagents/smoke/last`                      | Sondas delegates_http: failed/total, edad del reporte                                                |
| `doc_routes_alignment` | repo       | `AGENTS.md` ↔ `landing-next/src/app/dashboard/`         | Rutas `/dashboard/*` documentadas vs. dirs reales                                                    |
| `contract_references`  | repo       | `agent_contracts.rs` ↔ filesystem                       | `references:` de contratos (consts + strings) que apuntan a paths muertos                            |

## Endpoints

```text
GET  /api/v1/square/state              → SquareState (o sweep si >60s)
POST /api/v1/square/sweep              → fuerza sweep fresco
GET  /api/v1/square/checks/:id         → corre UN check puntual (no persiste)
GET  /api/v1/square/history?limit=N    → serie temporal
POST /api/v1/square/refresh            → regenera reportes vía producers
                                        (admin-only; {"checks":[...],
                                        "include_heavy":true})
```

Auth dual (idéntica a compass): admin JWT (rol admin/owner/super_admin)
completo; service key `x-sidecar-key` con scope `GET + POST /sweep`.

## Integración con el Compass

- `compass/network.ts` → `collectSquare()` lee
  `.agents/data/square/state-latest.json` **de disco** (no HTTP — sin
  dependencia circular ni de que el endpoint esté vivo). Stale >24h →
  `missing`.
- `compass/scoring.ts`:
  - `scoreConnect` suma signal `square_score` (peso 2): squareness
    ≥80 ok / ≥50 degraded / <50 down.
  - `detectGaps` emite gap `square-crooked` si squareness <70 y un gap
    por check `degraded|down` con `area: 'repo'`.

## UI

`/dashboard/system` → tab **Escuadra** (`SquarePanel.tsx`, admin-only,
icono `Ruler`): squareness global + bandas, findings totals, checks
expandibles con findings/severidad/evidencia/edad de reporte, auto-refresh
60s + botón sweep.

## Features v2 (implementadas 2026-11-27, iteración 2)

- **Forecast (`forecast.ts`)** — `state.forecast`: regresión lineal sobre
  `history.jsonl` (ventana 50, horizonte 24 sweeps, confidence=R²) para
  squareness global + forecast por check. `degrading_checks` /
  `improving_checks` rankeados. `<5` puntos → `insufficient_data`.
  `SquarePanel` muestra predicted/delta/confidence en la card de score.
- **Producers / check runner (`producers.ts`)** — mapa check→productor
  del reporte fuente: scripts (`wiring-audit`, `wiring-contract`,
  `mock-audit --warn`, `ground-truth` marcado `heavy`) y agentes del
  swarm (`EnvMeshAgent`, `DocFreshnessAgent` vía
  `POST :8084/subagents/execute` con `background:true` → task_id async).
  `wiring_contract` declara `after: wiring_audit` (orden de ejecución).
- **`POST /api/v1/square/refresh`** — corre los producers (default:
  todos los no-heavy; `{"checks":[...],"include_heavy":true}` para
  acotar) y re-sweep. **Admin-only**: el service key sigue con scope
  `GET + POST /sweep` — regenerar reportes gasta cómputo, queda para
  el humano. Los producers tipo agente devuelven `dispatched` +
  `task_id` (el reporte aterriza async — honesto).

## Roadmap (iteraciones futuras)

1. **Schema-vs-queries**: columnas que `server/routes/` usa vs. schema
   vigente de `supabase/migrations/` (necesita parser SQL + introspección).
2. **Contract-lint profundo**: pegar tasks reales a agentes y validar
   outputs contra `outputs[]` declarados en `agent_contracts.rs`.
3. **Acciones**: hoy read-only; si se agregan, seguir el patrón de
   autonomía del Compass (modes + risk + approval).
4. ~~**Check runner**~~ — hecho: `POST /square/refresh` + producers.
5. ~~**Tendencia**~~ — hecho: `state.forecast` (forecast.ts).
