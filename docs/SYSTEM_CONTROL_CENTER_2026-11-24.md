# System Control Center — diseño integral (2026-11-24)

> Estado: PROPUESTA DE DISEÑO — nada implementado salvo la sección de
> aprobaciones ya mergeada en `SystemPulsePanel` (2026-11-24).
> Decisiones del usuario: control total tipo IDE · bypass paywall para
> admin · diseño integral antes de codear.

## 1. Visión

`/dashboard/system` deja de ser un panel de solo-lectura y pasa a ser el
**centro de control del stack ByeBut**: la estética del Pulso (oscuro
`#0B0F19`, tarjetas, tiempo real) + la potencia del IDE interno
(`/ide`: Monaco, terminal, subagentes) en una sola pantalla.

Tres capas por zona:

1. **Ver** — estado en tiempo real (veredicto, energía, agentes, eventos).
2. **Entender** — drill-down sin salir de la pantalla (params, logs,
   resultados de ejecución).
3. **Actuar** — botones que ejecutan acciones reales contra los sidecars.

## 2. Restricción de seguridad (invariante)

El IDE es INTERNO (`AGENTS.md` §1.1). Un centro de control que ejecuta
agentes y escribe código **no puede ser accesible a usuarios finales**.

- Gate: `role === 'admin'` (o el claim equivalente que use `useAuthStore`).
- No-admin ve el Pulso de solo-lectura actual (veredicto, energía,
  agentes) — nunca los controles.
- Endpoints ya existentes heredan su auth (`X-Sidecar-Key` server-side,
  Bearer del usuario en Express). No se abren rutas nuevas sin gate.

## 3. Layout propuesto

Grid de 12 columnas, tema `#0B0F19`, todo client-side (`'use client'`):

```
┌────────────────────────────────────────────────────────────┐
│ HEADER: veredicto + power_mode + auto-refresh + avatar 3D  │
├──────────────────┬─────────────────────────────────────────┤
│ ZONA A (8 col)   │ ZONA B (4 col)                          │
│ "Pulso"          │ "Control"                               │
│ veredicto card   │ aprobaciones pendientes (botones ✓/✗)    │
│ energía/servicios│ power ensure/sleep por servicio          │
│ agentes (tabla)  │ acciones rápidas (ver §5)               │
├──────────────────┴─────────────────────────────────────────┤
│ ZONA C (12 col): pestañas                                   │
│ [Eventos] [Código] [Agentes] [Battery] [Logs]               │
└────────────────────────────────────────────────────────────┘
```

### Zona A — Pulso (ya existe, se conserva)

`SystemPulsePanel` actual: veredicto, badges de aprobaciones,
servicios dormidos, smoke/maintenance, tabla de agentes con
p50/p95/p99. Se le suma: badge de conexión del stream de eventos.

### Zona B — Control (nuevo, lo más importante)

- **Aprobaciones pendientes**: ya implementado hoy (botones
  "Aprobar y ejecutar" / "Rechazar" →
  `POST /api/v1/autonomous-rust/repair-approvals/:id/decision`).
- **Power por servicio**: botones ensure/sleep que ya existen en el
  panel (`POST /api/v1/subagents/power/{ensure,sleep}`) — hoy están
  más abajo; se consolidan acá con estado visual.
- **Acciones rápidas** (§5).

### Zona C — Pestañas (nuevo)

Cada pestaña es un componente independiente, lazy-mounted:

| Pestaña | Contenido                                                              | Fuente                                    |
| ------- | ---------------------------------------------------------------------- | ----------------------------------------- |
| Eventos | Stream tail de `events-YYYY-MM-DD.jsonl` + Redis `byebut:agent_events` | ver §4.3                                  |
| Código  | Monaco read-only primero; edición fase 2                               | `/api/ide/file`, `/api/agent/file/read    | write` |
| Agentes | Ejecutar subagente con prompt custom + resultado + next_steps          | `POST /api/v1/subagents/execute`          |
| Battery | Conteos self_generated, dedup, rag_usage, session_learnings            | `status.mjs` → endpoint o lectura directa |
| Logs    | Tail de `logs/*.log` del workspace                                     | endpoint nuevo (ver §6)                   |

## 4. Fuentes de datos (todas existentes salvo que se indique)

### 4.1 REST (ya proxied por Express :3002)

- `GET /api/v1/subagents/verdict` — verde/amarillo/rojo + razones
- `GET /api/v1/subagents/power/status?probe=1` — tabla energética
- `POST /api/v1/subagents/power/{ensure,sleep}` — wake/sleep manual
- `GET /api/v1/autonomous-rust/capacity` — métricas por agente
- `GET/POST /api/v1/autonomous-rust/repair-approvals[...]` — cola de
  aprobaciones (ya en uso)
- `POST /api/v1/subagents/execute` — ejecutar agente `{agent, task}`
- `POST /api/v1/subagents/pipeline` — pipelines multi-agente
- `GET /api/v1/subagents/agents|health|list` — registry

### 4.2 IDE file API (existente, usada por IDEDashboard)

- `GET/POST /api/ide/file?path=...` — read/write de archivos del repo
- `POST /api/agent/file/read|write` — variante Rust
  (verificar cuál es la canónica antes de reusar — hay dos;
  `IDEDashboard.tsx:2261,2280,2542,2563`)

