# BYEGlyph — Análisis E2E y Hallazgos (2026-12-10)

> Verificación capa por capa del sistema completo + lo que surgió en el camino.
> Estado: ✅ verificado end-to-end con una salvedad de infraestructura (Redis).
>
> **Update sesión tarde (delegación swarm)**: §2.1 healthcheck → `redisPing` RESP real en `session-check.mjs` ✅ · §2.3 migración `audit_log.additional_metadata` aplicada en remoto (`20261210130000`, verificado PostgREST) ✅ · §2.4 `usable`/`consumed` en verify + `glyph_consumed` eventType + UX `/g/` ✅ (PatchAgent chain ×7, aprobada vía repair-approvals, 30/30 tests, tsc limpio, smoke E2E). Pendiente: revivir Docker daemon (usuario) y smoke autenticado con JWT real.

## 1. Matriz de verificación E2E

| Capa | Qué se probó | Resultado |
|---|---|---|
| Servicio (crypto) | issue → verify → consume → re-consume → tamper → rotating+cp → payload inline/store → meta | ✅ 10/10 checks en `server/scripts/glyph-smoke.ts` (corrida real) |
| API Express | `GET /pubkey` → nodeId + PEM ✅ · `POST /verify` cross-process (glyph emitido por script, verificado por API :3102) → `valid:true` ✅ · `POST /payload` → inline ✅ · `GET /:id` → `glyph_not_found` ⚠️ (ver §2.1) |
| Auto-emisión swarm | `GLYPH_AUTO_ISSUE` en `/execute` + avatarCode `/auto-execute` | ✅ código + tests 30/30; no ejercido en vivo (requiere JWT/admin — pendiente smoke autenticado) |
| Frontend público | `/g/[glyph]` | ✅ build prod + `pm2 restart` → HTTP 200, sirviendo GlyphView |
| Frontend admin | `/admin/internal/glyphs` | ✅ en build; HTTP 307 → gate `checkAdminAccess` (correcto, requiere sesión admin) |
| Auth routing | `/api/v1/glyphs/*` montado antes de `loadRoutes` | ✅ live tras `pm2 restart byebut-api` (antes daba 404 — el proceso corría código viejo) |
| Tests | `glyphService.test.ts` + `subagents.proxy.test.ts` | ✅ 30/30 · `tsc --noEmit` server + landing-next limpio · `next build` OK (256 rutas, `/g/[glyph]` ƒ + `/admin/internal/glyphs` ○) |

## 2. Hallazgos (ordenados por severidad)

### 2.1 🔴 Redis :6379 acepta TCP pero resetea todos los comandos — CAÍDO

- `byebut-redis` (docker-compose) **no tiene `restart:` policy** en `docker-compose.yml` (los otros servicios sí). Cuando el daemon/host se reinició, quedó abajo pero el port-forward de `com.docker.backend`/`wslrelay` siguió escuchando → TCP connect OK, commands → ECONNRESET.
- **Consecuencia**: `session:check` reporta `redis:up` (solo chequea TCP) = falso positivo. Todo lo Redis-dependiente está en modo degradado: burn glyph (single-use solo memoria por proceso), dedup threatMesh, rate-limit, rotchain.
- **Fix aplicado**: `restart: unless-stopped` agregado al servicio redis en `docker-compose.yml`.
- **✅ Healthcheck arreglado (misma sesión, tarde)**: `session-check.mjs` ahora hace `redisPing` — RESP `PING` real; cualquier reply (`+PONG`/`-NOAUTH`/`-ERR`) = vivo, timeout/close sin reply = caído. Verificado: reporta `redis:DOWN` correctamente con el daemon wedged.
- **Acción pendiente (usuario)**: Docker daemon está wedged (`docker ps` vacío, `docker ps -a`/`compose up` cuelgan) → reiniciar Docker Desktop y `docker compose up -d`. Hasta entonces, single-use cross-process NO es real.

### 2.2 🟡 `GET /api/v1/glyphs/:id` devuelve 404 cross-process sin Redis

La metadata vive en Redis/memoria del proceso emisor. Con Redis caído, un glyph emitido por el script no resuelve meta en la API. Con Redis sano funciona. Degradación esperada y documentada — pero confirma que **Redis es single point of failure del registry público**.

