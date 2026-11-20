# Ground Truth — Puntos Críticos de Conexiones (verificación manual)

> **Fecha**: 2026-11-16 · **Método**: lectura directa de código (no se confía en la matriz del otro agente).
> **Complementa**: `reports/AUDITORIA_MATRIZ_2026-11-16.md`

---

## 1. Sidecars "huérfanos" — VEREDICTO: no son sidecars, son CLIs

Los 3 crates que la matriz marca como ❌ "no cableados a start-all-sidecars.ps1" **no son servidores HTTP** — son herramientas de línea de comandos. No deberían estar en el script de sidecars:

| Crate                    | Binario        | Qué es                                                                                                                                                                                              | Evidencia                                                                                    |
| ------------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `rust-device-agent`      | `byebut-agent` | **Agente CLI para dispositivos hijos** (control parental): subcomandos `register`, `run` (loop heartbeat + enforcement), `status`, `clear-all`. Corre EN el dispositivo del niño, no como servicio. | `rust-device-agent/src/main.rs:12-33` (clap CLI, sin HTTP server)                            |
| `rust-intelligent-cache` | `bicc`         | **CLI de cache BICC**: manifest versioning, stats, restore.                                                                                                                                         | `rust-intelligent-cache/src/main.rs:444` (`bicc manifest`), tests `test_cli_stats_reporting` |
| `rust-patent-forge`      | `patent-forge` | **CLI forense de patentes**: `scan <path>` → reporte+draft, `compare` fingerprints, sellado Merkle.                                                                                                 | `rust-patent-forge/src/main.rs:4-13,123-136`                                                 |

**Corrección a la matriz**: G6/G7 no son "pendiente de cableado" sino **"documentar como CLI"**. El gap real es que `AGENTS.md` y `docs/` no los describen como tales, y `rust-device-agent` ni siquiera está en `workspace.members` (no compila con `cargo check` del workspace — hay que buildearlo con `--manifest-path` propio).

**Acción sugerida**: documentar los 3 como CLIs en AGENTS.md §0.3 (una línea cada uno) en vez de agregarlos al orchestrator de sidecars.

## 2. Env vars huérfanas — VEREDICTO: registry interno con enabled:false, pero .env las pisa con valores peores

`service_bridge.rs` (presente en rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar) implementa un **ServiceRegistry** que se expone en `GET /api/v1/services/registry` del monolito (:8080). Todos los sidecars no implementados están `enabled: false // No implementado aún`:

| Env var                       | Default en código | Valor en `.env` | Problema                                         |
| ----------------------------- | ----------------- | --------------- | ------------------------------------------------ |
| `RUST_BIOLOGICAL_SIDECAR_URL` | `:8085`           | `:8082` ❌      | .env pisa el default con el puerto del WS server |
| `RUST_ENERGY_SIDECAR_URL`     | `:8086`           | `:8083` ❌      | .env pisa con el puerto de media-sidecar         |
| `RUST_BLOCKCHAIN_SIDECAR_URL` | `:8088`           | `:8086` ❌      | .env pisa con puerto sin dueño                   |
| `RUST_KNOWLEDGE_SIDECAR_URL`  | `:8089`           | `:8087` ❌      | .env pisa con el puerto de prediction-sidecar    |

**Impacto real: BAJO pero engañoso.** Como `enabled: false`, `get_service_url()` devuelve `None` — nadie rutea tráfico a esas URLs. Pero el endpoint `/api/v1/services/registry` reporta URLs incorrectas, y si alguien "habilita" un servicio sin tocar la URL, apuntaría a un sidecar equivocado.

**Fix correcto** (2 opciones):

- (a) **Borrar las 4 líneas de `.env`** (`.env:184,187,196,201`) → el registry usa los defaults :8085-:8089 que sí reflejan la numeración reservada original.
- (b) Si la intención es que esas funcionalidades vivan dentro de sidecars existentes, cambiar los defaults del registry a las URLs reales (:8087 prediction para knowledge/biological, :8080 para blockchain) y sacar las env vars.

Recomendación: (a) ahora, (b) como decisión de arquitectura si se implementan esos dominios.

## 3. `rust-sidecar-core` :8091 — VEREDICTO: tiene UN consumidor y está MAL configurado (bug real)

La matriz dice "core :8091 sin consumidores Express" — **correcto pero incompleto**. Hay un consumidor y está roto:

