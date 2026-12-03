# Motor de Tasación — Spec de producto (W2)

> Estado: SPEC (2026-11-28). Síntesis de la misión swarm `tasacion-product-spec`
> (RepoInspector ×3 + ContextBroker sobre :8084) + rutas verificadas en
> `rust-prediction-sidecar` y `server/routes/`.
>
> **Naming**: público = "Motor de Tasación" / "Tasación" / "Proyección".
> Interno = prediction/predictor. Nunca exponer el término "predictor" al usuario final.
>
> **Caja negra (2026-12-01)**: el cliente recibe el RESULTADO preciso y
> verificable, nunca el CÓMO. `tasacion.ts` sanitiza toda respuesta upstream
> con `stripInternalKeys` (denylist: `members`, `method_id`, `methodology`,
> `weights_used`, `sources_used`, `predictor_name`, `formula*`, `method`,
> log-weights Hedge) y traduce `status:"no_backends"` → `"no_data"`. Si se
> agrega un endpoint a la allowlist, DEBE pasar por el mismo sanitizer.
>
> **Contexto honesto**: `/dashboard/predictions` fue movido a `/admin/internal/predictions`
> por auditoría (era herramienta interna en ruta pública). Esto es un producto NUEVO,
> no una resurrección del panel.

## 1. Qué se vende

API + paneles de proyección de series temporales y dominio sobre el motor de
predicción propio (:8087). El comprador no compra "un predictor" — compra
**forecasts confiables con accuracy medido**.

## 2. Allowlist de endpoints (:8087 → `/api/v1/tasacion/*`)

Solo estos. Todo lo demás de :8087 queda interno.

| Endpoint público                 | Backend :8087                               | Notas                                                                              |
| -------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `POST /api/v1/tasacion/forecast` | `POST /api/v1/predictions/unified/predict`  | body: `{domain, series[], horizon, features?}` → `{forecast[], confidence, model}` |
| `GET /api/v1/tasacion/domains`   | `GET /api/v1/predictions/domain/metrics`    | dominios disponibles + accuracy histórico por dominio                              |
| `POST /api/v1/tasacion/predict`  | `POST /api/v1/predictions/ensemble/predict` | predict one-shot con ensemble                                                      |
| `GET /api/v1/tasacion/accuracy`  | `GET /api/v1/predictions/learning/metrics`  | accuracy global por dominio (ventana 30d)                                          |

**Prohibidos** (internos, nunca proxear): `/api/v1/battery/*`,
`/api/v1/predictions/ml/*`, `/learning/export`, `/oracles/*`, `/autopilot/*`,
`/selfplay/*`, `/canonical*` — datos de entrenamiento y oráculos son el foso.

## 3. `server/routes/tasacion.ts` (Express :3002)

Patrón a copiar: `server/routes/factcheckKeys.ts` (API keys) +
`server/routes/publicApi.ts` (superficie pública existente).

```text
POST /api/v1/tasacion/forecast     → proxy :8087 + auth + metering
GET  /api/v1/tasacion/domains      → proxy :8087 + auth
POST /api/v1/tasacion/predict      → proxy :8087 + auth + metering
GET  /api/v1/tasacion/accuracy     → proxy :8087 + auth
GET  /api/v1/tasacion/usage        → usage propio (quota consumida)
```

- **Auth**: API key del usuario (`tasacion_keys` table o reuse factcheck_keys
  con scope `tasacion`). Header `X-Tasacion-Key`.
- **Rate limit**: por key, ej. 60 req/min forecast, 300/día en tier free.
- **Metering**: cada call → `usage_events` (patrón existente) con
  `{key_id, endpoint, domain, latency_ms, ts}` → alimenta billing.
- **Fail-open honesto**: si :8087 está caído → `503 {"error":"engine_unavailable"}`,
  nunca mock silencioso (misma honestidad que `degraded`/`source` en game-dev).

## 4. Página pública `/tasacion` (landing-next)

- Ruta nueva en `src/app/tasacion/page.tsx` — marketing honesta: qué es,
  para quién (fintech, energía, retail — series temporales), precios por tier.