### 4.3 Tiempo real

- `server/routes/autonomous-rust.ts:330` ya proxea **SSE**
  (`text/event-stream`) del sidecar sin buffer — candidato natural
  para la pestaña Eventos y para refrescar el veredicto sin polling.
- WebSocket infra existe (`server/services/websocketServer.js`,
  `routes/broadcast.ts`) pero es para broadcast a clientes de cuentas,
  no para telemetría del stack — SSE es el camino simple.
- Fallback: polling 15–30s (lo que ya hace el panel).

## 5. Acciones rápidas (Zona B)

Botones de un click, todos contra endpoints existentes:

| Acción                  | Endpoint                                   | Notas                       |
| ----------------------- | ------------------------------------------ | --------------------------- |
| Wake/sleep servicio     | `power/ensure\|sleep`                      | ya implementado en el panel |
| Aprobar/rechazar        | `repair-approvals/:id/decision`            | ya implementado hoy         |
| Ejecutar agente         | `subagents/execute`                        | picker de agente + prompt   |
| Pipeline                | `subagents/pipeline`                       | fase 2                      |
| Restart sidecar         | vía ServiceGuardianAgent → genera approval | phase 2 (pasa por la cola)  |
| Distill/verify observer | scripts locales — NO exponer (son del IDE) | excluido                    |

Regla: **toda acción destructiva o de proceso pasa por la cola de
aprobaciones** — el botón ejecuta el agente que la solicita, no el
comando directo. Así queda auditado en `repair_approvals.json`.

## 6. Lo que falta construir (backend)

Solo un endpoint nuevo chico:

- `GET /api/v1/system/files?path=...` o reusar `/api/ide/file` —
  decidir UNA fuente canónica de lectura/escritura de archivos.
- `GET /api/v1/system/logs?file=&lines=` — tail de logs del workspace
  (leer `logs/*.log` server-side, cap 500 líneas, path allowlist).
- Opcional: `GET /api/v1/system/battery` — wrapper de
  `status.mjs --json` para la pestaña Battery sin exponer scripts.

## 7. Fases de implementación

**Fase 1 — Centro de control usable (esta iteración)**

- Gate admin en `/dashboard/system` (no-admin → pulso read-only).
- Zona B consolidada: aprobaciones + power controls + acciones rápidas.
- Pestaña Agentes: picker + prompt + resultado (execute endpoint).
- Pestaña Eventos: tail read-only desde endpoint de logs/eventos.
- By-pass paywall admin en `useSubscription` (ver §8).

**Fase 2 — IDE-lite**

- Pestaña Código: Monaco viewer (read-only) → editor con save
  (write pasa por approval si el archivo es crítico).
- Pestaña Battery + Logs.
- SSE para tiempo real del veredicto.

**Fase 3 — Pipeline builder**

- Encadenar agentes visualmente, missions, results timeline.

## 8. Paywall admin bypass

`useSubscription` (`landing-next/src/hooks/useSubscription.ts`) hoy
devuelve `hasActiveSubscription` desde metadata. Cambio mínimo:

```ts
// tras resolver subscription:
const isAdmin = /* claim/role del usuario */;
hasActiveSubscription: isAdmin || ACTIVE_STATUSES.has(meta.status)
```

Aplica a `/dashboard/carbon`, `/dashboard/esg` y cualquier módulo con
`ModulePaywall`. El paywall sigue intacto para usuarios normales.
Verificar cómo se expone el rol admin en `auth-store`/JWT antes de
codear (puede ser `user.role`, `user.app_metadata.role`, o claim custom).

## 9. Mapa de reuso

| Pieza                               | Origen                               | Estado                                                               |
| ----------------------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| SystemPulsePanel                    | `components/dashboard/`              | existe, extender                                                     |
| RepairApprovalsPanel                | `components/ide/`                    | existe en `/ide/repairs`; la lógica de decide ya está en el Pulso    |
| Power ensure/sleep                  | SystemPulsePanel                     | existe                                                               |
| Monaco editor                       | `components/ide/` (IDEDashboard)     | reusar fase 2                                                        |
| Terminal Rust Shell                 | `/ide`                               | evaluar fase 3 (pesado)                                              |
| Paneles IDE (45+ hooks/componentes) | `components/ide/`                    | la mayoría son para `/ide`; evaluar cuáles aportan al control center |
| Subagent execute/pipeline           | `server/routes/subagents.ts` → :8084 | existe                                                               |
| SSE proxy                           | `autonomous-rust.ts:330`             | existe                                                               |
| Event stream JSONL                  | `.agents/data/event_stream/`         | existe; falta endpoint reader                                        |

## 10. Riesgos

- **Seguridad**: controles de ejecución en una ruta de dashboard —
  mitigado con gate admin + approvals para lo destructivo.
- **Peso**: meter Monaco + paneles IDE infla el bundle de
  `/dashboard/system`; lazy-load de pestañas obligatorio.
- **Doble fuente de verdad IDE vs Control Center**: si se duplica
  lógica, divergen. Regla: el Control Center consume los MISMOS
  endpoints que `/ide`; no reimplementar lógica de agentes.
- **Auth de archivos**: `/api/ide/file` puede no tener el mismo gate
  que los endpoints de subagentes — auditar antes de exponer escritura.
