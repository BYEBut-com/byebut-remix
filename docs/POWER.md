# POWER — Power Monitor (ex-Power Governor) + arquitectura de energía del enjambre

> **Nombre visible: Power Monitor.** El sistema se llama técnicamente
> "Power Governor" (módulo `power.rs`, endpoints `/api/v1/power/*`, env
> `BYEBUT_POWER_*` — nada de eso cambia), pero el nombre honesto de lo que
> hace HOY es *monitor*: observa y loguea, no actúa.
>
> **Estado actual: `BYEBUT_POWER_MODE=on`** (activado 2026-12-31) — sleep/wake
> real por TTL idle **y por presión del host** (ver sección abajo). La
> decisión de activar `on` se tomó con datos de `monitor` ya calibrados y
> los fixes de churn aplicados (reconcile pm2, reaper de Waking,
> suppress_demand, skipped_asleep). Solo el slot activo blue-green actúa;
> el standby corre como monitor efectivo.
>
> Historial: estuvo `on` (2026-11-24) pero el churn sleep/wake generaba
> falsos "sidecars down" → se bajó a `monitor` el 2026-12-12 → se volvió
> a `on` el 2026-12-31 junto con el pressure-aware sleep.
>
> Implementado 2026-11-24 en `rust-autonomous-sidecar/src/power.rs` (+ wiring en
> Express `server/services/powerGovernor.ts`/`powerWakePatch.ts` y ~20 callers Rust).
> Este doc es la referencia operativa: qué duerme, qué despierta, cómo se opera.

## RAM Sentinel (auto-remediate §6) — agregado 2026-12-31

Capa complementaria al governor, del lado de `scripts/setup/auto-remediate.mjs`:
bajo **presión crítica de memoria** (`os.freemem()/totalmem < BYEBUT_RAM_FREE_CRIT_PCT%`,
default 10) hace `pm2 stop` del **slot standby blue-green** de
`rust-autonomous-sidecar` (~650-750MB — el slot que NO atiende tráfico según
`.local-runtime/subagent-active.json`). Al normalizarse la RAM
(`>= BYEBUT_RAM_FREE_OK_PCT%`, default 15 — histéresis anti-flap) lo revive con
`pm2 start`. Marcador: `.local-runtime/pressure-sleep.json` (sobrevive restarts
del loop; `pm2_stopped` no lo escala como stop intencional; marcador stale se
limpia solo si la app ya está online).

- El próximo `rebuild-sidecar` deploy lo revive igual (`deployToSlot` hace
  `pm2 stop`/`pm2 start` sobre el slot esté o no dormido) — se pierde el
  rollback instantáneo mientras dura el sleep, nada más.
- `BYEBUT_RAM_SENTINEL=off` desactiva. Solo aplica al único servicio
  BG_LIVE hoy (`rust-autonomous-sidecar`, slots :8084 blue / :9084 green).
- Verificado live 2026-12-31: RAM 5% free → `pm2_stop` emitido, libre subió a
  ~9.6% / 2.3GB.
- OJO: con el standby :8084 detenido, consumers que hardcodeen :8084
  (`RUST_AUTONOMOUS_SIDECAR_URL` como fallback, `powerAsleep()` viejo)
  fallan — el canónico es resolver por `subagent-active.json` (Express ya lo
  hace vía `activeSidecar.ts`; auto-remediate también desde este fix).

## Qué es

El **Power Governor** es el sistema que implementa la metáfora "GTA6": no todo el
mundo cargado todo el tiempo. Los sidecars dormidos consumen **0 RAM / 0 CPU**;
cualquier demanda real los despierta en segundos vía PM2, y vuelven a dormir
solos tras un TTL de inactividad.

No es un rediseño: es un governor in-process del `:8084` que conoce el catálogo
de servicios, registra `last_used`, y actúa (o solo observa) según el modo.

## Modos (`BYEBUT_POWER_MODE`)

| Modo                                                      | Qué hace                                                                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `off` (default en código, pero `.env` define el efectivo) | Governor no corre; `ensure`/`touch` son no-op.                                                                          |
| `monitor`                                                 | **Default recomendado para arrancar**: evalúa qué dormiría/despertaría y loguea `would_sleep`/`would_wake`, SIN actuar. |
| `on`                                                      | Actúa de verdad: `pm2 stop` al dormir, `pm2 start` + health poll al despertar.                                          |

