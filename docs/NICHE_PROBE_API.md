# NICHE PROBE — API de scraping on-demand + forecast verificable

> Creado: 2026-12-30 · Última verificación: 2026-12-30
> Sidecar: `rust-prediction-sidecar` (:8087) · Módulo: `prediction_modules/niche_probe.rs` + `api/niche_oracle.rs`

## Qué hace

Dado un **nicho** (connector curado), una **URL arbitraria** o ambos, el probe:

1. Fetchea la fuente en tiempo real (HTTP/HTTPS, sin credenciales, cap de tamaño).
2. Extrae una **serie numérica** `[(ts, value)]` con extractores deterministas:
   `json` (arrays, mapas fecha→valor, pares [ts, num]) → `html_table` (filas con celda-fecha + celda-número) → `text` (líneas fecha+número).
3. Calcula un **forecast verificable** con `rust-math-engine`: `least_squares` (grado 1, o 2 con ≥12 puntos) + intervalo `conformal_p80`/`empirical_p80` + clamp anti-explosión.
4. Con `learn:true`, persiste un `PendingNiche` y el scheduler **re-scrapea la misma fuente** al madurar el horizonte → outcome real al learning engine (`OutcomeStream::NicheProbe`).

Nada se inventa: si la extracción produce <5 puntos únicos, responde `insufficient_evidence` con la razón.

## Endpoints (sidecar :8087)

| Método | Path | Descripción |
|---|---|---|
| POST | `/api/v1/niche/assess` | Scrapea y devuelve forecast + evidencia |
| GET | `/api/v1/niche/connectors` | Catálogo de nichos curados |
| GET | `/api/v1/niche/pending` | Predicciones abiertas del modo learn |
| GET | `/api/v1/niche/status` | Salud: enabled, pending, connectors |

### POST /api/v1/niche/assess

Body (JSON):

```json
{
  "connector_id": "wiki_pageviews_es",   // o "url" o "niche" (precedencia: connector_id > url > niche)
  "param": "Uruguay",                      // article / "USD-UYU" según connector
  "niche": "dólar",                        // matchea keywords de connectors
  "metric": "pageviews_daily",             // opcional, default del connector
  "unit": "views/day",                     // opcional, default del connector
  "domain": "Finance",                     // opcional, DomainType (default connector o Valuation)
  "horizon_days": 7,                       // default 7
  "learn": true                            // default false — registra pending auto-resolve
}
```

Respuesta (resumen):

```json
{
  "status": "ok",                          // | "insufficient_evidence" | "fetch_failed"
  "engine": "niche_probe",
  "source": { "connector_id": "...", "url": "...", "urls_tried": [...] },
  "metric": "pageviews_daily",
  "extraction": { "method": "json", "confidence": 0.85, "points": 62, "attempts": [...] },
  "forecast": {
    "forecast_value": 1234.5, "last_value": 1200.0,
    "interval": [1100.0, 1370.0], "interval_method": "conformal_p80",
    "direction": "up", "pct_change": 0.028, "r_squared": 0.91,
    "rmse": 42.0, "clamped": false, "confidence_pct": 78.4,
    "evidence_level": "high", "unit": "views/day"
  },
  "domain": "ArtsCulture",
  "pending_id": "...", "resolve_after": "..."   // solo si learn:true y status ok
}
```

### GET /api/v1/niche/connectors

Devuelve el catálogo: `wiki_pageviews_es` (pageviews diarios Wikipedia ES por artículo) y `fx_frankfurter_series` (series FX por par `BASE-SYMBOL`, default `USD-BRL` — frankfurter no cubre UYU). Cada connector declara dominio, métrica, unidad, param y keywords para matcheo por `niche` libre.

## Connectors curados

Agregar un nicho nuevo = una entrada en `niche_probe::connector_catalog()` con `build_url(param)` que devuelva URLs candidatas (fallbacks) cuyo body contenga fecha+número reconocibles por los extractores. No requiere tocar el resto del pipeline.

## Proxy Express

`server/routes/predictions-rust.ts` (detrás de `requireAuth`):

- `POST /api/v1/predictions/niche/assess` (timeout 25s)
- `GET /api/v1/predictions/niche/connectors|pending|status`

## Estado y auto-resolución

- `.agents/state/pending_niche.json` — pendientes `learn:true`.
- Scheduler `BYEBUT_NICHE_RESOLVE_INTERVAL_SECS` (default 1800s): re-scrapea la fuente, toma el punto más cercano a `resolve_after`, despacha `OutcomeEnvelope` con `source_stream: NicheProbe` → `dispatch_outcome` → `learning_engine` (dataset ML + métricas).
- `was_successful`: actual dentro del intervalo predicho O error relativo <25%.
- Reintentos: máx. 20 (`MAX_RESOLVE_ATTEMPTS`) si la fuente falla.
- El `OutcomeEnvelope` incluye ahora `features["outside_confidence_interval"]` (`1.0`/`0.0`) y `features["rel_error"]`.

