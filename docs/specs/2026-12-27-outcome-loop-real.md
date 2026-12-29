# Spec — Outcome Loop Real (realidad medida → predictor aprende)

> Creado: 2026-12-27 · Estado: propuesta para implementación
> Pedido del usuario: "nos alimentemos de datos, de métricas, todo lo que sea
> medible para poder monetizarlo... el sistema que nos elijan".
> Doc padre: `docs/ESTRATEGIA_DATOS_PREDICCION_MONETIZACION.md`

## 1. Problema

El loop predict→resolve→learn del prediction sidecar (:8087) está completo,
pero **solo se alimenta de**:

- Oráculos externos (29 APIs: clima, finanzas, geo) — ground truth público
- Dev-outcomes del swarm (agentes reportan sus ejecuciones)
- Business oracle (MRR/ARR manual)
- Viability outcomes (reportados a mano por humano/agente)

**Ningún dato de usuario real cierra el loop.** La telemetría de
dispositivos (`device_telemetry_samples`), las sesiones de energía BEDS
(`smart_tv_sessions`) y el comportamiento de familias se guardan en Supabase
pero nunca vuelven como `actual_*` al learning engine. Resultado: el
predictor no puede aprender de clientes reales — la promesa de
"predicciones que mejoran con cada cliente" hoy es falsa.

## 2. Diseño: OutcomeBridge

Un cron script (mismo patrón que `debate-cycle.mjs` /
`doc-freshness` / `canonical-sync` en `ecosystem.config.cjs`) que corre cada
N horas y hace dos cosas por fuente de datos:

```
Fase P (predict) — si el dominio tiene evaluación programada:
  → POST :8087/api/v1/viability/assess  (crea pending con predicted_value)

Fase R (resolve) — cuando la realidad ya es medible:
  → agrega datos reales de Supabase
  → POST :8087/api/v1/viability/outcomes  (resuelve pendings → aprende)
  → fallback: POST :8087/api/v1/predictions/feedback (outcome sin pending)
```

### Por qué viability oracle y no solo feedback

`feedback` registra outcomes pero sin pending no hay par
(predicted, actual) → no calibra. `viability/assess` crea el pending con la
predicción del ensemble y `outcomes` lo resuelve → `PredictionExecutionRecord`
→ Hedge weights + ML retrain + calibración isotónica. Es el loop completo.

### Por qué :8087 directo y no el proxy Express

El proxy `/api/v1/viability/*` cobra $BYE en `assess` (correcto para
clientes). El bridge es **infraestructura nuestra generando datos de
entrenamiento** — llama a :8087 con `x-sidecar-key` (env `SIDECAR_API_KEY`,
mismo patrón que usan los sidecars entre sí). Sin costo $BYE.

## 3. Fuentes de datos → dominios (mapping)

| # | Fuente real (Supabase) | Dominio | Métrica | Qué predice |
|---|------------------------|---------|---------|-------------|
| 1 | `smart_tv_sessions` (co2_grams_avoided, methodology) | `EnergySystems` | `kwh_avoided_day` | kWh evitados del fleet en 24h |
| 2 | `screen_time_daily_summary` (total_minutes, limit_exceeded — VERIFICADO) | `Health` ⚠️ver §6 | `screen_time_hours_day` + `limit_exceeded` | horas de pantalla del día + si excede límite |
| 3 | `subscriptions` + billing events | `Monetization` | `mrr_usd` | ya cubierto por business_oracle (auto-report pendiente) |
| 4 | `carbon_logs` | `ESGCompliance` | `co2_kg_day` | CO₂ evitado diario por familia/org |

### Telemetría verificada (2026-12-27, contra código)

- **Screen time**: `device-agent/main.py` → `report_screen_time()` cada
  5 min → `POST /api/child-devices/{device_id}/screen-time` → upsert en
  `screen_time_daily_summary` (`child_device_id`, `date`, `total_minutes`,
  `daily_limit_minutes`, `limit_exceeded`). El agente es la fuente de
  verdad — NO se insertan sesiones falsas (comentario explícito en
  `childDevices.ts:1770`).
- **BEDS**: `smart_tv_sessions` con `co2_grams_avoided`,
  `emission_factor_kg_per_kwh`, `methodology` ∈ {`measured_agent_reported`,
  `estimated_spec`} por `organization_id`.
- **Device metrics**: `device_telemetry_samples` (cpu/ram/disk/net/temp/
  procs via TelemetryUploader cada 60s) — útil para features, no como
  outcome primario.

**Orden de implementación sugerido**: #1 BEDS energy primero — es el único
con telemetría ya medida en producción potencial (casinos/hoteles piloto),
metadata de metodología honesta (`measured` vs `estimated`), y valor
directo de monetización (performance pricing).

## 4. Implementación — `scripts/outcomes/outcome-bridge.mjs`

```text
Modos:
  node scripts/outcomes/outcome-bridge.mjs beds-energy [--dry-run]
  node scripts/outcomes/outcome-bridge.mjs family-telemetry [--dry-run]
  node scripts/outcomes/outcome-bridge.mjs monetization [--dry-run]
  node scripts/outcomes/outcome-bridge.mjs all
```