Env vars de tuning:

| Var                              | Default                            | Qué controla                                                       |
| -------------------------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `BYEBUT_POWER_IDLE_SECS`         | por servicio                       | Segundos sin uso antes de dormir (standby→asleep).                 |
| `BYEBUT_POWER_EVAL_SECS`         | 30                                 | Cada cuánto evalúa transiciones el scheduler.                      |
| `BYEBUT_POWER_MIN_UPTIME_SECS`   | 300                                | No duerme un servicio que lleva menos de esto arriba (evita flap). |
| `BYEBUT_POWER_STANDBY_SECS`      | —                                  | Tiempo en standby antes de asleep.                                 |
| `BYEBUT_POWER_WAKE_TIMEOUT_SECS` | 60                                 | Timeout del health poll post-`pm2 start`.                          |
| `BYEBUT_POWER_USAGE_LOG`         | `.local-runtime/power-usage.jsonl` | Historial JSONL persistente para detección de patrones horarios.   |
| `BYEBUT_AGENT_WALL_BUDGET_MS`    | —                                  | Kill-switch global del energy packet (ver abajo).                  |
| `BYEBUT_POWER_WAKE_SMOKE`        | on                                 | `=0` desactiva el smoke automático post-`power.wake`.              |
| `BYEBUT_POWER_PRESSURE`          | on                                 | `=0` desactiva el sleep por presión del host.                      |
| `BYEBUT_POWER_PRESSURE_RAM_PCT`  | 85                                 | Umbral de RAM% del host que dispara presión.                       |
| `BYEBUT_POWER_PRESSURE_CPU_PCT`  | 95                                 | Umbral de CPU% del host que dispara presión.                       |
| `BYEBUT_POWER_PRESSURE_SUSTAIN`  | 2                                  | Ticks consecutivos bajo presión antes de actuar (histéresis).      |
| `BYEBUT_POWER_PRESSURE_MAX_SLEEP`| 2                                  | Máx. servicios dormidos por evento de presión.                     |
| `BYEBUT_POWER_PRESSURE_MIN_IDLE_SECS` | 120                          | Idle mínimo para ser candidato por presión.                        |

## Sleep por presión del host (2026-12-31)

El TTL idle es ciego a la salud del host: un servicio "activo" puede dormir
igual si el host está al 95% de RAM. `eval_pressure` cierra ese loop:

- Cada eval tick samplea RAM%/CPU% del host vía `sysinfo` (mismo crate que
  usa `service_guardian_agent`).
- Si RAM ≥ `PRESSURE_RAM_PCT` **o** CPU ≥ `PRESSURE_CPU_PCT` durante
  `PRESSURE_SUSTAIN` ticks seguidos (default 2 × 30s ≈ 60s de presión
  sostenida — histéresis anti-flap), los dormibles **menos usados
  recientemente** se duermen aunque no hayan llegado a su TTL.
- Candidatos: `Active|Standby`, uptime ≥ `MIN_UPTIME`, idle ≥
  `PRESSURE_MIN_IDLE_SECS` (más laxo que el TTL — ese es el punto) y fuera
  de ventana de pre-warm. Máx. `PRESSURE_MAX_SLEEP` por tick, ordenados
  por idle descendente (los más fríos primero = más baratos de perder).
- En `monitor` loguea `pressure_sleep` (would-be) y expone la presión en
  `GET /api/v1/power/status` → `pressure: {ram_pct, cpu_pct, streak,
  sustained, thresholds, active_slot}` — sirve para calibrar umbrales.
- En `on` actúa vía `do_sleep` (`pm2 stop`) con reason
  `pressure ram=X% cpu=Y% streak=N` — wake-on-demand los repone al primer
  request real.
- **Gate de slot activo**: ambos slots blue-green corren el mismo
  `power.rs` y el standby tiene `last_used` stale (ensure va al activo
  primero). Las acciones de presión en modo `on` solo las ejecuta el slot
  que figura como activo en `.local-runtime/subagent-active.json`
  (`is_active_slot()`, fail-open si el archivo falta). El standby sigue
  logueando en monitor sin actuar.