### 2.3 ✅ Schema Supabase: `audit_log.additional_metadata` — APLICADO

La migración `20261122000001_missing_tables_runtime_audit.sql` crea la columna, pero el schema cache remoto no la tiene → `auditLog` cae al fallback "legacy row" y **todo el metadata rico de auditoría se descarta silenciosamente** (incluido el del glyph consume).

**Resolución (sesión tarde)**: la causa raíz era que `audit_log` ya existía antes del `CREATE TABLE IF NOT EXISTS` de `20261124000000_ghost_tables_restore.sql` — IF NOT EXISTS no agrega columnas. Nueva migración `20261210130000_audit_log_additional_metadata.sql` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) aplicada directo vía pg pooler y registrada en `supabase_migrations.schema_migrations`. Verificado: PostgREST `select=additional_metadata` → 200.

### 2.4 🟢 Menores

- `byebut-api` acumula 23 restarts (crash-loop histórico previo a esta sesión; ahora estable).
- El pm2 restart de landing levantó de nuevo los sidecars del lean mode (media, game-dev, ws-server, sidecar-core, dev-gateway, green) → RAM 87.4%. Verificar si fue auto-remediate o resurrect; si fue involuntario, re-apagar.
- `consumeGlyph` usaba `eventType:'unauthorized_access'` — ✅ ahora `glyph_consumed` (tipo dedicado agregado a `AuditEventType`; `event_type` es text libre).
- ✅ `verifyGlyph` ahora distingue `valid:true, consumed:true, usable:false` — `VerifyResult.usable` nuevo; gates (`consumeGlyph`, `/payload`, delegación swarm) migrados a `usable` preservando comportamiento; `/g/` muestra "Credencial ya utilizada" en ámbar.

## 3. Lo que surgió — candidatos "extraordinarios"

Ordenados por relación esfuerzo/impacto:

1. **`/g/[glyph]` como resolver universal de credenciales ByeBut** — ya existen `/verify`, `/verify/[kind]/[ref]`, `/qr/[slug]` como superficies separadas. Unificar bajo `byebut.com/g/` convierte al glyph en LA URL de credencial: NFT certs, ESG, agro attestations, tickets — todos emitirían `BYG1.*` y compartirían una sola página de verificación. Es el movimiento que convierte el feature en estándar interno.
2. **Glyphs como eventos Nervio** — la spec ya lo prevé (§10): los eventos del bus podrían llevar `glyph` capa-1 en vez de payloads; el receptor fetchea capa-2 solo si la necesita. Con Agent RAM eso es literalmente "pasar un puntero de 500 bytes en vez de 50KB de contexto" — menos RAM, menos tokens, menos latencia en cada handoff del swarm.
3. **`payment_auth` + ByeBut Chain** — el kind ya existe en el enum. Cuando el rail propio madure, el glyph ES el mandato de pago agéntico (la parte visual que AP2/x402 no tienen). No hay que cambiar formato — solo wiring.
4. **Registry de emisores tercero** — `GLYPH_TRUSTED_PUBKEYS` como JSON en env no escala. El patrón natural: endpoint `GET /api/v1/glyphs/issuers` que liste nodeId→pubkey de la malla (threatMesh ya tiene identidad de nodo firmada) → verify acepta cualquier nodo de la malla sin configuración manual. Habilita el escenario B2B de la monetización.
5. **Health-check con PING** — session:check y cualquier monitor deberían verificar Redis con comando real, no TCP. Evita la clase entera de "up pero muerto" que acabamos de ver.

## 4. Deuda técnica registrada

- Smoke autenticado de `/execute` con JWT real (la lógica está testeada; falta la corrida viva — requiere JWT admin de usuario real).
- ~~Migración `additional_metadata` pendiente de aplicar en Supabase remoto.~~ ✅ aplicada (`20261210130000`).
- Redis container restart policy ✅ aplicado; falta revivir el daemon Docker (**acción del usuario**: reiniciar Docker Desktop + `docker compose up -d`).
- Decisión monetización + patente (sesión con usuario).
- PlanningAgent despachado para los 4 candidatos de §3 (planes por fases) — devolvió descomposición genérica de 4 pasos; los candidatos siguen pendientes de decisión/diseño detallado.