### 4a. Modo `beds-energy` (primer slice)

```text
Cada ciclo (cada 6h, pm2 cron):

1. Query Supabase: smart_tv_sessions últimos 25h
   group by organization_id → {kwh_avoided, co2g, sessions, %measured}

2. Para cada org con actividad:
   a) Si no hay pending para (EnergySystems, fleet-<orgId>, kwh_avoided_day)
      → POST :8087 /viability/assess {
          domain: "EnergySystems",
          subject: "fleet-<orgId>",
          metric: "kwh_avoided_day",
          horizon_days: 1,
          features: { sessions_24h, pct_measured, fleet_size }
        }
      → guarda assessment_id en state

   b) Si hay pending maduro (resolve_after < now):
      → POST :8087 /viability/outcomes {
          assessment_id,
          metric: "kwh_avoided_day",
          value: <kwh real agregado>,
          source: "smart_tv_sessions",
          period: "<fecha>"
        }
      → el learning engine aprende (predicted vs actual)
```

**Estado**: `.agents/data/outcome-bridge-state.json` —
`{ "beds-energy": { "<orgId>": { "pending_id": "...", "created_at": "..." } } }`
**Log**: `.agents/data/outcome-bridge.jsonl` — un evento por outcome emitido.

### 4b. Modo `family-telemetry` (segundo slice)

```text
Fuente verificada: screen_time_daily_summary (NO device_telemetry_samples
para screen time — ese uploader lleva cpu/ram/disk/net/temp/procs).

1. Query Supabase: screen_time_daily_summary por child_device_id + date
   → { total_minutes, daily_limit_minutes, limit_exceeded }
   Join a devices/child_devices para agregar por familia/padre
   (organization_id o parent user_id — NUNCA exponer niño individual).

2. Dos métricas de outcome por dispositivo/día:
   a) screen_time_hours_day — valor real = total_minutes/60
   b) limit_exceeded — valor real = 0|1 (binario, perfecto para
      was_successful del learning engine)

3. Flujo viability igual que beds-energy:
   assess { domain, subject: "family-<accountId>-dev-<hash>", metric,
            horizon_days: 1, features: {dow, device_type, limit_minutes} }
   → outcomes al día siguiente con los valores reales.

   Features útiles ya disponibles: day-of-week, límite diario configurado,
   historial de la semana (weekly summary existe en el tracker).
```

### 4c. Modo `monetization`

```text
Business oracle ya existe (:8087 /api/v1/business/*). El gap es que
alguien tiene que reportar MRR/ARR manualmente. El bridge puede:
  1. Agregar subscriptions/billing de Supabase → MRR/ARR/usuarios
  2. POST /api/v1/business/outcomes con los valores agregados
```

## 5. Registro en ecosystem.config.cjs

```js
{
  name: 'outcome-bridge',
  cron_restart: '15 */6 * * *',  // cada 6h, offset de los demás crons
  script: 'scripts/outcomes/outcome-bridge.mjs',
  args: 'beds-energy',          // primer slice; 'all' cuando estén los 3
  env: { ... }
}
```

## 6. Decisiones abiertas

1. **Dominio para familia/screen-time**: `DomainType` no tiene Family ni
   ParentalControl. Opciones: `Health` (bienestar digital), `Education`
   (rendimiento), `Psychology`. Recomendado: `Health` — screen time y
   bienestar son el claim público del vertical familia. Alternativa:
   proponer `FamilyWellbeing` como DomainType nuevo (cambio en Rust +
   migración de métricas — más trabajo, más limpio semánticamente).
2. **Screen time real**: verificar si `screen_time_tracker.py` sube datos
   a `device_telemetry_samples` o a otra tabla. Si no sube, el slice
   family-telemetry necesita primero wiring device-agent → endpoint.
3. **Dedup**: un org puede tener >1 pending por métrica — el matching de
   viability outcomes por (domain, subject, metric) resuelve el más maduro;
   el bridge debe evitar crear pendings duplicados (state file).
4. **Privacidad**: outcomes agregados por org/familia — NUNCA datos de
   menores individuales sin consentimiento. El subject es el id de org o
   family account, no el niño. Features numéricas solamente.

## 7. Verificación

- [ ] `node scripts/outcomes/outcome-bridge.mjs beds-energy --dry-run` muestra los agregados sin POSTear
- [ ] Corrida real crea pending visible en `GET :8087/api/v1/viability/status`
- [ ] Outcome resuelto aparece en learning engine (`/api/v1/predictions/metrics/domain/EnergySystems`)
- [ ] `.agents/data/outcome-bridge.jsonl` registra cada emisión
- [ ] Test: `node --test scripts/outcomes/outcome-bridge.test.mjs`

## 8. Qué NO hace esta spec

- No crea predicciones nuevas para el usuario final (eso es predict side —
  ya existe via ensemble/viability).
- No toca pricing ni billing — solo alimenta el learning engine.
- No expone datos de menores — agregados por org/family solamente.
- No reemplaza el business oracle — lo automatiza.