- `server/routes/zkp.ts:6`: `CORE_SIDECAR_URL = process.env.RUST_SIDECAR_CORE_URL || 'http://127.0.0.1:8080'` — **default apunta al monolito :8080, no al core :8091**.
- `RUST_SIDECAR_CORE_URL` **NO existe en `.env`** (verificado — solo `RUST_SIDECAR_URL` en `.env:174`).
- `next.config.mjs:222-225` rewrite `/api/v1/zkp/:path*` → `rustSidecarUrl` = **:8080** también.
- ZKP **solo existe en `rust-sidecar-core`** (`rust-sidecar-core/src/api/zkp.rs:49` scope `/api/v1/zkp`). El monolito `rust-sidecar` NO tiene rutas zkp (grep vacío).
- Frontend que lo consume: `landing-next/src/app/dashboard/zkp/page.tsx:55` → `fetch('/api/v1/zkp/verify')`.

**Cadena rota E2E**: `dashboard/zkp` → Next rewrite `/api/v1/zkp/*` → **:8080** (sin ruta zkp → 404) — y aunque cayera en Express, `zkp.ts` proxearía a :8080 por default → también 404. **ZKP está 100% caído en dev local.**

**Fix**:

1. Agregar `RUST_SIDECAR_CORE_URL=http://127.0.0.1:8091` a `.env`.
2. Corregir default en `server/routes/zkp.ts:6` a `:8091` (o a `RUST_SIDECAR_CORE_URL` bien nombrado).
3. En `next.config.mjs`, el rewrite `/api/v1/zkp/:path*` debería ir a `RUST_SIDECAR_CORE_URL` (:8091), no a `rustSidecarUrl` (:8080) — o un rewrite nuevo hacia el core. OJO: co2/blind-relay/auth también van a :8080 — verificar si esos módulos viven en el monolito o en core antes de tocar (co2 probablemente en core también — `rust-sidecar-core` tiene IntelligenceEngine/WellnessEngine; hay que chequear cada ruta).

## 4. WS :8082 — VEREDICTO: server único, 3 defaults de cliente distintos

- Server: `server/services/websocketServer.ts:46` en :8082, inicializado en `server/index.ts:787`.
- Clientes y su default:
  - `useChildDevices.ts:149` → `:8082` ✅
  - `useWebSocket.example.tsx:23` → `:8082` ✅ (ejemplo)
  - `page.tsx:94` → `ws://localhost:8080` ❌
  - `useSwarmAIReal.ts:53` → `ws://localhost:8080` ❌
  - `useRealTimeUpdates.ts:48` → `ws://localhost:3002` ❌
  - `video-streaming-client.ts` → `:8080` ❌
- Tests (`useRealtime.test.ts`) asumen :8080 — también desactualizados.

**Decisión pendiente** (arquitectura, no bug trivial): ¿el WS canónico es :8082 (Express) o hay que migrar clientes al monolito :8080? El server Express :8082 existe y funciona; lo simple es unificar clientes a `NEXT_PUBLIC_WS_URL` con default :8082.

## 5. Otros hallazgos del spot-check

- **`PAYMENT_SOLANA_ENABLED=true` (`.env:425`) sin credenciales Solana** — flag ON, backend ausente. Prender el flag miente sobre capability.
- **`GO_BACKEND_PORT=8081` (`server/index.ts:58`)** — constante declarada, no hay archivos `.go` en el repo. Vestigial.
- **`localRust.contract.test.ts:94`** — test stubbea `RUST_SIDECAR_URL=http://127.0.0.1:8188` y verifica que el rewrite de zkp lo respete. Correcto como test de config, pero **expone que zkp va a `rustSidecarUrl` (:8080) por diseño actual** — el test pasaría igual con el bug.

## Resumen de acciones derivadas

| #   | Acción                                                                                                                         | Tipo                       | Prioridad            |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------- | -------------------- |
| GT1 | Agregar `RUST_SIDECAR_CORE_URL=http://127.0.0.1:8091` a `.env` + fix default `zkp.ts:6` + rewrite `/api/v1/zkp/*` → core :8091 | Bug fix E2E                | **Alta** — ZKP caído |
| GT2 | Auditar co2/blind-relay/auth/analyze/apps: ¿viven en :8080 monolito o en :8091 core? Alinear rewrites                          | Verificación + posible fix | Alta                 |
| GT3 | Borrar `.env:184,187,196,201` (env vars huérfanas) o corregirlas                                                               | Limpieza                   | Media                |
| GT4 | Documentar device-agent/intelligent-cache/patent-forge como CLIs en AGENTS.md                                                  | Doc                        | Baja                 |
| GT5 | Unificar clientes WS a `NEXT_PUBLIC_WS_URL` (:8082) + actualizar tests                                                         | Fix                        | Media                |
| GT6 | `PAYMENT_SOLANA_ENABLED`: off o implementar                                                                                    | Decisión producto          | Media                |
| GT7 | Remover `GO_BACKEND_PORT` muerto de `server/index.ts:58`                                                                       | Limpieza                   | Baja                 |