## Puente liviano hacia el Swarm (:8084)

Cuando `BYEBUT_NICHE_SWARM_BRIDGE` está activo (default `on`), el probe emite un evento estructurado (`NicheSwarmEvent`) por `POST /api/v1/subagents/execute` hacia el autonomous sidecar (`:8084`) en dos casos:

1. **`forecast_threshold_exceeded`**: en `POST /api/v1/niche/assess`, si `forecast.status == "ok"` y `|pct_change| >= BYEBUT_NICHE_FORECAST_THRESHOLD` (default `0.15`, es decir 15%). La respuesta incluye `swarm_alert` con `event_id`, `event_kind`, `threshold`, `bridge_enabled` y `trigger_analysis`.
2. **`interval_deviation`**: en el scheduler de auto-resolve, si el valor real observado cae fuera del `predicted_interval` (IC).

### Payload emitido a `:8084`

```json
{
  "agent_name": "MarketAgent",
  "task_type": "niche_probe_alert",
  "description": "Niche Probe alert (interval_deviation): metric=pageviews_daily domain=ArtsCulture",
  "parameters": {
    "trigger_analysis": false,
    "event": {
      "event_id": "...",
      "event_kind": "interval_deviation",
      "source_stream": "niche_probe",
      "prediction_id": "...",
      "domain": "ArtsCulture",
      "metric": "pageviews_daily",
      "unit": "views/day",
      "connector_id": "wiki_pageviews_es",
      "niche": "Uruguay",
      "predicted_value": 1234.5,
      "actual_value": 900.0,
      "predicted_interval": [1100.0, 1370.0],
      "pct_change": null,
      "rel_error": 0.37,
      "confidence_pct": 78.4,
      "trigger_analysis": false,
      "detected_at": "2026-12-30T22:59:00Z"
    }
  }
}
```

### Fallo degradado y auth

- **Fail-soft**: la emisión corre en `tokio::spawn` con timeout de **3s**. Si `:8084` está caído, responde HTTP no-2xx o da timeout, `:8087` registra un `warn!` y **no falla ni bloquea** el response de `/assess` ni el ciclo de auto-resolve.
- **Auth saliente**: si están definidos, adjunta `x-sidecar-key` (`SIDECAR_API_KEY`), `x-agent-vc` (`BYEBUT_AGENT_VC_NICHE` o `BYEBUT_AGENT_VC`) y firma HMAC (`sign_reqwest`).

## Env vars

| Var | Default | Efecto |
|---|---|---|
| `BYEBUT_NICHE_ENABLED` | on | `off` apaga endpoints + scheduler |
| `BYEBUT_NICHE_FETCH_ENABLED` | on | `off` deshabilita URL arbitraria (connectors siguen) |
| `BYEBUT_NICHE_MAX_PENDING` | 50 | Cap de pendientes learn |
| `BYEBUT_NICHE_RESOLVE_INTERVAL_SECS` | 1800 | Ciclo del scheduler de resolve |
| `BYEBUT_NICHE_MAX_BODY_BYTES` | 3145728 | Cap de body scrapeado |
| `BYEBUT_NICHE_SWARM_BRIDGE` | on | `off` deshabilita emisión de alertas a `:8084` |
| `BYEBUT_NICHE_SWARM_URL` | `RUST_AUTONOMOUS_SIDECAR_URL` / `http://127.0.0.1:8084` | URL base del autonomous sidecar |
| `BYEBUT_NICHE_SWARM_AGENT` | `MarketAgent` | Agente destino en `POST /api/v1/subagents/execute` |
| `BYEBUT_NICHE_SWARM_TRIGGER_ANALYSIS` | false | `true`/`1` pide disparar tarea de análisis en el evento |
| `BYEBUT_NICHE_FORECAST_THRESHOLD` | `0.15` | Umbral de `\|pct_change\|` para `forecast_threshold_exceeded` |

## Seguridad

- Solo `http(s)` sin credenciales embebidas (`url_allowed`).
- Semáforo de 3 fetches concurrentes, timeout 12s por request.
- Redirects limitados a 3.
- Sin JS rendering: el extractor trabaja sobre el HTML/JSON crudo — páginas que requieren JS pueden dar `insufficient_evidence` (honesto, no inventa).