## Pre-warm predictivo

El governor registra como máximo una muestra por servicio cada 15 minutos
cuando un `ensure` exitoso representa demanda real. El historial conserva hasta
20.000 muestras y el análisis descarta las que tienen más de 30 días. El
archivo se guarda en `.local-runtime/power-usage.jsonl` (o en la ruta indicada
por `BYEBUT_POWER_USAGE_LOG`).

Un servicio dormible es candidato si tuvo actividad en la misma hora local en
al menos 3 días distintos de los últimos 14. A partir del minuto 45, el
governor programa el siguiente cambio de hora: en `monitor` solo informa el
candidato; en `on` despierta el proceso por PM2 y confirma `/health`. El
servicio queda protegido del sleep automático durante la hora predicha.

Este pre-warm inicia y sondea el proceso; **no** ejecuta un endpoint de negocio
costoso. No hay un endpoint de pre-calentamiento costoso configurado y no se
afirma una mejora de latencia medida. Para demostrar ese beneficio hace falta
identificar un endpoint seguro y medir latencia antes/después.

## Catálogo de servicios

Cada servicio tiene: nombre canónico, app PM2, puerto, `dormible`, `idle_secs`,
`health_path`. **NEVER_SLEEP** (por diseño — el cerebro y el borde nunca duermen):

- `express` (:3102) — entrypoint público
- `landing-next` (:3100)
- `rust-autonomous-sidecar` (:8084) — el propio governor
- `ws-server` (:8085)

Dormibles (ejemplos del catálogo real en `SERVICES`): `byebut-sidecar` (:8080),
`rust-prediction-sidecar` (:8087), `rust-media-sidecar` (:8083),
`rust-game-dev-sidecar` (:8090), `rust-llm-sidecar` (:8092),
`rust-sidecar-core` (:8091), `rust-dev-core-gateway` (:4040).

## API (en :8084, salvo proxies Express)