- CTA → signup + API key. Cero mención a "predictor", "sidecar", "swarm".
- Copy sugerido: "Proyecciones con accuracy medido y auditable".

## 5. Paneles forecast en dashboards verticales

Embeber componente `<ForecastPanel domain=...>` (client component que llama
`/api/v1/tasacion/forecast` con la key del org) en:

- `/dashboard/carbon` — proyección CO2
- `/dashboard/enterprise` — proyección de métricas del tenant
- `/dashboard/tv-fleet` — consumo/proyección de dispositivos

Fase 2 — no bloquea el launch de la API.

## 6. Wedge para ground-truth

Agregar a `scripts/ground-truth/ground-truth.config.json`:

```json
{
  "id": "tasacion-api",
  "kind": "business",
  "probe": "http://127.0.0.1:3002/api/v1/tasacion/domains",
  "expect": 200,
  "auth": "env:TASACION_TEST_KEY"
}
```

(ajustar shape real al de los wedges existentes en el config)

## 7. Billing

Tiers iniciales (alinear con `pricing|plans|tier` existente en landing-next):

| Tier       | Forecasts/mes | Dominios    | Precio  |
| ---------- | ------------- | ----------- | ------- |
| Free       | 100           | 3           | $0      |
| Pro        | 10.000        | todos       | $49/mes |
| Enterprise | ilimitado     | todos + SLA | custom  |

Metering vía `usage_events` → invoice en billing ledger existente.

## 8. Fases

- **F1 (esta spec → implementación)**: `server/routes/tasacion.ts` + proxy +
  auth + metering + tests vitest. Sin UI pública todavía (API primero).
  **IMPLEMENTADO 2026-12-01** — drift spec↔código documentado en el header del
  route file: `/forecast`→`unified/predict` recibe `{scope,context:BusinessContext}`
  (NO series temporales — el engine no las tiene); metering real = `api_keys`
  quota + `api_calls_used` (no existe `usage_events`); auth reusa `api_keys`.
- **F2**: página `/tasacion` + keys self-service. **IMPLEMENTADO 2026-12-01** —
  `landing-next/src/app/tasacion/` + `server/routes/tasacionKeys.ts`
  (`/api/v1/tasacion-keys`, JWT owner/admin, reusa `api_keys`).
- **F3**: paneles en dashboards verticales. **IMPLEMENTADO 2026-12-01** —
  `ForecastPanel` en `/dashboard/carbon`, `/dashboard/enterprise`,
  `/dashboard/tv-fleet` sobre endpoints JWT `/api/v1/tasacion/session/*`
  (auth por membresía de org, no API key — drift vs spec que asumía key del
  org en el cliente).
- **F4**: wedge en ground-truth + pricing page. **IMPLEMENTADO 2026-12-01** —
  wedge `motor-tasacion-api` en ground-truth.config.json (shape real =
  valuation wedge, no probe HTTP) + sección API en `/pricing` con precio
  real del SSOT.
- **Checkout self-serve (2026-12-01)**: `POST /api/v1/tasacion-keys/checkout`
  → preapproval plan MP mensual (USD desde DATA_PRICING.apiAccess) +
  data_analytics_subscriptions pending + fila `subscriptions` unificada con
  ref `tasub_*`; webhook preapproval activa/ cancela la sub de datos.
  `GET /tasacion-keys/subscription` + botón en TasacionKeysPanel.
  Baja self-serve: `POST /tasacion-keys/subscription/cancel` (cancela
  preapproval MP + filas locales; 502 si MP falla).

## 9. Riesgos / honestidad

- **Accuracy real**: el producto solo vale si `accuracy` medido es bueno —
  F1 debe incluir endpoint de accuracy ANTES de vender (ya está en allowlist).
- **:8087 está OFFLINE por defecto** (según AGENTS.md) — el proxy debe
  documentar wake-on-demand o el producto queda 503. Decisión: F1 usa
  `power::ensure` equivalente o documenta "engine en cold start ~Xs".
- **Cold start del engine**: si :8087 spawnea lento, el primer request puede
  tardar — medir y cachear warm state.
