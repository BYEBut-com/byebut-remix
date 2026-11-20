# Walk-Forward Validation Improvements — CombinationSearcher

> **Fecha**: 2026-12 (implementación). **Scope**: `rust-prediction-sidecar/src/prediction_modules/combination_search.rs` (+ plumbing en `strategy_registry.rs` y `api/autopilot.rs`).
> **Principio**: cambios 100% aditivos — `walkforward_score` y todos los campos previos se mantienen; las métricas nuevas son `Option<>` y nunca se fabrican.

## Contexto

`score_slice` devuelve **error** (menor = mejor): media del error relativo
`|p−a|/max(|p|,|a|)` clampeado a [0,1] sobre las 3 dimensiones
(impact, cost, time_hours). Todas las fórmulas de abajo están adaptadas a
esa convención — en quant-finance clásico WFE usa performance (mayor =
mejor); acá se invierte.

## 1. WFE — Walk-Forward Efficiency

Por candidato, el searcher ahora computa dos scores:

- **OOS** (`walkforward_score`, ya existía): media de los fold scores
  out-of-sample (pesos de train_i evaluados congelados sobre fold i).
- **IS** (`is_score`, nuevo): media de los fold scores **in-sample** — los
  MISMOS pesos_i (replay Hedge sobre train_i) evaluados sobre el mismo
  train_i. Fold 0 → `None` (pesos uniformes, no hay fit que medir). Se
  computa solo en `eval_subset` (el robustness bootstrap lo saltea con
  `with_is=false` para no pagar folds−1 `score_slice` extra por mundo).

**Fórmula** (adaptada a error, menor=mejor):

```
walkforward_efficiency = is_score / walkforward_score      (oos)
```

| Valor | Interpretación                                             |
| ----- | ---------------------------------------------------------- |
| `1.0` | Cero degradación OOS (IS = OOS)                            |
| `→0`  | Overfit severo (IS casi perfecto, OOS mucho peor)          |
| `>1`  | OOS mejora al IS (régimen favorable) — se reporta tal cual |

**Guards** (nunca fabrica): scores no finitos → `None`; ambos ≈0 → `Some(1.0)`;
IS≈0 con OOS>0 → `Some(0.0)`; OOS≈0 con IS>0 → `None` (ratio no interpretable).

**Umbral sano sugerido: ≥ 0.6** → el error OOS no supera ~1.67× el IS.

Campos nuevos en `StrategyCandidate` (serde `#[serde(default)]`,
backward compat con JSON viejo): `is_score`, `walkforward_efficiency`,
`robust_score`. Se persisten en el reporte JSON y en la evidencia del
registry (vía autopilot `candidate_evidence`).

## 2. Robust score — agregación risk-adjusted

```
robust_score = mean(fold_scores) − λ · stddev_poblacional(fold_scores)
```

- λ configurable: **`BYEBUT_SEARCH_RISK_LAMBDA`** (f64 ≥ 0, default **0.5**;
  inválido/negativo → default).
- Stddev **poblacional** (÷n): los folds SON la población evaluada, no una
  muestra.
- Se reporta **al lado** de `walkforward_score` (no lo reemplaza).
- **Tiebreaker**: el ranking final de candidatos ordena por
  `walkforward_score` asc y desempata por `robust_score` asc. El greedy
  forward selection sigue rankeando por `walkforward_score` puro
  (velocidad/simplicidad — documentado en código).

## 3. Rolling training window (regime adaptation)

`train_slice(obs, end, window)`:

- **`BYEBUT_SEARCH_TRAIN_WINDOW=0`** (default): todo el historial previo a
  cada fold — comportamiento original, sin cambios.
- **`N>0`**: solo los últimos N records antes de cada fold. Los pesos Hedge
  se adaptan al régimen reciente en vez de arrastrar historia heterogénea
  (clave ahora que llegan oráculos de dominios/regímenes distintos).