| Endpoint                                       | Qué hace                                                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/power/status?probe=1`             | Tabla completa: state, idle_for, wake/sleep counts, `?probe=1` agrega health real por servicio.                      |
| `POST /api/v1/power/ensure` `{service}`        | Wake-on-demand idempotente. `active`→touch ~1ms; `asleep`→wake real en modo `on`, `would_wake` honesto en `monitor`. |
| `POST /api/v1/power/ensure` `{service, observe:true}` | **Observe**: reporta estado SIN wake, SIN touch y SIN registrar uso — para sondas y loops de fondo (un probe no es demanda). |
| `POST /api/v1/power/touch` `{service}`         | Registra uso sin despertar (el governor lo usa para no contarse a sí mismo).                                         |
| `POST /api/v1/power/sleep` `{service, reason}` | Duerme inmediato (gateado por repair_policy si viene de un agente).                                                  |
| `POST /api/v1/power/ensure-url`                | (variante URL — ver `ensure_url` abajo)                                                                              |
| `GET /api/v1/subagents/verdict`                | Veredicto unificado green/yellow/red: smoke + maintenance + power + approvals pendientes.                            |
| `GET /api/v1/subagents/smoke/last`             | Último reporte de sondas (incluye `skipped_asleep`).                                                                 |

Proxies Express agregados en `server/routes/subagents.ts`: `/verdict`,
`/power/status`, `/power/ensure`, `/power/sleep` (autenticados con
`x-sidecar-key` vía `getSubagentClient`).

## Cómo se despierta un servicio (wake-on-demand)

Tres caminos, todos convergen en `power::ensure`:

1. **Express (TS)**: `server/services/powerWakePatch.ts` se importa al inicio de
   `server/index.ts` y patchea `axios.create` + la instancia default + `fetch`
   global: todo request saliente a un puerto gobernado llama `ensure` antes y
   `touch` después. `server/services/rustBridge.ts` y
   `predictionSidecar.ts` además lo hacen explícito en su chokepoint.
2. **Agentes Rust delegates_http**: `crate::power::ensure_url(&base).await`
   antes del request — instrumentados en `search_agents.rs` (chokepoint
   :8087), `casino_game_agent.rs` (:8090), `fusion_delegate_agent.rs` (:8092),
   `battery_hook.rs`, `planning_agent.rs`, `doc_freshness_agent.rs`,
   `env_mesh_agent.rs`, `prediction_bridge.rs`, `service_bridge.rs`, y los
   `service_bridge`/`call_service` de los otros sidecars (prediction,
   game-dev, sidecar-core, media, llm).
3. **Manual**: `POST /api/v1/power/ensure` o botón "Despertar" del panel
   `/dashboard/system`.

`touch` sobre un servicio `asleep` loguea WARN — es la señal de que falta
instrumentar un camino de wake-on-demand.

### Demanda vs fondo (regla GTA6)

Solo la **demanda real** (request de usuario/agente) puede despertar o
reiniciar el TTL idle. Las sondas y loops de fondo NO:

- Rust: `power::ensure_observe` / `is_asleep` — los schedulers de fondo
  (`calibration_monitor`) skipean servicios `asleep` en vez de
  ensurearlos.
- Rust: `power::suppress_demand()` (guard RAII) — todo `run_smoke_report`
  corre dentro de este scope: las sondas ejecutan agentes reales pero
  `ensure_url` se degrada a observe (no wake, no touch, no usage). Sin
  esto, el smoke de 15min + el post-wake smoke tocaban todos los
  dormibles y nunca llegaban al TTL.
- Express: header `x-byebut-power-bg: 1` en el request → `powerWakePatch`
  saltea `powerEnsure` por completo (fetch + axios). `powerPeek(service)`
  en `server/services/powerGovernor.ts` es el cliente del modo observe.
- `server/routes/health.ts` (readiness sidecars) ya viaja con ese header.

### Reconcile governor↔PM2 (2026-12-10)

Cada eval tick el governor corre `pm2 jlist` y corrige drift en ambas
direcciones (solo dormibles, nunca durante `Waking`):

- governor `active|standby` + pm2 `stopped` → `asleep` (stop externo o
  governor reiniciado post-stop — el bug "zombie": servicios stopped
  reportados `down` por uptime/smoke/remediate).
- governor `asleep` + pm2 `online` → `active` (pm2 resurrect / start manual).

Evento `power.reconcile` al bus + log `[power] reconcile con pm2`. Si pm2
no responde, no se reconcilia (no se corrige a ciegas).

### Reaper de `Waking` trabados (2026-12-10)

Un wake que termina en `health_timeout` deja el estado en `Waking` para
que el próximo `ensure` reintente — pero nadie re-poleaba por sí solo:
boots lentos (sidecar Python) quedaban `waking` por horas aunque ya
respondieran `/health`. Cada eval, los `Waking` con más de
`wake_timeout + 30s` se re-sondean una vez: healthy → `Active`;
unhealthy → `Asleep` (reconcile lo promueve a `Active` si pm2 lo tiene
online, o queda dormido para un boot fresco si pm2 está stopped).

## Cómo se duerme

- **Por TTL**: el scheduler del governor (`BYEBUT_POWER_EVAL_SECS`) evalúa
  `last_used + idle_secs < now` → standby → asleep (`pm2 stop`).
- **Manual**: `POST /api/v1/power/sleep` (botón "Dormir" del panel, gateado).
- **`sleep_now`** interno para casos especiales.

## Reglas de honestidad (clave)

- `asleep` NUNCA se reporta como `down`: `uptime_sentry_agent` reporta
  `asleep`, `server/routes/uptime.ts` lo persiste (migración
  `20261124000001_uptime_checks_asleep.sql`), y la landing `/status` lo muestra
  como estado propio.
- En modo `monitor`/`off` nada duerme de verdad — el governor solo observa.
- Las sondas smoke **skipean** probes cuyo sidecar está `asleep`
  (`skipped_asleep: true`, cuentan como OK): un probe no es demanda real y
  despertarlos cada 15min anularía el ahorro.
- `power.wake` dispara un smoke debounced (15s de delay para el boot, mínimo
  120s entre corridas, `BYEBUT_POWER_WAKE_SMOKE=0` lo apaga): verifica que el
  path delegate completo funciona post-wake, no solo `/health`.

## ServiceGuardian ↔ Governor

`service_guardian_agent.rs` delega el lifecycle a PM2 vía
`power::pm2_restart`/`pm2_stop`/`pm2_start` (shim `cmd /c` en Windows).
El health sweep del guardian **consulta `power::is_asleep`** antes de actuar:
un sidecar dormido no es "caído" y no dispara restart. El circuit breaker
(`repair_state.json`, 3/h y 8/día) sigue aplicando a reparaciones reales.

## Energy packet (presupuestos por agente)

`agent_contracts.rs` define `ENERGY_BUDGETS` + defaults por `write_scope`:

| write_scope       | wall_budget default |
| ----------------- | ------------------- |
| `read_only`       | 120s                |
| `service_control` | 60s                 |
| `workspace_write` | 180s                |
| `delegates_http`  | 300s                |
| `llm_generate`    | 600s                |

Overrides medidos: FusionDelegateAgent 620s, PanelRagAgent 600s,
Documentation/WebSearch/ContextBroker 300s.

El orchestrator (`subagents/mod.rs`) envuelve `agent.execute(task)` en
`tokio::time::timeout(wall_budget_ms(agent))` — un agente que excede su
presupuesto se corta y reporta `wall_budget exceeded`. `wall_budget_ms` se
expone en `GET /api/v1/subagents/contracts` (campo `wall_budget_ms`).

**artifact_write**: los artefactos de infraestructura (battery records,
eventos del bus, reportes en `.agents/data`, snapshots) se escriben desde
hooks FUERA del `write_scope` del agente → auto-aprobados para todos. El
capability gate (`repair_policy::gate`) solo frena `workspace_write` y
`service_control`.

## Verificación por hash de inputs (`npm run verify`)

`scripts/verify-cache.mjs` cachea checks pesados por hash (path+size+mtime)
de sus inputs — un `tsc` o `audit:wiring` que ya pasó con los mismos inputs
se salta en ~ms. Solo se cachean PASS; FAIL siempre re-corre.

```bash
npm run verify          # wiring + tsc cacheados
npm run verify:wiring   # solo audit:wiring
npm run verify:tsc      # solo type-check
node scripts/verify-cache.mjs wiring --force   # ignorar cache
```

Cache en `.agents/data/verify-cache.json` (gitignored → CI siempre corre todo).

## Event-driven (lo que ya no pollea)

- `graph_dispatcher` (`src/bin/graph_dispatcher.rs`): consumer del stream
  Redis `byebut:agent_events` — `agent.completed` resuelve nodos in-flight al
  instante; wake por mtime de `graph.json` (tick 1s); fallback HTTP cada
  `GRAPH_DISPATCH_INTERVAL_SECS` (reconciliación). `GRAPH_EVENT_DRIVEN=0` lo
  apaga.
- Smoke: scheduler cada `BYEBUT_SMOKE_INTERVAL_SECS` (15min) + trigger
  `power.wake` debounced.
- Mantenimiento: `BYEBUT_MAINTENANCE_INTERVAL_SECS` (default 86400 = diario, 0 = desactivado); el scheduler rota una sonda de solo lectura por ciclo. El barrido manual sigue ejecutando el catálogo completo.

## Operación rápida

```bash
# Estado del governor
curl http://127.0.0.1:8084/api/v1/power/status?probe=1
# Forzar modo
BYEBUT_POWER_MODE=on pm2 restart byebut-autonomous-sidecar
# Veredicto unificado
curl http://127.0.0.1:8084/api/v1/subagents/verdict
# Rollback total: BYEBUT_POWER_MODE=off + pm2 restart
```

**Plan de adopción**: ✅ completado 2026-12-31 — `monitor` calibró los
umbrales de presión con datos reales (`pressure_sleep` en logs) y se pasó
a `on`. Si el churn reaparece, rollback por servicio:
`BYEBUT_POWER_PRESSURE=0` (solo mata el sleep por presión) o
`BYEBUT_POWER_MODE=monitor` (vuelve a observe-only) + restart del slot
activo.
