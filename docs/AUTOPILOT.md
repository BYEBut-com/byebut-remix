# AUTOPILOT — governance automático del StrategyRegistry (:8087)

Scheduler interno del `rust-prediction-sidecar` que corre el ciclo de vida
de estrategias de ensemble **sin intervención manual**: busca la mejor
combinación de métodos por dominio sobre el historial real de ejecución,
valida candidatos y —solo si se habilita explícitamente— promueve.

> **Modo por defecto: SHADOW (Option A).** El autopilot calcula todo y
> loguea qué _se promovería_, pero **no toca el registry ni el
> EnsembleForecaster**. La promoción real requiere
> `BYEBUT_AUTOPILOT_PROMOTE=on`. Esto es deliberado: un bug en la evidencia
> no puede cambiar el comportamiento productivo sin opt-in.

## Qué hace cada ciclo

1. Corre `combination_search::search_all` sobre
   `.agents/state/prediction_execution_records.jsonl` (mismas funciones que
   `POST /api/v1/predictions/combination-search` — sin self-call HTTP).
   Umbral de datos: `MIN_SAMPLES=30` records por dominio, ≥2 métodos —
   dominios con menos datos reportan `insufficient_data` y se saltean.
2. Upserta los `StrategyCandidate` en `strategies.json` (evidencia idéntica
   al flujo manual → los mismos gates aplican).
3. Candidatos con robustness `win_rate ≥ 0.6` → transición
   `candidate → validated` (reason `autopilot:robustness_passed`).
4. Estrategias que pasan `promotion_gates` (folds ≥60%, mejora ≥5%,
   robustness ≥60%):
   - **shadow**: acción `promoted_shadow` en el reporte — nada se aplica.
   - **promote** (`BYEBUT_AUTOPILOT_PROMOTE=on`): transición a `promoted`
     (reason `autopilot:promotion_gates_passed`) + override en el
     `EnsembleForecaster` para ese dominio.
5. **Retirement conservador** (default on, `BYEBUT_AUTOPILOT_RETIRE=off` lo
   apaga): una estrategia `promoted` solo pasa a `retired` con reason
   `autopilot:decayed` si TODO se cumple:
   - el search fresco del dominio tiene datos suficientes (`status: ok`),
   - su combinación de métodos **ya no aparece** entre los candidatos, y
   - hay evidencia clara: existe un candidato alternativo elegible **o**
     drift severo del ensemble en ese dominio (`drift_report`).

Fail-soft: cualquier paso que falla loguea `warn` y el ciclo sigue; un
panic en un ciclo no tumba el scheduler (cada ciclo corre en su propia
task tokio).

## Endpoints

| Método | Ruta                                   | Qué devuelve                                                                  |
| ------ | -------------------------------------- | ----------------------------------------------------------------------------- |
| GET    | `/api/v1/predictions/autopilot/status` | modo, intervalo, running, último ciclo completo, `next_run_eta`               |
| POST   | `/api/v1/predictions/autopilot/run`    | dispara un ciclo manual (puede tardar minutos); `409` si ya hay uno corriendo |

Auth: heredan el guard global `SIDECAR_API_KEY` (`X-Sidecar-Key` header o
`?key=` query param) — igual que el resto de `/api/v1/predictions/*`.

## Métricas Prometheus

`GET /api/v1/predictions/prometheus` — text exposition 0.0.4 con:

- `byebut_prediction_records_total{domain,method}` — records del JSONL.
- `byebut_prediction_records_with_outcome_total{domain}` — con `actual_*`.
- `byebut_ensemble_members{domain,method}` — votos de ensemble members.
- `byebut_strategies{domain,state}` — registry por lifecycle.
- `byebut_oracle_pending{oracle_id}` / `byebut_oracle_resolved_total{oracle_id}`.
- `byebut_metrics_parse_errors_total`, `byebut_metrics_scrape_timestamp_seconds`.

> **Nota de ruta**: `/api/v1/predictions/metrics` ya existía (métricas JSON
> del engine). El exposition format vive en `/api/v1/predictions/prometheus`
> para no pisar esa ruta. El `/metrics` raíz sigue siendo el de battery
> (main.rs).

Scrapers: si `SIDECAR_API_KEY` está seteada, mandar la key por header
`X-Sidecar-Key` o como query param `?key=...` en el `metrics_path`.

## Variables de entorno

| Var                                | Default      | Efecto                                                                              |
| ---------------------------------- | ------------ | ----------------------------------------------------------------------------------- |
| `BYEBUT_AUTOPILOT`                 | on           | `off`/`0`/`false`/`no` desactiva el scheduler (los endpoints manuales siguen vivos) |
| `BYEBUT_AUTOPILOT_INTERVAL_SECS`   | `21600` (6h) | intervalo del ciclo (mínimo 60s)                                                    |
| `BYEBUT_AUTOPILOT_PROMOTE`         | off (shadow) | `on` habilita promoción REAL al estado `promoted`                                   |
| `BYEBUT_AUTOPILOT_RETIRE`          | on           | `off` desactiva el auto-retire de `promoted`                                        |
| `BYEBUT_STRATEGY_REQUIRE_MEASURED` | off          | (registry) si `=1`, `evidence_class: synthetic` no puede promoverse                 |

## Operación

```bash
# Estado actual
curl -H "X-Sidecar-Key: $KEY" http://127.0.0.1:8087/api/v1/predictions/autopilot/status

# Correr un ciclo manual (shadow — no aplica nada)
curl -X POST -H "X-Sidecar-Key: $KEY" http://127.0.0.1:8087/api/v1/predictions/autopilot/run

# Prometheus text
curl -H "X-Sidecar-Key: $KEY" http://127.0.0.1:8087/api/v1/predictions/prometheus
```

El resumen de cada ciclo queda en `last_run` del status endpoint y los
reportes de búsqueda completos se persisten en
`.agents/state/models/strategy_reports/search_*.json`.

## Rollback

- **Volver a shadow**: sacar `BYEBUT_AUTOPILOT_PROMOTE` (o poner cualquier
  valor ≠ `on`) y reiniciar el sidecar. Las transiciones ya aplicadas
  quedan auditadas en `strategies.json` → `transitions[]`.
- **Retirar una estrategia promovida a mano**:
  `POST /api/v1/predictions/strategies/retire {"strategy_id": "...", "reason": "..."}`
  — quita el override del forecaster automáticamente.
- **Apagar todo**: `BYEBUT_AUTOPILOT=off` (scheduler) — el registry y los
  endpoints `/strategies/*` siguen disponibles para operación manual.
