> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Ground Truth Engine — fuente única de métricas y valuación

> Creado: 2026-11-18 · Estado: operativo (`scripts/ground-truth/collect.mjs`)
> Regla de oro: **solo métricas `verified` entran a las fórmulas**. Todo lo
> demás queda etiquetado `claimed` / `dead` / `simulated` y fuera de la cuenta.

## Por qué existe

El repo acumuló valuaciones contradictorias ($1.09T → $12B → $440M–$910M →
$2M–8M → 705K LOC vs ~400K vs 235K SLOC) porque cada documento medía con
inputs distintos, sin provenance y contaminado por código muerto, stubs y
claims no verificados. Este engine reemplaza eso por un pipeline
determinista y re-ejecutable.

## Arquitectura (4 capas)

```
SENSORES (medición determinista)
  S1 repo-metrics      archivos + líneas por área (disco)
  S2 valuation-engine  specs/byebut-technical-financial-valuation (analyze --json)
  S3 wiring            último reports/wiring-audit-*.json
  S4 envmesh           último reports/envmesh-*.json
  S5 doc-freshness     último reports/doc-freshness-*.json
  S6 runtime           GET /health ×8 servicios
  S7 pricing           packages/pricing/src/constants.ts (SSOT)
  S8 billing-live      Supabase PostgREST → billing_ledger → ARR/MRR medido
        │
ESQUEMA CANÓNICO (provenance por métrica)
  {name, value, unit, status, source, measured_at}
  status ∈ verified | claimed | dead | simulated | skipped | degraded
        │
MODELOS (fórmulas transparentes en collect.mjs)
  - replication_cost: wired_LOC × USD/LOC ($3–6, asistido por IA)
  - business_dcf:     ARR escenarios × margen 70% / (1.20)^t, 3 años, sin terminal
        │
SALIDAS
  reports/ground-truth/ground-truth-<ts>.json  snapshot completo
  reports/VALUATION_LATEST.json                canónico (lo que vale HOY)
  docs/VALUATION_CURRENT.md                    reporte humano
```

## Uso

```bash
npm run ground-truth              # pipeline completo (incluye motor TS)
npm run ground-truth -- --no-engine   # sin motor TS (rápido)
npm run ground-truth -- --json        # solo resumen JSON a stdout
```

## Cómo se delega al swarm

El loop completo del swarm ya produce los insumos que este engine consume:

| Agente                                                       | Aporta                                        |
| ------------------------------------------------------------ | --------------------------------------------- |
| `WiringAuditAgent` / `scripts/wiring-audit/audit-wiring.mjs` | S3 — rutas, huérfanos, env vars               |
| `EnvMeshAgent` / `scripts/envmesh/audit-env.mjs`             | S4 — variables sin definir                    |
| `DocFreshnessAgent`                                          | S5 — docs stale/rotos                         |
| `GuardianBriefingAgent`                                      | agrega todo en `briefing-latest.json` cada 6h |

Para correr el loop completo end-to-end:

```bash
npm run ground-truth:loop   # agentes → wiring-contract → gate → collect → briefing
```

## Reglas de honestidad (no negociables)

1. Ningún documento puede citar una cifra de valuación sin link a
   `reports/VALUATION_LATEST.json`.
2. "Patent Pending" sin número de solicitud/recibo oficial = `claimed`, $0.
3. Código en `_attic/`, `*.test.*` no ejecutable, stubs y módulos sin ruta
   API = `dead`, excluido del wired_loc.
4. Escenarios DCF son **escenarios**, no forecasts — el ARR real sale del
   sensor S8 (billing_ledger); si Supabase no responde queda `claimed`.
5. Reportes fechados e inmutables en `reports/ground-truth/` — la historia
   de cómo cambió el valor es parte del activo.

## Wiring Contract — ratchet de deuda de conexiones (2026-11-18)

`scripts/wiring-contract/` convierte el wiring audit en un **contrato
machine-readable** y un **trinquete**: la deuda de conexiones solo puede
bajar, nunca subir.

| Pieza                | Qué hace                                                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build-contract.mjs` | Lee el último `wiring-audit-*.json` → `reports/wiring-contract-latest.json`. Detecta **archivos candidatos a poda** (todos sus `pub` items son huérfanos) y los agrupa en waves por directorio (`prune_plan`). Ojo: el audit capa la lista de huérfanos en 200/sidecar; el total real sale de `orphan_count`. |
| `gate.mjs`           | Compara el contrato contra `baseline.json`. Exit 1 si `rust_orphans_total`, `express_routes_uncalled`, `env_vars_missing` o `dead_file_candidates` SUBEN, o si `frontend_calls_missing_backend > 0`. Si bajan, sugiere `--update`.                                                                            |
| `baseline.json`      | El techo de deuda actual (7.340 huérfanos, 1.937 rutas sin consumidor, 267 env vars). Versionado en git.                                                                                                                                                                                                      |

Uso:

```bash
npm run wiring:contract          # genera/actualiza el contrato
npm run wiring:gate              # check — falla si la deuda empeora
npm run wiring:baseline          # fija el baseline actual (tras una poda)
npm run wiring:contract:refresh  # re-corre audit-wiring + contrato
```

El `ground-truth:loop` ya corre contract+gate automáticamente después de
los agentes auditores. Para agregarlo a CI o pre-commit:
`node scripts/wiring-contract/build-contract.mjs --refresh && node scripts/wiring-contract/gate.mjs`

**Regla**: un PR que aumente la deuda de conexiones falla el gate. La única
forma de subir el baseline es `--update` explícito y justificado.

## Pendiente (sensores a construir)

- **S9 deploy-live**: Vercel/Railway API para deploys activos reales.
- **S10 market-data**: WebResearchClient (:8087) formalizado como sensor de
  TAM/competidores con fuentes citadas.
- **S11 ip-forge**: `rust-patent-forge scan` periódico → novelty score por
  cluster como input de relief-from-royalty.
- **Agente nativo**: `GroundTruthAgent` en `rust-autonomous-sidecar` que
  corra `collect.mjs` en scheduler (mismo patrón que DocFreshnessAgent).

## Documentos SUPERSEDED

Los siguientes docs fueron movidos a `docs/archive/superseded/` el
2026-11-18 por contener cifras no verificadas que contaminaban la
evaluación: `VALUATION_REPORT.md`, `VALUATION_REPORT_2026-11-03.md`,
`BYE_TOKENOMICS_PREDICTION_2026-10-14.md`, y el `VALUATION_SUMMARY.md`
del spec de valuación.