- El **replay de pesos finales** (`candidate.weights`, los que se
  promoverían a producción) usa el MISMO slice de entrenamiento que la
  validación — la estrategia nace con la ventana con la que fue medida.
- Trazabilidad: `DomainSearchReport.train_window` + `methodology` del
  reporte indica el modo ("ALL prior records" vs "last N records (rolling
  window)").

## 4. Folds configurables

- **`BYEBUT_SEARCH_FOLDS`**: override de `DEFAULT_FOLDS` (5), clamp a
  **3..=10**. Fuera de rango → clamp; no parseable → default.
- Ojo: el body del endpoint `POST /api/v1/predictions/combination-search`
  sigue aceptando `folds` por request (clamp propio 2..20) — el env solo
  afecta el default.

## Env vars summary

| Var                           | Default | Rango          | Efecto                                        |
| ----------------------------- | ------- | -------------- | --------------------------------------------- |
| `BYEBUT_SEARCH_FOLDS`         | 5       | 3..=10 (clamp) | Nº de folds walk-forward                      |
| `BYEBUT_SEARCH_TRAIN_WINDOW`  | 0       | usize ≥0       | 0=todo el historial; N=últimos N records/fold |
| `BYEBUT_SEARCH_RISK_LAMBDA`   | 0.5     | f64 ≥0 finito  | λ de robust_score                             |
| `BYEBUT_STRATEGY_REQUIRE_WFE` | off     | flag           | Gate WFE opt-in en promotion_gates            |
| `BYEBUT_STRATEGY_WFE_MIN`     | 0.6     | f64            | Umbral WFE si el gate está ON                 |

## Superficie expuesta

- `GET/POST combination-search`: `reports[]` serializa los campos nuevos
  automáticamente (`is_score`, `walkforward_efficiency`, `robust_score`,
  `train_window`). El `summary.top_candidate` del handler no se tocó
  (archivo fuera de scope).
- Autopilot: `candidate_evidence` persiste las métricas nuevas en
  `strategies.json`; las acciones `promoted`/`promoted_shadow` incluyen
  `walkforward_efficiency` y `robust_score`.

## Recomendación: ¿WFE como promotion gate?

**Recomendación: SÍ, pero en dos pasos — no activarlo todavía.**

1. **Ahora (hecho)**: plumbing opt-in — `BYEBUT_STRATEGY_REQUIRE_WFE=1`
   en `promotion_gates` (strategy_registry.rs), default OFF, fail-closed
   si la evidencia no trae el campo.
2. **Próximo ciclo de autopilot (~6h por dominio)**: dejar que el search
   pueble `walkforward_efficiency` en la evidencia del registry y mirar la
   distribución real. Con `BYEBUT_STRATEGY_REQUIRE_MEASURED=1` ya activo,
   los datos son measured-only — la distribución será honesta.
3. **Activar** `BYEBUT_STRATEGY_REQUIRE_WFE=1` (umbral 0.6) cuando haya
   ≥ ~20-30 candidatos evaluados por dominio y el umbral no esté
   rechazando todo (o calibrar `BYEBUT_STRATEGY_WFE_MIN` a un percentil
   sano, p.ej. p25 de la distribución observada).

**Razonamiento**: WFE es el detector de overfit más directo que tenemos —
los folds-ganados y el delta vs baseline ya castigan, pero un candidato
puede ganar folds con un fit IS↔OOS degradado (pesos que "memorizan" el
train). Costo de activarlo antes de tiempo: falsos negativos en dominios
con pocos folds o scores ruidosos cerca de 0 (WFE es sensible cuando
is_score ≈ 0 — de ahí los guards). Por eso va detrás de un flag, no hard.

**Nota sobre `train_window`**: si se activa `BYEBUT_SEARCH_TRAIN_WINDOW>0`,
los WFE históricos (ventana=0) y nuevos (ventana=N) no son comparables
directamente — la evidencia del registry ya guarda `train_window` por
candidato para poder segmentar la distribución antes de fijar el umbral.
