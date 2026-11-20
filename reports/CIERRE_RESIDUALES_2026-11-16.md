# Track 2 — Cierre de residuales (2026-11-16)

Estado real tras la limpieza de esta sesión. Complementa
`GROUND_TRUTH_CONEXIONES_2026-11-16.md`.

## 1. WebSocket — diagnóstico y fix

Hay **tres** servidores WS distintos; el problema era que los clientes
apuntaban a puertos donde no existe el endpoint que esperan:

| Server                                                               | Puerto           | Protocolo                                                          | Estado                                                             |
| -------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Express `FamilyChatWebSocket` (`server/services/websocketServer.ts`) | 8082             | JWT handshake + family chat                                        | ✅ correcto, lo usa `useChildDevices` vía `NEXT_PUBLIC_WS_URL`     |
| Rust `ws-server` (bin del crate `rust-sidecar`, axum)                | **8085** (nuevo) | `/ws` broadcast por `account_id`, `/landing/ws`, `POST /broadcast` | ✅ **agregado a `start-all-sidecars.ps1`** — antes no se deployaba |
| Monolito :8080 (actix)                                               | 8080             | solo `/ws/relay` (blind relay)                                     | HTTP, no WS general                                                |

**Cambios:**

- `scripts/setup/start-all-sidecars.ps1`: nueva entrada `rust-ws-server`
  (`Binary = 'ws-server'`, `WS_PORT=8085`, `WS_HOST=127.0.0.1`,
  health `GET :8085/health`). Puerto 8085 elegido: libre y sin colisión
  (8088 es BICC cache, 8086/8089 eran refs huérfanas ya removidas).
- `.env`: `NEXT_PUBLIC_RUST_SIDECAR_WS_URL=ws://localhost:8085`.
- `.env.example`: removidas las 4 vars huérfanas que apuntaban a
  8085/8086/8088/8089 (colisión con BICC en 8088) y documentadas las dos
  URLs WS reales.
- Defaults de clientes repuntados a 8085:
  `dashboard/devices/[id]/page.tsx` (`/ws` — endpoint real),
  `useSwarmAIReal.ts`, `video-streaming-client.ts`.

**Features WS — estado final tras el bloque Realtime E2E (2026-11-16):**

El WS unificado de producto es **Express :8082** (`FamilyChatWebSocket`:
JWT Supabase real vía `verifySupabaseToken` + `sendToUser(userId, payload)`
arbitrario). Los endpoints que no existían se resolvieron así:

- ✅ `/ws/updates` (`useRealTimeUpdates`/`useDeviceManagement`): el hook
  ahora conecta a :8082, hace handshake `{token}` con `getSession()` y
  traduce `device_policy_update`/`swarm_decision` → su formato
  `RealTimeUpdate`. **Productor ya existía**: pause/resume en
  `childDevices.ts` ya llamaba `sendToUser` — el consumidor era el que
  estaba desconectado. Pausa/reanudación de dispositivos ahora es
  realtime real para el dashboard.
- ✅ `/swarm/stream` (`useSwarmAIReal`): el WS apunta a :8082 (acepta
  cualquier path), autentica igual, y `server/routes/swarm.ts` ahora
  emite `swarm_decision` por `sendToUser` en dispatch/approve/reject/
  parent-action/PUT-autonomy. REST: `SWARM_API_URL` → Express
  `/api/v1/swarm` con `Authorization: Bearer`; se agregaron los aliases
  que el hook necesitaba y no existían: `GET /state`,
  `POST /decisions/request` (→ dispatch `decision_request`),
  `PUT /autonomy`.
- ❌ `/api/v1/video/stream/{id}` (WS): **sin pipeline de video en
  ningún backend** — `neural_media`/`gif` generan archivos, no streams.
  Feature no disponible hasta que exista productor; no se simuló.
- ❌ `/api/biological/ws`: sin endpoint en monolito ni core; el hook
  queda gated por `NEXT_PUBLIC_ENABLE_WEBSOCKET` (default off).

## 2. Variables de entorno huérfanas

- `.env`: `RUST_BIOLOGICAL/ENERGY/BLOCKCHAIN/KNOWLEDGE_SIDECAR_URL` ya
  estaban **comentadas** (líneas ~203-209). Verificado: no hay versión
  activa. `HEADLESS_EXPRESS_*` no existe en `.env` ni en código activo.
- `.env.example`: las 4 vars activas con puertos ficticios fueron
  **eliminadas** (ver §1).

## 3. Limpieza de artefactos

Eliminados del tracking git (`git rm`, recuperables en historia):

- `rust-sidecar/execute_code_evolution.exe`
- `rust-sidecar/predict_code_future.exe`
- `landing-next/package-lock.json.backup`
- `landing-next/package.json.backup`

**Conservados a propósito:**

- `rust-sidecar/deploy/rust-sidecar-release-20261002/` — snapshot de
  release trackeado (decisión del usuario pendiente, ~peso muerto).
- `rust-sidecar/scripts/rustup-init.exe` — instalador de toolchain.
- Los 3 CLIs (`byebut-agent`, `bicc`, `patent-forge`) — documentados
  como herramientas CLI, no servicios.

## Verificación

- `cargo check --manifest-path rust-sidecar/Cargo.toml --bin ws-server` → 0 errores.
- `npx vitest run localRust.contract.test.ts video-streaming-client.test.ts` → 19/19 verdes.
- `npx vitest run useRealtime.test.ts useSwarmDecisions.test.ts` → 37/37 verdes.
- `cargo test --lib doc_freshness` (crate autonomous) → 4/4 verdes.
- `npx tsc --noEmit` en `landing-next` → 0 errores en archivos tocados
  (server tiene TS7030 preexistentes en ~30 archivos no relacionados;
  `swarm.ts` no introduce errores nuevos).
- Pendiente de smoke real: levantar Express+Supabase y verificar un
  `sendToUser` E2E (requiere sesión autenticada).
